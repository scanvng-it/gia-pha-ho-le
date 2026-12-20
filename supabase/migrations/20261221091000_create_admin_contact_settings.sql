create table if not exists public.admin_contact_settings (
  id text primary key default 'default',
  facebook_url text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.admin_contact_settings enable row level security;
drop policy if exists admin_contact_settings_read_members on public.admin_contact_settings;
create policy admin_contact_settings_read_members
  on public.admin_contact_settings for select to authenticated
  using (current_role_name() = any (array['admin','member']));
drop policy if exists admin_contact_settings_write_admin on public.admin_contact_settings;
create policy admin_contact_settings_write_admin
  on public.admin_contact_settings for all to authenticated
  using (current_role_name() = 'admin')
  with check (current_role_name() = 'admin');
insert into public.admin_contact_settings (id, facebook_url)
values ('default', '')
on conflict (id) do nothing;
