import SeatPicker from "./SeatPicker";
import MyBookings from "./MyBookings";
import AuthPage from "./AuthPage";
import AdminPanel from "./AdminPanel";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Bookmark, CalendarDays, ChevronDown,
  Clapperboard, Heart, Home, MonitorPlay, Play, Plus, Search, Share2,
  Ticket, UserRound, X
} from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

export default function App() {
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState("All genres");
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [showFavorites, setShowFavorites] = useState(false);
  const [bookingStep, setBookingStep] = useState(1);
  const [shareMessage, setShareMessage] = useState("");
  const searchRef = useRef(null);
  const [apiStatus, setApiStatus] = useState("checking");
  const [currentPage, setCurrentPage] = useState("discover");
const [authMode, setAuthMode] = useState("login");
const [user, setUser] = useState(null);
const [authChecking, setAuthChecking] = useState(true);

  const [selectedMovie, setSelectedMovie] = useState(null);
  const [shows, setShows] = useState([]);
  const [showsLoading, setShowsLoading] = useState(false);
  const [showsError, setShowsError] = useState("");
  const [selectedShow, setSelectedShow] = useState(null);

  const [seats, setSeats] = useState([]);
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [seatsError, setSeatsError] = useState("");
  const [customerName, setCustomerName] = useState("");
const [customerEmail, setCustomerEmail] = useState("");
const [bookingLoading, setBookingLoading] = useState(false);
const [bookingError, setBookingError] = useState("");
const [confirmedBooking, setConfirmedBooking] = useState(null);


  useEffect(() => {
    let active = true;

    async function loadMovies() {
      try {
        const response = await fetch(`${API_BASE}/api/movies`);
        if (!response.ok) throw new Error("API unavailable");

        const data = await response.json();

        if (active) {
          setMovies(data);
          setApiStatus("online");
          setError("");
        }
      } catch {
        if (active) {
          setApiStatus("offline");
          setError("The SeatSure API is unavailable. Check Docker Compose and refresh.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadMovies();
    return () => { active = false; };
  }, []);

  useEffect(() => {
  let active = true;

  async function checkSession() {
    try {
      const response = await fetch(`${API_BASE}/api/auth/me`, {
        credentials: "same-origin",
      });

      const data = await response.json();

      if (active && response.ok) {
        setUser(data.user);
      }
    } catch {
      if (active) {
        setUser(null);
      }
    } finally {
      if (active) {
        setAuthChecking(false);
      }
    }
  }

  checkSession();

  return () => {
    active = false;
  };
}, []);

function handleLogin(loggedInUser) {
  setUser(loggedInUser);
  setCustomerName(loggedInUser.full_name);
  setCustomerEmail(loggedInUser.email);
  setCurrentPage(loggedInUser.role === "admin" ? "admin" : "discover");
}

function ordinal(number) {
  const remainder = number % 100;
  if (remainder >= 11 && remainder <= 13) return `${number}th`;

  switch (number % 10) {
    case 1: return `${number}st`;
    case 2: return `${number}nd`;
    case 3: return `${number}rd`;
    default: return `${number}th`;
  }
}

async function handleLogout() {
  try {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: "POST",
      credentials: "same-origin",
    });
  } finally {
    setUser(null);
    setCurrentPage("discover");
    setSelectedSeats([]);
    setConfirmedBooking(null);
    backToMovies();
  }
}

  const genres = useMemo(
    () => ["All genres", ...new Set(movies.map((movie) => movie.genre))],
    [movies]
  );

  const filteredMovies = useMemo(() => movies.filter((movie) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      `${movie.title} ${movie.genre} ${movie.description}`.toLowerCase().includes(q);

    return matchesSearch &&
      (genre === "All genres" || movie.genre === genre) &&
      (!showFavorites || favoriteIds.includes(movie.id));
  }), [movies, search, genre, showFavorites, favoriteIds]);

  const featuredMovie = movies[0];

  function toggleFavorite(movieId) {
    setFavoriteIds((current) =>
      current.includes(movieId)
        ? current.filter((id) => id !== movieId)
        : [...current, movieId]
    );
  }

  function goToMovies() {
    setCurrentPage("discover");
    backToMovies();
    setTimeout(() => {
      document.getElementById("movies")?.scrollIntoView({ behavior: "smooth" });
    }, 0);
  }

  function goToBookings() {
    setCurrentPage(user ? "bookings" : "login");
    if (!user) setAuthMode("login");
  }

  async function shareFeaturedMovie() {
    if (!featuredMovie) return;

    const shareData = {
      title: featuredMovie.title,
      text: featuredMovie.description,
      url: window.location.href,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(
          `${shareData.title} — ${shareData.text} ${shareData.url}`
        );
        setShareMessage("Film details copied.");
      } else {
        setShareMessage("Sharing is unavailable on this device.");
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        setShareMessage("Could not share this film.");
      }
    }
  }

  async function openShowtimes(movie) {
    setSelectedMovie(movie);
    setSelectedShow(null);
    setBookingStep(1);
    setSelectedSeats([]);
    setConfirmedBooking(null);
    setBookingError("");
    setShows([]);
    setSeats([]);
    setShowsError("");
    setSeatsError("");
    setShowsLoading(true);

    try {
      const response = await fetch(
        `${API_BASE}/api/movies/${movie.id}/shows`
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load showtimes.");
      }

      setShows(data);
    } catch (err) {
      setShowsError(err.message || "Could not load showtimes.");
    } finally {
      setShowsLoading(false);
    }
  }

  async function openSeats(show) {
    setSelectedShow(show);
    setBookingStep(2);
    setSeats([]);
    setSeatsError("");
    setSeatsLoading(true);
    setSelectedSeats([]);

    try {
      const response = await fetch(
        `${API_BASE}/api/shows/${show.id}/seats`
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load seats.");
      }

      setSeats(Array.isArray(data) ? data : data.seats || []);
setConfirmedBooking(null);
setBookingError("");
    } catch (err) {
      setSeatsError(err.message || "Could not load seats.");
    } finally {
      setSeatsLoading(false);
    }
  }

  function backToMovies() {
    setSelectedMovie(null);
    setSelectedShow(null);
    setShows([]);
    setSeats([]);
    setSelectedSeats([]);
    setConfirmedBooking(null);
    setBookingStep(1);
  }

  function formatShowtime(dateString) {
    return new Date(dateString).toLocaleString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }
  
  function toggleSeat(seatId) {
  setSelectedSeats((current) => {
    if (current.includes(seatId)) {
      return current.filter((id) => id !== seatId);
    }

    if (current.length >= 6) {
      return current;
    }

    return [...current, seatId];
  });


}

async function handleBooking(event) {
  event.preventDefault();
  if (!user) {
  setAuthMode("login");
  setCurrentPage("login");
  return;
}
  setBookingError("");
  setConfirmedBooking(null);

  if (!selectedSeats.length) {
    setBookingError("Please select at least one seat.");
    return;
  }

  setBookingLoading(true);

  try {
    const response = await fetch(`${API_BASE}/api/bookings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        show_id: selectedShow.id,
        seat_ids: selectedSeats,
        customer_name: customerName.trim(),
        customer_email: customerEmail.trim(),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Booking failed.");
    }

    setConfirmedBooking(data);
    setSelectedSeats([]);

    // Refresh seat availability after booking.
    const seatsResponse = await fetch(
      `${API_BASE}/api/shows/${selectedShow.id}/seats`
    );
    const updatedSeats = await seatsResponse.json();

    if (seatsResponse.ok) {
      setSeats(Array.isArray(updatedSeats) ? updatedSeats : updatedSeats.seats || []);
    }
  } catch (err) {
    setBookingError(err.message || "Could not complete your booking.");
  } finally {
    setBookingLoading(false);
  }
}

  return (
    <div className="app-shell">
      <div className={`app-frame ${currentPage === "admin" ? "admin-app-frame" : ""}`}>
        {currentPage !== "admin" && (
        <aside className="sidebar-rail" aria-label="Quick navigation">
          <button
            type="button"
            className="rail-logo"
            aria-label="SeatSure home"
            onClick={() => {
              setCurrentPage("discover");
              backToMovies();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <Ticket size={19} />
          </button>
          <div className="rail-divider" />
          <button
            type="button"
            className={`rail-button ${currentPage === "discover" && !showFavorites ? "rail-active" : ""}`}
            aria-label="Home"
            title="Home"
            onClick={() => {
              setShowFavorites(false);
              setCurrentPage("discover");
              backToMovies();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <Home size={18} />
          </button>
          <button
            type="button"
            className="rail-button"
            aria-label="Browse movies"
            title="Browse movies"
            onClick={goToMovies}
          >
            <Clapperboard size={18} />
          </button>
          <button
            type="button"
            className={`rail-button ${currentPage === "bookings" ? "rail-active" : ""}`}
            aria-label="My bookings"
            title="My bookings"
            onClick={goToBookings}
          >
            <Bookmark size={18} />
          </button>
          <button
            type="button"
            className={`rail-button ${showFavorites ? "rail-active" : ""}`}
            aria-label={showFavorites ? "Show all movies" : "Show favorites"}
            title={showFavorites ? "Show all movies" : "Show favorites"}
            onClick={() => {
              setShowFavorites((current) => !current);
              setCurrentPage("discover");
              backToMovies();
              setTimeout(() => {
                document.getElementById("movies")?.scrollIntoView({ behavior: "smooth" });
              }, 0);
            }}
          >
            <Heart size={18} />
            {favoriteIds.length > 0 && <span className="rail-dot" />}
          </button>
          <button
            type="button"
            className="rail-button"
            aria-label="How booking works"
            title="How booking works"
            onClick={() => {
              setCurrentPage("discover");
              backToMovies();
              setTimeout(() => {
                document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" });
              }, 0);
            }}
          >
            <MonitorPlay size={18} />
          </button>
          <div className="rail-spacer" />
          <div className={`api-indicator ${apiStatus}`} title={apiStatus} aria-label={`API ${apiStatus}`} />
        </aside>
        )}

        <div className="app-content">
          {currentPage !== "admin" && (
          <header className="topbar">
            <nav className="nav-links" aria-label="Main navigation">
              <button
                type="button"
                className={currentPage === "discover" && !selectedMovie ? "nav-active" : ""}
                onClick={() => {
                  setCurrentPage("discover");
                  backToMovies();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                Discover
              </button>
              <button type="button" onClick={goToMovies}>Now showing</button>
              <button
                type="button"
                className={currentPage === "bookings" ? "nav-active" : ""}
                onClick={goToBookings}
              >
                My bookings
              </button>
              {user?.role === "admin" && (
                <button
                  type="button"
                  className={currentPage === "admin" ? "nav-active" : ""}
                  onClick={() => setCurrentPage("admin")}
                >
                  Admin panel
                </button>
              )}
            </nav>

            <a
              className="brand"
              href="#home"
              aria-label="SeatSure home"
              onClick={(event) => {
                event.preventDefault();
                setCurrentPage("discover");
                backToMovies();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              SEAT<span>SURE</span>
            </a>

            <div className="topbar-actions">
              <button
                type="button"
                className="icon-button search-trigger"
                aria-label="Search movies"
                onClick={() => {
                  goToMovies();
                  setTimeout(() => searchRef.current?.focus(), 0);
                }}
              >
                <Search size={17} />
              </button>
              {user ? (
                <div className="user-chip">
                  <span className="user-avatar"><UserRound size={15} /></span>
                  <span>{user.full_name}</span>
                  <button type="button" className="user-chip-action" onClick={handleLogout}>
                    Log out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="sign-in-button"
                  onClick={() => {
                    setAuthMode("login");
                    setCurrentPage("login");
                  }}
                >
                  Sign in
                </button>
              )}
            </div>
          </header>
          )}

          {currentPage !== "admin" && shareMessage && (
            <p className="share-message" role="status">
              {shareMessage}
              <button type="button" aria-label="Dismiss message" onClick={() => setShareMessage("")}>
                <X size={12} />
              </button>
            </p>
          )}

          <main>
  {authChecking ? (
    <div className="status-panel" role="status">
      Checking your session...
    </div>
  ) : currentPage === "login" || currentPage === "signup" ? (
    <AuthPage
      mode={authMode}
      onLogin={handleLogin}
      onSwitch={(mode) => {
        setAuthMode(mode);
        setCurrentPage(mode);
      }}
    />
  ) : currentPage === "admin" && user?.role === "admin" ? (
    <AdminPanel
      user={user}
      onLogout={handleLogout}
      onBackToSite={() => { setCurrentPage("discover"); backToMovies(); }}
    />
  ) : currentPage === "bookings" ? (
    user ? (
      <MyBookings />
    ) : (
      <AuthPage
        mode="login"
        onLogin={handleLogin}
        onSwitch={(mode) => {
          setAuthMode(mode);
          setCurrentPage(mode);
        }}
      />
    )
  ) : (
    <>
      {!selectedMovie && (
        <>
          <section
            className={`browse-hero ${featuredMovie ? "" : "browse-hero-empty"}`}
            id="home"
          >
            {featuredMovie && (
              <img
                className="browse-hero-image"
                src="/assets/banner.jpg"
                alt=""
              />
            )}
            <div className="browse-hero-content">
              <p className="eyebrow">FEATURED FILM</p>
              <h1>{featuredMovie?.title || "Find your next film"}</h1>
              {featuredMovie && (
                <>
                  <div className="hero-metadata">
                    <span>{featuredMovie.genre}</span>
                    <span className="metadata-separator">·</span>
                    <span>{featuredMovie.duration_min} min</span>
                    <span className="metadata-separator">·</span>
                    <span>{featuredMovie.language}</span>
                  </div>
                  <p className="browse-hero-description">
                    {featuredMovie.description}
                  </p>
                </>
              )}
              <div className="hero-actions">
                <button
                  className="primary-button"
                  type="button"
                  disabled={!featuredMovie}
                  onClick={() => featuredMovie && openShowtimes(featuredMovie)}
                >
                  <Play size={15} fill="currentColor" />
                  Explore film
                </button>
                {featuredMovie && (
                  <button
                    className={`icon-button hero-favorite ${favoriteIds.includes(featuredMovie.id) ? "is-favorite" : ""}`}
                    type="button"
                    aria-label={favoriteIds.includes(featuredMovie.id) ? "Remove from favorites" : "Add to favorites"}
                    onClick={() => toggleFavorite(featuredMovie.id)}
                  >
                    {favoriteIds.includes(featuredMovie.id)
                      ? <Heart size={16} fill="currentColor" />
                      : <Plus size={19} />}
                  </button>
                )}
              </div>
            </div>
            {movies.length > 1 && (
              <div className="hero-film-rail" aria-label="More films">
                {movies.slice(1, 4).map((movie) => (
                  <button
                    className="hero-film-thumb"
                    key={movie.id}
                    type="button"
                    aria-label={`Explore ${movie.title}`}
                    onClick={() => openShowtimes(movie)}
                  >
                    <img src={movie.poster_url} alt="" />
                  </button>
                ))}
                <span>MORE FILMS</span>
              </div>
            )}
            <button
              className="share-featured-button"
              type="button"
              aria-label="Share featured film"
              onClick={shareFeaturedMovie}
              disabled={!featuredMovie}
            >
              <Share2 size={16} />
            </button>
          </section>

          <section className="movies-section" id="movies">
            <div className="section-heading">
              <div>
                <p className="eyebrow">YOUR NEXT SCREENING</p>
                <h2>{showFavorites ? "Your favorites" : "Now showing"}</h2>
              </div>

              <div className={`api-status ${apiStatus}`} aria-live="polite">
                <span />
                {apiStatus === "online" ? "Cinema connected"
                  : apiStatus === "offline" ? "Cinema unavailable" : "Connecting"}
              </div>
            </div>

            <div className="filters">
              <label className="filter-chip">
                <input
                  ref={searchRef}
                  className="movie-search-input"
                  aria-label="Search movies"
                  placeholder="Search titles..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <Search size={15} />
              </label>
              <label className="filter-chip genre-filter">
                <select
                  aria-label="Filter by genre"
                  value={genre}
                  onChange={(event) => setGenre(event.target.value)}
                >
                  {genres.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
                <ChevronDown size={14} />
              </label>
              {showFavorites && (
                <button
                  className="clear-filter-button"
                  type="button"
                  onClick={() => setShowFavorites(false)}
                >
                  <X size={13} /> All films
                </button>
              )}
            </div>

            {loading ? (
              <div className="status-panel" role="status">
                Loading the movie lineup…
              </div>
            ) : error ? (
              <div
                className="status-panel error-panel"
                role="alert"
              >
                {error}
                <br />
                <small>
                  API URL: {API_BASE || "same origin"}
                </small>
              </div>
            ) : filteredMovies.length === 0 ? (
              <div className="status-panel">
                No films match that search.
              </div>
            ) : (
              <div className="movie-grid">
                {filteredMovies.map((movie, index) => (
                  <article
                    className="movie-card"
                    key={movie.id}
                    style={{ "--card-index": index }}
                  >
                    <div className="poster-wrap poster-card">
                      <img
                        src={movie.poster_url}
                        alt={`${movie.title} cinematic artwork`}
                        loading="lazy"
                      />
                      <span className="genre-tag">{movie.genre}</span>
                      <button
                        type="button"
                        className={`poster-favorite ${favoriteIds.includes(movie.id) ? "is-favorite" : ""}`}
                        aria-label={favoriteIds.includes(movie.id) ? `Remove ${movie.title} from favorites` : `Add ${movie.title} to favorites`}
                        onClick={() => toggleFavorite(movie.id)}
                      >
                        {favoriteIds.includes(movie.id)
                          ? <Heart size={14} fill="currentColor" />
                          : <Plus size={15} />}
                      </button>
                      <div className="poster-overlay">
                        <h3 className="poster-hover-title">{movie.title}</h3>
                        <p>{movie.description}</p>
                        <div className="poster-meta">
                          <span>{movie.language}</span>
                          <span>{movie.duration_min} min</span>
                        </div>
                        <button
                          className="primary-button poster-action"
                          type="button"
                          onClick={() => openShowtimes(movie)}
                        >
                          <Play size={13} fill="currentColor" />
                          Explore film
                        </button>
                      </div>
                      <h3 className="poster-title">{movie.title}</h3>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="how-it-works" id="how-it-works">
            <h2>Book a seat in three steps</h2>
            <div className="booking-steps-copy">
              <span><b>01</b> Choose a film and showtime</span>
              <span><b>02</b> Pick available seats</span>
              <span><b>03</b> Confirm your booking</span>
            </div>
          </section>
        </>
      )}

      {selectedMovie && (
        <section className="movies-section booking-section">
          <section className="booking-hero">
            <img
              className="booking-hero-image"
              src={selectedMovie.poster_url}
              alt=""
            />
            <div className="booking-hero-copy">
              <button className="back-link" type="button" onClick={backToMovies}>
                <ArrowLeft size={15} /> Back to films
              </button>
              <p className="eyebrow">RESERVE YOUR SEATS</p>
              <h1>{selectedMovie.title}</h1>
              <p>
                {selectedMovie.genre} <span>·</span> {selectedMovie.duration_min} min
                <span>·</span> {selectedMovie.language}
              </p>
            </div>
          </section>

          <div className={`booking-layout ${bookingStep === 2 ? "booking-layout-seat-map" : ""}`}>
            <aside className="booking-ticket-column">
              <img
                className="booking-poster"
                src={selectedMovie.poster_url}
                alt={`${selectedMovie.title} poster`}
              />
              <h2 className="ticket-column-title">Your seats</h2>
              <div className="selected-ticket-list">
                {selectedSeats.length || confirmedBooking?.seats.length
                  ? (selectedSeats.length
                    ? selectedSeats.map((seatId) => seats.find((item) => item.id === seatId))
                    : confirmedBooking.seats
                  ).map((seat) => {
                    if (!seat) return null;
                    const seatId = seat.id ?? `${seat.row_label}-${seat.seat_number}`;

                    return (
                      <article className="selected-ticket" key={seatId}>
                        <strong>{seat.seat_number}</strong>
                        <span className="selected-ticket-row">
                          <small>ROW</small>
                          {seat.row_label}
                        </span>
                        <span className="selected-ticket-number">
                          <small>SEAT</small>
                          {ordinal(Number(seat.seat_number))}
                        </span>
                        <span className="selected-ticket-price">
                          {confirmedBooking ? "" : `PKR ${Number(selectedShow.price).toLocaleString()}`}
                        </span>
                        {confirmedBooking ? <span /> : (
                          <button
                            type="button"
                            aria-label={`Remove seat ${seat.row_label}${seat.seat_number}`}
                            onClick={() => toggleSeat(seatId)}
                          >
                            <X size={15} />
                          </button>
                        )}
                      </article>
                    );
                  }) : (
                  <p className="empty-ticket-note">No seats selected.</p>
                )}
              </div>
              <div className="booking-total">
                <span>Total</span>
                <strong>
                  PKR {Number(confirmedBooking?.total_amount ?? selectedSeats.length * Number(selectedShow?.price || 0)).toLocaleString()}
                </strong>
              </div>
              <div className="booking-sidebar-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => {
                    setSelectedSeats([]);
                    setBookingError("");
                    setBookingStep(selectedShow ? 2 : 1);
                  }}
                  disabled={!selectedSeats.length}
                >
                  Cancel
                </button>
                <button
                  className="primary-button"
                  type="button"
                  onClick={() => setBookingStep(bookingStep === 3 ? 2 : 3)}
                  disabled={!selectedShow || !selectedSeats.length || bookingStep === 3}
                >
                  Next <ArrowRight size={14} />
                </button>
              </div>
            </aside>

            <section className="booking-main-column">
              <div className="booking-step-tabs" aria-label="Booking steps">
                {[
                  { number: 1, label: "Showtime", enabled: true },
                  { number: 2, label: "Seats", enabled: Boolean(selectedShow) },
                  { number: 3, label: "Details", enabled: Boolean(selectedShow && (selectedSeats.length || confirmedBooking)) },
                ].map((step) => (
                  <button
                    className={`booking-step ${bookingStep === step.number ? "step-active" : ""}`}
                    key={step.number}
                    type="button"
                    disabled={!step.enabled}
                    onClick={() => setBookingStep(step.number)}
                  >
                    <span>{String(step.number).padStart(2, "0")}</span>
                    {step.label}
                  </button>
                ))}
              </div>

              {bookingStep === 1 && (
                <div className="booking-step-content">
                  <div className="booking-section-heading">
                    <h2>Select a showtime</h2>
                    <p>Choose a screening to see the available seats.</p>
                  </div>
                  {showsLoading ? (
                    <div className="status-panel" role="status">Loading showtimes…</div>
                  ) : showsError ? (
                    <div className="status-panel error-panel" role="alert">{showsError}</div>
                  ) : shows.length === 0 ? (
                    <div className="status-panel">No upcoming showtimes are available for this movie.</div>
                  ) : (
                    <div className="show-grid">
                      {shows.map((show) => (
                        <button
                          className={`show-card ${selectedShow?.id === show.id ? "show-selected" : ""}`}
                          key={show.id}
                          type="button"
                          onClick={() => openSeats(show)}
                        >
                          <span><CalendarDays size={14} /> {formatShowtime(show.starts_at)}</span>
                          <strong>{show.hall_name}</strong>
                          <span className="show-price">PKR {Number(show.price).toLocaleString()}</span>
                          <small>Choose showtime <ArrowRight size={13} /></small>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {bookingStep === 2 && selectedShow && (
                <div className="booking-step-content">
                  <div className="booking-section-heading">
                    <h2>Select your seats</h2>
                    <p>{selectedShow.hall_name} <span>·</span> {formatShowtime(selectedShow.starts_at)}</p>
                  </div>
                  {seatsLoading ? (
                    <div className="status-panel" role="status">Loading seats…</div>
                  ) : seatsError ? (
                    <div className="status-panel error-panel" role="alert">{seatsError}</div>
                  ) : (
                    <SeatPicker
                      seats={seats}
                      selectedSeats={selectedSeats}
                      onToggle={toggleSeat}
                    />
                  )}
                </div>
              )}

              {bookingStep === 3 && selectedShow && (selectedSeats.length > 0 || confirmedBooking) && (
                <div className="booking-step-content">
                  {!confirmedBooking ? user ? (
                    <form className="booking-form" onSubmit={handleBooking}>
                      <div className="booking-section-heading">
                        <h2>Confirm your booking</h2>
                        <p>Booking as {user.full_name} · {user.email}</p>
                      </div>
                      <label>
                        Full name
                        <input
                          type="text"
                          value={customerName}
                          onChange={(event) => setCustomerName(event.target.value)}
                          placeholder="Enter your full name"
                          required
                          maxLength={100}
                        />
                      </label>
                      <label>
                        Email address
                        <input
                          type="email"
                          value={customerEmail}
                          onChange={(event) => setCustomerEmail(event.target.value)}
                          placeholder="you@example.com"
                          required
                          maxLength={150}
                        />
                      </label>
                      {bookingError && (
                        <div className="status-panel error-panel" role="alert">{bookingError}</div>
                      )}
                      <button
                        className="primary-button confirm-booking-button"
                        type="submit"
                        disabled={bookingLoading}
                      >
                        {bookingLoading
                          ? "Confirming booking..."
                          : `Confirm booking · PKR ${(selectedSeats.length * Number(selectedShow.price)).toLocaleString()}`}
                      </button>
                    </form>
                  ) : (
                    <div className="login-to-book">
                      <h2>Sign in to finish booking</h2>
                      <p>Your selected seats will stay here while you sign in.</p>
                      <button
                        className="primary-button"
                        type="button"
                        onClick={() => {
                          setAuthMode("login");
                          setCurrentPage("login");
                        }}
                      >
                        Sign in
                      </button>
                      <button
                        className="secondary-button"
                        type="button"
                        onClick={() => {
                          setAuthMode("signup");
                          setCurrentPage("signup");
                        }}
                      >
                        Create account
                      </button>
                    </div>
                  ) : (
                    <div className="booking-success" role="status">
                      <div className="confirmation-heading">
                        <span className="confirmation-mark" aria-hidden="true">✓</span>
                        <div>
                          <span className="confirmation-kicker">BOOKING CONFIRMED</span>
                          <h2>Your ticket is ready</h2>
                        </div>
                      </div>
                      <div className="confirmation-ticket">
                        <div className="confirmation-details">
                          <div><span>REFERENCE</span><strong>{confirmedBooking.booking_reference}</strong></div>
                          <div><span>BOOKED FOR</span><strong>{confirmedBooking.customer_name}</strong></div>
                          <div>
                            <span>SEATS</span>
                            <strong>{confirmedBooking.seats.map((seat) => `${seat.row_label}${seat.seat_number}`).join(", ")}</strong>
                          </div>
                        </div>
                        <div className="confirmation-total">
                          <span>TOTAL</span>
                          <strong>PKR {Number(confirmedBooking.total_amount).toLocaleString()}</strong>
                        </div>
                      </div>
                      <p className="confirmation-note">This is a simulated booking. No real payment was taken.</p>
                      <div className="confirmation-actions">
                        <button className="secondary-button" type="button" onClick={() => {
                          setConfirmedBooking(null);
                          setBookingError("");
                          setSelectedSeats([]);
                          setBookingStep(2);
                        }}>
                          Make another booking
                        </button>
                        <button className="primary-button" type="button" onClick={() => setCurrentPage("bookings")}>
                          View my bookings
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            <aside className="booking-info-column">
              <div className="booking-info-block">
                <span className="booking-info-label">FILM</span>
                <strong>{selectedMovie.title}</strong>
                <span>{selectedMovie.genre}</span>
              </div>
              <div className="booking-info-block">
                <span className="booking-info-label">DATE</span>
                {selectedShow ? (
                  <div className="date-tile">
                    <strong>{new Date(selectedShow.starts_at).getDate()}</strong>
                    <span>{new Date(selectedShow.starts_at).toLocaleDateString(undefined, { month: "short" })}</span>
                  </div>
                ) : <span className="booking-info-placeholder">Select a showtime</span>}
              </div>
              <div className="booking-info-block">
                <span className="booking-info-label">TIME</span>
                <strong className="booking-info-time">
                  {selectedShow
                    ? new Date(selectedShow.starts_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
                    : "—"}
                </strong>
              </div>
              <div className="booking-info-block">
                <span className="booking-info-label">HALL</span>
                <strong>{selectedShow?.hall_name || "—"}</strong>
              </div>
              {selectedShow && (
                <div className="booking-info-block">
                  <span className="booking-info-label">TICKET PRICE</span>
                  <strong>PKR {Number(selectedShow.price).toLocaleString()}</strong>
                </div>
              )}
            </aside>
          </div>
        </section>
      )}
    </>
  )}
</main>

          <footer className="footer">
            <a className="footer-brand" href="#home" onClick={(event) => {
              event.preventDefault();
              setCurrentPage("discover");
              backToMovies();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}>
              SEAT<span>SURE</span>
            </a>
            <nav className="footer-links" aria-label="Footer navigation">
              <button type="button" onClick={goToMovies}>Now showing</button>
              <button type="button" onClick={goToBookings}>My bookings</button>
            </nav>
            <span className="footer-copy">© SeatSure · Cinema reservations</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
