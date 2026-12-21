-- Restore a directly deleted story from its immutable audit snapshot.
-- Reuses the original UUID and member_id; rejects duplicates and logs the restore.
create or replace function public.restore_member_story_admin(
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
  v_admin text := left(coalesce(nullif(trim(p_ten_admin), ''), 'Admin'), 80);
  v_restored public.member_stories%rowtype;
begin
  if public.current_role_name() <> 'admin' then
    raise exception 'Chi Admin moi duoc khoi phuc ky uc';
  end if;

  if coalesce(trim(p_ten_admin), '') = '' then
    raise exception 'Thieu ten Admin thuc hien';
  end if;
  if p_story_id is null or coalesce(trim(p_member_id), '') = '' then
    raise exception 'Thieu ma ky uc hoac ma thanh vien';
  end if;
  if not exists (select 1 from public.members where id = p_member_id) then
    raise exception 'Khong tim thay thanh vien cua ky uc';
  end if;
  if exists (select 1 from public.member_stories where id = p_story_id) then
    raise exception 'Ky uc nay da ton tai, khong tao ban trung lap';
  end if;

  insert into public.member_stories (id, member_id, title, content, audio_url)
  values (p_story_id, p_member_id, coalesce(p_title, ''), coalesce(p_content, ''), coalesce(p_audio_url, ''))
  returning * into v_restored;

  insert into public.member_changes (
    member_id, field, old_value, new_value, changed_by, source, confirmed_by
  ) values (
    v_restored.member_id,
    'ky_uc_restore',
    null,
    jsonb_build_object(
      'id', v_restored.id,
      'title', v_restored.title,
      'content', v_restored.content,
      'audio_url', v_restored.audio_url
    )::text,
    v_admin,
    'story-admin-restore',
    'Admin khoi phuc ky uc tu nhat ky'
  );

  return v_restored;
end;
$$;

revoke all on function public.restore_member_story_admin(uuid, text, text, text, text, text) from public;
grant execute on function public.restore_member_story_admin(uuid, text, text, text, text, text) to authenticated;
