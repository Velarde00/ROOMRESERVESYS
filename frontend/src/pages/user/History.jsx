import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, Clock, FileText, MapPin, Users, XCircle } from "lucide-react";
import PageHeading from "@/components/PageHeading.jsx";
import ReservationDetailsModal from "@/pages/user/Reservation/ReservationDetailsModal.jsx";
import CancelReservationModal from "@/pages/user/Reservation/CancelReservationModal.jsx";
import { useAuth } from "@/context/useAuth.js";
import { apiErrorMessage } from "@/services/api.js";
import { getReservationHistory, getReservationTimeline } from "@/services/historyService.js";
import { Bell } from "@/components/sidebar.jsx";
import { formatTimeRange12 } from "@/pages/user/timeFormat.js";
import "./account.css";

const PAGE_SIZE = 10;
const FILTERS = ["ALL", "APPROVED", "PENDING", "PENDING_CANCELLATION", "CHECKED_IN", "CHECKED_OUT", "NO_SHOW", "CANCELLED", "REJECTED"];
const normalizedStatus = (item) => String(item.status || "PENDING").toUpperCase();
const time = (value) => String(value || "").slice(0, 5);
const dateValue = (value) => new Date(`${value}T00:00:00`);
const startOfToday = () => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
};
const canCancel = (item) =>
  ["APPROVED", "PENDING"].includes(item.status) && dateValue(item.reservation_date) >= startOfToday();
const statusLabel = (status) => ({
  APPROVED: "Confirmed",
  PENDING: "Pending",
  PENDING_CANCELLATION: "Pending Cancellation",
  CHECKED_IN: "Checked In",
  CHECKED_OUT: "Checked Out",
  DONE: "Checked Out",
  NO_SHOW: "No Show",
  CANCELLED: "Cancelled",
  REJECTED: "Rejected",
})[status] || status.charAt(0) + status.slice(1).toLowerCase();
const statusClass = (status) => ({
  APPROVED: "is-confirmed",
  PENDING: "is-pending",
  PENDING_CANCELLATION: "is-pending-cancellation",
  CHECKED_IN: "is-checked-in",
  CHECKED_OUT: "is-checked-out",
  DONE: "is-checked-out",
  NO_SHOW: "is-no-show",
  CANCELLED: "is-cancelled",
  REJECTED: "is-cancelled",
})[status] || "";
const csvCell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

function DateBadge({ value }) {
  const date = dateValue(value);
  if (Number.isNaN(date.getTime())) return <div className="history-date"><span>—</span></div>;
  return (
    <div className="history-date" aria-label={date.toLocaleDateString()}>
      <span>{date.toLocaleDateString("en-US", { month: "short" }).toUpperCase()}</span>
      <strong>{date.toLocaleDateString("en-US", { day: "2-digit" })}</strong>
      <small>{date.getFullYear()}</small>
    </div>
  );
}

function HistorySkeleton() {
  return (
    <div className="history-skeleton" role="status" aria-live="polite" aria-busy="true" aria-label="Loading reservation history">
      <section className="history-skeleton-kpis" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <article className="history-skeleton-kpi ui-surface" key={index}>
            <span className="ui-skeleton ui-skeleton-line is-medium" />
            <span className="ui-skeleton ui-skeleton-line is-short" />
          </article>
        ))}
      </section>
      <section className="history-list" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <article className="history-skeleton-row ui-surface" key={index}>
            <span className="ui-skeleton history-skeleton-date" />
            <span className="history-skeleton-divider" />
            <div className="history-skeleton-content">
              <span className="ui-skeleton ui-skeleton-line is-short" />
              <span className="ui-skeleton ui-skeleton-line is-title is-medium" />
              <span className="ui-skeleton ui-skeleton-line is-medium" />
              <span className="ui-skeleton ui-skeleton-line is-short" />
              <div className="history-skeleton-tags">
                <span className="ui-skeleton history-skeleton-tag" />
                <span className="ui-skeleton history-skeleton-tag" />
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}

export default function History() {
  const { role } = useAuth();
  const browsePath = String(role || "").toLowerCase() === "faculty"
    ? "/faculty-dashboard"
    : "/userRoom";
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [details, setDetails] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  useEffect(() => {
    let active = true;
    getReservationHistory()
      .then((data) => {
        if (active) {
          const reservations = Array.isArray(data) ? data : data.reservations || [];
          setItems(reservations.map((item) => ({ ...item, status: normalizedStatus(item) })));
        }
      })
      .catch((requestError) => {
        if (active) setError(apiErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(() => ({
    total: items.length,
    approved: items.filter((item) => item.status === "APPROVED").length,
    pending: items.filter((item) => item.status === "PENDING" || item.status === "PENDING_CANCELLATION").length,
    closed: items.filter((item) => ["CANCELLED", "REJECTED"].includes(item.status)).length,
  }), [items]);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return items.filter((item) => {
      const roomName = item.room_name || `Room ${item.room_id}`;
      const roomCode = item.room_code || `ROOM-${item.room_id}`;
      const matchesSearch = !search ||
        `${roomName} ${roomCode} ${item.purpose || ""}`.toLowerCase().includes(search);
      return matchesSearch &&
        (filter === "ALL" || item.status === filter || (filter === "CHECKED_OUT" && item.status === "DONE")) &&
        (!from || item.reservation_date >= from) &&
        (!to || item.reservation_date <= to);
    });
  }, [items, query, filter, from, to]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const firstItem = filtered.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const lastItem = Math.min(currentPage * PAGE_SIZE, filtered.length);

  const exportCsv = () => {
    const rows = [
      ["Room code", "Room name", "Date", "Start time", "End time", "Purpose", "Status"],
      ...filtered.map((item) => [
        item.room_code || `ROOM-${item.room_id}`,
        item.room_name || `Room ${item.room_id}`,
        item.reservation_date,
        time(item.start_time),
        time(item.end_time),
        item.purpose,
        item.status,
      ]),
    ];
    const blob = new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "roomreserve-reservation-history.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const showDetails = async (item) => {
    setDetails({ item, history: [], loading: true, error: "" });
    try {
      const data = await getReservationTimeline(item.reservation_id);
      setDetails({ item, history: data.history || [], loading: false, error: "" });
    } catch (requestError) {
      setDetails({
        item,
        history: [],
        loading: false,
        error: apiErrorMessage(requestError),
      });
    }
  };

  return (
    <main className="portal-page history-page">
      <header className="portal-header">
        <div>
          <p className="portal-eyebrow">Activity &amp; Logs</p>
          <PageHeading className="portal-title" icon="logs">Reservation history</PageHeading>
        </div>
        <div className="portal-header-actions">
          <Bell className="user-page-bell" />
          <Link className="portal-button" to={browsePath}><span aria-hidden="true">+</span> Book a room</Link>
          <button type="button" className="portal-button portal-button-secondary" onClick={exportCsv}>
            Export CSV
          </button>
        </div>
      </header>

      <section className="history-kpis" aria-label="Reservation summary">
        <article className="portal-card history-kpi ui-surface"><span className="history-kpi-label"><span className="stat-icon-badge"><CalendarDays className="lucide-icon" /></span>Total bookings</span><strong>{counts.total}</strong></article>
        <article className="portal-card history-kpi ui-surface"><span className="history-kpi-label"><span className="stat-icon-badge"><CheckCircle2 className="lucide-icon" /></span>Approved</span><strong className="tone-green">{counts.approved}</strong></article>
        <article className="portal-card history-kpi ui-surface"><span className="history-kpi-label"><span className="stat-icon-badge"><Clock className="lucide-icon" /></span>Pending</span><strong className="tone-amber">{counts.pending}</strong></article>
        <article className="portal-card history-kpi ui-surface"><span className="history-kpi-label"><span className="stat-icon-badge"><XCircle className="lucide-icon" /></span>Cancelled / Rejected</span><strong className="tone-red">{counts.closed}</strong></article>
      </section>

      <section className="portal-card history-toolbar ui-surface" aria-label="Search reservation history">
        <label className="history-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(1); }}
            placeholder="Search room code, name, or purpose..."
            aria-label="Search room code, name, or purpose"
          />
        </label>
        <label className="portal-date-field">
          <span>From Date</span>
          <input type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} />
        </label>
        <label className="portal-date-field">
          <span>To Date</span>
          <input type="date" value={to} min={from || undefined} onChange={(event) => { setTo(event.target.value); setPage(1); }} />
        </label>
      </section>

      <nav className="portal-pills" aria-label="Filter by reservation status">
        {FILTERS.map((status) => (
          <button
            type="button"
            key={status}
            className={`portal-pill${filter === status ? " is-active" : ""}`}
            aria-pressed={filter === status}
            onClick={() => { setFilter(status); setPage(1); }}
          >
            {status === "ALL" ? "All" : statusLabel(status)}
          </button>
        ))}
      </nav>

      {error && <p className="portal-alert" role="alert">{error}</p>}
      {loading ? (
        <HistorySkeleton />
      ) : !error && visible.length === 0 ? (
        <section className="portal-card portal-empty ui-surface">
          <h2>No reservations found</h2>
          <p>Try adjusting your search or filters, or find a room to make a booking.</p>
          <Link className="portal-button" to={browsePath}>Browse rooms</Link>
        </section>
      ) : !error && (
        <section className="history-list" aria-label="Reservations">
          {visible.map((item) => {
            const roomName = item.room_name || `Room ${item.room_id}`;
            const roomCode = item.room_code || `ROOM-${item.room_id}`;
            const location = [
              item.building || item.building_name || item.location || "",
              item.floor != null && item.floor !== ""
                ? `Floor ${item.floor}`
                : item.floor_number != null && item.floor_number !== ""
                  ? `Floor ${item.floor_number}`
                  : "",
            ].filter(Boolean).join(" · ");
            const reason = item.rejection_reason || item.rejected_reason ||
              item.admin_remarks || item.remarks || "";
            return (
              <article className="portal-card history-row ui-surface" key={item.reservation_id}>
                <DateBadge value={item.reservation_date} />
                <div className="history-divider" aria-hidden="true" />
                <div className="history-content">
                  <div className="history-title-line">
                    <div>
                      <span className="ui-badge">{roomCode}</span>
                      <h2>{roomName}</h2>
                    </div>
                    <span className="history-status-group">
                      <span className={`ui-status ${statusClass(item.status)}`}>
                        {statusLabel(item.status)}
                      </span>
                      {(item.is_late_return || Number(item.late_minutes) > 0) && (
                        <span className="ui-status is-late-return">
                          Late by {item.late_minutes || 0} min
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="ui-meta-grid">
                    <p className="ui-meta">
                      <Clock aria-hidden="true" />
                      <span className="ui-meta-value"><strong>Time:</strong> {formatTimeRange12(item.start_time, item.end_time)}</span>
                    </p>
                    <p className="ui-meta ui-meta-wide">
                      <MapPin aria-hidden="true" />
                      <span className="ui-meta-value"><strong>Location:</strong> {location || "Not provided"}</span>
                    </p>
                    <p className="ui-meta">
                      <Users aria-hidden="true" />
                      <span className="ui-meta-value"><strong>Attendees:</strong> {item.attendee_count ?? item.number_of_attendees ?? item.attendees ?? "Not specified"}</span>
                    </p>
                    <p className="ui-meta ui-meta-wide">
                      <FileText aria-hidden="true" />
                      <span className="ui-meta-value" title={item.purpose || "Not provided"}><strong>Purpose:</strong> {item.purpose || "Not provided"}</span>
                    </p>
                  </div>
                  {reason && <p className="history-admin-note"><strong>Admin note:</strong> {reason}</p>}
                  <div className="history-actions">
                    <button type="button" className="ui-btn ui-btn-outline ui-btn-block" onClick={() => void showDetails(item)}>View Details</button>
                    <Link
                      className="ui-btn ui-btn-outline ui-btn-block"
                      to={`${browsePath}?${new URLSearchParams({ room: String(item.room_id) })}`}
                    >
                      Book Again
                    </Link>
                    {canCancel(item) && (
                      <button type="button" className="ui-btn ui-btn-danger ui-btn-block" onClick={() => setCancelTarget(item)}>
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {!loading && !error && filtered.length > 0 && (
        <footer className="history-pagination">
          <span>Showing {firstItem}–{lastItem} of {filtered.length} reservations</span>
          <div>
            <button type="button" className="portal-button portal-button-secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
            <span>Page {currentPage} of {pageCount}</span>
            <button type="button" className="portal-button portal-button-secondary" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
          </div>
        </footer>
      )}

      <ReservationDetailsModal
        open={Boolean(details)}
        reservation={details?.item}
        history={details?.history}
        loading={details?.loading}
        error={details?.error}
        onClose={() => setDetails(null)}
      />

      <CancelReservationModal
        key={cancelTarget?.reservation_id ?? cancelTarget?.id ?? "none"}
        open={Boolean(cancelTarget)}
        reservation={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onCancelled={(id, reason) => setItems((current) => current.map((item) =>
          String(item.reservation_id) === String(id)
            ? { ...item, status: "CANCELLED", cancellation_reason: reason }
            : item,
        ))}
      />
    </main>
  );
}
