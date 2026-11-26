-- Приложение помощников: схема базы.
-- Семь списков из документа «как собрать»: люди, услуги, работы, счета, отзывы, жалобы, журнал.
-- Плюс справочник городов для поиска и «соседних городов».
--
-- Главное правило: каждый видит только своё. Таблицы закрыты RLS,
-- наружу смотрят только представления public_* с безопасными полями.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Города
-- ---------------------------------------------------------------------------
create table public.cities (
  id serial primary key,
  name_ru text not null,
  name_he text not null,
  lat double precision not null,
  lng double precision not null
);
alter table public.cities enable row level security;
create policy cities_read on public.cities for select using (true);

-- ---------------------------------------------------------------------------
-- Люди. Одна запись на один телефон. Человек может быть и клиентом, и помощником.
-- ---------------------------------------------------------------------------
create table public.people (
  id uuid primary key,                       -- = auth.users.id
  phone text,                                -- E.164 без «+», например 972501234567
  name text check (char_length(name) <= 60),
  city_id int references public.cities(id),
  photo_path text,                           -- путь в хранилище avatars
  lang text not null default 'ru' check (lang in ('ru', 'he', 'en', 'ar')),
  is_adult boolean not null default false,   -- «Мне есть 18 лет»
  accepted_rules_at timestamptz,
  banned boolean not null default false,
  banned_reason text,
  is_admin boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),

  -- Поля помощника
  is_helper boolean not null default false,
  area text check (char_length(area) <= 80),             -- «Ариэль и Баркан»
  about text check (char_length(about) <= 600),
  accepting boolean not null default true,               -- «Принимаю заказы»
  onboarding_step int not null default 0,                -- шаг регистрации, на котором остановился
  onboarded_at timestamptz,                              -- прошёл все шаги → виден в поиске
  payme_seller_id text,                                  -- номер продавца в платёжке
  payme_approved boolean not null default false          -- одобрен ли платёжкой
);
create index people_city_idx on public.people (city_id) where is_helper and onboarded_at is not null;
alter table public.people enable row level security;

-- Человек читает только свою запись. Остальным — представления ниже.
create policy people_self_read on public.people for select using (id = auth.uid());
create policy people_self_update on public.people for update using (id = auth.uid()) with check (id = auth.uid());

-- Менять можно только «свои» поля. Бан, админство, платёжка, телефон и
-- отметка «прошёл регистрацию» меняются только сервером.
revoke insert, update, delete on public.people from anon, authenticated;
grant update (name, city_id, photo_path, lang, is_adult, accepted_rules_at, is_helper, area, about, accepting, onboarding_step)
  on public.people to authenticated;

-- Новая запись создаётся сама при первом входе по SMS.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.people (id, phone) values (new.id, new.phone)
  on conflict (id) do nothing;
  insert into public.audit_log (actor_id, action) values (new.id, 'signup');
  return new;
end $$;
-- audit_log создаётся ниже; функция выполняется только при входе, когда таблица уже есть.
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- Услуги
-- ---------------------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  helper_id uuid not null references public.people(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  category text not null default 'other'
    check (category in ('clean', 'cook', 'shop', 'escort', 'fix', 'other')),
  unit text not null default 'hour' check (unit in ('hour', 'once', 'deal')),
  price int check (price is null or price between 1 and 100000),  -- в шекелях
  price_from boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now(),
  check (unit = 'deal' or price is not null)
);
create index services_helper_idx on public.services (helper_id, position);
alter table public.services enable row level security;

-- ---------------------------------------------------------------------------
-- Работы: фото и видео в профиле
-- ---------------------------------------------------------------------------
create table public.works (
  id uuid primary key default gen_random_uuid(),
  helper_id uuid not null references public.people(id) on delete cascade,
  kind text not null check (kind in ('photo', 'video')),
  storage_path text,                    -- фото: путь в хранилище works
  video_uid text,                       -- видео: id в Cloudflare Stream (шаг 7)
  duration_sec int check (duration_sec is null or duration_sec <= 60),
  caption text check (char_length(caption) <= 120),
  position int not null default 0,
  status text not null default 'uploading' check (status in ('uploading', 'ready')),
  -- unchecked: модерации ещё нет (до шага 6), показывается.
  -- flagged: сомнительное, показывается, но лежит пометкой в админке.
  -- rejected: явное нарушение, не показывается.
  moderation text not null default 'unchecked'
    check (moderation in ('unchecked', 'ok', 'flagged', 'rejected')),
  created_at timestamptz not null default now()
);
create index works_helper_idx on public.works (helper_id, position);
alter table public.works enable row level security;

-- Не больше 20 работ в профиле.
create or replace function public.works_limit()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.works where helper_id = new.helper_id) >= 20 then
    raise exception 'works_limit' using hint = 'Не больше 20 работ в профиле';
  end if;
  return new;
end $$;
create trigger works_limit before insert on public.works
  for each row execute function public.works_limit();

-- ---------------------------------------------------------------------------
-- Счета. Суммы в агоротах (1 ₪ = 100).
-- ---------------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  helper_id uuid not null references public.people(id),
  client_id uuid references public.people(id),         -- кто оплатил
  title text not null check (char_length(title) between 1 and 120),
  amount int not null check (amount >= 2000),          -- минимум 20 ₪
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'cancelled', 'expired', 'refunded')),
  fee int,                                             -- комиссия площадки
  payme_sale_id text unique,                           -- номер платежа в платёжке
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  paid_at timestamptz,
  check (client_id is null or client_id <> helper_id)  -- нельзя оплатить свой счёт
);
create index invoices_helper_idx on public.invoices (helper_id, created_at desc);
create index invoices_client_idx on public.invoices (client_id, paid_at desc);
alter table public.invoices enable row level security;
revoke insert, update, delete on public.invoices from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Отзывы. Пишутся вслепую: скрыты, пока не напишет вторая сторона или не пройдёт 14 дней.
-- ---------------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id),
  author_id uuid not null references public.people(id),
  subject_id uuid not null references public.people(id),
  rating int not null check (rating between 1 and 5),
  body text check (char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  reply text check (char_length(reply) <= 1000),
  replied_at timestamptz,
  removed boolean not null default false,
  hidden_by_refund boolean not null default false,
  unique (invoice_id, author_id),
  check (author_id <> subject_id)
);
create index reviews_subject_idx on public.reviews (subject_id, published_at desc);
alter table public.reviews enable row level security;
revoke insert, update, delete on public.reviews from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Жалобы
-- ---------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.people(id) default auth.uid(),
  target_person uuid references public.people(id),
  target_review uuid references public.reviews(id),
  target_work uuid references public.works(id) on delete set null,
  reason text not null check (reason in ('abuse', 'fake', 'fraud', 'other')),
  body text check (char_length(body) <= 1000),
  decision text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(target_person, target_review, target_work) >= 1)
);
alter table public.reports enable row level security;
revoke update, delete on public.reports from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Журнал: кто что сделал и когда. Пользователям недоступен.
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  details jsonb,
  created_at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;

create or replace function public.log_event(p_action text, p_details jsonb default null)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log (actor_id, action, details) values (auth.uid(), p_action, p_details);
$$;
revoke all on function public.log_event(text, jsonb) from public, anon;
grant execute on function public.log_event(text, jsonb) to authenticated;

create or replace function public.log_ban()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.banned is distinct from old.banned then
    insert into public.audit_log (actor_id, action, details)
    values (auth.uid(), case when new.banned then 'ban' else 'unban' end,
            jsonb_build_object('person', new.id, 'reason', new.banned_reason));
  end if;
  return new;
end $$;
create trigger people_log_ban after update of banned on public.people
  for each row execute function public.log_ban();

-- ---------------------------------------------------------------------------
-- Счётчики профиля. Отдельно не хранятся: считаются из оплаченных счетов и отзывов.
-- ---------------------------------------------------------------------------
create view public.helper_stats as
select
  p.id as helper_id,
  coalesce(inv.paid_count, 0)::int as paid_count,
  coalesce(inv.regular_clients, 0)::int as regular_clients,
  rv.rating_avg,
  coalesce(rv.review_count, 0)::int as review_count
from public.people p
left join lateral (
  select count(*) as paid_count,
         count(*) filter (where c.n >= 2) as regular_clients
  from (
    select client_id, count(*) as n
    from public.invoices
    where helper_id = p.id and status = 'paid'
    group by client_id
  ) c
) inv on true
left join lateral (
  select round(avg(rating)::numeric, 1) as rating_avg, count(*) as review_count
  from public.reviews
  where subject_id = p.id and published_at is not null and not removed and not hidden_by_refund
) rv on true
where p.is_helper;

-- Публичные помощники: прошли регистрацию, не забанены, не удалены.
-- Телефон помощника виден всем: на него ведёт кнопка WhatsApp.
create view public.public_helpers as
select
  p.id, p.name, p.photo_path, p.city_id, c.name_ru as city_ru, c.name_he as city_he,
  c.lat, c.lng, p.area, p.about, p.accepting, p.phone, p.onboarded_at,
  s.paid_count, s.regular_clients, s.rating_avg, s.review_count
from public.people p
join public.cities c on c.id = p.city_id
join public.helper_stats s on s.helper_id = p.id
where p.is_helper and p.onboarded_at is not null and not p.banned and p.deleted_at is null;

-- Публичная карточка любого человека (автор отзыва, клиент). Без телефона.
create view public.public_people as
select p.id,
       case when p.deleted_at is null then p.name end as name,
       case when p.deleted_at is null then p.photo_path end as photo_path,
       p.deleted_at is not null as deleted,
       p.created_at
from public.people p;

grant select on public.cities, public.public_helpers, public.public_people to anon, authenticated;
revoke all on public.helper_stats from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Политики для услуг и работ: видно всем у публичных помощников, правит только владелец.
-- ---------------------------------------------------------------------------
create policy services_read on public.services for select using (
  helper_id = auth.uid() or exists (select 1 from public.public_helpers h where h.id = helper_id)
);
create policy services_insert on public.services for insert with check (helper_id = auth.uid());
create policy services_update on public.services for update using (helper_id = auth.uid()) with check (helper_id = auth.uid());
create policy services_delete on public.services for delete using (helper_id = auth.uid());

create policy works_read on public.works for select using (
  helper_id = auth.uid()
  or (status = 'ready' and moderation <> 'rejected'
      and exists (select 1 from public.public_helpers h where h.id = helper_id))
);
create policy works_insert on public.works for insert with check (helper_id = auth.uid());
create policy works_update on public.works for update using (helper_id = auth.uid()) with check (helper_id = auth.uid());
create policy works_delete on public.works for delete using (helper_id = auth.uid());
-- Модерацию сам помощник поменять не может.
revoke update on public.works from authenticated;
grant update (caption, position, status, storage_path) on public.works to authenticated;

-- Счета: помощник видит свои, клиент — оплаченные им. По ссылке — через get_invoice().
create policy invoices_read on public.invoices for select using (
  helper_id = auth.uid() or client_id = auth.uid()
);

-- Отзывы: опубликованные видят все, свои — автор.
create policy reviews_read on public.reviews for select using (
  author_id = auth.uid()
  or (published_at is not null and not removed and not hidden_by_refund)
);

-- Жалобы: подать может любой вошедший, видит только свои.
create policy reports_insert on public.reports for insert to authenticated with check (
  reporter_id = auth.uid()
  and not exists (select 1 from public.people where id = auth.uid() and banned)
);
create policy reports_read on public.reports for select using (reporter_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Поиск: помощники, принимающие заказы, по расстоянию от выбранного города.
-- Фильтр и сортировка делаются на странице, без перезагрузки.
-- ---------------------------------------------------------------------------
create or replace function public.search_helpers(p_city int default null)
returns table (
  id uuid, name text, photo_path text, city_ru text, city_he text, area text,
  paid_count int, rating_avg numeric, review_count int, same_city boolean, distance_km int,
  services jsonb
)
language sql stable security definer set search_path = public as $$
  -- Без города: все, кто принимает заказы, по числу оплат.
  with origin as (select lat, lng from public.cities where id = p_city)
  select h.id, h.name, h.photo_path, h.city_ru, h.city_he, h.area,
         h.paid_count, h.rating_avg, h.review_count,
         coalesce(h.city_id = p_city, false) as same_city,
         case when o.lat is not null then
           round(111.2 * sqrt(power(h.lat - o.lat, 2) + power((h.lng - o.lng) * cos(radians(o.lat)), 2)))::int
         end as distance_km,
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'title', s.title, 'category', s.category, 'unit', s.unit,
                    'price', s.price, 'price_from', s.price_from) order by s.position, s.created_at)
           from public.services s where s.helper_id = h.id
         ), '[]'::jsonb) as services
  from public.public_helpers h
  left join origin o on true
  where h.accepting
  order by same_city desc, distance_km nulls last, h.paid_count desc
  limit 60;
$$;
grant execute on function public.search_helpers(int) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Регистрация помощника: завершить можно, только когда заполнено всё обязательное.
-- ---------------------------------------------------------------------------
create or replace function public.finish_onboarding()
returns void language plpgsql security definer set search_path = public as $$
declare me public.people;
begin
  select * into me from public.people where id = auth.uid();
  if me.id is null then raise exception 'not_signed_in'; end if;
  if me.banned then raise exception 'banned'; end if;
  if not me.is_adult or me.accepted_rules_at is null then raise exception 'rules_not_accepted'; end if;
  if coalesce(trim(me.name), '') = '' then raise exception 'name_missing'; end if;
  if me.city_id is null then raise exception 'city_missing'; end if;
  if not exists (select 1 from public.services where helper_id = me.id) then
    raise exception 'service_missing';
  end if;
  update public.people
     set is_helper = true, onboarded_at = coalesce(onboarded_at, now())
   where id = me.id;
  insert into public.audit_log (actor_id, action) values (me.id, 'helper_onboarded');
end $$;
revoke all on function public.finish_onboarding() from public, anon;
grant execute on function public.finish_onboarding() to authenticated;

-- ---------------------------------------------------------------------------
-- Удаление аккаунта. Имя, фото, телефон, работы, услуги и отзывы о человеке стираются.
-- Его отзывы о других остаются с подписью «пользователь удалён».
-- Суммы и даты счетов остаются без имени.
-- Неоплаченные счета отменяются. Сам вход (auth.users) удаляет сервер.
-- ---------------------------------------------------------------------------
create or replace function public.anonymize_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.people where id = me and banned) then
    raise exception 'banned';
  end if;
  update public.invoices set status = 'cancelled' where helper_id = me and status = 'pending';
  delete from public.works where helper_id = me;
  delete from public.services where helper_id = me;
  update public.reviews set removed = true where subject_id = me;
  update public.people set
    phone = null, name = null, photo_path = null, area = null, about = null,
    accepting = false, deleted_at = now()
  where id = me;
  insert into public.audit_log (actor_id, action) values (me, 'account_deleted');
end $$;
revoke all on function public.anonymize_my_account() from public, anon;
grant execute on function public.anonymize_my_account() to authenticated;
