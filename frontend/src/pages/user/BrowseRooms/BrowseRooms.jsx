import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import PageHeading from "@/components/PageHeading.jsx";
import { Bell } from "@/components/sidebar.jsx";
import "./BrowseRooms.css";
import API_URL from "@/config/api.js";
import { useAuth } from "@/context/useAuth.js";
import { fetchAvailability } from "@/services/reservationService.js";

const iso = (d = 0) =>
  new Date(Date.now() + d * 864e5).toLocaleDateString("en-CA"); // YYYY-MM-DD

const AMENITY_FALLBACK = [];

const TYPES = ["All", "Lecture", "Laboratory", "Meeting", "Auditorium"];
const CAPS = [
  ["", "Any"],
  ["20", "20+ seats"],
  ["50", "50+ seats"],
  ["100", "100+ seats"],
  ["200", "200+ seats"],
];
const AMENITIES = ["Projector", "PCs", "Aircon"];
const INIT = {
  query: "",
  type: "All",
  people: "",
  date: "",
  from: "",
  to: "",
  fac: [],
};

const TIMES = Array.from({ length: 25 }, (_, i) => 7 + i / 2); // 7:00 AM - 7:00 PM, 30-min steps
const timeLabel = (h) =>
  `${Math.floor(h) % 12 || 12}:${h % 1 ? "30" : "00"} ${h < 12 ? "AM" : "PM"}`;
const dateLabel = (d) =>
  new Date(`${d}T00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

const ICONS = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  people: (
    <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
  ),
  tag: <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V4h9l8.6 8.6a.6.6 0 0 1 0 .8ZM7.5 7.5h.01" />,
  amenity: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></>,
};
const Icon = ({ name }) => (
  <svg className="rooms-icon" viewBox="0 0 24 24" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

const Opt = ({ type = "radio", ...p }) => (
  <label className="rooms-opt">
    <input type={type} checked={p.checked} onChange={p.onChange} />
    {p.children}
  </label>
);

// Dropdown; `open` lives in the page so only one is open at a time
const Pop = ({ id, open, setOpen, label, active, children }) => (
  <div className="rooms-pop">
    <button
      type="button"
      className={`rooms-pop-btn${active ? " is-active" : ""}`}
      aria-expanded={open === id}
      onClick={() => setOpen(open === id ? null : id)}
    >
      {label} ▾
    </button>
    {open === id && <div className="rooms-pop-menu">{children}</div>}
  </div>
);

const toMinutes = (time) => {
  if (typeof time === "number") {
    return time * 60;
  }

  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const bookedAt = (roomId, date, from, to, bookings) =>
  bookings.some(
    (b) =>
      String(b.room_id) === String(roomId) &&
      b.reservation_date === date &&
      toMinutes(from) < toMinutes(b.end_time) &&
      toMinutes(to) > toMinutes(b.start_time),
  );
// carry = chosen date/time, passed on to the reservation form
function RoomSkeletonCard() {
  return (
    <div className="room-skeleton-card ui-surface" aria-hidden="true">
      <div className="rooms-skeleton-top">
        <span className="ui-skeleton rooms-skeleton-chip" />
        <span className="ui-skeleton rooms-skeleton-status" />
      </div>
      <span className="ui-skeleton ui-skeleton-line is-title is-medium" />
      <div className="rooms-skeleton-meta">
        <span className="ui-skeleton ui-skeleton-line is-medium" />
        <span className="ui-skeleton ui-skeleton-line is-short" />
      </div>
      <div className="rooms-skeleton-tags">
        <span className="ui-skeleton rooms-skeleton-tag" />
        <span className="ui-skeleton rooms-skeleton-tag" />
      </div>
    </div>
  );
}

function RoomCard({ room, carry, i, selected }) {
  const status = room.status === "MAINTENANCE" ? ["Maintenance", "off"] : room.status === "INACTIVE" ? ["Inactive", "off"] : ["Active", "free"];
  const available = room.status === "ACTIVE";
  const Tag = available ? Link : "div";
  const props = available
    ? {
        to: `/reservation?${new URLSearchParams([
          ["room", String(room.id)],
          ...carry,
        ])}`,
      }
    : { "aria-disabled": true };

  const location = [
    room.building,
    room.floor != null && room.floor !== "" ? `Floor ${room.floor}` : "",
  ].filter(Boolean).join(" · ");

  return (
    <Tag
      className={`rooms-card ui-surface${available ? "" : " rooms-card-inactive"}${selected ? " rooms-card-selected" : ""}`}
      style={{ "--i": i % 12 }}
      {...props}
    >
      <div className="rooms-card-top">
        <span className="ui-badge">{room.code}</span>
        <span className="rooms-card-statuses">
          {selected && <span className="rooms-selected-badge">Selected</span>}
          <span className={`ui-status is-${status[1] === "free" ? "confirmed" : "cancelled"}`}>{status[0]}</span>
        </span>
      </div>
      <h2 className="rooms-name">{room.name}</h2>
      <div className="ui-meta-grid rooms-meta">
        {location && (
          <p className="ui-meta ui-meta-wide">
            <Icon name="pin" />
            <span className="ui-meta-value"><strong>Location:</strong> {location}</span>
          </p>
        )}
        {room.capacity != null && room.capacity !== "" && (
          <p className="ui-meta">
            <Icon name="people" />
            <span className="ui-meta-value"><strong>Capacity:</strong> {room.capacity}</span>
          </p>
        )}
        {room.type && (
          <p className="ui-meta">
            <Icon name="tag" />
            <span className="ui-meta-value"><strong>Room type:</strong> {room.type}</span>
          </p>
        )}
      </div>
      {room.facilities.length > 0 && (
        <ul className="rooms-tags" aria-label="Amenities">
          {room.facilities.map((x) => (
            <li key={x}><Icon name="amenity" />{x}</li>
          ))}
        </ul>
      )}
      {!available && <p className="rooms-unavailable">{room.status === "MAINTENANCE" ? "Unavailable while this room is under maintenance." : "This room is currently inactive."}</p>}
    </Tag>
  );
}

export default function UserRoom() {
	const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const selectedRoomId = searchParams.get("room") || "";
  const [f, setF] = useState(() => ({
    ...INIT,
    query: selectedRoomId ? `ROOM-${selectedRoomId}` : "",
  }));
  const [open, setOpen] = useState(null);

  const [roomsData, setRoomsData] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState("");

  const [bookedReservations, setBookedReservations] = useState([]);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");

  const ROOMS = roomsData;
  const set = (patch) => setF((p) => ({ ...p, ...patch }));
  const firstName = user?.firstName || "";
  const userCollegeId = user?.college_id ?? user?.collegeId ?? null;

  useEffect(() => {
    let cancelled = false;

    const fetchRooms = async () => {
      try {
        setLoadingRooms(true);
        setRoomsError("");

        const response = await fetch(`${API_URL}/rooms`, {
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error(`Failed to load rooms (${response.status})`);
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("The rooms API returned an unexpected response.");
        }

        const allowedRooms = userCollegeId != null
          ? data.filter(
              (room) =>
                room.college_id == null ||
                Boolean(room.is_shared) ||
                Number(room.college_id) === Number(userCollegeId),
            )
          : data;

        if (!cancelled) {
          const mappedRooms = allowedRooms.map((room) => ({
            id: room.room_id,
            code: `ROOM-${room.room_id}`,
            name: room.room_name,
            building: room.location,
            floor: room.floor_number ?? room.floor ?? "",
            facilities: Array.isArray(room.facilities)
              ? room.facilities
              : Array.isArray(room.amenities) ? room.amenities : AMENITY_FALLBACK,
            capacity: room.capacity,
            type: room.room_type || "GENERAL",
            status: room.status || "INACTIVE",
          }));

          try {
            const cacheObj = Object.fromEntries(
              allowedRooms.map((r) => [
                String(r.room_id),
                {
                  id: r.room_id,
                  name: r.room_name,
                  cap: r.capacity,
                  place: r.location,
                  type: "Room",
                  desc: "Reserve this room for your academic activities.",
                  tags: [],
                },
              ])
            );
            sessionStorage.setItem("roomreserve_rooms_cache", JSON.stringify(cacheObj));
          } catch {
            // A cache write failure does not affect room browsing.
          }

          setRoomsData(mappedRooms);
        }
      } catch (error) {
        if (!cancelled) {
          setRoomsError(error.message || "Unable to load rooms.");
        }
      } finally {
        if (!cancelled) {
          setLoadingRooms(false);
        }
      }
    };

    fetchRooms();

    return () => {
      cancelled = true;
    };
  }, [userCollegeId]);

  useEffect(() => {
    let cancelled = false;

    const loadAvailability = async () => {
      if (!(f.date && f.from && f.to)) {
        setBookedReservations([]);
        return;
      }
      try {
        setLoadingAvailability(true);
        setAvailabilityError("");
        const data = await fetchAvailability();

        if (!cancelled) {
          setBookedReservations(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        if (!cancelled) setAvailabilityError(error.message || "Unable to load availability.");
      } finally {
        if (!cancelled) setLoadingAvailability(false);
      }
    };

    void loadAvailability();

    return () => {
      cancelled = true;
    };
  }, [f.date, f.from, f.to]);

  // Close the open dropdown on any outside tap/click (pointer events cover touch too)
  useEffect(() => {
    const close = (e) => e.target.closest(".rooms-pop") || setOpen(null);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const q = f.query.trim().toLowerCase();
  const slotSet = Boolean(f.date && f.from && f.to);

  const rooms = ROOMS.filter(
    (r) =>
        (f.type === "All" || r.type.toLowerCase() === f.type.toLowerCase()) &&
      r.capacity >= (+f.people || 0) &&
      f.fac.every((x) => r.facilities.includes(x)) &&
      (!q ||
        [r.name, r.code, r.building].some((v) =>
          String(v ?? "").toLowerCase().includes(q),
        )) &&
      (!slotSet ||
        (r.status === "ACTIVE" &&
          !bookedAt(r.id, f.date, +f.from, +f.to, bookedReservations))),
  );

  // Removable chips: [label, patch that undoes it]
  const chips = [
    f.type !== "All" && [f.type, { type: "All" }],
    slotSet && [
      `${dateLabel(f.date)}, ${timeLabel(+f.from)} - ${timeLabel(+f.to)}`,
      { date: "", from: "", to: "" },
    ],
    f.people && [`${f.people}+ seats`, { people: "" }],
    ...f.fac.map((x) => [x, { fac: f.fac.filter((y) => y !== x) }]),
  ].filter(Boolean);
  const carry = slotSet
    ? [
        ["date", f.date],
        ["from", f.from],
        ["to", f.to],
      ]
    : [];
  const pop = { open, setOpen };

  return (
    <main className="rooms-page">
      <header className="rooms-page-header">
        <div>
          <p className="rooms-eyebrow">Hello, {firstName || "there"}</p>
          <PageHeading className="rooms-title" icon="room">Browse rooms</PageHeading>
        </div>
        <div className="rooms-header-actions">
          <Bell className="user-page-bell" />
          <a className="rooms-book-button" href="#rooms-list"><span aria-hidden="true">+</span> Book a room</a>
        </div>
      </header>

      <section className="rooms-filters" aria-label="Filter rooms">
        <div className="rooms-search">
          <label className="rooms-search-field">
            <Icon name="search" />
            <input
              type="search"
              value={f.query}
              onChange={(e) => set({ query: e.target.value })}
              placeholder="Search name, code or building"
              aria-label="Search rooms"
            />
          </label>

          <Pop id="when" {...pop} label="Date & time" active={slotSet}>
            <input
              type="date"
              min={iso()}
              value={f.date}
              onChange={(e) => set({ date: e.target.value })}
              aria-label="Date"
            />
            <select
              value={f.from}
              onChange={(e) => set({ from: e.target.value, to: "" })}
              aria-label="Start time"
            >
              <option value="">Start</option>
              {TIMES.slice(0, -1).map((h) => (
                <option key={h} value={h}>
                  {timeLabel(h)}
                </option>
              ))}
            </select>
            <select
              value={f.to}
              onChange={(e) => set({ to: e.target.value })}
              disabled={!f.from}
              aria-label="End time"
            >
              <option value="">End</option>
              {TIMES.filter((h) => h > +f.from && h <= +f.from + 3).map((h) => (
                <option key={h} value={h}>
                  {timeLabel(h)}
                </option>
              ))}
            </select>
          </Pop>

          <Pop id="cap" {...pop} label="Capacity" active={Boolean(f.people)}>
            {CAPS.map(([v, label]) => (
              <Opt
                key={label}
                checked={f.people === v}
                onChange={() => set({ people: v })}
              >
                {label}
              </Opt>
            ))}
          </Pop>

          <Pop id="fac" {...pop} label="Amenities" active={f.fac.length > 0}>
            {AMENITIES.map((x) => (
              <Opt
                key={x}
                type="checkbox"
                checked={f.fac.includes(x)}
                onChange={() =>
                  set({
                    fac: f.fac.includes(x)
                      ? f.fac.filter((y) => y !== x)
                      : [...f.fac, x],
                  })
                }
              >
                {x}
              </Opt>
            ))}
          </Pop>
        </div>

        <div
          className="rooms-chips"
          role="group"
          aria-label="Filter by room type"
        >
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              className={`rooms-chip${f.type === t ? " rooms-chip-active" : ""}`}
              aria-pressed={f.type === t}
              onClick={() => set({ type: t })}
            >
              {t}
            </button>
          ))}
        </div>

        {chips.length > 0 && (
          <div className="rooms-active">
            {chips.map(([label, patch]) => (
              <button
                key={label}
                type="button"
                className="rooms-tag"
                onClick={() => set(patch)}
                aria-label={`Remove ${label}`}
              >
                {label} ✕
              </button>
            ))}
            <button
              type="button"
              className="rooms-link"
              onClick={() => setF({ ...INIT, query: f.query })}
            >
              Clear all
            </button>
          </div>
        )}
      </section>

      {loadingRooms || loadingAvailability ? (
        <section className="rooms-skeleton-grid" role="status" aria-live="polite" aria-busy="true" aria-label={loadingRooms ? "Loading rooms" : "Checking availability"}>
          {Array.from({ length: 6 }, (_, index) => <RoomSkeletonCard key={index} />)}
        </section>
      ) : roomsError ? (
        <div className="rooms-empty ui-surface">
          <h2>Unable to load rooms</h2>
          <p>{roomsError}</p>
          <button
            type="button"
            className="rooms-clear"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </div>
      ) : availabilityError ? (
        <div className="rooms-empty ui-surface" role="alert">
          <h2>Unable to check availability</h2>
          <p>{availabilityError}</p>
        </div>
      ) : rooms.length === 0 ? (
        <div className="rooms-empty ui-surface">
          <h2>No rooms match your search</h2>
          <p>Try a different name, room type or time slot.</p>
          <button
            type="button"
            className="rooms-clear"
            onClick={() => setF(INIT)}
          >
            Clear all
          </button>
        </div>
      ) : (
        <section className="rooms-grid" id="rooms-list" aria-label="Rooms">
          {rooms.map((room, i) => (
            <RoomCard
              key={room.id}
              room={room}
              carry={carry}
              i={i}
              selected={String(room.id) === selectedRoomId}
            />
          ))}
        </section>
      )}
    </main>
  );
}
