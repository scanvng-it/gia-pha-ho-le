-- Admin can request a member to re-enter their real name.
create table if not exists public.member_real_name_change_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  requested_by text not null default 'Admin',
  status text not null default 'PENDING' check (status in ('PENDING', 'COMPLETED')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists member_real_name_change_requests_user_status_idx
  on public.member_real_name_change_requests (user_id, status, created_at desc);

alter table public.member_real_name_change_requests enable row level security;
revoke all on public.member_real_name_change_requests from anon;
grant select, insert, update on public.member_real_name_change_requests to authenticated;

drop policy if exists member_real_name_change_requests_admin_insert on public.member_real_name_change_requests;
create policy member_real_name_change_requests_admin_insert
  on public.member_real_name_change_requests
  for insert to authenticated
  with check (public.current_role_name() = 'admin');

drop policy if exists member_real_name_change_requests_member_read_own on public.member_real_name_change_requests;
create policy member_real_name_change_requests_member_read_own
  on public.member_real_name_change_requests
  for select to authenticated
  using (public.current_role_name() = 'member' and user_id = (select auth.uid()));

drop policy if exists member_real_name_change_requests_member_complete_own on public.member_real_name_change_requests;
create policy member_real_name_change_requests_member_complete_own
  on public.member_real_name_change_requests
  for update to authenticated
  using (
    public.current_role_name() = 'member'
    and user_id = (select auth.uid())
    and status = 'PENDING'
  )
  with check (
    public.current_role_name() = 'member'
    and user_id = (select auth.uid())
    and status = 'COMPLETED'
    and completed_at is not null
  );

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'member_real_name_change_requests'
  ) then
    alter publication supabase_realtime add table public.member_real_name_change_requests;
  end if;
end $$;
