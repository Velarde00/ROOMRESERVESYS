import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import "./BrowseRooms.css";

const iso = (d = 0) => new Date(Date.now() + d * 864e5).toLocaleDateString("en-CA"); // YYYY-MM-DD

// TODO: replace with API data
const ROOMS = [
  { code: "CL-101", name: "Computer Lab 1", building: "Main Building", floor: 1, facilities: ["Projector", "PCs", "Aircon"], capacity: 40, type: "Laboratory", active: true },
  { code: "CL-102", name: "Computer Lab 2", building: "Main Building", floor: 1, facilities: ["PCs", "Whiteboard", "Aircon"], capacity: 30, type: "Laboratory", active: true },
  { code: "LH-201", name: "Lecture Room 1", building: "Main Building", floor: 2, facilities: ["Projector", "Mic", "Aircon"], capacity: 80, type: "Lecture", active: true },
  { code: "MR-305", name: "Lecture Room 2", building: "Main Building", floor: 2, facilities: ["TV Display", "Whiteboard"], capacity: 12, type: "Meeting", active: true },
  { code: "AUD-01", name: "Lecture Room 3", building: "Old High School Building", floor: 2, facilities: ["Stage", "Mic", "Sound", "Aircon"], capacity: 300, type: "Auditorium", active: true },
  { code: "LH-204", name: "Lecture Room 4", building: "Old High School Building", floor: 2, facilities: ["Whiteboard"], capacity: 45, type: "Lecture", active: false },
];

// TODO: replace with approved bookings from the API
const BOOKED = [
  { code: "CL-101", date: iso(), from: 9, to: 11 },
  { code: "CL-102", date: iso(1), from: 7, to: 10 },
];

const TYPES = ["All", "Lecture", "Laboratory", "Meeting", "Auditorium"];
const CAPS = [["", "Any"], ["20", "20+ seats"], ["50", "50+ seats"], ["100", "100+ seats"], ["200", "200+ seats"]];
const AMENITIES = ["Projector", "PCs", "Aircon"];
const INIT = { query: "", type: "All", people: "", date: "", from: "", to: "", fac: [] };

const TIMES = Array.from({ length: 25 }, (_, i) => 7 + i / 2); // 7:00 AM - 7:00 PM, 30-min steps
const timeLabel = (h) => `${Math.floor(h) % 12 || 12}:${h % 1 ? "30" : "00"} ${h < 12 ? "AM" : "PM"}`;
const dateLabel = (d) => new Date(`${d}T00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const ICONS = {
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z" /><circle cx="12" cy="10" r="2.5" /></>,
  people: <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />,
};
const Icon = ({ name }) => <svg className="rooms-icon" viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg>;

const Opt = ({ type = "radio", ...p }) => <label className="rooms-opt"><input type={type} checked={p.checked} onChange={p.onChange} />{p.children}</label>;

// Dropdown; `open` lives in the page so only one is open at a time
const Pop = ({ id, open, setOpen, label, active, children }) => (
  <div className="rooms-pop">
    <button type="button" className={`rooms-pop-btn${active ? " is-active" : ""}`} aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>{label} ▾</button>
    {open === id && <div className="rooms-pop-menu">{children}</div>}
  </div>
);

const bookedAt = (code, date, from, to) => BOOKED.some((b) => b.code === code && b.date === date && from < b.to && to > b.from);

// carry = chosen date/time, passed on to the reservation form
function RoomCard({ room, carry, i }) {
  const n = BOOKED.filter((b) => b.code === room.code && b.date === iso()).length;
  const status = !room.active ? ["Inactive", "off"] : [n ? `${n} booking${n === 1 ? "" : "s"} today` : "Free today", "free"];
  const Tag = room.active ? Link : "div"; // inactive rooms are shown but not reservable
  const props = room.active ? { to: `/reservation?${new URLSearchParams([["room", room.code], ...carry])}` } : { "aria-disabled": true };

  return (
    <Tag className={`rooms-card${room.active ? "" : " rooms-card-inactive"}`} style={{ "--i": i % 12 }} {...props}>
      <div className="rooms-card-top">
        <span className="rooms-code">{room.code}</span>
        <span className={`rooms-status rooms-status-${status[1]}`}>{status[0]}</span>
      </div>
      <h2 className="rooms-name">{room.name}</h2>
      <p className="rooms-location"><Icon name="pin" /> {room.building} · Floor {room.floor}</p>
      <ul className="rooms-tags">{room.facilities.map((x) => <li key={x}>{x}</li>)}</ul>
      <div className="rooms-card-bottom">
        <span className="rooms-capacity"><Icon name="people" /> {room.capacity}</span>
        <span className="rooms-type">{room.type}</span>
      </div>
    </Tag>
  );
}

export default function UserRoom() {
  const [f, setF] = useState(INIT);
  const [open, setOpen] = useState(null);
  const set = (patch) => setF((p) => ({ ...p, ...patch }));
  let firstName = "";
  try { firstName = JSON.parse(sessionStorage.getItem("user") || "{}").first_name; } catch {}

  // Close the open dropdown on any outside tap/click (pointer events cover touch too)
  useEffect(() => {
    const close = (e) => e.target.closest(".rooms-pop") || setOpen(null);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const q = f.query.trim().toLowerCase();
  const slotSet = Boolean(f.date && f.from && f.to);

  const rooms = ROOMS.filter((r) =>
    (f.type === "All" || r.type === f.type) &&
    r.capacity >= (+f.people || 0) &&
    f.fac.every((x) => r.facilities.includes(x)) &&
    (!q || [r.name, r.code, r.building].some((v) => v.toLowerCase().includes(q))) &&
    (!slotSet || (r.active && !bookedAt(r.code, f.date, +f.from, +f.to)))
  );

  // Removable chips: [label, patch that undoes it]
  const chips = [
    f.type !== "All" && [f.type, { type: "All" }],
    slotSet && [`${dateLabel(f.date)}, ${timeLabel(+f.from)} - ${timeLabel(+f.to)}`, { date: "", from: "", to: "" }],
    f.people && [`${f.people}+ seats`, { people: "" }],
    ...f.fac.map((x) => [x, { fac: f.fac.filter((y) => y !== x) }]),
  ].filter(Boolean);
  const carry = slotSet ? [["date", f.date], ["from", f.from], ["to", f.to]] : [];
  const pop = { open, setOpen };

  return (
    <main className="rooms-page">
      <header>
        <p className="rooms-eyebrow">Hello, {firstName || "there"}</p>
        <h1 className="rooms-title">Browse rooms</h1>
      </header>

      <section className="rooms-filters" aria-label="Filter rooms">
        <div className="rooms-search">
          <label className="rooms-search-field">
            <Icon name="search" />
            <input type="search" value={f.query} onChange={(e) => set({ query: e.target.value })} placeholder="Search name, code or building" aria-label="Search rooms" />
          </label>

          <Pop id="when" {...pop} label="Date & time" active={slotSet}>
            <input type="date" min={iso()} value={f.date} onChange={(e) => set({ date: e.target.value })} aria-label="Date" />
            <select value={f.from} onChange={(e) => set({ from: e.target.value, to: "" })} aria-label="Start time">
              <option value="">Start</option>
              {TIMES.slice(0, -1).map((h) => <option key={h} value={h}>{timeLabel(h)}</option>)}
            </select>
            <select value={f.to} onChange={(e) => set({ to: e.target.value })} disabled={!f.from} aria-label="End time">
              <option value="">End</option>
              {TIMES.filter((h) => h > +f.from && h <= +f.from + 3).map((h) => <option key={h} value={h}>{timeLabel(h)}</option>)}
            </select>
          </Pop>

          <Pop id="cap" {...pop} label="Capacity" active={Boolean(f.people)}>
            {CAPS.map(([v, label]) => <Opt key={label} checked={f.people === v} onChange={() => set({ people: v })}>{label}</Opt>)}
          </Pop>

          <Pop id="fac" {...pop} label="Amenities" active={f.fac.length > 0}>
            {AMENITIES.map((x) => (
              <Opt key={x} type="checkbox" checked={f.fac.includes(x)} onChange={() => set({ fac: f.fac.includes(x) ? f.fac.filter((y) => y !== x) : [...f.fac, x] })}>{x}</Opt>
            ))}
          </Pop>
        </div>

        <div className="rooms-chips" role="group" aria-label="Filter by room type">
          {TYPES.map((t) => (
            <button key={t} type="button" className={`rooms-chip${f.type === t ? " rooms-chip-active" : ""}`} aria-pressed={f.type === t} onClick={() => set({ type: t })}>{t}</button>
          ))}
        </div>

        {chips.length > 0 && (
          <div className="rooms-active">
            {chips.map(([label, patch]) => (
              <button key={label} type="button" className="rooms-tag" onClick={() => set(patch)} aria-label={`Remove ${label}`}>{label} ✕</button>
            ))}
            <button type="button" className="rooms-link" onClick={() => setF({ ...INIT, query: f.query })}>Clear all</button>
          </div>
        )}
      </section>

      {rooms.length === 0 ? (
        <div className="rooms-empty">
          <h2>No rooms match your search</h2>
          <p>Try a different name, room type or time slot.</p>
          <button type="button" className="rooms-clear" onClick={() => setF(INIT)}>Clear all</button>
        </div>
      ) : (
        <section className="rooms-grid" aria-label="Rooms">
          {rooms.map((room, i) => <RoomCard key={room.code} room={room} carry={carry} i={i} />)}
        </section>
      )}
    </main>
  );
}
