-- Rate Đi Bạn — bucket ảnh nhân vật trên Supabase Storage
-- Bucket công khai, giới hạn 3MB và chỉ nhận JPEG/PNG/WebP.
-- Người dùng đã đăng nhập ẩn danh (role authenticated) được tải ảnh lên theo khóa NĂM/uuid.ext.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'characters',
  'characters',
  true,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "characters_public_read" on storage.objects;
create policy "characters_public_read"
  on storage.objects
  for select
  to public
  using (bucket_id = 'characters');

drop policy if exists "characters_authenticated_upload" on storage.objects;
create policy "characters_authenticated_upload"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'characters'
    and name ~ '^[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  );
