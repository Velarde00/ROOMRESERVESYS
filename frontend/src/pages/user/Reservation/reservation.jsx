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

const D0 = 7, D1 = 19, MAX = 3, STEP = 0.5;
const key = (d) => d.toLocaleDateString("en-CA"); // local YYYY-MM-DD
const fmt = (h) => `${Math.floor(h) % 12 || 12}:${h % 1 ? "30" : "00"} ${h < 12 ? "AM" : "PM"}`;
const pct = (h) => `${((h - D0) / (D1 - D0)) * 100}%`;
const range = (a, b) => Array.from({ length: Math.round((b - a) / STEP) + 1 }, (_, i) => a + i * STEP);
const free = (ap, f, t) => !ap.some((b) => f < b.to && t > b.from);
const startsFor = (ap) => range(D0, D1 - STEP).filter((h) => free(ap, h, h + STEP));
const endsFor = (ap, s) => { const o = []; for (let e = s + STEP; e <= Math.min(s + MAX, D1) && free(ap, s, e); e += STEP) o.push(e); return o; };
const fit = (ap, s, e) => { const o = endsFor(ap, s); return o.includes(e) ? e : o.includes(s + 1) ? s + 1 : o[0]; };
const approvedFor = (d) => (BOOKINGS[d] || []).filter((b) => b.status === "approved");

export default function Reservation() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const code = params.get("room") in ROOMS ? params.get("room") : "CL-101";
    const room = ROOMS[code];

    const todayKey = key(new Date());
    const [offset, setOffset] = useState(0);
    const [date, setDate] = useState(todayKey);
    const [start, setStart] = useState(10);
    const [end, setEnd] = useState(11);
    const [picked, setPicked] = useState(false);
    const [purpose, setPurpose] = useState("");
    const [people, setPeople] = useState(10);

    const ap = approvedFor(date);
    const ends = endsFor(ap, start);
    const blocked = (h) => !free(ap, h, h + STEP);
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + offset + i); return d; });
    const [a, b] = [days[0], days[6]];
    const mo = (d, m) => d.toLocaleDateString([], { month: m });
    const monthLabel = a.getMonth() === b.getMonth() ? `${mo(a, "long")} ${a.getFullYear()}` : `${mo(a, "short")} – ${mo(b, "short")} ${b.getFullYear()}`;

    const pickDate = (d) => {
        const ss = startsFor(approvedFor(d));
        setDate(d);
        if (!ss.length) return;
        const ns = ss.includes(start) ? start : ss[0];
        setStart(ns); setEnd(fit(approvedFor(d), ns, end)); setPicked(false);
    };
    const pickStart = (v) => { setStart(+v); setEnd(fit(ap, +v, end)); setPicked(true); };
    const pickEnd = (v) => { setEnd(+v); setPicked(true); };

    const snap = (ev) => {
        const r = ev.currentTarget.getBoundingClientRect();
        return Math.min(Math.floor((D0 + ((ev.clientX - r.left) / r.width) * (D1 - D0)) / STEP) * STEP, D1 - STEP);
    };
    const barClick = (ev) => {
        const h = snap(ev);
        if (blocked(h)) return;
        const o = endsFor(ap, h);
        setStart(h); setEnd(o.includes(h + 1) ? h + 1 : o[0]); setPicked(true);
    };

    const axis = range(D0, D1).filter((h) => h % 1 === 0);
    const label = (h) => (h === D0 ? `${h} AM` : h === 12 ? "12 PM" : h > 12 ? h - 12 : h);

    return (
        <div className="res">
            <section>
                <Link to="/userRoom" className="res-back">← All rooms</Link>
                <p className="eyebrow">{code} · {room.type}</p>
                <h1 className="res-title">{room.name}</h1>
                <p className="res-meta">{room.place} · Up to {room.cap}</p>
                <p className="res-desc">{room.desc}</p>
                <div className="res-tags">{room.tags.map((t) => <span key={t} className="chip">{t}</span>)}</div>

                <p className="strip-month">{monthLabel}</p>
                <div className="strip-wrap">
                    <button type="button" className="strip-nav" disabled={offset === 0} onClick={() => setOffset(offset - 7)}>‹</button>
                    <div className="strip">
                        {days.map((d) => (
                            <button key={key(d)} type="button" className={`day${key(d) === date ? " active" : ""}`} onClick={() => pickDate(key(d))}>
                                <small>{d.toLocaleDateString([], { weekday: "short" })}</small>
                                <b>{d.getDate() === 1 ? `${mo(d, "short")} 1` : d.getDate()}</b>
                            </button>
                        ))}
                    </div>
                    <button type="button" className="strip-nav" onClick={() => setOffset(offset + 7)}>›</button>
                </div>

                <div className="card">
                    <div className="res-head">
                        <h2>Schedule · {new Date(`${date}T00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</h2>
                        <small><i className="dot" /> Approved</small>
                    </div>
                    <div className="bar" onClick={barClick} onMouseMove={(ev) => (ev.currentTarget.style.cursor = blocked(snap(ev)) ? "not-allowed" : "pointer")}>
                        {ap.map((x) => <div key={x.from} className="slot approved" style={{ left: pct(x.from), width: pct(x.to - x.from + D0) }} />)}
                        {picked && <div className="slot sel" style={{ left: pct(start), width: pct(end - start + D0) }} />}
                    </div>
                    <div className="axis">{axis.map((h) => <span key={h} className={(h - D0) % 2 ? "odd" : ""}>{label(h)}</span>)}</div>
                    {!ap.length && <p className="res-note">No approved bookings for this day.</p>}
                </div>
                <p className="rules">Open 7 AM – 7 PM · Max 3 hours · Admin approval required</p>
            </section>

            <form className="card res-form" onSubmit={(ev) => { ev.preventDefault(); navigate("/my-reservations"); }}>
                <h2>Request reservation</h2>
                <label>Date<input type="date" min={todayKey} value={date} onChange={(ev) => ev.target.value >= todayKey && pickDate(ev.target.value)} required /></label>
                <div className="row">
                    <label>Start<select value={start} onChange={(ev) => pickStart(ev.target.value)}>{startsFor(ap).map((h) => <option key={h} value={h}>{fmt(h)}</option>)}</select></label>
                    <label>End<select value={end} onChange={(ev) => pickEnd(ev.target.value)}>{ends.map((h) => <option key={h} value={h}>{fmt(h)}</option>)}</select></label>
                </div>
                <div className="dur-row">
                    <span>Duration:</span>
                    {[1, 2, 3].map((d) => <button key={d} type="button" className="dur-btn" disabled={!ends.includes(start + d)} onClick={() => pickEnd(start + d)}>{d} hr{d > 1 && "s"}</button>)}
                    {picked && <>
                        <button type="button" className="dur-btn" disabled={end - start <= STEP} onClick={() => setEnd(end - STEP)}>−</button>
                        <button type="button" className="dur-btn" disabled={!ends.includes(end + STEP)} onClick={() => setEnd(end + STEP)}>+</button>
                    </>}
                </div>
                <p className="status">Available for {fmt(start)}–{fmt(end)}</p>
                <label>Purpose<textarea rows="2" placeholder="e.g. Thesis defense rehearsal" value={purpose} onChange={(ev) => setPurpose(ev.target.value)} required /></label>
                <label>Number of people (max {room.cap})<input type="number" min="1" max={room.cap} value={people} onChange={(ev) => setPeople(Math.min(room.cap, Math.max(1, +ev.target.value || 1)))} required /></label>
                <button type="submit" className="res-submit">Submit request</button>
                <p className="res-note">Requests stay PENDING until an administrator reviews them.</p>
            </form>
        </div>
    );
}