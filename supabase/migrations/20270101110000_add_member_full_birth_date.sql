-- Additive full date of birth field; existing nam_sinh values remain untouched.
alter table public.members add column if not exists ngay_sinh_day_du text not null default '';

-- Extend the existing version-checked save RPC without changing its validation,
-- version locking, audit context, or permissions.
create or replace function public.save_members(rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb;
  r_id text;
  r_expected_version integer;
  v_new_version integer;
  v_current_version integer;
  v_ord bigint;
  v_doi integer;
  v_vai_tro text;
  v_id_bo text;
  v_id_chong text;
  v_id_me text;
  v_note text;
  v_rule text;
  v_msg text;
  ref_vai_tro text;
  ref_doi integer;
  v_seen text[];
  v_cur text;
  v_next text;
  v_guard integer;
  results jsonb := '[]'::jsonb;
begin
  if public.current_role_name() <> 'admin' then
    raise exception 'Chi Admin duoc luu';
  end if;
  -- rows null / không phải mảng -> không có gì để lưu.
  if rows is null or jsonb_typeof(rows) <> 'array' then
    return results;
  end if;

  for r, v_ord in
    select elem.value, elem.ord
    from jsonb_array_elements(rows) with ordinality as elem(value, ord)
    order by elem.ord
  loop
    r_id := coalesce(r ->> 'id', '');
    r_expected_version := nullif(r ->> 'expected_version', '')::integer;
    v_new_version := null;
    v_current_version := null;

    -- Mục 3: kiểm tra R1/R2/R3/R7 phía máy chủ. Vi phạm -> không ghi
    -- dòng này, trả reason='data_rule' kèm rule + message. Admin bỏ qua
    -- có lý do: last_change_note chứa tiền tố "[Bỏ qua R3 <id>: ...]"
    -- (app ghi) thì cho qua đúng quy tắc đó, lý do nằm trong nhật ký.
    v_doi := coalesce(nullif(r ->> 'doi', '')::integer, 1);
    v_vai_tro := coalesce(r ->> 'vai_tro', 'xuat_dinh');
    v_id_bo := coalesce(r ->> 'id_bo', '');
    v_id_chong := coalesce(r ->> 'id_chong', '');
    v_id_me := coalesce(r ->> 'id_me', '');
    v_note := coalesce(r ->> 'last_change_note', '');
    v_rule := null;
    v_msg := null;

    -- R1: thiếu id / trùng id trong cùng đợt ghi.
    if r_id = '' then
      v_rule := 'R1'; v_msg := 'Thiếu id.';
    elsif v_id_bo = r_id and r_id <> '' then
      v_rule := 'R7'; v_msg := 'Tự làm bố/mẹ của chính mình (vòng lặp bố-con).';
    end if;

    -- R2/R3: chồng (vợ) hoặc bố (con). Tra người tham chiếu trong đợt
    -- ghi trước (nhập CSV thêm cả bố lẫn con), không có mới tra bảng.
    if v_rule is null and v_vai_tro = 'vo_dau' then
      if v_id_chong = '' then
        v_rule := 'R2'; v_msg := 'Vợ/con dâu chưa gắn id_chong.';
      else
        select e.value ->> 'vai_tro', nullif(e.value ->> 'doi', '')::integer
          into ref_vai_tro, ref_doi
          from jsonb_array_elements(rows) as e(value)
          where e.value ->> 'id' = v_id_chong limit 1;
        if not found then
          select vai_tro, doi into ref_vai_tro, ref_doi
            from public.members where id = v_id_chong;
        end if;
        if ref_vai_tro is null then
          v_rule := 'R2'; v_msg := 'id_chong "' || v_id_chong || '" không tồn tại.';
        elsif ref_vai_tro <> 'xuat_dinh' then
          v_rule := 'R2'; v_msg := 'Chồng "' || v_id_chong || '" không phải xuat_dinh.';
        elsif ref_doi <> v_doi then
          v_rule := 'R3'; v_msg := 'Đời vợ (' || v_doi || ') lệch đời chồng (' || ref_doi || ').';
        end if;
      end if;
    elsif v_rule is null and v_doi > 1 then
      if v_id_bo = '' then
        v_rule := 'R2'; v_msg := 'Đời ' || v_doi || ' chưa gắn id_bo.';
      else
        select e.value ->> 'vai_tro', nullif(e.value ->> 'doi', '')::integer
          into ref_vai_tro, ref_doi
          from jsonb_array_elements(rows) as e(value)
          where e.value ->> 'id' = v_id_bo limit 1;
        if not found then
          select vai_tro, doi into ref_vai_tro, ref_doi
            from public.members where id = v_id_bo;
        end if;
        if ref_vai_tro is null then
          v_rule := 'R2'; v_msg := 'id_bo "' || v_id_bo || '" không tồn tại.';
        elsif ref_vai_tro = 'vo_dau' then
          v_rule := 'R2'; v_msg := 'Bố "' || v_id_bo || '" là vo_dau, sai vai trò.';
        elsif ref_doi <> v_doi - 1 then
          -- bố con_gai = nối theo mẹ (HỢI-HOA): hợp lệ, vẫn kiểm đời.
          v_rule := 'R3';
          v_msg := 'Đời con (' || v_doi || ') khác đời bố/mẹ + 1 (' || (ref_doi + 1) || ').';
        end if;
      end if;
    end if;

    -- R2/R3: mẹ (id_me). Mẹ không phải vợ của bố chỉ cảnh báo phía app,
    -- máy chủ không chặn.
    if v_rule is null and v_id_me <> '' then
      if v_id_me = r_id then
        v_rule := 'R2'; v_msg := 'id_me trỏ về chính mình.';
      else
        select e.value ->> 'vai_tro', nullif(e.value ->> 'doi', '')::integer
          into ref_vai_tro, ref_doi
          from jsonb_array_elements(rows) as e(value)
          where e.value ->> 'id' = v_id_me limit 1;
        if not found then
          select vai_tro, doi into ref_vai_tro, ref_doi
            from public.members where id = v_id_me;
        end if;
        if ref_vai_tro is null then
          v_rule := 'R2'; v_msg := 'id_me "' || v_id_me || '" không tồn tại.';
        elsif ref_vai_tro = 'vo_dau' or (ref_vai_tro = 'con_gai' and v_id_bo = v_id_me) then
          if ref_doi <> v_doi - 1 then
            v_rule := 'R3';
            v_msg := 'Đời con (' || v_doi || ') khác đời mẹ + 1 (' || (ref_doi + 1) || ').';
          end if;
        else
          v_rule := 'R2';
          v_msg := 'Mẹ "' || v_id_me || '" phải là vo_dau hoặc mẹ con_gai nối theo mẹ.';
        end if;
      end if;
    end if;

    -- R7: vòng lặp bố-con (đi theo id_bo trong đợt ghi + bảng).
    if v_rule is null and v_id_bo <> '' then
      v_seen := array[r_id];
      v_cur := v_id_bo;
      v_guard := 0;
      while v_cur <> '' and v_guard < 200 loop
        v_guard := v_guard + 1;
        if v_cur = any(v_seen) then
          v_rule := 'R7';
          v_msg := 'Vòng lặp bố-con qua "' || v_cur || '".';
          exit;
        end if;
        v_seen := v_seen || v_cur;
        select coalesce(e.value ->> 'id_bo', '') into v_next
          from jsonb_array_elements(rows) as e(value)
          where e.value ->> 'id' = v_cur limit 1;
        if not found then
          select coalesce(id_bo, '') into v_next
            from public.members where id = v_cur;
        end if;
        v_cur := coalesce(v_next, '');
        v_next := null;
      end loop;
    end if;

    if v_rule is not null
       and v_note not like '%[Bỏ qua ' || v_rule || ' %' then
      results := results || jsonb_build_object(
        'id', r_id, 'ok', false, 'reason', 'data_rule',
        'rule', v_rule, 'message', v_msg);
      continue;
    end if;

    if r_expected_version is null then
      -- Người mới: trùng id thì ON CONFLICT bỏ qua, không ghi đè.
      insert into public.members (
        id, ho_ten, vai_tro, gioi_tinh, doi, id_bo, id_chong, thu_tu,
        trang_thai, nam_sinh, ngay_sinh_day_du, ngay_mat, ngay_gio_am, thong_tin_chong,
        nghe_nghiep, noi_cong_tac, hoc_vi, hoc_ham, giai_thuong,
        so_dien_thoai, dia_chi, ghi_chu, chua_xac_minh, id_me,
        last_changed_by, last_change_source, last_change_note,
        last_batch_id, last_request_id,
        version, updated_at
      ) values (
        r_id,
        coalesce(r ->> 'ho_ten', ''),
        coalesce(r ->> 'vai_tro', 'xuat_dinh'),
        coalesce(r ->> 'gioi_tinh', 'Nam'),
        coalesce(nullif(r ->> 'doi', '')::integer, 1),
        coalesce(r ->> 'id_bo', ''),
        coalesce(r ->> 'id_chong', ''),
        coalesce(nullif(r ->> 'thu_tu', '')::integer, 1),
        coalesce(r ->> 'trang_thai', 'con_song'),
        coalesce(r ->> 'nam_sinh', ''),
        coalesce(r ->> 'ngay_sinh_day_du', ''),
        coalesce(r ->> 'ngay_mat', ''),
        coalesce(r ->> 'ngay_gio_am', ''),
        coalesce(r ->> 'thong_tin_chong', ''),
        coalesce(r ->> 'nghe_nghiep', ''),
        coalesce(r ->> 'noi_cong_tac', ''),
        coalesce(r ->> 'hoc_vi', ''),
        coalesce(r ->> 'hoc_ham', ''),
        coalesce(r ->> 'giai_thuong', ''),
        coalesce(r ->> 'so_dien_thoai', ''),
        coalesce(r ->> 'dia_chi', ''),
        coalesce(r ->> 'ghi_chu', ''),
        coalesce(lower(r ->> 'chua_xac_minh') in ('true', 't', '1', 'yes'), false),
        coalesce(r ->> 'id_me', ''),
        coalesce(r ->> 'last_changed_by', ''),
        coalesce(r ->> 'last_change_source', ''),
        coalesce(r ->> 'last_change_note', ''),
        coalesce(r ->> 'last_batch_id', ''),
        coalesce(r ->> 'last_request_id', ''),
        1, now()
      )
      on conflict (id) do nothing
      returning version into v_new_version;

      if v_new_version is not null then
        results := results || jsonb_build_object(
          'id', r_id, 'ok', true, 'new_version', v_new_version);
      else
        results := results || jsonb_build_object(
          'id', r_id, 'ok', false, 'reason', 'exists');
      end if;
    else
      -- Người đã có: chỉ cập nhật khi version còn khớp bản app đã đọc.
      update public.members set
        id = r_id,
        ho_ten = coalesce(r ->> 'ho_ten', ''),
        vai_tro = coalesce(r ->> 'vai_tro', 'xuat_dinh'),
        gioi_tinh = coalesce(r ->> 'gioi_tinh', 'Nam'),
        doi = coalesce(nullif(r ->> 'doi', '')::integer, 1),
        id_bo = coalesce(r ->> 'id_bo', ''),
        id_chong = coalesce(r ->> 'id_chong', ''),
        thu_tu = coalesce(nullif(r ->> 'thu_tu', '')::integer, 1),
        trang_thai = coalesce(r ->> 'trang_thai', 'con_song'),
        nam_sinh = coalesce(r ->> 'nam_sinh', ''),
        ngay_sinh_day_du = case when r ? 'ngay_sinh_day_du' then coalesce(r ->> 'ngay_sinh_day_du', '') else ngay_sinh_day_du end,
        ngay_mat = coalesce(r ->> 'ngay_mat', ''),
        ngay_gio_am = coalesce(r ->> 'ngay_gio_am', ''),
        thong_tin_chong = coalesce(r ->> 'thong_tin_chong', ''),
        nghe_nghiep = coalesce(r ->> 'nghe_nghiep', ''),
        noi_cong_tac = coalesce(r ->> 'noi_cong_tac', ''),
        hoc_vi = coalesce(r ->> 'hoc_vi', ''),
        hoc_ham = coalesce(r ->> 'hoc_ham', ''),
        giai_thuong = coalesce(r ->> 'giai_thuong', ''),
        so_dien_thoai = coalesce(r ->> 'so_dien_thoai', ''),
        dia_chi = coalesce(r ->> 'dia_chi', ''),
        ghi_chu = coalesce(r ->> 'ghi_chu', ''),
        chua_xac_minh = coalesce(lower(r ->> 'chua_xac_minh') in ('true', 't', '1', 'yes'), false),
        id_me = coalesce(r ->> 'id_me', ''),
        last_changed_by = coalesce(r ->> 'last_changed_by', ''),
        last_change_source = coalesce(r ->> 'last_change_source', ''),
        last_change_note = coalesce(r ->> 'last_change_note', ''),
        last_batch_id = coalesce(r ->> 'last_batch_id', ''),
        last_request_id = coalesce(r ->> 'last_request_id', ''),
        version = version + 1,
        updated_at = now()
      where id = r_id and version = r_expected_version
      returning version into v_new_version;

      if v_new_version is not null then
        results := results || jsonb_build_object(
          'id', r_id, 'ok', true, 'new_version', v_new_version);
      else
        select version into v_current_version
        from public.members where id = r_id;
        if v_current_version is not null then
          results := results || jsonb_build_object(
            'id', r_id, 'ok', false, 'reason', 'version_conflict',
            'current_version', v_current_version);
        else
          results := results || jsonb_build_object(
            'id', r_id, 'ok', false, 'reason', 'missing');
        end if;
      end if;
    end if;
  end loop;

  return results;
end;
$$;

-- Quyền gọi RPC: thu quyền mặc định của public, chỉ authenticated
--     được gọi (thân hàm còn kiểm tra Admin).
revoke all on function public.save_members(jsonb) from public;
grant execute on function public.save_members(jsonb) to authenticated;
