import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, Clock, XCircle } from "lucide-react";
import PageHeading from "@/components/PageHeading.jsx";
import Modal from "@/components/Modal.jsx";
import { cancelReservation, fetchReservations } from "@/services/reservationService.js";
import "./MyReservations.css";

const DAY_NAMES = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const timeValue = (value) => String(value || "").slice(0, 5);
const makeDateKey = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, "0"),
  String(date.getDate()).padStart(2, "0"),
].join("-");
const parseDate = (value) => {
  const [year, month, day] = String(value || "").slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
};
const todayKey = () => makeDateKey(new Date());
const formatStatus = (status) => status === "APPROVED" ? "Confirmed" : "Pending";
const startMinute = (time) => {
  const [hour, minute] = timeValue(time).split(":").map(Number);
  return hour * 60 + minute;
};

function calendarDays(month) {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(firstDay.getFullYear(), firstDay.getMonth(), 1 - firstDay.getDay());
  return Array.from({ length: 42 }, (_, index) =>
    new Date(start.getFullYear(), start.getMonth(), start.getDate() + index),
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 11h18" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function ReservationDetails({ reservation, onCancel }) {
  return (
    <div className="agenda-details">
      <dl className="agenda-details-grid">
        <div><dt>Room</dt><dd>{reservation.roomCode} · {reservation.roomName}</dd></div>
        <div><dt>Date</dt><dd>{parseDate(reservation.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</dd></div>
        <div><dt>Time</dt><dd>{reservation.start} – {reservation.end}</dd></div>
        <div><dt>Location</dt><dd>{reservation.location}</dd></div>
        <div><dt>Status</dt><dd>{formatStatus(reservation.status)}</dd></div>
        <div><dt>Attendees</dt><dd>{reservation.people}</dd></div>
        <div className="agenda-details-purpose"><dt>Purpose</dt><dd>{reservation.purpose || "—"}</dd></div>
        <div><dt>Submitted</dt><dd>{reservation.createdAt ? new Date(reservation.createdAt).toLocaleString() : "—"}</dd></div>
      </dl>
      {["APPROVED", "PENDING"].includes(reservation.status) && (
        <button type="button" className="mr-cancel-detail" onClick={onCancel}>Cancel reservation</button>
      )}
    </div>
  );
}

export default function UserReservations() {
  const agendaRef = useRef(null);
  const today = todayKey();
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState("");
  const [sortOrder, setSortOrder] = useState("ASC");
  const [details, setDetails] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let active = true;
    fetchReservations()
      .then((data) => {
        if (!active) return;
        const rows = Array.isArray(data) ? data : data.reservations || [];
        setReservations(rows.map((item) => ({
          ...item,
          id: item.reservation_id,
          roomId: item.room_id,
          roomCode: item.room_code || item.code || `ROOM-${item.room_id}`,
          roomName: item.room_name || `Room ${item.room_id}`,
          date: String(item.reservation_date || "").slice(0, 10),
          start: timeValue(item.start_time),
          end: timeValue(item.end_time),
          status: String(item.status || "").toUpperCase(),
          location: [
            item.building || item.building_name || item.location || "",
            item.floor || item.floor_number ? `Floor ${item.floor || item.floor_number}` : "",
          ].filter(Boolean).join(" · ") || "Location not provided",
          people: item.attendee_count ?? item.people ?? "Not specified",
          createdAt: item.created_at,
        })));
      })
      .catch((requestError) => {
        if (active) setError(requestError.data?.message || requestError.message || "Unable to load reservations.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const activeReservations = useMemo(() => reservations
    .filter((item) =>
      ["APPROVED", "PENDING"].includes(item.status) &&
      item.date >= today,
    )
    .sort((a, b) => a.date.localeCompare(b.date) || startMinute(a.start) - startMinute(b.start)),
  [reservations, today]);
  const counts = useMemo(() => ({
    total: reservations.length,
    approved: reservations.filter((item) => item.status === "APPROVED").length,
    pending: reservations.filter((item) => item.status === "PENDING").length,
    closed: reservations.filter((item) => ["CANCELLED", "REJECTED"].includes(item.status)).length,
  }), [reservations]);
  const nextConfirmedReservation = activeReservations.find((item) => item.status === "APPROVED");

  const bookingDays = useMemo(() => {
    const days = new Map();
    activeReservations.forEach((item) => {
      if (!days.has(item.date)) days.set(item.date, new Set());
      days.get(item.date).add(item.status);
    });
    return days;
  }, [activeReservations]);

  const agendaReservations = activeReservations
    .filter((item) => !selectedDate || item.date === selectedDate)
    .slice()
    .sort((a, b) => {
      const byDate = a.date.localeCompare(b.date) || startMinute(a.start) - startMinute(b.start);
      return sortOrder === "ASC" ? byDate : -byDate;
    });
  const days = calendarDays(calendarMonth);

  const selectCalendarDate = (date) => {
    setCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    setSelectedDate(makeDateKey(date));
    window.setTimeout(() => agendaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };

  const openCancel = (reservation) => {
    setDetails(null);
    setCancelTarget(reservation);
    setCancelReason("");
    setCancelError("");
  };

  const submitCancellation = async (event) => {
    event.preventDefault();
    const reason = cancelReason.trim();
    if (!cancelTarget || !reason || cancelling) return;
    setCancelling(true);
    setCancelError("");
    try {
      await cancelReservation(cancelTarget.id, reason);
      setReservations((current) => current.map((item) =>
        item.id === cancelTarget.id
          ? { ...item, status: "CANCELLED", cancellation_reason: reason }
          : item,
      ));
      setCancelTarget(null);
      setCancelReason("");
    } catch (requestError) {
      setCancelError(requestError.data?.message || requestError.message || "Unable to cancel this reservation.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <main className="mr-page">
      <header className="mr-header">
        <div>
          <p className="mr-eyebrow">Active Schedule</p>
          <PageHeading className="mr-title" icon="calendar">My reservations</PageHeading>
        </div>
        <Link to="/userRoom" className="mr-book-button"><span aria-hidden="true">+</span> Book a room</Link>
      </header>

      {error && <div className="mr-board-error" role="alert">{error}</div>}

      {!loading && !error && (
        <section className="mr-kpis" aria-label="Reservation summary">
          <article className="mr-kpi"><span className="mr-kpi-label"><span className="stat-icon-badge"><CalendarDays className="lucide-icon" /></span>Total bookings</span><strong>{counts.total}</strong></article>
          <article className="mr-kpi"><span className="mr-kpi-label"><span className="stat-icon-badge"><CheckCircle2 className="lucide-icon" /></span>Approved</span><strong className="mr-tone-green">{counts.approved}</strong></article>
          <article className="mr-kpi"><span className="mr-kpi-label"><span className="stat-icon-badge"><Clock className="lucide-icon" /></span>Pending</span><strong className="mr-tone-amber">{counts.pending}</strong></article>
          <article className="mr-kpi"><span className="mr-kpi-label"><span className="stat-icon-badge"><XCircle className="lucide-icon" /></span>Cancelled / Rejected</span><strong className="mr-tone-red">{counts.closed}</strong></article>
        </section>
      )}

      {loading ? (
        <div className="mr-board-loading" role="status">Loading your schedule…</div>
      ) : !error && activeReservations.length === 0 ? (
        <section className="mr-board-empty">
          <span className="mr-empty-calendar" aria-hidden="true"><CalendarIcon /></span>
          <h2>No upcoming reservations</h2>
          <p>Your approved and pending bookings will appear here.</p>
          <Link to="/userRoom" className="mr-book-button">Browse available rooms</Link>
          <Link to="/history" className="mr-history-link">View past bookings in History</Link>
        </section>
      ) : !error && (
        <>
          <div className="mr-schedule-grid">
            <section className="mr-agenda-column" ref={agendaRef}>
              {nextConfirmedReservation && (
                <section className="mr-up-next-card" aria-label="Next confirmed reservation">
                  <div className="mr-up-next-heading">
                    <p>Up next</p>
                    <span className="mr-agenda-status status-approved">Confirmed</span>
                  </div>
                  <div className="mr-up-next-main">
                    <div>
                      <span className="mr-room-code">{nextConfirmedReservation.roomCode}</span>
                      <h2>{nextConfirmedReservation.roomName}</h2>
                      <p>{nextConfirmedReservation.location}</p>
                    </div>
                    <div className="mr-up-next-when">
                      <strong>{parseDate(nextConfirmedReservation.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</strong>
                      <span>{nextConfirmedReservation.start} – {nextConfirmedReservation.end}</span>
                    </div>
                  </div>
                  {nextConfirmedReservation.purpose && <p className="mr-up-next-purpose">{nextConfirmedReservation.purpose}</p>}
                  <button type="button" className="mr-up-next-details" onClick={() => setDetails(nextConfirmedReservation)}>
                    View reservation details <span aria-hidden="true">→</span>
                  </button>
                </section>
              )}
              <div className="mr-agenda-panel">
                <div className="mr-agenda-panel-head">
                  <h2><CalendarIcon /> Upcoming agenda</h2>
                  <label className="mr-sort-control">
                    <span>Sort by:</span>
                    <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} aria-label="Sort reservations">
                      <option value="ASC">Ascending</option>
                      <option value="DESC">Descending</option>
                    </select>
                    <span className="mr-sort-chevron" aria-hidden="true">⌄</span>
                  </label>
                </div>

                {selectedDate && (
                  <button className="mr-reset-date" type="button" onClick={() => setSelectedDate("")}>
                    All upcoming
                  </button>
                )}

                {agendaReservations.length ? (
                  <div className="mr-agenda-list">
                    {agendaReservations.map((item) => (
                      <article className="mr-agenda-row" key={item.id}>
                        <div className="mr-row-date">
                          <span>{parseDate(item.date).toLocaleDateString("en-US", { weekday: "short" })}</span>
                          <strong>{parseDate(item.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</strong>
                          <span className="mr-time-pill"><ClockIcon />{item.start}</span>
                        </div>
                        <div className="mr-row-divider" />
                        <div className="mr-row-info">
                          <span className="mr-room-code">{item.roomCode}</span>
                          <h3>{item.roomName}</h3>
                          <p className="mr-row-location">{item.location}</p>
                          <p className="mr-row-purpose"><PeopleIcon />{item.people}</p>
                        </div>
                        <div className="mr-row-actions">
                          <span className={`mr-agenda-status status-${item.status.toLowerCase()}`}>{formatStatus(item.status)}</span>
                          <button type="button" className="mr-details-button" onClick={() => setDetails(item)}>
                            View Details <span aria-hidden="true">→</span>
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="mr-filter-empty">
                    <h3>No bookings on this date</h3>
                    <p>Choose another date to view your active schedule.</p>
                    <button type="button" onClick={() => setSelectedDate("")}>Show all upcoming</button>
                  </div>
                )}
              </div>
            </section>

            <aside className="mr-schedule-right">
              <section className="mr-calendar-card">
                <h2><CalendarIcon /> Calendar</h2>
                <div className="mr-month-switcher">
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                  >
                    ‹
                  </button>
                  <strong>{calendarMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</strong>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                  >
                    ›
                  </button>
                </div>
                <div className="mr-calendar-grid" role="grid" aria-label="Upcoming reservation calendar">
                  {DAY_NAMES.map((day) => <span className="mr-calendar-weekday" role="columnheader" key={day}>{day}</span>)}
                  {days.map((date) => {
                    const key = makeDateKey(date);
                    const statuses = bookingDays.get(key);
                    const isCurrentMonth = date.getMonth() === calendarMonth.getMonth();
                    return (
                      <button
                        type="button"
                        role="gridcell"
                        key={key}
                        className={`mr-calendar-day${isCurrentMonth ? "" : " is-outside"}${key === selectedDate ? " is-selected" : ""}${key === today ? " is-today" : ""}`}
                        aria-label={`${date.toLocaleDateString()}, ${statuses ? `${[...statuses].join(" and ").toLowerCase()} booking` : "no booking"}`}
                        aria-pressed={key === selectedDate}
                        onClick={() => selectCalendarDate(date)}
                      >
                        <span>{date.getDate()}</span>
                        {statuses && (
                          <span className="mr-calendar-dots" aria-hidden="true">
                            {statuses.has("APPROVED") && <i className="dot-approved" />}
                            {statuses.has("PENDING") && <i className="dot-pending" />}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="mr-calendar-legend">
                  <span><i className="dot-approved" /> Confirmed</span>
                  <span><i className="dot-pending" /> Pending</span>
                </div>
              </section>

              <section className="mr-count-card">
                <span className="mr-count-icon"><CalendarIcon /></span>
                <div>
                  <p>You have</p>
                  <strong>{activeReservations.length} reservation{activeReservations.length === 1 ? "" : "s"}</strong>
                  <small>Manage your bookings easily.</small>
                </div>
                <Link to="/history" aria-label="Manage your bookings in History">→</Link>
              </section>
            </aside>
          </div>
          <Link to="/history" className="mr-history-link mr-history-bottom">View past bookings in History <span aria-hidden="true">→</span></Link>
        </>
      )}

      <Modal
        open={Boolean(details)}
        title="Reservation details"
        className="mr-detail-modal"
        onClose={() => setDetails(null)}
      >
        {details && <ReservationDetails reservation={details} onCancel={() => openCancel(details)} />}
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        title={`Cancel ${cancelTarget?.roomCode || "reservation"}?`}
        className="mr-cancel-modal"
        onClose={() => !cancelling && setCancelTarget(null)}
      >
        <form className="mr-cancel-form" onSubmit={(event) => void submitCancellation(event)}>
          <p>This will cancel the selected booking. Please provide a reason.</p>
          <label>
            Cancellation reason
            <textarea required value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} />
          </label>
          {cancelError && <p className="mr-cancel-error" role="alert">{cancelError}</p>}
          <div className="mr-modal-actions">
            <button type="button" className="mr-secondary-button" disabled={cancelling} onClick={() => setCancelTarget(null)}>Keep booking</button>
            <button type="submit" className="mr-danger-button" disabled={!cancelReason.trim() || cancelling}>{cancelling ? "Cancelling…" : "Confirm cancellation"}</button>
          </div>
        </form>
      </Modal>
    </main>
  );
}
