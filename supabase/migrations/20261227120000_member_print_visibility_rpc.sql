-- Cập nhật riêng trạng thái ẩn/hiện theo cách tương thích với schema Họ Lê.
-- Không thay đổi hồ sơ, quan hệ, ảnh, ký ức hoặc các cột thành viên khác.
create or replace function public.set_member_print_visibility(
  p_member_id text,
  p_visible boolean,
  p_changed_by text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_visible boolean;
  v_member public.members%rowtype;
  v_actor text := left(btrim(coalesce(p_changed_by, '')), 120);
begin
  if public.current_role_name() <> 'admin' then
    raise exception 'Chi Admin duoc an/hien thanh vien';
  end if;
  if p_member_id is null or btrim(p_member_id) = '' or p_visible is null then
    raise exception 'Thieu ma thanh vien hoac trang thai hien thi';
  end if;

  select hien_thi_in into v_old_visible
  from public.members
  where id = p_member_id
  for update;

  if not found then
    raise exception 'Khong tim thay thanh vien %', p_member_id;
  end if;

  update public.members
  set hien_thi_in = p_visible,
      version = coalesce(version, 1) + 1,
      updated_at = now(),
      last_changed_by = v_actor,
      last_change_source = 'admin_direct',
      last_change_note = case when p_visible then 'Hiện lại trên phả đồ và bản in' else 'Ẩn khỏi phả đồ và bản in' end,
      last_batch_id = gen_random_uuid()::text,
      last_request_id = ''
  where id = p_member_id
  returning * into v_member;

  if v_old_visible is distinct from p_visible then
    insert into public.member_changes
      (member_id, field, old_value, new_value, changed_by, source, request_id, confirmed_by, batch_id)
    values
      (p_member_id, 'hien_thi_in',
       case when v_old_visible then '1' else '0' end,
       case when p_visible then '1' else '0' end,
       v_actor, 'admin_direct', null, v_member.last_change_note, v_member.last_batch_id);
  end if;

  return to_jsonb(v_member);
end;
$$;

revoke all on function public.set_member_print_visibility(text, boolean, text) from public, anon;
grant execute on function public.set_member_print_visibility(text, boolean, text) to authenticated;
