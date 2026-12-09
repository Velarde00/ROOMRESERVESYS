import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/context/useAuth.js";
import Icon from "@/components/Icon.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import Modal from "@/components/Modal.jsx";
import QrCodeModal from "@/components/QrCodeModal.jsx";
import {
  approveReservation,
  fetchReservationSuggestions,
  fetchReservations,
  rejectReservation,
} from "@/services/reservationService.js";
import { apiErrorMessage } from "@/services/api.js";
import API_URL from "@/config/api.js";
import "@/pages/admin/AdminTablePage.css";

const PAGE_SIZE = 10;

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
  { key: "PENDING", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "CHECKED_IN", label: "Checked In" },
  { key: "CHECKED_OUT", label: "Checked Out" },
  { key: "NO_SHOW", label: "No Show" },
  { key: "REJECTED", label: "Declined" },
  { key: "CANCELLED", label: "Cancelled" },
  { key: "DONE", label: "Completed" },
  { key: "all", label: "All" },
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
  const { user } = useAuth();
  const adminCollegeId = user?.college_id ?? user?.collegeId ?? null;
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const [filter, setFilter] = useState("PENDING");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [selectedId, setSelectedId] = useState(null);
  const [deciding, setDeciding] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsError, setSuggestionsError] = useState("");
  const [qrModalReservation, setQrModalReservation] = useState(null);

  const fetchReservationData = useCallback(async () => {
    try {
      setError("");
      const data = await fetchReservations(generalOnly ? { generalOnly: true } : null);

      if (!Array.isArray(data)) throw new Error("Unexpected reservation data received.");

      const scopedData = !generalOnly && adminCollegeId != null
        ? data.filter((r) => {
            const resCollegeId = r.room_college_id ?? r.college_id ?? r.user_college_id ?? null;
            return resCollegeId != null && Number(resCollegeId) === Number(adminCollegeId);
          })
        : data;

      setRequests(
        scopedData.map((r) => {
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
      setLastUpdated(new Date());
    } catch (err) {
      setError(err.message || "Unable to load reservations.");
    } finally {
      setLoading(false);
    }
  }, [adminCollegeId, generalOnly]);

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

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const selected = selectedId ? requests.find((r) => r.id === selectedId) : null;
  const selectedConflicts = selected ? conflictsFor(selected) : [];

  const openModal = (id) => {
    setSelectedId(id);
    setRejecting(false);
    setReason("");
    setSuggestions([]);
    setSuggestionsError("");
  };

  const closeModal = () => {
    if (deciding) return;
    setSelectedId(null);
    setRejecting(false);
    setReason("");
  };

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
      setToast("Reservation declined.");
      setRefreshKey((key) => key + 1);
      await fetchReservationData();
    } catch (err) {
      setError(err.message || "Unable to decline reservation.");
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

  return (
    <main className="atp-page">
      <header className="atp-header role-page-header">
        <div className="atp-header-main role-page-header-main">
          <p className="role-page-eyebrow">College Administration</p>
          <PageHeading className="atp-title role-page-title" icon="calendar">
            {generalOnly ? "General Venue Reservations" : "Reservations"}
          </PageHeading>
          <p className="atp-subtitle">
            {generalOnly
              ? "Review booking requests for university-wide general venues, resolve schedule conflicts, and issue QR passes."
              : "Review booking requests for your college rooms, resolve schedule conflicts, and issue QR passes."}
          </p>
        </div>
        <div className="atp-header-meta role-page-header-side">
          {lastUpdated && (
            <span className="atp-updated">
              Updated {lastUpdated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </span>
          )}
        </div>
      </header>

      {error && <p className="atp-banner atp-banner--error" role="alert">{error}</p>}
      {toast && <p className="atp-banner atp-banner--success" role="status">{toast}</p>}

      <section className="atp-surface" aria-label="Reservation queue">
        <div className="atp-controls">
          <div className="atp-tabs-row">
            <div className="atp-tabs" role="group" aria-label="Filter by status">
              {STATUS_TABS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className="atp-tab"
                  aria-pressed={filter === item.key}
                  onClick={() => {
                    setFilter(item.key);
                    setPage(1);
                  }}
                >
                  {item.label}
                  <i className="atp-tab-count">{counts[item.key] ?? 0}</i>
                </button>
              ))}
            </div>
            <span className="atp-count-pill">{filtered.length} shown</span>
          </div>

          <div className="atp-filter-row">
            <div className="atp-search">
              <Icon name="search" className="atp-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search requester, school ID, room, or purpose"
                aria-label="Search reservations"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="atp-skeleton" aria-busy="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="atp-skeleton-row" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="atp-empty">
            <Icon name="calendar" className="atp-empty-icon" />
            <p className="atp-empty-title">No reservations match this filter</p>
            <p className="atp-empty-msg">
              Try switching status tabs or clearing your search query.
            </p>
          </div>
        ) : (
          <>
            <div className="atp-table-wrap">
              <table className="atp-table">
                <thead>
                  <tr>
                    <th>Requester</th>
                    <th>Room</th>
                    <th>Schedule</th>
                    <th>Attendees</th>
                    <th>Status</th>
                    <th className="atp-col-action">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((reservation) => {
                    const seriousClash =
                      reservation.statusRaw === "PENDING" &&
                      conflictsFor(reservation).some((other) => other.statusRaw === "APPROVED");
                    return (
                      <tr
                        key={reservation.id}
                        onClick={() => openModal(reservation.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            openModal(reservation.id);
                          }
                        }}
                        tabIndex={0}
                      >
                        <td>
                          <div className="atp-cell-stack">
                            <span className="atp-cell-primary">{reservation.requester}</span>
                            <span className="atp-cell-secondary">
                              {reservation.schoolId ? `ID ${reservation.schoolId}` : `Reservation #${reservation.id}`}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="atp-cell-stack">
                            <span className="atp-cell-primary">{reservation.room}</span>
                            <span className="atp-cell-secondary">
                              {reservation.roomType || reservation.location || "—"}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="atp-cell-stack">
                            <span className="atp-cell-primary">{dayLabel(reservation.date)}</span>
                            <span className="atp-cell-secondary">
                              {timeLabel(reservation.startTime)} – {timeLabel(reservation.endTime)}
                            </span>
                          </div>
                        </td>
                        <td>{reservation.attendees ?? 0} pax</td>
                        <td>
                          <div className="atp-cell-inline">
                            <span className={`atp-badge atp-badge--${badgeFor(reservation.statusRaw)}`}>
                              {reservation.status}
                            </span>
                            {seriousClash && (
                              <span className="atp-badge atp-badge--suspended">Clash</span>
                            )}
                          </div>
                        </td>
                        <td className="atp-col-action">
                          <button
                            type="button"
                            className="atp-row-btn"
                            onClick={(event) => {
                              event.stopPropagation();
                              openModal(reservation.id);
                            }}
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="atp-pager">
              <span>
                Showing <strong>{(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)}</strong> of{" "}
                <strong>{filtered.length}</strong>
              </span>
              <div className="atp-pager-controls">
                <button
                  type="button"
                  className="atp-btn atp-btn--sm atp-btn--ghost"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Previous
                </button>
                <span className="atp-pager-indicator">Page {currentPage} of {pages}</span>
                <button
                  type="button"
                  className="atp-btn atp-btn--sm atp-btn--ghost"
                  disabled={currentPage >= pages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <Modal
        open={Boolean(selected)}
        title={selected ? `Reservation #${selected.id}` : "Reservation"}
        headerContent={
          selected ? (
            <span className={`atp-badge atp-badge--${badgeFor(selected.statusRaw)}`}>
              {selected.status}
            </span>
          ) : null
        }
        onClose={closeModal}
        className="atp-modal"
        adminScope
      >
        {selected && (
          <div className="atp-modal-content">
            <p className="atp-modal-sub">
              <strong>{selected.requester}</strong>
              {selected.schoolId ? ` · School ID ${selected.schoolId}` : ""}
            </p>

            {selectedConflicts.length > 0 && (
              <div className="atp-modal-alert atp-modal-alert--danger" role="alert">
                <strong>
                  {selectedConflicts.length} overlapping booking
                  {selectedConflicts.length === 1 ? "" : "s"} for this room and time.
                </strong>
                <div className="atp-conflict-chips">
                  {selectedConflicts.map((other) => (
                    <button
                      key={other.id}
                      type="button"
                      className="atp-conflict-chip"
                      onClick={() => openModal(other.id)}
                    >
                      #{other.id} · {other.status}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <dl className="atp-facts">
              <div>
                <dt>Room</dt>
                <dd>
                  {selected.room}
                  {selected.roomType ? ` · ${selected.roomType}` : ""}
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
                  <dt>Declined</dt>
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

            <section className="atp-section">
              <p className="atp-section-title">Purpose</p>
              <p className="atp-copy-box">{selected.purpose || "No purpose provided."}</p>
            </section>

            {selected.rejectionReason && (
              <section className="atp-section">
                <p className="atp-section-title">Decline reason</p>
                <p className="atp-copy-box">{selected.rejectionReason}</p>
              </section>
            )}

            {selected.cancellationReason && (
              <section className="atp-section">
                <p className="atp-section-title">Cancellation reason</p>
                <p className="atp-copy-box">{selected.cancellationReason}</p>
              </section>
            )}

            {suggestions.length > 0 && (
              <section className="atp-section">
                <p className="atp-section-title">Alternative rooms</p>
                <ul className="atp-list">
                  {suggestions.map((suggestion) => (
                    <li key={suggestion.suggestion_id} className="atp-list-item">
                      <div className="atp-cell-stack">
                        <span className="atp-cell-primary">{suggestion.room_name}</span>
                        <span className="atp-cell-secondary">
                          {suggestion.suggested_date} · {suggestion.suggested_start_time}–{suggestion.suggested_end_time}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="atp-btn atp-btn--sm"
                        onClick={() => handleSuggest(suggestion)}
                        disabled={deciding || Boolean(suggestion.used_at)}
                      >
                        {suggestion.used_at ? "Booked" : "Book"}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {suggestionsError && <p className="atp-modal-alert">{suggestionsError}</p>}

            {selected.statusRaw === "PENDING" && rejecting ? (
              <form
                className="atp-section"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleReject(selected.id);
                }}
              >
                <label htmlFor="atp-reject-reason" className="atp-section-title">
                  Reason for declining
                </label>
                <textarea
                  id="atp-reject-reason"
                  className="atp-textarea"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  required
                  minLength={3}
                  maxLength={200}
                  placeholder="Explain why this reservation is being declined…"
                />
                <div className="atp-modal-footer">
                  <button
                    type="button"
                    className="atp-btn atp-btn--ghost"
                    onClick={() => {
                      setRejecting(false);
                      setReason("");
                    }}
                    disabled={deciding}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="atp-btn atp-btn--danger-solid"
                    disabled={deciding || reason.trim().length < 3}
                  >
                    {deciding ? "Declining…" : "Confirm decline"}
                  </button>
                </div>
              </form>
            ) : (
              <footer className="atp-modal-footer">
                <button type="button" className="atp-btn atp-btn--ghost" onClick={closeModal}>
                  Close
                </button>
                {["APPROVED", "CHECKED_IN"].includes(selected.statusRaw) && (
                  <button
                    type="button"
                    className="atp-btn"
                    onClick={() => setQrModalReservation(selected)}
                  >
                    Show / Print QR
                  </button>
                )}
                {selected.statusRaw === "PENDING" && (
                  <>
                    <button
                      type="button"
                      className="atp-btn atp-btn--danger"
                      onClick={() => setRejecting(true)}
                      disabled={deciding}
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      className="atp-btn"
                      onClick={() => handleApprove(selected.id)}
                      disabled={deciding}
                    >
                      {deciding ? "Working…" : "Approve reservation"}
                    </button>
                  </>
                )}
              </footer>
            )}
          </div>
        )}
      </Modal>

      <QrCodeModal
        open={Boolean(qrModalReservation)}
        reservation={qrModalReservation}
        onClose={() => setQrModalReservation(null)}
      />
    </main>
  );
}

export default ManageReservation;
