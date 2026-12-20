alter table public.members
  add column if not exists lien_he_zalo text not null default '',
  add column if not exists lien_he_facebook text not null default '',
  add column if not exists lien_he_telegram text not null default '';

alter table public.members
  drop constraint if exists members_social_links_length_check;

alter table public.members
  add constraint members_social_links_length_check
  check (
    char_length(lien_he_zalo) <= 500
    and char_length(lien_he_facebook) <= 500
    and char_length(lien_he_telegram) <= 500
  );
