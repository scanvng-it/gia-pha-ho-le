-- Shared recurring lunar anniversaries for ancestors with unknown exact death dates.
-- These records are intentionally separate from public.members.
create table if not exists public.shared_lunar_anniversaries (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 160),
  description text not null default '',
  lunar_day smallint not null check (lunar_day between 1 and 30),
  lunar_month smallint not null check (lunar_month between 1 and 12),
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists shared_lunar_anniversaries_lunar_date_idx
  on public.shared_lunar_anniversaries (lunar_month, lunar_day);

alter table public.shared_lunar_anniversaries enable row level security;

drop policy if exists shared_lunar_anniversaries_read on public.shared_lunar_anniversaries;
create policy shared_lunar_anniversaries_read
  on public.shared_lunar_anniversaries
  for select to authenticated
  using (public.current_role_name() in ('admin', 'member'));

drop policy if exists shared_lunar_anniversaries_admin_insert on public.shared_lunar_anniversaries;
create policy shared_lunar_anniversaries_admin_insert
  on public.shared_lunar_anniversaries
  for insert to authenticated
  with check (public.current_role_name() = 'admin');

drop policy if exists shared_lunar_anniversaries_admin_update on public.shared_lunar_anniversaries;
create policy shared_lunar_anniversaries_admin_update
  on public.shared_lunar_anniversaries
  for update to authenticated
  using (public.current_role_name() = 'admin')
  with check (public.current_role_name() = 'admin');

drop policy if exists shared_lunar_anniversaries_admin_delete on public.shared_lunar_anniversaries;
create policy shared_lunar_anniversaries_admin_delete
  on public.shared_lunar_anniversaries
  for delete to authenticated
  using (public.current_role_name() = 'admin');

grant select, insert, update, delete on public.shared_lunar_anniversaries to authenticated;
