-- Photo matching now finds players stored as a first-name mononym on FotMob
-- (for example Gabriel Magalhães -> "Gabriel"). Retry the rows left without a photo.
update player_photos set checked_at = now() - interval '31 days' where fotmob_id is null;
