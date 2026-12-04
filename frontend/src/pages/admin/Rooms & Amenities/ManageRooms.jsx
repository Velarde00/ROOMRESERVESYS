import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import {
  ROOM_STATUSES,
  STATUS_TEXT,
  BASE_AMENITIES,
  amenityLabel,
  todayKey,
  emptyRoom,
  emptyBlackout,
  normalizeRoom,
  buildRoomChanges,
  occupancyFor,
  roomAvailability,
} from "./roomUtils.js";
import RoomForm from "./RoomForm.jsx";
import RoomRow from "./RoomRow.jsx";
import RoomDetailPanel from "./RoomDetailPanel.jsx";
import PaginationControls from "./PaginationControls.jsx";
import { getPageCount, getPageItems, normalizePage } from "./pagination.js";
import "./ManageRooms.css";
import API_URL from "@/config/api.js";

const ROOM_PAGE_SIZE = 5;

const AVAILABILITY_MATCH = {
  AVAILABLE: (status) => status === "AVAILABLE",
  IN_USE: (status) => status === "IN_USE",
  MAINTENANCE: (status) => status === "MAINTENANCE",
  INACTIVE: (status) => status === "INACTIVE",
};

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
  const [availabilityFilter, setAvailabilityFilter] = useState("all");
  const [amenityFilters, setAmenityFilters] = useState([]);
  const [showDeleted, setShowDeleted] = useState(false);
  const [roomPage, setRoomPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterRef = useRef(null);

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

  const allAmenityOptions = useMemo(() => {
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

  const roomTone = new Map(
    rooms.map((room) => [room.room_id, roomAvailability(room)]),
  );

  const availabilityCounts = liveRooms.reduce(
    (acc, room) => {
      const status = roomTone.get(room.room_id);
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    },
    {},
  );

  const activeCount = statusCounts.ACTIVE;
  const availableNow = availabilityCounts.AVAILABLE || 0;
  const inUseNow = availabilityCounts.IN_USE || 0;
  const maintenanceNow = availabilityCounts.MAINTENANCE || 0;
  const inactiveNow = availabilityCounts.INACTIVE || 0;
  const utilization = activeCount
    ? Math.round((inUseNow / activeCount) * 100)
    : 0;

  const filtered = rooms
    .filter((room) => statusFilter === "all" || room.status === statusFilter)
    .filter((room) =>
      amenityFilters.length
        ? amenityFilters.every((amenity) => (room.amenities || []).includes(amenity))
        : true,
    )
    .filter((room) => {
      if (availabilityFilter === "all") return true;
      const match = AVAILABILITY_MATCH[availabilityFilter];
      return match ? match(roomTone.get(room.room_id)) : true;
    })
    .filter((room) => {
      if (!search.trim()) return true;
      const haystack = `${room.room_name} ${room.location} ${room.room_type} ${room.room_id}`;
      return haystack.toLowerCase().includes(search.trim().toLowerCase());
    });

  const roomPageCount = getPageCount(filtered, ROOM_PAGE_SIZE);
  const currentRoomPage = normalizePage(roomPage, roomPageCount);
  const visibleRooms = getPageItems(filtered, currentRoomPage, ROOM_PAGE_SIZE);

  const stats = [
    {
      key: "AVAILABLE",
      label: "Available",
      value: availableNow,
      sub: `of ${liveRooms.length} rooms`,
      tone: "available",
      icon: "checkCircle",
    },
    {
      key: "IN_USE",
      label: "In use",
      value: inUseNow,
      sub: activeCount ? `${utilization}% of active` : "no active rooms",
      tone: "busy",
      icon: "users",
    },
    {
      key: "MAINTENANCE",
      label: "Under maintenance",
      value: maintenanceNow,
      sub: "out of service",
      tone: "off",
      icon: "wrench",
    },
    {
      key: "INACTIVE",
      label: "Inactive",
      value: inactiveNow,
      sub: "hidden from booking",
      tone: "soon",
      icon: "room",
    },
  ];

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== "all" ||
    availabilityFilter !== "all" ||
    amenityFilters.length > 0 ||
    showDeleted;

  function clearFilters() {
    setRoomPage(1);
    setSearch("");
    setStatusFilter("all");
    setAvailabilityFilter("all");
    setAmenityFilters([]);
    setShowDeleted(false);
  }

  function toggleAmenityFilter(amenity) {
    setRoomPage(1);
    setAmenityFilters((prev) =>
      prev.includes(amenity) ? prev.filter((item) => item !== amenity) : [...prev, amenity],
    );
  }

  const activeFilterCount = amenityFilters.length + (showDeleted ? 1 : 0);

  useEffect(() => {
    if (!filtersOpen) return;
    function handlePointer(event) {
      if (filterRef.current && !filterRef.current.contains(event.target)) {
        setFiltersOpen(false);
      }
    }
    function handleKey(event) {
      if (event.key === "Escape") setFiltersOpen(false);
    }
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [filtersOpen]);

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

  function toggleDetails(room) {
    if (detailsRoomId === room.room_id) setDetailsRoomId(null);
    else openDetails(room);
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
    <main className="sa-dash rooms-page">
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">College Administration</p>
          <h1 className="sa-dash-title">Rooms &amp; Amenities</h1>
        </div>
        <div className="sa-dash-header-side">
          <button type="button" className="sa-dash-btn" onClick={() => setCreateOpen(true)}>
            Create room
          </button>
        </div>
      </header>

      {error && <p className="sa-dash-panel-error" role="alert">{error}</p>}
      {toast && (
        <p className="rooms-toast" role="status">
          {toast}
        </p>
      )}

      <section className="sa-dash-kpis" aria-label="Room metrics">
        {stats.map((stat) => (
          <button
            key={stat.key}
            type="button"
            className={`sa-dash-kpi sa-dash-kpi--${stat.tone}${
              availabilityFilter === stat.key ? " is-active" : ""
            }`}
            aria-pressed={availabilityFilter === stat.key}
            onClick={() => {
              setRoomPage(1);
              setAvailabilityFilter((current) =>
                current === stat.key ? "all" : stat.key,
              );
            }}
          >
            <span className="sa-dash-kpi-label">{stat.label}</span>
            <span className="sa-dash-kpi-value">{stat.value}</span>
            <span className="sa-dash-kpi-sub">{stat.sub}</span>
            <span className="sa-dash-kpi-icon">
              <Icon name={stat.icon} />
            </span>
          </button>
        ))}
      </section>

      <div className="rooms-toolbar">
        <div className="rooms-status-tabs" role="group" aria-label="Filter by room status">
          <button
            type="button"
            className="rooms-status-tab"
            aria-pressed={statusFilter === "all"}
            onClick={() => {
              setRoomPage(1);
              setStatusFilter("all");
            }}
          >
            All <i>{rooms.length}</i>
          </button>
          {ROOM_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              className="rooms-status-tab"
              aria-pressed={statusFilter === status}
              onClick={() => {
                setRoomPage(1);
                setStatusFilter(status);
              }}
            >
              {STATUS_TEXT[status]} <i>{statusCounts[status] ?? 0}</i>
            </button>
          ))}
        </div>

        <div className="rooms-tools">
          <div className="sa-dash-search rooms-search">
            <Icon name="search" className="sa-dash-search-icon" />
            <input
              type="search"
              className="sa-dash-input"
              value={search}
              onChange={(event) => {
                setRoomPage(1);
                setSearch(event.target.value);
              }}
              placeholder="Search room, type, or location"
              aria-label="Search rooms"
            />
          </div>

          <div className="rooms-filter" ref={filterRef}>
            <button
              type="button"
              className="rooms-filter-btn"
              aria-expanded={filtersOpen}
              aria-haspopup="dialog"
              onClick={() => setFiltersOpen((current) => !current)}
            >
              Filters
              {activeFilterCount > 0 && (
                <span className="rooms-filter-count">{activeFilterCount}</span>
              )}
            </button>

            {filtersOpen && (
              <div className="rooms-filter-popover" role="dialog" aria-label="Filters">
                <div className="rooms-filter-section">
                  <span className="rooms-filter-label">Amenities</span>
                  <div className="rooms-filter-grid">
                    {allAmenityOptions.map((amenity) => (
                      <button
                        key={amenity}
                        type="button"
                        className="rooms-filter-option"
                        aria-pressed={amenityFilters.includes(amenity)}
                        onClick={() => toggleAmenityFilter(amenity)}
                      >
                        <span className="rooms-filter-box" aria-hidden="true" />
                        {amenityLabel(amenity)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rooms-filter-divider" />

                <button
                  type="button"
                  className="rooms-filter-switch"
                  role="switch"
                  aria-checked={showDeleted}
                  onClick={() => {
                    setRoomPage(1);
                    setShowDeleted((current) => !current);
                  }}
                >
                  <span className="rooms-filter-switch-track" aria-hidden="true">
                    <span className="rooms-filter-switch-thumb" />
                  </span>
                  Show deleted
                </button>

                <div className="rooms-filter-footer">
                  <button
                    type="button"
                    className="rooms-filter-clear"
                    onClick={clearFilters}
                    disabled={!hasActiveFilters && !showDeleted}
                  >
                    Clear all
                  </button>
                  <button
                    type="button"
                    className="rooms-filter-done"
                    onClick={() => setFiltersOpen(false)}
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rooms-table-wrap">
          <div className="rooms-skeleton">
            <div className="rooms-skeleton-row" />
            <div className="rooms-skeleton-row" />
            <div className="rooms-skeleton-row" />
            <div className="rooms-skeleton-row" />
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="sa-dash-empty">
          <Icon name="room" className="sa-dash-empty-icon" />
          <p className="sa-dash-empty-title">No rooms match this view</p>
          <p className="sa-dash-empty-msg">Try another filter or create a new room.</p>
        </div>
      ) : (
        <div className="rooms-table-wrap">
          <table className="rooms-table">
            <thead>
              <tr>
                <th className="rooms-th-chevron" aria-hidden="true" />
                <th>Room</th>
                <th>Status</th>
                <th>Availability</th>
                <th>Seats</th>
              </tr>
            </thead>
            <tbody>
              {visibleRooms.map((room) => {
                const occupancy = occupancyFor(room);
                const expanded = detailsRoomId === room.room_id;
                return (
                  <RoomRow
                    key={room.room_id}
                    room={room}
                    occupancy={occupancy}
                    expanded={expanded}
                    onToggle={() => toggleDetails(room)}
                    detail={
                      expanded ? (
                        <RoomDetailPanel
                          room={room}
                          onEdit={() => startEdit(room)}
                          onStatus={() =>
                            askStatus(room, room.status === "ACTIVE" ? "INACTIVE" : "ACTIVE")
                          }
                          onDelete={() => setPendingDelete(room)}
                          onRestore={() => restoreRoom(room)}
                          savingAction={savingAction}
                          schedule={detailSchedule}
                          blackouts={upcomingBlackouts}
                          blackoutsLoading={blackoutsLoading}
                          history={history}
                          historyLoading={historyLoading}
                          error={detailsError}
                          blackoutError={blackoutError}
                          blackoutDraft={blackoutDraft}
                          onBlackoutDraftChange={setBlackoutDraft}
                          onAddBlackout={addBlackout}
                          onRemoveBlackout={removeBlackout}
                          onClose={() => setDetailsRoomId(null)}
                        />
                      ) : null
                    }
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!loading && (
        <div className="rooms-list-footer">
          <span>
            {filtered.length
              ? `Showing ${(currentRoomPage - 1) * ROOM_PAGE_SIZE + 1}–${Math.min(
                currentRoomPage * ROOM_PAGE_SIZE,
                filtered.length,
              )} of ${filtered.length} rooms`
              : "No rooms to show"}
          </span>
          <PaginationControls
            page={currentRoomPage}
            pageCount={roomPageCount}
            onPageChange={setRoomPage}
            label="Room list"
          />
        </div>
      )}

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
            amenityOptions={allAmenityOptions}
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
          amenityOptions={allAmenityOptions}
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