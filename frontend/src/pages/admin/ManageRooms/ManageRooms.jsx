import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/context/useAuth.js";
import Modal from "@/components/Modal.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import "@/pages/admin/Components/Buttons.css";
import "@/pages/admin/Components/Status.css";
import "./ManageRooms.css";
import "./amenities.css";
import API_URL from "@/config/api.js";
import { apiErrorMessage } from "@/services/api.js";
import { createRoomBlackout, deleteRoomBlackout, getRoomBlackouts } from "@/services/roomBlackoutService.js";

const today = new Date().toISOString().slice(0, 10);
const PAGE_SIZE = 7;
const ROOM_STATUSES = ["ACTIVE", "MAINTENANCE", "INACTIVE"];
const EMPTY_ROOM = {
  room_name: "",
  // Room type field
  room_type: "",
  location: "",
  capacity: 30,
  status: "ACTIVE",
  amenities: [],
};
const normalizeRoom = (room) => ({
  ...room,
  room_name: room.room_name.trim(),
  // Normalize room type
  room_type: room.room_type.trim(),
  location: room.location.trim(),
  capacity: Number(room.capacity),
  amenities: Array.isArray(room.amenities) ? room.amenities : [],
});

// Display labels and formatting helpers.
const BADGES = {
  ACTIVE: ["Active", "approved"],
  MAINTENANCE: ["Maintenance", "in-use"],
  INACTIVE: ["Inactive", "declined"],
  AVAILABLE: ["Available", "available"],
  RESERVED: ["Reserved", "reserved"],
  IN_USE: ["In use", "in-use"],
  PENDING: ["PENDING", "pending"],
  APPROVED: ["APPROVED", "approved"],
  REJECTED: ["REJECTED", "declined"],
  CANCELLED: ["CANCELLED", "declined"],
  // DONE badge label
  DONE: ["Completed", "completed"],
};

const fmtTime = (t) => {
  if (!t) return "—";
  const [h, m] = t.split(":");
  return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`;
};

const fmtDate = (d) =>
  d
    ? new Date(`${d}T00:00:00`).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "—";

const Badge = ({ value }) => {
  const [label, css] = BADGES[value] || [value, ""];
  return <span className={`admin-status ${css}`}>{label}</span>;
};

// Keep the page in range and return its rows.
function paginate(items, page, size) {
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pageCount);
  return {
    pageCount,
    current,
    visible: items.slice((current - 1) * size, current * size),
  };
}

// Calculate occupancy from today's approved reservations.
function occupancyOf(roomId, reservations) {
  const now = new Date().toTimeString().slice(0, 5);
  const todayApproved = reservations.filter(
    (r) =>
      r.room_id === roomId &&
      r.reservation_date === today &&
      r.status === "APPROVED",
  );
  if (todayApproved.some((r) => r.start_time <= now && r.end_time > now))
    return "IN_USE";
  if (todayApproved.some((r) => r.start_time > now)) return "RESERVED";
  return "AVAILABLE";
}

// Reusable pagination and room form.
function Pager({ page, pageCount, onChange, label }) {
  const first = Math.max(1, Math.min(page, pageCount - 2));
  const pages = Array.from(
    { length: Math.min(3, pageCount) },
    (_, i) => first + i,
  );
  return (
    <nav className="table-pagination" aria-label={label}>
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
      >
        {"<"}
      </button>
      {pages.map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-current={page === n ? "page" : undefined}
        >
          {n}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= pageCount}
        aria-label="Next page"
      >
        {">"}
      </button>
    </nav>
  );
}

function RoomForm({
  value,
  onChange,
  onSubmit,
  onCancel,
  submitLabel,
  isCreate,
  savingRoom = false,
}) {
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  
  const AMENITIES = [
    "AIRCON",
    "PROJECTOR",
    "SOUND_SYSTEM",
    "PC_WORKSTATIONS",
    "WHITEBOARD",
    "MICROPHONE",
    "INTERNET",
    "WIFI",
  ];
  
  const toggleAmenity = (amenity) => {
    onChange({
      ...value,
      amenities: value.amenities.includes(amenity)
        ? value.amenities.filter(a => a !== amenity)
        : [...value.amenities, amenity]
    });
  };
  
  return (
    <form onSubmit={onSubmit} className="room-form">
      <label className="modal-field">
        <span>Room Name</span>
        <input
          type="text"
          required
          maxLength={100}
          value={value.room_name}
          onChange={set("room_name")}
          placeholder={isCreate ? "e.g. Conference C, Room 301" : undefined}
        />
      </label>
      {/* Room type field */}
      <label className="modal-field">
        <span>Room Type</span>
        <input
          type="text"
          required
          maxLength={50}
          value={value.room_type}
          onChange={set("room_type")}
          placeholder={isCreate ? "e.g. Laboratory" : undefined}
        />
      </label>
      <label className="modal-field">
        <span>Location</span>
        <input
          type="text"
          required
          maxLength={100}
          value={value.location}
          onChange={set("location")}
          placeholder={isCreate ? "e.g. Science Hall, 2F" : undefined}
        />
      </label>
      <div className="form-row-2">
        <label className="modal-field">
          <span>Capacity (seats)</span>
          <input
            type="number"
            min="1"
            required
            value={value.capacity}
            onChange={set("capacity")}
          />
        </label>
        <label className="modal-field">
          <span>Room Status</span>
          <select value={value.status} onChange={set("status")}>
            {ROOM_STATUSES.map((s) => (
              <option key={s} value={s}>
                {BADGES[s][0]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="modal-field">
        <span>Amenities</span>
        <div className="amenities-grid">
          {AMENITIES.map(amenity => (
            <label key={amenity} className="amenity-checkbox">
              <input
                type="checkbox"
                checked={value.amenities.includes(amenity)}
                onChange={() => toggleAmenity(amenity)}
              />
              {amenity.replace(/_/g, " ")}
            </label>
          ))}
        </div>
      </div>
      <div className="modal-actions">
        <button type="button" className="modal-cancel" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="submit"
          className="modal-submit-create"
          disabled={savingRoom}
        >
          {savingRoom ? "Saving..." : submitLabel}
        </button>
      </div>
    </form>
  );
}

export default function RoomControl() {
  const { user } = useAuth();
  const [savingRoom, setSavingRoom] = useState(false);
  const [rooms, setRooms] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [resPage, setResPage] = useState(1);
  const [toast, setToast] = useState("");

  // Selected rooms control which modal is open.
  const [detailsRoom, setDetailsRoom] = useState(null);
  const [logRoom, setLogRoom] = useState(null);
  const [editRoom, setEditRoom] = useState(null);
  const [editDraft, setEditDraft] = useState(EMPTY_ROOM);
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoom, setNewRoom] = useState(EMPTY_ROOM);
  const [blackoutRoom, setBlackoutRoom] = useState(null);
  const [blackouts, setBlackouts] = useState([]);
  const [blackoutError, setBlackoutError] = useState("");
  const [blackoutLoading, setBlackoutLoading] = useState(false);
  const [blackoutDraft, setBlackoutDraft] = useState({ start_date: today, end_date: today, start_time: "07:00", end_time: "08:00", reason: "" });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const collegeId = user?.college_id || null;
      const roomsUrl = collegeId ? `${API_URL}/rooms?college_id=${collegeId}` : `${API_URL}/rooms`;

      const [roomsRes, reservationsRes] = await Promise.all([
        fetch(roomsUrl, {
          credentials: "include",
        }),
        fetch(`${API_URL}/reservations`, {
          credentials: "include",
        }),
      ]);

      if (!roomsRes.ok || !reservationsRes.ok) {
        throw new Error("Failed to load rooms or reservations.");
      }

      const roomsData = await roomsRes.json();
      const reservationsData = await reservationsRes.json();

      setRooms(
        Array.isArray(roomsData) ? roomsData : (roomsData.rooms ?? []),
      );
      setReservations(
        Array.isArray(reservationsData)
          ? reservationsData
          : (reservationsData.reservations ?? []),
      );
    } catch (err) {
      setError(err.message || "Unable to load room data.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const loadDataAsync = async () => {
      await loadData();
    };
    loadDataAsync();
  }, [loadData]);

  useEffect(() => {
    if (!blackoutRoom) return;
    const timer = setTimeout(() => {
      setBlackoutLoading(true);
      setBlackoutError("");
      getRoomBlackouts(blackoutRoom.room_id)
        .then((data) => setBlackouts(data.blackouts || []))
        .catch((err) => setBlackoutError(apiErrorMessage(err)))
        .finally(() => setBlackoutLoading(false));
    }, 0);
    return () => clearTimeout(timer);
  }, [blackoutRoom]);

  // Clear success messages after four seconds.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Search and paginate rooms and reservations.
  const filtered = rooms
    .map((room) => ({
      ...room,
      occupancy: occupancyOf(room.room_id, reservations),
    }))
    .filter((r) =>
      `${r.room_name} ${r.location} ${r.room_id}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    );

  const roomPages = paginate(filtered, page, PAGE_SIZE);
  const roomReservations = reservations.filter(
    (r) => r.room_id === logRoom?.room_id,
  );
  const resPages = paginate(roomReservations, resPage, PAGE_SIZE);

  const todayBookings = detailsRoom
    ? reservations.filter(
        (r) =>
          r.room_id === detailsRoom.room_id && r.reservation_date === today,
      ).length
    : 0;

  // Create or update a room.

  async function handleCreate(e) {
    e.preventDefault();

    // Prevent duplicate submissions.
    if (savingRoom) return;

    try {
      setSavingRoom(true);
      setError("");

      const payload = normalizeRoom(newRoom);

      const response = await fetch(`${API_URL}/rooms`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || data.error || "Failed to create room.");
      }

      // The backend returns the actual database record.
      const created = data.room ?? data;

      if (created.room_id == null) {
        throw new Error("Room was created, but no room ID was returned.");
      }

      // Update this page using the database record, not a fake ID.
      setRooms((prev) => [...prev, created]);
      setNewRoom({ ...EMPTY_ROOM });
      setCreateOpen(false);
      setPage(1);
      setToast(`${created.room_name} created successfully.`);
    } catch (err) {
      setError(err.message || "Unable to create room.");
    } finally {
      setSavingRoom(false);
    }
  }

  async function handleEdit(e) {
    e.preventDefault();
    const updated = normalizeRoom(editDraft);
    try {
      setSavingRoom(true);
      const response = await fetch(`${API_URL}/rooms/${editRoom.room_id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Failed to update room.");
      setRooms((prev) => prev.map((r) => r.room_id === editRoom.room_id ? data : r));
      setEditRoom(null);
      setToast(`${data.room_name} updated.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingRoom(false);
    }
  }

  async function addBlackout(event) {
    event.preventDefault();
    try {
      setBlackoutError("");
      const data = await createRoomBlackout(blackoutRoom.room_id, blackoutDraft);
      setBlackouts((current) => [...current, data.blackout]);
      setBlackoutDraft({ start_date: today, end_date: today, start_time: "07:00", end_time: "08:00", reason: "" });
    } catch (err) {
      setBlackoutError(err.data?.error || apiErrorMessage(err));
    }
  }

  async function removeBlackout(blackout) {
    if (!window.confirm(`Delete blackout: ${blackout.reason}?`)) return;
    try {
      setBlackoutError("");
      await deleteRoomBlackout(blackout.blackout_id);
      setBlackouts((current) => current.filter((item) => item.blackout_id !== blackout.blackout_id));
    } catch (err) {
      setBlackoutError(apiErrorMessage(err));
    }
  }

  return (
    <main className="room-control">
      {loading && <p>Loading rooms...</p>}
      {error && <p role="alert">{error}</p>}
      <section className="room-panel">
        <header className="room-heading-row">
          <div className="room-heading">
            <p>ROOMS</p>
            <PageHeading level={2} icon="room">Room control</PageHeading>
          </div>
          <div className="room-heading-actions">
            <label className="room-search">
              <span>Search</span>
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Room name or location"
              />
            </label>
            <button
              className="admin-add-button"
              type="button"
              onClick={() => setCreateOpen(true)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Create room
            </button>
          </div>
        </header>

        <div className="room-board">
          <div className="room-table-wrap">
            <table className="room-table">
              <colgroup>
                {[26, 28, 14, 14, 18].map((w) => (
                  <col key={w} style={{ width: `${w}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th>Room</th>
                  <th>Location</th>
                  <th>Occupancy</th>
                  <th>Status</th>
                  <th className="room-action-header">Action</th>
                </tr>
              </thead>
              <tbody>
                {roomPages.visible.map((room) => (
                  <tr key={room.room_id}>
                    <td className="room-name-cell">
                      <span className="room-name-code">{room.room_name}</span>
                      <small className="room-name-sub">
                        {room.capacity} seats
                      </small>
                    </td>
                    <td title={room.location}>{room.location}</td>
                    <td>
                      <Badge value={room.occupancy} />
                    </td>
                    <td>
                      <Badge value={room.status} />
                    </td>
                    <td className="room-action-cell">
                      <div className="room-actions">
                        <button
                          type="button"
                          className="room-details-btn"
                          onClick={() => setDetailsRoom(room)}
                          title={`View ${room.room_name}`}
                        >
                          <span className="details-dots">•••</span>
                        </button>
                        <button
                          type="button"
                          className="room-secondary-btn"
                          onClick={() => {
                            setEditDraft({
                              room_name: room.room_name,
                              // Load room type
                              room_type: room.room_type ?? "",
                              capacity: room.capacity,
                              location: room.location,
                              status: room.status,
                            });
                            setEditRoom(room);
                          }}
                          title="Edit room"
                        >
                          Edit
                        </button>
                        <button type="button" className="room-secondary-btn" onClick={() => setBlackoutRoom(room)}>
                          Blackouts
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

                {!roomPages.visible.length && (
                  <tr className="room-empty-row">
                    <td className="room-empty" colSpan="5">
                      {search
                        ? "No rooms match your search."
                        : "No rooms found."}
                    </td>
                  </tr>
                )}

                {Array.from(
                  {
                    length: roomPages.visible.length
                      ? PAGE_SIZE - roomPages.visible.length
                      : 0,
                  },
                  (_, i) => (
                    <tr
                      className="room-filler"
                      aria-hidden="true"
                      key={`filler-${i}`}
                    >
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
          <Pager
            page={roomPages.current}
            pageCount={roomPages.pageCount}
            onChange={setPage}
            label="Room table pages"
          />
        </div>
      </section>

      {toast && (
        <p className="room-toast" role="status">
          {toast}
        </p>
      )}

      <Modal
        open={!!detailsRoom}
        title={`Room Details · ${detailsRoom?.room_name ?? ""}`}
        onClose={() => setDetailsRoom(null)}
      >
        {detailsRoom && (
          <div className="room-detail-modal">
            <div className="detail-status-banner">
              <span className="detail-banner-label">Occupancy</span>
              <Badge value={detailsRoom.occupancy} />
            </div>
            <dl className="detail-grid">
              <div className="detail-item">
                <dt>Room Name</dt>
                <dd>{detailsRoom.room_name}</dd>
              </div>
              <div className="detail-item">
                <dt>Room ID</dt>
                <dd>#{detailsRoom.room_id}</dd>
              </div>
              <div className="detail-item">
                <dt>Location</dt>
                <dd>{detailsRoom.location}</dd>
              </div>
              <div className="detail-item">
                <dt>Capacity</dt>
                <dd>{detailsRoom.capacity} seats</dd>
              </div>
              <div className="detail-item">
                <dt>Room Status</dt>
                <dd>
                  <Badge value={detailsRoom.status} />
                </dd>
              </div>
              <div className="detail-item">
                <dt>Today's Bookings</dt>
                <dd>
                  {todayBookings} reservation{todayBookings !== 1 ? "s" : ""}
                </dd>
              </div>
            </dl>
            <div className="modal-actions">
              <button
                type="button"
                className="modal-cancel"
                onClick={() => setDetailsRoom(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="modal-submit-create"
                onClick={() => {
                  setLogRoom(detailsRoom);
                  setResPage(1);
                  setDetailsRoom(null);
                }}
              >
                View Reservations
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!editRoom}
        title={`Edit Room · ${editRoom?.room_name ?? ""}`}
        onClose={() => setEditRoom(null)}
      >
        {editRoom && (
          <RoomForm
            value={editDraft}
            onChange={setEditDraft}
            onSubmit={handleEdit}
            onCancel={() => setEditRoom(null)}
            submitLabel="Save Changes"
          />
        )}
      </Modal>

      <Modal
        open={!!logRoom}
        title={`Reservations · ${logRoom?.room_name ?? ""}`}
        onClose={() => setLogRoom(null)}
      >
        {logRoom && (
          <div className="room-detail-modal">
            <p className="logs-summary-text">
              All reservations for <strong>{logRoom.room_name}</strong> (
              {logRoom.location}) · {roomReservations.length} record
              {roomReservations.length !== 1 ? "s" : ""}.
            </p>
            {resPages.visible.length ? (
              <ul className="logs-list">
                {resPages.visible.map((r) => (
                  <li className="log-entry" key={r.reservation_id}>
                    <div className="log-entry-head">
                      <span className="log-requester">{r.requester}</span>
                      <Badge value={r.status} />
                    </div>
                    <span className="log-entry-meta">
                      {r.school_id} · {fmtDate(r.reservation_date)} ·{" "}
                      {fmtTime(r.start_time)} – {fmtTime(r.end_time)}
                    </span>
                    <span className="log-purpose" title={r.purpose}>
                      {r.purpose}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="logs-empty">
                No reservations recorded for this room.
              </p>
            )}
            <Pager
              page={resPages.current}
              pageCount={resPages.pageCount}
              onChange={setResPage}
              label="Reservation log pages"
            />
            <div className="modal-actions">
              <button
                type="button"
                className="modal-cancel"
                onClick={() => setLogRoom(null)}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={createOpen}
        title="Create New Room"
        onClose={() => setCreateOpen(false)}
      >
        <RoomForm
          value={newRoom}
          onChange={setNewRoom}
          onSubmit={handleCreate}
          onCancel={() => setCreateOpen(false)}
          submitLabel="Save Room"
          isCreate
          savingRoom={savingRoom}
        />
      </Modal>

      <Modal open={!!blackoutRoom} title={`Blackouts · ${blackoutRoom?.room_name ?? ""}`} onClose={() => setBlackoutRoom(null)}>
        {blackoutRoom && <div className="room-detail-modal">
          {blackoutError && <p role="alert">{blackoutError}</p>}
          <form className="room-form" onSubmit={addBlackout}>
            <div className="form-row-2"><label className="modal-field"><span>Start date</span><input type="date" value={blackoutDraft.start_date} onChange={(e) => setBlackoutDraft({ ...blackoutDraft, start_date: e.target.value })} required /></label><label className="modal-field"><span>End date</span><input type="date" value={blackoutDraft.end_date} onChange={(e) => setBlackoutDraft({ ...blackoutDraft, end_date: e.target.value })} required /></label><label className="modal-field"><span>Start time</span><input type="time" value={blackoutDraft.start_time} onChange={(e) => setBlackoutDraft({ ...blackoutDraft, start_time: e.target.value })} required /></label><label className="modal-field"><span>End time</span><input type="time" value={blackoutDraft.end_time} onChange={(e) => setBlackoutDraft({ ...blackoutDraft, end_time: e.target.value })} required /></label></div>
            <label className="modal-field"><span>Reason</span><input value={blackoutDraft.reason} onChange={(e) => setBlackoutDraft({ ...blackoutDraft, reason: e.target.value })} required /></label>
            <button className="modal-submit-create">Add blackout</button>
          </form>
          <h3 style={{ marginTop: 18 }}>Scheduled blackouts</h3>
          {blackoutLoading ? <p>Loading blackouts...</p> : blackouts.length ? <ul className="logs-list">{blackouts.map((blackout) => <li className="log-entry" key={blackout.blackout_id}><span>{blackout.start_date} {blackout.start_time} to {blackout.end_date} {blackout.end_time}</span><span>{blackout.reason}</span><button className="room-secondary-btn" onClick={() => removeBlackout(blackout)}>Delete</button></li>)}</ul> : <p className="logs-empty">No blackouts scheduled.</p>}
        </div>}
      </Modal>
    </main>
  );
}
