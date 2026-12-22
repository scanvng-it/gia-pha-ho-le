-- Tách nhật ký hoạt động và yêu cầu khai báo lại theo đúng trình duyệt/thiết bị.
-- Cột nullable để giữ nguyên toàn bộ lịch sử cũ; không gán đoán thiết bị cho dữ liệu cũ.
alter table public.member_login_events
  add column if not exists device_id uuid;

alter table public.member_app_open_events
  add column if not exists device_id uuid;

alter table public.member_real_name_change_requests
  add column if not exists device_id uuid;

create index if not exists member_login_events_device_month_idx
  on public.member_login_events (device_id, created_at desc);

create index if not exists member_app_open_events_device_month_idx
  on public.member_app_open_events (device_id, created_at desc);

create index if not exists member_real_name_change_requests_device_pending_idx
  on public.member_real_name_change_requests (user_id, editor_id, device_id, status);

comment on column public.member_login_events.device_id is
  'Stable browser/device UUID used to separate member activity rows.';
comment on column public.member_app_open_events.device_id is
  'Stable browser/device UUID used to separate member activity rows.';
comment on column public.member_real_name_change_requests.device_id is
  'Browser/device UUID targeted by an Admin real-name reconfirmation request.';
