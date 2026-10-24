import { useEffect, useRef, useState } from "react";
import { AlertTriangle, X } from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [canceling, setCanceling] = useState("");
  const [pendingCancel, setPendingCancel] = useState(null);
  const cancelButtonRef = useRef(null);

  useEffect(() => {
    if (!pendingCancel) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape" && !canceling) {
        setPendingCancel(null);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    cancelButtonRef.current?.focus();

    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [pendingCancel, canceling]);

  async function loadBookings() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE}/api/bookings`, {
        credentials: "same-origin",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load bookings.");
      }

      setBookings(data.bookings || []);
    } catch (err) {
      setError(err.message || "Could not connect to SeatSure.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBookings();
  }, []);

  async function confirmCancellation() {
    const reference = pendingCancel?.booking_reference;
    if (!reference) return;

    setCanceling(reference);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE}/api/bookings/${encodeURIComponent(reference)}/cancel`,
        {
          method: "POST",
          credentials: "same-origin",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not cancel booking.");
      }

      await loadBookings();
      setPendingCancel(null);
    } catch (err) {
      setError(err.message || "Could not cancel booking.");
    } finally {
      setCanceling("");
    }
  }

  return (
    <section className="my-bookings-page" id="my-bookings">
      <div className="eyebrow">
        <span className="eyebrow-line" />
        YOUR RESERVATIONS
      </div>

      <h1>
        My bookings<span className="heading-dot">.</span>
      </h1>

      <p className="bookings-intro">
        Your reservations, all in one place.
      </p>

      {error && (
        <div className="status-panel error-panel" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="status-panel">Loading your bookings...</div>
      ) : bookings.length === 0 ? (
        <div className="empty-bookings">
          <h3>No bookings yet</h3>
          <p>Your confirmed reservations will appear here.</p>
        </div>
      ) : (
        <div className="booking-cards">
          {bookings.map((booking) => (
            <article
              className="booking-card"
              key={booking.booking_reference}
            >
              <div className="booking-card-top">
                <div>
                  <span className="booking-reference-label">
                    BOOKING REFERENCE
                  </span>
                  <h3>{booking.booking_reference}</h3>
                </div>

                <span
                  className={`booking-status ${
                    booking.status === "cancelled"
                      ? "booking-status-cancelled"
                      : "booking-status-confirmed"
                  }`}
                >
                  {booking.status}
                </span>
              </div>

              <h2>{booking.movie_title || "Movie"}</h2>

              <div className="booking-details">
                <p>
                  <strong>Showtime:</strong>{" "}
                  {booking.starts_at
                    ? new Date(booking.starts_at).toLocaleString()
                    : "Unavailable"}
                </p>

                <p>
                  <strong>Cinema:</strong>{" "}
                  {booking.hall_name || "Unavailable"}
                </p>

                <p>
                  <strong>Seats:</strong>{" "}
                  {booking.seats || "Unavailable"}
                </p>

                <p>
                  <strong>Total:</strong> PKR{" "}
                  {Number(booking.total_amount).toLocaleString()}
                </p>
              </div>

              {booking.status === "confirmed" ? (
                <button
                  className="cancel-booking-button"
                  type="button"
                  disabled={canceling !== ""}
                  onClick={() => setPendingCancel(booking)}
                >
                  {canceling === booking.booking_reference
                    ? "Cancelling..."
                    : "Cancel booking"}
                </button>
              ) : (
                <p className="cancelled-message">
                  This reservation has been cancelled.
                </p>
              )}
            </article>
          ))}
        </div>
      )}

      {pendingCancel && (
        <div
          className="cancel-dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !canceling) {
              setPendingCancel(null);
            }
          }}
        >
          <section
            className="cancel-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="cancel-dialog-title"
            aria-describedby="cancel-dialog-description"
          >
            <button
              className="cancel-dialog-close"
              type="button"
              aria-label="Close cancellation dialog"
              disabled={Boolean(canceling)}
              onClick={() => setPendingCancel(null)}
            >
              <X size={18} />
            </button>

            <span className="cancel-dialog-icon" aria-hidden="true">
              <AlertTriangle size={21} />
            </span>
            <p className="cancel-dialog-kicker">CANCEL RESERVATION</p>
            <h2 id="cancel-dialog-title">Are you sure?</h2>
            <p id="cancel-dialog-description">
              Cancel booking{" "}
              <strong>{pendingCancel.booking_reference}</strong>
              {pendingCancel.movie_title
                ? ` for ${pendingCancel.movie_title}`
                : ""}
              ? This action can’t be undone.
            </p>
            {error && (
              <div className="status-panel error-panel" role="alert">
                {error}
              </div>
            )}
            <div className="cancel-dialog-actions">
              <button
                className="cancel-dialog-keep"
                type="button"
                disabled={Boolean(canceling)}
                onClick={() => setPendingCancel(null)}
              >
                Keep booking
              </button>
              <button
                ref={cancelButtonRef}
                className="cancel-dialog-confirm"
                type="button"
                disabled={Boolean(canceling)}
                onClick={confirmCancellation}
              >
                {canceling ? "Cancelling…" : "Yes, cancel"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}