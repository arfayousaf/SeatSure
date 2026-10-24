CREATE TABLE IF NOT EXISTS cinema_halls (
    id SERIAL PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS seats (
    id SERIAL PRIMARY KEY,
    hall_id INTEGER NOT NULL REFERENCES cinema_halls(id) ON DELETE CASCADE,
    row_label CHAR(1) NOT NULL,
    seat_number INTEGER NOT NULL CHECK (seat_number > 0),
    UNIQUE (hall_id, row_label, seat_number)
);

CREATE TABLE IF NOT EXISTS shows (
    id SERIAL PRIMARY KEY,
    movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
    hall_id INTEGER NOT NULL REFERENCES cinema_halls(id) ON DELETE CASCADE,
    starts_at TIMESTAMPTZ NOT NULL,
    price NUMERIC(8, 2) NOT NULL DEFAULT 800 CHECK (price >= 0),
    UNIQUE (movie_id, hall_id, starts_at)
);

INSERT INTO cinema_halls (name)
VALUES ('Screen 1'), ('Screen 2'), ('Screen 3')
ON CONFLICT (name) DO NOTHING;

INSERT INTO seats (hall_id, row_label, seat_number)
SELECT h.id, rows.row_label, numbers.seat_number
FROM cinema_halls h
CROSS JOIN (VALUES ('A'), ('B'), ('C'), ('D'), ('E'), ('F')) AS rows(row_label)
CROSS JOIN generate_series(1, 10) AS numbers(seat_number)
ON CONFLICT (hall_id, row_label, seat_number) DO NOTHING;

INSERT INTO shows (movie_id, hall_id, starts_at, price)
SELECT
    m.id,
    ((m.id - 1) % 3) + 1,
    (CURRENT_DATE + days.day_offset
        + make_interval(hours => 12 + m.id))::timestamp AT TIME ZONE 'UTC',
    800
FROM movies m
CROSS JOIN generate_series(0, 2) AS days(day_offset)
ON CONFLICT (movie_id, hall_id, starts_at) DO NOTHING;
