-- Member requests to switch the active Tên người sửa identity.
-- Approval/rejection is performed by Admin; no self-service identity switching.
create table if not exists public.member_editor_identity_change_requests (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  current_editor_id uuid references public.member_editor_identities(id) on delete set null,
  requested_editor_id uuid references public.member_editor_identities(id) on delete set null,
  requested_editor_name text not null default '',
  reason text not null default '',
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED','COMPLETED')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text,
  admin_note text
);

create index if not exists member_editor_identity_change_requests_pending_idx
  on public.member_editor_identity_change_requests (status, requested_at desc);
create index if not exists member_editor_identity_change_requests_member_idx
  on public.member_editor_identity_change_requests (auth_user_id, status, requested_at desc);

alter table public.member_editor_identity_change_requests enable row level security;

drop policy if exists member_editor_identity_change_requests_member_read on public.member_editor_identity_change_requests;
create policy member_editor_identity_change_requests_member_read
  on public.member_editor_identity_change_requests for select to authenticated
  using (auth_user_id = auth.uid() or public.current_role_name() = 'admin');

drop policy if exists member_editor_identity_change_requests_member_insert on public.member_editor_identity_change_requests;
create policy member_editor_identity_change_requests_member_insert
  on public.member_editor_identity_change_requests for insert to authenticated
  with check (
    auth_user_id = auth.uid()
    and public.current_role_name() = 'member'
    and status = 'PENDING'
    and exists (
      select 1 from public.member_editor_identities i
      where i.id = current_editor_id and i.auth_user_id = auth.uid()
    )
    and exists (
      select 1 from public.member_editor_identities i
      where i.id = requested_editor_id and i.auth_user_id = auth.uid()
    )
  );

drop policy if exists member_editor_identity_change_requests_admin_update on public.member_editor_identity_change_requests;
create policy member_editor_identity_change_requests_admin_update
  on public.member_editor_identity_change_requests for update to authenticated
  using (public.current_role_name() = 'admin')
  with check (public.current_role_name() = 'admin');

grant select, insert, update on public.member_editor_identity_change_requests to authenticated;

comment on table public.member_editor_identity_change_requests is
  'Member requests Admin approval before changing the active editor identity.';
