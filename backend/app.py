
import logging
import os
import secrets
import time
import os

from flask import session
from werkzeug.security import generate_password_hash, check_password_hash
import psycopg2
import redis
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from psycopg2 import IntegrityError, OperationalError
from psycopg2.extras import RealDictCursor

load_dotenv()

app = Flask(__name__)
app.config.update(
    SECRET_KEY=os.environ.get("SECRET_KEY"),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE", "false").lower()
    == "true",
    PERMANENT_SESSION_LIFETIME=60 * 60 * 8,
)

if not app.config["SECRET_KEY"]:
    raise RuntimeError("SECRET_KEY must be configured.")
CORS(app, resources={r"/api/*": {"origins": ["http://localhost:5173"]}})

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://seatsure_user:local_dev_change_me@localhost:5432/seatsure",
)
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

logging.basicConfig(level=logging.INFO)


def get_db_connection():
    return psycopg2.connect(DATABASE_URL, connect_timeout=3)


def get_redis_client():
    return redis.Redis.from_url(
        REDIS_URL, socket_connect_timeout=2, socket_timeout=2
    )


@app.get("/")
def index():
    return jsonify({
        "name": "SeatSure API",
        "message": "Cinema booking API is running.",
        "endpoints": [
            "/health",
            "/api/movies",
            "/api/bookings",
        ],
    })


@app.get("/health")
def health():
    services = {"database": "error", "redis": "error"}

    try:
        with get_db_connection() as connection:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        services["database"] = "ok"
    except Exception:
        app.logger.exception("PostgreSQL health check failed")

    try:
        get_redis_client().ping()
        services["redis"] = "ok"
    except Exception:
        app.logger.exception("Redis health check failed")

    healthy = all(value == "ok" for value in services.values())

    return jsonify({
        "status": "ok" if healthy else "degraded",
        "services": services,
    }), 200 if healthy else 503


@app.get("/api/movies")
def list_movies():
    try:
        with get_db_connection() as connection:
            with connection.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("""
                    SELECT id, title, genre, duration_min, language,
                           description, poster_url
                    FROM movies
                    ORDER BY id
                """)
                movies = cursor.fetchall()

        return jsonify([dict(movie) for movie in movies])

    except OperationalError:
        app.logger.exception("Could not connect to PostgreSQL")
        return jsonify({"error": "Database unavailable."}), 503
    except Exception:
        app.logger.exception("Could not load movies")
        return jsonify({"error": "Could not load movies."}), 500


@app.get("/api/movies/<int:movie_id>/shows")
def list_shows(movie_id):
    try:
        with get_db_connection() as connection:
            with connection.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("""
                    SELECT s.id, s.movie_id, s.hall_id, s.starts_at,
                           s.price, h.name AS hall_name
                    FROM shows s
                    JOIN cinema_halls h ON h.id = s.hall_id
                    WHERE s.movie_id = %s
                      AND s.starts_at > CURRENT_TIMESTAMP
                    ORDER BY s.starts_at
                """, (movie_id,))
                shows = cursor.fetchall()

        return jsonify([dict(show) for show in shows])

    except Exception:
        app.logger.exception("Could not load showtimes")
        return jsonify({"error": "Could not load showtimes."}), 500


@app.get("/api/shows/<int:show_id>/seats")
def list_show_seats(show_id):
    try:
        with get_db_connection() as connection:
            with connection.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("""
                    SELECT
    s.id,
    s.row_label,
    s.seat_number,
    CASE
        WHEN bs.id IS NOT NULL THEN 'booked'
        ELSE 'available'
    END AS status
FROM shows sh
JOIN seats s ON s.hall_id = sh.hall_id
LEFT JOIN booking_seats bs
    ON bs.show_id = sh.id
    AND bs.seat_id = s.id
    AND bs.status = 'confirmed'
WHERE sh.id = %s
ORDER BY s.row_label, s.seat_number
                """, (show_id,))
                seats = cursor.fetchall()

                if not seats:
                    cursor.execute(
                        "SELECT 1 FROM shows WHERE id = %s",
                        (show_id,),
                    )
                    if cursor.fetchone() is None:
                        return jsonify({"error": "Show not found."}), 404

        return jsonify([dict(seat) for seat in seats])

    except Exception:
        app.logger.exception("Could not load seats")
        return jsonify({"error": "Could not load seats."}), 500


@app.post("/api/bookings")
def create_booking():
    user_id = session.get("user_id")

    if not user_id:

        return jsonify({
        "error": "Please log in before booking tickets."
        }), 401

    customer_name = session.get("user_name")
    customer_email = session.get("user_email")


    data = request.get_json(silent=True) or {}

    customer_name = data.get("customer_name")
    customer_email = data.get("customer_email")
    show_id = data.get("show_id")
    seat_ids = data.get("seat_ids")

    if not isinstance(customer_name, str) or not customer_name.strip():
        return jsonify({"error": "Customer name is required."}), 400

    if not isinstance(customer_email, str) or "@" not in customer_email:
        return jsonify({"error": "A valid email address is required."}), 400

    if isinstance(show_id, bool) or not isinstance(show_id, int) or show_id < 1:
        return jsonify({"error": "A valid show_id is required."}), 400

    if (
        not isinstance(seat_ids, list)
        or not 1 <= len(seat_ids) <= 6
        or any(isinstance(sid, bool) or not isinstance(sid, int) or sid < 1
               for sid in seat_ids)
        or len(set(seat_ids)) != len(seat_ids)
    ):
        return jsonify({
            "error": "Select between 1 and 6 distinct valid seats."
        }), 400

    try:
        with get_db_connection() as connection:
            with connection.cursor(cursor_factory=RealDictCursor) as cursor:
                # Lock the show row while checking and creating a booking.
                cursor.execute("""
                    SELECT id, hall_id, price
                    FROM shows
                    WHERE id = %s
                      AND starts_at > CURRENT_TIMESTAMP
                    FOR UPDATE
                """, (show_id,))
                show = cursor.fetchone()

                if show is None:
                    return jsonify({
                        "error": "Show not found or already started."
                    }), 404

                cursor.execute("""
                    SELECT id
                    FROM seats
                    WHERE hall_id = %s AND id = ANY(%s)
                    ORDER BY id
                """, (show["hall_id"], seat_ids))
                valid_seats = cursor.fetchall()

                if len(valid_seats) != len(seat_ids):
                    return jsonify({
                        "error": "One or more seats do not belong to this show."
                    }), 400

                cursor.execute("""
                    SELECT bs.seat_id
                    FROM booking_seats bs
                    JOIN bookings b ON b.id = bs.booking_id
                    WHERE bs.show_id = %s
                      AND bs.seat_id = ANY(%s)
                      AND b.status = 'confirmed'
                """, (show_id, seat_ids))
                if cursor.fetchall():
                    return jsonify({
                        "error": "One or more selected seats are already booked."
                    }), 409

                price = show["price"]
                total = price * len(seat_ids)
                reference = "SS-" + secrets.token_hex(4).upper()

                cursor.execute("""
                    INSERT INTO bookings
                        (booking_reference, show_id, customer_name,
                         customer_email, total_amount,user_id)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    RETURNING id, booking_reference, show_id,
                              customer_name, customer_email,
                              total_amount, status, created_at
                """, (
                    reference,
                    show_id,
                    customer_name.strip(),
                    customer_email.strip().lower(),
                    total,
                    user_id,
                ))
                booking = cursor.fetchone()

                for seat_id in seat_ids:
                    cursor.execute("""
                        INSERT INTO booking_seats
                            (booking_id, show_id, seat_id, price)
                        VALUES (%s, %s, %s, %s)
                    """, (booking["id"], show_id, seat_id, price))

                cursor.execute("""
                    SELECT id, row_label, seat_number
                    FROM seats
                    WHERE id = ANY(%s)
                    ORDER BY row_label, seat_number
                """, (seat_ids,))
                booked_seats = cursor.fetchall()

        result = dict(booking)
        result["seats"] = [dict(seat) for seat in booked_seats]
        result["total_amount"] = float(result["total_amount"])

        return jsonify(result), 201

    except IntegrityError:
        app.logger.info("Booking conflict for show %s", show_id)
        return jsonify({
            "error": "A selected seat has just been booked. Refresh seat availability."
        }), 409
    except OperationalError:
        app.logger.exception("Database unavailable during booking")
        return jsonify({"error": "Database unavailable."}), 503
    except Exception:
        app.logger.exception("Could not create booking")
        return jsonify({"error": "Could not create booking."}), 500


@app.route("/api/bookings", methods=["GET"])
def get_customer_bookings():
    user_id = session.get("user_id")

    if not user_id:
        return jsonify({"error": "Please log in first."}), 401

    conn = get_db_connection()

    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                SELECT
                    b.booking_reference,
                    b.customer_name,
                    b.total_amount,
                    b.status,
                    b.created_at,
                    m.title AS movie_title,
                    sh.starts_at,
                    h.name AS hall_name,
                    COALESCE(
                        STRING_AGG(
                            s.row_label || s.seat_number::text,
                            ', ' ORDER BY s.row_label, s.seat_number
                        ),
                        ''
                    ) AS seats
                FROM bookings b
                LEFT JOIN booking_seats bs
                    ON bs.booking_id = b.id
                LEFT JOIN seats s
                    ON s.id = bs.seat_id
                LEFT JOIN shows sh
                    ON sh.id = b.show_id
                LEFT JOIN movies m
                    ON m.id = sh.movie_id
                LEFT JOIN cinema_halls h
                    ON h.id = sh.hall_id
                WHERE b.user_id = %s
                GROUP BY b.id, m.title, sh.starts_at, h.name
                ORDER BY b.created_at DESC
                """,
                (user_id,),
            )

            bookings = cur.fetchall()

        for booking in bookings:
            booking["total_amount"] = float(booking["total_amount"])

            for field in ("created_at", "starts_at"):
                if booking[field]:
                    booking[field] = booking[field].isoformat()

        return jsonify({"bookings": bookings}), 200

    except Exception:
        app.logger.exception("Retrieving customer bookings failed")
        return jsonify({"error": "Could not retrieve bookings."}), 500

    finally:
        conn.close()

@app.route(
    "/api/bookings/<string:reference>/cancel",
    methods=["POST"],
)
def cancel_booking(reference):
    user_id = session.get("user_id")

    if not user_id:
        return jsonify({"error": "Please log in first."}), 401

    conn = get_db_connection()

    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """
                    SELECT id, booking_reference, status
                    FROM bookings
                    WHERE booking_reference = %s
                      AND user_id = %s
                    FOR UPDATE
                    """,
                    (reference, user_id),
                )

                booking = cur.fetchone()

                if not booking:
                    return jsonify({
                        "error": "Booking not found in your account."
                    }), 404

                if booking["status"] == "cancelled":
                    return jsonify({
                        "message": "This booking is already cancelled.",
                        "status": "cancelled",
                    }), 200

                cur.execute(
                    """
                    UPDATE bookings
                    SET status = 'cancelled'
                    WHERE id = %s
                    """,
                    (booking["id"],),
                )

                cur.execute(
                    """
                    UPDATE booking_seats
                    SET status = 'cancelled'
                    WHERE booking_id = %s
                      AND status = 'confirmed'
                    """,
                    (booking["id"],),
                )

        return jsonify({
            "message": "Booking cancelled successfully.",
            "booking_reference": booking["booking_reference"],
            "status": "cancelled",
        }), 200

    except Exception:
        app.logger.exception("Booking cancellation failed")
        return jsonify({"error": "Could not cancel the booking."}), 500

    finally:
        conn.close() 

@app.route("/api/auth/signup", methods=["POST"])
def signup():
    data = request.get_json(silent=True) or {}

    full_name = data.get("full_name", "").strip()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not full_name or not email or not password:
        return jsonify({
            "error": "Name, email and password are required."
        }), 400

    if len(full_name) > 100 or len(email) > 150:
        return jsonify({"error": "Input is too long."}), 400

    if len(password) < 8 or len(password) > 128:
        return jsonify({
            "error": "Password must contain 8 to 128 characters."
        }), 400

    password_hash = generate_password_hash(password)
    conn = get_db_connection()

    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """
                    INSERT INTO users (full_name, email, password_hash)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (email) DO NOTHING
                    RETURNING id, full_name, email
                    """,
                    (full_name, email, password_hash),
                )

                user = cur.fetchone()

                if not user:
                    return jsonify({
                        "error": "An account with this email already exists."
                    }), 409

        session.clear()
        session.permanent = True
        session["user_id"] = user["id"]
        session["user_name"] = user["full_name"]
        session["user_email"] = user["email"]
        session["user_role"] = "customer"
        user["role"] = "customer"

        return jsonify({"user": dict(user)}), 201

    except Exception:
        app.logger.exception("Signup failed")
        return jsonify({"error": "Could not create account."}), 500

    finally:
        conn.close()


@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}

    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not email or not password:
        return jsonify({
            "error": "Email and password are required."
        }), 400

    conn = get_db_connection()

    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                SELECT id, full_name, email, password_hash, role
                FROM users
                WHERE email = %s
                """,
                (email,),
            )
            user = cur.fetchone()

        if not user or not check_password_hash(
            user["password_hash"], password
        ):
            return jsonify({
                "error": "Invalid email or password."
            }), 401

        session.clear()
        session.permanent = True
        session["user_id"] = user["id"]
        session["user_name"] = user["full_name"]
        session["user_email"] = user["email"]
        session["user_role"] = user["role"]

        return jsonify({
            "user": {
                "id": user["id"],
                "full_name": user["full_name"],
                "email": user["email"],
                "role": user["role"],
            }
        }), 200

    except Exception:
        app.logger.exception("Login failed")
        return jsonify({"error": "Could not log in."}), 500

    finally:
        conn.close()


@app.route("/api/auth/me", methods=["GET"])
def current_user():
    if not session.get("user_id"):
        return jsonify({"user": None}), 200

    return jsonify({
        "user": {
            "id": session["user_id"],
            "full_name": session["user_name"],
            "email": session["user_email"],
            "role": session.get("user_role", "customer"),
        }
    }), 200


@app.route("/api/auth/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"message": "Logged out successfully."}), 200   


def ensure_admin_schema():
    """Additive migrations for admin features; preserves existing booking data."""
    admin_email = os.getenv("ADMIN_EMAIL", "admin@seatsure.local").strip().lower()
    admin_password = os.getenv("ADMIN_PASSWORD", "")
    with get_db_connection() as conn, conn.cursor() as cur:
        cur.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                full_name VARCHAR(100) NOT NULL,
                email VARCHAR(150) NOT NULL UNIQUE,
                password_hash VARCHAR(255) NOT NULL,
                role VARCHAR(20) NOT NULL DEFAULT 'customer'
                    CHECK (role IN ('customer','admin')),
                created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'customer';
            CREATE TABLE IF NOT EXISTS cinema_halls (
                id SERIAL PRIMARY KEY,
                name VARCHAR(80) NOT NULL UNIQUE,
                total_rows INTEGER NOT NULL DEFAULT 6,
                seats_per_row INTEGER NOT NULL DEFAULT 10
            );
            ALTER TABLE cinema_halls ADD COLUMN IF NOT EXISTS total_rows INTEGER NOT NULL DEFAULT 6;
            ALTER TABLE cinema_halls ADD COLUMN IF NOT EXISTS seats_per_row INTEGER NOT NULL DEFAULT 10;
            CREATE TABLE IF NOT EXISTS seats (
                id SERIAL PRIMARY KEY,
                hall_id INTEGER NOT NULL REFERENCES cinema_halls(id) ON DELETE CASCADE,
                row_label CHAR(1) NOT NULL,
                seat_number INTEGER NOT NULL CHECK (seat_number > 0),
                category VARCHAR(20) NOT NULL DEFAULT 'Standard',
                UNIQUE(hall_id,row_label,seat_number)
            );
            ALTER TABLE seats ADD COLUMN IF NOT EXISTS category VARCHAR(20) NOT NULL DEFAULT 'Standard';
            CREATE TABLE IF NOT EXISTS shows (
                id SERIAL PRIMARY KEY,
                movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
                hall_id INTEGER NOT NULL REFERENCES cinema_halls(id) ON DELETE CASCADE,
                starts_at TIMESTAMPTZ NOT NULL,
                price NUMERIC(8,2) NOT NULL DEFAULT 800 CHECK (price >= 0),
                UNIQUE(movie_id,hall_id,starts_at)
            );
            CREATE TABLE IF NOT EXISTS bookings (
                id SERIAL PRIMARY KEY,
                booking_reference VARCHAR(20) NOT NULL UNIQUE,
                show_id INTEGER NOT NULL REFERENCES shows(id),
                customer_name VARCHAR(100) NOT NULL,
                customer_email VARCHAR(150) NOT NULL,
                total_amount NUMERIC(10,2) NOT NULL CHECK(total_amount >= 0),
                status VARCHAR(20) NOT NULL DEFAULT 'confirmed'
                    CHECK(status IN ('confirmed','cancelled','pending','expired')),
                created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(id,show_id)
            );
            ALTER TABLE bookings ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
            CREATE TABLE IF NOT EXISTS booking_seats (
                id SERIAL PRIMARY KEY,
                booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
                show_id INTEGER NOT NULL REFERENCES shows(id),
                seat_id INTEGER NOT NULL REFERENCES seats(id),
                price NUMERIC(8,2) NOT NULL DEFAULT 800 CHECK(price >= 0),
                status VARCHAR(20) NOT NULL DEFAULT 'confirmed'
            );
            ALTER TABLE booking_seats ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'confirmed';
            UPDATE booking_seats bs SET status=b.status
                FROM bookings b WHERE b.id=bs.booking_id AND b.status='cancelled';
            ALTER TABLE booking_seats DROP CONSTRAINT IF EXISTS unique_show_seat;
            CREATE UNIQUE INDEX IF NOT EXISTS unique_active_show_seat
                ON booking_seats(show_id,seat_id) WHERE status='confirmed';
            CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
            CREATE INDEX IF NOT EXISTS idx_admin_booking_created ON bookings(created_at DESC);
        """)
        # Seed default screens and seats only when absent; never reset existing records.
        cur.execute("""
            INSERT INTO cinema_halls(name,total_rows,seats_per_row)
            VALUES ('Screen 1',6,10),('Screen 2',6,10),('Screen 3',6,10)
            ON CONFLICT(name) DO NOTHING;
            INSERT INTO seats(hall_id,row_label,seat_number,category)
            SELECT h.id, r.row_label, n.seat_number,
                   CASE WHEN r.row_label IN ('A','B') THEN 'Premium' ELSE 'Standard' END
            FROM cinema_halls h
            CROSS JOIN (VALUES ('A'),('B'),('C'),('D'),('E'),('F')) AS r(row_label)
            CROSS JOIN generate_series(1,10) AS n(seat_number)
            ON CONFLICT(hall_id,row_label,seat_number) DO NOTHING;
            INSERT INTO shows(movie_id,hall_id,starts_at,price)
            SELECT m.id,h.id,
                   (CURRENT_DATE + d.day_offset + make_interval(hours => 12 + m.id))::timestamp AT TIME ZONE 'UTC',
                   800
            FROM movies m
            JOIN cinema_halls h ON h.name = 'Screen ' || (((m.id-1)%3)+1)::text
            CROSS JOIN generate_series(0,2) AS d(day_offset)
            ON CONFLICT DO NOTHING;
        """)
        if admin_password:
            cur.execute("""
                INSERT INTO users(full_name,email,password_hash,role)
                VALUES('SeatSure Administrator',%s,%s,'admin')
                ON CONFLICT(email) DO UPDATE SET role='admin', password_hash=EXCLUDED.password_hash
            """, (admin_email, generate_password_hash(admin_password)))
        else:
            app.logger.warning("ADMIN_PASSWORD is not set; admin account bootstrap skipped.")
    app.logger.info("Admin schema migration completed.")

# Register admin routes after shared database helpers and app are defined.
import admin_routes as _admin_routes
_admin_routes.app = app
_admin_routes.get_db_connection = get_db_connection
app.register_blueprint(_admin_routes.admin_bp)


# Apply safe additive schema migrations when the API starts.
for _schema_attempt in range(10):
    try:
        ensure_admin_schema()
        break
    except Exception:
        if _schema_attempt == 9:
            raise
        time.sleep(2)

if __name__ == "__main__":
    for attempt in range(10):
        try:
            with get_db_connection() as connection:
                with connection.cursor() as cursor:
                    cursor.execute("SELECT 1")
            break
        except Exception:
            if attempt == 9:
                raise
            time.sleep(2)

    app.run(
        host="0.0.0.0",
        port=5000,
        debug=os.getenv("FLASK_DEBUG", "false").lower() == "true",
    )
