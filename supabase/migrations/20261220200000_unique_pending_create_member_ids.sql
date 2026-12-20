-- Give every pending CREATE_MEMBER proposal a distinct profile ID.
-- This protects against multiple devices generating the same sequential ID.
create or replace function public.assign_unique_pending_create_member_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_requested text;
  v_candidate text;
  v_prefix text;
  v_digits text;
  v_width integer;
  v_number bigint;
  v_match text[];
  v_id_delta jsonb;
begin
  if new.status <> 'PENDING'
     or coalesce(new.changes -> '_action' ->> 'new', '') <> 'CREATE_MEMBER' then
    return new;
  end if;

  v_requested := btrim(coalesce(new.changes -> 'id' ->> 'new', new.target_id, ''));
  if v_requested = '' then
    raise exception 'Không xác định được mã hồ sơ cho người mới.';
  end if;

  v_match := regexp_match(v_requested, '^(.*?)([0-9]+)$');
  if v_match is null then
    v_prefix := v_requested || '_';
    v_width := 3;
    v_number := 0;
  else
    v_prefix := v_match[1];
    v_digits := v_match[2];
    v_width := greatest(length(v_digits), 3);
    v_number := v_digits::bigint;
  end if;

  -- All devices proposing IDs in the same sequence serialize here.
  perform pg_advisory_xact_lock(
    hashtextextended('pending-create-member-id:' || v_prefix, 0)
  );

  v_candidate := v_requested;
  loop
    exit when not exists (
      select 1 from public.members m where m.id = v_candidate
    ) and not exists (
      select 1 from public.pending_requests pr
      where pr.status = 'PENDING'
        and pr.req_id <> new.req_id
        and (
          pr.target_id = v_candidate
          or pr.changes -> 'id' ->> 'new' = v_candidate
        )
    );

    v_number := v_number + 1;
    v_candidate := v_prefix || lpad(v_number::text, v_width, '0');
  end loop;

  new.target_id := v_candidate;
  v_id_delta := coalesce(new.changes -> 'id', '{}'::jsonb);
  new.changes := jsonb_set(
    coalesce(new.changes, '{}'::jsonb),
    '{id}',
    jsonb_set(v_id_delta, '{new}', to_jsonb(v_candidate), true),
    true
  );
  return new;
end;
$$;

drop trigger if exists trg_assign_unique_pending_create_member_id on public.pending_requests;
create trigger trg_assign_unique_pending_create_member_id
before insert on public.pending_requests
for each row
execute function public.assign_unique_pending_create_member_id();

-- Repair only the currently pending create-person queue. Resolved history remains untouched.
do $$
declare
  r record;
  v_seen text[];
  v_requested text;
  v_candidate text;
  v_prefix text;
  v_digits text;
  v_width integer;
  v_number bigint;
  v_match text[];
  v_id_delta jsonb;
begin
  select coalesce(array_agg(m.id), array[]::text[])
    into v_seen
  from public.members m;

  -- Reserve targets of other kinds of pending requests too.
  v_seen := v_seen || coalesce((
    select array_agg(distinct pr.target_id)
    from public.pending_requests pr
    where pr.status = 'PENDING'
      and coalesce(pr.changes -> '_action' ->> 'new', '') <> 'CREATE_MEMBER'
  ), array[]::text[]);

  for r in
    select pr.req_id, pr.target_id, pr.changes
    from public.pending_requests pr
    where pr.status = 'PENDING'
      and coalesce(pr.changes -> '_action' ->> 'new', '') = 'CREATE_MEMBER'
    order by pr.ts asc, pr.req_id asc
    for update
  loop
    v_requested := btrim(coalesce(r.changes -> 'id' ->> 'new', r.target_id, ''));
    if v_requested = '' then
      raise exception 'Pending create-member request % has no profile ID', r.req_id;
    end if;

    v_candidate := v_requested;
    if v_candidate = any(v_seen) then
      v_match := regexp_match(v_requested, '^(.*?)([0-9]+)$');
      if v_match is null then
        v_prefix := v_requested || '_';
        v_width := 3;
        v_number := 0;
      else
        v_prefix := v_match[1];
        v_digits := v_match[2];
        v_width := greatest(length(v_digits), 3);
        v_number := v_digits::bigint;
      end if;

      loop
        v_number := v_number + 1;
        v_candidate := v_prefix || lpad(v_number::text, v_width, '0');
        exit when not (v_candidate = any(v_seen))
          and not exists (select 1 from public.members m where m.id = v_candidate);
      end loop;
    end if;

    v_id_delta := coalesce(r.changes -> 'id', '{}'::jsonb);
    update public.pending_requests
    set target_id = v_candidate,
        changes = jsonb_set(
          coalesce(r.changes, '{}'::jsonb),
          '{id}',
          jsonb_set(v_id_delta, '{new}', to_jsonb(v_candidate), true),
          true
        )
    where req_id = r.req_id;

    v_seen := array_append(v_seen, v_candidate);
  end loop;
end;
$$;

-- Metadata is retained in changes for audit display; it is not a profile field.
