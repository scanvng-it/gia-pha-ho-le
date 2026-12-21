-- Preserve an audit entry when an Admin directly deletes a story.
-- The delete and audit insert are atomic; existing history is never rewritten.
create or replace function public.delete_member_story_admin(
  p_story_id uuid,
  p_ten_admin text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_story public.member_stories%rowtype;
  v_admin text := left(coalesce(nullif(trim(p_ten_admin), ''), 'Admin'), 80);
begin
  if public.current_role_name() <> 'admin' then
    raise exception 'Chi Admin moi duoc xoa ky uc truc tiep';
  end if;

  if coalesce(trim(p_ten_admin), '') = '' then
    raise exception 'Thieu ten Admin thuc hien';
  end if;

  select * into v_story
  from public.member_stories
  where id = p_story_id
  for update;

  if not found then
    raise exception 'Khong tim thay ky uc can xoa';
  end if;

  delete from public.member_stories where id = p_story_id;

  insert into public.member_changes (
    member_id, field, old_value, new_value, changed_by, source, confirmed_by
  ) values (
    v_story.member_id,
    'ky_uc_delete',
    jsonb_build_object(
      'id', v_story.id,
      'title', v_story.title,
      'content', v_story.content,
      'audio_url', v_story.audio_url
    )::text,
    null,
    v_admin,
    'story-admin-direct-delete',
    'Admin xoa truc tiep ky uc'
  );
end;
$$;

revoke all on function public.delete_member_story_admin(uuid, text) from public;
grant execute on function public.delete_member_story_admin(uuid, text) to authenticated;
