create table if not exists public.announcement_read_receipts (
 id uuid primary key default gen_random_uuid(),
 announcement_id uuid not null references public.family_chat_messages(id) on delete cascade,
 reader_name text not null check (length(trim(reader_name)) between 1 and 80),
 device_id text not null check (length(trim(device_id)) between 1 and 100),
 read_at timestamptz not null default now(),
 unique (announcement_id, device_id)
);
alter table public.announcement_read_receipts enable row level security;
drop policy if exists announcement_receipts_insert_members on public.announcement_read_receipts;
create policy announcement_receipts_insert_members on public.announcement_read_receipts
 for insert to authenticated with check (
  public.current_role_name() in ('admin','member')
  and exists (select 1 from public.family_chat_messages m where m.id=announcement_id and m.message_type='announcement' and m.sender_role='admin')
 );
drop policy if exists announcement_receipts_read_admin on public.announcement_read_receipts;
create policy announcement_receipts_read_admin on public.announcement_read_receipts
 for select to authenticated using (public.current_role_name()='admin');
grant select, insert on public.announcement_read_receipts to authenticated;
create index if not exists idx_announcement_receipts_announcement on public.announcement_read_receipts(announcement_id,read_at);
do $$ begin
 if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='announcement_read_receipts') then
  alter publication supabase_realtime add table public.announcement_read_receipts;
 end if;
end $$;