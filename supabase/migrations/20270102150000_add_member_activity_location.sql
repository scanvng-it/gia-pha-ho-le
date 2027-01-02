-- Ghi nhận vị trí GPS chỉ khi người dùng đã đồng ý quyền định vị trong phần thời tiết.
-- Các cột nullable để giữ nguyên toàn bộ lịch sử hoạt động cũ.
alter table public.member_login_events
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists location_label text;

alter table public.member_app_open_events
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists location_label text;

comment on column public.member_login_events.latitude is 'GPS latitude captured only after the member accepted weather geolocation.';
comment on column public.member_login_events.longitude is 'GPS longitude captured only after the member accepted weather geolocation.';
comment on column public.member_login_events.location_label is 'Reverse-geocoded locality for the accepted GPS coordinates.';
comment on column public.member_app_open_events.latitude is 'GPS latitude captured only after the member accepted weather geolocation.';
comment on column public.member_app_open_events.longitude is 'GPS longitude captured only after the member accepted weather geolocation.';
comment on column public.member_app_open_events.location_label is 'Reverse-geocoded locality for the accepted GPS coordinates.';
