import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "./MyReservations.css";
import API_URL from "@/config/api.js";

const FILTERS = [
  "all",
  "pending",
  "approved",
  "rejected",
  "completed",
  "cancelled",
];
const CANCELLABLE = ["pending", "approved"];

// Match facility type helper for resilient matching across room name/code/type
const matchesFacility = (item, fac) => {
  if (fac === "all") return true;
  const t = (item.type || "").toLowerCase();
  const r = (item.room || "").toLowerCase();
  const c = (item.code || "").toLowerCase();
  if (fac === "lab")
    return (
      t === "lab" ||
      t === "laboratory" ||
      r.includes("lab") ||
      c.startsWith("cl")
    );
  if (fac === "lecture")
    return t === "lecture" || r.includes("lecture") || c.startsWith("lh");
  if (fac === "meeting")
    return t === "meeting" || r.includes("meeting") || c.startsWith("mr");
  return true;
};

// Dates are stored as "YYYY-MM-DD" and times as "HH:MM"
const toDate = (date) => new Date(`${date}T00:00:00`);
const formatDay = (date) => toDate(date).getDate();
const formatMonth = (date) =>
  toDate(date).toLocaleDateString("en-US", { month: "short" }).toUpperCase();
const formatLongDate = (date) =>
  toDate(date).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

function formatTime(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours >= 12 ? "PM" : "AM"}`;
}

const ICONS = {
  plus: <path d="M12 5v14M5 12h14" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 11h18" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
};

const Icon = ({ name }) => (
  <svg className="mr-icon" viewBox="0 0 24 24" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

function ReservationCard({
  item,
  i,
  confirming,
  onAskCancel,
  onKeep,
  onCancel,
}) {
  const canCancel = CANCELLABLE.includes(item.status);

  return (
    <article className="mr-card" style={{ "--i": i % 12 }}>
      <div className="mr-date" aria-hidden="true">
        <strong>{formatDay(item.date)}</strong>
        <span>{formatMonth(item.date)}</span>
      </div>

      <div className="mr-body">
        <div className="mr-head">
          <h2>{item.room}</h2>
          <span className={`mr-badge mr-badge-${item.status}`}>
            {item.status}
          </span>
        </div>
        <p className="mr-purpose">{item.purpose}</p>
        <p className="mr-meta">
          <span>
            <Icon name="calendar" /> {formatLongDate(item.date)}
          </span>
          <span>
            <Icon name="clock" /> {formatTime(item.start)}–
            {formatTime(item.end)}
          </span>
          <span>{item.people} people</span>
        </p>

        {item.status === "rejected" && item.rejectionReason && (
          <div className="mr-note mr-rejection-reason" role="note">
            <strong>Reason for rejection:</strong>
            <p>{item.rejectionReason}</p>
          </div>
        )}

        {item.status === "cancelled" && item.cancellationReason && (
          <div className="mr-note mr-cancellation-reason" role="note">
            <strong>Reason for cancellation:</strong>
            <p>{item.cancellationReason}</p>
          </div>
        )}
      </div>

      <div className="mr-actions">
        {!canCancel ? (
          <Link to={`/reservation?room=${item.code}`} className="mr-btn">
            Book again
          </Link>
        ) : confirming ? (
          <>
            <span className="mr-confirm">Cancel this request?</span>
            <button
              type="button"
              className="mr-btn mr-btn-danger"
              onClick={onCancel}
            >
              Yes, cancel
            </button>
            <button type="button" className="mr-btn" onClick={onKeep}>
              Keep it
            </button>
          </>
        ) : (
          <button type="button" className="mr-btn" onClick={onAskCancel}>
            Cancel
          </button>
        )}
      </div>
    </article>
  );
}

export default function UserReservations() {
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [facility, setFacility] = useState("all");
  const [sortBy, setSortBy] = useState("soonest");
  const [filter, setFilter] = useState("all");
  const [confirmingId, setConfirmingId] = useState(null);

  useEffect(() => {
    const loadReservations = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${API_URL}/reservations`, {
          credentials: "include",
        });

        if (!response.ok) {
          if (response.status === 401) {
            throw new Error("Please log in to view your reservations.");
          }

          throw new Error("Failed to load reservations.");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Unexpected reservation data received.");
        }

        const formattedReservations = data.map((r) => ({
          id: r.reservation_id,
          room: r.room_name || `Room ${r.room_id}`,
          code: String(r.room_id),
          type: "",
          date: r.reservation_date,
          start: String(r.start_time).slice(0, 5),
          end: String(r.end_time).slice(0, 5),
          purpose: r.purpose,
          people: r.attendee_count ?? "Not specified",
          status: String(r.status).toLowerCase(),
          createdAt: r.created_at,

          rejectionReason: r.rejection_reason ?? r.rejected_reason ?? "",

          cancellationReason:
            r.cancellation_reason ??
            r.cancel_reason ??
            r.cancellation_note ??
            "",
        }));
        setReservations(formattedReservations);
      } catch (err) {
        setError(err.message || "Something went wrong.");
      } finally {
        setLoading(false);
      }
    };

    loadReservations();
  }, []);

  // Chained search, facility, status pill, and sorting in a single useMemo
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reservations
      .filter((r) => {
        const matchesSearch =
          !q ||
          r.room.toLowerCase().includes(q) ||
          r.purpose.toLowerCase().includes(q);
        const matchesFac = matchesFacility(r, facility);
        const matchesStatus = filter === "all" || r.status === filter;
        return matchesSearch && matchesFac && matchesStatus;
      })
      .sort((a, b) => {
        if (sortBy === "newest")
          return (b.date + b.start).localeCompare(a.date + a.start);
        if (sortBy === "created")
          return (b.createdAt || b.date).localeCompare(a.createdAt || a.date);
        return (a.date + a.start).localeCompare(b.date + b.start); // "soonest" default
      });
  }, [reservations, search, facility, filter, sortBy]);

  const count = (f) =>
    f === "all"
      ? reservations.length
      : reservations.filter((r) => r.status === f).length;

  // Nearest upcoming approved booking
  const today = new Date().toLocaleDateString("en-CA");
  const next = reservations
    .filter((r) => r.status === "approved" && r.date >= today)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];
  const days = next && Math.round((toDate(next.date) - toDate(today)) / 864e5);

  const cancelReservation = (id) => {
    setReservations((list) =>
      list.map((r) => (r.id === id ? { ...r, status: "cancelled" } : r)),
    );
    setConfirmingId(null);
  };

  return (
    <main className="mr-page">
      <header className="mr-header">
        <div>
          <p className="mr-eyebrow">History</p>
          <h1 className="mr-title">My reservations</h1>
        </div>
        <Link to="/userRoom" className="mr-new">
          <Icon name="plus" /> New request
        </Link>
      </header>

      {next && (
        <div className="mr-next">
          <Icon name="calendar" />
          <span>
            Next: <b>{next.room}</b>,{" "}
            {days === 0
              ? "today"
              : days === 1
                ? "tomorrow"
                : formatLongDate(next.date)}{" "}
            · {formatTime(next.start)}
          </span>
        </div>
      )}

      {/* Filter toolbar: search, facility dropdown, sort dropdown in a single row */}
      <div className="mr-toolbar">
        <div className="mr-search-box">
          <Icon name="search" />
          <input
            type="search"
            className="mr-input"
            placeholder="Search by room name or purpose..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="mr-select"
          value={facility}
          onChange={(e) => setFacility(e.target.value)}
          aria-label="Filter by room type"
        >
          <option value="all">All Rooms</option>
          <option value="lab">Computer Labs</option>
          <option value="lecture">Lecture Halls</option>
          <option value="meeting">Meeting Rooms</option>
        </select>
        <select
          className="mr-select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort reservations"
        >
          <option value="soonest">Soonest First</option>
          <option value="newest">Newest First</option>
          <option value="created">Date Created</option>
        </select>
      </div>

      <div className="mr-filters" role="group" aria-label="Filter by status">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            className={`mr-filter${filter === item ? " mr-filter-active" : ""}`}
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
          >
            {item} ({count(item)})
          </button>
        ))}
      </div>

      {error && (
        <div className="mr-empty" role="alert">
          <h2>Unable to load reservations</h2>
          <p>{error}</p>
          <button
            type="button"
            className="mr-btn"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </div>
      )}
      {error ? null : loading ? (
        <section className="mr-list" aria-busy="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className="mr-skel" />
          ))}
        </section>
      ) : visible.length === 0 ? (
        <div className="mr-empty">
          <h2>
            {filter === "all" && !search && facility === "all"
              ? "No reservations yet"
              : "No reservations match your filters"}
          </h2>
          <p>
            {filter === "all" && !search && facility === "all"
              ? "Find a room to make your first request."
              : "Try adjusting your search, facility, or status filter."}
          </p>
          {filter === "all" && !search && facility === "all" && (
            <Link to="/userRoom" className="mr-new">
              Find a room
            </Link>
          )}
        </div>
      ) : (
        <section className="mr-list" aria-label="Reservations">
          {visible.map((item, i) => (
            <ReservationCard
              key={item.id}
              item={item}
              i={i}
              confirming={confirmingId === item.id}
              onAskCancel={() => setConfirmingId(item.id)}
              onKeep={() => setConfirmingId(null)}
              onCancel={() => cancelReservation(item.id)}
            />
          ))}
        </section>
      )}
    </main>
  );
}
