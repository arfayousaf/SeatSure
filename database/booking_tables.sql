
CREATE TABLE IF NOT EXISTS bookings (
    id SERIAL PRIMARY KEY,
    booking_reference VARCHAR(20) NOT NULL UNIQUE,
    show_id INTEGER NOT NULL REFERENCES shows(id),
    customer_name VARCHAR(100) NOT NULL,
    customer_email VARCHAR(150) NOT NULL,
    total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'confirmed'
        CHECK (status IN ('confirmed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (id, show_id)
);

CREATE TABLE IF NOT EXISTS booking_seats (
    id SERIAL PRIMARY KEY,
    booking_id INTEGER NOT NULL,
    show_id INTEGER NOT NULL REFERENCES shows(id),
    seat_id INTEGER NOT NULL REFERENCES seats(id),
    price NUMERIC(8, 2) NOT NULL CHECK (price >= 0),

    CONSTRAINT fk_booking_show
        FOREIGN KEY (booking_id, show_id)
        REFERENCES bookings(id, show_id)
        ON DELETE CASCADE,

    CONSTRAINT unique_show_seat
        UNIQUE (show_id, seat_id)
);

CREATE INDEX IF NOT EXISTS idx_bookings_customer_email
    ON bookings(customer_email);

CREATE INDEX IF NOT EXISTS idx_booking_seats_booking_id
    ON booking_seats(booking_id);
