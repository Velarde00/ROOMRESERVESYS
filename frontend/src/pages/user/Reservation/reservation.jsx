import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import "./reservation.css";

// Mock data: replace with your API later
const ROOMS = {
    "CL-101": { name: "Computer Lab 1", type: "Laboratory", place: "Science Hall, Floor 1", cap: 40, desc: "40 workstations with dual monitors and a teaching console.", tags: ["Projector", "PCs", "Aircon"] },
    "CL-102": { name: "Computer Lab 2", type: "Laboratory", place: "Science Hall, Floor 1", cap: 30, desc: "30 workstations with a whiteboard wall.", tags: ["PCs", "Whiteboard", "Aircon"] },
    "LH-201": { name: "Lecture Hall A", type: "Lecture", place: "Main Building, Floor 2", cap: 80, desc: "Tiered seating with a projector and mic.", tags: ["Projector", "Mic", "Aircon"] },
};
const BOOKINGS = { // only "approved" blocks a slot
    "2026-10-20": [{ from: 9, to: 10, status: "approved" }, { from: 14, to: 15, status: "pending" }],
    "2026-10-22": [{ from: 10, to: 12, status: "approved" }],
    "2026-10-24": [{ from: 7, to: 9, status: "approved" }, { from: 15, to: 17, status: "approved" }],
    "2026-10-25": [{ from: 13, to: 16, status: "approved" }],
};

const D0 = 7, D1 = 19, STEP = 0.5, MAXN = 6; // 6 half-hour slots = 3 hours
const key = (d) => d.toLocaleDateString("en-CA"); // local YYYY-MM-DD
const fmt = (h) => `${Math.floor(h) % 12 || 12}:${h % 1 ? "30" : "00"} ${h < 12 ? "AM" : "PM"}`;
const SLOTS = Array.from({ length: (D1 - D0) / STEP }, (_, i) => D0 + i * STEP);
const approvedFor = (d) => (BOOKINGS[d] || []).filter((b) => b.status === "approved");
const isBooked = (ap, h) => ap.some((b) => h < b.to && h + STEP > b.from);
// [7, 7.5, 8, 10] -> [[7, 8.5], [10, 10.5]] (contiguous slots merge into one range)
const toRanges = (sel) => sel.reduce((o, h) => (o.length && o[o.length - 1][1] === h ? (o[o.length - 1][1] = h + STEP) : o.push([h, h + STEP]), o), []);

export default function Reservation() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const code = params.get("room") in ROOMS ? params.get("room") : "CL-101";
    const room = ROOMS[code];

    const todayKey = key(new Date());
    const [offset, setOffset] = useState(0);
    const [date, setDate] = useState(todayKey);
    const [sel, setSel] = useState([]); // selected slot start times
    const [purpose, setPurpose] = useState("");
    const [people, setPeople] = useState(10);

    const ap = approvedFor(date);
    const full = sel.length >= MAXN;
    const ranges = toRanges(sel);
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + offset + i); return d; });
    const [a, b] = [days[0], days[6]];
    const mo = (d, m) => d.toLocaleDateString([], { month: m });
    const monthLabel = a.getMonth() === b.getMonth() ? `${mo(a, "long")} ${a.getFullYear()}` : `${mo(a, "short")} – ${mo(b, "short")} ${b.getFullYear()}`;

    const pickDate = (d) => { setDate(d); setSel([]); };
    // Click toggles: selected -> removed, empty -> added (booked slots and a 4th hour beyond the max are blocked)
    const toggle = (h) => setSel((s) => (s.includes(h) ? s.filter((x) => x !== h) : s.length < MAXN ? [...s, h].sort((x, y) => x - y) : s));

    const hours = SLOTS.filter((h) => h % 1 === 0);
    const label = (h) => (h === D0 ? `${h} AM` : h === 12 ? "12 PM" : h > 12 ? h - 12 : h);

    return (
        <div className="bk">
            <section>
                <Link to="/userRoom" className="bk-back">← All rooms</Link>
                <p className="bk-code">{code} · {room.type}</p>
                <h1 className="bk-title">{room.name}</h1>
                <p className="bk-meta">{room.place} · Up to {room.cap}</p>
                <p className="bk-desc">{room.desc}</p>
                <div className="bk-tags">{room.tags.map((t) => <span key={t} className="bk-chip">{t}</span>)}</div>

                <p className="bk-month">{monthLabel}</p>
                <div className="bk-strip-wrap">
                    <button type="button" className="bk-nav" disabled={offset === 0} onClick={() => setOffset(offset - 7)}>‹</button>
                    <div className="bk-strip">
                        {days.map((d) => (
                            <button key={key(d)} type="button" className={`bk-day${key(d) === date ? " active" : ""}`} onClick={() => pickDate(key(d))}>
                                <small>{d.toLocaleDateString([], { weekday: "short" })}</small>
                                <b>{d.getDate() === 1 ? `${mo(d, "short")} 1` : d.getDate()}</b>
                            </button>
                        ))}
                    </div>
                    <button type="button" className="bk-nav" onClick={() => setOffset(offset + 7)}>›</button>
                </div>

                <div className="bk-card">
                    <div className="bk-head">
                        <h2>Schedule · {new Date(`${date}T00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</h2>
                        <small><i className="bk-dot" /> Approved</small>
                    </div>
                    <div className="bk-cells" role="group" aria-label="Pick time slots">
                        {SLOTS.map((h) => {
                            const booked = isBooked(ap, h), on = sel.includes(h);
                            return <button key={h} type="button" aria-pressed={on} aria-label={fmt(h)} title={booked ? "Booked" : fmt(h)} disabled={booked || (!on && full)} className={`bk-cell${on ? " is-selected" : ""}${booked ? " is-booked" : ""}`} onClick={() => toggle(h)} />;
                        })}
                    </div>
                    <div className="bk-axis">{hours.map((h) => <span key={h} className={(h - D0) % 2 ? "bk-odd" : ""}>{label(h)}</span>)}</div>
                    <div className="bk-foot">
                        <p>Open 7 AM – 7 PM · Max 3 hours · Admin approval required</p>
                        <p>{full ? "Max 3 hours reached" : !ap.length ? "No approved bookings for this day" : "Tap slots to select, tap again to remove"}</p>
                    </div>
                </div>
            </section>

            <form className="bk-card bk-form" onSubmit={(ev) => { ev.preventDefault(); navigate("/my-reservations"); }}>
                <h2>Request reservation</h2>
                <label>Date<input type="date" min={todayKey} value={date} onChange={(ev) => ev.target.value >= todayKey && pickDate(ev.target.value)} required /></label>
                <p className={`bk-status${ranges.length ? "" : " is-empty"}`}>
                    {ranges.length ? `${ranges.map(([s, e]) => `${fmt(s)}–${fmt(e)}`).join(", ")} · ${sel.length * STEP} hr${sel.length * STEP === 1 ? "" : "s"}` : "No time selected yet"}
                </p>
                {sel.length > 0 && <button type="button" className="bk-clear" onClick={() => setSel([])}>Clear selection</button>}
                <label>Purpose<textarea rows="2" placeholder="e.g. Thesis defense rehearsal" value={purpose} onChange={(ev) => setPurpose(ev.target.value)} required /></label>
                <label>Number of people (max {room.cap})<input type="number" min="1" max={room.cap} value={people} onChange={(ev) => setPeople(Math.min(room.cap, Math.max(1, +ev.target.value || 1)))} required /></label>
                <button type="submit" className="bk-submit" disabled={!sel.length}>Submit request</button>
                <p className="bk-note">Requests stay PENDING until an administrator reviews them.</p>
            </form>
        </div>
    );
}
