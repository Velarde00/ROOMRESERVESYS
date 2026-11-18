import { Fragment, useEffect, useState } from "react";
import PageHeading from "@/components/PageHeading.jsx";
import "./Dashboard.css";
import API_URL from "@/config/api.js";

const NOW = new Date();
const TODAY = NOW.toLocaleDateString("en-CA");
const NOW_H = NOW.getHours() + NOW.getMinutes() / 60;
const PAGE = 5;
const FILTERS = [
  "all",
  "pending",
  "approved",
  "in use",
  "rejected",
  "completed",
  "cancelled",
];
const SCOPES = [
  ["upcoming", "Today & upcoming"],
  ["today", "Today only"],
  ["all", "All dates"],
];

const fmt = (h) =>
  `${Math.floor(h) % 12 || 12}:${h % 1 ? "30" : "00"} ${h < 12 ? "AM" : "PM"}`;
const dateLabel = (d) =>
  new Date(`${d}T00:00`).toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
const ended = (r) => r.date < TODAY || (r.date === TODAY && r.end <= NOW_H);
// Map DONE to completed
const live = (r) =>
  r.status === "done"
    ? "completed"
    : r.status !== "approved"
      ? r.status
      : ended(r)
        ? "completed"
        : r.date === TODAY && r.start <= NOW_H
          ? "in use"
          : "approved";
const Badge = ({ s }) => (
  <span className={`dash-badge ${s.replace(" ", "-")}`}>
    <span className="dash-dot" />
    {s}
  </span>
);
const has = (text, q) => text.toLowerCase().includes(q.trim().toLowerCase());

function Pager({ page, count, onChange, label }) {
  const cur = Math.min(page, count);
  const first = Math.max(1, Math.min(cur, count - 2));
  return (
    <nav className="dash-pager" aria-label={label}>
      <button
        type="button"
        onClick={() => onChange(cur - 1)}
        disabled={cur === 1}
        aria-label="Previous page"
      >
        ‹
      </button>
      {Array.from({ length: Math.min(3, count) }, (_, i) => first + i).map(
        (n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-current={cur === n ? "page" : undefined}
          >
            {n}
          </button>
        ),
      )}
      <button
        type="button"
        onClick={() => onChange(cur + 1)}
        disabled={cur === count}
        aria-label="Next page"
      >
        ›
      </button>
    </nav>
  );
}

export default function AdminDash() {
  const [items, setItems] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [f, setF] = useState({
    q: "",
    status: "all",
    scope: "upcoming",
    page: 1,
    rq: "",
    rpage: 1,
  });

  const set = (updates) => {
    setF((prev) => ({ ...prev, ...updates }));
  };

  const [rejecting, setRejecting] = useState(null);
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState("");

  
useEffect(() => {
  let stopped = false;

  const loadDashboard = async (initial = false) => {
    try {
      if (initial) setLoading(true);
      setLoadError("");

      const [reservationRes, roomRes] = await Promise.all([
        fetch(`${API_URL}/reservations`, {
          credentials: "include",
        }),
        fetch(`${API_URL}/rooms`, {
          credentials: "include",
        }),
      ]);

      if (!reservationRes.ok || !roomRes.ok) {
        throw new Error("Failed to load reservations or rooms.");
      }

      const reservationData = await reservationRes.json();
      const roomData = await roomRes.json();

      const reservations = Array.isArray(reservationData)
        ? reservationData
        : (reservationData.reservations ?? []);

      const roomList = Array.isArray(roomData)
        ? roomData
        : (roomData.rooms ?? []);

      if (stopped) return;

      setItems(
        reservations.map((r) => ({
          id: r.reservation_id,
          requester:
            `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() ||
            "Unknown user",
          code: String(r.room_code ?? r.code ?? r.room_id),
          date: String(r.reservation_date).slice(0, 10),
          start:
            Number(String(r.start_time).slice(0, 2)) +
            Number(String(r.start_time).slice(3, 5)) / 60,
          end:
            Number(String(r.end_time).slice(0, 2)) +
            Number(String(r.end_time).slice(3, 5)) / 60,
          purpose: r.purpose ?? "",
          people: r.attendee_count ?? 0,
          status: String(r.status ?? "").toLowerCase(),
          note: r.rejection_reason ?? "",
          group: r.group ?? "",
        }))
      );

      setRooms(
        roomList.map((r) => ({
          id: r.room_id,
          code: String(r.room_code ?? r.code ?? r.room_id),
          name: r.room_name ?? r.name ?? `Room ${r.room_id}`,
          building: r.building ?? r.building_name ?? "",
          active: String(r.status ?? "").toUpperCase() === "ACTIVE",
        }))
      );
    } catch (error) {
      if (!stopped) {
        console.error("Dashboard loading error:", error);
        setLoadError(error.message || "Unable to load dashboard data.");
      }
    } finally {
      if (initial && !stopped) setLoading(false);
    }
  };

  loadDashboard(true);

  const intervalId = setInterval(() => {
    loadDashboard(false);
  }, 10000);

  return () => {
    stopped = true;
    clearInterval(intervalId);
  };
}, []);


  const notify = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(""), 3500);
  };

  const patch = async (id, p) => {
    // Handle approval through the backend.
    if (p.status === "approved") {
      try {
        const response = await fetch(
          `${API_URL}/reservations/${id}/approve`,
          {
            method: "POST",
            credentials: "include",
          },
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || data.error || "Failed to approve reservation.",
          );
        }

        setItems((list) =>
          list.map((r) => (r.id === id ? { ...r, status: "approved" } : r)),
        );

        notify(`Request ${id} approved.`);
      } catch (error) {
        console.error("Approve reservation error:", error);
        notify(error.message || "Failed to approve reservation.");
      }

      return;
    }

    // Keep other updates local for now.
    setItems((list) => list.map((r) => (r.id === id ? { ...r, ...p } : r)));
    notify(`Request ${id} updated.`);
  };

  const reject = async (id) => {

    try {
      const response = await fetch(
        `${API_URL}/reservations/${id}/reject`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({ reason: note.trim() }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Failed to reject reservation.",
        );
      }

      setItems((list) =>
        list.map((r) =>
          r.id === id ? { ...r, status: "rejected", note: note.trim() } : r,
        ),
      );

      setRejecting(null);
      setNote("");
      notify(`Request ${id} rejected.`);
    } catch (error) {
      console.error("Reject reservation error:", error);
      notify(error.message || "Failed to reject reservation.");
    }
  };

const toggleRoom = async (id, currentlyActive, roomName) => {
  const status = currentlyActive ? "INACTIVE" : "ACTIVE";

  try {
    const response = await fetch(
      `${API_URL}/rooms/${id}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ status }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || "Failed to update room status.");
    }

    setRooms((prev) =>
      prev.map((room) =>
        room.id === id
          ? { ...room, active: status === "ACTIVE" }
          : room
      )
    );

    notify(`${roomName} marked ${status === "ACTIVE" ? "Active" : "Inactive"}.`);
  } catch (error) {
    console.error("Room status update error:", error);
    notify(error.message || "Failed to update room status.");
  }
};

  const clash = (r) =>
    items.find(
      (o) =>
        o.id !== r.id &&
        o.status === "approved" &&
        o.code === r.code &&
        o.date === r.date &&
        r.start < o.end &&
        r.end > o.start,
    );

  const byCode = Object.fromEntries(rooms.map((r) => [r.code, r]));
  const scoped = items
    .map((r) => ({ ...r, s: live(r), room: byCode[r.code] }))
    .filter(
      (r) =>
        (f.scope === "all" ||
          (f.scope === "today" ? r.date === TODAY : r.date >= TODAY)) &&
        has(
          `${r.id} ${r.requester} ${r.purpose} ${r.code} ${r.room?.name || ""}`,
          f.q,
        ),
    )
    .sort((a, b) =>
      (a.date + String(a.start).padStart(5, "0")).localeCompare(
        b.date + String(b.start).padStart(5, "0"),
      ),
    );
  const rows = scoped.filter((r) => f.status === "all" || r.s === f.status);
  const count = (s) =>
    (s === "all" ? scoped : scoped.filter((r) => r.s === s)).length;
  const pages = Math.ceil(rows.length / PAGE) || 1;
  const page = Math.min(f.page, pages);
  const visible = rows.slice((page - 1) * PAGE, page * PAGE);

  const todays = items.filter(
    (r) => r.date === TODAY && r.status === "approved",
  );
  const roomRows = rooms.map((r) => {
    const mine = todays
      .filter((b) => b.code === r.code)
      .sort((a, b) => a.start - b.start);
    const cur = mine.find((b) => b.start <= NOW_H && NOW_H < b.end);
    const nxt = mine.find((b) => b.start > NOW_H);
    return {
      ...r,
      s: !r.active
        ? "inactive"
        : cur
          ? "in use"
          : nxt
            ? "reserved"
            : "available",
      next: !r.active
        ? "Closed for booking"
        : cur
          ? `Until ${fmt(cur.end)}`
          : nxt
            ? `Next at ${fmt(nxt.start)}`
            : "Free rest of today",
    };
  });
  const shownRooms = roomRows.filter((r) =>
    has(`${r.name} ${r.code} ${r.building} ${r.s}`, f.rq),
  );
  const rPages = Math.ceil(shownRooms.length / PAGE) || 1;
  const rPage = Math.min(f.rpage, rPages);
  const open = roomRows.filter(
    (r) => r.s !== "in use" && r.s !== "inactive",
  ).length;
  const pendingCount = items.filter(
    (r) => r.status === "pending" && !ended(r),
  ).length;
  const activeCount = roomRows.filter((r) => r.s === "in use").length;

  const stats = [
    {
      label: "Pending Requests",
      v: pendingCount,
      sub: pendingCount > 0 ? "Requires review" : "All cleared",
      flag: pendingCount > 0 ? "alert" : "ok",
      icon: (
        <svg viewBox="0 0 24 24" className="dash-stat-icon">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      ),
      onClick: () => set({ status: "pending" }),
    },
    {
      label: "Bookings Today",
      v: todays.length,
      sub: `${activeCount} currently in use`,
      flag: "info",
      icon: (
        <svg viewBox="0 0 24 24" className="dash-stat-icon">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 11h18" />
        </svg>
      ),
      onClick: () => set({ scope: "today", status: "all" }),
    },
    {
      label: "Rooms Open Now",
      v: `${open}/${rooms.length}`,
      sub: `${rooms.length - open} in use / closed`,
      flag: "neutral",
      icon: (
        <svg viewBox="0 0 24 24" className="dash-stat-icon">
          <path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 9h1M14 9h1M9 13h1M14 13h1" />
        </svg>
      ),
      onClick: () => set({ rq: "" }),
    },
  ];

  return (
    <main className="dash">
      <header className="dash-topbar">
        <div>
          <PageHeading className="dash-title" icon="grid">Dashboard</PageHeading>
          <p className="dash-subtitle">
            Manage reservations and room availability.
          </p>
        </div>
      </header>

      {feedback && (
        <div className="dash-toast" role="status">
          {feedback}
        </div>
      )}

      {loading && <p>Loading dashboard...</p>}
      {loadError && <p role="alert">{loadError}</p>}

      <div className="dash-stats">
        {stats.map((s) => (
          <button
            key={s.label}
            type="button"
            className={`dash-stat is-${s.flag}`}
            onClick={s.onClick}
          >
            <div className="dash-stat-top">
              <div className="dash-stat-meta">
                <span className="dash-stat-title">{s.label}</span>
                <b className="dash-stat-val">{s.v}</b>
              </div>
              <div className="dash-stat-badge">{s.icon}</div>
            </div>
            <small className="dash-stat-sub">{s.sub}</small>
          </button>
        ))}
      </div>

      <div className="dash-content">
        <section className="dash-panel">
          <div className="dash-head">
            <h2>Reservations</h2>
            <span className="dash-count-tag">{rows.length} requests</span>
          </div>
          <div className="dash-tools">
            <div className="dash-search-wrap">
              <svg className="dash-icon" viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                className="dash-input"
                type="search"
                value={f.q}
                onChange={(e) => set({ q: e.target.value })}
                placeholder="Search requester, room, purpose, or ID..."
                aria-label="Search reservations"
              />
            </div>
            <select
              className="dash-input dash-select"
              value={f.scope}
              onChange={(e) => set({ scope: e.target.value })}
              aria-label="Date range"
            >
              {SCOPES.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div
            className="dash-filters"
            role="group"
            aria-label="Filter by status"
          >
            {FILTERS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={f.status === s}
                onClick={() => set({ status: s })}
              >
                {s} <i>{count(s)}</i>
              </button>
            ))}
          </div>

          <div className="dash-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Request ID & Purpose</th>
                  <th>Requester</th>
                  <th>Room</th>
                  <th>Schedule</th>
                  <th>Status</th>
                  <th>Review Action</th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 && (
                  <tr>
                    <td className="dash-none" colSpan="6">
                      <div className="dash-empty-content">
                        <p>No reservations found matching current criteria.</p>
                        {(f.q ||
                          f.status !== "all" ||
                          f.scope !== "upcoming") && (
                          <button
                            type="button"
                            className="dash-link-btn"
                            onClick={() =>
                              set({ q: "", status: "all", scope: "upcoming" })
                            }
                          >
                            Reset filters
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
                {visible.map((r) => {
                  const hit = r.status === "pending" && clash(r);
                  return (
                    <Fragment key={r.id}>
                      <tr
                        className={
                          r.status === "pending" && hit ? "has-clash" : ""
                        }
                      >
                        <td className="dash-id" title={`Group ${r.group}`}>
                          <strong>{r.id}</strong>
                          <small>
                            {r.purpose} · {r.people} pax
                          </small>
                          {r.note && (
                            <small className="dash-note">Note: {r.note}</small>
                          )}
                        </td>
                        <td className="dash-user">
                          <b>{r.requester}</b>
                        </td>
                        <td>
                          <b>{r.room?.name || r.code}</b>
                          <small>{r.code}</small>
                        </td>
                        <td>
                          <b>{dateLabel(r.date)}</b>
                          <small>
                            {fmt(r.start)} – {fmt(r.end)}
                          </small>
                        </td>
                        <td>
                          <Badge s={r.s} />
                        </td>
                        <td>
                          {r.status === "pending" ? (
                            <div className="dash-actions">
                              <button
                                type="button"
                                className="dash-btn"
                                disabled={Boolean(hit) || ended(r)}
                                title={
                                  ended(r)
                                    ? "Time passed"
                                    : hit
                                      ? "Clash detected"
                                      : undefined
                                }
                                onClick={() =>
                                  patch(r.id, { status: "approved" })
                                }
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="dash-btn ghost"
                                onClick={() => {
                                  setRejecting(r.id);
                                  setNote("");
                                }}
                              >
                                Reject
                              </button>
                              {hit && (
                                <span
                                  className="dash-warn"
                                  title={`Overlaps with approved booking ${hit.id}`}
                                >
                                  Clash with {hit.id}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="dash-done">—</span>
                          )}
                        </td>
                      </tr>
                      {rejecting === r.id && (
                        <tr className="dash-reject">
                          <td colSpan="6">
                            <div className="dash-reject-box">
                              <input
                                className="dash-input"
                                autoFocus
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="Provide rejection explanation for requester..."
                                aria-label="Rejection reason"
                              />
                              <button
                                type="button"
                                className="dash-btn danger"
                                disabled={note.trim().length < 5}
                                onClick={() => reject(r.id)}
                              >
                                Confirm Reject
                              </button>
                              <button
                                type="button"
                                className="dash-btn ghost"
                                onClick={() => setRejecting(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager
            page={page}
            count={pages}
            onChange={(n) => setF({ ...f, page: n })}
            label="Reservation pages"
          />
        </section>

        <aside className="dash-panel dash-rooms">
          <div className="dash-head">
            <h2>Room status</h2>
            <span className="dash-count-tag">{open} available</span>
          </div>
          <div className="dash-search-wrap">
            <svg className="dash-icon" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              className="dash-input"
              type="search"
              value={f.rq}
              onChange={(e) => set({ rq: e.target.value })}
              placeholder="Filter by room, code or building..."
              aria-label="Search rooms"
            />
          </div>
          <div className="dash-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Facility</th>
                  <th>Status</th>
                  <th>Utilization</th>
                </tr>
              </thead>
              <tbody>
                {shownRooms.length === 0 && (
                  <tr>
                    <td className="dash-none" colSpan="3">
                      No rooms match filter.
                    </td>
                  </tr>
                )}
                {shownRooms.slice((rPage - 1) * PAGE, rPage * PAGE).map((r) => (
                  <tr key={r.code}>
                    <td className="dash-id">
                      <strong>{r.name}</strong>
                      <small>
                        {r.code} · {r.building}
                      </small>
                    </td>
                    <td>
                      <Badge s={r.s} />
                    </td>
                    <td>
                      <span className="dash-next-text">{r.next}</span>
                      <button
                        type="button"
                        className={`dash-toggle-btn ${r.active ? "is-off" : "is-on"}`}
                        onClick={() => toggleRoom(r.id, r.active, r.name)}
                      >
                        {r.active ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager
            page={rPage}
            count={rPages}
            onChange={(n) => setF({ ...f, rpage: n })}
            label="Room pages"
          />
        </aside>
      </div>
    </main>
  );
}
