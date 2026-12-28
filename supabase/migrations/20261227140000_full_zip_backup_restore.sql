-- Họ Lê: ZIP backup/restore (chỉ tạo hàm; không tự chạy khôi phục).
-- Gói ZIP và JSON theo cấu trúc tác giả v1.3.0; phần dữ liệu mở rộng đủ 19 bảng Họ Lê.
-- Tệp ảnh được đóng gói/kiểm SHA-256 ở trình duyệt; sau RPC transaction thì app tải ảnh lại.
-- Khôi phục chỉ chạy khi Admin xác nhận đúng số hồ sơ; lỗi ở bất kỳ bảng nào rollback toàn bộ DB.
-- Không chứa mật khẩu; có email/vai trò tài khoản để tham chiếu, không khôi phục auth.users.

create or replace function public._ho_le_zip_tables()
returns text[]
language sql immutable
set search_path = ''
as $$
  select array[
    'members',
    'member_editor_identities',
    'pending_requests',
    'app_settings',
    'print_editions',
    'member_media',
    'member_stories',
    'member_changes',
    'exports',
    'member_confirmations',
    'device_notifications',
    'member_story_proposals',
    'family_chat_messages',
    'announcement_read_receipts',
    'admin_contact_settings',
    'member_login_events',
    'member_app_open_events',
    'member_real_name_change_requests',
    'member_editor_identity_change_requests'
  ]::text[];
$$;

-- Giữ nguyên nguyên tắc checksum của tác giả: app_settings không tính
-- email/số ngày nhắc vào mã kiểm vì khôi phục phải giữ cấu hình project đích.
-- Khi kiểm tra sau INSERT, chỉ tính các cột thực sự có trong file và được nạp.
create or replace function public._ho_le_zip_checksum(
  p_table text,
  p_rows jsonb,
  p_columns text[] default null
)
returns text
language sql immutable
set search_path = ''
as $$
  select md5(coalesce(string_agg(k::text, '|' order by k::text), ''))
  from (
    select case
      when p_columns is null then normalized.row_data
      else (
        select coalesce(jsonb_object_agg(j.key, j.value), '{}'::jsonb)
        from jsonb_each(normalized.row_data) j
        where j.key = any(p_columns)
      )
    end as k
    from (
      select case
        when p_table = 'app_settings' then
          e.value
            - 'admin' - 'member' - 'admin_password' - 'member_password'
            - 'mat_khau' - 'mat_khau_admin' - 'mat_khau_thanh_vien' - 'password'
            - 'reminder_email' - 'reminder_days_before'
        else e.value
      end as row_data
      from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e
    ) normalized
  ) checksums;
$$;

create or replace function public.sao_luu_zip_ho_le()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_table text;
  v_rows jsonb;
  v_count bigint;
  v_tables jsonb := '{}'::jsonb;
  v_check_tables jsonb := '{}'::jsonb;
  v_storage jsonb;
  v_accounts jsonb;
  v_account_counts jsonb;
begin
  if coalesce(public.current_role_name(), '') <> 'admin' then
    raise exception 'Chi Admin duoc sao luu du lieu';
  end if;

  foreach v_table in array public._ho_le_zip_tables() loop
    execute format(
      'select coalesce(jsonb_agg(row_data order by row_data::text), ''[]''::jsonb), count(*) ' ||
      'from (select (to_jsonb(t) - case when %L = ''app_settings'' then ' ||
      'array[''admin'',''member'',''admin_password'',''member_password'',''mat_khau'',''mat_khau_admin'',''mat_khau_thanh_vien'',''password'']::text[] ' ||
      'else array[]::text[] end) as row_data from public.%I t) s',
      v_table, v_table
    ) into v_rows, v_count;

    v_tables := v_tables || jsonb_build_object(v_table, v_rows);
    v_check_tables := v_check_tables || jsonb_build_object(
      v_table,
      jsonb_build_object('so_dong', v_count, 'md5', public._ho_le_zip_checksum(v_table, v_rows, null))
    );
  end loop;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'ten', o.name,
        'byte', coalesce((o.metadata->>'size')::bigint, 0)
      ) order by o.name
    ),
    '[]'::jsonb
  )
  into v_storage
  from storage.objects o
  where o.bucket_id = 'gia-pha-media'
    and coalesce(o.is_delete_marker, false) = false;

  select coalesce(
    jsonb_agg(jsonb_build_object('email', u.email, 'vai_tro', u.raw_app_meta_data->>'role') order by u.email),
    '[]'::jsonb
  ) into v_accounts from auth.users u;

  select coalesce(jsonb_object_agg(role_name, total), '{}'::jsonb)
    into v_account_counts
    from (
      select coalesce(u.raw_app_meta_data->>'role', '(trong)') as role_name, count(*) as total
        from auth.users u group by 1
    ) account_counts;

  return jsonb_build_object(
    'loai', 'sao-luu-gia-pha',
    'phien_ban', 2,
    'luc', now(),
    'nguon', 'fdagqsofhovegsbraxop',
    'kiem', jsonb_build_object('bang', v_check_tables, 'anh', v_storage, 'tai_khoan', v_account_counts),
    'tai_khoan', v_accounts,
    'du_lieu', v_tables
  );
end;
$$;

create or replace function public.khoi_phuc_zip_ho_le(
  p_backup jsonb,
  p_xac_nhan text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_table text;
  v_rows jsonb;
  v_expected_count bigint;
  v_actual_count bigint;
  v_cols text;
  v_columns text[];
  v_actual_rows jsonb;
  v_expected_md5 text;
  v_actual_md5 text;
  v_column text;
  v_sequence text;
  v_sequence_value bigint;
  v_member_count bigint;
  v_result jsonb := '{}'::jsonb;
begin
  if coalesce(public.current_role_name(), '') <> 'admin' then
    raise exception 'Chi Admin duoc khoi phuc du lieu';
  end if;

  if p_backup is null
     or p_backup->>'loai' is distinct from 'sao-luu-gia-pha'
     or coalesce((p_backup->>'phien_ban')::integer, 0) < 2 then
    raise exception 'File khong dung dinh dang sao luu Gia Pha Ho Le';
  end if;

  if p_backup->>'nguon' is distinct from 'fdagqsofhovegsbraxop' then
    raise exception 'Ban sao luu khong thuoc dung project Supabase Gia Pha Ho Le';
  end if;

  -- Kiểm tra đủ toàn bộ bảng và checksum trước khi đụng dữ liệu hiện tại.
  foreach v_table in array public._ho_le_zip_tables() loop
    v_rows := p_backup->'du_lieu'->v_table;
    if jsonb_typeof(v_rows) is distinct from 'array' then
      raise exception 'File thieu bang %', v_table;
    end if;

    v_expected_count := (p_backup->'kiem'->'bang'->v_table->>'so_dong')::bigint;
    if jsonb_array_length(v_rows) <> v_expected_count then
      raise exception 'Bang % khong du so dong', v_table;
    end if;

    if public._ho_le_zip_checksum(v_table, v_rows, null)
       is distinct from p_backup->'kiem'->'bang'->v_table->>'md5' then
      raise exception 'Bang % sai checksum; huy khoi phuc', v_table;
    end if;
  end loop;

  select count(*) into v_member_count from public.members;
  if v_member_count > 0
     and coalesce(trim(p_xac_nhan), '') <> 'GHI DE ' || v_member_count then
    raise exception 'Can go dung: GHI DE %', v_member_count;
  end if;

  -- Chỉ chấp nhận danh sách media đã được tải lên bucket trước đó.
  if jsonb_typeof(p_backup->'kiem'->'anh') is distinct from 'array' then
    raise exception 'File thieu danh sach anh va tep media';
  end if;

  -- Theo luồng của tác giả: giao dịch khôi phục database chạy trước;
  -- ứng dụng tải các tệp trong ZIP lên Storage ngay sau khi RPC thành công.
  -- Không yêu cầu ảnh đã tồn tại trong bucket trước khi bắt đầu khôi phục.

  -- Giữ email nhắc giỗ và số ngày nhắc của project đích như hướng dẫn tác giả.
  create temp table _ho_le_keep_reminder on commit drop as
    select id, reminder_email, reminder_days_before
      from public.app_settings
     where coalesce(trim(reminder_email), '') <> '';

  -- Tắt trigger ghi lịch sử tự động trên members trong lúc phục hồi snapshot;
  -- bảng member_changes trong file sẽ được phục hồi nguyên trạng.
  alter table public.members disable trigger user;
  -- Các trigger nghiệp vụ có thể tự sinh mã hoặc kiểm tra phiên thao tác;
  -- snapshot phải được nạp nguyên trạng, không kích hoạt lại logic tạo mới.
  alter table public.pending_requests disable trigger user;
  alter table public.family_chat_messages disable trigger user;

  execute 'truncate table
    public.announcement_read_receipts,
    public.member_app_open_events,
    public.member_login_events,
    public.member_editor_identity_change_requests,
    public.member_real_name_change_requests,
    public.member_story_proposals,
    public.member_confirmations,
    public.device_notifications,
    public.member_media,
    public.member_stories,
    public.member_changes,
    public.pending_requests,
    public.print_editions,
    public.exports,
    public.family_chat_messages,
    public.admin_contact_settings,
    public.app_settings,
    public.members,
    public.member_editor_identities
    restart identity';

  -- Identity tables are restored only within the same Supabase project,
  -- because their auth_user_id values refer to existing auth.users rows.
  foreach v_table in array public._ho_le_zip_tables() loop
    v_rows := p_backup->'du_lieu'->v_table;
    if jsonb_array_length(v_rows) > 0 then
      select array_agg(c.column_name::text order by c.ordinal_position)
      into v_columns
      from information_schema.columns c
      where c.table_schema = 'public'
        and c.table_name = v_table
        and c.is_generated = 'NEVER'
        and exists (
          select 1 from jsonb_array_elements(v_rows) e
          where e ? c.column_name
        );

      if v_columns is not null then
        select string_agg(format('%I', c.column_name), ', ' order by c.ordinal_position)
          into v_cols
          from information_schema.columns c
         where c.table_schema = 'public'
           and c.table_name = v_table
           and c.column_name = any(v_columns);

        execute format(
          'insert into public.%I (%s) overriding system value ' ||
          'select %s from jsonb_populate_recordset(null::public.%I, $1)',
          v_table, v_cols, v_cols, v_table
        ) using v_rows;
      end if;
    else
      v_columns := null;
    end if;

    execute format(
      'select count(*), coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t',
      v_table
    ) into v_actual_count, v_actual_rows;
    if v_actual_count <> jsonb_array_length(v_rows) then
      raise exception 'Bang % phuc hoi sai so dong', v_table;
    end if;

    -- Đối chiếu lại nội dung sau INSERT; sai bất kỳ cột nào thì rollback cả giao dịch.
    v_expected_md5 := public._ho_le_zip_checksum(v_table, v_rows, v_columns);
    v_actual_md5 := public._ho_le_zip_checksum(v_table, v_actual_rows, v_columns);
    if v_actual_md5 is distinct from v_expected_md5 then
      raise exception 'Bang % nap xong nhung noi dung khac file; huy khoi phuc', v_table;
    end if;
    v_result := v_result || jsonb_build_object(v_table, v_actual_count);
  end loop;

  -- Email nhắc giỗ của project đích được giữ nguyên; các cài đặt gia phả khác
  -- lấy theo snapshot đang khôi phục.
  update public.app_settings dst
     set reminder_email = src.reminder_email,
         reminder_days_before = src.reminder_days_before
    from _ho_le_keep_reminder src
   where dst.id = src.id;

  -- Đặt lại TOÀN BỘ sequence serial/identity của 19 bảng sau khi nạp ID tường minh.
  -- Không chỉ member_login_events: các bảng Họ Lê có thể có sequence riêng.
  foreach v_table in array public._ho_le_zip_tables() loop
    for v_column in
      select c.column_name
        from information_schema.columns c
       where c.table_schema = 'public'
         and c.table_name = v_table
         and (c.is_identity = 'YES' or c.column_default like 'nextval(%')
    loop
      v_sequence := pg_get_serial_sequence(format('public.%I', v_table), v_column);
      if v_sequence is not null then
        execute format(
          'select setval(%L::regclass, coalesce(max(%I)::bigint, 1), count(*) > 0) from public.%I',
          v_sequence, v_column, v_table
        ) into v_sequence_value;
      end if;
    end loop;
  end loop;

  alter table public.family_chat_messages enable trigger user;
  alter table public.pending_requests enable trigger user;
  alter table public.members enable trigger user;

  return jsonb_build_object(
    'restored', v_result,
    'media_files_expected', jsonb_array_length(p_backup->'kiem'->'anh'),
    'current_members_before_restore', v_member_count,
    'warning', 'Tai khoan Supabase Auth khong nam trong ban sao luu.'
  );
exception
  when others then
    -- PostgreSQL tự rollback toàn bộ transaction; trigger state cũng rollback.
    raise;
end;
$$;

revoke execute on function public.sao_luu_zip_ho_le() from public, anon;
revoke execute on function public.khoi_phuc_zip_ho_le(jsonb, text) from public, anon;
grant execute on function public.sao_luu_zip_ho_le() to authenticated;
grant execute on function public.khoi_phuc_zip_ho_le(jsonb, text) to authenticated;

revoke execute on function public._ho_le_zip_tables() from public, anon, authenticated;
revoke execute on function public._ho_le_zip_checksum(text, jsonb, text[]) from public, anon, authenticated;
