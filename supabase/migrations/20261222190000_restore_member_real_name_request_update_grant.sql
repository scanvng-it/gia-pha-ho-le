-- Restore only the column-level UPDATE permissions required for a member
-- to complete their own Admin-requested real-name confirmation.
-- Row-level security still restricts updates to the member's own PENDING row.
grant update (status, completed_at, completed_editor_name)
on table public.member_real_name_change_requests
to authenticated;
