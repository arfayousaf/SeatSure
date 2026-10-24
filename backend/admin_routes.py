
from flask import Blueprint, jsonify, request, session
from psycopg2 import IntegrityError
from psycopg2.extras import RealDictCursor
from datetime import datetime

admin_bp = Blueprint("admin", __name__)

def admin_required():
    if not session.get("user_id"):
        return jsonify({"error": "Please log in first."}), 401
    if session.get("user_role") != "admin":
        return jsonify({"error": "Administrator access required."}), 403
    return None

def rows_as_dicts(rows):
    result = []
    for row in rows:
        item = dict(row)
        for key, value in list(item.items()):
            if hasattr(value, "isoformat"):
                item[key] = value.isoformat()
            elif key in ("price", "total_amount", "revenue") and value is not None:
                item[key] = float(value)
        result.append(item)
    return result

@admin_bp.get("/api/admin/dashboard")
def admin_dashboard():
    denied = admin_required()
    if denied: return denied
    try:
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT
                  (SELECT COUNT(*) FROM movies) AS movie_count,
                  (SELECT COUNT(*) FROM cinema_halls) AS hall_count,
                  (SELECT COUNT(*) FROM shows WHERE starts_at > CURRENT_TIMESTAMP) AS upcoming_shows,
                  (SELECT COUNT(*) FROM bookings b WHERE b.status = 'confirmed') AS confirmed_bookings,
                  (SELECT COUNT(*) FROM booking_seats bs JOIN bookings b ON b.id=bs.booking_id
                    WHERE b.status='confirmed' AND bs.status='confirmed') AS tickets_sold,
                  (SELECT COALESCE(SUM(b.total_amount),0) FROM bookings b WHERE b.status='confirmed') AS total_revenue
            """)
            summary = dict(cur.fetchone())
            summary["total_revenue"] = float(summary["total_revenue"] or 0)
            cur.execute("""
                SELECT m.id, m.title, COUNT(bs.id) AS tickets_sold,
                       COALESCE(SUM(bs.price),0) AS revenue
                FROM movies m
                LEFT JOIN shows sh ON sh.movie_id=m.id
                LEFT JOIN bookings b ON b.show_id=sh.id AND b.status='confirmed'
                LEFT JOIN booking_seats bs ON bs.booking_id=b.id AND bs.status='confirmed'
                GROUP BY m.id, m.title ORDER BY revenue DESC, m.title LIMIT 10
            """)
            per_movie = rows_as_dicts(cur.fetchall())
            cur.execute("""
                SELECT sh.id AS show_id, m.title AS movie_title, h.name AS hall_name,
                       sh.starts_at, sh.price,
                       COUNT(s.id) AS total_seats,
                       COUNT(bs.id) AS tickets_sold,
                       CASE WHEN COUNT(s.id)=0 THEN 0
                         ELSE ROUND(COUNT(bs.id)::numeric*100/COUNT(s.id),1) END AS occupancy_percent
                FROM shows sh
                JOIN movies m ON m.id=sh.movie_id
                JOIN cinema_halls h ON h.id=sh.hall_id
                JOIN seats s ON s.hall_id=sh.hall_id
                LEFT JOIN booking_seats bs ON bs.show_id=sh.id AND bs.seat_id=s.id AND bs.status='confirmed'
                LEFT JOIN bookings b ON b.id=bs.booking_id AND b.status='confirmed'
                WHERE sh.starts_at > CURRENT_TIMESTAMP
                GROUP BY sh.id,m.title,h.name ORDER BY sh.starts_at LIMIT 10
            """)
            occupancy = rows_as_dicts(cur.fetchall())
            cur.execute("""
                SELECT b.booking_reference, b.customer_name, b.customer_email,
                       b.status, b.total_amount, b.created_at, m.title AS movie_title
                FROM bookings b JOIN shows sh ON sh.id=b.show_id
                JOIN movies m ON m.id=sh.movie_id
                ORDER BY b.created_at DESC LIMIT 8
            """)
            recent = rows_as_dicts(cur.fetchall())
        return jsonify({"summary": summary, "revenue_by_movie": per_movie,
                        "show_occupancy": occupancy, "recent_bookings": recent})
    except Exception:
        app.logger.exception("Admin dashboard failed")
        return jsonify({"error": "Could not load dashboard."}), 500

@admin_bp.route("/api/admin/movies", methods=["GET", "POST"])
def admin_movies():
    denied = admin_required()
    if denied: return denied
    if request.method == "GET":
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT id,title,genre,duration_min,language,description,poster_url FROM movies ORDER BY id DESC")
            return jsonify(rows_as_dicts(cur.fetchall()))
    data = request.get_json(silent=True) or {}
    title = str(data.get("title","")).strip()
    genre = str(data.get("genre","")).strip()
    language = str(data.get("language","English")).strip() or "English"
    description = str(data.get("description","")).strip()
    poster_url = str(data.get("poster_url","")).strip() or None
    try: duration = int(data.get("duration_min", 0))
    except (ValueError, TypeError): duration = 0
    if not title or not genre or not description or not 1 <= duration <= 1000:
        return jsonify({"error":"Title, genre, description and a valid duration are required."}), 400
    try:
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""INSERT INTO movies(title,genre,duration_min,language,description,poster_url)
                           VALUES(%s,%s,%s,%s,%s,%s)
                           RETURNING id,title,genre,duration_min,language,description,poster_url""",
                        (title,genre,duration,language,description,poster_url))
            movie = rows_as_dicts([cur.fetchone()])[0]
        return jsonify(movie), 201
    except Exception:
        app.logger.exception("Admin movie create failed")
        return jsonify({"error":"Could not create movie."}), 500

@admin_bp.route("/api/admin/movies/<int:movie_id>", methods=["PUT", "DELETE"])
def admin_movie_detail(movie_id):
    denied = admin_required()
    if denied: return denied
    try:
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            if request.method == "DELETE":
                cur.execute("""SELECT COUNT(*) AS n FROM bookings b JOIN shows sh ON sh.id=b.show_id
                               WHERE sh.movie_id=%s AND b.status='confirmed'""", (movie_id,))
                if cur.fetchone()["n"]:
                    return jsonify({"error":"Cannot delete a movie with confirmed bookings."}), 409
                cur.execute("DELETE FROM movies WHERE id=%s RETURNING id", (movie_id,))
                if not cur.fetchone(): return jsonify({"error":"Movie not found."}), 404
                return jsonify({"message":"Movie deleted."})
            data = request.get_json(silent=True) or {}
            title = str(data.get("title","")).strip()
            genre = str(data.get("genre","")).strip()
            language = str(data.get("language","English")).strip() or "English"
            description = str(data.get("description","")).strip()
            poster_url = str(data.get("poster_url","")).strip() or None
            try: duration = int(data.get("duration_min", 0))
            except (ValueError, TypeError): duration = 0
            if not title or not genre or not description or not 1 <= duration <= 1000:
                return jsonify({"error":"Title, genre, description and a valid duration are required."}), 400
            cur.execute("""UPDATE movies SET title=%s,genre=%s,duration_min=%s,language=%s,
                           description=%s,poster_url=%s WHERE id=%s
                           RETURNING id,title,genre,duration_min,language,description,poster_url""",
                        (title,genre,duration,language,description,poster_url,movie_id))
            movie=cur.fetchone()
            if not movie: return jsonify({"error":"Movie not found."}), 404
            return jsonify(rows_as_dicts([movie])[0])
    except Exception:
        app.logger.exception("Admin movie update/delete failed")
        return jsonify({"error":"Could not update movie. It may be linked to existing bookings."}), 409

@admin_bp.route("/api/admin/halls", methods=["GET", "POST"])
def admin_halls():
    denied = admin_required()
    if denied: return denied
    if request.method == "GET":
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""SELECT h.id,h.name,h.total_rows,h.seats_per_row,
                           COUNT(s.id) AS seat_count,
                           COUNT(s.id) FILTER (WHERE s.category='Premium') AS premium_seats
                           FROM cinema_halls h LEFT JOIN seats s ON s.hall_id=h.id
                           GROUP BY h.id ORDER BY h.id DESC""")
            return jsonify(rows_as_dicts(cur.fetchall()))
    data=request.get_json(silent=True) or {}
    name=str(data.get("name","")).strip()
    try: total_rows=int(data.get("total_rows",6)); seats_per_row=int(data.get("seats_per_row",10))
    except (ValueError,TypeError): total_rows=0; seats_per_row=0
    premium_rows=int(data.get("premium_rows",0) or 0)
    if not name or len(name)>80 or not 1<=total_rows<=26 or not 1<=seats_per_row<=30 or not 0<=premium_rows<=total_rows:
        return jsonify({"error":"Provide a name, 1–26 rows, 1–30 seats per row and valid premium rows."}),400
    try:
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""INSERT INTO cinema_halls(name,total_rows,seats_per_row)
                           VALUES(%s,%s,%s) RETURNING id,name,total_rows,seats_per_row""",
                        (name,total_rows,seats_per_row))
            hall=cur.fetchone()
            for row_index in range(total_rows):
                label=chr(65+row_index)
                category="Premium" if row_index < premium_rows else "Standard"
                cur.execute("""INSERT INTO seats(hall_id,row_label,seat_number,category)
                               SELECT %s,%s,n,%s FROM generate_series(1,%s) n""",
                            (hall["id"],label,category,seats_per_row))
        return jsonify(rows_as_dicts([hall])[0]),201
    except IntegrityError:
        return jsonify({"error":"A hall with this name already exists."}),409
    except Exception:
        app.logger.exception("Hall creation failed")
        return jsonify({"error":"Could not create hall."}),500

@admin_bp.route("/api/admin/halls/<int:hall_id>", methods=["PUT","DELETE"])
def admin_hall_detail(hall_id):
    denied=admin_required()
    if denied: return denied
    data=request.get_json(silent=True) or {}
    try:
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT id,name,total_rows,seats_per_row FROM cinema_halls WHERE id=%s FOR UPDATE",(hall_id,))
            hall=cur.fetchone()
            if not hall: return jsonify({"error":"Hall not found."}),404
            if request.method=="DELETE":
                cur.execute("""SELECT COUNT(*) AS n FROM bookings b JOIN shows sh ON sh.id=b.show_id
                               WHERE sh.hall_id=%s AND b.status='confirmed'""",(hall_id,))
                if cur.fetchone()["n"]: return jsonify({"error":"Cannot delete a hall with confirmed bookings."}),409
                cur.execute("DELETE FROM cinema_halls WHERE id=%s",(hall_id,))
                return jsonify({"message":"Hall deleted."})
            name=str(data.get("name",hall["name"])).strip()
            try: total_rows=int(data.get("total_rows",hall["total_rows"])); seats_per_row=int(data.get("seats_per_row",hall["seats_per_row"]))
            except (ValueError,TypeError): return jsonify({"error":"Rows and seats per row must be numbers."}),400
            premium_rows=int(data.get("premium_rows",0) or 0)
            cur.execute("""SELECT COUNT(*) AS n FROM shows sh JOIN bookings b ON b.show_id=sh.id
                           WHERE sh.hall_id=%s AND b.status='confirmed'""",(hall_id,))
            if cur.fetchone()["n"] and (total_rows != hall["total_rows"] or seats_per_row != hall["seats_per_row"]):
                return jsonify({"error":"Cannot change seat layout while the hall has confirmed bookings."}),409
            if not name or not 1<=total_rows<=26 or not 1<=seats_per_row<=30 or not 0<=premium_rows<=total_rows:
                return jsonify({"error":"Invalid hall name or seat layout."}),400
            cur.execute("UPDATE cinema_halls SET name=%s,total_rows=%s,seats_per_row=%s WHERE id=%s",
                        (name,total_rows,seats_per_row,hall_id))
            cur.execute("DELETE FROM seats WHERE hall_id=%s",(hall_id,))
            for row_index in range(total_rows):
                category="Premium" if row_index<premium_rows else "Standard"
                cur.execute("""INSERT INTO seats(hall_id,row_label,seat_number,category)
                               SELECT %s,%s,n,%s FROM generate_series(1,%s) n""",
                            (hall_id,chr(65+row_index),category,seats_per_row))
        return jsonify({"message":"Hall updated."})
    except IntegrityError:
        return jsonify({"error":"Hall name must be unique and its seats cannot be removed if booked."}),409
    except Exception:
        app.logger.exception("Hall update/delete failed")
        return jsonify({"error":"Could not update hall."}),500

@admin_bp.route("/api/admin/shows", methods=["GET","POST"])
def admin_shows():
    denied=admin_required()
    if denied: return denied
    if request.method=="GET":
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""SELECT sh.id,sh.movie_id,sh.hall_id,sh.starts_at,sh.price,m.title AS movie_title,
                           m.duration_min,h.name AS hall_name FROM shows sh JOIN movies m ON m.id=sh.movie_id
                           JOIN cinema_halls h ON h.id=sh.hall_id ORDER BY sh.starts_at DESC""")
            return jsonify(rows_as_dicts(cur.fetchall()))
    data=request.get_json(silent=True) or {}
    try: movie_id=int(data.get("movie_id")); hall_id=int(data.get("hall_id")); price=float(data.get("price"))
    except (ValueError,TypeError): return jsonify({"error":"Movie, hall and a valid price are required."}),400
    starts_at=str(data.get("starts_at","")).strip()
    if not starts_at or price<0: return jsonify({"error":"A start date/time and non-negative price are required."}),400
    try:
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT duration_min FROM movies WHERE id=%s",(movie_id,))
            movie=cur.fetchone()
            cur.execute("SELECT id FROM cinema_halls WHERE id=%s",(hall_id,))
            if not movie or not cur.fetchone(): return jsonify({"error":"Select an existing movie and hall."}),400
            cur.execute("""SELECT sh.id FROM shows sh JOIN movies oldm ON oldm.id=sh.movie_id
                           WHERE sh.hall_id=%s AND sh.starts_at < (%s::timestamptz + (%s * interval '1 minute'))
                           AND (sh.starts_at + (oldm.duration_min * interval '1 minute')) > %s::timestamptz
                           LIMIT 1""",(hall_id,starts_at,movie["duration_min"],starts_at))
            if cur.fetchone(): return jsonify({"error":"This show overlaps another show scheduled in the same hall."}),409
            cur.execute("""INSERT INTO shows(movie_id,hall_id,starts_at,price)
                           VALUES(%s,%s,%s::timestamptz,%s)
                           RETURNING id,movie_id,hall_id,starts_at,price""",(movie_id,hall_id,starts_at,price))
            show=rows_as_dicts([cur.fetchone()])[0]
        return jsonify(show),201
    except IntegrityError:
        return jsonify({"error":"This show conflicts with an existing schedule."}),409
    except Exception:
        app.logger.exception("Show creation failed")
        return jsonify({"error":"Could not schedule show."}),500

@admin_bp.route("/api/admin/shows/<int:show_id>", methods=["PUT","DELETE"])
def admin_show_detail(show_id):
    denied=admin_required()
    if denied: return denied
    data=request.get_json(silent=True) or {}
    try:
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT id,movie_id,hall_id,starts_at,price FROM shows WHERE id=%s FOR UPDATE",(show_id,))
            old=cur.fetchone()
            if not old: return jsonify({"error":"Show not found."}),404
            if request.method=="DELETE":
                cur.execute("SELECT COUNT(*) AS n FROM bookings WHERE show_id=%s AND status='confirmed'",(show_id,))
                if cur.fetchone()["n"]: return jsonify({"error":"Cancel confirmed bookings before deleting this show."}),409
                cur.execute("DELETE FROM shows WHERE id=%s",(show_id,))
                return jsonify({"message":"Show deleted."})
            movie_id=int(data.get("movie_id",old["movie_id"])); hall_id=int(data.get("hall_id",old["hall_id"]))
            starts_at=str(data.get("starts_at",old["starts_at"].isoformat()))
            price=float(data.get("price",old["price"]))
            cur.execute("SELECT duration_min FROM movies WHERE id=%s",(movie_id,)); movie=cur.fetchone()
            if not movie or price<0: return jsonify({"error":"Invalid movie or price."}),400
            cur.execute("""SELECT sh.id FROM shows sh JOIN movies om ON om.id=sh.movie_id
                           WHERE sh.hall_id=%s AND sh.id<>%s
                           AND sh.starts_at < (%s::timestamptz + (%s * interval '1 minute'))
                           AND sh.starts_at + (om.duration_min * interval '1 minute') > %s::timestamptz
                           LIMIT 1""",(hall_id,show_id,starts_at,movie["duration_min"],starts_at))
            if cur.fetchone(): return jsonify({"error":"This show overlaps another show in the same hall."}),409
            cur.execute("""UPDATE shows SET movie_id=%s,hall_id=%s,starts_at=%s::timestamptz,price=%s
                           WHERE id=%s RETURNING id,movie_id,hall_id,starts_at,price""",
                        (movie_id,hall_id,starts_at,price,show_id))
            return jsonify(rows_as_dicts([cur.fetchone()])[0])
    except Exception:
        app.logger.exception("Show update/delete failed")
        return jsonify({"error":"Could not update show. Check existing bookings and schedule."}),409

@admin_bp.get("/api/admin/bookings")
def admin_bookings():
    denied=admin_required()
    if denied: return denied
    status=request.args.get("status")
    show_id=request.args.get("show_id")
    date=request.args.get("date")
    query="""SELECT b.id,b.booking_reference,b.customer_name,b.customer_email,b.status,b.total_amount,b.created_at,
                     m.title AS movie_title,sh.starts_at,h.name AS hall_name,
                     COALESCE(STRING_AGG(s.row_label||s.seat_number::text,', ' ORDER BY s.row_label,s.seat_number),'') AS seats
              FROM bookings b JOIN shows sh ON sh.id=b.show_id JOIN movies m ON m.id=sh.movie_id
              JOIN cinema_halls h ON h.id=sh.hall_id LEFT JOIN booking_seats bs ON bs.booking_id=b.id
              LEFT JOIN seats s ON s.id=bs.seat_id WHERE 1=1"""
    params=[]
    if status in ("confirmed","cancelled","pending","expired"): query+=" AND b.status=%s"; params.append(status)
    if show_id and show_id.isdigit(): query+=" AND sh.id=%s"; params.append(int(show_id))
    if date:
        query+=" AND b.created_at::date=%s"; params.append(date)
    query+=" GROUP BY b.id,m.title,sh.starts_at,h.name ORDER BY b.created_at DESC LIMIT 500"
    try:
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(query,params)
            return jsonify(rows_as_dicts(cur.fetchall()))
    except Exception:
        app.logger.exception("Admin bookings failed")
        return jsonify({"error":"Could not load bookings."}),500

@admin_bp.post("/api/admin/bookings/<string:reference>/cancel")
def admin_cancel_booking(reference):
    denied=admin_required()
    if denied: return denied
    try:
        with get_db_connection() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT id,status FROM bookings WHERE booking_reference=%s FOR UPDATE",(reference,))
            booking=cur.fetchone()
            if not booking: return jsonify({"error":"Booking not found."}),404
            if booking["status"]=="cancelled": return jsonify({"message":"Booking already cancelled."})
            cur.execute("UPDATE bookings SET status='cancelled' WHERE id=%s",(booking["id"],))
            cur.execute("UPDATE booking_seats SET status='cancelled' WHERE booking_id=%s",(booking["id"],))
        return jsonify({"message":"Booking cancelled successfully."})
    except Exception:
        app.logger.exception("Admin booking cancellation failed")
        return jsonify({"error":"Could not cancel booking."}),500
