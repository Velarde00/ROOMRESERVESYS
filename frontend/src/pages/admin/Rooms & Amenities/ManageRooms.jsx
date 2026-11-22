import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/useAuth.js";
import Modal from "@/components/Modal.jsx";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import Icon from "@/components/Icon.jsx";
import {
  createRoomBlackout,
  deleteRoomBlackout,
  getRoomBlackouts,
} from "@/services/roomBlackoutService.js";
import { apiErrorMessage } from "@/services/api.js";
import "./ManageRooms.css";
import API_URL from "@/config/api.js";

const ROOM_STATUSES = ["ACTIVE", "MAINTENANCE", "INACTIVE"];
const STATUS_TEXT = { ACTIVE: "Active", MAINTENANCE: "Maintenance", INACTIVE: "Inactive" };
const STATUS_TONE = { ACTIVE: "active", MAINTENANCE: "warning", INACTIVE: "suspended" };

const BASE_AMENITIES = [
  "AIRCON",
  "PROJECTOR",
  "SOUND_SYSTEM",
  "PC_WORKSTATIONS",
  "WHITEBOARD",
  "MICROPHONE",
  "INTERNET",
  "WIFI",
];

const HISTORY_FIELDS = {
  room_name: "Name",
  room_type: "Type",
  capacity: "Capacity",
  location: "Location",
  status: "Status",
  college_id: "College",
};

const todayKey = () => new Date().toLocaleDateString("en-CA");

const fmtTime = (value) => {
  if (!value) return "—";
  const [hour, minute] = String(value).split(":");
  const h = Number(hour);
  return `${h % 12 || 12}:${minute} ${h < 12 ? "AM" : "PM"}`;
};

const fmtDate = (value) => {
  if (!value) return "—";
  const date = new Date(`${String(value).slice(0, 10)}T00:00`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
};

const fmtStamp = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
};

const amenityLabel = (value) => String(value).replace(/_/g, " ");

const emptyRoom = () => ({
  room_name: "",
  room_type: "",
  location: "",
  capacity: 30,
  status: "ACTIVE",
  amenities: [],
});

const emptyBlackout = () => {
  const day = todayKey();
  return { start_date: day, end_date: day, start_time: "07:00", end_time: "08:00", reason: "" };
};

const normalizeRoom = (room) => ({
  room_name: String(room.room_name || "").trim(),
  room_type: String(room.room_type || "").trim(),
  location: String(room.location || "").trim(),
  capacity: Number(room.capacity),
  status: room.status,
  amenities: Array.isArray(room.amenities) ? room.amenities : [],
});

const buildRoomChanges = (original, draft) => {
  const changes = [];
  const push = (label, from, to) => {
    if (String(from ?? "") !== String(to ?? "")) {
      changes.push({ label, from: from || "—", to: to || "—" });
    }
  };
  push("Name", original.room_name, draft.room_name);
  push("Type", original.room_type, draft.room_type);
  push("Location", original.location, draft.location);
  push("Capacity", original.capacity, draft.capacity);
  push("Status", STATUS_TEXT[original.status] || original.status, STATUS_TEXT[draft.status] || draft.status);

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
};

function describeChange(log) {
  if (log.action === "INSERT") return "Room created";
  if (log.action === "DELETE") return "Room soft-deleted";
  if (log.action === "RESTORE") return "Room restored";

  const oldData = log.old_data || {};
  const newData = log.new_data || {};
  const changes = Object.keys(HISTORY_FIELDS)
    .filter(
      (key) =>
        oldData[key] !== undefined &&
        newData[key] !== undefined &&
        String(oldData[key]) !== String(newData[key]),
    )
    .map((key) => `${HISTORY_FIELDS[key]}: ${oldData[key]} → ${newData[key]}`);

  if (
    oldData.amenities !== undefined &&
    newData.amenities !== undefined &&
    JSON.stringify(oldData.amenities) !== JSON.stringify(newData.amenities)
  ) {
    changes.push("Amenities updated");
  }

  return changes.length ? changes.join(" · ") : "Room updated";
}

function occupancyFor(room, reservations) {
  if (room.status === "INACTIVE") return { tone: "off", label: "Not bookable" };
  if (room.status === "MAINTENANCE") return { tone: "off", label: "Under maintenance" };

  const now = new Date();
  const nowTime = now.toTimeString().slice(0, 5);
  const day = todayKey();
  const approved = reservations
    .filter(
      (r) =>
        r.room_id === room.room_id &&
        String(r.reservation_date).slice(0, 10) === day &&
        String(r.status).toUpperCase() === "APPROVED",
    )
    .sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)));

  const current = approved.find(
    (r) => String(r.start_time) <= nowTime && nowTime < String(r.end_time),
  );
  if (current) return { tone: "busy", label: `In use until ${fmtTime(current.end_time)}` };

  const next = approved.find((r) => String(r.start_time) > nowTime);
  if (next) return { tone: "soon", label: `Next booking at ${fmtTime(next.start_time)}` };

  return {
    tone: "free",
    label: approved.length ? "Free for the rest of today" : "No bookings today",
  };
}

function RoomForm({ value, onChange, onSubmit, onCancel, submitLabel, saving, typeOptions, locationOptions, amenityOptions }) {
  const set = (key) => (event) => onChange({ ...value, [key]: event.target.value });

  const toggleAmenity = (amenity) => {
    onChange({
      ...value,
      amenities: value.amenities.includes(amenity)
        ? value.amenities.filter((item) => item !== amenity)
        : [...value.amenities, amenity],
    });
  };

  return (
    <form className="sa-dash-form" onSubmit={onSubmit}>
      <div className="sa-dash-field">
        <label htmlFor="room-name">Room name</label>
        <input
          id="room-name"
          type="text"
          required
          maxLength={100}
          value={value.room_name}
          onChange={set("room_name")}
          placeholder="e.g. Conference C, Room 301"
        />
      </div>

      <div className="sa-dash-field-row">
        <div className="sa-dash-field">
          <label htmlFor="room-type">Room type</label>
          <input
            id="room-type"
            list="room-type-options"
            required
            maxLength={50}
            value={value.room_type}
            onChange={set("room_type")}
            placeholder="Lecture Hall"
          />
          <datalist id="room-type-options">
            {typeOptions.map((type) => <option key={type} value={type} />)}
          </datalist>
        </div>
        <div className="sa-dash-field">
          <label htmlFor="room-location">Location</label>
          <input
            id="room-location"
            list="room-location-options"
            required
            maxLength={100}
            value={value.location}
            onChange={set("location")}
            placeholder="Main Building"
          />
          <datalist id="room-location-options">
            {locationOptions.map((location) => <option key={location} value={location} />)}
          </datalist>
        </div>
      </div>

      <div className="sa-dash-field-row">
        <div className="sa-dash-field">
          <label htmlFor="room-capacity">Capacity (seats)</label>
          <input
            id="room-capacity"
            type="number"
            min="1"
            required
            value={value.capacity}
            onChange={set("capacity")}
          />
        </div>
        <div className="sa-dash-field">
          <label htmlFor="room-status">Room status</label>
          <select id="room-status" value={value.status} onChange={set("status")}>
            {ROOM_STATUSES.map((status) => (
              <option key={status} value={status}>{STATUS_TEXT[status]}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="sa-dash-field">
        <label>Amenities</label>
        <div className="sa-dash-amenities-grid">
          {amenityOptions.map((amenity) => (
            <label key={amenity} className="sa-dash-amenity-check">
              <input
                type="checkbox"
                checked={value.amenities.includes(amenity)}
                onChange={() => toggleAmenity(amenity)}
              />
              {amenityLabel(amenity)}
            </label>
          ))}
        </div>
      </div>

      <div className="sa-dash-form-actions">
        <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className="sa-dash-btn sa-dash-btn--sm" disabled={saving}>
          {saving ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

export default function RoomControl() {
  const { user } = useAuth();

  const [rooms, setRooms] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [savingAction, setSavingAction] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [amenityFilter, setAmenityFilter] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newRoom, setNewRoom] = useState(emptyRoom());
  const [editRoom, setEditRoom] = useState(null);
  const [editDraft, setEditDraft] = useState(emptyRoom());
  const [savingRoom, setSavingRoom] = useState(false);
  const [pendingEdit, setPendingEdit] = useState(null);
  const [saveError, setSaveError] = useState("");

  const [detailsRoomId, setDetailsRoomId] = useState(null);
  const [detailsRefresh, setDetailsRefresh] = useState(0);
  const [detailsError, setDetailsError] = useState("");
  const [blackouts, setBlackouts] = useState([]);
  const [blackoutsLoading, setBlackoutsLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [blackoutDraft, setBlackoutDraft] = useState(emptyBlackout());
  const [blackoutError, setBlackoutError] = useState("");

  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [pendingStatus, setPendingStatus] = useState(null);
  const [statusError, setStatusError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      const collegeId = user?.college_id ?? user?.collegeId ?? null;
      if (collegeId) params.set("college_id", collegeId);
      if (showDeleted) params.set("include_deleted", "true");
      const query = params.toString();

      const [roomsRes, reservationsRes] = await Promise.all([
        fetch(`${API_URL}/rooms${query ? `?${query}` : ""}`, { credentials: "include" }),
        fetch(`${API_URL}/reservations`, { credentials: "include" }),
      ]);

      if (!roomsRes.ok) throw new Error("Failed to load rooms.");
      const roomsData = await roomsRes.json();
      setRooms(Array.isArray(roomsData) ? roomsData : (roomsData.rooms ?? []));

      if (reservationsRes.ok) {
        const reservationsData = await reservationsRes.json();
        setReservations(
          Array.isArray(reservationsData) ? reservationsData : (reservationsData.reservations ?? []),
        );
      }
    } catch (err) {
      setError(err.message || "Unable to load room data.");
    } finally {
      setLoading(false);
    }
  }, [showDeleted, user]);

  useEffect(() => {
    const run = async () => {
      await loadData();
    };
    void run();
  }, [loadData]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const detailsRoom = useMemo(
    () => rooms.find((room) => room.room_id === detailsRoomId) ?? null,
    [rooms, detailsRoomId],
  );

  useEffect(() => {
    if (!detailsRoomId) return;
    const roomId = detailsRoomId;
    let active = true;

    const loadDetails = async () => {
      setBlackoutsLoading(true);
      setHistoryLoading(true);
      setDetailsError("");
      setBlackoutError("");
      try {
        const [blackoutData, historyRes] = await Promise.all([
          getRoomBlackouts(roomId),
          fetch(`${API_URL}/history?table=rooms&id=${roomId}`, { credentials: "include" }),
        ]);

        if (!active) return;
        setBlackouts(blackoutData?.blackouts ?? []);

        if (historyRes.ok) {
          const historyData = await historyRes.json();
          setHistory(Array.isArray(historyData.history) ? historyData.history : []);
        } else {
          setHistory([]);
        }
      } catch (err) {
        if (active) setDetailsError(apiErrorMessage(err));
      } finally {
        if (active) {
          setBlackoutsLoading(false);
          setHistoryLoading(false);
        }
      }
    };

    void loadDetails();
    return () => {
      active = false;
    };
  }, [detailsRoomId, detailsRefresh]);

  const amenityCatalog = useMemo(() => {
    const values = new Set(BASE_AMENITIES);
    rooms.forEach((room) => {
      (Array.isArray(room.amenities) ? room.amenities : []).forEach((amenity) => values.add(amenity));
    });
    return [...values].sort();
  }, [rooms]);

  const typeOptions = useMemo(
    () => [...new Set(rooms.map((room) => room.room_type).filter(Boolean))].sort(),
    [rooms],
  );

  const locationOptions = useMemo(
    () => [...new Set(rooms.map((room) => room.location).filter(Boolean))].sort(),
    [rooms],
  );

  const liveRooms = rooms.filter((room) => !room.is_deleted);

  const statusCounts = ROOM_STATUSES.reduce((acc, status) => {
    acc[status] = liveRooms.filter((room) => room.status === status).length;
    return acc;
  }, {});

  const filtered = rooms
    .filter((room) => statusFilter === "all" || room.status === statusFilter)
    .filter((room) => !amenityFilter || (room.amenities || []).includes(amenityFilter))
    .filter((room) => {
      if (!search.trim()) return true;
      const haystack = `${room.room_name} ${room.location} ${room.room_type} ${room.room_id}`;
      return haystack.toLowerCase().includes(search.trim().toLowerCase());
    });

  const inUseNow = liveRooms.filter(
    (room) => !room.is_deleted && occupancyFor(room, reservations).tone === "busy",
  ).length;
  const totalSeats = liveRooms
    .filter((room) => room.status === "ACTIVE")
    .reduce((sum, room) => sum + (Number(room.capacity) || 0), 0);

  const stats = [
    { label: "Rooms", value: liveRooms.length, sub: "Managed in your college" },
    { label: "Active", value: statusCounts.ACTIVE, sub: "Open for booking" },
    {
      label: "In use now",
      value: `${inUseNow}/${statusCounts.ACTIVE}`,
      sub: `${statusCounts.MAINTENANCE} under maintenance`,
    },
    { label: "Seats", value: totalSeats, sub: "Across active rooms" },
  ];

  async function reloadAfterChange() {
    await loadData();
    setDetailsRefresh((key) => key + 1);
  }

  async function handleCreate(event) {
    event.preventDefault();
    if (savingRoom) return;
    setSavingRoom(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/rooms`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(normalizeRoom(newRoom)),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || data.error || "Failed to create room.");
      setNewRoom(emptyRoom());
      setCreateOpen(false);
      setToast(`${data.room_name || "Room"} created.`);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to create room.");
    } finally {
      setSavingRoom(false);
    }
  }

  function requestEdit(event) {
    event.preventDefault();
    if (!editRoom || savingRoom) return;
    const changes = buildRoomChanges(editRoom, editDraft);
    if (changes.length === 0) {
      setToast("No changes to save.");
      setEditRoom(null);
      return;
    }
    setSaveError("");
    setPendingEdit({ room: editRoom, draft: editDraft, changes });
  }

  async function saveEdit() {
    if (!pendingEdit || savingRoom) return;
    setSavingRoom(true);
    setSaveError("");
    try {
      const response = await fetch(`${API_URL}/rooms/${pendingEdit.room.room_id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(normalizeRoom(pendingEdit.draft)),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || data.message || "Failed to update room.");
      setEditRoom(null);
      setPendingEdit(null);
      setToast(`${data.room_name || pendingEdit.room.room_name} updated.`);
      await reloadAfterChange();
    } catch (err) {
      setSaveError(err.message || "Unable to update room.");
    } finally {
      setSavingRoom(false);
    }
  }

  function closeEditConfirm() {
    if (savingRoom) return;
    setPendingEdit(null);
    setSaveError("");
  }

  async function setStatus(room, status) {
    if (savingAction) return false;
    setSavingAction(true);
    setStatusError("");
    try {
      const response = await fetch(`${API_URL}/rooms/${room.room_id}/status`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || data.message || "Failed to update room status.");
      setToast(`${room.room_name} marked ${STATUS_TEXT[status].toLowerCase()}.`);
      await reloadAfterChange();
      return true;
    } catch (err) {
      setStatusError(err.message || "Unable to update room status.");
      return false;
    } finally {
      setSavingAction(false);
    }
  }

  function askStatus(room, status) {
    setStatusError("");
    setPendingStatus({ room, status });
  }

  async function confirmStatus() {
    if (!pendingStatus) return;
    const changed = await setStatus(pendingStatus.room, pendingStatus.status);
    if (changed) setPendingStatus(null);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/rooms/${pendingDelete.room_id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || data.message || "Failed to delete room.");
      setToast(`${pendingDelete.room_name} deleted.`);
      if (detailsRoomId === pendingDelete.room_id) setDetailsRoomId(null);
      setPendingDelete(null);
      await reloadAfterChange();
    } catch (err) {
      setError(err.message || "Unable to delete room.");
    } finally {
      setDeleting(false);
    }
  }

  async function restoreRoom(room) {
    if (savingAction) return;
    setSavingAction(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/history/restore`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ table: "rooms", id: room.room_id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || data.message || "Unable to restore room.");
      setToast(`${room.room_name} restored.`);
      await reloadAfterChange();
    } catch (err) {
      setError(err.message || "Unable to restore room.");
    } finally {
      setSavingAction(false);
    }
  }

  async function addBlackout(event) {
    event.preventDefault();
    if (!detailsRoom) return;
    setBlackoutError("");
    try {
      await createRoomBlackout(detailsRoom.room_id, blackoutDraft);
      setBlackoutDraft(emptyBlackout());
      setDetailsRefresh((key) => key + 1);
      setToast("Blackout scheduled.");
    } catch (err) {
      setBlackoutError(err.data?.error || apiErrorMessage(err));
    }
  }

  async function removeBlackout(blackout) {
    if (!detailsRoom) return;
    setBlackoutError("");
    try {
      await deleteRoomBlackout(blackout.blackout_id);
      setBlackouts((current) =>
        current.filter((item) => item.blackout_id !== blackout.blackout_id),
      );
      setToast("Blackout removed.");
    } catch (err) {
      setBlackoutError(apiErrorMessage(err));
    }
  }

  function openDetails(room) {
    setDetailsRoomId(room.room_id);
    setBlackoutDraft(emptyBlackout());
    setDetailsError("");
  }

  function startEdit(room) {
    setDetailsRoomId(null);
    setEditDraft({
      room_name: room.room_name,
      room_type: room.room_type ?? "",
      location: room.location ?? "",
      capacity: room.capacity,
      status: room.status,
      amenities: Array.isArray(room.amenities) ? room.amenities : [],
    });
    setEditRoom(room);
  }

  const detailSchedule = detailsRoom
    ? reservations
        .filter(
          (r) =>
            r.room_id === detailsRoom.room_id &&
            String(r.reservation_date).slice(0, 10) === todayKey(),
        )
        .sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)))
    : [];

  const upcomingBlackouts = blackouts
    .filter((blackout) => String(blackout.end_date).slice(0, 10) >= todayKey())
    .sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)));

  return (
    <main className="sa-dash">
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">College Administration</p>
          <h1 className="sa-dash-title">Rooms &amp; Amenities</h1>
          <p className="sa-dash-subtitle">
            Manage room details, live availability, amenities, and maintenance blackouts.
          </p>
        </div>
        <div className="sa-dash-header-side">
          <button type="button" className="sa-dash-btn" onClick={() => setCreateOpen(true)}>
            + Create room
          </button>
        </div>
      </header>

      {error && <p className="sa-dash-panel-error" role="alert">{error}</p>}
      {toast && (
        <p className="rooms-toast" role="status">
          <span aria-hidden="true">✓</span>
          {toast}
        </p>
      )}

      <section className="sa-dash-kpis" aria-label="Room metrics">
        {stats.map((stat) => (
          <article key={stat.label} className="sa-dash-kpi">
            <span className="sa-dash-kpi-label">{stat.label}</span>
            <span className="sa-dash-kpi-value">{stat.value}</span>
            <span className="sa-dash-kpi-sub">{stat.sub}</span>
          </article>
        ))}
      </section>

      <div className="rooms-toolbar">
        <div className="rooms-status-tabs" role="group" aria-label="Filter by room status">
          <button
            type="button"
            className="rooms-status-tab"
            aria-pressed={statusFilter === "all"}
            onClick={() => setStatusFilter("all")}
          >
            All <i>{rooms.length}</i>
          </button>
          {ROOM_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              className="rooms-status-tab"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
            >
              {STATUS_TEXT[status]} <i>{statusCounts[status] ?? 0}</i>
            </button>
          ))}
        </div>

        <div className="rooms-tools">
          <select
            className="sa-dash-input rooms-amenity-select"
            value={amenityFilter}
            onChange={(event) => setAmenityFilter(event.target.value)}
            aria-label="Filter by amenity"
          >
            <option value="">All amenities</option>
            {amenityCatalog.map((amenity) => (
              <option key={amenity} value={amenity}>{amenityLabel(amenity)}</option>
            ))}
          </select>

          <div className="sa-dash-search rooms-search">
            <Icon name="users" className="sa-dash-search-icon" />
            <input
              type="search"
              className="sa-dash-input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search room, type, or location"
              aria-label="Search rooms"
            />
          </div>

          <button
            type="button"
            className="sa-dash-filter-btn"
            aria-pressed={showDeleted}
            onClick={() => setShowDeleted((current) => !current)}
            title="Include soft-deleted rooms"
          >
            Show deleted
          </button>
        </div>
      </div>

      {loading ? (
        <div className="sa-dash-skeleton-wrap">
          <div className="sa-dash-skeleton-row" />
          <div className="sa-dash-skeleton-row" />
          <div className="sa-dash-skeleton-row" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="sa-dash-empty">
          <Icon name="room" className="sa-dash-empty-icon" />
          <p className="sa-dash-empty-title">No rooms match this view</p>
          <p className="sa-dash-empty-msg">Try another filter or create a new room.</p>
        </div>
      ) : (
        <div className="room-grid">
          {filtered.map((room) => {
            const occupancy = occupancyFor(room, reservations);
            const amenities = Array.isArray(room.amenities) ? room.amenities : [];
            return (
              <article
                key={room.room_id}
                className={`room-card${room.is_deleted ? " is-deleted" : ""}`}
              >
                <div className="room-card-head">
                  <div className="room-card-title">
                    <h3>{room.room_name}</h3>
                    <span className="room-card-type">{room.room_type || "Uncategorized"}</span>
                  </div>
                  <span
                    className={`sa-dash-badge sa-dash-badge--${
                      room.is_deleted ? "muted" : STATUS_TONE[room.status] || "muted"
                    }`}
                  >
                    {room.is_deleted ? "Deleted" : STATUS_TEXT[room.status] || room.status}
                  </span>
                </div>

                <div className="room-card-meta">
                  <span>
                    <Icon name="room" className="room-card-icon" />
                    {room.location || "No location"}
                  </span>
                  <span>
                    <Icon name="users" className="room-card-icon" />
                    {room.capacity} seats
                  </span>
                </div>

                {room.is_deleted ? (
                  <p className="room-live room-live--off">
                    <i aria-hidden="true" />
                    Hidden from booking
                  </p>
                ) : (
                  <p className={`room-live room-live--${occupancy.tone}`}>
                    <i aria-hidden="true" />
                    {occupancy.label}
                  </p>
                )}

                <div className="room-card-amenities">
                  {amenities.slice(0, 4).map((amenity) => (
                    <span key={amenity} className="room-amenity">{amenityLabel(amenity)}</span>
                  ))}
                  {amenities.length > 4 && (
                    <span className="room-amenity room-amenity--more">+{amenities.length - 4}</span>
                  )}
                  {amenities.length === 0 && (
                    <span className="room-amenity room-amenity--none">No amenities listed</span>
                  )}
                </div>

                <div className="room-card-actions">
                  <button
                    type="button"
                    className="sa-dash-btn sa-dash-btn--sm"
                    onClick={() => openDetails(room)}
                  >
                    Details
                  </button>
                  {room.is_deleted ? (
                    <button
                      type="button"
                      className="sa-dash-btn sa-dash-btn--sm"
                      onClick={() => restoreRoom(room)}
                      disabled={savingAction}
                    >
                      Restore
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="sa-dash-btn sa-dash-btn--sm"
                        onClick={() => startEdit(room)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="sa-dash-btn sa-dash-btn--sm"
                        onClick={() =>
                          askStatus(
                            room,
                            room.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                          )
                        }
                        disabled={savingAction}
                      >
                        {room.status === "ACTIVE" ? "Pause" : "Activate"}
                      </button>
                      <button
                        type="button"
                        className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger"
                        onClick={() => setPendingDelete(room)}
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(detailsRoom)}
        title={detailsRoom ? detailsRoom.room_name : "Room details"}
        onClose={() => setDetailsRoomId(null)}
      >
        {detailsRoom && (
          <div className="room-detail">
            <div className="room-detail-head">
              <div>
                <p className="room-detail-eyebrow">
                  Room #{detailsRoom.room_id} · {detailsRoom.room_type || "Uncategorized"}
                </p>
                <p className="sa-dash-muted">
                  {detailsRoom.location || "No location"} · {detailsRoom.capacity} seats
                </p>
              </div>
              <span
                className={`sa-dash-badge sa-dash-badge--${
                  detailsRoom.is_deleted ? "muted" : STATUS_TONE[detailsRoom.status] || "muted"
                }`}
              >
                {detailsRoom.is_deleted
                  ? "Deleted"
                  : STATUS_TEXT[detailsRoom.status] || detailsRoom.status}
              </span>
            </div>

            {detailsError && <p className="sa-dash-panel-error" role="alert">{detailsError}</p>}

            <section>
              <h3 className="room-section-title">Amenities</h3>
              <div className="room-card-amenities">
                {(Array.isArray(detailsRoom.amenities) ? detailsRoom.amenities : []).length ? (
                  detailsRoom.amenities.map((amenity) => (
                    <span key={amenity} className="room-amenity">{amenityLabel(amenity)}</span>
                  ))
                ) : (
                  <span className="room-amenity room-amenity--none">No amenities listed</span>
                )}
              </div>
            </section>

            <section>
              <h3 className="room-section-title">
                Today&rsquo;s schedule <span className="sa-dash-count-tag">{detailSchedule.length}</span>
              </h3>
              {detailSchedule.length ? (
                <ul className="room-schedule">
                  {detailSchedule.map((booking) => (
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
            </section>

            <section>
              <h3 className="room-section-title">
                Maintenance blackouts
                <span className="sa-dash-count-tag">{upcomingBlackouts.length}</span>
              </h3>
              {blackoutsLoading ? (
                <p className="sa-dash-muted">Loading blackouts…</p>
              ) : upcomingBlackouts.length ? (
                <ul className="room-blackouts">
                  {upcomingBlackouts.map((blackout) => (
                    <li key={blackout.blackout_id}>
                      <span className="room-blackout-when">
                        {fmtDate(blackout.start_date)} {fmtTime(blackout.start_time)} →{" "}
                        {fmtDate(blackout.end_date)} {fmtTime(blackout.end_time)}
                      </span>
                      <span className="sa-dash-muted">{blackout.reason}</span>
                      <button
                        type="button"
                        className="sa-dash-link"
                        onClick={() => removeBlackout(blackout)}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="sa-dash-muted">No upcoming blackouts.</p>
              )}

              {blackoutError && <p className="room-inline-error" role="alert">{blackoutError}</p>}

              {detailsRoom.status === "INACTIVE" || detailsRoom.is_deleted ? (
                <p className="sa-dash-muted">
                  Activate this room before scheduling a maintenance blackout.
                </p>
              ) : (
                <form className="room-blackout-form" onSubmit={addBlackout}>
                  <div className="room-blackout-row">
                  <label>
                    Start date
                    <input
                      type="date"
                      value={blackoutDraft.start_date}
                      onChange={(event) =>
                        setBlackoutDraft({ ...blackoutDraft, start_date: event.target.value })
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
                        setBlackoutDraft({ ...blackoutDraft, end_date: event.target.value })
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
                        setBlackoutDraft({ ...blackoutDraft, start_time: event.target.value })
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
                        setBlackoutDraft({ ...blackoutDraft, end_time: event.target.value })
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
                          setBlackoutDraft({ ...blackoutDraft, reason: event.target.value })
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
            </section>

            <section>
              <h3 className="room-section-title">Change history</h3>
              {historyLoading ? (
                <p className="sa-dash-muted">Loading history…</p>
              ) : history.length ? (
                <ol className="room-history">
                  {history.map((entry) => (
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
            </section>

            <div className="sa-dash-form-actions">
              {detailsRoom.is_deleted ? (
                <button
                  type="button"
                  className="sa-dash-btn sa-dash-btn--sm"
                  onClick={() => restoreRoom(detailsRoom)}
                  disabled={savingAction}
                >
                  Restore room
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="sa-dash-btn sa-dash-btn--sm"
                    onClick={() => startEdit(detailsRoom)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="sa-dash-btn sa-dash-btn--sm"
                    onClick={() =>
                      askStatus(
                        detailsRoom,
                        detailsRoom.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                      )
                    }
                    disabled={savingAction}
                  >
                    {detailsRoom.status === "ACTIVE" ? "Deactivate" : "Activate"}
                  </button>
                  <button
                    type="button"
                    className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger"
                    onClick={() => {
                      setPendingDelete(detailsRoom);
                      setDetailsRoomId(null);
                    }}
                  >
                    Delete room
                  </button>
                </>
              )}
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm"
                onClick={() => setDetailsRoomId(null)}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(editRoom)}
        title={editRoom ? `Edit room · ${editRoom.room_name}` : "Edit room"}
        onClose={() => {
          if (!savingRoom) setEditRoom(null);
        }}
        className="rooms-edit-modal"
      >
        {editRoom && (
          <RoomForm
            value={editDraft}
            onChange={setEditDraft}
            onSubmit={requestEdit}
            onCancel={() => setEditRoom(null)}
            submitLabel="Save changes"
            saving={savingRoom}
            typeOptions={typeOptions}
            locationOptions={locationOptions}
            amenityOptions={amenityCatalog}
          />
        )}
      </Modal>

      <Modal
        open={createOpen}
        title="Create room"
        onClose={() => {
          if (!savingRoom) setCreateOpen(false);
        }}
      >
        <RoomForm
          value={newRoom}
          onChange={setNewRoom}
          onSubmit={handleCreate}
          onCancel={() => setCreateOpen(false)}
          submitLabel="Create room"
          saving={savingRoom}
          typeOptions={typeOptions}
          locationOptions={locationOptions}
          amenityOptions={amenityCatalog}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this room?"
        message={
          pendingDelete
            ? `${pendingDelete.room_name} will be hidden from booking. Turn on "Show deleted" to restore it later.`
            : ""
        }
        confirmLabel="Delete room"
        variant="danger"
        loading={deleting}
        loadingLabel="Deleting…"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        title="Change room status?"
        message={
          pendingStatus
            ? (
              <>
                <span>
                  Set <strong>{pendingStatus.room.room_name}</strong> to{" "}
                  <strong>{STATUS_TEXT[pendingStatus.status]}</strong>?
                </span>
                {statusError && (
                  <span className="rooms-confirm-error" role="alert">{statusError}</span>
                )}
              </>
            )
            : ""
        }
        confirmLabel="Change status"
        variant="primary"
        loading={savingAction}
        loadingLabel="Updating…"
        onConfirm={confirmStatus}
        onCancel={() => setPendingStatus(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingEdit)}
        title="Save changes?"
        message={
          pendingEdit
            ? (
              <>
                <span>
                  You are about to update <strong>{pendingEdit.room.room_name}</strong>.
                </span>
                <div className="rooms-save-changes">
                  {pendingEdit.changes.map((change) => (
                    <div key={change.label} className="rooms-save-change">
                      <span>{change.label}</span>
                      <strong>{change.from} → {change.to}</strong>
                    </div>
                  ))}
                </div>
                {saveError && (
                  <span className="rooms-save-error" role="alert">{saveError}</span>
                )}
              </>
            )
            : ""
        }
        confirmLabel="Save changes"
        variant="primary"
        loading={savingRoom}
        loadingLabel="Saving…"
        onConfirm={saveEdit}
        onCancel={closeEditConfirm}
      />
    </main>
  );
}
