-- Bind each editor-identity change request to the browser/device that submitted it.
-- Existing rows remain NULL and are deliberately not eligible for automatic switching.
alter table public.member_editor_identity_change_requests
  add column if not exists request_device_id uuid;

create index if not exists member_editor_identity_change_requests_device_idx
  on public.member_editor_identity_change_requests (auth_user_id, request_device_id, current_editor_id, requested_at desc);

comment on column public.member_editor_identity_change_requests.request_device_id is
  'Browser/device identity that submitted this request; used with request ID and current editor identity to prevent cross-device approval application.';
