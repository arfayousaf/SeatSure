ALTER TABLE booking_seats
DROP CONSTRAINT IF EXISTS unique_show_seat;

ALTER TABLE booking_seats
ADD COLUMN IF NOT EXISTS status VARCHAR(20)
NOT NULL DEFAULT 'confirmed';

CREATE UNIQUE INDEX IF NOT EXISTS unique_active_show_seat
ON booking_seats (show_id, seat_id)
WHERE status = 'confirmed';