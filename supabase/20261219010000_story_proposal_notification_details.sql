-- Ký ức & lời kể: thông báo thành viên ghi rõ thao tác, kết quả và hai vai trò.
-- Chỉ thay đổi nội dung thông báo của luồng đề xuất ký ức; không đổi schema.

CREATE OR REPLACE FUNCTION public.review_member_story_proposal(
  p_proposal_id uuid,
  p_approve boolean,
  p_reviewed_by text,
  p_review_note text DEFAULT ''::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_row public.member_story_proposals%rowtype;
  v_old jsonb;
  v_new jsonb;
  v_story_id uuid;
  v_action_label text;
  v_result_label text;
begin
  if public.current_role_name() <> 'admin' then raise exception 'Chỉ Admin mới được duyệt đề xuất ký ức'; end if;
  if coalesce(trim(p_reviewed_by),'') = '' then raise exception 'Thiếu tên Admin duyệt'; end if;
  select * into v_row from public.member_story_proposals where id=p_proposal_id for update;
  if not found then raise exception 'Không tìm thấy đề xuất'; end if;
  if v_row.status <> 'PENDING' then raise exception 'Đề xuất đã được xử lý'; end if;

  v_action_label := case v_row.action
    when 'add' then 'thêm ký ức'
    when 'update' then 'chỉnh sửa ký ức'
    else 'xóa ký ức'
  end;
  v_result_label := case when p_approve then 'đã được Admin duyệt' else 'bị Admin từ chối' end;

  if p_approve then
    if v_row.action = 'add' then
      insert into public.member_stories(member_id,title,content,audio_url)
      values(v_row.member_id,v_row.title,v_row.content,v_row.audio_url)
      returning id into v_story_id;
      v_new := jsonb_build_object('id',v_story_id,'title',v_row.title,'content',v_row.content,'audio_url',v_row.audio_url);
    elsif v_row.action = 'update' then
      select jsonb_build_object('id',id,'title',title,'content',content,'audio_url',audio_url)
        into v_old from public.member_stories where id=v_row.story_id and member_id=v_row.member_id for update;
      if v_old is null then raise exception 'Bài ký ức đã bị xóa hoặc không còn tồn tại'; end if;
      update public.member_stories set title=v_row.title,content=v_row.content,audio_url=v_row.audio_url
        where id=v_row.story_id and member_id=v_row.member_id;
      v_story_id := v_row.story_id;
      v_new := jsonb_build_object('id',v_story_id,'title',v_row.title,'content',v_row.content,'audio_url',v_row.audio_url);
    else
      select jsonb_build_object('id',id,'title',title,'content',content,'audio_url',audio_url)
        into v_old from public.member_stories where id=v_row.story_id and member_id=v_row.member_id for update;
      if v_old is null then raise exception 'Bài ký ức đã bị xóa hoặc không còn tồn tại'; end if;
      delete from public.member_stories where id=v_row.story_id and member_id=v_row.member_id;
      v_story_id := v_row.story_id;
    end if;
    update public.member_story_proposals set status='APPROVED', reviewed_by=left(trim(p_reviewed_by),100),
      reviewed_at=now(), review_note=left(coalesce(p_review_note,''),1000) where id=p_proposal_id;
    insert into public.member_changes(member_id,field,old_value,new_value,changed_by,source,request_id,confirmed_by)
    values(v_row.member_id,'ky_uc_'||v_row.action,coalesce(v_old::text,''),coalesce(v_new::text,''),
      left(trim(p_reviewed_by),100),'story-proposal-approved',v_row.id::text,
      'Admin duyệt đề xuất '||v_action_label||' của '||v_row.requester_name);
  else
    update public.member_story_proposals set status='REJECTED', reviewed_by=left(trim(p_reviewed_by),100),
      reviewed_at=now(), review_note=left(coalesce(p_review_note,''),1000) where id=p_proposal_id;
    insert into public.member_changes(member_id,field,old_value,new_value,changed_by,source,request_id,confirmed_by)
    values(v_row.member_id,'ky_uc_de_xuat_tu_choi',v_row.action,'REJECTED',
      left(trim(p_reviewed_by),100),'story-proposal-rejected',v_row.id::text,
      'Admin từ chối đề xuất '||v_action_label||' của '||v_row.requester_name||case when coalesce(trim(p_review_note),'')<>'' then ': '||left(trim(p_review_note),900) else '' end);
  end if;

  insert into public.device_notifications(
    device_id,device_token_hash,request_id,status,target_name,sender_name,note,target_id,notification_type
  ) values (
    v_row.device_id,v_row.device_token_hash,v_row.id::text,
    case when p_approve then 'APPROVED' else 'REJECTED' end,
    coalesce((select ho_ten from public.members where id=v_row.member_id),''),
    left(trim(v_row.requester_name),100),
    'Đề xuất '||v_action_label||' '||v_result_label||'. Admin xử lý: '||left(trim(p_reviewed_by),100)||'.'
      || case when coalesce(trim(p_review_note),'')<>'' then ' Ghi chú: '||left(trim(p_review_note),900) else '' end,
    v_row.member_id,'STORY_PROPOSAL'
  );
end;
$function$;


-- Cập nhật cả các thông báo ký ức đã tạo trước migration để thành viên hiểu rõ thao tác.
update public.device_notifications n
set sender_name = left(trim(p.requester_name),100),
    note = 'Đề xuất ' ||
      case p.action when 'add' then 'thêm ký ức' when 'update' then 'chỉnh sửa ký ức' else 'xóa ký ức' end ||
      case when p.status = 'APPROVED' then ' đã được Admin duyệt.'
           when p.status = 'REJECTED' then ' bị Admin từ chối.'
           else ' đã được xử lý.' end ||
      ' Admin xử lý: ' || coalesce(nullif(trim(p.reviewed_by),''),'Admin') || '.' ||
      case when coalesce(trim(p.review_note),'') <> '' then ' Ghi chú: ' || left(trim(p.review_note),900) else '' end
from public.member_story_proposals p
where n.notification_type = 'STORY_PROPOSAL'
  and n.request_id = p.id::text;

grant execute on function public.review_member_story_proposal(uuid,boolean,text,text) to authenticated;
