import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon.jsx";
import Modal from "@/components/Modal.jsx";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import {
  getSharedVenues,
  createSharedVenue,
  updateSharedVenue,
  updateSharedVenueStatus,
  deleteSharedVenue,
  restoreSharedVenue,
  getRoomBlackouts,
  createRoomBlackout,
  deleteRoomBlackout,
  getEntityHistory,
} from "@/services/superAdminService.js";
import { apiErrorMessage } from "@/services/api.js";
import "./SharedVenuesPage.css";

const ROOM_TYPES = ["GENERAL", "LECTURE", "LABORATORY", "SEMINAR", "CONFERENCE", "AUDITORIUM"];
const BASE_AMENITIES = [
  "PROJECTOR",
  "AIRCON",
  "WHITEBOARD",
  "SOUND_SYSTEM",
  "INTERNET",
  "MICROPHONE",
  "TV",
  "COMPUTER",
  "WHEELCHAIR_ACCESS",
  "POWER_OUTLET",
];
const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active", tone: "active" },
  { value: "MAINTENANCE", label: "Maintenance", tone: "warning" },
  { value: "INACTIVE", label: "Inactive", tone: "muted" },
];
const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name A–Z" },
  { value: "name-desc", label: "Name Z–A" },
  { value: "capacity-desc", label: "Capacity high–low" },
  { value: "capacity-asc", label: "Capacity low–high" },
  { value: "status", label: "Status" },
];
const TYPE_TONES = {
  GENERAL: "general",
  LECTURE: "lecture",
  LABORATORY: "laboratory",
  SEMINAR: "seminar",
  CONFERENCE: "conference",
  AUDITORIUM: "auditorium",
};
const EMPTY_FORM = {
  room_name: "",
  room_type: "GENERAL",
  capacity: 30,
  location: "",
  status: "ACTIVE",
  amenities: [],
};

function typeTone(type) {
  return TYPE_TONES[type] || "muted";
}

function typeLabel(type) {
  if (!type) return "General";
  return type.toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
}

function amenityLabel(amenity) {
  if (!amenity) return "";
  return amenity.toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
}

function statusLabel(status) {
  return STATUS_OPTIONS.find((option) => option.value === status)?.label || status || "Unknown";
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function formatShortDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function todayString() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function emptyBlackout() {
  const today = todayString();
  return {
    start_date: today,
    end_date: today,
    start_time: "08:00",
    end_time: "17:00",
    reason: "",
  };
}

function historyTitle(action) {
  if (action === "INSERT") return "Venue created";
  if (action === "UPDATE") return "Venue updated";
  if (action === "DELETE") return "Venue deleted";
  if (action === "RESTORE") return "Venue restored";
  return action || "Change";
}

function historyTone(action) {
  if (action === "INSERT" || action === "RESTORE") return "active";
  if (action === "DELETE") return "suspended";
  if (action === "UPDATE") return "info";
  return "muted";
}

function changedFieldNames(oldData, newData) {
  const oldObj = oldData && typeof oldData === "object" ? oldData : {};
  const newObj = newData && typeof newData === "object" ? newData : {};
  return [...new Set([...Object.keys(oldObj), ...Object.keys(newObj)])]
    .filter((key) => JSON.stringify(oldObj[key]) !== JSON.stringify(newObj[key]));
}

function buildVenueChanges(original, draft) {
  const changes = [];
  const push = (label, from, to) => {
    if (String(from ?? "") !== String(to ?? "")) {
      changes.push({ label, from: from || "—", to: to || "—" });
    }
  };
  push("Name", original.room_name, draft.room_name);
  push("Type", typeLabel(original.room_type), typeLabel(draft.room_type));
  push("Capacity", original.capacity, draft.capacity);
  push("Location", original.location, draft.location);
  push("Status", statusLabel(original.status), statusLabel(draft.status));

  const originalAmenities = [...(original.amenities || [])].sort();
  const draftAmenities = [...(draft.amenities || [])].sort();
  if (originalAmenities.join("|") !== draftAmenities.join("|")) {
    changes.push({
      label: "Amenities",
      from: originalAmenities.length ? originalAmenities.map(amenityLabel).join(", ") : "None",
      to: draftAmenities.length ? draftAmenities.map(amenityLabel).join(", ") : "None",
    });
  }
  return changes;
}

function EmptyState({ title, message, children }) {
  return (
    <div className="sa-dash-empty">
      <Icon name="room" className="sa-dash-empty-icon" />
      {title && <p className="sa-dash-empty-title">{title}</p>}
      {message && <p className="sa-dash-empty-msg">{message}</p>}
      {children}
    </div>
  );
}

function StatusBadge({ status, deleted }) {
  if (deleted) {
    return (
      <span className="sa-dash-badge sa-dash-badge--suspended">
        <span className="sv-status-dot" aria-hidden="true" />
        Deleted
      </span>
    );
  }
  const option = STATUS_OPTIONS.find((item) => item.value === status);
  return (
    <span className={`sa-dash-badge sa-dash-badge--${option?.tone || "muted"}`}>
      <span className="sv-status-dot" aria-hidden="true" />
      {option?.label || status || "Unknown"}
    </span>
  );
}

function TypeBadge({ type }) {
  return <span className={`sv-type-badge sv-type-badge--${typeTone(type)}`}>{typeLabel(type)}</span>;
}

function StatusSegmented({ value, onChange, disabled = false }) {
  return (
    <div className="sv-segmented" role="group" aria-label="Venue status">
      {STATUS_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`sv-segment sv-segment--${option.tone}`}
          aria-pressed={value === option.value}
          disabled={disabled}
          onClick={() => {
            if (value !== option.value) onChange(option.value);
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function VenueTable({ venues, onOpen, onRestore, restoreSavingId, sortBy, onSort }) {
  const maxCapacity = Math.max(1, ...venues.map((venue) => Number(venue.capacity) || 0));
  const sortIcon = (key) => {
    if (key === "name") {
      if (sortBy === "name") return "↑";
      if (sortBy === "name-desc") return "↓";
      return "";
    }
    if (key === "capacity") {
      if (sortBy === "capacity-asc") return "↑";
      if (sortBy === "capacity-desc") return "↓";
      return "";
    }
    if (key === "status") return sortBy === "status" ? "↑" : "";
    if (key === "created") {
      if (sortBy === "oldest") return "↑";
      if (sortBy === "newest") return "↓";
      return "";
    }
    return "";
  };

  return (
    <div className="sa-dash-table-wrap sv-table-wrap">
      <table className="sa-dash-table sv-table">
        <thead>
          <tr>
            <th>
              <button type="button" className="sv-sort-btn" onClick={() => onSort("name")}>
                Venue <span aria-hidden="true">{sortIcon("name")}</span>
              </button>
            </th>
            <th>Type</th>
            <th>
              <button type="button" className="sv-sort-btn" onClick={() => onSort("capacity")}>
                Capacity <span aria-hidden="true">{sortIcon("capacity")}</span>
              </button>
            </th>
            <th>Amenities</th>
            <th>
              <button type="button" className="sv-sort-btn" onClick={() => onSort("status")}>
                Status <span aria-hidden="true">{sortIcon("status")}</span>
              </button>
            </th>
            <th>
              <button type="button" className="sv-sort-btn" onClick={() => onSort("created")}>
                Added <span aria-hidden="true">{sortIcon("created")}</span>
              </button>
            </th>
            <th className="sa-dash-ta-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {venues.map((venue) => (
            <tr
              key={venue.room_id}
              className={venue.is_deleted ? "sv-row--deleted" : undefined}
              onClick={() => onOpen(venue)}
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onOpen(venue);
                }
              }}
            >
              <td>
                <div className="sv-venue-cell">
                  <span className="sa-dash-venue-name">{venue.room_name}</span>
                  <span className="sv-venue-location">{venue.location}</span>
                </div>
              </td>
              <td><TypeBadge type={venue.room_type} /></td>
              <td>
                <div className="sv-capacity">
                  <span className="sv-capacity-value">{venue.capacity}</span>
                  <span className="sv-capacity-track" aria-hidden="true">
                    <span
                      className="sv-capacity-fill"
                      style={{ width: `${Math.min(100, Math.round(((Number(venue.capacity) || 0) / maxCapacity) * 100))}%` }}
                    />
                  </span>
                </div>
              </td>
              <td>
                <div className="sa-dash-amenities">
                  {(venue.amenities || []).slice(0, 2).map((amenity) => (
                    <span key={amenity} className="sa-dash-badge sa-dash-badge--muted">{amenityLabel(amenity)}</span>
                  ))}
                  {(venue.amenities || []).length > 2 && (
                    <span className="sa-dash-badge sa-dash-badge--muted">+{venue.amenities.length - 2}</span>
                  )}
                  {(venue.amenities || []).length === 0 && <span className="sa-dash-muted">—</span>}
                </div>
              </td>
              <td><StatusBadge status={venue.status} deleted={venue.is_deleted} /></td>
              <td><span className="sv-venue-added">{formatShortDate(venue.created_at)}</span></td>
              <td className="sa-dash-ta-right">
                <div className="sa-dash-actions sv-row-actions">
                  <button
                    type="button"
                    className="sv-row-link"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen(venue);
                    }}
                  >
                    View
                  </button>
                  {venue.is_deleted && (
                    <button
                      type="button"
                      className="sv-row-restore"
                      disabled={restoreSavingId === venue.room_id}
                      onClick={(event) => {
                        event.stopPropagation();
                        onRestore(venue);
                      }}
                    >
                      {restoreSavingId === venue.room_id ? "Restoring…" : "Restore"}
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function VenueGrid({ venues, onOpen, onEdit, onDelete, onRestore, restoreSavingId }) {
  return (
    <div className="sv-venue-grid">
      {venues.map((venue) => (
        <article
          key={venue.room_id}
          className={`sv-venue-card${venue.is_deleted ? " is-deleted" : ""}`}
          onClick={() => onOpen(venue)}
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onOpen(venue);
            }
          }}
        >
          <div className="sv-venue-card-head">
            <TypeBadge type={venue.room_type} />
            <StatusBadge status={venue.status} deleted={venue.is_deleted} />
          </div>
          <h3 className="sv-venue-card-title">{venue.room_name}</h3>
          <p className="sv-venue-card-location">{venue.location}</p>
          <div className="sv-venue-card-meta">
            <span><strong>{venue.capacity}</strong> capacity</span>
            <span>{formatDate(venue.created_at)}</span>
          </div>
          <div className="sa-dash-amenities">
            {(venue.amenities || []).slice(0, 4).map((amenity) => (
              <span key={amenity} className="sa-dash-badge sa-dash-badge--muted">{amenityLabel(amenity)}</span>
            ))}
            {(venue.amenities || []).length > 4 && (
              <span className="sa-dash-badge sa-dash-badge--muted">+{venue.amenities.length - 4}</span>
            )}
            {(venue.amenities || []).length === 0 && <span className="sa-dash-muted">No amenities</span>}
          </div>
          <div className="sv-venue-card-actions">
            <button
              type="button"
              className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--ghost"
              onClick={(event) => {
                event.stopPropagation();
                onOpen(venue);
              }}
            >
              View
            </button>
            {!venue.is_deleted && (
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--ghost"
                onClick={(event) => {
                  event.stopPropagation();
                  onEdit(venue);
                }}
              >
                Edit
              </button>
            )}
            {venue.is_deleted ? (
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm"
                disabled={restoreSavingId === venue.room_id}
                onClick={(event) => {
                  event.stopPropagation();
                  onRestore(venue);
                }}
              >
                {restoreSavingId === venue.room_id ? "Restoring…" : "Restore"}
              </button>
            ) : (
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger"
                onClick={(event) => {
                  event.stopPropagation();
                  onDelete(venue);
                }}
              >
                Delete
              </button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

function VenueDetail({ venue, onEdit, onDelete, onRestore, onStatusChange, statusSaving, restoreSaving, onToast }) {
  const [tab, setTab] = useState("overview");
  const [blackouts, setBlackouts] = useState([]);
  const [blackoutsLoading, setBlackoutsLoading] = useState(true);
  const [blackoutsError, setBlackoutsError] = useState("");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [blackoutForm, setBlackoutForm] = useState(emptyBlackout);
  const [blackoutErrors, setBlackoutErrors] = useState({});
  const [blackoutSaving, setBlackoutSaving] = useState(false);
  const [deletingBlackoutId, setDeletingBlackoutId] = useState(null);

  useEffect(() => {
    let active = true;
    const run = async () => {
      setBlackoutsLoading(true);
      setHistoryLoading(true);
      setBlackoutsError("");
      setHistoryError("");
      try {
        const [blackoutData, historyData] = await Promise.all([
          getRoomBlackouts(venue.room_id),
          getEntityHistory("rooms", venue.room_id),
        ]);
        if (!active) return;
        setBlackouts(Array.isArray(blackoutData?.blackouts) ? blackoutData.blackouts : []);
        setHistory(Array.isArray(historyData?.history) ? historyData.history : []);
      } catch (err) {
        if (!active) return;
        const message = apiErrorMessage(err);
        setBlackoutsError(message);
        setHistoryError(message);
      } finally {
        if (active) {
          setBlackoutsLoading(false);
          setHistoryLoading(false);
        }
      }
    };
    run();
    return () => {
      active = false;
    };
  }, [venue.room_id]);

  const validateBlackout = () => {
    const errors = {};
    if (!blackoutForm.start_date) errors.start_date = "Start date is required.";
    if (!blackoutForm.end_date) errors.end_date = "End date is required.";
    if (blackoutForm.start_date && blackoutForm.end_date && blackoutForm.end_date < blackoutForm.start_date) {
      errors.end_date = "End date must be on or after start date.";
    }
    if (!blackoutForm.start_time) errors.start_time = "Start time is required.";
    if (!blackoutForm.end_time) errors.end_time = "End time is required.";
    if (
      blackoutForm.start_date
      && blackoutForm.end_date
      && blackoutForm.start_date === blackoutForm.end_date
      && blackoutForm.start_time
      && blackoutForm.end_time
      && blackoutForm.start_time >= blackoutForm.end_time
    ) {
      errors.end_time = "End time must be later than start time.";
    }
    if (!blackoutForm.reason.trim()) errors.reason = "Reason is required.";
    return errors;
  };

  const handleAddBlackout = async (event) => {
    event.preventDefault();
    const nextErrors = validateBlackout();
    setBlackoutErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setBlackoutSaving(true);
    try {
      const data = await createRoomBlackout(venue.room_id, {
        ...blackoutForm,
        reason: blackoutForm.reason.trim(),
      });
      const created = { ...data.blackout, created_by_name: "You" };
      setBlackouts((prev) => [...prev, created].sort((a, b) => (
        `${a.start_date} ${a.start_time}`.localeCompare(`${b.start_date} ${b.start_time}`)
      )));
      setBlackoutForm((prev) => ({
        ...emptyBlackout(),
        start_date: prev.start_date,
        end_date: prev.end_date,
      }));
      onToast({ tone: "success", message: "Blackout scheduled." });
    } catch (err) {
      setBlackoutErrors({ submit: apiErrorMessage(err) });
    } finally {
      setBlackoutSaving(false);
    }
  };

  const handleDeleteBlackout = async (blackout) => {
    if (deletingBlackoutId) return;
    setDeletingBlackoutId(blackout.blackout_id);
    setBlackoutErrors({});
    try {
      await deleteRoomBlackout(blackout.blackout_id);
      setBlackouts((prev) => prev.filter((item) => item.blackout_id !== blackout.blackout_id));
      onToast({ tone: "success", message: "Blackout removed." });
    } catch (err) {
      setBlackoutErrors({ submit: apiErrorMessage(err) });
    } finally {
      setDeletingBlackoutId(null);
    }
  };

  return (
    <div className="sv-detail">
      <div className="sv-detail-top">
        <TypeBadge type={venue.room_type} />
        <StatusBadge status={venue.status} deleted={venue.is_deleted} />
        <span className="sv-detail-id">Venue #{venue.room_id}</span>
      </div>

      <div className="sv-tabs" role="tablist" aria-label="Venue details">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "overview"}
          className={tab === "overview" ? "is-active" : undefined}
          onClick={() => setTab("overview")}
        >
          Overview
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "blackouts"}
          className={tab === "blackouts" ? "is-active" : undefined}
          onClick={() => setTab("blackouts")}
        >
          Blackouts
          {blackouts.length > 0 && <span className="sv-tab-count">{blackouts.length}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "history"}
          className={tab === "history" ? "is-active" : undefined}
          onClick={() => setTab("history")}
        >
          History
        </button>
      </div>

      {tab === "overview" && (
        <div className="sv-tab-panel">
          <dl className="sv-detail-grid">
            <div className="sv-detail-item"><dt>Venue name</dt><dd>{venue.room_name}</dd></div>
            <div className="sv-detail-item"><dt>Type</dt><dd>{typeLabel(venue.room_type)}</dd></div>
            <div className="sv-detail-item"><dt>Capacity</dt><dd>{venue.capacity}</dd></div>
            <div className="sv-detail-item"><dt>Location</dt><dd>{venue.location}</dd></div>
            <div className="sv-detail-item"><dt>Status</dt><dd>{venue.is_deleted ? "Deleted" : statusLabel(venue.status)}</dd></div>
            <div className="sv-detail-item"><dt>Added</dt><dd>{formatDate(venue.created_at)}</dd></div>
            <div className="sv-detail-item"><dt>Scope</dt><dd>University-wide</dd></div>
            <div className="sv-detail-item"><dt>Record</dt><dd>{venue.is_deleted ? "Soft-deleted" : "Active"}</dd></div>
          </dl>

          <section className="sv-detail-section">
            <h4>Amenities</h4>
            {(venue.amenities || []).length > 0 ? (
              <div className="sa-dash-amenities">
                {venue.amenities.map((amenity) => (
                  <span key={amenity} className="sa-dash-badge sa-dash-badge--muted">{amenityLabel(amenity)}</span>
                ))}
              </div>
            ) : (
              <p className="sa-dash-muted">No amenities recorded.</p>
            )}
          </section>

          {!venue.is_deleted && (
            <section className="sv-detail-section">
              <h4>Status</h4>
              <StatusSegmented
                value={venue.status}
                onChange={(status) => onStatusChange(venue, status)}
                disabled={statusSaving}
              />
            </section>
          )}

          <div className="sv-detail-actions">
            {!venue.is_deleted ? (
              <>
                <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={() => onEdit(venue)}>
                  Edit venue
                </button>
                <button type="button" className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger" onClick={() => onDelete(venue)}>
                  Delete
                </button>
              </>
            ) : (
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm"
                disabled={restoreSaving}
                onClick={() => onRestore(venue)}
              >
                {restoreSaving ? "Restoring…" : "Restore venue"}
              </button>
            )}
          </div>
        </div>
      )}

      {tab === "blackouts" && (
        <div className="sv-tab-panel">
          {blackoutsLoading ? (
            <p className="sa-dash-muted">Loading blackout schedules…</p>
          ) : blackoutsError ? (
            <p className="sa-dash-form-alert" role="alert">{blackoutsError}</p>
          ) : blackouts.length === 0 ? (
            <p className="sa-dash-muted">No blackout schedules for this venue.</p>
          ) : (
            <div className="sv-blackout-list">
              {blackouts.map((blackout) => (
                <div key={blackout.blackout_id} className="sv-blackout-item">
                  <div className="sv-blackout-main">
                    <div className="sv-blackout-dates">
                      <strong>{formatDate(blackout.start_date)}</strong>
                      <span aria-hidden="true">→</span>
                      <strong>{formatDate(blackout.end_date)}</strong>
                    </div>
                    <div className="sv-blackout-meta">
                      <span>{blackout.start_time}–{blackout.end_time}</span>
                      {blackout.created_by_name && <span>by {blackout.created_by_name}</span>}
                    </div>
                    <p className="sv-blackout-reason">{blackout.reason}</p>
                  </div>
                  <button
                    type="button"
                    className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger"
                    disabled={deletingBlackoutId === blackout.blackout_id}
                    onClick={() => handleDeleteBlackout(blackout)}
                  >
                    {deletingBlackoutId === blackout.blackout_id ? "Removing…" : "Remove"}
                  </button>
                </div>
              ))}
            </div>
          )}

          {venue.is_deleted ? (
            <p className="sa-dash-muted">Restore this venue before scheduling blackouts.</p>
          ) : venue.status === "INACTIVE" ? (
            <p className="sa-dash-muted">Set this venue to Active or Maintenance before scheduling blackouts.</p>
          ) : (
            <form className="sv-blackout-form" onSubmit={handleAddBlackout} noValidate>
              <div className="sv-blackout-form-head">
                <h4>Schedule a blackout</h4>
                <span className="sa-dash-muted">Block this venue for maintenance or events.</span>
              </div>

              {blackoutErrors.submit && (
                <div className="sa-dash-form-alert" role="alert">{blackoutErrors.submit}</div>
              )}

              <div className="sa-dash-field-row">
                <div className="sa-dash-field">
                  <label htmlFor="bo-start-date">Start date <span aria-hidden="true">*</span></label>
                  <input
                    id="bo-start-date"
                    type="date"
                    value={blackoutForm.start_date}
                    onChange={(event) => setBlackoutForm((prev) => ({ ...prev, start_date: event.target.value }))}
                    aria-invalid={Boolean(blackoutErrors.start_date)}
                    disabled={blackoutSaving}
                  />
                  {blackoutErrors.start_date && <p className="sa-dash-field-error">{blackoutErrors.start_date}</p>}
                </div>
                <div className="sa-dash-field">
                  <label htmlFor="bo-end-date">End date <span aria-hidden="true">*</span></label>
                  <input
                    id="bo-end-date"
                    type="date"
                    value={blackoutForm.end_date}
                    onChange={(event) => setBlackoutForm((prev) => ({ ...prev, end_date: event.target.value }))}
                    aria-invalid={Boolean(blackoutErrors.end_date)}
                    disabled={blackoutSaving}
                  />
                  {blackoutErrors.end_date && <p className="sa-dash-field-error">{blackoutErrors.end_date}</p>}
                </div>
              </div>

              <div className="sa-dash-field-row">
                <div className="sa-dash-field">
                  <label htmlFor="bo-start-time">Start time <span aria-hidden="true">*</span></label>
                  <input
                    id="bo-start-time"
                    type="time"
                    value={blackoutForm.start_time}
                    onChange={(event) => setBlackoutForm((prev) => ({ ...prev, start_time: event.target.value }))}
                    aria-invalid={Boolean(blackoutErrors.start_time)}
                    disabled={blackoutSaving}
                  />
                  {blackoutErrors.start_time && <p className="sa-dash-field-error">{blackoutErrors.start_time}</p>}
                </div>
                <div className="sa-dash-field">
                  <label htmlFor="bo-end-time">End time <span aria-hidden="true">*</span></label>
                  <input
                    id="bo-end-time"
                    type="time"
                    value={blackoutForm.end_time}
                    onChange={(event) => setBlackoutForm((prev) => ({ ...prev, end_time: event.target.value }))}
                    aria-invalid={Boolean(blackoutErrors.end_time)}
                    disabled={blackoutSaving}
                  />
                  {blackoutErrors.end_time && <p className="sa-dash-field-error">{blackoutErrors.end_time}</p>}
                </div>
              </div>

              <div className="sa-dash-field">
                <label htmlFor="bo-reason">Reason <span aria-hidden="true">*</span></label>
                <input
                  id="bo-reason"
                  type="text"
                  maxLength={100}
                  placeholder="e.g. Annual maintenance"
                  value={blackoutForm.reason}
                  onChange={(event) => setBlackoutForm((prev) => ({ ...prev, reason: event.target.value }))}
                  aria-invalid={Boolean(blackoutErrors.reason)}
                  disabled={blackoutSaving}
                />
                {blackoutErrors.reason && <p className="sa-dash-field-error">{blackoutErrors.reason}</p>}
              </div>

              <div className="sv-form-actions">
                <button type="submit" className="sa-dash-btn sa-dash-btn--sm" disabled={blackoutSaving}>
                  {blackoutSaving ? "Scheduling…" : "Schedule blackout"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === "history" && (
        <div className="sv-tab-panel">
          {historyLoading ? (
            <p className="sa-dash-muted">Loading change history…</p>
          ) : historyError ? (
            <p className="sa-dash-form-alert" role="alert">{historyError}</p>
          ) : history.length === 0 ? (
            <p className="sa-dash-muted">No change history recorded for this venue.</p>
          ) : (
            <div className="sv-timeline">
              {history.map((log) => {
                const fields = log.action === "UPDATE" ? changedFieldNames(log.old_data, log.new_data) : [];
                const actor = [log.actor_first_name, log.actor_last_name].filter(Boolean).join(" ")
                  || (log.changed_by ? `User #${log.changed_by}` : "System");
                return (
                  <div key={log.log_id} className="sv-timeline-item">
                    <span
                      className={`sv-timeline-dot sv-timeline-dot--${historyTone(log.action)}`}
                      aria-hidden="true"
                    />
                    <div className="sv-timeline-body">
                      <div className="sv-timeline-head">
                        <strong>{historyTitle(log.action)}</strong>
                        <span>{formatDateTime(log.changed_at)}</span>
                      </div>
                      <div className="sv-timeline-meta">
                        <span>{actor}</span>
                        {log.actor_email && <span>{log.actor_email}</span>}
                        {log.ip_address && <span>{log.ip_address}</span>}
                      </div>
                      {fields.length > 0 && (
                        <div className="sv-timeline-fields">
                          {fields.slice(0, 5).map((field) => (
                            <span key={field} className="sv-timeline-field">{field}</span>
                          ))}
                          {fields.length > 5 && (
                            <span className="sv-timeline-field">+{fields.length - 5}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function SharedVenuesPage() {
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const loadRequestId = useRef(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [amenityFilters, setAmenityFilters] = useState([]);
  const [sortBy, setSortBy] = useState("newest");
  const [viewMode, setViewMode] = useState(() => (
    typeof window !== "undefined" && window.innerWidth <= 760 ? "grid" : "table"
  ));
  const [showDeleted, setShowDeleted] = useState(false);

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingVenue, setEditingVenue] = useState(null);
  const [formValues, setFormValues] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formSaving, setFormSaving] = useState(false);
  const [pendingSave, setPendingSave] = useState(null);
  const [saveError, setSaveError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteSaving, setDeleteSaving] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [detailVenueId, setDetailVenueId] = useState(null);
  const [statusSaving, setStatusSaving] = useState(false);
  const [pendingStatus, setPendingStatus] = useState(null);
  const [restoreSavingId, setRestoreSavingId] = useState(null);
  const [toast, setToast] = useState(null);

  const loadData = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setError("");
    try {
      const data = await getSharedVenues(showDeleted ? { include_deleted: "true" } : {});
      if (requestId !== loadRequestId.current) return;
      setVenues(Array.isArray(data) ? data : []);
      setLastUpdated(new Date());
    } catch (err) {
      if (requestId !== loadRequestId.current) return;
      setError(apiErrorMessage(err));
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, [showDeleted]);

  useEffect(() => {
    const run = async () => { await loadData(); };
    run();
  }, [loadData]);

  useEffect(() => {
    if (!toast) return undefined;
    const timeoutId = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timeoutId);
  }, [toast]);

  const liveVenues = useMemo(() => venues.filter((venue) => !venue.is_deleted), [venues]);
  const deletedCount = venues.length - liveVenues.length;

  const stats = useMemo(() => {
    const active = liveVenues.filter((venue) => venue.status === "ACTIVE");
    const maintenance = liveVenues.filter((venue) => venue.status === "MAINTENANCE");
    const inactive = liveVenues.filter((venue) => venue.status === "INACTIVE");
    const totalCapacity = active.reduce((sum, venue) => sum + (Number(venue.capacity) || 0), 0);
    const amenities = new Set();
    liveVenues.forEach((venue) => (venue.amenities || []).forEach((amenity) => amenities.add(amenity)));
    return {
      total: liveVenues.length,
      active: active.length,
      maintenance: maintenance.length,
      inactive: inactive.length,
      totalCapacity,
      amenities: amenities.size,
    };
  }, [liveVenues]);

  const typeCounts = useMemo(() => {
    const counts = {};
    liveVenues.forEach((venue) => {
      const type = venue.room_type || "GENERAL";
      counts[type] = (counts[type] || 0) + 1;
    });
    return counts;
  }, [liveVenues]);

  const amenityCounts = useMemo(() => {
    const counts = {};
    liveVenues.forEach((venue) => (venue.amenities || []).forEach((amenity) => {
      counts[amenity] = (counts[amenity] || 0) + 1;
    }));
    return counts;
  }, [liveVenues]);

  const typeFilterOptions = useMemo(
    () => Object.keys(typeCounts).sort((a, b) => typeCounts[b] - typeCounts[a] || a.localeCompare(b)),
    [typeCounts],
  );
  const amenityFilterOptions = useMemo(
    () => Object.keys(amenityCounts).sort((a, b) => amenityCounts[b] - amenityCounts[a] || a.localeCompare(b)),
    [amenityCounts],
  );
  const formTypeOptions = useMemo(
    () => [...new Set([...ROOM_TYPES, ...Object.keys(typeCounts)])],
    [typeCounts],
  );
  const formAmenityOptions = useMemo(
    () => [...new Set([...BASE_AMENITIES, ...Object.keys(amenityCounts)])].sort((a, b) => a.localeCompare(b)),
    [amenityCounts],
  );

  const filteredVenues = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = venues.filter((venue) => {
      if (!showDeleted && venue.is_deleted) return false;
      if (statusFilter === "deleted") {
        if (!venue.is_deleted) return false;
      } else if (statusFilter !== "all" && venue.status !== statusFilter) {
        return false;
      }
      if (typeFilter !== "all" && (venue.room_type || "GENERAL") !== typeFilter) return false;
      if (amenityFilters.length && !amenityFilters.every((amenity) => (venue.amenities || []).includes(amenity))) {
        return false;
      }
      if (query) {
        const haystack = [venue.room_name, venue.location, venue.room_type, ...(venue.amenities || [])]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (Boolean(a.is_deleted) !== Boolean(b.is_deleted)) return a.is_deleted ? 1 : -1;
      switch (sortBy) {
        case "name":
          return (a.room_name || "").localeCompare(b.room_name || "");
        case "name-desc":
          return (b.room_name || "").localeCompare(a.room_name || "");
        case "capacity-desc":
          return (Number(b.capacity) || 0) - (Number(a.capacity) || 0);
        case "capacity-asc":
          return (Number(a.capacity) || 0) - (Number(b.capacity) || 0);
        case "status":
          return (a.status || "").localeCompare(b.status || "");
        case "newest":
          return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
            || (Number(b.room_id) || 0) - (Number(a.room_id) || 0);
        case "oldest":
          return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
            || (Number(a.room_id) || 0) - (Number(b.room_id) || 0);
        default:
          return 0;
      }
    });
  }, [venues, showDeleted, statusFilter, typeFilter, amenityFilters, searchQuery, sortBy]);

  const detailVenue = venues.find((venue) => venue.room_id === detailVenueId) || null;
  const hasActiveFilters = Boolean(searchQuery.trim()) || statusFilter !== "all" || typeFilter !== "all" || amenityFilters.length > 0;

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setTypeFilter("all");
    setAmenityFilters([]);
    setSortBy("newest");
  };

  const handleSort = (key) => {
    if (key === "name") {
      setSortBy((prev) => (prev === "name" ? "name-desc" : "name"));
    } else if (key === "capacity") {
      setSortBy((prev) => (prev === "capacity-desc" ? "capacity-asc" : "capacity-desc"));
    } else if (key === "status") {
      setSortBy("status");
    } else if (key === "created") {
      setSortBy((prev) => (prev === "newest" ? "oldest" : "newest"));
    }
  };

  const toggleAmenityFilter = (amenity) => {
    setAmenityFilters((prev) => prev.includes(amenity)
      ? prev.filter((item) => item !== amenity)
      : [...prev, amenity]);
  };

  const toggleDeleted = () => {
    const next = !showDeleted;
    setShowDeleted(next);
    if (!next && statusFilter === "deleted") setStatusFilter("all");
  };

  const openAddForm = () => {
    setEditingVenue(null);
    setFormValues(EMPTY_FORM);
    setFormErrors({});
    setShowFormModal(true);
  };

  const openEditForm = (venue) => {
    setEditingVenue(venue);
    setFormValues({
      room_name: venue.room_name || "",
      room_type: venue.room_type || "GENERAL",
      capacity: venue.capacity ?? "",
      location: venue.location || "",
      status: venue.status || "ACTIVE",
      amenities: venue.amenities || [],
    });
    setFormErrors({});
    setShowFormModal(true);
  };

  const closeForm = () => {
    if (formSaving) return;
    setShowFormModal(false);
    setEditingVenue(null);
    setFormErrors({});
  };

  const toggleFormAmenity = (amenity) => {
    setFormValues((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter((item) => item !== amenity)
        : [...prev.amenities, amenity],
    }));
  };

  const validateForm = () => {
    const errors = {};
    const name = formValues.room_name.trim();
    const location = formValues.location.trim();
    const capacity = Number(formValues.capacity);

    if (!name) errors.room_name = "Venue name is required.";
    else if (name.length > 100) errors.room_name = "Venue name must be 100 characters or fewer.";

    if (!location) errors.location = "Location is required.";
    else if (location.length > 100) errors.location = "Location must be 100 characters or fewer.";

    if (!Number.isSafeInteger(capacity) || capacity <= 0) {
      errors.capacity = "Capacity must be a positive whole number.";
    }

    return errors;
  };

  const createVenue = async (payload) => {
    setFormSaving(true);
    try {
      const created = await createSharedVenue(payload);
      const newVenue = { ...created, created_at: created.created_at || new Date().toISOString() };
      setVenues((prev) => [newVenue, ...prev]);
      setToast({ tone: "success", message: `${newVenue.room_name} added.` });
      setShowFormModal(false);
      setEditingVenue(null);
    } catch (err) {
      setFormErrors({ submit: apiErrorMessage(err) });
    } finally {
      setFormSaving(false);
    }
  };

  const handleFormSubmit = (event) => {
    event?.preventDefault();
    const nextErrors = validateForm();
    setFormErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const payload = {
      room_name: formValues.room_name.trim(),
      room_type: formValues.room_type,
      capacity: Number(formValues.capacity),
      location: formValues.location.trim(),
      status: formValues.status,
      amenities: formValues.amenities,
    };

    if (editingVenue) {
      const changes = buildVenueChanges(editingVenue, payload);
      if (changes.length === 0) {
        setToast({ tone: "success", message: "No changes to save." });
        setShowFormModal(false);
        setEditingVenue(null);
        return;
      }
      setSaveError("");
      setPendingSave({ venue: editingVenue, payload, changes });
      return;
    }

    void createVenue(payload);
  };

  const confirmSave = async () => {
    if (!pendingSave) return;
    setFormSaving(true);
    setSaveError("");
    try {
      const updated = await updateSharedVenue(pendingSave.venue.room_id, pendingSave.payload);
      setVenues((prev) => prev.map((venue) => (
        venue.room_id === pendingSave.venue.room_id ? { ...venue, ...updated } : venue
      )));
      setToast({ tone: "success", message: `${pendingSave.payload.room_name} updated.` });
      setPendingSave(null);
      setShowFormModal(false);
      setEditingVenue(null);
    } catch (err) {
      setSaveError(apiErrorMessage(err));
    } finally {
      setFormSaving(false);
    }
  };

  const closeSaveConfirm = () => {
    if (formSaving) return;
    setPendingSave(null);
    setSaveError("");
  };

  const openDelete = (venue) => {
    setDetailVenueId(null);
    setDeleteTarget(venue);
    setDeleteError("");
  };

  const closeDelete = () => {
    if (deleteSaving) return;
    setDeleteTarget(null);
    setDeleteError("");
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteSaving(true);
    setDeleteError("");
    try {
      await deleteSharedVenue(deleteTarget.room_id);
      setVenues((prev) => (showDeleted
        ? prev.map((venue) => (venue.room_id === deleteTarget.room_id
          ? { ...venue, is_deleted: true, status: "INACTIVE" }
          : venue))
        : prev.filter((venue) => venue.room_id !== deleteTarget.room_id)));
      setToast({ tone: "success", message: `${deleteTarget.room_name} deleted.` });
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(apiErrorMessage(err));
    } finally {
      setDeleteSaving(false);
    }
  };

  const handleRestore = async (venue) => {
    if (restoreSavingId) return;
    setRestoreSavingId(venue.room_id);
    try {
      await restoreSharedVenue(venue.room_id);
      setVenues((prev) => prev.map((item) => (item.room_id === venue.room_id
        ? { ...item, is_deleted: false }
        : item)));
      setToast({
        tone: "success",
        message: `${venue.room_name} restored. Set its status when it is ready.`,
      });
    } catch (err) {
      setToast({ tone: "error", message: apiErrorMessage(err) });
    } finally {
      setRestoreSavingId(null);
    }
  };

  const applyStatusChange = async (venue, status) => {
    if (!venue || venue.status === status || statusSaving) return false;
    setStatusSaving(true);
    try {
      await updateSharedVenueStatus(venue.room_id, status);
      setVenues((prev) => prev.map((item) => (item.room_id === venue.room_id
        ? { ...item, status }
        : item)));
      setToast({ tone: "success", message: `${venue.room_name} marked ${statusLabel(status).toLowerCase()}.` });
      return true;
    } catch (err) {
      setToast({ tone: "error", message: apiErrorMessage(err) });
      return false;
    } finally {
      setStatusSaving(false);
    }
  };

  const confirmStatusChange = async () => {
    if (!pendingStatus) return;
    const changed = await applyStatusChange(pendingStatus.venue, pendingStatus.status);
    if (changed) setPendingStatus(null);
  };

  const openDetail = (venue) => setDetailVenueId(venue.room_id);
  const closeDetail = () => setDetailVenueId(null);

  const openEditFromDetail = (venue) => {
    setDetailVenueId(null);
    openEditForm(venue);
  };

  const openDeleteFromDetail = (venue) => {
    setDetailVenueId(null);
    openDelete(venue);
  };

  return (
    <main className="sa-dash">
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">Super Admin</p>
          <h1 className="sa-dash-title">Shared University Venues</h1>
          <p className="sa-dash-subtitle">
            Manage university-wide shared venues such as the auditorium, gymnasium, and central library AVR.
          </p>
        </div>
        <div className="sa-dash-header-side">
          {lastUpdated && (
            <span className="sa-dash-updated">
              Updated {lastUpdated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </span>
          )}
          <div className="sv-header-actions">
            <button type="button" className="sa-dash-btn" onClick={openAddForm} disabled={loading}>
              Add shared venue
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="sa-dash-error-shell">
          <EmptyState title="Shared venues unavailable" message={error} />
          <button type="button" className="sa-dash-btn" onClick={loadData}>Retry</button>
        </div>
      )}

      {!error && (
        <>
          <section className="sa-dash-kpis" aria-label="Venue summary">
            <div className="sa-dash-kpi">
              <span className="sa-dash-kpi-label">Total venues</span>
              <span className="sa-dash-kpi-value">{loading ? "—" : stats.total}</span>
              <span className="sa-dash-kpi-sub">
                University-wide{deletedCount > 0 ? ` · ${deletedCount} deleted` : ""}
              </span>
            </div>
            <div className="sa-dash-kpi">
              <span className="sa-dash-kpi-label">Active</span>
              <span className="sa-dash-kpi-value">{loading ? "—" : stats.active}</span>
              <span className="sa-dash-kpi-sub">{stats.maintenance} maintenance · {stats.inactive} inactive</span>
            </div>
            <div className="sa-dash-kpi">
              <span className="sa-dash-kpi-label">Total capacity</span>
              <span className="sa-dash-kpi-value">{loading ? "—" : stats.totalCapacity.toLocaleString()}</span>
              <span className="sa-dash-kpi-sub">Seats across active venues</span>
            </div>
            <div className="sa-dash-kpi">
              <span className="sa-dash-kpi-label">Amenities</span>
              <span className="sa-dash-kpi-value">{loading ? "—" : stats.amenities}</span>
              <span className="sa-dash-kpi-sub">Distinct amenities offered</span>
            </div>
          </section>

          <section className="sa-dash-panel sv-directory" aria-label="Shared venues">
            <div className="sa-dash-panel-head sv-panel-head">
              <div className="sa-dash-panel-title-wrap">
                <h2 className="sa-dash-panel-title">Venue directory</h2>
                <span className="sa-dash-count-tag">{filteredVenues.length} of {venues.length}</span>
                {showDeleted && <span className="sa-dash-badge sa-dash-badge--warning">Deleted included</span>}
                {hasActiveFilters && (
                  <button type="button" className="sa-dash-link" onClick={clearFilters}>
                    Clear filters
                  </button>
                )}
              </div>
              <div className="sv-view-toggle" role="group" aria-label="View mode">
                <button
                  type="button"
                  aria-pressed={viewMode === "table"}
                  onClick={() => setViewMode("table")}
                >
                  Table
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "grid"}
                  onClick={() => setViewMode("grid")}
                >
                  Grid
                </button>
              </div>
            </div>

            <div className="sv-toolbar">
              <div className="sa-dash-search">
                <svg className="sa-dash-search-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  className="sa-dash-input"
                  placeholder="Search name, location, type, or amenity…"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  aria-label="Search shared venues"
                />
              </div>
              <div className="sa-dash-field sv-toolbar-field">
                <label htmlFor="sv-type-filter">Type</label>
                <select
                  id="sv-type-filter"
                  value={typeFilter}
                  onChange={(event) => setTypeFilter(event.target.value)}
                >
                  <option value="all">All types</option>
                  {typeFilterOptions.map((type) => (
                    <option key={type} value={type}>{typeLabel(type)}</option>
                  ))}
                </select>
              </div>
              <div className="sa-dash-field sv-toolbar-field">
                <label htmlFor="sv-sort">Sort</label>
                <select
                  id="sv-sort"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
              <label className="sv-switch">
                <input type="checkbox" checked={showDeleted} onChange={toggleDeleted} />
                <span className="sv-switch-track" aria-hidden="true">
                  <span className="sv-switch-thumb" />
                </span>
                <span>Show deleted</span>
              </label>
            </div>

            <div className="sv-filter-row">
              <span className="sv-filter-label">Status</span>
              <div className="sa-dash-filters" role="group" aria-label="Filter by status">
                <button
                  type="button"
                  className="sa-dash-filter-btn"
                  aria-pressed={statusFilter === "all"}
                  onClick={() => setStatusFilter("all")}
                >
                  All
                </button>
                {STATUS_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className="sa-dash-filter-btn"
                    aria-pressed={statusFilter === option.value}
                    onClick={() => setStatusFilter(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
                {showDeleted && (
                  <button
                    type="button"
                    className="sa-dash-filter-btn"
                    aria-pressed={statusFilter === "deleted"}
                    onClick={() => setStatusFilter("deleted")}
                  >
                    Deleted
                  </button>
                )}
              </div>
            </div>

            {amenityFilterOptions.length > 0 && (
              <div className="sv-filter-row">
                <span className="sv-filter-label">Amenities</span>
                {amenityFilters.length > 1 && <span className="sv-filter-hint">match all</span>}
                <div className="sa-dash-filters" role="group" aria-label="Filter by amenity">
                  {amenityFilterOptions.map((amenity) => (
                    <button
                      key={amenity}
                      type="button"
                      className="sa-dash-filter-btn"
                      aria-pressed={amenityFilters.includes(amenity)}
                      onClick={() => toggleAmenityFilter(amenity)}
                    >
                      {amenityLabel(amenity)}
                      <span className="sv-filter-count">{amenityCounts[amenity]}</span>
                    </button>
                  ))}
                  {amenityFilters.length > 0 && (
                    <button type="button" className="sa-dash-filter-btn" onClick={() => setAmenityFilters([])}>
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}

            {loading ? (
              <div className="sa-dash-skeleton-wrap" aria-busy="true">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="sa-dash-skeleton-row" />
                ))}
              </div>
            ) : venues.length === 0 ? (
              <EmptyState
                title="No shared venues yet."
                message="Add university-wide venues that any college can book."
              >
                <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={openAddForm}>
                  Add shared venue
                </button>
              </EmptyState>
            ) : filteredVenues.length === 0 ? (
              <EmptyState
                title="No venues match your filters."
                message="Try a different search, status, type, or amenity."
              >
                <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={clearFilters}>
                  Clear filters
                </button>
              </EmptyState>
            ) : viewMode === "table" ? (
              <VenueTable
                venues={filteredVenues}
                onOpen={openDetail}
                onRestore={handleRestore}
                restoreSavingId={restoreSavingId}
                sortBy={sortBy}
                onSort={handleSort}
              />
            ) : (
              <VenueGrid
                venues={filteredVenues}
                onOpen={openDetail}
                onEdit={openEditForm}
                onDelete={openDelete}
                onRestore={handleRestore}
                restoreSavingId={restoreSavingId}
              />
            )}
          </section>
        </>
      )}

      <Modal
        open={Boolean(detailVenue)}
        title={detailVenue?.room_name || "Venue details"}
        onClose={closeDetail}
        className="sv-detail-modal"
      >
        {detailVenue && (
          <VenueDetail
            key={detailVenue.room_id}
            venue={detailVenue}
            onEdit={openEditFromDetail}
            onDelete={openDeleteFromDetail}
            onRestore={handleRestore}
            onStatusChange={(targetVenue, status) => setPendingStatus({ venue: targetVenue, status })}
            statusSaving={statusSaving}
            restoreSaving={restoreSavingId === detailVenue.room_id}
            onToast={setToast}
          />
        )}
      </Modal>

      <Modal
        open={showFormModal}
        title={editingVenue ? "Edit shared venue" : "Add shared venue"}
        onClose={closeForm}
        className="sv-form-modal"
      >
        <form className="sa-dash-form sv-form" onSubmit={handleFormSubmit} noValidate>
          {formErrors.submit && (
            <div className="sa-dash-form-alert" role="alert">{formErrors.submit}</div>
          )}

          <div className="sa-dash-field">
            <label htmlFor="sv-name">Venue name <span aria-hidden="true">*</span></label>
            <input
              id="sv-name"
              type="text"
              maxLength={100}
              value={formValues.room_name}
              onChange={(event) => setFormValues((prev) => ({ ...prev, room_name: event.target.value }))}
              aria-invalid={Boolean(formErrors.room_name)}
              disabled={formSaving}
            />
            {formErrors.room_name && <p className="sa-dash-field-error">{formErrors.room_name}</p>}
          </div>

          <div className="sa-dash-field-row">
            <div className="sa-dash-field">
              <label htmlFor="sv-type">Type <span aria-hidden="true">*</span></label>
              <select
                id="sv-type"
                value={formValues.room_type}
                onChange={(event) => setFormValues((prev) => ({ ...prev, room_type: event.target.value }))}
                disabled={formSaving}
              >
                {formTypeOptions.map((type) => (
                  <option key={type} value={type}>{typeLabel(type)}</option>
                ))}
              </select>
            </div>
            <div className="sa-dash-field">
              <label htmlFor="sv-capacity">Capacity <span aria-hidden="true">*</span></label>
              <input
                id="sv-capacity"
                type="number"
                min="1"
                value={formValues.capacity}
                onChange={(event) => setFormValues((prev) => ({ ...prev, capacity: event.target.value }))}
                aria-invalid={Boolean(formErrors.capacity)}
                disabled={formSaving}
              />
              {formErrors.capacity && <p className="sa-dash-field-error">{formErrors.capacity}</p>}
            </div>
          </div>

          <div className="sa-dash-field">
            <label htmlFor="sv-location">Location <span aria-hidden="true">*</span></label>
            <input
              id="sv-location"
              type="text"
              maxLength={100}
              value={formValues.location}
              onChange={(event) => setFormValues((prev) => ({ ...prev, location: event.target.value }))}
              aria-invalid={Boolean(formErrors.location)}
              disabled={formSaving}
            />
            {formErrors.location && <p className="sa-dash-field-error">{formErrors.location}</p>}
          </div>

          <div className="sa-dash-field">
            <label>Status</label>
            <StatusSegmented
              value={formValues.status}
              onChange={(status) => setFormValues((prev) => ({ ...prev, status }))}
              disabled={formSaving}
            />
          </div>

          <div className="sa-dash-field">
            <label>Amenities</label>
            <div className="sa-dash-amenities-grid">
              {formAmenityOptions.map((amenity) => (
                <label key={amenity} className="sa-dash-amenity-check">
                  <input
                    type="checkbox"
                    checked={formValues.amenities.includes(amenity)}
                    onChange={() => toggleFormAmenity(amenity)}
                    disabled={formSaving}
                  />
                  {amenityLabel(amenity)}
                </label>
              ))}
            </div>
          </div>

          <div className="sv-form-actions">
            <button
              type="button"
              className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--ghost"
              onClick={closeForm}
              disabled={formSaving}
            >
              Cancel
            </button>
            <button type="submit" className="sa-dash-btn sa-dash-btn--sm" disabled={formSaving}>
              {formSaving ? "Saving…" : editingVenue ? "Save changes" : "Add venue"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete shared venue?"
        message={
          <>
            <span>
              <strong>{deleteTarget?.room_name}</strong> will be soft-deleted and hidden from booking.
              You can restore it later from the deleted view.
            </span>
            {deleteError && <span className="sa-dash-confirm-error" role="alert">{deleteError}</span>}
          </>
        }
        confirmLabel="Delete venue"
        loadingLabel="Deleting…"
        variant="danger"
        loading={deleteSaving}
        onConfirm={handleDelete}
        onCancel={closeDelete}
      />

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        title="Change venue status?"
        message={
          pendingStatus
            ? `Set ${pendingStatus.venue.room_name} to ${statusLabel(pendingStatus.status)}?`
            : ""
        }
        confirmLabel="Change status"
        loadingLabel="Updating…"
        variant="primary"
        loading={statusSaving}
        onConfirm={confirmStatusChange}
        onCancel={() => setPendingStatus(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingSave)}
        title="Save changes?"
        message={
          pendingSave
            ? (
              <>
                <span>
                  You are about to update <strong>{pendingSave.venue.room_name}</strong>.
                </span>
                <div className="sv-save-changes">
                  {pendingSave.changes.map((change) => (
                    <div key={change.label} className="sv-save-change">
                      <span>{change.label}</span>
                      <strong>{change.from} → {change.to}</strong>
                    </div>
                  ))}
                </div>
                {saveError && <span className="sv-save-error" role="alert">{saveError}</span>}
              </>
            )
            : ""
        }
        confirmLabel="Save changes"
        loadingLabel="Saving…"
        variant="primary"
        loading={formSaving}
        onConfirm={confirmSave}
        onCancel={closeSaveConfirm}
      />

      {toast && (
        <div className={`sv-toast sv-toast--${toast.tone}`} role={toast.tone === "error" ? "alert" : "status"}>
          <span>{toast.message}</span>
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>
            ✕
          </button>
        </div>
      )}
    </main>
  );
}