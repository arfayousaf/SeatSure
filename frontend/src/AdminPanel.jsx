import { useCallback, useEffect, useState } from "react";
import { LayoutDashboard, Clapperboard, Monitor, CalendarClock, Ticket, Plus, Pencil, Trash2, X, RefreshCw } from "lucide-react";
import "./admin.css";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";
const emptyMovie = { title:"", genre:"", duration_min:120, language:"English", description:"", poster_url:"" };
const emptyHall = { name:"", total_rows:6, seats_per_row:10, premium_rows:2 };
const emptyShow = { movie_id:"", hall_id:"", starts_at:"", price:800 };

async function api(path, options={}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials:"same-origin",
    ...options,
    headers:{ "Content-Type":"application/json", ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}
function money(value) {
  return new Intl.NumberFormat("en-PK",{style:"currency",currency:"PKR",maximumFractionDigits:0}).format(Number(value || 0));
}
function dateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}
function toLocalDateTime(value) {
  if (!value) return "";
  const d = new Date(value);
  const pad = n => String(n).padStart(2,"0");
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminPanel({ user, onLogout, onBackToSite }) {
  const [section,setSection] = useState("dashboard");
  const [dashboard,setDashboard] = useState(null);
  const [movies,setMovies] = useState([]);
  const [halls,setHalls] = useState([]);
  const [shows,setShows] = useState([]);
  const [bookings,setBookings] = useState([]);
  const [form,setForm] = useState(null);
  const [editing,setEditing] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [bookingStatus,setBookingStatus] = useState("all");
  const [bookingDate,setBookingDate] = useState("");
  const [bookingShowId,setBookingShowId] = useState("all");

  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const [dash,mv,ha,sh,bo] = await Promise.all([
        api("/api/admin/dashboard"), api("/api/admin/movies"), api("/api/admin/halls"),
        api("/api/admin/shows"), api("/api/admin/bookings")
      ]);
      setDashboard(dash); setMovies(mv); setHalls(ha); setShows(sh); setBookings(bo);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  },[]);
  useEffect(() => { load(); },[load]);

  function startCreate(type) {
    setEditing(null); setError(""); setNotice("");
    setForm(type === "movies" ? {...emptyMovie} : type === "halls" ? {...emptyHall} : {...emptyShow});
  }
  function startEdit(type,item) {
    setEditing(item.id); setError(""); setNotice("");
    if(type==="movies") setForm({...item});
    if(type==="halls") setForm({...item,premium_rows:item.premium_seats ? Math.round(item.premium_seats / Math.max(1,item.seats_per_row)) : 0});
    if(type==="shows") setForm({...item,starts_at:toLocalDateTime(item.starts_at)});
  }
  function updateForm(key,value) { setForm(current=>({...current,[key]:value})); }

  async function submitForm(event) {
    event.preventDefault(); if(!form) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const type=section;
      const isEdit=editing!==null;
      const path=`/api/admin/${type}${isEdit?`/${editing}`:""}`;
      const payload={...form};
      if(type==="shows") { payload.movie_id=Number(payload.movie_id); payload.hall_id=Number(payload.hall_id); payload.price=Number(payload.price); }
      if(type==="movies") payload.duration_min=Number(payload.duration_min);
      if(type==="halls") { payload.total_rows=Number(payload.total_rows); payload.seats_per_row=Number(payload.seats_per_row); payload.premium_rows=Number(payload.premium_rows||0); }
      await api(path,{method:isEdit?"PUT":"POST",body:JSON.stringify(payload)});
      setForm(null); setEditing(null); setNotice(`${type.slice(0,-1)} ${isEdit?"updated":"created"} successfully.`);
      await load();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function removeItem(type,item) {
    const label=type==="movies"?item.title:type==="halls"?item.name:`${item.movie_title} show`;
    if(!window.confirm(`Delete ${label}? This action cannot be undone.`)) return;
    setError(""); setNotice("");
    try { await api(`/api/admin/${type}/${item.id}`,{method:"DELETE"}); setNotice("Deleted successfully."); await load(); }
    catch(e) { setError(e.message); }
  }
  async function cancelBooking(booking) {
    if(!window.confirm(`Cancel booking ${booking.booking_reference}?`)) return;
    try { await api(`/api/admin/bookings/${encodeURIComponent(booking.booking_reference)}/cancel`,{method:"POST",body:"{}"}); setNotice("Booking cancelled."); await load(); }
    catch(e) { setError(e.message); }
  }

  const nav = [
    ["dashboard","Overview",LayoutDashboard],["movies","Movies",Clapperboard],
    ["halls","Cinema halls",Monitor],["shows","Show schedules",CalendarClock],["bookings","Bookings",Ticket]
  ];
  const filteredBookings = bookings.filter(b=>
    (bookingStatus==="all"||b.status===bookingStatus) &&
    (!bookingDate || (b.created_at && String(b.created_at).slice(0,10)===bookingDate)) &&
    (bookingShowId==="all" || String(shows.find(s=>s.movie_title===b.movie_title && s.hall_name===b.hall_name && s.starts_at===b.starts_at)?.id || "")===bookingShowId)
  );

  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <div className="admin-brand"><span className="admin-brand-mark">S</span><span>SEATSURE<small>ADMIN CONSOLE</small></span></div>
      <div className="admin-side-label">WORKSPACE</div>
      {nav.map(([id,label,Icon])=><button key={id} className={`admin-nav-item ${section===id?"active":""}`} onClick={()=>{setSection(id);setForm(null);setError("");setNotice("");}}><Icon size={18}/><span>{label}</span>{id==="bookings"&&<small>{bookings.filter(b=>b.status==="confirmed").length}</small>}</button>)}
      <div className="admin-sidebar-bottom"><div className="admin-user"><span className="admin-avatar">{(user?.full_name||"A").slice(0,1).toUpperCase()}</span><span><strong>{user?.full_name||"Administrator"}</strong><small>Administrator</small></span></div><button className="admin-back-link" onClick={onBackToSite}>← Customer website</button><button className="admin-logout" onClick={onLogout}>Log out</button></div>
    </aside>
    <main className="admin-main">
      <header className="admin-topbar"><div><p className="admin-kicker">SEATSURE MANAGEMENT</p><h1>{nav.find(n=>n[0]===section)?.[1]}</h1></div><div className="admin-top-actions"><span className="admin-live"><i/> API connected</span><button className="admin-refresh" onClick={load} disabled={busy}><RefreshCw size={16}/> Refresh</button></div></header>
      {error&&<div className="admin-alert error" role="alert">{error}<button onClick={()=>setError("")}><X size={15}/></button></div>}
      {notice&&<div className="admin-alert success" role="status">{notice}<button onClick={()=>setNotice("")}><X size={15}/></button></div>}
      {busy&&<div className="admin-loading">Working with SeatSure database…</div>}

      {section==="dashboard"&&dashboard&&<div className="admin-content">
        <div className="admin-welcome"><div><span className="admin-eyebrow">YOUR CINEMA AT A GLANCE</span><h2>Welcome back, {user?.full_name?.split(" ")[0]||"Admin"}.</h2><p>Here is what is happening across SeatSure.</p></div><button className="admin-primary" onClick={()=>{setSection("movies");startCreate("movies");}}> <Plus size={16}/> Add movie</button></div>
        <div className="admin-stat-grid">
          <Stat label="Total revenue" value={money(dashboard.summary.total_revenue)} detail="Confirmed bookings" accent="red"/>
          <Stat label="Tickets sold" value={dashboard.summary.tickets_sold} detail="Confirmed seat tickets" accent="yellow"/>
          <Stat label="Confirmed bookings" value={dashboard.summary.confirmed_bookings} detail="All scheduled shows" accent="blue"/>
          <Stat label="Upcoming shows" value={dashboard.summary.upcoming_shows} detail={`${dashboard.summary.movie_count} movies · ${dashboard.summary.hall_count} halls`} accent="green"/>
        </div>
        <div className="admin-dashboard-grid">
          <section className="admin-panel"><PanelTitle title="Revenue by movie" subtitle="Confirmed ticket sales"/>{dashboard.revenue_by_movie.length?<div className="admin-table-wrap"><table><thead><tr><th>Movie</th><th>Tickets</th><th>Revenue</th></tr></thead><tbody>{dashboard.revenue_by_movie.map(m=><tr key={m.id}><td className="admin-strong">{m.title}</td><td>{m.tickets_sold}</td><td>{money(m.revenue)}</td></tr>)}</tbody></table></div>:<Empty text="No movie sales yet."/>}</section>
          <section className="admin-panel"><PanelTitle title="Recent bookings" subtitle="Latest customer activity" action={()=>setSection("bookings")}/>{dashboard.recent_bookings.length?<div className="admin-recent-list">{dashboard.recent_bookings.map((b,i)=><div className="admin-recent-row" key={b.booking_reference}><span className="admin-recent-icon">{String(i+1).padStart(2,"0")}</span><span className="admin-recent-info"><strong>{b.customer_name}</strong><small>{b.movie_title} · {b.booking_reference}</small></span><span className="admin-recent-money">{money(b.total_amount)}<Status value={b.status}/></span></div>)}</div>:<Empty text="No bookings yet."/>}</section>
        </div>
        <section className="admin-panel"><PanelTitle title="Upcoming show occupancy" subtitle="Seat usage per scheduled show" action={()=>setSection("shows")}/><div className="admin-table-wrap"><table><thead><tr><th>Movie / Hall</th><th>Starts</th><th>Tickets</th><th>Occupancy</th></tr></thead><tbody>{dashboard.show_occupancy.map(s=><tr key={s.show_id}><td><span className="admin-strong">{s.movie_title}</span><small className="admin-cell-sub">{s.hall_name}</small></td><td>{dateTime(s.starts_at)}</td><td>{s.tickets_sold} / {s.total_seats}</td><td><div className="admin-progress"><span style={{width:`${Math.min(100,Number(s.occupancy_percent))}%`}}/></div><small>{s.occupancy_percent}%</small></td></tr>)}</tbody></table></div></section>
      </div>}

      {section==="movies"&&<SectionList title="Movie catalogue" subtitle="Create and maintain the movies customers can book." onCreate={()=>startCreate("movies")} createLabel="Add movie">
        {form&&<Editor title={editing?"Edit movie":"Add movie"} onCancel={()=>setForm(null)} onSubmit={submitForm} busy={busy}><div className="admin-form-grid">
          <Field label="Movie title"><input required maxLength="160" value={form.title||""} onChange={e=>updateForm("title",e.target.value)}/></Field>
          <Field label="Genre"><input required value={form.genre||""} placeholder="Action, Anime, Sci-Fi…" onChange={e=>updateForm("genre",e.target.value)}/></Field>
          <Field label="Duration (minutes)"><input required type="number" min="1" max="1000" value={form.duration_min||""} onChange={e=>updateForm("duration_min",e.target.value)}/></Field>
          <Field label="Language"><input value={form.language||"English"} onChange={e=>updateForm("language",e.target.value)}/></Field>
          <Field label="Poster image URL" wide><input type="url" placeholder="https://… or /assets/poster.jpg" value={form.poster_url||""} onChange={e=>updateForm("poster_url",e.target.value)}/></Field>
          <Field label="Description" wide><textarea required rows="3" value={form.description||""} onChange={e=>updateForm("description",e.target.value)}/></Field>
        </div></Editor>}
        <div className="admin-panel"><div className="admin-table-wrap"><table><thead><tr><th>Movie</th><th>Genre</th><th>Duration</th><th>Language</th><th>Actions</th></tr></thead><tbody>{movies.map(m=><tr key={m.id}><td><div className="admin-movie-cell">{m.poster_url?<img src={m.poster_url} alt="" onError={e=>{e.currentTarget.style.visibility="hidden";}}/>:<span className="admin-poster-placeholder">SS</span>}<span><strong>{m.title}</strong><small>{m.description}</small></span></div></td><td>{m.genre}</td><td>{m.duration_min} min</td><td>{m.language}</td><td><ActionButtons onEdit={()=>startEdit("movies",m)} onDelete={()=>removeItem("movies",m)}/></td></tr>)}</tbody></table>{!movies.length&&<Empty text="No movies yet. Add your first movie."/>}</div></div>
      </SectionList>}

      {section==="halls"&&<SectionList title="Cinema halls" subtitle="Manage screens and generate seats with Standard and Premium rows." onCreate={()=>startCreate("halls")} createLabel="Add hall">
        {form&&<Editor title={editing?"Edit cinema hall":"Create cinema hall"} onCancel={()=>setForm(null)} onSubmit={submitForm} busy={busy}><div className="admin-form-grid">
          <Field label="Hall / screen name"><input required maxLength="80" value={form.name||""} onChange={e=>updateForm("name",e.target.value)}/></Field>
          <Field label="Rows (A–Z)"><input required type="number" min="1" max="26" value={form.total_rows||""} onChange={e=>updateForm("total_rows",e.target.value)}/></Field>
          <Field label="Seats per row"><input required type="number" min="1" max="30" value={form.seats_per_row||""} onChange={e=>updateForm("seats_per_row",e.target.value)}/></Field>
          <Field label="Premium rows from front"><input required type="number" min="0" max={form.total_rows||26} value={form.premium_rows||0} onChange={e=>updateForm("premium_rows",e.target.value)}/></Field>
        </div><p className="admin-help">Seats are generated automatically. The first selected rows are Premium; remaining rows are Standard.</p></Editor>}
        <div className="admin-card-grid">{halls.map(h=><article className="admin-hall-card" key={h.id}><div className="admin-hall-icon"><Monitor size={22}/></div><div className="admin-hall-head"><h3>{h.name}</h3><span className="admin-status-pill">{h.seat_count} seats</span></div><p>{h.total_rows} rows × {h.seats_per_row} seats</p><div className="admin-hall-stats"><span><i className="standard-dot"/> {h.seat_count-h.premium_seats} Standard</span><span><i className="premium-dot"/> {h.premium_seats} Premium</span></div><div className="admin-card-actions"><button onClick={()=>startEdit("halls",h)}><Pencil size={14}/> Edit</button><button className="danger" onClick={()=>removeItem("halls",h)}><Trash2 size={14}/> Delete</button></div></article>)}{!halls.length&&<Empty text="No halls yet. Create a cinema screen to generate seats."/>}</div>
      </SectionList>}

      {section==="shows"&&<SectionList title="Show schedules" subtitle="Schedule movies, set ticket prices and prevent hall time overlaps." onCreate={()=>startCreate("shows")} createLabel="Schedule show">
        {form&&<Editor title={editing?"Edit show":"Schedule a show"} onCancel={()=>setForm(null)} onSubmit={submitForm} busy={busy}><div className="admin-form-grid">
          <Field label="Movie"><select required value={form.movie_id||""} onChange={e=>updateForm("movie_id",e.target.value)}><option value="">Choose movie</option>{movies.map(m=><option key={m.id} value={m.id}>{m.title} ({m.duration_min} min)</option>)}</select></Field>
          <Field label="Cinema hall"><select required value={form.hall_id||""} onChange={e=>updateForm("hall_id",e.target.value)}><option value="">Choose hall</option>{halls.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select></Field>
          <Field label="Start date and time"><input type="datetime-local" required value={form.starts_at||""} onChange={e=>updateForm("starts_at",e.target.value)}/></Field>
          <Field label="Ticket price (PKR)"><input type="number" min="0" step="50" required value={form.price??800} onChange={e=>updateForm("price",e.target.value)}/></Field>
        </div></Editor>}
        <div className="admin-panel"><div className="admin-table-wrap"><table><thead><tr><th>Movie / Hall</th><th>Start time</th><th>Ticket price</th><th>Actions</th></tr></thead><tbody>{shows.map(s=><tr key={s.id}><td><span className="admin-strong">{s.movie_title}</span><small className="admin-cell-sub">{s.hall_name} · {s.duration_min} min</small></td><td>{dateTime(s.starts_at)}</td><td>{money(s.price)}</td><td><ActionButtons onEdit={()=>startEdit("shows",s)} onDelete={()=>removeItem("shows",s)}/></td></tr>)}</tbody></table>{!shows.length&&<Empty text="No shows scheduled yet."/>}</div></div>
      </SectionList>}

      {section==="bookings"&&<SectionList title="Booking management" subtitle="Review reservations and cancel bookings when required."><div className="admin-filter-row"><label>Status <select value={bookingStatus} onChange={e=>setBookingStatus(e.target.value)}><option value="all">All statuses</option><option value="confirmed">Confirmed</option><option value="cancelled">Cancelled</option></select></label><label>Booking date <input type="date" value={bookingDate} onChange={e=>setBookingDate(e.target.value)}/></label><label>Show <select value={bookingShowId} onChange={e=>setBookingShowId(e.target.value)}><option value="all">All shows</option>{shows.map(s=><option key={s.id} value={s.id}>{s.movie_title} · {s.hall_name} · {dateTime(s.starts_at)}</option>)}</select></label><span>{filteredBookings.length} bookings</span></div><div className="admin-panel"><div className="admin-table-wrap"><table><thead><tr><th>Reference / customer</th><th>Movie / show</th><th>Seats</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>{filteredBookings.map(b=><tr key={b.booking_reference}><td><span className="admin-strong">{b.booking_reference}</span><small className="admin-cell-sub">{b.customer_name}<br/>{b.customer_email}</small></td><td><span className="admin-strong">{b.movie_title}</span><small className="admin-cell-sub">{dateTime(b.starts_at)} · {b.hall_name}</small></td><td>{b.seats||"—"}</td><td>{money(b.total_amount)}</td><td><Status value={b.status}/></td><td>{b.status==="confirmed"?<button className="admin-action danger" onClick={()=>cancelBooking(b)}><X size={14}/> Cancel</button>:<span className="admin-muted">No action</span>}</td></tr>)}</tbody></table>{!filteredBookings.length&&<Empty text="No bookings match this filter."/>}</div></div></SectionList>}
    </main>
  </div>;
}

function Stat({label,value,detail,accent}) { return <article className={`admin-stat ${accent}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>; }
function PanelTitle({title,subtitle,action}) { return <div className="admin-panel-title"><div><h3>{title}</h3><p>{subtitle}</p></div>{action&&<button onClick={action}>View all →</button>}</div>; }
function Empty({text}) { return <div className="admin-empty">{text}</div>; }
function Status({value}) { return <span className={`admin-status ${value==="confirmed"?"confirmed":"cancelled"}`}>{value||"unknown"}</span>; }
function SectionList({title,subtitle,onCreate,createLabel,children}) { return <div className="admin-content"><div className="admin-section-heading"><div><h2>{title}</h2><p>{subtitle}</p></div>{onCreate&&<button className="admin-primary" onClick={onCreate}><Plus size={16}/>{createLabel}</button>}</div>{children}</div>; }
function Editor({title,onCancel,onSubmit,busy,children}) { return <form className="admin-editor" onSubmit={onSubmit}><div className="admin-editor-head"><h3>{title}</h3><button type="button" className="admin-icon-button" onClick={onCancel}><X size={17}/></button></div>{children}<div className="admin-editor-actions"><button type="button" className="admin-secondary" onClick={onCancel}>Cancel</button><button className="admin-primary" type="submit" disabled={busy}>{busy?"Saving…":"Save changes"}</button></div></form>; }
function Field({label,wide,children}) { return <label className={`admin-field ${wide?"wide":""}`}><span>{label}</span>{children}</label>; }
function ActionButtons({onEdit,onDelete}) { return <div className="admin-actions"><button className="admin-action" onClick={onEdit}><Pencil size={14}/> Edit</button><button className="admin-action danger" onClick={onDelete}><Trash2 size={14}/> Delete</button></div>; }
