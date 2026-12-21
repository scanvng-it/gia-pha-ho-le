-- Enable immediate cross-device updates for story proposal reviews and Admin contact settings.
alter publication supabase_realtime add table public.member_story_proposals;
alter publication supabase_realtime add table public.admin_contact_settings;
