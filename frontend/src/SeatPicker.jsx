
import { useMemo } from "react";

const MAX_SEATS = 6;

export default function SeatPicker({
  seats,
  selectedSeats,
  onToggle,
}) {
  const rows = useMemo(() => {
    const grouped = {};

    seats.forEach((seat) => {
      if (!grouped[seat.row_label]) {
        grouped[seat.row_label] = [];
      }
      grouped[seat.row_label].push(seat);
    });

    return grouped;
  }, [seats]);

  const seatRows = Object.entries(rows);

  return (
    <div className="auditorium">
      <div className="cinema-screen-wrap">
        <div className="cinema-screen">SCREEN</div>
      </div>

      <div className="seat-legend">
        <span><i className="seat-key available-key" /> Available</span>
        <span><i className="seat-key selected-key" /> Selected</span>
        <span><i className="seat-key unavailable-key" /> Unavailable</span>
      </div>

      {seatRows.length ? (
        <div className="seat-picker">
          {seatRows.map(([row, rowSeats], rowIndex) => {
            const aisleIndex = Math.ceil(rowSeats.length / 2);
            return (
            <div
              className={`seat-row ${rowIndex === seatRows.length - 1 ? "seat-row-back" : ""}`}
              key={row}
              style={{
                "--row-index": rowIndex,
                "--row-scale": 0.88 + rowIndex * 0.025,
              }}
            >
              <span className="seat-row-label">{row}</span>
              {rowSeats.map((seat, seatIndex) => {
                const isSelected = selectedSeats.includes(seat.id);
                const isUnavailable = seat.status !== "available";
                const limitReached =
                  selectedSeats.length >= MAX_SEATS && !isSelected;

                return (
                  <span className="seat-position" key={seat.id}>
                    {seatIndex === aisleIndex && <span className="seat-aisle" />}
                    <button
                      type="button"
                      className={`seat-button ${isSelected ? "seat-selected" : ""} ${
                        isUnavailable ? "seat-unavailable" : ""
                      } ${limitReached ? "seat-limit-reached" : ""}`}
                      disabled={isUnavailable || limitReached}
                      title={`${row}${seat.seat_number}`}
                      aria-label={`Row ${row}, seat ${seat.seat_number}${
                        isUnavailable ? ", unavailable" : ""
                      }`}
                      aria-pressed={isSelected}
                      onClick={() => onToggle(seat.id)}
                    />
                  </span>
                );
              })}
              <span className="seat-row-label">{row}</span>
            </div>
            );
          })}
        </div>
      ) : (
        <p className="empty-seat-map">No seats are available for this show.</p>
      )}
    </div>
  );
}
