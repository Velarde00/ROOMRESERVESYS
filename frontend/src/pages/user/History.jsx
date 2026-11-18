import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, Clock, XCircle } from "lucide-react";
import PageHeading from "@/components/PageHeading.jsx";
import Modal from "@/components/Modal.jsx";
import { useAuth } from "@/context/useAuth.js";
import { apiErrorMessage } from "@/services/api.js";
import { getReservationHistory, getReservationTimeline } from "@/services/historyService.js";
import { cancelReservation } from "@/services/reservationService.js";
import "./account.css";

const PAGE_SIZE = 10;
const FILTERS = ["ALL", "APPROVED", "PENDING", "CANCELLED", "REJECTED"];
const normalizedStatus = (item) => String(item.status || "PENDING").toUpperCase();
const time = (value) => String(value || "").slice(0, 5);
const dateValue = (value) => new Date(`${value}T00:00:00`);
const statusLabel = (status) => status.charAt(0) + status.slice(1).toLowerCase();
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
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [cancelling, setCancelling] = useState(false);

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
    pending: items.filter((item) => item.status === "PENDING").length,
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
        (filter === "ALL" || item.status === filter) &&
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

  const submitCancellation = async (event) => {
    event.preventDefault();
    if (!cancelTarget || !cancelReason.trim() || cancelling) return;
    setCancelling(true);
    setCancelError("");
    try {
      await cancelReservation(cancelTarget.reservation_id, cancelReason.trim());
      setItems((current) => current.map((item) =>
        item.reservation_id === cancelTarget.reservation_id
          ? { ...item, status: "CANCELLED", cancellation_reason: cancelReason.trim() }
          : item,
      ));
      setCancelTarget(null);
      setCancelReason("");
    } catch (requestError) {
      setCancelError(requestError.data?.message || apiErrorMessage(requestError));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <main className="portal-page history-page">
      <header className="portal-header">
        <div>
          <p className="portal-eyebrow">Activity &amp; Logs</p>
          <PageHeading className="portal-title" icon="logs">Reservation history</PageHeading>
        </div>
        <button type="button" className="portal-button portal-button-secondary" onClick={exportCsv}>
          Export CSV
        </button>
      </header>

      <section className="history-kpis" aria-label="Reservation summary">
        <article className="portal-card history-kpi"><span className="history-kpi-label"><span className="stat-icon-badge"><CalendarDays className="lucide-icon" /></span>Total bookings</span><strong>{counts.total}</strong></article>
        <article className="portal-card history-kpi"><span className="history-kpi-label"><span className="stat-icon-badge"><CheckCircle2 className="lucide-icon" /></span>Approved</span><strong className="tone-green">{counts.approved}</strong></article>
        <article className="portal-card history-kpi"><span className="history-kpi-label"><span className="stat-icon-badge"><Clock className="lucide-icon" /></span>Pending</span><strong className="tone-amber">{counts.pending}</strong></article>
        <article className="portal-card history-kpi"><span className="history-kpi-label"><span className="stat-icon-badge"><XCircle className="lucide-icon" /></span>Cancelled / Rejected</span><strong className="tone-red">{counts.closed}</strong></article>
      </section>

      <section className="portal-card history-toolbar" aria-label="Search reservation history">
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
        <section className="portal-card portal-empty" role="status">Loading reservation history…</section>
      ) : !error && visible.length === 0 ? (
        <section className="portal-card portal-empty">
          <h2>No reservations found</h2>
          <p>Try adjusting your search or filters, or find a room to make a booking.</p>
          <Link className="portal-button" to={browsePath}>Browse rooms</Link>
        </section>
      ) : !error && (
        <section className="history-list" aria-label="Reservations">
          {visible.map((item) => {
            const roomName = item.room_name || `Room ${item.room_id}`;
            const roomCode = item.room_code || `ROOM-${item.room_id}`;
            const reason = item.rejection_reason || item.rejected_reason ||
              item.admin_remarks || item.remarks || "";
            return (
              <article className="portal-card history-row" key={item.reservation_id}>
                <DateBadge value={item.reservation_date} />
                <div className="history-content">
                  <div className="history-title-line">
                    <div>
                      <p className="history-room-code">{roomCode}</p>
                      <h2>{roomName}</h2>
                    </div>
                    <span className={`portal-status status-${item.status.toLowerCase()}`}>
                      {statusLabel(item.status)}
                    </span>
                  </div>
                  <p className="history-time">{time(item.start_time)} – {time(item.end_time)}</p>
                  <p className="history-purpose">{item.purpose || "No purpose provided."}</p>
                  {reason && <p className="history-admin-note"><strong>Admin note:</strong> {reason}</p>}
                  <div className="history-actions">
                    <button type="button" className="portal-text-button" onClick={() => void showDetails(item)}>View Details</button>
                    {item.status === "PENDING" && (
                      <button
                        type="button"
                        className="portal-text-button tone-red"
                        onClick={() => { setCancelTarget(item); setCancelReason(""); setCancelError(""); }}
                      >
                        Cancel
                      </button>
                    )}
                    <Link
                      className="portal-text-button"
                      to={`${browsePath}?${new URLSearchParams({ room: String(item.room_id) })}`}
                    >
                      Book Again
                    </Link>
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

      <Modal
        open={Boolean(details)}
        title="Reservation details"
        className="history-modal"
        onClose={() => setDetails(null)}
      >
        {details && (
          <div className="history-detail-body">
            <dl className="history-detail-grid">
              <div><dt>Room</dt><dd>{details.item.room_name || `Room ${details.item.room_id}`} · ROOM-{details.item.room_id}</dd></div>
              <div><dt>Date</dt><dd>{details.item.reservation_date}</dd></div>
              <div><dt>Time</dt><dd>{time(details.item.start_time)} – {time(details.item.end_time)}</dd></div>
              <div><dt>Status</dt><dd>{statusLabel(details.item.status)}</dd></div>
              <div><dt>Purpose</dt><dd>{details.item.purpose || "—"}</dd></div>
              <div><dt>Submitted</dt><dd>{details.item.created_at ? new Date(details.item.created_at).toLocaleString() : "—"}</dd></div>
              <div><dt>Last updated</dt><dd>{details.item.updated_at ? new Date(details.item.updated_at).toLocaleString() : "—"}</dd></div>
            </dl>
            {(details.item.rejection_reason || details.item.rejected_reason || details.item.remarks) && (
              <div className="history-admin-note"><strong>Admin remarks:</strong> {details.item.rejection_reason || details.item.rejected_reason || details.item.remarks}</div>
            )}
            <h3>Status timeline</h3>
            {details.loading ? <p className="portal-muted">Loading timeline…</p> :
              details.error ? <p className="portal-alert" role="alert">{details.error}</p> :
                <ol className="history-timeline">
                  {details.history.length ? details.history.map((entry) => (
                    <li key={entry.history_id}>
                      <strong>{statusLabel(String(entry.new_status || "").toUpperCase())}</strong>
                      <span>{entry.changed_at ? new Date(entry.changed_at).toLocaleString() : "Timestamp unavailable"}</span>
                      {entry.reason && <p>{entry.reason}</p>}
                    </li>
                  )) : <li>No status changes recorded.</li>}
                </ol>}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        title="Cancel pending reservation"
        className="history-modal"
        onClose={() => !cancelling && setCancelTarget(null)}
      >
        <form className="history-cancel-form" onSubmit={(event) => void submitCancellation(event)}>
          <p className="portal-muted">Please provide a reason for cancelling this booking.</p>
          <label>
            Cancellation reason
            <textarea required value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} />
          </label>
          {cancelError && <p className="portal-alert" role="alert">{cancelError}</p>}
          <div className="portal-modal-actions">
            <button type="button" className="portal-button portal-button-secondary" disabled={cancelling} onClick={() => setCancelTarget(null)}>Keep booking</button>
            <button type="submit" className="portal-button portal-button-danger" disabled={!cancelReason.trim() || cancelling}>{cancelling ? "Cancelling…" : "Cancel reservation"}</button>
          </div>
        </form>
      </Modal>
    </main>
  );
}
