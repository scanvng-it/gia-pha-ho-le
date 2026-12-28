-- Gia Phả Họ Lê: port phần kiểm tra đường dẫn ảnh đại diện từ tác giả v1.5.1.
-- Chỉ tạo migration để chuẩn bị; KHÔNG tự chạy trên Supabase.
-- An toàn: kiểm tra hàm hiện có trước khi thay; toàn bộ thay đổi trong một transaction.

begin;

do $$
declare
  v_avatar text;
begin
  select p.prosrc into v_avatar
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'set_member_avatar'
     and pg_get_function_identity_arguments(p.oid) = 'p_member_id text, p_avatar_url text, p_ten_nguoi_tai text';

  if v_avatar is null then
    raise exception 'DUNG: chua co ham set_member_avatar(text,text,text); khong thay doi gi.';
  end if;
  if position('Phai dien ten nguoi tai anh' in v_avatar) = 0
     or position('Anh dang cho duyet xoa' in v_avatar) = 0
     or position('xoa_de_xuat_boi' in v_avatar) = 0 then
    raise exception 'DUNG: ham set_member_avatar chua co day du bao ve anh cho duyet xoa; can doi chieu truoc khi cap nhat.';
  end if;
end $$;

create or replace function public.set_member_avatar(
  p_member_id text,
  p_avatar_url text,
  p_ten_nguoi_tai text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old text;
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
  -- Giữ nguyên bảo vệ của tác giả: không đổi ảnh đang chờ Admin duyệt xóa.
  if exists (
    select 1 from public.member_media
     where member_media.member_id = p_member_id
       and kind = 'avatar'
       and coalesce(xoa_de_xuat_boi, '') <> ''
  ) then
    raise exception 'Anh dang cho duyet xoa';
  end if;

  select url into v_old
    from public.member_media
   where member_media.member_id = p_member_id
     and kind = 'avatar'
   order by created_at desc
   limit 1;

  delete from public.member_media
   where member_media.member_id = p_member_id
     and kind = 'avatar';

  insert into public.member_media(member_id, kind, url, caption)
  values (p_member_id, 'avatar', p_avatar_url, '');

  insert into public.member_changes(member_id, field, old_value, new_value, changed_by, source)
  values (
    p_member_id,
    'avatar_url',
    v_old,
    p_avatar_url,
    p_ten_nguoi_tai,
    'avatar-' || public.current_role_name()
  );
end $$;

revoke execute on function public.set_member_avatar(text,text,text) from anon, public;
grant execute on function public.set_member_avatar(text,text,text) to authenticated;

commit;
