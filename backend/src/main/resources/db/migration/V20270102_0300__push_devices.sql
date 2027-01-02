-- =====================================================================
--  Remote push notifications (FCM): device tokens per user, and a
--  separate delivery cursor per alert so that a failed FCM call is
--  retried on the next scan without sending the alert twice to the
--  same device when everything went well.
-- =====================================================================

CREATE TABLE push_devices (
    token      TEXT        PRIMARY KEY,
    user_id    UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    platform   VARCHAR(16) NOT NULL CHECK (platform IN ('android', 'ios')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_push_devices_user ON push_devices (user_id);

-- Existing alerts are history: they must not be pushed when the feature is enabled.
ALTER TABLE alerts ADD COLUMN push_sent_at TIMESTAMPTZ;
UPDATE alerts SET push_sent_at = now() WHERE push_sent_at IS NULL;
CREATE INDEX idx_alerts_unsent_push ON alerts (id) WHERE push_sent_at IS NULL;
