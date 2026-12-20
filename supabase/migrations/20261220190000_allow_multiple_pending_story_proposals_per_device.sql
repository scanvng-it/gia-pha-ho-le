-- Multiple pending story proposals may be submitted from the same device
-- for the same member. Duplicate edits/deletes of one existing story remain
-- guarded by submit_member_story_proposal() using member_id + story_id.
DROP INDEX IF EXISTS public.member_story_proposals_one_pending_per_member_device_uidx;
