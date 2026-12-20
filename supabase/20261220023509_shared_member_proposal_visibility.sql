-- Share the pending profile and memory proposal queues with every signed-in family member.
-- Admin retains full access; members may read the common queue but still cannot review or mutate it.
drop policy if exists pr_member_read_own_device on public.pending_requests;
drop policy if exists pr_member_read_shared_queue on public.pending_requests;
create policy pr_member_read_shared_queue
  on public.pending_requests
  for select
  to authenticated
  using (public.current_role_name() = any (array['admin'::text, 'member'::text]));

drop policy if exists member_story_proposals_read_own_device on public.member_story_proposals;
drop policy if exists member_story_proposals_read_shared_queue on public.member_story_proposals;
create policy member_story_proposals_read_shared_queue
  on public.member_story_proposals
  for select
  to authenticated
  using (
    public.current_role_name() = 'admin'::text
    or (
      public.current_role_name() = 'member'::text
      and status = 'PENDING'::text
    )
  );
