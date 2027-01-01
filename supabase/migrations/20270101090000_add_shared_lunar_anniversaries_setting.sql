-- Giỗ chung là dữ liệu độc lập, không tạo hồ sơ giả trong public.members.
-- Quyền đọc/ghi tiếp tục theo RLS hiện có của app_settings:
-- authenticated được đọc; chỉ current_role_name() = 'admin' được ghi.
alter table public.app_settings
  add column if not exists shared_anniversaries jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'app_settings_shared_anniversaries_is_array'
      and conrelid = 'public.app_settings'::regclass
  ) then
    alter table public.app_settings
      add constraint app_settings_shared_anniversaries_is_array
      check (jsonb_typeof(shared_anniversaries) = 'array');
  end if;
end $$;
