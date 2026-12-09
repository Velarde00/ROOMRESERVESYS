import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "@/components/Icon.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import { useAuth } from "@/context/useAuth.js";
import "./Dashboard.css";
import API_URL from "@/config/api.js";

const findToday = () => new Date().toLocaleDateString("en-CA");

const fmt = (h) => `${Math.floor(h) % 12 || 12}:${h % 1 ? "30" : "00"} ${h < 12 ? "AM" : "PM"}`;

const MIX = [
  { key: "approved", label: "Approved", color: "#067647" },
  { key: "in use", label: "In use", color: "#175cd3" },
  { key: "completed", label: "Completed", color: "#24563c" },
  { key: "rejected", label: "Rejected", color: "#b42318" },
  { key: "cancelled", label: "Cancelled", color: "#98a2b3" },
];

const badgeClass = (s) => {
  const v = String(s || "").toLowerCase().replace(" ", "-");
  if (v === "pending") return "warning";
  if (v === "approved" || v === "completed") return "active";
  if (v === "in-use") return "info";
  if (v === "rejected" || v === "cancelled") return "suspended";
  return "muted";
};

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  return now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) +
    " · " +
    now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function BookingDonut({ mix, total }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  // Precompute each slice's arc length and starting offset without mutating
  // anything during render.
  const segments = mix
    .filter((slice) => slice.count > 0)
    .reduce((acc, slice) => {
      const length = total ? (slice.count / total) * circumference : 0;
      const previous = acc.length
        ? acc[acc.length - 1].offset + acc[acc.length - 1].length
        : 0;
      return [...acc, { ...slice, length, offset: previous }];
    }, []);

  return (
    <div className="sa-dash-donut-wrap">
      <svg
        viewBox="0 0 120 120"
        className="sa-dash-donut"
        role="img"
        aria-label={`${total} total reservations by status`}
      >
        <circle cx="60" cy="60" r={radius} className="sa-dash-donut-track" />
        {segments.map((slice) => (
          <circle
            key={slice.key}
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={slice.color}
            strokeWidth="13"
            strokeDasharray={`${Math.max(slice.length - 1.5, 0)} ${circumference}`}
            strokeDashoffset={-slice.offset}
            transform="rotate(-90 60 60)"
          />
        ))}
        <text x="60" y="58" textAnchor="middle" className="sa-dash-donut-total">{total}</text>
        <text x="60" y="73" textAnchor="middle" className="sa-dash-donut-caption">reservations</text>
      </svg>

      <ul className="sa-dash-legend">
        {mix.map((slice) => (
          <li key={slice.key}>
            <span className="sa-dash-legend-dot" style={{ background: slice.color }} />
            <span className="sa-dash-legend-label">{slice.label}</span>
            <strong className="sa-dash-legend-value">{slice.count}</strong>
            <span className="sa-dash-legend-pct">
              {total ? Math.round((slice.count / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function WeekBars({ days, today }) {
  const max = Math.max(1, ...days.map((day) => day.count));

  return (
    <div className="sa-dash-bars" role="img" aria-label="Reservations over the next seven days">
      {days.map((day) => (
        <div key={day.key} className="sa-dash-bars-col">
          <span className="sa-dash-bars-value">{day.count}</span>
          <div className="sa-dash-bars-track">
            <span
              className={`sa-dash-bars-fill${day.key === today ? " is-today" : ""}`}
              style={{ height: `${Math.max(day.count ? 7 : 2, (day.count / max) * 100)}%` }}
            />
          </div>
          <span className="sa-dash-bars-label">{day.label}</span>
          <span className="sa-dash-bars-date">{day.dateNum}</span>
        </div>
      ))}
    </div>
  );
}

export default function AdminDash() {
  const { user } = useAuth();
  const hasUser = Boolean(user);
  const collegeId = user?.collegeId ?? user?.college_id ?? null;
  const isCollegeAdmin = String(user?.role ?? "").toLowerCase() === "admin";
  const hasCollegeId = collegeId !== null && collegeId !== "";
  const [items, setItems] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [agendaPage, setAgendaPage] = useState(0);

  const clockLabel = useClock();

  useEffect(() => {
    if (!hasUser) return undefined;

    let stopped = false;

    const loadDashboard = async (initial = false) => {
      try {
        if (initial) setLoading(true);
        setLoadError("");

        if (isCollegeAdmin && !hasCollegeId) {
          setItems([]);
          setRooms([]);
          throw new Error("Your admin account is not assigned to a college.");
        }

        const roomUrl = isCollegeAdmin
          ? `${API_URL}/rooms?college_id=${encodeURIComponent(collegeId)}`
          : `${API_URL}/rooms`;
        const [reservationRes, roomRes] = await Promise.all([
          fetch(`${API_URL}/reservations`, { credentials: "include" }),
          fetch(roomUrl, { credentials: "include" }),
        ]);

        if (!reservationRes.ok || !roomRes.ok) {
          throw new Error("Failed to load reservations or rooms.");
        }

        const reservationData = await reservationRes.json();
        const roomData = await roomRes.json();
        const reservations = Array.isArray(reservationData)
          ? reservationData
          : (reservationData.reservations ?? []);
        const roomList = Array.isArray(roomData) ? roomData : (roomData.rooms ?? []);

        if (stopped) return;

        const scopeCollege = (rows) => {
          if (!isCollegeAdmin) return rows;

          return rows.filter(
            (row) => row.collegeId !== null
              && row.collegeId !== undefined
              && String(row.collegeId) === String(collegeId),
          );
        };

        setItems(
          scopeCollege(reservations.map((r) => ({
            id: r.reservation_id,
            requester: `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() || "Unknown user",
            code: String(r.room_code ?? r.code ?? r.room_id),
            date: String(r.reservation_date).slice(0, 10),
            start: Number(String(r.start_time).slice(0, 2)) + Number(String(r.start_time).slice(3, 5)) / 60,
            end: Number(String(r.end_time).slice(0, 2)) + Number(String(r.end_time).slice(3, 5)) / 60,
            purpose: r.purpose ?? "",
            people: r.attendee_count ?? 0,
            status: String(r.status ?? "").toLowerCase(),
            collegeId: r.college_id ?? null,
          }))),
        );

        setRooms(
          scopeCollege(roomList.map((r) => ({
            id: r.room_id,
            code: String(r.room_code ?? r.code ?? r.room_id),
            name: r.room_name ?? r.name ?? `Room ${r.room_id}`,
            location: r.location ?? r.building ?? "",
            active: String(r.status ?? "").toUpperCase() === "ACTIVE",
            collegeId: r.college_id ?? null,
          }))),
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
    const intervalId = setInterval(() => loadDashboard(false), 30000);

    return () => {
      stopped = true;
      clearInterval(intervalId);
    };
  }, [hasUser, isCollegeAdmin, hasCollegeId, collegeId]);

  const now = new Date();
  const today = findToday();
  const nowH = now.getHours() + now.getMinutes() / 60;

  const ended = (r) => r.date < today || (r.date === today && r.end <= nowH);
  const live = (r) => {
    if (r.status === "done") return "completed";
    if (r.status !== "approved") return r.status;
    if (ended(r)) return "completed";
    if (r.date === today && r.start <= nowH) return "in use";
    return "approved";
  };

  const enriched = items.map((r) => ({ ...r, s: live(r) }));
  const byCode = Object.fromEntries(rooms.map((room) => [room.code, room]));

  const pending = enriched.filter((r) => r.s === "pending" && !ended(r));
  const inUseNow = enriched.filter((r) => r.date === today && r.s === "in use");
  const todays = enriched.filter(
    (r) => r.date === today && ["approved", "in use", "completed"].includes(r.s),
  );
  const decided = enriched.filter((r) =>
    ["approved", "in use", "completed", "rejected"].includes(r.s),
  );
  const approved = decided.filter((r) => r.s !== "rejected");
  const approvalRate = decided.length ? Math.round((approved.length / decided.length) * 100) : null;

  const activeRooms = rooms.filter((room) => room.active);
  const openRooms = Math.max(0, activeRooms.length - new Set(inUseNow.map((r) => r.code)).size);

  const mix = MIX.map((slice) => ({
    ...slice,
    count: enriched.filter((r) => r.s === slice.key).length,
  }));
  const mixTotal = mix.reduce((sum, slice) => sum + slice.count, 0);

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setDate(date.getDate() + index);
    const key = date.toLocaleDateString("en-CA");
    return {
      key,
      label: index === 0 ? "Today" : date.toLocaleDateString([], { weekday: "short" }),
      dateNum: date.getDate(),
      count: enriched.filter(
        (r) => r.date === key && !["cancelled", "rejected"].includes(r.s),
      ).length,
    };
  });

  const roomUsage = rooms
    .map((room) => ({
      ...room,
      count: enriched.filter(
        (r) => r.code === room.code && !["cancelled", "rejected"].includes(r.s),
      ).length,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  const busiestRoomCount = Math.max(1, ...roomUsage.map((room) => room.count));

  const agenda = todays
    .filter((r) => ["approved", "in use"].includes(r.s))
    .sort((a, b) => a.start - b.start);

  const AGENDA_PAGE_SIZE = 5;
  const agendaPages = Math.max(1, Math.ceil(agenda.length / AGENDA_PAGE_SIZE));
  const agendaPageSafe = Math.min(agendaPage, agendaPages - 1);
  const agendaPageItems = agenda.slice(
    agendaPageSafe * AGENDA_PAGE_SIZE,
    (agendaPageSafe + 1) * AGENDA_PAGE_SIZE,
  );

  const stats = [
    {
      label: "Pending requests",
      value: pending.length,
      flag: pending.length ? "warning" : "active",
      icon: "document",
    },
    {
      label: "Bookings today",
      value: todays.length,
      flag: "info",
      icon: "calendar",
    },
    {
      label: "Rooms open now",
      value: `${openRooms}/${activeRooms.length}`,
      flag: "muted",
      icon: "room",
    },
    {
      label: "Approval rate",
      value: approvalRate === null ? "—" : `${approvalRate}%`,
      flag: approvalRate !== null && approvalRate >= 70 ? "active" : "warning",
      icon: "analytics",
    },
  ];

  const quickActions = [
    {
      to: "/admin/manage-reservations",
      icon: "calendar",
      title: "Review pending",
      tone: "gold",
    },
    {
      to: "/admin/manage-rooms",
      icon: "room",
      title: "Manage rooms",
      tone: "green",
    },
    {
      to: "/admin/student-verifications",
      icon: "document",
      title: "COR queue",
      tone: "blue",
    },
    {
      to: "/admin/faculty-approvals",
      icon: "profile",
      title: "Faculty approvals",
      tone: "violet",
    },
    {
      to: "/admin/users",
      icon: "users",
      title: "User control",
      tone: "neutral",
    },
  ];

  const todayBookings = enriched.filter((r) => r.date === today).length;

  return (
    <main className="sa-dash sa-dash--overview">
      <header className="sa-dash-header role-page-header">
        <div className="sa-dash-header-main role-page-header-main">
          <p className="sa-dash-eyebrow role-page-eyebrow">
            College Administration
            <span className="sa-dash-eyebrow-time" aria-label="Current time">{clockLabel}</span>
          </p>
          <PageHeading className="sa-dash-title role-page-title" icon="grid">
            Welcome back, {user?.firstName || "Admin"}
          </PageHeading>
        </div>
      </header>

      {loadError && <p role="alert" className="sa-dash-panel-error">{loadError}</p>}
      {loading && !items.length && (
        <div className="sa-dash-skeleton-wrap" role="status" aria-label="Loading dashboard">
          {Array.from({ length: 3 }, (_, i) => <span key={i} className="sa-dash-skeleton-row" />)}
        </div>
      )}

      <section className="sa-dash-kpis" aria-label="Key metrics">
        {stats.map((stat) => (
          <article key={stat.label} className={`sa-dash-kpi sa-dash-kpi--${stat.flag}`}>
            <span className="sa-dash-kpi-icon" aria-hidden="true"><Icon name={stat.icon} /></span>
            <span className="sa-dash-kpi-label">{stat.label}</span>
            <span className="sa-dash-kpi-value">{stat.value}</span>
          </article>
        ))}
      </section>

      <section
        className={`sa-dash-hero${pending.length ? "" : " sa-dash-hero--clear"}`}
        aria-label="Reservation attention"
      >
        <div className="sa-dash-hero-copy">
          <span className="sa-dash-hero-pill">
            {pending.length ? "Needs attention" : "All clear"}
          </span>
          <h2 className="sa-dash-hero-title">
            {pending.length
              ? `${pending.length} request${pending.length === 1 ? "" : "s"} waiting for approval`
              : "No pending requests right now"}
          </h2>
          <p className="sa-dash-hero-text">
            {pending.length
              ? "Keep bookings moving by reviewing the queue."
              : `${todayBookings} booking${todayBookings === 1 ? "" : "s"} on the calendar today.`}
          </p>
        </div>
        {pending.length > 0 && (
          <Link className="sa-dash-hero-cta" to="/admin/manage-reservations">
            GO
            <span aria-hidden="true">→</span>
          </Link>
        )}
      </section>

      <section aria-label="Quick actions">
        <div className="sa-dash-section-head">
          <h2>Quick actions</h2>
          <p>Jump straight to the work that matters most.</p>
        </div>
        <div className="sa-dash-action-grid">
          {quickActions.map((action) => (
            <Link
              key={action.title}
              to={action.to}
              className={`sa-dash-action-card sa-dash-action-card--${action.tone}`}
            >
              <span className="sa-dash-action-icon" aria-hidden="true">
                <Icon name={action.icon} />
              </span>
              <span className="sa-dash-action-text">
                <strong>{action.title}</strong>
              </span>
              <span className="sa-dash-action-arrow" aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      </section>

      <section aria-label="Analytics">
        <div className="sa-dash-section-head">
          <h2>Analytics</h2>
          <p>A live snapshot of booking activity.</p>
        </div>

        <div className="sa-dash-analytics">
          <article className="sa-dash-card sa-dash-card--mix">
            <div className="sa-dash-card-head">
              <h3>Booking mix</h3>
              <span className="sa-dash-count-tag">{mixTotal} total</span>
            </div>
            {mixTotal ? (
              <BookingDonut mix={mix} total={mixTotal} />
            ) : (
              <p className="sa-dash-empty-msg">No reservations yet.</p>
            )}
          </article>

          <article className="sa-dash-card sa-dash-card--week">
            <div className="sa-dash-card-head">
              <h3>Next 7 days</h3>
              <span className="sa-dash-count-tag">
                {days.reduce((sum, day) => sum + day.count, 0)} bookings
              </span>
            </div>
            <WeekBars days={days} today={today} />
          </article>

          <article className="sa-dash-card sa-dash-card--rooms">
            <div className="sa-dash-card-head">
              <h3>Most booked rooms</h3>
              <span className="sa-dash-count-tag">Top {roomUsage.length}</span>
            </div>
            {roomUsage.some((room) => room.count > 0) ? (
              <ul className="sa-dash-rank">
                {roomUsage.map((room, index) => (
                  <li key={room.id}>
                    <span className="sa-dash-rank-index">{index + 1}</span>
                    <div className="sa-dash-rank-body">
                      <div className="sa-dash-rank-top">
                        <strong>{room.name}</strong>
                        <span>{room.count} booking{room.count === 1 ? "" : "s"}</span>
                      </div>
                      <div className="sa-dash-rank-track">
                        <span style={{ width: `${(room.count / busiestRoomCount) * 100}%` }} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sa-dash-empty-msg">No room bookings have been recorded yet.</p>
            )}
          </article>

          <article className="sa-dash-card sa-dash-card--today">
            <div className="sa-dash-card-head">
              <h3>Today&rsquo;s schedule</h3>
              <span className="sa-dash-count-tag">{agenda.length} upcoming</span>
            </div>
            {agenda.length ? (
              <ul className="sa-dash-agenda">
                {agendaPageItems.map((reservation) => {
                  const room = byCode[reservation.code];
                  return (
                    <li key={reservation.id} className="sa-dash-agenda-item">
                      <div className="sa-dash-agenda-time">
                        <strong>{fmt(reservation.start)}</strong>
                        <span>{fmt(reservation.end)}</span>
                      </div>
                      <div className="sa-dash-agenda-main">
                        <strong>{room?.name || `Room ${reservation.code}`}</strong>
                        <span>
                          {reservation.purpose || "Reservation"} · {reservation.requester}
                        </span>
                      </div>
                      <span className={`sa-dash-badge sa-dash-badge--${badgeClass(reservation.s)}`}>
                        {reservation.s === "in use" && (
                          <span className="sa-dash-live-dot" aria-hidden="true" />
                        )}
                        {reservation.s}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="sa-dash-empty">
                <Icon name="calendar" className="sa-dash-empty-icon" />
                <p className="sa-dash-empty-title">Nothing scheduled today</p>
                <p className="sa-dash-empty-msg">Approved bookings will appear here as they come in.</p>
              </div>
            )}
            {(
              <div className="sa-dash-agenda-pager">
                <button
                  type="button"
                  onClick={() => setAgendaPage((p) => Math.max(0, p - 1))}
                  disabled={agendaPageSafe === 0}
                >
                  Prev
                </button>
                <span>
                  Page {agendaPageSafe + 1} of {agendaPages}
                </span>
                <button
                  type="button"
                  onClick={() => setAgendaPage((p) => Math.min(agendaPages - 1, p + 1))}
                  disabled={agendaPageSafe >= agendaPages - 1}
                >
                  Next
                </button>
              </div>
            )}
          </article>
        </div>
      </section>

    </main>
  );
}
