-- Add the Admin's Zalo phone number to the existing contact settings row.
alter table public.admin_contact_settings
  add column if not exists zalo_phone text;

comment on column public.admin_contact_settings.zalo_phone
  is 'Admin phone number used to open a Zalo chat via https://zalo.me/{phone}';
