create table if not exists public.family_chat_messages (
  id uuid primary key default gen_random_uuid(),
  sender_name text not null check (length(trim(sender_name)) between 1 and 80),
  sender_role text not null default 'member' check (sender_role in ('admin','member')),
  message text not null check (length(trim(message)) between 1 and 3000),
  message_type text not null default 'chat' check (message_type in ('chat','announcement')),
  created_at timestamptz not null default now()
);
alter table public.family_chat_messages enable row level security;
drop policy if exists family_chat_read_all on public.family_chat_messages;
create policy family_chat_read_all on public.family_chat_messages
 for select to authenticated
 using (public.current_role_name() in ('admin','member'));
drop policy if exists family_chat_insert_members on public.family_chat_messages;
create policy family_chat_insert_members on public.family_chat_messages
 for insert to authenticated
 with check (
   public.current_role_name() in ('admin','member')
   and sender_role = public.current_role_name()
   and (message_type <> 'announcement' or public.current_role_name() = 'admin')
 );
create or replace function public.family_chat_set_sender_role()
returns trigger language plpgsql security invoker set search_path = public
as $$
begin
  new.sender_role := public.current_role_name();
  return new;
end;
$$;
drop trigger if exists trg_family_chat_sender_role on public.family_chat_messages;
create trigger trg_family_chat_sender_role
before insert on public.family_chat_messages
for each row execute function public.family_chat_set_sender_role();
create index if not exists idx_family_chat_created_at on public.family_chat_messages (created_at desc);
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'family_chat_messages'
  ) then
    alter publication supabase_realtime add table public.family_chat_messages;
  end if;
end $$;