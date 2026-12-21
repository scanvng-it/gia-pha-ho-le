-- Save an Admin-created/edited story and its audit row atomically.
-- Existing story rows and prior history are left untouched.
create or replace function public.save_member_story_admin(
  p_story_id uuid,
  p_member_id text,
  p_title text,
  p_content text,
  p_audio_url text,
  p_ten_admin text
)
returns public.member_stories
language plpgsql
security definer
set search_path = public
as $$
declare
  v_story public.member_stories%rowtype;
  v_old public.member_stories%rowtype;
  v_admin text := left(coalesce(nullif(trim(p_ten_admin), ''), 'Admin'), 80);
  v_is_update boolean := p_story_id is not null;
begin
  if public.current_role_name() <> 'admin' then
    raise exception 'Chi Admin moi duoc luu ky uc truc tiep';
  end if;

  if coalesce(trim(p_ten_admin), '') = '' then
    raise exception 'Thieu ten nguoi sua';
  end if;

  if coalesce(trim(p_member_id), '') = '' then
    raise exception 'Thieu ma thanh vien';
  end if;

  if v_is_update then
    select * into v_old
    from public.member_stories
    where id = p_story_id
    for update;

    if not found then
      raise exception 'Khong tim thay ky uc can sua';
    end if;

    update public.member_stories
    set member_id = p_member_id,
        title = coalesce(p_title, ''),
        content = coalesce(p_content, ''),
        audio_url = coalesce(p_audio_url, '')
    where id = p_story_id
    returning * into v_story;

    insert into public.member_changes (
      member_id, field, old_value, new_value, changed_by, source, confirmed_by
    ) values (
      v_story.member_id,
      'ky_uc_update',
      jsonb_build_object(
        'id', v_old.id, 'member_id', v_old.member_id,
        'title', v_old.title, 'content', v_old.content, 'audio_url', v_old.audio_url
      )::text,
      jsonb_build_object(
        'id', v_story.id, 'member_id', v_story.member_id,
        'title', v_story.title, 'content', v_story.content, 'audio_url', v_story.audio_url
      )::text,
      v_admin,
      'story-admin-direct-edit',
      'Admin sua truc tiep ky uc'
    );
  else
    insert into public.member_stories (member_id, title, content, audio_url)
    values (p_member_id, coalesce(p_title, ''), coalesce(p_content, ''), coalesce(p_audio_url, ''))
    returning * into v_story;

    insert into public.member_changes (
      member_id, field, old_value, new_value, changed_by, source, confirmed_by
    ) values (
      v_story.member_id,
      'ky_uc_add',
      null,
      jsonb_build_object(
        'id', v_story.id, 'member_id', v_story.member_id,
        'title', v_story.title, 'content', v_story.content, 'audio_url', v_story.audio_url
      )::text,
      v_admin,
      'story-admin-direct-add',
      'Admin them truc tiep ky uc'
    );
  end if;

  return v_story;
end;
$$;

revoke all on function public.save_member_story_admin(uuid, text, text, text, text, text) from public;
grant execute on function public.save_member_story_admin(uuid, text, text, text, text, text) to authenticated;
