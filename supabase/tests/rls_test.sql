-- Проверка правил доступа. Запуск: supabase/tests/run.sh
\set ON_ERROR_STOP 1
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-00000000000a', '972500000001'),  -- помощник Даниэль
  ('00000000-0000-0000-0000-00000000000b', '972500000002');  -- клиент Нина

-- Даниэль регистрируется как помощник
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update people set name = 'Даниэль', city_id = (select id from cities where name_ru = 'Ариэль'),
  is_adult = true, accepted_rules_at = now(), is_helper = true, onboarding_step = 6
  where id = auth.uid();
do $$ begin perform finish_onboarding(); raise exception 'должно было упасть без услуги';
exception when others then if sqlerrm <> 'service_missing' then raise; end if; end $$;
insert into services (helper_id, title, category, unit, price) values (auth.uid(), 'Уборка', 'clean', 'hour', 60);
select finish_onboarding();
-- Нельзя выдать себе бан/одобрение платёжки/телефон
do $$ begin update people set payout_status = 'active' where id = auth.uid(); raise exception 'payout_status обновился';
exception when insufficient_privilege then null; end $$;
do $$ begin update people set phone = '1' where id = auth.uid(); raise exception 'phone обновился';
exception when insufficient_privilege then null; end $$;
do $$ begin update works set moderation = 'ok'; raise exception 'moderation обновилась';
exception when insufficient_privilege then null; end $$;

-- Аноним видит помощника в поиске, но не таблицу людей
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  if (select count(*) from search_helpers((select id from cities where name_ru = 'Баркан'))) <> 1 then raise exception 'поиск не нашёл'; end if;
  if (select same_city from search_helpers((select id from cities where name_ru = 'Баркан'))) then raise exception 'не тот город'; end if;
  if (select count(*) from search_helpers()) <> 1 then raise exception 'поиск без города'; end if;
  if (select count(*) from people) <> 0 then raise exception 'аноним видит people'; end if;
  if (select count(*) from services) <> 1 then raise exception 'аноним не видит услуги'; end if;
  if (select phone from public_helpers) <> '972500000001' then raise exception 'нет телефона помощника'; end if;
end $$;
do $$ begin perform 1 from audit_log; raise exception 'аноним читает журнал';
exception when insufficient_privilege then null; end $$;

-- Клиент не видит чужой телефон и не правит чужие услуги
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if (select count(*) from people) <> 1 then raise exception 'клиент видит чужих людей'; end if;
  update services set price = 1;
  if exists (select 1 from services where price = 1) then raise exception 'клиент поменял чужую услугу'; end if;
  insert into reports (target_person, reason) values ('00000000-0000-0000-0000-00000000000a', 'other');
  if (select count(*) from reports) <> 1 then raise exception 'жалоба не видна автору'; end if;
end $$;
do $$ begin insert into services (helper_id, title, unit) values ('00000000-0000-0000-0000-00000000000a', 'x', 'deal'); raise exception 'вставил чужую услугу';
exception when insufficient_privilege then null; end $$;

-- Выключил «Принимаю заказы» → пропал из поиска, профиль остаётся
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update people set accepting = false where id = auth.uid();
set role anon;
do $$ begin
  if (select count(*) from search_helpers(1)) <> 0 then raise exception 'выключенный в поиске'; end if;
  if (select count(*) from public_helpers) <> 1 then raise exception 'профиль пропал'; end if;
end $$;

-- ===================== Шаг 4: счета и оплата =====================
reset role;
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-00000000000e', '972500000003');  -- помощник Мая
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
update people set name = 'Мая', city_id = 1, is_adult = true, accepted_rules_at = now(), is_helper = true where id = auth.uid();
insert into services (helper_id, title, category, unit, price) values (auth.uid(), 'Покупки', 'shop', 'hour', 55);
select finish_onboarding();
do $$ begin perform create_invoice('Покупки', 5000); raise exception 'счёт без выплат';
exception when others then if sqlerrm <> 'payouts_not_connected' then raise; end if; end $$;
reset role;
update people set payout_status = 'pending' where id = '00000000-0000-0000-0000-00000000000e';
set role authenticated;
do $$ begin perform create_invoice('Покупки', 1999); raise exception 'счёт меньше 20';
exception when others then if sqlerrm <> 'amount_too_small' then raise; end if; end $$;
create temp table t_inv as select create_invoice('Покупки, 26 ноября', 18000) as id, create_invoice('Второй', 5000) as id2;
grant select on t_inv to anon, authenticated, service_role;
select cancel_invoice((select id2 from t_inv));

-- Клиент открывает ссылку без входа
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ declare r record; begin
  select * into r from get_invoice_public((select id from t_inv));
  if r.amount <> 18000 or r.status <> 'pending' or r.helper_name <> 'Мая' then raise exception 'счёт по ссылке: %', r; end if;
  if (select status from get_invoice_public((select id2 from t_inv))) <> 'cancelled' then raise exception 'отменённый'; end if;
  if (select count(*) from invoices) <> 0 then raise exception 'аноним видит счета'; end if;
end $$;
do $$ begin perform apply_payment((select id from t_inv), '00000000-0000-0000-0000-00000000000b', 'test', 'r1', 900); raise exception 'аноним отметил оплату';
exception when insufficient_privilege then null; end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin perform apply_payment((select id from t_inv), auth.uid(), 'test', 'r1', 900); raise exception 'клиент отметил оплату сам';
exception when insufficient_privilege then null; end $$;

-- Сервер получил сигнал и перепроверил платёж
set role service_role;
do $$ begin
  if not apply_payment((select id from t_inv), '00000000-0000-0000-0000-00000000000b', 'test', 'r1', 900) then raise exception 'оплата не прошла'; end if;
  if apply_payment((select id from t_inv), '00000000-0000-0000-0000-00000000000b', 'test', 'r1', 900) then raise exception 'второй сигнал учтён'; end if;
  if apply_payment((select id2 from t_inv), '00000000-0000-0000-0000-00000000000e', 'test', 'r2', 0) then raise exception 'оплатил свой счёт'; end if;
end $$;
set role anon;
do $$ begin
  if (select paid_count from public_helpers where name = 'Мая') <> 1 then raise exception 'счётчик не вырос'; end if;
end $$;
set role authenticated;
do $$ begin
  if (select count(*) from invoices) <> 1 then raise exception 'клиент не видит оплаченный счёт'; end if;
  if not (select paid_by_me from get_invoice_public((select id from t_inv))) then raise exception 'paid_by_me'; end if;
end $$;
set role service_role;
do $$ begin
  if not apply_refund((select id from t_inv), 'chargeback') then raise exception 'возврат'; end if;
end $$;
set role anon;
do $$ begin
  if (select paid_count from public_helpers where name = 'Мая') <> 0 then raise exception 'счётчик не уменьшился'; end if;
end $$;
reset role;

-- ===================== Шаг 5: отзывы вслепую =====================
-- Новый оплаченный счёт: Мая (помощник) ← Нина (клиент b)
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
create temp table t_rv as select create_invoice('Покупки', 6000) as id;
grant select on t_rv to anon, authenticated, service_role;
set role service_role;
select apply_payment((select id from t_rv), '00000000-0000-0000-0000-00000000000b', 'test', 'r3', 300);

-- Нина пишет первой — отзыв скрыт
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if (select can_write from review_state((select id from t_rv))) is not true then raise exception 'клиент не может писать'; end if;
end $$;
do $$ begin perform submit_review((select id from t_rv), 5, 'в обход модерации'); raise exception 'отзыв в обход сервера';
exception when insufficient_privilege then null; end $$;
set role service_role;
do $$ begin
  if submit_review_as('00000000-0000-0000-0000-00000000000b', (select id from t_rv), 5, 'Всё купила, спасибо', 'ok') <> 'hidden' then raise exception 'должен быть скрыт'; end if;
end $$;
do $$ begin perform submit_review_as('00000000-0000-0000-0000-00000000000b', (select id from t_rv), 1, 'передумала', 'ok'); raise exception 'второй отзыв';
exception when others then if sqlerrm <> 'already_written' then raise; end if; end $$;
set role authenticated;
do $$ begin
  if (select count(*) from public_reviews) <> 0 then raise exception 'скрытый отзыв виден'; end if;
  if (select count(*) from reviews) <> 1 then raise exception 'автор не видит свой отзыв'; end if;
end $$;
do $$ begin update reviews set rating = 1; raise exception 'отзыв исправлен';
exception when insufficient_privilege then null; end $$;

-- Мая не видит отзыв Нины, пока не напишет свой
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
do $$ begin
  if (select count(*) from reviews) <> 0 then raise exception 'помощник видит чужой отзыв до своего'; end if;
  if (select role from review_state((select id from t_rv))) <> 'helper' then raise exception 'роль'; end if;
end $$;
set role service_role;
do $$ begin
  if submit_review_as('00000000-0000-0000-0000-00000000000e', (select id from t_rv), 4, 'Платит сразу', 'ok') <> 'published' then raise exception 'оба должны опубликоваться'; end if;
end $$;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  if (select count(*) from public_reviews) <> 2 then raise exception 'оба отзыва не видны'; end if;
  if (select rating_avg from public_helpers where name = 'Мая') <> 5 then raise exception 'рейтинг помощника'; end if;
  if (select nth_payment from public_reviews where about_helper) <> 1 then raise exception 'номер оплаты'; end if;
  if (select paid_count from client_profile('00000000-0000-0000-0000-00000000000b')) <> 1 then raise exception 'профиль клиента'; end if;
  if (select rating_avg from client_profile('00000000-0000-0000-0000-00000000000b')) <> 4 then raise exception 'оценка клиента'; end if;
end $$;

-- Ответ: один раз и только своему
set role service_role;
select reply_review_as('00000000-0000-0000-0000-00000000000e', (select id from public_reviews where about_helper), 'Спасибо!', 'ok');
do $$ begin perform reply_review_as('00000000-0000-0000-0000-00000000000e', (select id from public_reviews where about_helper), 'ещё раз', 'ok'); raise exception 'второй ответ';
exception when others then if sqlerrm <> 'cannot_reply' then raise; end if; end $$;
do $$ begin perform reply_review_as('00000000-0000-0000-0000-00000000000b', (select id from public_reviews where about_helper), 'чужой', 'ok'); raise exception 'ответ на чужой отзыв';
exception when others then if sqlerrm <> 'cannot_reply' then raise; end if; end $$;

-- Прошло 14 дней: написавший один публикуется, второй уже не может
reset role;
update invoices set paid_at = now() - interval '15 days' where id = (select id from t_inv);
set role service_role;
do $$ begin perform submit_review_as('00000000-0000-0000-0000-00000000000e', (select id from t_inv), 5, 'поздно', 'ok'); raise exception 'отзыв после 14 дней';
exception when others then if sqlerrm not in ('too_late', 'not_found') then raise; end if; end $$;
reset role;

-- ===================== Шаг 6: модерация, жалобы, баны =====================
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
do $$ begin update people set about = 'мат' where id = auth.uid(); raise exception '«о себе» в обход модерации';
exception when insufficient_privilege then null; end $$;
do $$ begin update works set status = 'ready'; raise exception 'работа опубликована в обход модерации';
exception when insufficient_privilege then null; end $$;
-- Нина жалуется на отзыв Маи о ней
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
insert into reports (target_review, reason) values ((select id from public_reviews where not about_helper), 'abuse');
create temp table t_rep as select id from reports where target_review is not null;
grant select on t_rep to anon, authenticated, service_role;
-- Не-админ не может решать жалобы
set role service_role;
do $$ begin perform admin_decide_report('00000000-0000-0000-0000-00000000000b', (select id from t_rep), 'removed', null); raise exception 'не-админ решил жалобу';
exception when others then if sqlerrm <> 'not_admin' then raise; end if; end $$;
reset role;
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-0000000000ad', '972500000009');
update people set is_admin = true, name = 'Админ' where id = '00000000-0000-0000-0000-0000000000ad';
set role service_role;
select admin_decide_report('00000000-0000-0000-0000-0000000000ad', (select id from t_rep), 'removed', null);
do $$ begin perform admin_decide_report('00000000-0000-0000-0000-0000000000ad', (select id from t_rep), 'dismissed', null); raise exception 'жалоба решена дважды';
exception when others then if sqlerrm <> 'not_found' then raise; end if; end $$;
set role anon;
do $$ begin
  if (select count(*) from public_reviews where not about_helper) <> 0 then raise exception 'удалённый по жалобе отзыв виден'; end if;
  if (select paid_count from public_helpers where name = 'Мая') <> 1 then raise exception 'оплата в счётчике должна остаться'; end if;
end $$;
-- Бан помощника: пропадает отовсюду, неоплаченные счета отменяются
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
create temp table t_pend as select create_invoice('Ещё', 3000) as id;
grant select on t_pend to anon, authenticated, service_role;
set role service_role;
select admin_ban('00000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-00000000000e', 'мошенничество', false);
do $$ begin
  if (select status from invoices where id = (select id from t_pend)) <> 'cancelled' then raise exception 'счёт не отменён'; end if;
end $$;
set role anon;
do $$ begin
  if exists (select 1 from public_helpers where name = 'Мая') then raise exception 'забаненный помощник виден'; end if;
  if (select count(*) from get_invoice_public((select id from t_pend))) <> 0 then raise exception 'счёт забаненного открывается'; end if;
end $$;
set role service_role;
select admin_unban('00000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-00000000000e');
reset role;

-- Удаление аккаунта
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select anonymize_my_account();
set role anon;
do $$ begin
  if exists (select 1 from public_helpers where id = '00000000-0000-0000-0000-00000000000a') then raise exception 'удалённый виден'; end if;
  if (select name from public_people where id = '00000000-0000-0000-0000-00000000000a') is not null then raise exception 'имя осталось'; end if;
end $$;
reset role;
select action from audit_log order by id;
\echo 'ВСЕ ПРОВЕРКИ ПРОШЛИ'
