-- =====================================================================
--  Google sign-in: an account can be opened with Google, without a password.
--  google_sub is Google's permanent id of the person; the email can change.
-- =====================================================================

ALTER TABLE users
    ADD COLUMN google_sub VARCHAR(255) UNIQUE,
    ALTER COLUMN password_hash DROP NOT NULL,
    ADD CONSTRAINT users_way_to_log_in CHECK (password_hash IS NOT NULL OR google_sub IS NOT NULL);
