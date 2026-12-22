-- Allow signed-in family members to read shared print text settings.
-- Keep all writes protected by the existing settings_admin policy.
drop policy if exists app_settings_authenticated_read on public.app_settings;

create policy app_settings_authenticated_read
  on public.app_settings
  for select
  to authenticated
  using (true);
