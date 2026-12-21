-- Add the per-member Facebook/Messenger URL to the version-checked save RPC.
-- The members column already exists; the RPC previously omitted it from INSERT/UPDATE,
-- so approved proposals appeared successful but the link was never persisted.
do $$
declare
  fn text;
  old_columns text := 'biet_danh, noi_an_tang, link_ban_do,' || chr(10) || '        xac_nhan';
  new_columns text := 'biet_danh, noi_an_tang, link_ban_do, lien_he_facebook,' || chr(10) || '        xac_nhan';
  old_values text := 'case when coalesce(r ->> ''link_ban_do'', '''') ~* ''^https://[^[:space:]]+$''' || chr(10) ||
    '             then left(r ->> ''link_ban_do'', 1000) else '''' end,' || chr(10) ||
    '        case when coalesce(r ->> ''xac_nhan'', ''chua'')';
  new_values text := 'case when coalesce(r ->> ''link_ban_do'', '''') ~* ''^https://[^[:space:]]+$''' || chr(10) ||
    '             then left(r ->> ''link_ban_do'', 1000) else '''' end,' || chr(10) ||
    '        case when coalesce(r ->> ''lien_he_facebook'', '''') ~* ''^https://[^[:space:]]+$''' || chr(10) ||
    '             then left(r ->> ''lien_he_facebook'', 500) else '''' end,' || chr(10) ||
    '        case when coalesce(r ->> ''xac_nhan'', ''chua'')';
  old_update text := '          else '''' end,' || chr(10) ||
    '        -- Mục 4: giữ trạng thái xác nhận app gửi kèm;';
  new_update text := '          else '''' end,' || chr(10) ||
    '        lien_he_facebook = case' || chr(10) ||
    '          when not (r ? ''lien_he_facebook'') then lien_he_facebook' || chr(10) ||
    '          when coalesce(r ->> ''lien_he_facebook'', '''') ~* ''^https://[^[:space:]]+$'' then left(r ->> ''lien_he_facebook'', 500)' || chr(10) ||
    '          else '''' end,' || chr(10) ||
    '        -- Mục 4: giữ trạng thái xác nhận app gửi kèm;';
begin
  fn := pg_get_functiondef('public.save_members(jsonb)'::regprocedure);
  if position(old_columns in fn) = 0 then raise exception 'Không tìm thấy đoạn cột INSERT của save_members'; end if;
  if position(old_values in fn) = 0 then raise exception 'Không tìm thấy đoạn giá trị INSERT của save_members'; end if;
  if position(old_update in fn) = 0 then raise exception 'Không tìm thấy đoạn UPDATE của save_members'; end if;
  fn := replace(fn, old_columns, new_columns);
  fn := replace(fn, old_values, new_values);
  fn := replace(fn, old_update, new_update);
  execute fn;
end $$;
