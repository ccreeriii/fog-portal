-- Wave 2D: Canonical 13-Ministry Booking Labels & Bidirectional Event<->Booking Linking
-- Additive-only migration (safe to inspect alongside lib/bookings-calendar-schema.js PRAGMA guard)

ALTER TABLE facility_bookings ADD COLUMN ministry_label TEXT;

CREATE INDEX IF NOT EXISTS idx_facility_bookings_event
    ON facility_bookings (event_id);
