-- Stable editor identities are separate from Supabase Auth users.
-- Additive only: existing activity and genealogy records remain untouched.
create table if not exists public.member_editor_identities (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  editor_name text not null check (char_length(btrim(editor_name)) between 1 and 80),
  normalized_editor_name text generated always as (
    lower(btrim(editor_name))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index if not exists member_editor_identities_auth_user_idx
  on public.member_editor_identities (auth_user_id, last_used_at desc nulls last);

alter table public.member_editor_identities enable row level security;

drop policy if exists member_editor_identities_select_own on public.member_editor_identities;
create policy member_editor_identities_select_own
  on public.member_editor_identities for select to authenticated
  using (auth_user_id = auth.uid() or public.current_role_name() = 'admin');

drop policy if exists member_editor_identities_insert_own on public.member_editor_identities;
create policy member_editor_identities_insert_own
  on public.member_editor_identities for insert to authenticated
  with check (auth_user_id = auth.uid() and public.current_role_name() = 'member');

drop policy if exists member_editor_identities_update_own on public.member_editor_identities;
drop policy if exists member_editor_identities_admin_update on public.member_editor_identities;
create policy member_editor_identities_admin_update
  on public.member_editor_identities for update to authenticated
  using (public.current_role_name() = 'admin')
  with check (public.current_role_name() = 'admin');


alter table public.member_login_events
  add column if not exists editor_id uuid references public.member_editor_identities(id) on delete set null;
alter table public.member_app_open_events
  add column if not exists editor_id uuid references public.member_editor_identities(id) on delete set null;
alter table public.member_real_name_change_requests
  add column if not exists editor_id uuid references public.member_editor_identities(id) on delete set null;

drop policy if exists member_editor_identities_member_reentry_update on public.member_editor_identities;
create policy member_editor_identities_member_reentry_update
  on public.member_editor_identities for update to authenticated
  using (
    auth_user_id = auth.uid()
    and exists (
      select 1 from public.member_real_name_change_requests r
      where r.editor_id = member_editor_identities.id
        and r.user_id = auth.uid()
        and r.status = 'PENDING'
    )
  )
  with check (auth_user_id = auth.uid());


create index if not exists member_login_events_editor_created_idx
  on public.member_login_events (editor_id, created_at desc);
create index if not exists member_app_open_events_editor_created_idx
  on public.member_app_open_events (editor_id, created_at desc);
create index if not exists member_real_name_change_requests_editor_status_idx
  on public.member_real_name_change_requests (editor_id, status, created_at desc);

-- Backfill one stable identity for each distinct declared name under the same
-- shared Auth login, then attach historical activity without changing its content.
with declared_names as (
  select user_id as auth_user_id, min(btrim(member_name)) as editor_name,
         lower(btrim(member_name)) as normalized_name
  from (
    select user_id, member_name from public.member_login_events
    where role = 'member' and user_id is not null and nullif(btrim(member_name), '') is not null
    union all
    select user_id, member_name from public.member_app_open_events
    where role = 'member' and user_id is not null and nullif(btrim(member_name), '') is not null
  ) activity
  group by user_id, lower(btrim(member_name))
)
insert into public.member_editor_identities (auth_user_id, editor_name)
select d.auth_user_id, d.editor_name
from declared_names d
where not exists (
  select 1 from public.member_editor_identities i
  where i.auth_user_id = d.auth_user_id
    and i.normalized_editor_name = d.normalized_name
);

update public.member_login_events e
set editor_id = i.id
from public.member_editor_identities i
where e.editor_id is null
  and e.user_id = i.auth_user_id
  and lower(btrim(e.member_name)) = i.normalized_editor_name;

update public.member_app_open_events e
set editor_id = i.id
from public.member_editor_identities i
where e.editor_id is null
  and e.user_id = i.auth_user_id
  and lower(btrim(e.member_name)) = i.normalized_editor_name;

grant select, insert, update on public.member_editor_identities to authenticated;

comment on table public.member_editor_identities is
  'Stable per-person editor identity; deliberately independent of shared Supabase Auth user_id.';
