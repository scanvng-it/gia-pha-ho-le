-- Allow a member to upload/delete only proposal recordings from their own device.
-- Existing admin media-write policy remains unchanged.
drop policy if exists "gia-pha-media member story proposal audio insert" on storage.objects;
create policy "gia-pha-media member story proposal audio insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'gia-pha-media'
  and public.current_role_name() = 'member'
  and (storage.foldername(name))[1] = 'story-proposals'
  and (storage.foldername(name))[2] = coalesce(current_setting('request.headers', true)::jsonb ->> 'x-device-id', '')
  and (storage.foldername(name))[3] = encode(digest(coalesce(current_setting('request.headers', true)::jsonb ->> 'x-device-token',''), 'sha256'), 'hex')
  and (storage.foldername(name))[3] = encode(digest(coalesce(current_setting('request.headers', true)::jsonb ->> 'x-device-token',''), 'sha256'), 'hex')
);

drop policy if exists "gia-pha-media member story proposal audio delete" on storage.objects;
create policy "gia-pha-media member story proposal audio delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'gia-pha-media'
  and public.current_role_name() = 'member'
  and (storage.foldername(name))[1] = 'story-proposals'
  and (storage.foldername(name))[2] = coalesce(current_setting('request.headers', true)::jsonb ->> 'x-device-id', '')
  and (storage.foldername(name))[3] = encode(digest(coalesce(current_setting('request.headers', true)::jsonb ->> 'x-device-token',''), 'sha256'), 'hex')
);
