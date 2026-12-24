-- Migration 0005 (lệnh 048, v1.5.1): chốt 3 điểm an toàn còn lại của lệnh 004 lần 2.
-- Chạy sau 0004. Chạy lại nhiều lần không lỗi, không xóa dữ liệu.
-- Cả file chạy trong 1 giao dịch: một bước kiểm không đạt thì DỪNG, không đổi gì.
--
--  A. save_members phải chặn mọi vai trò khác Admin (chỉ kiểm, không tạo lại hàm).
--  B. app_settings không còn cột mật khẩu dạng chữ (chỉ kiểm, không xóa gì).
--  C. set_member_avatar: ngoài chặn rỗng, đường dẫn ảnh phải nằm đúng thư mục
--     avatars/<mã người>/ trong kho ảnh. App luôn gửi đúng dạng này, nên người
--     dùng không thấy khác; chỉ chặn ai gọi thẳng API gắn ảnh lạ cho người khác.

begin;

do $$
declare
  v_save text;
  v_avatar text;
begin
  select p.prosrc into v_save
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'save_members';
  if v_save is null then
    raise exception 'DUNG: chua co ham save_members. Chay supabase/schema.sql va 0001-0004 truoc.';
  end if;
  if position('current_role_name() <> ''admin''' in v_save) = 0 then
    raise exception 'DUNG: save_members chua chan vai tro khac Admin. Khong chay tiep, bao lai CL.';
  end if;

  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'app_settings'
                and column_name in ('member', 'admin', 'admin_password', 'member_password', 'mat_khau')) then
    raise exception 'DUNG: app_settings con cot mat khau dang chu. Khong chay tiep, bao lai CL.';
  end if;

  select p.prosrc into v_avatar
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'set_member_avatar';
  if v_avatar is null or position('Anh dang cho duyet xoa' in v_avatar) = 0 then
    raise exception 'DUNG: set_member_avatar chua phai ban 0002 (chan anh cho duyet xoa). Chay 0002 truoc.';
  end if;
end $$;

-- C. Bản 0002 + chặn đường dẫn ngoài avatars/<mã người>/.
create or replace function public.set_member_avatar(p_member_id text, p_avatar_url text, p_ten_nguoi_tai text)
returns void language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  if public.current_role_name() not in ('admin','member') then
    raise exception 'Chua dang nhap';
  end if;
  if coalesce(trim(p_ten_nguoi_tai),'') = '' then
    raise exception 'Phai dien ten nguoi tai anh';
  end if;
  if coalesce(trim(p_avatar_url),'') = '' then
    raise exception 'Anh dai dien khong duoc de trong';
  end if;
  if coalesce(p_member_id,'') = ''
     or left(p_avatar_url, length('avatars/' || p_member_id || '/')) <> 'avatars/' || p_member_id || '/'
     or length(p_avatar_url) <= length('avatars/' || p_member_id || '/')
     or position('..' in p_avatar_url) > 0 then
    raise exception 'Duong dan anh dai dien khong hop le';
  end if;
  if not exists (select 1 from public.members where id = p_member_id) then
    raise exception 'Khong co nguoi nay';
  end if;
  if exists (select 1 from public.member_media
              where member_media.member_id = p_member_id and kind = 'avatar'
                and coalesce(xoa_de_xuat_boi,'') <> '') then
    raise exception 'Anh dang cho duyet xoa';
  end if;
  select url into v_old from public.member_media
   where member_media.member_id = p_member_id and kind = 'avatar'
   order by created_at desc limit 1;
  delete from public.member_media
   where member_media.member_id = p_member_id and kind = 'avatar';
  insert into public.member_media(member_id, kind, url, caption)
  values (p_member_id, 'avatar', p_avatar_url, '');
  insert into public.member_changes(member_id, field, old_value, new_value, changed_by, source)
  values (p_member_id, 'avatar_url', v_old, p_avatar_url,
          p_ten_nguoi_tai, 'avatar-' || public.current_role_name());
end $$;

-- Quyền gọi: chỉ người đã đăng nhập, không cho khách (anon).
revoke execute on function public.set_member_avatar(text,text,text) from anon, public;
grant execute on function public.set_member_avatar(text,text,text) to authenticated;
revoke execute on function public.save_members(jsonb) from anon, public;
grant execute on function public.save_members(jsonb) to authenticated;

commit;

-- Kết quả kiểm (dán vào báo cáo): mọi hàm security definer trong public,
-- có kiểm vai trò ở đầu hàm không, anon/authenticated có quyền gọi không.
-- Mong đợi: anon_goi = false ở mọi dòng; kiem_vai_tro = true ở mọi dòng
-- trừ log_member_change (hàm trigger, không gọi thẳng được).
select p.proname as ham,
       (position('current_role_name' in p.prosrc) > 0
        or position('_sl_quyen_ok' in p.prosrc) > 0) as kiem_vai_tro,
       has_function_privilege('anon', p.oid, 'execute') as anon_goi,
       has_function_privilege('authenticated', p.oid, 'execute') as dang_nhap_goi
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.prosecdef
 order by p.proname;
