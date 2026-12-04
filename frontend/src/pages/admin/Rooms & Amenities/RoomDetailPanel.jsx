import { useState } from "react";
import {
  amenityLabel,
  fmtDate,
  fmtStamp,
  fmtTime,
  describeChange,
  STATUS_TEXT,
  STATUS_TONE,
} from "./roomUtils.js";
import PaginationControls from "./PaginationControls.jsx";
import { getPageCount, getPageItems, normalizePage } from "./pagination.js";

const DETAIL_PAGE_SIZE = 10;

const TABS = [
  ["overview", "Overview"],
  ["schedule", "Today's schedule"],
  ["blackouts", "Blackouts"],
  ["history", "History"],
];

export default function RoomDetailPanel({
  room,
  onEdit,
  onStatus,
  onDelete,
  onRestore,
  savingAction,
  schedule,
  blackouts,
  blackoutsLoading,
  history,
  historyLoading,
  error,
  blackoutError,
  blackoutDraft,
  onBlackoutDraftChange,
  onAddBlackout,
  onRemoveBlackout,
  onClose,
}) {
  const [tab, setTab] = useState("overview");
  const [schedulePage, setSchedulePage] = useState(1);
  const [blackoutPage, setBlackoutPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const amenities = Array.isArray(room.amenities) ? room.amenities : [];
  const blocked = room.status === "INACTIVE" || room.is_deleted;
  const schedulePageCount = getPageCount(schedule, DETAIL_PAGE_SIZE);
  const blackoutPageCount = getPageCount(blackouts, DETAIL_PAGE_SIZE);
  const historyPageCount = getPageCount(history, DETAIL_PAGE_SIZE);
  const currentSchedulePage = normalizePage(schedulePage, schedulePageCount);
  const currentBlackoutPage = normalizePage(blackoutPage, blackoutPageCount);
  const currentHistoryPage = normalizePage(historyPage, historyPageCount);
  const visibleSchedule = getPageItems(schedule, currentSchedulePage, DETAIL_PAGE_SIZE);
  const visibleBlackouts = getPageItems(blackouts, currentBlackoutPage, DETAIL_PAGE_SIZE);
  const visibleHistory = getPageItems(history, currentHistoryPage, DETAIL_PAGE_SIZE);

  return (
    <div className="rooms-detail">
      <section className="rooms-detail-actions" aria-label="Room actions">
        <div className="rooms-detail-actions-copy">
          <strong>Room actions</strong>
          <span>{room.is_deleted ? "This room is deleted" : "Manage this room"}</span>
        </div>
        <div className="rooms-detail-actions-buttons">
          {room.is_deleted ? (
            <button
              type="button"
              className="sa-dash-btn sa-dash-btn--sm"
              onClick={onRestore}
              disabled={savingAction}
            >
              Restore
            </button>
          ) : (
            <>
              <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={onEdit}>
                Edit
              </button>
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm"
                onClick={onStatus}
                disabled={savingAction}
              >
                {room.status === "ACTIVE" ? "Pause" : "Activate"}
              </button>
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger"
                onClick={onDelete}
              >
                Delete
              </button>
            </>
          )}
        </div>
      </section>
      <div className="rooms-detail-tabs" role="tablist" aria-label="Room detail sections">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            className="rooms-detail-tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
            {key === "schedule" && <span className="rooms-tab-count">{schedule.length}</span>}
            {key === "blackouts" && <span className="rooms-tab-count">{blackouts.length}</span>}
            {key === "history" && <span className="rooms-tab-count">{history.length}</span>}
          </button>
        ))}
      </div>

      <div className="rooms-detail-body">
        <p className={`rooms-detail-alert${error ? " has-error" : ""}`} role={error ? "alert" : undefined}>
          {error}
        </p>
        {tab === "overview" && (
          <div className="rooms-detail-overview">
            <div className="rooms-detail-facts">
              <div>
                <span className="rooms-fact-label">Room ID</span>
                <span className="rooms-fact-value">#{room.room_id}</span>
              </div>
              <div>
                <span className="rooms-fact-label">Type</span>
                <span className="rooms-fact-value">{room.room_type || "Uncategorized"}</span>
              </div>
              <div>
                <span className="rooms-fact-label">Location</span>
                <span className="rooms-fact-value">{room.location || "No location"}</span>
              </div>
              <div>
                <span className="rooms-fact-label">Capacity</span>
                <span className="rooms-fact-value">{room.capacity} seats</span>
              </div>
              <div>
                <span className="rooms-fact-label">Status</span>
                <span
                  className={`sa-dash-badge sa-dash-badge--${
                    room.is_deleted ? "muted" : STATUS_TONE[room.status] || "muted"
                  }`}
                >
                  {room.is_deleted ? "Deleted" : STATUS_TEXT[room.status] || room.status}
                </span>
              </div>
            </div>

            <div className="rooms-detail-block">
              <p className="room-section-title">Amenities</p>
              <div className="room-card-amenities">
                {amenities.length ? (
                  amenities.map((amenity) => (
                    <span key={amenity} className="room-amenity">{amenityLabel(amenity)}</span>
                  ))
                ) : (
                  <span className="room-amenity room-amenity--none">No amenities listed</span>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "schedule" && (
          <div className="rooms-detail-block">
            <p className="room-section-title">
              Today&rsquo;s schedule <span className="sa-dash-count-tag">{schedule.length}</span>
            </p>
            {schedule.length ? (
              <ul className="room-schedule">
                {visibleSchedule.map((booking) => (
                  <li key={booking.reservation_id}>
                    <span className="room-schedule-time">
                      {fmtTime(booking.start_time)} – {fmtTime(booking.end_time)}
                    </span>
                    <span className="room-schedule-main">
                      {`${booking.first_name ?? ""} ${booking.last_name ?? ""}`.trim() || "Unknown user"}
                      {booking.purpose ? ` · ${booking.purpose}` : ""}
                    </span>
                    <span
                      className={`sa-dash-badge sa-dash-badge--${
                        String(booking.status).toUpperCase() === "APPROVED"
                          ? "active"
                          : String(booking.status).toUpperCase() === "PENDING"
                            ? "warning"
                            : "muted"
                      }`}
                    >
                      {String(booking.status).toLowerCase()}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sa-dash-muted">No bookings for this room today.</p>
            )}
            <PaginationControls
              page={currentSchedulePage}
              pageCount={schedulePageCount}
              onPageChange={setSchedulePage}
              label="Today's schedule"
            />
          </div>
        )}

        {tab === "blackouts" && (
          <div className="rooms-detail-block">
            <p className="room-section-title">
              Maintenance blackouts <span className="sa-dash-count-tag">{blackouts.length}</span>
            </p>
            {blackoutsLoading ? (
              <p className="sa-dash-muted">Loading blackouts…</p>
            ) : blackouts.length ? (
              <ul className="room-blackouts">
                {visibleBlackouts.map((blackout) => (
                  <li key={blackout.blackout_id}>
                    <span className="room-blackout-when">
                      {fmtDate(blackout.start_date)} {fmtTime(blackout.start_time)} →{" "}
                      {fmtDate(blackout.end_date)} {fmtTime(blackout.end_time)}
                    </span>
                    <span className="sa-dash-muted">{blackout.reason}</span>
                    <button
                      type="button"
                      className="sa-dash-link"
                      onClick={() => onRemoveBlackout(blackout)}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sa-dash-muted">No upcoming blackouts.</p>
            )}
            <PaginationControls
              page={currentBlackoutPage}
              pageCount={blackoutPageCount}
              onPageChange={setBlackoutPage}
              label="Blackouts"
            />

            <p
              className={`room-inline-error${blackoutError ? " has-error" : ""}`}
              role={blackoutError ? "alert" : undefined}
            >
              {blackoutError}
            </p>

            {blocked ? (
              <p className="sa-dash-muted">
                Activate this room before scheduling a maintenance blackout.
              </p>
            ) : (
              <form className="room-blackout-form" onSubmit={onAddBlackout}>
                <div className="room-blackout-row">
                  <label>
                    Start date
                    <input
                      type="date"
                      value={blackoutDraft.start_date}
                      onChange={(event) =>
                        onBlackoutDraftChange({ ...blackoutDraft, start_date: event.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    End date
                    <input
                      type="date"
                      value={blackoutDraft.end_date}
                      onChange={(event) =>
                        onBlackoutDraftChange({ ...blackoutDraft, end_date: event.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    Start time
                    <input
                      type="time"
                      value={blackoutDraft.start_time}
                      onChange={(event) =>
                        onBlackoutDraftChange({ ...blackoutDraft, start_time: event.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    End time
                    <input
                      type="time"
                      value={blackoutDraft.end_time}
                      onChange={(event) =>
                        onBlackoutDraftChange({ ...blackoutDraft, end_time: event.target.value })
                      }
                      required
                    />
                  </label>
                </div>
                <div className="room-blackout-row">
                  <label className="room-blackout-reason">
                    Reason
                    <input
                      type="text"
                      value={blackoutDraft.reason}
                      onChange={(event) =>
                        onBlackoutDraftChange({ ...blackoutDraft, reason: event.target.value })
                      }
                      placeholder="e.g. Air-conditioning maintenance"
                      required
                    />
                  </label>
                  <button type="submit" className="sa-dash-btn sa-dash-btn--sm">
                    Add blackout
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {tab === "history" && (
          <div className="rooms-detail-block">
            <p className="room-section-title">Change history</p>
            {historyLoading ? (
              <p className="sa-dash-muted">Loading history…</p>
            ) : history.length ? (
              <ol className="room-history">
                {visibleHistory.map((entry) => (
                  <li key={entry.log_id}>
                    <span className="room-history-dot" aria-hidden="true" />
                    <strong>{describeChange(entry)}</strong>
                    <span>
                      {entry.actor_email || "System"} · {fmtStamp(entry.changed_at)}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="sa-dash-muted">No change history recorded yet.</p>
            )}
            <PaginationControls
              page={currentHistoryPage}
              pageCount={historyPageCount}
              onPageChange={setHistoryPage}
              label="History"
            />
          </div>
        )}
      </div>

      <div className="rooms-detail-foot">
        <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={onClose}>
          Collapse
        </button>
      </div>
    </div>
  );
}