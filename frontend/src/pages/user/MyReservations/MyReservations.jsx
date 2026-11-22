import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, Clock, FileText, MapPin, Users, XCircle } from "lucide-react";
import PageHeading from "@/components/PageHeading.jsx";
import { Bell } from "@/components/sidebar.jsx";
import QrScannerModal from "@/components/QrScannerModal.jsx";
import ReservationDetailsModal from "@/pages/user/Reservation/ReservationDetailsModal.jsx";
import CancelReservationModal from "@/pages/user/Reservation/CancelReservationModal.jsx";
import { useAuth } from "@/context/useAuth.js";
import { apiErrorMessage } from "@/services/api.js";
import { getReservationTimeline } from "@/services/historyService.js";
import { fetchReservations } from "@/services/reservationService.js";
import { formatTimeRange12 } from "@/pages/user/timeFormat.js";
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
const statusText = {
  APPROVED: "Confirmed",
  PENDING: "Pending",
  PENDING_CANCELLATION: "Pending Cancellation",
  CHECKED_IN: "Checked In",
  CHECKED_OUT: "Checked Out",
  DONE: "Checked Out",
  NO_SHOW: "No Show",
  CANCELLED: "Cancelled",
  REJECTED: "Rejected",
};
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
})[String(status || "").toUpperCase()] || "";
const formatStatus = (status) => statusText[String(status || "").toUpperCase()] || "Updated";
const startMinute = (time) => {
  const [hour, minute] = timeValue(time).split(":").map(Number);
  return hour * 60 + minute;
};
const normalizeReservation = (item) => ({
  ...item,
  id: item.reservation_id,
  roomId: item.room_id,
  roomCode: item.room_code || item.code || `ROOM-${item.room_id}`,
  roomName: item.room_name || `Room ${item.room_id}`,
  room_location: item.building || item.building_name || item.location || "",
  date: String(item.reservation_date || "").slice(0, 10),
  start: timeValue(item.start_time),
  end: timeValue(item.end_time),
  status: String(item.status || "").toUpperCase(),
  location: [
    item.building || item.building_name || item.location || "",
    item.floor != null && item.floor !== ""
      ? `Floor ${item.floor}`
      : item.floor_number != null && item.floor_number !== ""
        ? `Floor ${item.floor_number}`
        : "",
  ].filter(Boolean).join(" · ") || "Location not provided",
  people: item.attendee_count ?? item.number_of_attendees ?? item.people ?? item.attendees,
  createdAt: item.created_at,
  updatedAt: item.updated_at,
  cancellation_reason: item.cancellation_reason,
  rejection_reason: item.rejection_reason || item.remarks,
});
const parseLocalDateTime = (dateValue, timeValueInput) => {
  const [year, month, day] = String(dateValue || "").slice(0, 10).split("-").map(Number);
  const [hour, minute] = String(timeValueInput || "").slice(0, 5).split(":").map(Number);
  if (![year, month, day, hour, minute].every(Number.isFinite)) return null;
  const date = new Date(year, month - 1, day, hour, minute, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getCheckInState = (item, now) => {
  if (String(item.status || "").toUpperCase() !== "APPROVED") return { active: false, caption: "" };

  const startDateTime = parseLocalDateTime(item.date, item.start);
  const endDateTime = parseLocalDateTime(item.date, item.end);
  if (!startDateTime || !endDateTime) return { active: false, caption: "Schedule unavailable" };

  const graceValue = Number(item.checkin_grace_minutes ?? 15);
  const graceMinutes = Number.isFinite(graceValue) && graceValue >= 0 ? graceValue : 15;
  const openAt = new Date(startDateTime.getTime() - 30 * 60 * 1000);
  const graceCutoff = new Date(startDateTime.getTime() + graceMinutes * 60 * 1000);
  const cutoffAt = endDateTime > graceCutoff ? endDateTime : graceCutoff;
  const openLabel = openAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  if (now < openAt) return { active: false, caption: `Opens at ${openLabel}` };
  if (now > cutoffAt) return { active: false, caption: "Check-in window closed" };
  return { active: true, caption: "" };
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

function ReservationSkeletonCard() {
  return (
    <div className="mr-skeleton-reservation ui-surface">
      <span className="ui-skeleton mr-skeleton-date" />
      <span className="mr-skeleton-divider" />
      <div className="mr-skeleton-copy">
        <span className="ui-skeleton ui-skeleton-line is-short" />
        <span className="ui-skeleton ui-skeleton-line is-title is-medium" />
        <span className="ui-skeleton ui-skeleton-line is-medium" />
        <span className="ui-skeleton ui-skeleton-line is-short" />
        <div className="mr-skeleton-actions">
          <span className="ui-skeleton mr-skeleton-action" />
          <span className="ui-skeleton mr-skeleton-action" />
        </div>
      </div>
    </div>
  );
}

function ReservationsSkeleton() {
  return (
    <div className="mr-loading-skeleton" role="status" aria-live="polite" aria-busy="true" aria-label="Loading your schedule">
      <section className="mr-skeleton-kpis" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="mr-skeleton-kpi ui-surface" key={index}>
            <span className="ui-skeleton ui-skeleton-line is-medium" />
            <span className="ui-skeleton ui-skeleton-line is-short" />
          </div>
        ))}
      </section>
      <div className="mr-skeleton-schedule" aria-hidden="true">
        <div className="mr-skeleton-agenda">
          <div className="mr-skeleton-featured ui-surface">
            <span className="ui-skeleton ui-skeleton-line is-short" />
            <ReservationSkeletonCard />
          </div>
          <div className="mr-skeleton-panel ui-surface">
            <span className="ui-skeleton ui-skeleton-line is-medium" />
            {Array.from({ length: 2 }, (_, index) => <ReservationSkeletonCard key={index} />)}
          </div>
        </div>
        <div className="mr-skeleton-right">
          <div className="mr-skeleton-calendar ui-surface">
            <span className="ui-skeleton ui-skeleton-line is-medium" />
            <span className="ui-skeleton ui-skeleton-line is-short" />
            <span className="ui-skeleton ui-skeleton-block" />
          </div>
          <div className="mr-skeleton-count ui-surface">
            <span className="ui-skeleton ui-skeleton-line is-medium" />
            <span className="ui-skeleton ui-skeleton-line is-short" />
          </div>
        </div>
      </div>
    </div>
  );
}

function ReservationCard({ item, onDetails, onCancel, onQr, now, featured = false }) {
  const date = parseDate(item.date);
  const purpose = item.purpose || "Not specified";
  const status = String(item.status || "").toUpperCase();
  const checkInState = getCheckInState(item, now);
  const showCheckIn = featured && status === "APPROVED";
  const showCheckOut = status === "CHECKED_IN";
  const checkInDisabled = showCheckIn && !checkInState.active;

  return (
    <article className="mr-reservation-card ui-surface">
      <div className="mr-date-block">
        <span>{date.toLocaleDateString("en-US", { weekday: "short" })}</span>
        <strong>{date.toLocaleDateString("en-US", { month: "short", day: "2-digit" })}</strong>
        <span className="mr-time-range"><Clock aria-hidden="true" />{formatTimeRange12(item.start, item.end)}</span>
      </div>
      <div className="mr-card-divider" aria-hidden="true" />
      <div className="mr-card-info">
        <span className="ui-badge">{item.roomCode}</span>
        <h3 title={item.roomName}>{item.roomName}</h3>
        <div className="ui-meta-grid">
          <p className="ui-meta ui-meta-wide">
            <MapPin aria-hidden="true" />
            <span className="ui-meta-value"><strong>Location:</strong> {item.location}</span>
          </p>
          <p className="ui-meta">
            <Users aria-hidden="true" />
            <span className="ui-meta-value"><strong>Attendees:</strong> {item.people ?? "Not specified"}</span>
          </p>
          <p className="ui-meta">
            <FileText aria-hidden="true" />
            <span className="ui-meta-value" title={purpose}><strong>Purpose:</strong> {purpose}</span>
          </p>
        </div>
      </div>
      <div className="mr-card-actions">
        <span className={`ui-status ${statusClass(status)}`}>{formatStatus(status)}</span>
        <div className="mr-action-stack">
          {showCheckIn && (
            <button
              type="button"
              className={`ui-btn ui-btn-primary ui-btn-block mr-qr-button${checkInDisabled ? "" : " is-checkin-ready"}`}
              disabled={checkInDisabled}
              onClick={() => onQr(item, "checkin")}
            >
              Scan Check-In
            </button>
          )}
          {checkInDisabled && checkInState.caption && <span className="mr-qr-hint">{checkInState.caption}</span>}
          {showCheckOut && (
            <button
              type="button"
              className="ui-btn ui-btn-primary ui-btn-block mr-qr-button"
              onClick={() => onQr(item, "checkout")}
            >
              Scan Check-Out
            </button>
          )}
          <button type="button" className="ui-btn ui-btn-outline ui-btn-block" onClick={() => void onDetails(item)}>
            View Details
          </button>
          {["APPROVED", "PENDING"].includes(status) && (
            <button type="button" className="ui-btn ui-btn-danger ui-btn-block" onClick={() => onCancel(item)}>
              Cancel
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function UserReservations() {
  const { role } = useAuth();
  const browsePath = String(role || "").toLowerCase() === "faculty"
    ? "/faculty-dashboard"
    : "/userRoom";
  const agendaRef = useRef(null);
  const [now, setNow] = useState(() => new Date());
  const today = makeDateKey(now);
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
  const [qrTarget, setQrTarget] = useState(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const refreshReservations = useCallback(async () => {
    const data = await fetchReservations();
    const rows = Array.isArray(data) ? data : data.reservations || [];
    setReservations(rows.map(normalizeReservation));
  }, [setReservations]);

  useEffect(() => {
    let active = true;
    fetchReservations()
      .then((data) => {
        if (!active) return;
        const rows = Array.isArray(data) ? data : data.reservations || [];
        setReservations(rows.map(normalizeReservation));
      })
      .catch((requestError) => {
        if (active) setError(apiErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const activeReservations = useMemo(() => reservations
    .filter((item) =>
      ["APPROVED", "PENDING", "PENDING_CANCELLATION", "CHECKED_IN"].includes(item.status) &&
      item.date >= today,
    )
    .sort((a, b) => a.date.localeCompare(b.date) || startMinute(a.start) - startMinute(b.start)),
  [reservations, today]);
  const counts = useMemo(() => ({
    total: reservations.length,
    approved: reservations.filter((item) => item.status === "APPROVED").length,
    pending: reservations.filter((item) => item.status === "PENDING" || item.status === "PENDING_CANCELLATION").length,
    closed: reservations.filter((item) => ["CANCELLED", "REJECTED"].includes(item.status)).length,
  }), [reservations]);
  const nextReservation = activeReservations.find((item) => ["APPROVED", "CHECKED_IN"].includes(item.status)) || null;
  const upcomingAgendaReservations = nextReservation
    ? activeReservations.filter((item) => item.id !== nextReservation.id)
    : activeReservations;

  const bookingDays = useMemo(() => {
    const days = new Map();
    activeReservations.forEach((item) => {
      if (!days.has(item.date)) days.set(item.date, new Set());
      days.get(item.date).add(item.status);
    });
    return days;
  }, [activeReservations]);

  const agendaReservations = upcomingAgendaReservations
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
  };

  const openQr = (reservation, mode) => {
    setDetails(null);
    setQrTarget({ reservation, mode });
  };

  const handleQrCompleted = useCallback((response) => {
    const completedId = String(response.reservation_id ?? "");
    setReservations((current) => current.map((item) => String(item.id) === completedId ? {
      ...item,
      status: String(response.reservation_status || "").toUpperCase(),
      actual_checkin_time: response.actual_checkin_time || item.actual_checkin_time,
      actual_checkout_time: response.actual_checkout_time || item.actual_checkout_time,
      key_status: response.key_status || item.key_status,
      room_status: response.room_status || item.room_status,
      is_late_return: Boolean(item.is_late_return || response.is_late),
      late_minutes: response.late_minutes ?? item.late_minutes,
    } : item));
    void refreshReservations().catch(() => {});
  }, [refreshReservations, setReservations]);

  const showDetails = async (reservation) => {
    setDetails({ reservation, history: [], loading: true, error: "" });
    try {
      const data = await getReservationTimeline(reservation.id);
      setDetails({
        reservation,
        history: Array.isArray(data.history) ? data.history : [],
        loading: false,
        error: "",
      });
    } catch (requestError) {
      setDetails({
        reservation,
        history: [],
        loading: false,
        error: apiErrorMessage(requestError),
      });
    }
  };

  return (
    <main className="mr-page">
      <header className="mr-header">
        <div>
          <p className="mr-eyebrow">Active Schedule</p>
          <PageHeading className="mr-title" icon="calendar">My reservations</PageHeading>
        </div>
        <div className="mr-header-actions">
          <Bell className="user-page-bell" />
          <Link to={browsePath} className="mr-book-button"><span aria-hidden="true">+</span> Book a room</Link>
        </div>
      </header>

      {error && <div className="mr-board-error" role="alert">{error}</div>}

      {!loading && !error && (
        <section className="mr-kpis" aria-label="Reservation summary">
          <article className="mr-kpi ui-surface"><span className="mr-kpi-label"><span className="stat-icon-badge"><CalendarDays className="lucide-icon" /></span>Total bookings</span><strong>{counts.total}</strong></article>
          <article className="mr-kpi ui-surface"><span className="mr-kpi-label"><span className="stat-icon-badge"><CheckCircle2 className="lucide-icon" /></span>Approved</span><strong className="mr-tone-green">{counts.approved}</strong></article>
          <article className="mr-kpi ui-surface"><span className="mr-kpi-label"><span className="stat-icon-badge"><Clock className="lucide-icon" /></span>Pending</span><strong className="mr-tone-amber">{counts.pending}</strong></article>
          <article className="mr-kpi ui-surface"><span className="mr-kpi-label"><span className="stat-icon-badge"><XCircle className="lucide-icon" /></span>Cancelled / Rejected</span><strong className="mr-tone-red">{counts.closed}</strong></article>
        </section>
      )}

      {loading ? (
        <ReservationsSkeleton />
      ) : !error && activeReservations.length === 0 ? (
        <section className="mr-board-empty ui-surface">
          <span className="mr-empty-calendar" aria-hidden="true"><CalendarIcon /></span>
          <h2>No upcoming reservations</h2>
          <p>Your approved and pending bookings will appear here.</p>
          <Link to={browsePath} className="mr-book-button">Browse available rooms</Link>
          <Link to="/history" className="mr-history-link">View past bookings in History</Link>
        </section>
      ) : !error && (
        <>
          <div className="mr-schedule-grid">
            <section className="mr-agenda-column" ref={agendaRef}>
              {nextReservation && (
                <section className="mr-up-next-card ui-surface" aria-label="Next reservation">
                  <h2 className="mr-section-title"><CalendarIcon /> Next Reservation</h2>
                  <ReservationCard item={nextReservation} onDetails={showDetails} onCancel={openCancel} onQr={openQr} now={now} featured />
                </section>
              )}
              <div className="mr-agenda-panel ui-surface">
                <div className="mr-agenda-panel-head">
                  <h2 className="mr-section-title"><CalendarIcon /> Upcoming agenda</h2>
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
                      <ReservationCard key={item.id} item={item} onDetails={showDetails} onCancel={openCancel} onQr={openQr} now={now} />
                    ))}
                  </div>
                ) : (
                  <div className="mr-filter-empty ui-surface">
                    <h3>No bookings on this date</h3>
                    <p>Choose another date to view your active schedule.</p>
                    <button type="button" onClick={() => setSelectedDate("")}>Show all upcoming</button>
                  </div>
                )}
              </div>
            </section>

            <aside className="mr-schedule-right">
              <section className="mr-calendar-card ui-surface">
                <h2 className="mr-section-title"><CalendarIcon /> Calendar</h2>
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

              <section className="mr-count-card ui-surface">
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

      <ReservationDetailsModal
        open={Boolean(details)}
        reservation={details?.reservation}
        history={details?.history}
        loading={details?.loading}
        error={details?.error}
        onClose={() => setDetails(null)}
      />

      <QrScannerModal
        key={`${qrTarget?.reservation?.id ?? "none"}-${qrTarget?.mode ?? "checkin"}`}
        open={Boolean(qrTarget)}
        reservation={qrTarget?.reservation}
        mode={qrTarget?.mode ?? "checkin"}
        onClose={() => setQrTarget(null)}
        onCompleted={handleQrCompleted}
      />

      <CancelReservationModal
        key={cancelTarget?.id ?? cancelTarget?.reservation_id ?? "none"}
        open={Boolean(cancelTarget)}
        reservation={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onCancelled={(id, reason) => setReservations((current) => current.map((item) =>
          item.id === id ? { ...item, status: "CANCELLED", cancellation_reason: reason } : item,
        ))}
      />
    </main>
  );
}
