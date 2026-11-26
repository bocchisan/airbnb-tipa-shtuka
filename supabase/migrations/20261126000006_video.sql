-- Шаг 7: видео работ до 1 минуты.
-- Видео хранит сменный модуль (src/lib/video): при разработке — Supabase Storage, в бою — Cloudflare Stream.
-- В базе — готовые адреса для показа, чтобы экраны не зависели от сервиса.

alter table public.works
  add column play_url text,                                   -- что показывать: файл или встроенный плеер
  add column play_kind text check (play_kind in ('file', 'iframe')),
  add column poster_url text;                                 -- кадр-обложка

-- Хранилище тестового видео. Каждый кладёт файлы только в свою папку.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', true, 104857600, array['video/mp4', 'video/quicktime', 'video/webm', 'image/jpeg'])
on conflict (id) do nothing;

create policy "videos own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "videos own folder delete" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);
