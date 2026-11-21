import { createElement } from "react";
import { AlertCircle, CalendarDays, CheckCircle2, Clock3, DoorOpen, FileText, History, KeyRound, MapPin, ScanLine, Tag, Users, XCircle } from "lucide-react";
import Modal from "@/components/Modal.jsx";
import { formatTimeRange12, formatTimestamp12 } from "@/pages/user/timeFormat.js";
import "./ReservationDetailsModal.css";

const statusName = (status) => ({
  APPROVED: "Approved",
  PENDING: "Pending",
  PENDING_CANCELLATION: "Pending Cancellation",
  CHECKED_IN: "Checked In",
  CHECKED_OUT: "Checked Out",
  DONE: "Checked Out",
  NO_SHOW: "No Show",
  CANCELLED: "Cancelled",
  REJECTED: "Rejected",
})[String(status || "").toUpperCase()] || "Updated";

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

const timelineStatusClass = (status) => String(status || "").toLowerCase().replace(/_/g, "-");

const formatDate = (value) => {
  const date = new Date(`${String(value || "").slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
};

const hasStatus = (entries, status, timestamp) => entries.some((entry) =>
  String(entry.new_status || "").toUpperCase() === status &&
  (!timestamp || entry.changed_at === timestamp),
);

function Detail({ icon, label, value, className = "" }) {
  return (
    <div className={`ui-detail-tile ${className}`.trim()}>
      <span className="ui-detail-icon">{createElement(icon, { "aria-hidden": true })}</span>
      <span className="ui-detail-copy">
        <small>{label}</small>
        <strong>{value || "—"}</strong>
      </span>
    </div>
  );
}

function TimelineRemark({ entry, reservation }) {
  const status = String(entry.new_status || "").toUpperCase();
  const reason = entry.reason || entry.remarks || ({
    PENDING: "Initial reservation request",
    APPROVED: "Reservation approved",
    PENDING_CANCELLATION: "Cancellation request pending admin approval",
    CHECKED_IN: "QR check-in completed; key released",
    CHECKED_OUT: reservation.is_late_return
      ? `Key returned ${reservation.late_minutes || 0} minutes late`
      : "QR check-out completed; key returned",
    DONE: "Reservation completed",
    NO_SHOW: "Reservation marked as no show after the check-in grace period",
    CANCELLED: reservation.cancellation_reason || "Reservation cancelled",
    REJECTED: reservation.rejection_reason || reservation.remarks || "Reservation rejected",
  })[status] || "Reservation status updated";
  return <p className={`reservation-timeline-remark is-${timelineStatusClass(status)}`}>{reason}</p>;
}

export default function ReservationDetailsModal({
  open,
  reservation,
  history = [],
  loading = false,
  error = "",
  onClose,
}) {
  if (!reservation) return null;

  const status = String(reservation.status || "").toUpperCase();
  const roomCode = reservation.roomCode || reservation.room_code || `ROOM-${reservation.room_id || reservation.roomId}`;
  const roomName = reservation.roomName || reservation.room_name || `Room ${reservation.room_id || reservation.roomId}`;
  const roomLabel = reservation.room_location || reservation.location
    ? `${roomName} · ${reservation.room_location || reservation.location}`
    : roomName;
  const date = reservation.date || reservation.reservation_date;
  const start = reservation.start || String(reservation.start_time || "").slice(0, 5);
  const end = reservation.end || String(reservation.end_time || "").slice(0, 5);
  const createdAt = reservation.createdAt || reservation.created_at;
  const updatedAt = reservation.updatedAt || reservation.updated_at;
  const attendeeCount = reservation.people ?? reservation.attendee_count ?? reservation.number_of_attendees ?? reservation.attendees;
  const actualCheckin = reservation.actual_checkin_time || reservation.actualCheckinTime;
  const actualCheckout = reservation.actual_checkout_time || reservation.actualCheckoutTime;
  const noShowAt = reservation.no_show_recorded_at || reservation.noShowRecordedAt;
  const scheduledEnd = new Date(`${String(date || "").slice(0, 10)}T${String(end || "").slice(0, 5)}:00`);
  const checkoutDate = new Date(actualCheckout || 0);
  const isLateReturn = Boolean(reservation.is_late_return || reservation.is_late || Number(reservation.late_minutes) > 0);
  const isEarlyCheckout = Boolean(reservation.is_early) || (
    Boolean(actualCheckout) &&
    !Number.isNaN(scheduledEnd.getTime()) &&
    checkoutDate.getTime() < scheduledEnd.getTime()
  );
  const timingBadge = isLateReturn
    ? `Late Return · ${reservation.late_minutes || 0} min`
    : isEarlyCheckout ? "Early Check-Out" : "";

  const lifecycleEntries = [
    { history_id: "lifecycle-checkin", new_status: "CHECKED_IN", changed_at: actualCheckin },
    { history_id: "lifecycle-checkout", new_status: "CHECKED_OUT", changed_at: actualCheckout },
    { history_id: "lifecycle-no-show", new_status: "NO_SHOW", changed_at: noShowAt },
  ].filter((entry) => entry.changed_at && !hasStatus(history, entry.new_status, entry.changed_at));
  const mergedTimeline = [...history, ...lifecycleEntries]
    .sort((a, b) => new Date(a.changed_at || 0).getTime() - new Date(b.changed_at || 0).getTime());
  const timeline = loading || error
    ? history
    : mergedTimeline.length
      ? mergedTimeline
      : [{
        history_id: "current-status",
        new_status: status,
        changed_at: updatedAt || createdAt,
      }];

  return (
    <Modal
      open={open}
      title={<span className="ui-modal-title"><span className="ui-modal-title-icon"><DoorOpen aria-hidden="true" /></span>Reservation Details</span>}
      headerContent={(
        <div className="reservation-modal-meta">
          <span className="ui-badge">{roomCode}</span>
          <span className={`ui-status ${statusClass(status)}`}>{statusName(status)}</span>
          {timingBadge && (
            <span className={`ui-status ${isLateReturn ? "is-late-return" : "is-checked-out"}`}>{timingBadge}</span>
          )}
        </div>
      )}
      className="reservation-details-modal"
      onClose={onClose}
    >
      <section className="reservation-details-section ui-surface">
        <h4><FileText className="ui-section-icon" aria-hidden="true" /> Reservation details</h4>
        <div className="ui-detail-grid">
          <Detail icon={DoorOpen} label="Room" value={roomLabel} className="is-room" />
          <Detail icon={CalendarDays} label="Date" value={formatDate(date)} />
          <Detail icon={Clock3} label="Scheduled Time" value={formatTimeRange12(start, end)} />
          <Detail icon={ScanLine} label="Actual Check-In" value={actualCheckin ? formatTimestamp12(actualCheckin) : "Not checked in"} />
          <Detail icon={KeyRound} label="Actual Check-Out" value={actualCheckout ? formatTimestamp12(actualCheckout) : "Not checked out"} />
          <Detail icon={Tag} label="Purpose" value={reservation.purpose} />
          <Detail icon={History} label="Submitted" value={formatTimestamp12(createdAt)} />
          <Detail icon={History} label="Last Updated" value={formatTimestamp12(updatedAt)} />
          <Detail icon={Users} label="Attendees" value={attendeeCount ?? "—"} />
          <Detail icon={MapPin} label="Location" value={reservation.room_location || reservation.location} />
        </div>
      </section>

      <section className="reservation-timeline-section ui-surface">
        <h4><Clock3 className="ui-section-icon" aria-hidden="true" /> Status Timeline</h4>
        {loading ? <p className="reservation-timeline-message">Loading status history…</p> :
          error ? <p className="reservation-timeline-error" role="alert">{error}</p> :
            <ol className="reservation-timeline">
              {timeline.map((entry, index) => {
                const entryStatus = String(entry.new_status || "").toUpperCase();
                const StatusIcon = entryStatus === "APPROVED"
                  ? CheckCircle2
                  : entryStatus === "CHECKED_IN" ? ScanLine
                    : entryStatus === "CHECKED_OUT" || entryStatus === "DONE" ? KeyRound
                      : entryStatus === "NO_SHOW" ? AlertCircle
                        : entryStatus === "PENDING" || entryStatus === "PENDING_CANCELLATION" ? Clock3 : XCircle;
                return (
                  <li className={`is-${timelineStatusClass(entryStatus)}`} key={entry.history_id || index}>
                    <span className="reservation-timeline-node"><StatusIcon aria-hidden="true" /></span>
                    <div className="reservation-timeline-content">
                      <strong>{statusName(entryStatus)}</strong>
                      <time>{formatTimestamp12(entry.changed_at)}</time>
                      <TimelineRemark entry={entry} reservation={reservation} />
                    </div>
                  </li>
                );
              })}
            </ol>}
      </section>
      <footer className="reservation-modal-footer">
        <button type="button" className="ui-btn ui-btn-primary" onClick={onClose}>Close</button>
      </footer>
    </Modal>
  );
}
