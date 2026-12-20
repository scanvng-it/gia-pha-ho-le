-- Fix invalid escape string in the pending profile-field lock trigger.
-- Use a direct first-character check instead of LIKE/ESCAPE backslash literals.
create or replace function public.prevent_duplicate_pending_member_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_field text;
  v_sender text;
  v_is_create_member boolean;
begin
  if new.status <> 'PENDING' or new.target_id is null then
    return new;
  end if;

  v_is_create_member := coalesce(new.changes -> '_action' ->> 'new', '') = 'CREATE_MEMBER';

  -- CREATE_MEMBER creates a separate person, not a field edit on the parent.
  -- Duplicate identity is checked by prevent_duplicate_pending_create_member.
  if v_is_create_member then
    return new;
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('pending-member-fields:' || new.target_id::text, 0)
  );

  select key
    into v_field
  from jsonb_object_keys(coalesce(new.changes, '{}'::jsonb)) as incoming(key)
  where left(key, 1) <> '_'
    and exists (
      select 1
      from public.pending_requests pr
      where pr.status = 'PENDING'
        and pr.target_id = new.target_id
        and pr.req_id <> new.req_id
        and coalesce(pr.changes, '{}'::jsonb) ? key
        and left(key, 1) <> '_'
    )
  limit 1;

  if v_field is not null then
    select pr.by into v_sender
    from public.pending_requests pr
    where pr.status = 'PENDING'
      and pr.target_id = new.target_id
      and pr.req_id <> new.req_id
      and coalesce(pr.changes, '{}'::jsonb) ? v_field
    order by pr.ts asc
    limit 1;

    raise exception using
      errcode = '23505',
      message = format(
        'Trường "%s" của hồ sơ này đã có đề xuất đang chờ Admin xử lý%s. Vui lòng chờ đề xuất cũ được duyệt, từ chối hoặc hủy rồi mới gửi lại. Các trường khác vẫn có thể đề xuất riêng.',
        v_field,
        case when coalesce(v_sender, '') <> '' then ' (người gửi: ' || v_sender || ')' else '' end
      );
  end if;

  return new;
end;
$function$;
