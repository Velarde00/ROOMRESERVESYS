import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import useLivePolling from "@/hooks/useLivePolling.js";
import Modal from "@/components/Modal.jsx";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import {
  getAllColleges,
  getSharedVenues,
  createSharedVenue,
  updateSharedVenue,
  updateSharedVenueStatus,
  deleteSharedVenue,
  restoreSharedVenue,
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
  { value: "MAINTENANCE", label: "Maintenance", tone: "maintenance" },
  { value: "INACTIVE", label: "Inactive", tone: "inactive" },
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
const AMENITY_LABELS = {
  PROJECTOR: "Projector",
  AIRCON: "Aircon",
  WHITEBOARD: "Whiteboard",
  SOUND_SYSTEM: "Sound system",
  INTERNET: "Internet",
  MICROPHONE: "Microphone",
  TV: "TV",
  COMPUTER: "Computer",
  WHEELCHAIR_ACCESS: "Wheelchair access",
  POWER_OUTLET: "Power outlet",
};
const EMPTY_FORM = {
  room_name: "",
  room_type: "GENERAL",
  capacity: 30,
  location: "",
  college_id: "",
  status: "ACTIVE",
  amenities: [],
};

function typeLabel(type) {
  if (!type) return "General";
  return type.toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
}

function amenityLabel(amenity) {
  if (!amenity) return "";
  if (AMENITY_LABELS[amenity]) return AMENITY_LABELS[amenity];
  return amenity
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function statusLabel(status) {
  return STATUS_OPTIONS.find((option) => option.value === status)?.label || status || "Unknown";
}

function statusTone(status) {
  return STATUS_OPTIONS.find((option) => option.value === status)?.tone || "inactive";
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

function historyTitle(action) {
  if (action === "INSERT") return "Venue created";
  if (action === "UPDATE") return "Venue updated";
  if (action === "DELETE") return "Venue deleted";
  if (action === "RESTORE") return "Venue restored";
  return action || "Change";
}

function historyTone(action) {
  if (action === "INSERT" || action === "RESTORE") return "active";
  if (action === "DELETE") return "deleted";
  if (action === "UPDATE") return "maintenance";
  return "inactive";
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
  push(
    "Managing Unit",
    original.college_id ? `College #${original.college_id}` : "General (Super Admin)",
    draft.college_id ? `College #${draft.college_id}` : "General (Super Admin)",
  );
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

function StatusMark({ status, deleted }) {
  if (deleted) {
    return (
      <span className="sv-status sv-status--deleted">
        <span className="sv-status-dot" aria-hidden="true" />
        Deleted
      </span>
    );
  }
  return (
    <span className={`sv-status sv-status--${statusTone(status)}`}>
      <span className="sv-status-dot" aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}

function CapacityMeasure({ value, max }) {
  const numeric = Number(value) || 0;
  const pct = max > 0 ? Math.min(100, Math.round((numeric / max) * 100)) : 0;
  return (
    <span className="sv-measure">
      <span className="sv-measure-track" aria-hidden="true">
        <span className="sv-measure-fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="sv-measure-value">{numeric}</span>
    </span>
  );
}

function AmenityLine({ amenities, limit = 3 }) {
  const list = amenities || [];
  if (list.length === 0) return <span className="sv-quiet">None listed</span>;
  const shown = list.slice(0, limit);
  return (
    <span className="sv-amenity-line">
      {shown.map((amenity, index) => (
        <span key={amenity} className="sv-amenity">
          {index > 0 && <span className="sv-amenity-sep" aria-hidden="true">·</span>}
          {amenityLabel(amenity)}
        </span>
      ))}
      {list.length > limit && (
        <span className="sv-amenity sv-amenity--more">
          <span className="sv-amenity-sep" aria-hidden="true">·</span>
          +{list.length - limit} more
        </span>
      )}
    </span>
  );
}

function StatusChoice({ value, onChange, disabled = false, name }) {
  return (
    <div className="sv-choice" role="radiogroup" aria-label="Venue status">
      {STATUS_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={`sv-choice-option sv-choice-option--${option.tone}`}
          disabled={disabled}
          onClick={() => {
            if (value !== option.value) onChange(option.value);
          }}
        >
          <span className="sv-status-dot" aria-hidden="true" />
          {option.label}
        </button>
      ))}
      {name && <input type="hidden" name={name} value={value} readOnly />}
    </div>
  );
}

function EmptyState({ title, message, children }) {
  return (
    <div className="sv-empty">
      <Icon name="room" className="sv-empty-icon" />
      {title && <p className="sv-empty-title">{title}</p>}
      {message && <p className="sv-empty-msg">{message}</p>}
      {children}
    </div>
  );
}

function VenueRow({ venue, index, maxCapacity, onOpen, onRestore, restoreSavingId }) {
  return (
    <li
      className={`sv-row${venue.is_deleted ? " is-deleted" : ""}`}
      style={{ "--i": Math.min(index, 12) }}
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
      <div className="sv-row-identity">
        <h3 className="sv-row-name">{venue.room_name}</h3>
        <p className="sv-row-location">
          {venue.location} · {venue.college_code ? `${venue.college_code} Admin` : "General · Super Admin"}
        </p>
      </div>
      <div className="sv-row-type">{typeLabel(venue.room_type)}</div>
      <div className="sv-row-capacity">
        <CapacityMeasure value={venue.capacity} max={maxCapacity} />
      </div>
      <div className="sv-row-amenities">
        <AmenityLine amenities={venue.amenities} limit={2} />
      </div>
      <div className="sv-row-status">
        <StatusMark status={venue.status} deleted={venue.is_deleted} />
      </div>
      <div className="sv-row-added">{formatShortDate(venue.created_at)}</div>
      <div className="sv-row-tail">
        {venue.is_deleted ? (
          <button
            type="button"
            className="sv-text-btn"
            disabled={restoreSavingId === venue.room_id}
            onClick={(event) => {
              event.stopPropagation();
              onRestore(venue);
            }}
          >
            {restoreSavingId === venue.room_id ? "Restoring…" : "Restore"}
          </button>
        ) : (
          <span className="sv-row-open" aria-hidden="true">
            <Icon name="chevron" className="sv-row-chevron" />
          </span>
        )}
      </div>
    </li>
  );
}

function VenueCard({ venue, index, maxCapacity, onOpen, onEdit, onDelete, onRestore, restoreSavingId }) {
  return (
    <li
      className={`sv-card${venue.is_deleted ? " is-deleted" : ""}`}
      style={{ "--i": Math.min(index, 12) }}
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
      <div className="sv-card-head">
        <span className="sv-card-type">{typeLabel(venue.room_type)}</span>
        <StatusMark status={venue.status} deleted={venue.is_deleted} />
      </div>
      <h3 className="sv-card-name">{venue.room_name}</h3>
      <p className="sv-card-location">
        {venue.location} · {venue.college_code ? `${venue.college_code} Admin` : "General · Super Admin"}
      </p>
      <CapacityMeasure value={venue.capacity} max={maxCapacity} />
      <div className="sv-card-amenities">
        <AmenityLine amenities={venue.amenities} limit={4} />
      </div>
      <div className="sv-card-actions">
        <button
          type="button"
          className="sv-text-btn"
          onClick={(event) => {
            event.stopPropagation();
            onOpen(venue);
          }}
        >
          Open
        </button>
        {!venue.is_deleted && (
          <button
            type="button"
            className="sv-text-btn"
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
            className="sv-text-btn"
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
            className="sv-text-btn sv-text-btn--danger"
            onClick={(event) => {
              event.stopPropagation();
              onDelete(venue);
            }}
          >
            Delete
          </button>
        )}
      </div>
    </li>
  );
}

function VenueDetail({ venue, maxCapacity, onEdit, onDelete, onRestore, onStatusChange, statusSaving, restoreSaving }) {
  const [tab, setTab] = useState("overview");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");

  useEffect(() => {
    let active = true;
    const run = async () => {
      setHistoryLoading(true);
      setHistoryError("");
      try {
        const historyData = await getEntityHistory("rooms", venue.room_id);
        if (!active) return;
        setHistory(Array.isArray(historyData?.history) ? historyData.history : []);
      } catch (err) {
        if (!active) return;
        setHistoryError(apiErrorMessage(err));
      } finally {
        if (active) {
          setHistoryLoading(false);
        }
      }
    };
    run();
    return () => {
      active = false;
    };
  }, [venue.room_id]);

  return (
    <div className="sv-detail">
      <div className="sv-detail-lead">
        <p className="sv-detail-location">{venue.location}</p>
        <div className="sv-detail-lead-row">
          <StatusMark status={venue.status} deleted={venue.is_deleted} />
          <span className="sv-detail-type">{typeLabel(venue.room_type)}</span>
          <span className="sv-detail-id">Venue #{venue.room_id}</span>
        </div>
        <div className="sv-detail-capacity">
          <span className="sv-detail-capacity-label">Seats</span>
          <CapacityMeasure value={venue.capacity} max={maxCapacity} />
        </div>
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
          aria-selected={tab === "history"}
          className={tab === "history" ? "is-active" : undefined}
          onClick={() => setTab("history")}
        >
          History
        </button>
      </div>

      {tab === "overview" && (
        <div className="sv-tab-panel">
          <dl className="sv-spec">
            <div className="sv-spec-row"><dt>Venue name</dt><dd>{venue.room_name}</dd></div>
            <div className="sv-spec-row"><dt>Type</dt><dd>{typeLabel(venue.room_type)}</dd></div>
            <div className="sv-spec-row"><dt>Capacity</dt><dd>{venue.capacity}</dd></div>
            <div className="sv-spec-row"><dt>Location</dt><dd>{venue.location}</dd></div>
            <div className="sv-spec-row">
              <dt>Managed by</dt>
              <dd>{venue.college_name ? `${venue.college_name} (${venue.college_code}) Admin` : "General · University Super Admin"}</dd>
            </div>
            <div className="sv-spec-row"><dt>Status</dt><dd>{venue.is_deleted ? "Deleted" : statusLabel(venue.status)}</dd></div>
            <div className="sv-spec-row"><dt>Added</dt><dd>{formatDate(venue.created_at)}</dd></div>
            <div className="sv-spec-row"><dt>Scope</dt><dd>University-wide</dd></div>
            <div className="sv-spec-row"><dt>Record</dt><dd>{venue.is_deleted ? "Soft-deleted" : "Active"}</dd></div>
          </dl>

          <section className="sv-detail-section">
            <h4 className="sv-section-title">Amenities</h4>
            {(venue.amenities || []).length > 0 ? (
              <ul className="sv-amenity-list">
                {venue.amenities.map((amenity) => (
                  <li key={amenity}>{amenityLabel(amenity)}</li>
                ))}
              </ul>
            ) : (
              <p className="sv-quiet">No amenities recorded.</p>
            )}
          </section>

          {!venue.is_deleted && (
            <section className="sv-detail-section">
              <h4 className="sv-section-title">Status</h4>
              <StatusChoice
                value={venue.status}
                onChange={(status) => onStatusChange(venue, status)}
                disabled={statusSaving}
              />
            </section>
          )}

          <div className="sv-detail-actions">
            {!venue.is_deleted ? (
              <>
                <button type="button" className="sv-btn" onClick={() => onEdit(venue)}>
                  Edit venue
                </button>
                <button type="button" className="sv-btn sv-btn--danger" onClick={() => onDelete(venue)}>
                  Delete
                </button>
              </>
            ) : (
              <button
                type="button"
                className="sv-btn"
                disabled={restoreSaving}
                onClick={() => onRestore(venue)}
              >
                {restoreSaving ? "Restoring…" : "Restore venue"}
              </button>
            )}
          </div>
        </div>
      )}

      {tab === "history" && (
        <div className="sv-tab-panel">
          {historyLoading ? (
            <p className="sv-quiet">Loading change history…</p>
          ) : historyError ? (
            <p className="sv-alert" role="alert">{historyError}</p>
          ) : history.length === 0 ? (
            <p className="sv-quiet">No change history recorded for this venue.</p>
          ) : (
            <ol className="sv-timeline">
              {history.map((log) => {
                const fields = log.action === "UPDATE" ? changedFieldNames(log.old_data, log.new_data) : [];
                const actor = [log.actor_first_name, log.actor_last_name].filter(Boolean).join(" ")
                  || (log.changed_by ? `User #${log.changed_by}` : "System");
                return (
                  <li key={log.log_id} className="sv-timeline-item">
                    <span
                      className={`sv-timeline-dot sv-timeline-dot--${historyTone(log.action)}`}
                      aria-hidden="true"
                    />
                    <div className="sv-timeline-body">
                      <div className="sv-timeline-head">
                        <strong>{historyTitle(log.action)}</strong>
                        <span className="sv-timeline-time">{formatDateTime(log.changed_at)}</span>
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
                  </li>
                );
              })}
            </ol>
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
  const [viewMode, setViewMode] = useState("list");
  const [showDeleted, setShowDeleted] = useState(false);

  const [colleges, setColleges] = useState([]);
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

  const loadData = useCallback(async ({ background = false } = {}) => {
    const requestId = ++loadRequestId.current;
    if (!background) {
      setLoading(true);
      setError("");
    }
    try {
      const data = await getSharedVenues(showDeleted ? { include_deleted: "true" } : {});
      if (requestId !== loadRequestId.current) return;
      setVenues(Array.isArray(data) ? data : []);
      setError("");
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
    let active = true;
    const loadColleges = async () => {
      try {
        const data = await getAllColleges();
        if (!active) return;
        const list = Array.isArray(data) ? data : data?.colleges || [];
        setColleges(list.filter((c) => c.is_active !== false));
      } catch {
        // Non-blocking: General option remains available
      }
    };
    void loadColleges();
    return () => { active = false; };
  }, []);

  useLivePolling({
    poll: () => loadData({ background: true }),
    paused:
      showFormModal ||
      deleteTarget !== null ||
      pendingStatus !== null ||
      pendingSave !== null ||
      formSaving ||
      deleteSaving ||
      statusSaving,
  });

  useEffect(() => {
    if (!toast) return undefined;
    const timeoutId = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timeoutId);
  }, [toast]);

  const liveVenues = useMemo(() => venues.filter((venue) => !venue.is_deleted), [venues]);

  const summary = useMemo(() => {
    const active = liveVenues.filter((venue) => venue.status === "ACTIVE").length;
    const maintenance = liveVenues.filter((venue) => venue.status === "MAINTENANCE").length;
    const seats = liveVenues.reduce((total, venue) => total + (Number(venue.capacity) || 0), 0);
    return { total: liveVenues.length, active, maintenance, seats };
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

  const maxCapacity = useMemo(
    () => Math.max(1, ...filteredVenues.map((venue) => Number(venue.capacity) || 0)),
    [filteredVenues],
  );

  const detailVenue = venues.find((venue) => venue.room_id === detailVenueId) || null;
  const hasActiveFilters = Boolean(searchQuery.trim()) || statusFilter !== "all" || typeFilter !== "all" || amenityFilters.length > 0;

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setTypeFilter("all");
    setAmenityFilters([]);
    setSortBy("newest");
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
      college_id: venue.college_id ? String(venue.college_id) : "",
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
      const matchedCollege = colleges.find((c) => c.college_id === payload.college_id);
      const newVenue = {
        ...created,
        college_id: payload.college_id,
        college_name: matchedCollege?.college_name || null,
        college_code: matchedCollege?.college_code || null,
        is_shared: true,
        created_at: created.created_at || new Date().toISOString(),
      };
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
      college_id: formValues.college_id ? Number(formValues.college_id) : null,
      is_shared: true,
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
    <main className="sv-page">
      <header className="sv-header role-page-header">
        <div className="sv-header-main role-page-header-main">
          <p className="role-page-eyebrow">Super Admin</p>
          <PageHeading className="sv-title role-page-title" icon="room">Shared University Venues</PageHeading>
          <p className="sv-subtitle">
            University-wide spaces any college can book. Capacity, condition, and equipment in one place.
          </p>
        </div>
        <div className="sv-header-side role-page-header-side">
          <button type="button" className="sv-btn sv-btn--primary sv-btn--add" onClick={openAddForm} disabled={loading}>
            <span className="sv-btn-plus" aria-hidden="true">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M8 3.5v9M3.5 8h9" />
              </svg>
            </span>
            Add shared venue
          </button>
          {lastUpdated && (
            <span className="sv-updated">
              Updated {lastUpdated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </span>
          )}
        </div>
      </header>

      {error && venues.length === 0 ? (
        <div className="sv-error-shell">
          <EmptyState title="Shared venues unavailable" message={error} />
          <button type="button" className="sv-btn" onClick={() => loadData()}>Retry</button>
        </div>
      ) : (
        <>
          <dl className="sv-summary" aria-label="Venue summary">
            <div className="sv-summary-item">
              <dt>Venues</dt>
              <dd>{summary.total}</dd>
            </div>
            <div className="sv-summary-item">
              <dt>Active</dt>
              <dd>{summary.active}</dd>
            </div>
            <div className="sv-summary-item">
              <dt>In maintenance</dt>
              <dd>{summary.maintenance}</dd>
            </div>
            <div className="sv-summary-item">
              <dt>Total seats</dt>
              <dd>{summary.seats.toLocaleString()}</dd>
            </div>
          </dl>

          {error && <p className="sv-alert" role="alert">{error}</p>}

          <section className="sv-directory" aria-label="Shared venues">
            <div className="sv-directory-head">
              <div className="sv-directory-title">
                <h2>Venue directory</h2>
                <span className="sv-count" aria-live="polite">
                  {filteredVenues.length} of {venues.length}
                </span>
                {showDeleted && <span className="sv-flag">Deleted included</span>}
                {hasActiveFilters && (
                  <button type="button" className="sv-text-btn" onClick={clearFilters}>
                    Clear filters
                  </button>
                )}
              </div>
              <div className="sv-view-toggle" role="group" aria-label="View mode">
                <button
                  type="button"
                  aria-pressed={viewMode === "list"}
                  onClick={() => setViewMode("list")}
                >
                  List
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
              <div className="sv-search">
                <Icon name="search" className="sv-search-icon" />
                <input
                  type="search"
                  className="sv-input"
                  placeholder="Search name, location, type, or amenity"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  aria-label="Search shared venues"
                />
              </div>
              <div className="sv-field">
                <label htmlFor="sv-type-filter">Type</label>
                <select
                  id="sv-type-filter"
                  className="sv-select"
                  value={typeFilter}
                  onChange={(event) => setTypeFilter(event.target.value)}
                >
                  <option value="all">All types</option>
                  {typeFilterOptions.map((type) => (
                    <option key={type} value={type}>{typeLabel(type)}</option>
                  ))}
                </select>
              </div>
              <div className="sv-field">
                <label htmlFor="sv-sort">Sort</label>
                <select
                  id="sv-sort"
                  className="sv-select"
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
              <div className="sv-chips" role="group" aria-label="Filter by status">
                <button
                  type="button"
                  className="sv-chip"
                  aria-pressed={statusFilter === "all"}
                  onClick={() => setStatusFilter("all")}
                >
                  All
                </button>
                {STATUS_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className="sv-chip"
                    aria-pressed={statusFilter === option.value}
                    onClick={() => setStatusFilter(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
                {showDeleted && (
                  <button
                    type="button"
                    className="sv-chip"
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
                <div className="sv-chips" role="group" aria-label="Filter by amenity">
                  {amenityFilterOptions.map((amenity) => (
                    <button
                      key={amenity}
                      type="button"
                      className="sv-chip"
                      aria-pressed={amenityFilters.includes(amenity)}
                      onClick={() => toggleAmenityFilter(amenity)}
                    >
                      {amenityLabel(amenity)}
                      <span className="sv-chip-count">{amenityCounts[amenity]}</span>
                    </button>
                  ))}
                  {amenityFilters.length > 0 && (
                    <button type="button" className="sv-chip" onClick={() => setAmenityFilters([])}>
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}

            {loading ? (
              <div className="sv-skeleton" aria-busy="true">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="sv-skeleton-row" style={{ "--i": index }} />
                ))}
              </div>
            ) : venues.length === 0 ? (
              <EmptyState
                title="No shared venues yet."
                message="Add university-wide venues that any college can book."
              >
                <button type="button" className="sv-btn sv-btn--primary" onClick={openAddForm}>
                  Add shared venue
                </button>
              </EmptyState>
            ) : filteredVenues.length === 0 ? (
              <EmptyState
                title="No venues match your filters."
                message="Try a different search, status, type, or amenity."
              >
                <button type="button" className="sv-btn" onClick={clearFilters}>
                  Clear filters
                </button>
              </EmptyState>
            ) : viewMode === "list" ? (
              <>
                <div className="sv-list-head" aria-hidden="true">
                  <span>Venue</span>
                  <span>Type</span>
                  <span>Capacity</span>
                  <span>Amenities</span>
                  <span>Status</span>
                  <span>Added</span>
                  <span />
                </div>
                <ul className="sv-list">
                  {filteredVenues.map((venue, index) => (
                    <VenueRow
                      key={venue.room_id}
                      venue={venue}
                      index={index}
                      maxCapacity={maxCapacity}
                      onOpen={openDetail}
                      onRestore={handleRestore}
                      restoreSavingId={restoreSavingId}
                    />
                  ))}
                </ul>
              </>
            ) : (
              <ul className="sv-grid">
                {filteredVenues.map((venue, index) => (
                  <VenueCard
                    key={venue.room_id}
                    venue={venue}
                    index={index}
                    maxCapacity={maxCapacity}
                    onOpen={openDetail}
                    onEdit={openEditForm}
                    onDelete={openDelete}
                    onRestore={handleRestore}
                    restoreSavingId={restoreSavingId}
                  />
                ))}
              </ul>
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
            maxCapacity={maxCapacity}
            onEdit={openEditFromDetail}
            onDelete={openDeleteFromDetail}
            onRestore={handleRestore}
            onStatusChange={(targetVenue, status) => setPendingStatus({ venue: targetVenue, status })}
            statusSaving={statusSaving}
            restoreSaving={restoreSavingId === detailVenue.room_id}
          />
        )}
      </Modal>

      <Modal
        open={showFormModal}
        title={editingVenue ? "Edit shared venue" : "Add shared venue"}
        onClose={closeForm}
        className="sv-form-modal"
      >
        <form className="sv-form" onSubmit={handleFormSubmit} noValidate>
          {formErrors.submit && (
            <div className="sv-alert" role="alert">{formErrors.submit}</div>
          )}

          <div className="sv-field sv-field--block">
            <label htmlFor="sv-name">Venue name</label>
            <input
              id="sv-name"
              type="text"
              className="sv-input"
              maxLength={100}
              value={formValues.room_name}
              onChange={(event) => setFormValues((prev) => ({ ...prev, room_name: event.target.value }))}
              aria-invalid={Boolean(formErrors.room_name)}
              disabled={formSaving}
            />
            {formErrors.room_name && <p className="sv-field-error">{formErrors.room_name}</p>}
          </div>

          <div className="sv-field-pair">
            <div className="sv-field sv-field--block">
              <label htmlFor="sv-type">Type</label>
              <select
                id="sv-type"
                className="sv-select"
                value={formValues.room_type}
                onChange={(event) => setFormValues((prev) => ({ ...prev, room_type: event.target.value }))}
                disabled={formSaving}
              >
                {formTypeOptions.map((type) => (
                  <option key={type} value={type}>{typeLabel(type)}</option>
                ))}
              </select>
            </div>
            <div className="sv-field sv-field--block">
              <label htmlFor="sv-capacity">Capacity</label>
              <input
                id="sv-capacity"
                type="number"
                className="sv-input"
                min="1"
                value={formValues.capacity}
                onChange={(event) => setFormValues((prev) => ({ ...prev, capacity: event.target.value }))}
                aria-invalid={Boolean(formErrors.capacity)}
                disabled={formSaving}
              />
              {formErrors.capacity && <p className="sv-field-error">{formErrors.capacity}</p>}
            </div>
          </div>

          <div className="sv-field sv-field--block">
            <label htmlFor="sv-college-scope">Venue location / managing unit</label>
            <select
              id="sv-college-scope"
              className="sv-select"
              value={formValues.college_id}
              onChange={(event) => setFormValues((prev) => ({ ...prev, college_id: event.target.value }))}
              disabled={formSaving}
            >
              <option value="">General / University-Wide (Managed by Super Admin)</option>
              {colleges.map((college) => (
                <option key={college.college_id} value={String(college.college_id)}>
                  {college.college_code} — {college.college_name} (Managed by College Admin)
                </option>
              ))}
            </select>
            <p className="sv-quiet">
              All students and faculty can book shared venues. General venues (e.g., Gym) are approved by Super Admin; college-hosted venues (e.g., CLA general classrooms) are approved by that college&apos;s Admin.
            </p>
          </div>

          <div className="sv-field sv-field--block">
            <label htmlFor="sv-location">Location</label>
            <input
              id="sv-location"
              type="text"
              className="sv-input"
              maxLength={100}
              value={formValues.location}
              onChange={(event) => setFormValues((prev) => ({ ...prev, location: event.target.value }))}
              aria-invalid={Boolean(formErrors.location)}
              disabled={formSaving}
            />
            {formErrors.location && <p className="sv-field-error">{formErrors.location}</p>}
          </div>

          <div className="sv-field sv-field--block">
            <span className="sv-field-label">Status</span>
            <StatusChoice
              value={formValues.status}
              onChange={(status) => setFormValues((prev) => ({ ...prev, status }))}
              disabled={formSaving}
            />
          </div>

          <div className="sv-field sv-field--block">
            <span className="sv-field-label">Amenities</span>
            <div className="sv-amenity-picker">
              {formAmenityOptions.map((amenity) => (
                <label key={amenity} className="sv-amenity-check">
                  <input
                    type="checkbox"
                    checked={formValues.amenities.includes(amenity)}
                    onChange={() => toggleFormAmenity(amenity)}
                    disabled={formSaving}
                  />
                  <span>{amenityLabel(amenity)}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="sv-form-actions">
            <button
              type="button"
              className="sv-btn"
              onClick={closeForm}
              disabled={formSaving}
            >
              Cancel
            </button>
            <button type="submit" className="sv-btn sv-btn--primary" disabled={formSaving}>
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
            {deleteError && <span className="sv-confirm-error" role="alert">{deleteError}</span>}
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
