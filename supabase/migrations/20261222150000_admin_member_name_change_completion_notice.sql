-- Store the name actually entered by the member and let Admin read completion status.
alter table public.member_real_name_change_requests
  add column if not exists completed_editor_name text not null default '';

drop policy if exists member_real_name_change_requests_admin_read on public.member_real_name_change_requests;
create policy member_real_name_change_requests_admin_read
  on public.member_real_name_change_requests
  for select to authenticated
  using (public.current_role_name() = 'admin');
