-- Шаг 6: модерация, жалобы, админка, баны.
-- Тексты отзывов, ответов, «о себе», подписи и фото работ проходят модерацию на сервере.
-- Поэтому записывать их напрямую из браузера больше нельзя: только через сервер (ключ service_role).

-- ---------------------------------------------------------------------------
-- Отзывы: пометка модерации
-- ---------------------------------------------------------------------------
alter table public.reviews add column moderation text not null default 'unchecked'
  check (moderation in ('unchecked', 'ok', 'flagged'));
alter table public.reviews add column reply_moderation text not null default 'unchecked'
  check (reply_moderation in ('unchecked', 'ok', 'flagged'));

-- Писать отзыв и ответ теперь может только сервер — после модерации.
revoke execute on function public.submit_review(uuid, int, text) from authenticated;
revoke execute on function public.reply_review(uuid, text) from authenticated;

-- Те же функции, но автор передаётся явно: сервер вызывает их от имени вошедшего человека.
create or replace function public.submit_review_as(p_author uuid, p_invoice uuid, p_rating int, p_body text, p_moderation text)
returns text language plpgsql security definer set search_path = public as $$
declare i public.invoices; other uuid; new_id uuid;
begin
  select * into i from public.invoices where id = p_invoice for update;
  if i.id is null or i.status <> 'paid' or p_author not in (i.client_id, i.helper_id) then raise exception 'not_found'; end if;
  if exists (select 1 from public.people where id = p_author and (banned or deleted_at is not null)) then raise exception 'banned'; end if;
  if now() >= i.paid_at + public.review_window() then raise exception 'too_late'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'bad_rating'; end if;
  if exists (select 1 from public.reviews where invoice_id = i.id and author_id = p_author) then raise exception 'already_written'; end if;
  other := case when p_author = i.client_id then i.helper_id else i.client_id end;
  insert into public.reviews (invoice_id, author_id, subject_id, rating, body, moderation)
  values (i.id, p_author, other, p_rating, nullif(trim(p_body), ''), p_moderation)
  returning id into new_id;
  insert into public.audit_log (actor_id, action, details) values (p_author, 'review_written', jsonb_build_object('invoice', i.id, 'review', new_id, 'moderation', p_moderation));
  if exists (select 1 from public.reviews where invoice_id = i.id and author_id = other) then
    update public.reviews set published_at = now() where invoice_id = i.id and published_at is null;
    return 'published';
  end if;
  return 'hidden';
end $$;

create or replace function public.reply_review_as(p_author uuid, p_review uuid, p_text text, p_moderation text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_text), '') = '' then raise exception 'empty'; end if;
  if exists (select 1 from public.people where id = p_author and banned) then raise exception 'banned'; end if;
  update public.reviews set reply = trim(p_text), replied_at = now(), reply_moderation = p_moderation
   where id = p_review and subject_id = p_author and reply is null
     and id in (select id from public.visible_reviews);
  if not found then raise exception 'cannot_reply'; end if;
end $$;

revoke all on function public.submit_review_as(uuid, uuid, int, text, text) from public, anon, authenticated;
revoke all on function public.reply_review_as(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.submit_review_as(uuid, uuid, int, text, text) to service_role;
grant execute on function public.reply_review_as(uuid, uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- «О себе» и работы: тоже только через сервер
-- ---------------------------------------------------------------------------
revoke update on public.people from authenticated;
grant update (name, city_id, photo_path, lang, is_adult, accepted_rules_at, is_helper, area, accepting, onboarding_step)
  on public.people to authenticated;
alter table public.people add column about_moderation text not null default 'unchecked'
  check (about_moderation in ('unchecked', 'ok', 'flagged'));

-- Работа становится видимой (ready) только после проверки на сервере. Подпись тоже меняет сервер.
revoke update on public.works from authenticated;
grant update (position) on public.works to authenticated;

-- ---------------------------------------------------------------------------
-- Жалобы: что решено
-- ---------------------------------------------------------------------------
alter table public.reports add column decided_by uuid references public.people(id);
alter table public.reports add constraint reports_decision_check
  check (decision is null or decision in ('removed', 'banned', 'dismissed'));

-- ---------------------------------------------------------------------------
-- Бан. Помощник пропадает из поиска и по ссылке (public_helpers уже не показывает забаненных),
-- его неоплаченные счета отменяются. Уже заработанное платёжка ему выплатит.
-- Забаненный клиент не может платить и писать отзывы (проверки в checkout и submit_review_as).
-- p_hide_reviews — бан за фейки: его отзывы о других тоже скрываются.
-- ---------------------------------------------------------------------------
create or replace function public.admin_ban(p_admin uuid, p_person uuid, p_reason text, p_hide_reviews boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.people where id = p_admin and is_admin) then raise exception 'not_admin'; end if;
  if p_person = p_admin then raise exception 'self'; end if;
  update public.people set banned = true, banned_reason = p_reason where id = p_person;
  if not found then raise exception 'not_found'; end if;
  update public.invoices set status = 'cancelled', cancelled_at = now() where helper_id = p_person and status = 'pending';
  if p_hide_reviews then
    update public.reviews set removed = true where author_id = p_person;
  end if;
  insert into public.audit_log (actor_id, action, details)
  values (p_admin, 'admin_ban', jsonb_build_object('person', p_person, 'reason', p_reason, 'hide_reviews', p_hide_reviews));
end $$;

create or replace function public.admin_unban(p_admin uuid, p_person uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.people where id = p_admin and is_admin) then raise exception 'not_admin'; end if;
  update public.people set banned = false, banned_reason = null where id = p_person;
  insert into public.audit_log (actor_id, action, details) values (p_admin, 'admin_unban', jsonb_build_object('person', p_person));
end $$;

-- Решение по жалобе: удалить отзыв/работу, забанить, или отклонить.
create or replace function public.admin_decide_report(p_admin uuid, p_report uuid, p_decision text, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.reports; target_person uuid;
begin
  if not exists (select 1 from public.people where id = p_admin and is_admin) then raise exception 'not_admin'; end if;
  select * into r from public.reports where id = p_report and decision is null for update;
  if r.id is null then raise exception 'not_found'; end if;
  if p_decision = 'removed' then
    if r.target_review is not null then update public.reviews set removed = true where id = r.target_review; end if;
    if r.target_work is not null then update public.works set moderation = 'rejected' where id = r.target_work; end if;
  elsif p_decision = 'banned' then
    target_person := coalesce(r.target_person,
      (select author_id from public.reviews where id = r.target_review),
      (select helper_id from public.works where id = r.target_work));
    perform public.admin_ban(p_admin, target_person, coalesce(p_reason, r.reason), r.reason = 'fake');
  elsif p_decision <> 'dismissed' then
    raise exception 'bad_decision';
  end if;
  update public.reports set decision = p_decision, decided_at = now(), decided_by = p_admin where id = r.id;
  insert into public.audit_log (actor_id, action, details) values (p_admin, 'report_decided', jsonb_build_object('report', r.id, 'decision', p_decision));
end $$;

-- Пометка модерации: оставить (ok) или убрать.
create or replace function public.admin_resolve_flag(p_admin uuid, p_kind text, p_id uuid, p_keep boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.people where id = p_admin and is_admin) then raise exception 'not_admin'; end if;
  if p_kind = 'review' then
    update public.reviews set moderation = 'ok', removed = removed or not p_keep where id = p_id;
  elsif p_kind = 'reply' then
    update public.reviews set reply_moderation = 'ok',
      reply = case when p_keep then reply end, replied_at = case when p_keep then replied_at end where id = p_id;
  elsif p_kind = 'work' then
    update public.works set moderation = case when p_keep then 'ok' else 'rejected' end where id = p_id;
  elsif p_kind = 'about' then
    update public.people set about_moderation = 'ok', about = case when p_keep then about end where id = p_id;
  else
    raise exception 'bad_kind';
  end if;
  insert into public.audit_log (actor_id, action, details) values (p_admin, 'flag_resolved', jsonb_build_object('kind', p_kind, 'id', p_id, 'keep', p_keep));
end $$;

revoke all on function public.admin_ban(uuid, uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.admin_unban(uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_decide_report(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_resolve_flag(uuid, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_ban(uuid, uuid, text, boolean) to service_role;
grant execute on function public.admin_unban(uuid, uuid) to service_role;
grant execute on function public.admin_decide_report(uuid, uuid, text, text) to service_role;
grant execute on function public.admin_resolve_flag(uuid, text, uuid, boolean) to service_role;
