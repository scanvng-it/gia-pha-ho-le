alter table public.member_story_proposals add column if not exists editor_name text;

create or replace function public.submit_member_story_proposal(
  p_member_id text, p_action text, p_story_id uuid, p_title text, p_content text,
  p_audio_url text, p_requester_name text, p_editor_name text
) returns uuid language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare
  v_role text := public.current_role_name();
  v_id uuid;
  v_device_id text := coalesce(current_setting('request.headers', true)::jsonb ->> 'x-device-id', '');
  v_device_token text := coalesce(current_setting('request.headers', true)::jsonb ->> 'x-device-token', '');
  v_hash text;
  v_requester text := left(trim(coalesce(p_requester_name,'')), 100);
  v_editor text := nullif(left(trim(coalesce(p_editor_name,'')), 100), '');
begin
  if v_role <> 'member' then raise exception 'Chỉ Thành viên mới gửi đề xuất ký ức'; end if;
  if p_action not in ('add','update','delete') then raise exception 'Loại đề xuất không hợp lệ'; end if;
  if v_requester = '' then raise exception 'Vui lòng chọn tên trong mục Bạn là ai'; end if;
  if not exists (select 1 from public.members where id = p_member_id) then raise exception 'Không tìm thấy hồ sơ người được kể'; end if;
  if p_action = 'add' and p_story_id is not null then raise exception 'Đề xuất thêm không được có mã bài cũ'; end if;
  if p_action in ('update','delete') and (p_story_id is null or not exists (select 1 from public.member_stories where id = p_story_id and member_id = p_member_id)) then
    raise exception 'Không tìm thấy bài ký ức cần thay đổi';
  end if;
  if p_action <> 'delete' and coalesce(trim(p_title),'') = '' and coalesce(trim(p_content),'') = '' and coalesce(trim(p_audio_url),'') = '' then
    raise exception 'Nội dung đề xuất đang trống';
  end if;
  if v_device_token = '' or v_device_id = '' then raise exception 'Thiếu mã nhận diện thiết bị, vui lòng tải lại trang'; end if;
  v_hash := encode(digest(v_device_token, 'sha256'), 'hex');
  perform pg_advisory_xact_lock(hashtextextended('story-proposal-member:' || p_member_id, 0));
  if exists (
    select 1 from public.member_story_proposals
    where member_id = p_member_id and status = 'PENDING'
      and ((p_story_id is not null and story_id = p_story_id)
        or (p_story_id is null and story_id is null and action = 'add'))
  ) then raise exception 'Ký ức này đã có đề xuất đang chờ Admin phê duyệt. Vui lòng chờ Admin xử lý trước khi gửi lại.'; end if;
  insert into public.member_story_proposals(member_id,story_id,action,title,content,audio_url,requester_name,editor_name,device_id,device_token_hash)
  values (p_member_id,p_story_id,p_action,left(trim(coalesce(p_title,'')),300),left(trim(coalesce(p_content,'')),30000),
    coalesce(p_audio_url,''),v_requester,v_editor,v_device_id,v_hash) returning id into v_id;
  insert into public.member_changes(member_id,field,old_value,new_value,changed_by,source,request_id,confirmed_by)
  values (p_member_id,'ky_uc_de_xuat_' || p_action,null,
    jsonb_build_object('proposal_id',v_id,'title',left(trim(coalesce(p_title,'')),300),'content',left(trim(coalesce(p_content,'')),30000))::text,
    v_editor,'story-proposal-submitted',v_id::text,'Người đề xuất: ' || v_requester);
  return v_id;
end;
$function$;

-- Backward compatibility for already-open clients that still call the seven-argument RPC.
create or replace function public.submit_member_story_proposal(
  p_member_id text,p_action text,p_story_id uuid,p_title text,p_content text,p_audio_url text,p_requester_name text
) returns uuid language sql security definer set search_path to 'public','extensions'
as $function$
  select public.submit_member_story_proposal(p_member_id,p_action,p_story_id,p_title,p_content,p_audio_url,p_requester_name,null::text);
$function$;