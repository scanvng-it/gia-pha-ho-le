-- Điều chỉnh giới hạn đề xuất Ký ức & lời kể: mỗi thiết bị chỉ có tối đa
-- một đề xuất PENDING cho từng người trong gia phả; người khác vẫn gửi được.
-- Không ảnh hưởng đề xuất hồ sơ, ảnh hoặc các loại yêu cầu khác.

drop index if exists public.member_story_proposals_one_pending_per_device_uidx;

create unique index if not exists member_story_proposals_one_pending_per_member_device_uidx
  on public.member_story_proposals (device_id, device_token_hash, member_id)
  where status = 'PENDING';

create or replace function public.submit_member_story_proposal(
  p_member_id text,
  p_action text,
  p_story_id uuid,
  p_title text,
  p_content text,
  p_audio_url text,
  p_requester_name text
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_role text := public.current_role_name();
  v_id uuid;
  v_device_id text := coalesce(current_setting('request.headers', true)::jsonb ->> 'x-device-id', '');
  v_device_token text := coalesce(current_setting('request.headers', true)::jsonb ->> 'x-device-token', '');
  v_hash text;
begin
  if v_role <> 'member' then raise exception 'Chỉ Thành viên mới gửi đề xuất ký ức'; end if;
  if p_action not in ('add','update','delete') then raise exception 'Loại đề xuất không hợp lệ'; end if;
  if coalesce(trim(p_requester_name),'') = '' then raise exception 'Vui lòng nhập tên người gửi'; end if;
  if not exists (select 1 from public.members where id = p_member_id) then raise exception 'Không tìm thấy hồ sơ người được kể'; end if;
  if p_action = 'add' and p_story_id is not null then raise exception 'Đề xuất thêm không được có mã bài cũ'; end if;
  if p_action in ('update','delete') and (p_story_id is null or not exists (
    select 1 from public.member_stories where id = p_story_id and member_id = p_member_id
  )) then raise exception 'Không tìm thấy bài ký ức cần thay đổi'; end if;
  if p_action <> 'delete' and coalesce(trim(p_title),'') = '' and coalesce(trim(p_content),'') = '' and coalesce(trim(p_audio_url),'') = '' then
    raise exception 'Nội dung đề xuất đang trống'; end if;
  if v_device_token = '' then raise exception 'Thiếu mã nhận diện thiết bị, vui lòng tải lại trang'; end if;
  if v_device_id = '' then raise exception 'Thiếu mã thiết bị, vui lòng tải lại trang'; end if;
  v_hash := encode(digest(v_device_token, 'sha256'), 'hex');

  -- Khóa theo danh tính thiết bị để hai lần gửi đồng thời không lọt qua kiểm tra.
  perform pg_advisory_xact_lock(hashtextextended(v_device_id || ':' || v_hash, 0));
  if exists (
    select 1 from public.member_story_proposals
    where device_id = v_device_id
      and device_token_hash = v_hash
      and member_id = p_member_id
      and status = 'PENDING'
  ) then
    raise exception 'Bạn đã có một đề xuất Ký ức & lời kể của người này đang chờ Admin duyệt. Vui lòng chờ Admin xử lý hoặc hủy đề xuất hiện tại trước khi gửi đề xuất khác cho cùng người.';
  end if;

  insert into public.member_story_proposals(
    member_id, story_id, action, title, content, audio_url, requester_name, device_id, device_token_hash
  ) values (
    p_member_id, p_story_id, p_action, left(trim(coalesce(p_title,'')), 300),
    left(trim(coalesce(p_content,'')), 30000), coalesce(p_audio_url,''),
    left(trim(p_requester_name), 100), v_device_id, v_hash
  ) returning id into v_id;

  insert into public.member_changes(member_id, field, old_value, new_value, changed_by, source, request_id, confirmed_by)
  values (
    p_member_id, 'ky_uc_de_xuat_' || p_action, null,
    jsonb_build_object('proposal_id',v_id,'title',left(trim(coalesce(p_title,'')),300),'content',left(trim(coalesce(p_content,'')),30000))::text,
    left(trim(p_requester_name),100), 'story-proposal-submitted', v_id::text, 'Thành viên gửi đề xuất, đang chờ Admin duyệt'
  );
  return v_id;
end;
$function$;

grant execute on function public.submit_member_story_proposal(text,text,uuid,text,text,text,text) to authenticated;
