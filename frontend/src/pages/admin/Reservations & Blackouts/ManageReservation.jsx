import { useEffect, useState, useCallback, useRef } from "react";
import Icon from "@/components/Icon.jsx";
import QrCodeModal from "@/components/QrCodeModal.jsx";
import {
  approveReservation,
  fetchReservationSuggestions,
  fetchReservations,
  getHistory,
  rejectReservation,
} from "@/services/reservationService.js";
import { apiErrorMessage } from "@/services/api.js";
import "./managereservations.css";
import API_URL from "@/config/api.js";

const STATUS_LABELS = {
  PENDING: "Pending",
  APPROVED: "Approved",
  CHECKED_IN: "Checked In",
  CHECKED_OUT: "Checked Out",
  NO_SHOW: "No Show",
  REJECTED: "Declined",
  CANCELLED: "Cancelled",
  DONE: "Completed",
};

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "CHECKED_IN", label: "Checked In" },
  { key: "CHECKED_OUT", label: "Checked Out" },
  { key: "NO_SHOW", label: "No Show" },
  { key: "REJECTED", label: "Declined" },
  { key: "CANCELLED", label: "Cancelled" },
  { key: "DONE", label: "Completed" },
];

const ACTIVE_STATUSES = ["PENDING", "APPROVED", "CHECKED_IN", "CHECKED_OUT", "DONE"];

const todayISO = () => new Date().toLocaleDateString("en-CA");

const dayLabel = (iso) => {
  if (iso === todayISO()) return "Today";
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (iso === tomorrow.toLocaleDateString("en-CA")) return "Tomorrow";
  return new Date(`${iso}T00:00`).toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
};

const timeLabel = (value) => {
  const [hours, minutes] = String(value).split(":");
  const hour = Number(hours);
  return `${hour % 12 || 12}:${minutes} ${hour < 12 ? "AM" : "PM"}`;
};

const toHours = (value) =>
  Number(String(value).slice(0, 2)) + Number(String(value).slice(3, 5)) / 60;

const stamp = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
};

const badgeFor = (status) => {
  const value = String(status || "").toUpperCase();
  if (["APPROVED", "CHECKED_IN", "CHECKED_OUT", "DONE"].includes(value)) return "active";
  if (value === "PENDING") return "warning";
  if (value === "CANCELLED") return "muted";
  return "suspended";
};

function ManageReservation({ generalOnly = false } = {}) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [filter, setFilter] = useState("PENDING");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const detailRef = useRef(null);
  const [deciding, setDeciding] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsError, setSuggestionsError] = useState("");
  const [qrModalReservation, setQrModalReservation] = useState(null);


  const fetchReservationData = useCallback(async () => {
    try {
      setError("");
      const data = await fetchReservations(generalOnly ? { generalOnly: true } : null);

      if (!Array.isArray(data)) throw new Error("Unexpected reservation data received.");

      setRequests(
        data.map((r) => {
          const date = String(r.reservation_date).slice(0, 10);
          const startTime = String(r.start_time).slice(0, 5);
          const endTime = String(r.end_time).slice(0, 5);
          return {
            id: String(r.reservation_id),
            requester: `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() || "Unknown user",
            schoolId: r.school_id || "",
            roomId: r.room_id,
            room: r.room_name || `Room ${r.room_id}`,
            roomType: r.room_type || "",
            location: r.location || "",
            date,
            startTime,
            endTime,
            start: toHours(r.start_time),
            end: toHours(r.end_time),
            purpose: r.purpose || "",
            attendees: r.attendee_count,
            statusRaw: String(r.status || "").toUpperCase(),
            status: STATUS_LABELS[String(r.status || "").toUpperCase()] ?? r.status,
            rejectionReason: r.rejection_reason ?? "",
            cancellationReason: r.cancellation_reason ?? "",
            createdAt: r.created_at ?? null,
            approvedAt: r.approved_at ?? null,
            rejectedAt: r.rejected_at ?? null,
            cancelledAt: r.cancelled_at ?? null,
            actualCheckinTime: r.actual_checkin_time ?? null,
            actualCheckoutTime: r.actual_checkout_time ?? null,
            keyStatus: r.key_status ?? null,
            roomStatus: r.room_status ?? null,
            isLateReturn: Boolean(r.is_late_return),
            lateMinutes: r.late_minutes ?? 0,
          };
        }),
      );
    } catch (err) {
      setError(err.message || "Unable to load reservations.");
    } finally {
      setLoading(false);
    }
  }, [generalOnly]);

  useEffect(() => {
    const fetchDataAsync = async () => {
      await fetchReservationData();
    };
    fetchDataAsync();
    const intervalId = setInterval(fetchReservationData, 10000);
    return () => clearInterval(intervalId);
  }, [fetchReservationData]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    const loadHistory = async () => {
      setHistoryLoading(true);
      setHistoryError("");
      try {
        const data = await getHistory(selectedId);
        if (active) setHistory(Array.isArray(data?.history) ? data.history : []);
      } catch (err) {
        if (active) setHistoryError(apiErrorMessage(err));
      } finally {
        if (active) setHistoryLoading(false);
      }
    };
    void loadHistory();
    return () => {
      active = false;
    };
  }, [selectedId, refreshKey]);

  useEffect(() => {
    if (!selectedId || !window.matchMedia("(max-width: 700px)").matches) return;
    detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    const loadSuggestions = async () => {
      setSuggestionsError("");
      try {
        const data = await fetchReservationSuggestions(selectedId);
        if (active) setSuggestions(Array.isArray(data) ? data : []);
      } catch (err) {
        if (active) setSuggestionsError(apiErrorMessage(err));
      }
    };
    void loadSuggestions();
    return () => {
      active = false;
    };
  }, [selectedId, refreshKey]);

  const overlaps = (a, b) =>
    a.roomId === b.roomId && a.date === b.date && a.start < b.end && b.start < a.end;
  const isInactiveStatus = (status) => ["CANCELLED", "DECLINED", "REJECTED", "NO_SHOW"].includes(status);

  const conflictsFor = (reservation) => {
    if (!reservation || isInactiveStatus(reservation.statusRaw)) return [];
    return requests.filter(
      (other) =>
        other.id !== reservation.id &&
        ACTIVE_STATUSES.includes(reservation.statusRaw) &&
        ACTIVE_STATUSES.includes(other.statusRaw) &&
        !isInactiveStatus(other.statusRaw) &&
        overlaps(reservation, other),
    );
  };

  const counts = STATUS_TABS.reduce((acc, item) => {
    acc[item.key] =
      item.key === "all" ? requests.length : requests.filter((r) => r.statusRaw === item.key).length;
    return acc;
  }, {});

  const filtered = requests
    .filter((r) => filter === "all" || r.statusRaw === filter)
    .filter((r) =>
      `${r.requester} ${r.schoolId} ${r.room} ${r.purpose}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));

  const dayMap = filtered.reduce((map, reservation) => {
    const next = new Map(map);
    next.set(reservation.date, [...(next.get(reservation.date) || []), reservation]);
    return next;
  }, new Map());
  const dayGroups = [...dayMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  const selected = selectedId ? requests.find((r) => r.id === selectedId) : null;
  const selectedConflicts = selected ? conflictsFor(selected) : [];

  const handleApprove = async (id) => {
    if (deciding) return;
    setDeciding(true);
    setError("");
    try {
      await approveReservation(id);
      setToast("Reservation approved.");
      setRejecting(false);
      setRefreshKey((key) => key + 1);
      await fetchReservationData();
    } catch (err) {
      setError(err.message || "Unable to approve reservation.");
    } finally {
      setDeciding(false);
    }
  };

  const handleReject = async (id) => {
    if (deciding || reason.trim().length < 3) return;
    setDeciding(true);
    setError("");
    try {
      await rejectReservation(id, { reason: reason.trim() });
      setReason("");
      setRejecting(false);
      setToast("Reservation rejected.");
      setRefreshKey((key) => key + 1);
      await fetchReservationData();
    } catch (err) {
      setError(err.message || "Unable to reject reservation.");
    } finally {
      setDeciding(false);
    }
  };

  const handleSuggest = async (suggestion) => {
    if (deciding || !suggestion || !selected) return;
    setDeciding(true);
    setError("");
    try {
      const response = await fetch(
        `${API_URL}/reservations/${selected.id}/suggestions/${suggestion.suggestion_id}/book`,
        { method: "POST", credentials: "include" },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || data.message || "Unable to book alternative room.");
      }
      setSuggestions([]);
      setToast("Alternative room booked.");
      setRefreshKey((key) => key + 1);
      await fetchReservationData();
    } catch (err) {
      setError(err.message || "Unable to book alternative room.");
    } finally {
      setDeciding(false);
    }
  };

  const select = (id) => {
    setSelectedId(id);
    setRejecting(false);
    setReason("");
    setHistory([]);
    setHistoryError("");
    setSuggestions([]);
    setSuggestionsError("");
  };

  const returnToQueue = () => {
    setSelectedId(null);
    setRejecting(false);
    setReason("");
  };

  return (
    <main className={`sa-dash resv-page${selectedId ? " resv-page--detail" : ""}`}>
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">{generalOnly ? "University Super Admin" : "College Administration"}</p>
          <h1 className="sa-dash-title">{generalOnly ? "General Venue Reservations" : "Reservations"}</h1>
        </div>
      </header>

      <div className="resv-toolbar">
        <div className="sa-dash-search resv-search">
          <Icon name="users" className="sa-dash-search-icon" />
          <input
            type="search"
            className="sa-dash-input"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, ID, room, or purpose"
            aria-label="Search reservations"
          />
        </div>
      </div>

      {error && <p className="sa-dash-panel-error" role="alert">{error}</p>}
      {toast && (
        <p className="resv-toast" role="status">
          <span aria-hidden="true">✓</span>
          {toast}
        </p>
      )}

      <>
        <div className="resv-status-tabs" role="group" aria-label="Filter by status">
            {STATUS_TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                className="resv-status-tab"
                aria-pressed={filter === item.key}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
                <i>{counts[item.key] ?? 0}</i>
              </button>
            ))}
          </div>

          <div className="resv-layout">
            <section className="resv-queue" aria-label="Reservation queue">
              {loading ? (
                <div className="sa-dash-skeleton-wrap">
                  <div className="sa-dash-skeleton-row" />
                  <div className="sa-dash-skeleton-row" />
                  <div className="sa-dash-skeleton-row" />
                </div>
              ) : dayGroups.length === 0 ? (
                <div className="sa-dash-empty">
                  <Icon name="calendar" className="sa-dash-empty-icon" />
                  <p className="sa-dash-empty-title">Nothing here</p>
                  <p className="sa-dash-empty-msg">No reservations match this filter.</p>
                </div>
              ) : (
                dayGroups.map(([date, dayReservations]) => (
                  <div key={date} className="resv-day-group">
                    <p className="resv-day">
                      {dayLabel(date)}
                      <span>{dayReservations.length}</span>
                    </p>
                    {dayReservations.map((reservation) => {
                      const bookingDate = new Date(`${reservation.date}T00:00`);
                      const seriousClash =
                        reservation.statusRaw === "PENDING" &&
                        conflictsFor(reservation).some((other) => other.statusRaw === "APPROVED");
                      return (
                        <button
                          key={reservation.id}
                          type="button"
                          className={`resv-card${selectedId === reservation.id ? " is-selected" : ""}`}
                          aria-pressed={selectedId === reservation.id}
                          onClick={() => select(reservation.id)}
                        >
                          <span className="resv-date" aria-hidden="true">
                            <span>{bookingDate.toLocaleDateString([], { weekday: "short" })}</span>
                            <strong>{bookingDate.getDate()}</strong>
                          </span>

                          <span className="resv-card-main">
                            <span className="resv-card-top">
                              <strong>{reservation.requester}</strong>
                              <span className={`sa-dash-badge sa-dash-badge--${badgeFor(reservation.statusRaw)}`}>
                                {reservation.status}
                              </span>
                              {seriousClash && <span className="resv-clash">Clash</span>}
                            </span>
                            <span className="resv-card-sub">
                              {reservation.room}
                              {reservation.roomType ? ` · ${reservation.roomType}` : ""}
                            </span>
                            <span className="resv-card-sub">
                              {timeLabel(reservation.startTime)} – {timeLabel(reservation.endTime)}
                              {reservation.purpose ? ` · ${reservation.purpose}` : ""}
                            </span>
                          </span>

                          <span className="resv-card-side">
                            <span className="resv-card-count">
                              {reservation.attendees ?? 0} pax
                            </span>
                            <span className="resv-card-arrow" aria-hidden="true">›</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </section>

            <aside ref={detailRef} className="resv-detail" aria-label="Reservation details">
              {selectedId && (
                <button
                  type="button"
                  className="resv-mobile-back"
                  onClick={returnToQueue}
                >
                  <Icon name="chevron" className="resv-back-icon" />
                  <span>All reservations</span>
                </button>
              )}
              {!selected ? (
                <div className="sa-dash-empty resv-detail-empty">
                  <Icon name="document" className="sa-dash-empty-icon" />
                  <p className="sa-dash-empty-title">Select a reservation</p>
                  <p className="sa-dash-empty-msg">
                    Pick a request from the queue to review details, status history, and actions.
                  </p>
                </div>
              ) : (
                <>
                  <div className="resv-detail-head">
                    <div>
                      <p className="resv-detail-eyebrow">Reservation #{selected.id}</p>
                      <h2 className="resv-detail-name">{selected.requester}</h2>
                      {selected.schoolId && (
                        <p className="sa-dash-muted">School ID · {selected.schoolId}</p>
                      )}
                    </div>
                    <span className={`sa-dash-badge sa-dash-badge--${badgeFor(selected.statusRaw)}`}>
                      {selected.status}
                    </span>
                  </div>

                  {selectedConflicts.length > 0 && (
                    <div className="resv-alert resv-alert--danger">
                      <strong>
                        {selectedConflicts.length} overlapping booking
                        {selectedConflicts.length === 1 ? "" : "s"} for this room and time.
                      </strong>
                      <div className="resv-conflict-list">
                        {selectedConflicts.map((other) => (
                          <button
                            key={other.id}
                            type="button"
                            onClick={() => select(other.id)}
                          >
                            #{other.id} · {other.status}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <dl className="resv-facts">
                    <div>
                      <dt>Room</dt>
                      <dd>
                        {selected.room}
                        {selected.roomType ? <span className="sa-dash-muted"> · {selected.roomType}</span> : null}
                      </dd>
                    </div>
                    <div>
                      <dt>Date</dt>
                      <dd>{dayLabel(selected.date)}</dd>
                    </div>
                    <div>
                      <dt>Time</dt>
                      <dd>
                        {timeLabel(selected.startTime)} – {timeLabel(selected.endTime)}
                      </dd>
                    </div>
                    <div>
                      <dt>Attendees</dt>
                      <dd>{selected.attendees ?? "—"}</dd>
                    </div>
                    {stamp(selected.createdAt) && (
                      <div>
                        <dt>Submitted</dt>
                        <dd>{stamp(selected.createdAt)}</dd>
                      </div>
                    )}
                    {stamp(selected.approvedAt) && (
                      <div>
                        <dt>Approved</dt>
                        <dd>{stamp(selected.approvedAt)}</dd>
                      </div>
                    )}
                    {stamp(selected.rejectedAt) && (
                      <div>
                        <dt>Rejected</dt>
                        <dd>{stamp(selected.rejectedAt)}</dd>
                      </div>
                    )}
                    {stamp(selected.cancelledAt) && (
                      <div>
                        <dt>Cancelled</dt>
                        <dd>{stamp(selected.cancelledAt)}</dd>
                      </div>
                    )}
                    {stamp(selected.actualCheckinTime) && (
                      <div>
                        <dt>Checked in</dt>
                        <dd>{stamp(selected.actualCheckinTime)}</dd>
                      </div>
                    )}
                    {stamp(selected.actualCheckoutTime) && (
                      <div>
                        <dt>Checked out</dt>
                        <dd>
                          {stamp(selected.actualCheckoutTime)}
                          {selected.isLateReturn && selected.lateMinutes > 0
                            ? ` (${selected.lateMinutes}m late)`
                            : ""}
                        </dd>
                      </div>
                    )}
                    {selected.keyStatus && ["APPROVED", "CHECKED_IN", "CHECKED_OUT", "NO_SHOW"].includes(selected.statusRaw) && (
                      <div>
                        <dt>Key status</dt>
                        <dd>{String(selected.keyStatus).replace(/_/g, " ")}</dd>
                      </div>
                    )}
                  </dl>

                  <div className="resv-block">
                    <p className="resv-section-title">Purpose</p>
                    <p className="resv-copy">{selected.purpose || "No purpose provided."}</p>
                  </div>

                  {selected.rejectionReason && (
                    <div className="resv-block">
                      <p className="resv-section-title">Rejection reason</p>
                      <p className="resv-copy">{selected.rejectionReason}</p>
                    </div>
                  )}

                  {selected.cancellationReason && (
                    <div className="resv-block">
                      <p className="resv-section-title">Cancellation reason</p>
                      <p className="resv-copy">{selected.cancellationReason}</p>
                    </div>
                  )}

                  <div className="resv-block">
                    <p className="resv-section-title">Status history</p>
                    {historyLoading ? (
                      <p className="sa-dash-muted">Loading history…</p>
                    ) : historyError ? (
                      <p className="resv-alert">{historyError}</p>
                    ) : history.length ? (
                      <ol className="resv-timeline">
                        {history.map((entry) => (
                          <li key={entry.history_id}>
                            <span className="resv-timeline-dot" aria-hidden="true" />
                            <strong>
                              {entry.new_status
                                ? STATUS_LABELS[String(entry.new_status).toUpperCase()] ?? entry.new_status
                                : "Created"}
                            </strong>
                            <span>
                              {entry.changed_by_name || "System"} · {stamp(entry.changed_at) || ""}
                            </span>
                            {entry.reason && <span className="resv-timeline-reason">{entry.reason}</span>}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="sa-dash-muted">No status changes recorded yet.</p>
                    )}
                  </div>

                  {suggestions.length > 0 && (
                    <div className="resv-block">
                      <p className="resv-section-title">Alternative rooms</p>
                      <div className="resv-suggestions">
                        {suggestions.map((suggestion) => (
                          <div key={suggestion.suggestion_id} className="resv-suggestion">
                            <span>
                              <strong>{suggestion.room_name}</strong>
                              <span>
                                {suggestion.suggested_date} · {suggestion.suggested_start_time}–
                                {suggestion.suggested_end_time}
                              </span>
                            </span>
                            <button
                              type="button"
                              className="sa-dash-btn sa-dash-btn--sm"
                              onClick={() => handleSuggest(suggestion)}
                              disabled={deciding || Boolean(suggestion.used_at)}
                            >
                              {suggestion.used_at ? "Booked" : "Book"}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {suggestionsError && <p className="resv-alert">{suggestionsError}</p>}

                  {["APPROVED", "CHECKED_IN"].includes(selected.statusRaw) && (
                    <div className="resv-actions">
                      <button
                        type="button"
                        className="sa-dash-btn sa-dash-btn--sm"
                        onClick={() => setQrModalReservation(selected)}
                      >
                        Show / Print QR
                      </button>
                    </div>
                  )}

                  {selected.statusRaw === "PENDING" && (
                    <div className="resv-actions">
                      {!rejecting ? (
                        <>
                          <button
                            type="button"
                            className="sa-dash-btn sa-dash-btn--sm"
                            onClick={() => handleApprove(selected.id)}
                            disabled={deciding}
                          >
                            {deciding ? "Working…" : "Approve reservation"}
                          </button>
                          <button
                            type="button"
                            className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger"
                            onClick={() => setRejecting(true)}
                            disabled={deciding}
                          >
                            Decline
                          </button>
                        </>
                      ) : (
                        <form
                          className="resv-reject"
                          onSubmit={(event) => {
                            event.preventDefault();
                            handleReject(selected.id);
                          }}
                        >
                          <label htmlFor="reject-reason" className="resv-section-title">
                            Reason for declining
                          </label>
                          <textarea
                            id="reject-reason"
                            className="sa-dash-input resv-textarea"
                            value={reason}
                            onChange={(event) => setReason(event.target.value)}
                            required
                            minLength={3}
                            maxLength={200}
                            placeholder="Explain why this reservation is being declined…"
                          />
                          <div className="resv-actions">
                            <button
                              type="submit"
                              className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger"
                              disabled={deciding || reason.trim().length < 3}
                            >
                              {deciding ? "Declining…" : "Confirm decline"}
                            </button>
                            <button
                              type="button"
                              className="sa-dash-btn sa-dash-btn--sm"
                              onClick={() => {
                                setRejecting(false);
                                setReason("");
                              }}
                              disabled={deciding}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </>
              )}
            </aside>
          </div>

          <QrCodeModal
            open={Boolean(qrModalReservation)}
            reservation={qrModalReservation}
            onClose={() => setQrModalReservation(null)}
          />
      </>
    </main>
  );
}

export default ManageReservation;
