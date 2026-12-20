-- Prevent two members/devices from submitting the same new-person profile while its proposal is pending.
-- A different person on the same family branch remains eligible for a separate proposal.
create or replace function public.prevent_duplicate_pending_create_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key jsonb;
  v_existing_key jsonb;
begin
  if new.status <> 'PENDING'
     or coalesce(new.changes -> '_action' ->> 'new', '') <> 'CREATE_MEMBER' then
    return new;
  end if;

  -- Match the actual person, not the generated target_id (which differs per device).
  -- Parent/spouse links distinguish people with similar names in different branches.
  v_key := jsonb_build_array(
    regexp_replace(lower(btrim(coalesce(new.changes -> 'ho_ten' ->> 'new', ''))), '\s+', ' ', 'g'),
    lower(btrim(coalesce(new.changes -> 'gioi_tinh' ->> 'new', ''))),
    btrim(coalesce(new.changes -> 'nam_sinh' ->> 'new', '')),
    btrim(coalesce(new.changes -> 'id_bo' ->> 'new', '')),
    btrim(coalesce(new.changes -> 'id_me' ->> 'new', '')),
    btrim(coalesce(new.changes -> 'id_chong' ->> 'new', '')),
    lower(btrim(coalesce(new.changes -> 'vai_tro' ->> 'new', '')))
  );

  -- Serialize submissions for the same proposed identity to close cross-device races.
  perform pg_advisory_xact_lock(hashtextextended('pending-create-member:' || v_key::text, 0));

  select jsonb_build_array(
    regexp_replace(lower(btrim(coalesce(pr.changes -> 'ho_ten' ->> 'new', ''))), '\s+', ' ', 'g'),
    lower(btrim(coalesce(pr.changes -> 'gioi_tinh' ->> 'new', ''))),
    btrim(coalesce(pr.changes -> 'nam_sinh' ->> 'new', '')),
    btrim(coalesce(pr.changes -> 'id_bo' ->> 'new', '')),
    btrim(coalesce(pr.changes -> 'id_me' ->> 'new', '')),
    btrim(coalesce(pr.changes -> 'id_chong' ->> 'new', '')),
    lower(btrim(coalesce(pr.changes -> 'vai_tro' ->> 'new', '')))
  )
  into v_existing_key
  from public.pending_requests pr
  where pr.status = 'PENDING'
    and coalesce(pr.changes -> '_action' ->> 'new', '') = 'CREATE_MEMBER'
  limit 1;

  -- Check every pending create request; do not treat a different person on
  -- the same parent/spouse profile as a duplicate.
  if exists (
    select 1
    from public.pending_requests pr
    where pr.status = 'PENDING'
      and coalesce(pr.changes -> '_action' ->> 'new', '') = 'CREATE_MEMBER'
      and jsonb_build_array(
        regexp_replace(lower(btrim(coalesce(pr.changes -> 'ho_ten' ->> 'new', ''))), '\s+', ' ', 'g'),
        lower(btrim(coalesce(pr.changes -> 'gioi_tinh' ->> 'new', ''))),
        btrim(coalesce(pr.changes -> 'nam_sinh' ->> 'new', '')),
        btrim(coalesce(pr.changes -> 'id_bo' ->> 'new', '')),
        btrim(coalesce(pr.changes -> 'id_me' ->> 'new', '')),
        btrim(coalesce(pr.changes -> 'id_chong' ->> 'new', '')),
        lower(btrim(coalesce(pr.changes -> 'vai_tro' ->> 'new', '')))
      ) = v_key
  ) then
    raise exception 'Người này đã có đề xuất thêm hồ sơ đang chờ Admin phê duyệt. Vui lòng chờ Admin xử lý trước khi gửi lại. Bạn vẫn có thể đề xuất thêm người khác.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_duplicate_pending_create_member on public.pending_requests;
create trigger trg_prevent_duplicate_pending_create_member
before insert on public.pending_requests
for each row
execute function public.prevent_duplicate_pending_create_member();
