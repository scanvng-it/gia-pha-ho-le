-- Ký ức qua lời kể: Thành viên gửi đề xuất, Admin duyệt.
-- Đã áp dụng trên Supabase project fdagqsofhovegsbraxop ngày 19/12/2026.
-- Migration idempotent để có thể dựng lại môi trường mới.

create table if not exists public.member_story_proposals (
  id uuid primary key default gen_random_uuid(),
  member_id text not null references public.members(id) on delete cascade,
  story_id uuid null,
  action text not null check (action in ('add','update','delete')),
  title text not null default '',
  content text not null default '',
  audio_url text not null default '',
  requester_name text not null,
  device_id text not null default '',
  device_token_hash text not null default '',
  status text not null default 'PENDING'
    check (status in ('PENDING','APPROVED','REJECTED','CANCELLED')),
  created_at timestamptz not null default now(),
  reviewed_by text null,
  reviewed_at timestamptz null,
  review_note text not null default ''
);
create index if not exists member_story_proposals_status_created_idx
  on public.member_story_proposals(status, created_at desc);
create index if not exists member_story_proposals_member_created_idx
  on public.member_story_proposals(member_id, created_at desc);
alter table public.member_story_proposals enable row level security;
grant select on public.member_story_proposals to authenticated;
drop policy if exists member_story_proposals_read_admin on public.member_story_proposals;
create policy member_story_proposals_read_admin on public.member_story_proposals
  for select to authenticated using (public.current_role_name() = 'admin');
drop policy if exists member_story_proposals_read_own_device on public.member_story_proposals;
create policy member_story_proposals_read_own_device on public.member_story_proposals
  for select to authenticated using (
    public.current_role_name() = 'member'
    and device_token_hash = encode(digest(coalesce(current_setting('request.headers', true)::jsonb ->> 'x-device-token',''), 'sha256'), 'hex')
  );

create or replace function public.submit_member_story_proposal(
  p_member_id text, p_action text, p_story_id uuid, p_title text, p_content text,
  p_audio_url text, p_requester_name text
) returns uuid
language plpgsql security definer set search_path = public, extensions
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
    raise exception 'Nội dung đề xuất đang trống';
  end if;
  if v_device_token = '' then raise exception 'Thiếu mã nhận diện thiết bị, vui lòng tải lại trang'; end if;
  v_hash := encode(digest(v_device_token, 'sha256'), 'hex');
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

create or replace function public.cancel_member_story_proposal(p_proposal_id uuid)
returns void language plpgsql security definer set search_path = public, extensions
as $function$
declare
  v_row public.member_story_proposals%rowtype;
  v_hash text := encode(digest(coalesce(current_setting('request.headers', true)::jsonb ->> 'x-device-token',''), 'sha256'), 'hex');
begin
  if public.current_role_name() <> 'member' then raise exception 'Chỉ Thành viên mới tự hủy đề xuất'; end if;
  select * into v_row from public.member_story_proposals where id = p_proposal_id for update;
  if not found then raise exception 'Không tìm thấy đề xuất'; end if;
  if v_row.device_token_hash <> v_hash then raise exception 'Chỉ thiết bị đã gửi mới được hủy đề xuất này'; end if;
  if v_row.status <> 'PENDING' then raise exception 'Đề xuất đã được xử lý, không thể hủy'; end if;
  update public.member_story_proposals set status='CANCELLED', reviewed_at=now(), review_note='Thành viên tự hủy'
    where id=p_proposal_id;
  insert into public.member_changes(member_id, field, old_value, new_value, changed_by, source, request_id, confirmed_by)
  values (v_row.member_id, 'ky_uc_de_xuat_huy', v_row.action, 'CANCELLED',
    v_row.requester_name, 'story-proposal-cancelled', v_row.id::text, 'Thành viên tự hủy đề xuất');
end;
$function$;

create or replace function public.review_member_story_proposal(
  p_proposal_id uuid, p_approve boolean, p_reviewed_by text, p_review_note text default ''
) returns void language plpgsql security definer set search_path = public, extensions
as $function$
declare
  v_row public.member_story_proposals%rowtype;
  v_old jsonb;
  v_new jsonb;
  v_story_id uuid;
begin
  if public.current_role_name() <> 'admin' then raise exception 'Chỉ Admin mới được duyệt đề xuất ký ức'; end if;
  if coalesce(trim(p_reviewed_by),'') = '' then raise exception 'Thiếu tên Admin duyệt'; end if;
  select * into v_row from public.member_story_proposals where id=p_proposal_id for update;
  if not found then raise exception 'Không tìm thấy đề xuất'; end if;
  if v_row.status <> 'PENDING' then raise exception 'Đề xuất đã được xử lý'; end if;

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
      'Admin duyệt đề xuất của '||v_row.requester_name);
  else
    update public.member_story_proposals set status='REJECTED', reviewed_by=left(trim(p_reviewed_by),100),
      reviewed_at=now(), review_note=left(coalesce(p_review_note,''),1000) where id=p_proposal_id;
    insert into public.member_changes(member_id,field,old_value,new_value,changed_by,source,request_id,confirmed_by)
    values(v_row.member_id,'ky_uc_de_xuat_tu_choi',v_row.action,'REJECTED',
      left(trim(p_reviewed_by),100),'story-proposal-rejected',v_row.id::text,
      'Admin từ chối đề xuất của '||v_row.requester_name||case when coalesce(trim(p_review_note),'')<>'' then ': '||left(trim(p_review_note),900) else '' end);
  end if;

  insert into public.device_notifications(
    device_id,device_token_hash,request_id,status,target_name,sender_name,note,target_id,notification_type
  ) values (
    v_row.device_id,v_row.device_token_hash,v_row.id::text,
    case when p_approve then 'APPROVED' else 'REJECTED' end,
    coalesce((select ho_ten from public.members where id=v_row.member_id),''),
    left(trim(p_reviewed_by),100),
    case when p_approve then 'Đề xuất ký ức đã được Admin duyệt.' else 'Đề xuất ký ức đã bị Admin từ chối.' end
      || case when coalesce(trim(p_review_note),'')<>'' then ' Ghi chú: '||left(trim(p_review_note),900) else '' end,
    v_row.member_id,'STORY_PROPOSAL'
  );
end;
$function$;

revoke all on function public.submit_member_story_proposal(text,text,uuid,text,text,text,text) from public, anon;
revoke all on function public.cancel_member_story_proposal(uuid) from public, anon;
revoke all on function public.review_member_story_proposal(uuid,boolean,text,text) from public, anon;
grant execute on function public.submit_member_story_proposal(text,text,uuid,text,text,text,text) to authenticated;
grant execute on function public.cancel_member_story_proposal(uuid) to authenticated;
grant execute on function public.review_member_story_proposal(uuid,boolean,text,text) to authenticated;

-- Thành viên chỉ tải/xóa ghi âm trong thư mục riêng của thiết bị gửi đề xuất.
drop policy if exists "gia-pha-media member story proposal audio insert" on storage.objects;
create policy "gia-pha-media member story proposal audio insert" on storage.objects
  for insert to authenticated with check (
    bucket_id='gia-pha-media' and public.current_role_name()='member'
    and (storage.foldername(name))[1]='story-proposals'
    and (storage.foldername(name))[2]=coalesce(current_setting('request.headers',true)::jsonb ->> 'x-device-id','')
    and (storage.foldername(name))[3]=encode(digest(coalesce(current_setting('request.headers',true)::jsonb ->> 'x-device-token',''),'sha256'),'hex')
  );
drop policy if exists "gia-pha-media member story proposal audio delete" on storage.objects;
create policy "gia-pha-media member story proposal audio delete" on storage.objects
  for delete to authenticated using (
    bucket_id='gia-pha-media' and public.current_role_name()='member'
    and (storage.foldername(name))[1]='story-proposals'
    and (storage.foldername(name))[2]=coalesce(current_setting('request.headers',true)::jsonb ->> 'x-device-id','')
    and (storage.foldername(name))[3]=encode(digest(coalesce(current_setting('request.headers',true)::jsonb ->> 'x-device-token',''),'sha256'),'hex')
  );
