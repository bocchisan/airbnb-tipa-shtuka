-- Шаг 5: отзывы вслепую.
-- Клиент и помощник пишут отзыв друг о друге после оплаты. Отзыв скрыт, пока не напишет
-- вторая сторона (тогда оба публикуются сразу) или не пройдёт 14 дней с оплаты.
-- Срок вычисляется при каждом запросе, поэтому задача по расписанию не нужна.

create or replace function public.review_window() returns interval language sql immutable as $$ select interval '14 days' $$;

-- Видимость отзыва: опубликован явно или прошло 14 дней; не удалён по жалобе и не скрыт из-за возврата.
create or replace view public.visible_reviews as
select r.*, i.paid_at, i.helper_id as invoice_helper_id, i.client_id as invoice_client_id,
       coalesce(r.published_at, i.paid_at + public.review_window()) as visible_at
from public.reviews r
join public.invoices i on i.id = r.invoice_id
where not r.removed and not r.hidden_by_refund and i.status = 'paid'
  and coalesce(r.published_at, i.paid_at + public.review_window()) <= now();
revoke all on public.visible_reviews from anon, authenticated;

-- Рейтинг помощника считается только по видимым отзывам.
create or replace view public.helper_stats as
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
  from public.visible_reviews
  where subject_id = p.id
) rv on true
where p.is_helper;

-- Публичные отзывы с подписью автора. nth_payment — «11-я оплата этому помощнику».
create or replace view public.public_reviews as
select v.id, v.invoice_id, v.author_id, v.subject_id, v.rating, v.body, v.reply, v.replied_at, v.visible_at,
       v.subject_id = v.invoice_helper_id as about_helper,
       case when a.deleted_at is null then a.name end as author_name,
       a.deleted_at is not null as author_deleted,
       ac.name_ru as author_city,
       case when s.deleted_at is null then s.name end as subject_name,
       case when v.subject_id = v.invoice_helper_id then (
         select count(*)::int from public.invoices x
         where x.helper_id = v.invoice_helper_id and x.client_id = v.invoice_client_id
           and x.status = 'paid' and x.paid_at <= v.paid_at
       ) end as nth_payment
from public.visible_reviews v
join public.people a on a.id = v.author_id
left join public.cities ac on ac.id = a.city_id
join public.people s on s.id = v.subject_id;
grant select on public.public_reviews to anon, authenticated;

-- Таблицу отзывов напрямую читает только автор. Остальные — через public_reviews.
drop policy reviews_read on public.reviews;
create policy reviews_read on public.reviews for select using (author_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Состояние отзыва по счёту для того, кто открыл экран отзыва.
-- ---------------------------------------------------------------------------
create or replace function public.review_state(p_invoice uuid)
returns table (role text, other_id uuid, other_name text, amount int, paid_at timestamptz,
               deadline timestamptz, my_rating int, can_write boolean)
language sql stable security definer set search_path = public as $$
  select case when i.client_id = auth.uid() then 'client' else 'helper' end,
         o.id, o.name, i.amount, i.paid_at, i.paid_at + public.review_window(),
         r.rating,
         r.id is null and now() < i.paid_at + public.review_window()
  from public.invoices i
  join public.people o on o.id = case when i.client_id = auth.uid() then i.helper_id else i.client_id end
  left join public.reviews r on r.invoice_id = i.id and r.author_id = auth.uid()
  where i.id = p_invoice and i.status = 'paid' and auth.uid() in (i.client_id, i.helper_id);
$$;
revoke all on function public.review_state(uuid) from public, anon;
grant execute on function public.review_state(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Написать отзыв. Исправить отправленный нельзя: иначе можно подсмотреть чужой и переписать свой.
-- Возвращает 'published', если вторая сторона уже написала, иначе 'hidden'.
-- ---------------------------------------------------------------------------
create or replace function public.submit_review(p_invoice uuid, p_rating int, p_body text)
returns text language plpgsql security definer set search_path = public as $$
declare i public.invoices; me uuid := auth.uid(); other uuid; new_id uuid;
begin
  select * into i from public.invoices where id = p_invoice for update;
  if i.id is null or i.status <> 'paid' or me not in (i.client_id, i.helper_id) then raise exception 'not_found'; end if;
  if exists (select 1 from public.people where id = me and banned) then raise exception 'banned'; end if;
  if now() >= i.paid_at + public.review_window() then raise exception 'too_late'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'bad_rating'; end if;
  if exists (select 1 from public.reviews where invoice_id = i.id and author_id = me) then raise exception 'already_written'; end if;
  other := case when me = i.client_id then i.helper_id else i.client_id end;
  insert into public.reviews (invoice_id, author_id, subject_id, rating, body)
  values (i.id, me, other, p_rating, nullif(trim(p_body), ''))
  returning id into new_id;
  insert into public.audit_log (actor_id, action, details) values (me, 'review_written', jsonb_build_object('invoice', i.id, 'review', new_id));
  -- Оба написали — оба публикуются сразу.
  if exists (select 1 from public.reviews where invoice_id = i.id and author_id = other) then
    update public.reviews set published_at = now() where invoice_id = i.id and published_at is null;
    return 'published';
  end if;
  return 'hidden';
end $$;
revoke all on function public.submit_review(uuid, int, text) from public, anon;
grant execute on function public.submit_review(uuid, int, text) to authenticated;

-- Ответ на отзыв о себе. Один раз, и только на видимый отзыв.
create or replace function public.reply_review(p_review uuid, p_text text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_text), '') = '' then raise exception 'empty'; end if;
  update public.reviews set reply = trim(p_text), replied_at = now()
   where id = p_review and subject_id = auth.uid() and reply is null
     and id in (select id from public.visible_reviews);
  if not found then raise exception 'cannot_reply'; end if;
end $$;
revoke all on function public.reply_review(uuid, text) from public, anon;
grant execute on function public.reply_review(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Профиль клиента: сколько платил, скольким помощникам, оценка от помощников, с какого времени.
-- ---------------------------------------------------------------------------
create or replace function public.client_profile(p_id uuid)
returns table (id uuid, name text, photo_path text, city_ru text, paid_count int, helpers_count int,
               rating_avg numeric, review_count int, since timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.photo_path, c.name_ru,
         (select count(*)::int from public.invoices where client_id = p.id and status = 'paid'),
         (select count(distinct helper_id)::int from public.invoices where client_id = p.id and status = 'paid'),
         (select round(avg(rating)::numeric, 1) from public.visible_reviews where subject_id = p.id and invoice_client_id = p.id),
         (select count(*)::int from public.visible_reviews where subject_id = p.id and invoice_client_id = p.id),
         coalesce((select min(paid_at) from public.invoices where client_id = p.id and status = 'paid'), p.created_at)
  from public.people p
  left join public.cities c on c.id = p.city_id
  where p.id = p_id and not p.banned and p.deleted_at is null;
$$;
grant execute on function public.client_profile(uuid) to anon, authenticated;
