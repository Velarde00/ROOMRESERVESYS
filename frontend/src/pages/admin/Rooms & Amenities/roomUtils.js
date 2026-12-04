export const ROOM_STATUSES = ["ACTIVE", "MAINTENANCE", "INACTIVE"];

export const STATUS_TEXT = { ACTIVE: "Active", MAINTENANCE: "Maintenance", INACTIVE: "Inactive" };

export const STATUS_TONE = { ACTIVE: "active", MAINTENANCE: "warning", INACTIVE: "suspended" };

export const BASE_AMENITIES = [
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

export const todayKey = () => new Date().toLocaleDateString("en-CA");

export const fmtTime = (value) => {
  if (!value) return "—";
  const [hour, minute] = String(value).split(":");
  const h = Number(hour);
  return `${h % 12 || 12}:${minute} ${h < 12 ? "AM" : "PM"}`;
};

export const fmtDate = (value) => {
  if (!value) return "—";
  const date = new Date(`${String(value).slice(0, 10)}T00:00`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
};

export const fmtStamp = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
};

export const amenityLabel = (value) => String(value).replace(/_/g, " ");

export function resolveRoomOption(options, draft) {
  const candidate = String(draft ?? "").trim();
  if (!candidate) return null;
  return options.find((option) => option.toLowerCase() === candidate.toLowerCase()) ?? candidate;
}

export const emptyRoom = () => ({
  room_name: "",
  room_type: "",
  location: "",
  capacity: 30,
  status: "ACTIVE",
  amenities: [],
});

export const emptyBlackout = () => {
  const day = todayKey();
  return { start_date: day, end_date: day, start_time: "07:00", end_time: "08:00", reason: "" };
};

export const normalizeRoom = (room) => ({
  room_name: String(room.room_name || "").trim(),
  room_type: String(room.room_type || "").trim(),
  location: String(room.location || "").trim(),
  capacity: Number(room.capacity),
  status: room.status,
  amenities: Array.isArray(room.amenities) ? room.amenities : [],
});

export const buildRoomChanges = (original, draft) => {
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

export function describeChange(log) {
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

// Availability mirrors room_details.occupancy_status in the database schema.
export const ROOM_AVAILABILITY = ["AVAILABLE", "IN_USE", "MAINTENANCE", "INACTIVE"];

export const AVAILABILITY_TEXT = {
  AVAILABLE: "Available",
  IN_USE: "In use",
  MAINTENANCE: "Under maintenance",
  INACTIVE: "Inactive",
};

export const AVAILABILITY_TONE = {
  AVAILABLE: "free",
  IN_USE: "busy",
  MAINTENANCE: "soon",
  INACTIVE: "off",
};

export function roomAvailability(room) {
  // A paused room is authoritative: it can't be booked whatever the occupancy says.
  if (room?.status === "INACTIVE" || room?.status === "MAINTENANCE") return room.status;

  const status = String(room?.room_status ?? "").toUpperCase();
  return ROOM_AVAILABILITY.includes(status) ? status : "AVAILABLE";
}

export function occupancyFor(room) {
  const status = roomAvailability(room);
  return { status, tone: AVAILABILITY_TONE[status], label: AVAILABILITY_TEXT[status] };
}