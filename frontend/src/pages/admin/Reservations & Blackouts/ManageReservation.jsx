import { useEffect, useState, useCallback } from "react";
import Icon from "@/components/Icon.jsx";
import {
  approveReservation,
  fetchReservationSuggestions,
  fetchReservations,
  getHistory,
  rejectReservation,
} from "@/services/reservationService.js";
import {
  createRoomBlackout,
  deleteRoomBlackout,
  getRoomBlackouts,
} from "@/services/roomBlackoutService.js";
import { apiErrorMessage } from "@/services/api.js";
import "./managereservations.css";
import API_URL from "@/config/api.js";

const STATUS_LABELS = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Declined",
  CANCELLED: "Cancelled",
  DONE: "Completed",
};

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Declined" },
  { key: "CANCELLED", label: "Cancelled" },
  { key: "DONE", label: "Completed" },
];

const ACTIVE_STATUSES = ["PENDING", "APPROVED", "DONE"];

const todayISO = () => new Date().toLocaleDateString("en-CA");

const emptyBlackout = () => {
  const day = todayISO();
  return {
    start_date: day,
    end_date: day,
    start_time: "07:00",
    end_time: "08:00",
    reason: "",
  };
};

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
  if (value === "APPROVED" || value === "DONE") return "active";
  if (value === "PENDING") return "warning";
  if (value === "CANCELLED") return "muted";
  return "suspended";
};

function ManageReservation() {
  const [tab, setTab] = useState("reservations");
  const [requests, setRequests] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [filter, setFilter] = useState("PENDING");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [deciding, setDeciding] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsError, setSuggestionsError] = useState("");

  const [blackoutRoomId, setBlackoutRoomId] = useState("");
  const [blackouts, setBlackouts] = useState([]);
  const [blackoutLoading, setBlackoutLoading] = useState(false);
  const [blackoutError, setBlackoutError] = useState("");
  const [blackoutDraft, setBlackoutDraft] = useState(emptyBlackout());

  const fetchReservationData = useCallback(async () => {
    try {
      setError("");
      const [data, roomsResponse] = await Promise.all([
        fetchReservations(),
        fetch(`${API_URL}/rooms`, { credentials: "include" }),
      ]);

      if (!Array.isArray(data)) throw new Error("Unexpected reservation data received.");

      if (roomsResponse.ok) {
        const roomsData = await roomsResponse.json();
        setRooms(Array.isArray(roomsData) ? roomsData : (roomsData.rooms ?? []));
      }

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
          };
        }),
      );
    } catch (err) {
      setError(err.message || "Unable to load reservations.");
    } finally {
      setLoading(false);
    }
  }, []);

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

  useEffect(() => {
    if (tab !== "blackouts" || !blackoutRoomId) return;
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      setBlackoutLoading(true);
      setBlackoutError("");
      getRoomBlackouts(blackoutRoomId)
        .then((data) => {
          if (active) setBlackouts(data.blackouts || []);
        })
        .catch((err) => {
          if (active) setBlackoutError(apiErrorMessage(err));
        })
        .finally(() => {
          if (active) setBlackoutLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tab, blackoutRoomId]);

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

  const pending = requests.filter((r) => r.statusRaw === "PENDING");
  const pendingClashes = pending.filter((r) =>
    conflictsFor(r).some((other) => other.statusRaw === "APPROVED"),
  ).length;
  const todays = requests.filter((r) => r.date === todayISO() && r.statusRaw !== "CANCELLED");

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

  const addBlackout = async (event) => {
    event.preventDefault();
    if (!blackoutRoomId) return;
    try {
      setBlackoutError("");
      const data = await createRoomBlackout(blackoutRoomId, blackoutDraft);
      setBlackouts((current) => [...current, data.blackout]);
      setBlackoutDraft(emptyBlackout());
      setToast("Blackout scheduled.");
    } catch (err) {
      setBlackoutError(err.data?.error || apiErrorMessage(err));
    }
  };

  const removeBlackout = async (blackout) => {
    if (!window.confirm(`Delete blackout: ${blackout.reason}?`)) return;
    try {
      setBlackoutError("");
      await deleteRoomBlackout(blackout.blackout_id);
      setBlackouts((current) => current.filter((item) => item.blackout_id !== blackout.blackout_id));
      setToast("Blackout removed.");
    } catch (err) {
      setBlackoutError(apiErrorMessage(err));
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

  return (
    <main className="sa-dash">
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">College Administration</p>
          <h1 className="sa-dash-title">Reservations &amp; Blackouts</h1>
          <p className="sa-dash-subtitle">
            Review the booking queue and protect room schedules with blackouts.
          </p>
        </div>
        <div className="resv-header-stats">
          <span className="resv-stat">
            <strong>{pending.length}</strong>
            pending
          </span>
          <span className="resv-stat">
            <strong>{todays.length}</strong>
            today
          </span>
          <span className={`resv-stat${pendingClashes ? " resv-stat--alert" : ""}`}>
            <strong>{pendingClashes}</strong>
            clashes
          </span>
        </div>
      </header>

      <div className="resv-toolbar">
        <div className="resv-switch" role="group" aria-label="Section">
          <button
            type="button"
            className="resv-switch-btn"
            aria-pressed={tab === "reservations"}
            onClick={() => setTab("reservations")}
          >
            Reservations
          </button>
          <button
            type="button"
            className="resv-switch-btn"
            aria-pressed={tab === "blackouts"}
            onClick={() => setTab("blackouts")}
          >
            Room Blackouts
          </button>
        </div>

        {tab === "reservations" && (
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
        )}
      </div>

      {error && <p className="sa-dash-panel-error" role="alert">{error}</p>}
      {toast && (
        <p className="resv-toast" role="status">
          <span aria-hidden="true">✓</span>
          {toast}
        </p>
      )}

      {tab === "reservations" && (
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

            <aside className="resv-detail" aria-label="Reservation details">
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
        </>
      )}

      {tab === "blackouts" && (
        <section className="sa-dash-panel" aria-label="Room blackouts">
          <div className="sa-dash-panel-head">
            <h2 className="sa-dash-panel-title">Room blackouts</h2>
            <span className="sa-dash-count-tag">{blackouts.length} scheduled</span>
          </div>
          <p className="sa-dash-muted">
            Block rooms for maintenance or events. Blackouts prevent new reservations for the
            selected room and time range.
          </p>
          <div className="sa-dash-tools">
            <label className="sa-dash-field" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <span style={{ fontWeight: 600, fontSize: 13 }}>Room</span>
              <select
                className="sa-dash-input"
                style={{ width: "auto", paddingLeft: 10 }}
                value={blackoutRoomId}
                onChange={(event) => {
                  setBlackoutRoomId(event.target.value);
                  setBlackouts([]);
                }}
                aria-label="Select room"
              >
                <option value="">Select a room…</option>
                {rooms.map((room) => (
                  <option key={room.room_id} value={room.room_id}>
                    {room.room_name} · {room.location}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {blackoutError && <p className="sa-dash-panel-error" role="alert">{blackoutError}</p>}

          {!blackoutRoomId ? (
            <div className="sa-dash-empty">
              <Icon name="calendar" className="sa-dash-empty-icon" />
              <p className="sa-dash-empty-title">Select a room to manage its blackout schedule.</p>
            </div>
          ) : (
            <>
              <form className="sa-dash-form" onSubmit={addBlackout}>
                <div className="sa-dash-field-row">
                  <div className="sa-dash-field">
                    <label>Start date</label>
                    <input type="date" value={blackoutDraft.start_date} onChange={(event) => setBlackoutDraft({ ...blackoutDraft, start_date: event.target.value })} required />
                  </div>
                  <div className="sa-dash-field">
                    <label>End date</label>
                    <input type="date" value={blackoutDraft.end_date} onChange={(event) => setBlackoutDraft({ ...blackoutDraft, end_date: event.target.value })} required />
                  </div>
                  <div className="sa-dash-field">
                    <label>Start time</label>
                    <input type="time" value={blackoutDraft.start_time} onChange={(event) => setBlackoutDraft({ ...blackoutDraft, start_time: event.target.value })} required />
                  </div>
                  <div className="sa-dash-field">
                    <label>End time</label>
                    <input type="time" value={blackoutDraft.end_time} onChange={(event) => setBlackoutDraft({ ...blackoutDraft, end_time: event.target.value })} required />
                  </div>
                </div>
                <div className="sa-dash-field">
                  <label>Reason</label>
                  <input value={blackoutDraft.reason} onChange={(event) => setBlackoutDraft({ ...blackoutDraft, reason: event.target.value })} required placeholder="e.g. Air-conditioning maintenance" />
                </div>
                <div className="sa-dash-form-actions">
                  <button type="submit" className="sa-dash-btn sa-dash-btn--sm">
                    Add blackout
                  </button>
                </div>
              </form>

              <h3 className="sa-dash-subhead" style={{ marginTop: 8 }}>Scheduled blackouts</h3>
              {blackoutLoading ? (
                <p className="sa-dash-muted">Loading blackouts...</p>
              ) : blackouts.length ? (
                <ul className="resv-blackout-list">
                  {blackouts.map((blackout) => (
                    <li key={blackout.blackout_id} className="resv-blackout">
                      <span className="resv-blackout-date">
                        {blackout.start_date} {blackout.start_time} → {blackout.end_date} {blackout.end_time}
                      </span>
                      <span className="sa-dash-muted">{blackout.reason}</span>
                      <button type="button" className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger" onClick={() => removeBlackout(blackout)}>
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="sa-dash-empty">
                  <p className="sa-dash-empty-title">No blackouts scheduled.</p>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}

export default ManageReservation;
