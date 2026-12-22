-- Distinguish real-name identities when multiple people share one Supabase login.
alter table public.member_real_name_change_requests
  add column if not exists target_editor_name text not null default '';

create index if not exists member_real_name_change_requests_target_idx
  on public.member_real_name_change_requests (user_id, target_editor_name, status, created_at desc);
