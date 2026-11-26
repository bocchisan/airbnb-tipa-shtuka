-- Шаг 4: счета и оплата.
-- Платёжка подключается через сменный модуль (src/lib/payments). Поля в базе не привязаны к конкретной платёжке.

-- ---------------------------------------------------------------------------
-- Выплаты помощника: подключены ли и в каком состоянии
-- ---------------------------------------------------------------------------
alter table public.people drop column payme_seller_id;
alter table public.people drop column payme_approved;
alter table public.people
  add column payout_provider text,
  add column payout_account_id text,          -- id помощника в платёжке
  -- none: не подключал; pending: подключил, платёжка проверяет документы; active: одобрен
  add column payout_status text not null default 'none' check (payout_status in ('none', 'pending', 'active'));
-- Эти поля меняет только сервер: в список разрешённых для authenticated они не входят.

-- ---------------------------------------------------------------------------
-- Счета: имя платёжки и номер платежа в ней
-- ---------------------------------------------------------------------------
alter table public.invoices rename column payme_sale_id to provider_ref;
alter table public.invoices add column provider text;
alter table public.invoices add column cancelled_at timestamptz;

-- ---------------------------------------------------------------------------
-- Сигналы от платёжки. Каждый сигнал учитывается один раз.
-- ---------------------------------------------------------------------------
create table public.payment_events (
  id bigserial primary key,
  provider text not null,
  event_id text not null,
  type text not null,
  invoice_id uuid references public.invoices(id),
  payload jsonb,
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);
alter table public.payment_events enable row level security;
revoke all on public.payment_events from anon, authenticated;

-- Тестовая платёжка хранит свои «платежи» здесь. В бою не используется.
create table public.test_provider_sales (
  ref text primary key,
  invoice_id uuid not null references public.invoices(id),
  client_id uuid not null references public.people(id),
  amount int not null,
  fee int not null,
  status text not null default 'initial' check (status in ('initial', 'completed', 'failed', 'refunded', 'chargeback')),
  created_at timestamptz not null default now()
);
alter table public.test_provider_sales enable row level security;
revoke all on public.test_provider_sales from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Помощник выставляет счёт. Нужно: прошёл регистрацию, подключил выплаты, не забанен.
-- ---------------------------------------------------------------------------
create or replace function public.create_invoice(p_title text, p_amount int)
returns uuid language plpgsql security definer set search_path = public as $$
declare me public.people; new_id uuid;
begin
  select * into me from public.people where id = auth.uid();
  if me.id is null then raise exception 'not_signed_in'; end if;
  if me.banned or me.deleted_at is not null then raise exception 'banned'; end if;
  if me.onboarded_at is null then raise exception 'not_helper'; end if;
  if me.payout_status = 'none' then raise exception 'payouts_not_connected'; end if;
  if p_amount is null or p_amount < 2000 then raise exception 'amount_too_small'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'title_missing'; end if;
  insert into public.invoices (helper_id, title, amount) values (me.id, trim(p_title), p_amount)
  returning id into new_id;
  insert into public.audit_log (actor_id, action, details) values (me.id, 'invoice_created', jsonb_build_object('invoice', new_id, 'amount', p_amount));
  return new_id;
end $$;
revoke all on function public.create_invoice(text, int) from public, anon;
grant execute on function public.create_invoice(text, int) to authenticated;

create or replace function public.cancel_invoice(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.invoices set status = 'cancelled', cancelled_at = now()
   where id = p_id and helper_id = auth.uid() and status = 'pending';
  if not found then raise exception 'cannot_cancel'; end if;
  insert into public.audit_log (actor_id, action, details) values (auth.uid(), 'invoice_cancelled', jsonb_build_object('invoice', p_id));
end $$;
revoke all on function public.cancel_invoice(uuid) from public, anon;
grant execute on function public.cancel_invoice(uuid) to authenticated;

-- Счёт по ссылке: открыть может кто угодно. Отдаём только то, что нужно для экрана оплаты.
create or replace function public.get_invoice_public(p_id uuid)
returns table (
  id uuid, title text, amount int, status text, created_at timestamptz,
  helper_id uuid, helper_name text, helper_photo text, helper_paid_count int, helper_rating numeric,
  is_own boolean, paid_by_me boolean
)
language sql stable security definer set search_path = public as $$
  select i.id, i.title, i.amount,
         case when i.status = 'pending' and i.expires_at < now() then 'expired' else i.status end,
         i.created_at, p.id, p.name, p.photo_path,
         coalesce(s.paid_count, 0), s.rating_avg,
         i.helper_id = auth.uid(), i.client_id is not null and i.client_id = auth.uid()
  from public.invoices i
  join public.people p on p.id = i.helper_id
  left join public.helper_stats s on s.helper_id = p.id
  where i.id = p_id and not p.banned and p.deleted_at is null;
$$;
grant execute on function public.get_invoice_public(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Только для сервера (ключ service_role). Вызываются после того, как сервер
-- перепроверил платёж у платёжки. Повторный вызов ничего не меняет.
-- ---------------------------------------------------------------------------
create or replace function public.apply_payment(p_invoice uuid, p_client uuid, p_provider text, p_ref text, p_fee int)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.invoices
     set status = 'paid', client_id = p_client, provider = p_provider, provider_ref = p_ref,
         fee = p_fee, paid_at = now()
   where id = p_invoice and status in ('pending', 'expired', 'cancelled') and helper_id <> p_client;
  if not found then return false; end if;
  insert into public.audit_log (actor_id, action, details)
  values (p_client, 'invoice_paid', jsonb_build_object('invoice', p_invoice, 'ref', p_ref));
  return true;
end $$;

-- Возврат или отзыв платежа банком: счётчик уменьшается, оба отзыва по счёту скрываются.
create or replace function public.apply_refund(p_invoice uuid, p_kind text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.invoices set status = 'refunded' where id = p_invoice and status = 'paid';
  if not found then return false; end if;
  update public.reviews set hidden_by_refund = true where invoice_id = p_invoice;
  insert into public.audit_log (action, details) values (p_kind, jsonb_build_object('invoice', p_invoice));
  return true;
end $$;

revoke all on function public.apply_payment(uuid, uuid, text, text, int) from public, anon, authenticated;
revoke all on function public.apply_refund(uuid, text) from public, anon, authenticated;
grant execute on function public.apply_payment(uuid, uuid, text, text, int) to service_role;
grant execute on function public.apply_refund(uuid, text) to service_role;
