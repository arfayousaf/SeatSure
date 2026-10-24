import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight, CalendarDays, Clapperboard, Clock3, Film,
  Search, ShieldCheck, Ticket, Wifi, WifiOff
} from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

export default function App() {
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState("All genres");
  const [apiStatus, setApiStatus] = useState("checking");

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
          setError("The SeatSure API is unavailable. Start Flask and Docker Compose, then refresh.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadMovies();
    return () => { active = false; };
  }, []);

  const genres = useMemo(
    () => ["All genres", ...new Set(movies.map((movie) => movie.genre))],
    [movies]
  );
  const filteredMovies = useMemo(() => movies.filter((movie) => {
    const q = search.trim().toLowerCase();
    const matchesSearch = `${movie.title} ${movie.genre} ${movie.description}`.toLowerCase().includes(q);
    return matchesSearch && (genre === "All genres" || movie.genre === genre);
  }), [movies, search, genre]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="SeatSure home">
          <span className="brand-mark"><Ticket size={21} /></span>
          <span>seat<span className="brand-light">sure</span></span>
        </a>
        <nav className="nav-links" aria-label="Main navigation">
          <a className="nav-active" href="#movies">Discover</a>
          <a href="#how-it-works">How it works</a>
        </nav>
        <div className={`api-pill ${apiStatus}`} aria-live="polite">
          {apiStatus === "offline" ? <WifiOff size={14} /> : <Wifi size={14} />}
          <span>{apiStatus === "online" ? "API connected" : apiStatus === "offline" ? "API offline" : "Connecting"}</span>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" /> YOUR NEXT MOVIE NIGHT STARTS HERE</div>
            <h1>Big stories.<br /><span>Better seats.</span></h1>
            <p>Find the film, pick your place, and make the night yours. Your cinema plans, all in one seat.</p>
            <a className="primary-button" href="#movies">Explore movies <ArrowRight size={17} /></a>
            <div className="hero-proof">
              <span><ShieldCheck size={16} /> Seat reservation protection</span>
              <span><Clock3 size={16} /> Simple, quick booking</span>
            </div>
          </div>
          <div className="hero-art" aria-label="Cinema-inspired artwork">
            <div className="art-orbit orbit-one" />
            <div className="art-orbit orbit-two" />
            <div className="art-ticket">
              <div className="ticket-top"><Clapperboard size={25} /><span>SEATSURE CINEMA</span></div>
              <div className="ticket-screen"><Film size={58} strokeWidth={1.1} /></div>
              <div className="ticket-bottom"><span>YOUR NIGHT OUT</span><span className="ticket-dots">••••••••</span></div>
            </div>
            <div className="floating-note note-top"><span className="note-icon"><Ticket size={17} /></span><span><b>Your seat.</b><small>Your moment.</small></span></div>
            <div className="floating-note note-bottom"><span className="live-dot" /><span><b>Make it a movie night</b><small>Pick a story to start</small></span></div>
          </div>
        </section>

        <section className="feature-strip" id="how-it-works">
          <div><span className="feature-icon"><Search size={19} /></span><span><b>Find your film</b><small>Browse the catalogue</small></span></div>
          <div><span className="feature-icon"><CalendarDays size={19} /></span><span><b>Plan your show</b><small>Showtimes are the next step</small></span></div>
          <div><span className="feature-icon"><ShieldCheck size={19} /></span><span><b>Book with confidence</b><small>Protected seat reservations</small></span></div>
        </section>

        <section className="movies-section" id="movies">
          <div className="section-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> THE LINEUP</div>
              <h2>Now showing <span className="heading-dot">.</span></h2>
              <p>Fresh stories for your next big-screen escape.</p>
            </div>
            <div className="catalogue-count">{movies.length} <span>films in catalogue</span></div>
          </div>

          <div className="filters">
            <label className="search-box">
              <Search size={18} />
              <input aria-label="Search movies" placeholder="Search titles or genres..." value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <label className="genre-select-label">
              <span className="sr-only">Filter by genre</span>
              <select aria-label="Filter by genre" value={genre} onChange={(event) => setGenre(event.target.value)}>
                {genres.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
          </div>

          {loading ? <div className="status-panel" role="status">Loading the movie lineup…</div>
            : error ? <div className="status-panel error-panel" role="alert">{error}<br /><small>API URL: {API_BASE}</small></div>
            : filteredMovies.length === 0 ? <div className="status-panel">No films match that search. Try another title or genre.</div>
            : <div className="movie-grid">
              {filteredMovies.map((movie, index) => (
                <article className="movie-card" key={movie.id} style={{ "--card-index": index }}>
                  <div className="poster-wrap">
                    <img src={movie.poster_url} alt={`${movie.title} cinematic artwork`} loading="lazy" />
                    <span className="genre-tag">{movie.genre}</span>
                    <span className="poster-number">{String(index + 1).padStart(2, "0")}</span>
                  </div>
                  <div className="movie-info">
                    <div className="movie-meta"><span>{movie.language}</span><span className="meta-dot">•</span><span><Clock3 size={13} /> {movie.duration_min} min</span></div>
                    <h3>{movie.title}</h3>
                    <p>{movie.description}</p>
                    <button className="text-button" type="button" onClick={() => window.alert("Showtime selection is coming in the next milestone.")}>
                      Explore film <ArrowRight size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>}
        </section>
      </main>
      <footer className="footer">
        <a className="brand footer-brand" href="#"><span className="brand-mark"><Ticket size={18} /></span><span>seat<span className="brand-light">sure</span></span></a>
        <span>Made for the moments before the lights go down.</span>
        <span>Local development · Step 1</span>
      </footer>
    </div>
  );
}
