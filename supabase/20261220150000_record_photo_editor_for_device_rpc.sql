-- Ensure the four-argument photo proposal RPC records the actual editor.
-- Backfill only from the matching audit event for the same member and exact image.
update public.member_media m
set xoa_de_sua_boi = coalesce((
  select nullif(trim(c.changed_by), '')
  from public.member_changes c
  where c.member_id = m.member_id
    and c.field = case when m.kind = 'avatar'
      then 'de_xuat_xoa_anh_dai_dien'
      when m.kind = 'mo' then 'de_xuat_xoa_anh_mo'
      else '' end
    and coalesce(c.old_value, '') = coalesce(m.url, '')
    and c.source = 'xoa-anh-member'
    and c.created_at between coalesce(m.xoa_de_xuat_luc, m.created_at) - interval '5 minutes'
                         and coalesce(m.xoa_de_xuat_luc, m.created_at) + interval '5 minutes'
  order by abs(extract(epoch from (c.created_at - coalesce(m.xoa_de_xuat_luc, m.created_at))))
  limit 1
), '')
where coalesce(m.xoa_de_xuat_boi, '') <> ''
  and coalesce(m.xoa_de_sua_boi, '') = '';

create or replace function public.de_xuat_xoa_anh(
  p_media_id uuid,
  p_ten_nguoi_de_xuat text,
  p_device_id text,
  p_device_token_hash text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.member_media%rowtype;
begin
  if public.current_role_name() not in ('admin','member') then
    raise exception 'Chua dang nhap';
  end if;
  if coalesce(trim(p_ten_nguoi_de_xuat),'') = '' then
    raise exception 'Phai dien ten nguoi de xuat';
  end if;
  if coalesce(trim(p_device_id),'') = '' or coalesce(trim(p_device_token_hash),'') = '' then
    raise exception 'Thieu thong tin nhan dien thiet bi gui de xuat';
  end if;
  select * into v_row from public.member_media where id = p_media_id for update;
  if not found then raise exception 'Khong co anh nay'; end if;
  if v_row.kind not in ('mo','avatar') then
    raise exception 'Chi de xuat xoa anh mo va anh dai dien';
  end if;
  if coalesce(v_row.xoa_de_xuat_boi,'') <> '' then return; end if;
  update public.member_media
     set xoa_de_xuat_boi = left(trim(p_ten_nguoi_de_xuat), 80),
         xoa_de_sua_boi = left(trim(p_ten_nguoi_de_xuat), 80),
         xoa_de_xuat_luc = now(),
         xoa_de_xuat_device_id = trim(p_device_id),
         xoa_de_xuat_device_token_hash = trim(p_device_token_hash)
   where id = p_media_id;
  insert into public.member_changes(member_id, field, old_value, new_value, changed_by, source)
  values (v_row.member_id,
          case when v_row.kind = 'avatar' then 'de_xuat_xoa_anh_dai_dien' else 'de_xuat_xoa_anh_mo' end,
          v_row.url, null, left(trim(p_ten_nguoi_de_xuat), 80),
          'xoa-anh-' || public.current_role_name());
end;
$$;