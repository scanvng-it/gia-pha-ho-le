-- Repair the four profile fields omitted by save_members and include them in the audit trigger.
do $migration$
declare
  v_save text;
  v_log text;
  v_suffix text := '  return new;' || E'\nend;\n$function$';
  v_block text;
begin
  select pg_get_functiondef('public.save_members(jsonb)'::regprocedure) into v_save;

  v_save := replace(v_save,
    'trang_thai, nam_sinh, ngay_sinh_day_du, ngay_mat, ngay_gio_am, thong_tin_chong,',
    'trang_thai, nam_sinh, ngay_sinh_day_du, biet_danh, ngay_mat, ngay_gio_am, noi_an_tang, link_ban_do, lien_he_facebook, thong_tin_chong,');

  v_save := replace(v_save,
    '        coalesce(r ->> ''ngay_sinh_day_du'', ''''),',
    '        coalesce(r ->> ''ngay_sinh_day_du'', ''''),' || E'\n' ||
    '        coalesce(r ->> ''biet_danh'', ''''),');

  v_save := replace(v_save,
    '        coalesce(r ->> ''ngay_gio_am'', ''''),' || E'\n' ||
    '        coalesce(r ->> ''thong_tin_chong'', ''''),',
    '        coalesce(r ->> ''ngay_gio_am'', ''''),' || E'\n' ||
    '        coalesce(r ->> ''noi_an_tang'', ''''),' || E'\n' ||
    '        coalesce(r ->> ''link_ban_do'', ''''),' || E'\n' ||
    '        coalesce(r ->> ''lien_he_facebook'', ''''),' || E'\n' ||
    '        coalesce(r ->> ''thong_tin_chong'', ''''),');

  v_save := replace(v_save,
    '        ngay_sinh_day_du = case when r ? ''ngay_sinh_day_du'' then coalesce(r ->> ''ngay_sinh_day_du'', '''') else ngay_sinh_day_du end,',
    '        ngay_sinh_day_du = case when r ? ''ngay_sinh_day_du'' then coalesce(r ->> ''ngay_sinh_day_du'', '''') else ngay_sinh_day_du end,' || E'\n' ||
    '        biet_danh = case when r ? ''biet_danh'' then coalesce(r ->> ''biet_danh'', '''') else biet_danh end,');

  v_save := replace(v_save,
    '        ngay_gio_am = coalesce(r ->> ''ngay_gio_am'', ''''),' || E'\n' ||
    '        thong_tin_chong = coalesce(r ->> ''thong_tin_chong'', ''''),',
    '        ngay_gio_am = coalesce(r ->> ''ngay_gio_am'', ''''),' || E'\n' ||
    '        noi_an_tang = case when r ? ''noi_an_tang'' then coalesce(r ->> ''noi_an_tang'', '''') else noi_an_tang end,' || E'\n' ||
    '        link_ban_do = case when r ? ''link_ban_do'' then coalesce(r ->> ''link_ban_do'', '''') else link_ban_do end,' || E'\n' ||
    '        lien_he_facebook = case when r ? ''lien_he_facebook'' then coalesce(r ->> ''lien_he_facebook'', '''') else lien_he_facebook end,' || E'\n' ||
    '        thong_tin_chong = coalesce(r ->> ''thong_tin_chong'', ''''),');

  if position('biet_danh' in v_save) = 0
     or position('noi_an_tang' in v_save) = 0
     or position('link_ban_do' in v_save) = 0
     or position('lien_he_facebook' in v_save) = 0
     or position('        noi_an_tang = case when r ? ''noi_an_tang''' in v_save) = 0
     or position('        link_ban_do = case when r ? ''link_ban_do''' in v_save) = 0
     or position('        lien_he_facebook = case when r ? ''lien_he_facebook''' in v_save) = 0 then
    raise exception 'Không tạo được câu lệnh save_members hợp lệ; dừng migration.';
  end if;
  execute v_save;

  select pg_get_functiondef('public.log_member_change()'::regprocedure) into v_log;

  if position('old.biet_danh is distinct from new.biet_danh' in v_log) = 0 then
    v_block := '  if old.biet_danh is distinct from new.biet_danh then' || E'\n' ||
      '    insert into public.member_changes (member_id, field, old_value, new_value, changed_by, source, request_id, confirmed_by, batch_id)' || E'\n' ||
      '    values (new.id, ''biet_danh'', old.biet_danh, new.biet_danh, ctx_changed_by, ctx_source, ctx_request_id, ctx_confirmed_by, ctx_batch_id);' || E'\n' ||
      '  end if;' || E'\n';
    v_log := replace(v_log, v_suffix, v_block || v_suffix);
  end if;
  if position('old.noi_an_tang is distinct from new.noi_an_tang' in v_log) = 0 then
    v_block := '  if old.noi_an_tang is distinct from new.noi_an_tang then' || E'\n' ||
      '    insert into public.member_changes (member_id, field, old_value, new_value, changed_by, source, request_id, confirmed_by, batch_id)' || E'\n' ||
      '    values (new.id, ''noi_an_tang'', old.noi_an_tang, new.noi_an_tang, ctx_changed_by, ctx_source, ctx_request_id, ctx_confirmed_by, ctx_batch_id);' || E'\n' ||
      '  end if;' || E'\n';
    v_log := replace(v_log, v_suffix, v_block || v_suffix);
  end if;
  if position('old.link_ban_do is distinct from new.link_ban_do' in v_log) = 0 then
    v_block := '  if old.link_ban_do is distinct from new.link_ban_do then' || E'\n' ||
      '    insert into public.member_changes (member_id, field, old_value, new_value, changed_by, source, request_id, confirmed_by, batch_id)' || E'\n' ||
      '    values (new.id, ''link_ban_do'', old.link_ban_do, new.link_ban_do, ctx_changed_by, ctx_source, ctx_request_id, ctx_confirmed_by, ctx_batch_id);' || E'\n' ||
      '  end if;' || E'\n';
    v_log := replace(v_log, v_suffix, v_block || v_suffix);
  end if;
  if position('old.lien_he_facebook is distinct from new.lien_he_facebook' in v_log) = 0 then
    v_block := '  if old.lien_he_facebook is distinct from new.lien_he_facebook then' || E'\n' ||
      '    insert into public.member_changes (member_id, field, old_value, new_value, changed_by, source, request_id, confirmed_by, batch_id)' || E'\n' ||
      '    values (new.id, ''lien_he_facebook'', old.lien_he_facebook, new.lien_he_facebook, ctx_changed_by, ctx_source, ctx_request_id, ctx_confirmed_by, ctx_batch_id);' || E'\n' ||
      '  end if;' || E'\n';
    v_log := replace(v_log, v_suffix, v_block || v_suffix);
  end if;

  if position('old.lien_he_facebook is distinct from new.lien_he_facebook' in v_log) = 0 then
    raise exception 'Không thể mở rộng trigger nhật ký; dừng migration.';
  end if;
  execute v_log;
end;
$migration$;