-- Шаг 8: иврит. Где показывается город, отдаём и название на иврите.

-- Новая колонка в конце представления — так create or replace view разрешает.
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
       ) end as nth_payment,
       ac.name_he as author_city_he
from public.visible_reviews v
join public.people a on a.id = v.author_id
left join public.cities ac on ac.id = a.city_id
join public.people s on s.id = v.subject_id;

-- У функции меняется результат — пересоздаём.
drop function public.client_profile(uuid);
create function public.client_profile(p_id uuid)
returns table (id uuid, name text, photo_path text, city_ru text, paid_count int, helpers_count int,
               rating_avg numeric, review_count int, since timestamptz, city_he text)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.photo_path, c.name_ru,
         (select count(*)::int from public.invoices where client_id = p.id and status = 'paid'),
         (select count(distinct helper_id)::int from public.invoices where client_id = p.id and status = 'paid'),
         (select round(avg(rating)::numeric, 1) from public.visible_reviews where subject_id = p.id and invoice_client_id = p.id),
         (select count(*)::int from public.visible_reviews where subject_id = p.id and invoice_client_id = p.id),
         coalesce((select min(paid_at) from public.invoices where client_id = p.id and status = 'paid'), p.created_at),
         c.name_he
  from public.people p
  left join public.cities c on c.id = p.city_id
  where p.id = p_id and not p.banned and p.deleted_at is null;
$$;
grant execute on function public.client_profile(uuid) to anon, authenticated;
