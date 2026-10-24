import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import "./reservation.css";

const iso = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); }; // local YYYY-MM-DD

// Mock data: replace with your API later
const ROOMS = {
    "CL-101": { name: "Computer Lab 1", type: "Laboratory", place: "Science Hall, Floor 1", cap: 40, desc: "40 workstations with dual monitors and a teaching console.", tags: ["Projector", "PCs", "Aircon"] },
    "CL-102": { name: "Computer Lab 2", type: "Laboratory", place: "Science Hall, Floor 1", cap: 30, desc: "30 workstations with a whiteboard wall.", tags: ["PCs", "Whiteboard", "Aircon"] },
    "LH-201": { name: "Lecture Hall A", type: "Lecture", place: "Main Building, Floor 2", cap: 80, desc: "Tiered seating with a projector and mic.", tags: ["Projector", "Mic", "Aircon"] },
};

// TODO: bookings of this room from the API. Only "approved" blocks a slot.
const BOOKINGS = {
    [iso(1)]: [{ from: 9, to: 10, status: "approved" }, { from: 14, to: 15, status: "pending" }],
    [iso(2)]: [{ from: 10, to: 12, status: "approved" }],
    [iso(3)]: [{ from: 7, to: 9, status: "approved" }, { from: 15, to: 17, status: "approved" }],
    [iso(4)]: [{ from: 13, to: 16, status: "approved" }],
};

// TODO: the logged-in user's own pending/approved reservations (all rooms) from the API
const MINE = [
    { room: "CL-101", date: iso(2), from: 13, to: 15, status: "pending" },
    { room: "LH-201", date: iso(3), from: 9, to: 12, status: "approved" },
    { room: "CL-102", date: iso(3), from: 13, to: 15, status: "approved" },
];

const D0 = 7, D1 = 19, STEP = 0.5;          // open 7 AM–7 PM, 30-minute slots
const MAX = 3, MAX_BLOCKS = 3, DAY_MAX = 6; // hours per time, times per request, hours per user per day
const fmt = (h) => `${Math.floor(h) % 12 || 12}:${h % 1 ? "30" : "00"} ${h < 12 ? "AM" : "PM"}`;
const range = (a, b) => Array.from({ length: Math.round((b - a) / STEP) + 1 }, (_, i) => a + i * STEP);
const overlaps = (a, b) => a.from < b.to && a.to > b.from;
const sum = (list, d) => list.filter((x) => x.date === d).reduce((n, x) => n + x.to - x.from, 0);
const approvedFor = (d) => (BOOKINGS[d] || []).filter((b) => b.status === "approved");
const dayLabel = (d) => new Date(`${d}T00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

const SLOTS = range(D0, D1 - STEP); // 7:00, 7:30 ... 6:30 PM
const HOURS = Array.from({ length: D1 - D0 }, (_, i) => D0 + i);
const hourLabel = (h) => (h === D0 ? `${h} AM` : h === 12 ? "12 PM" : h > 12 ? h - 12 : h);

// Sort and join times that touch. Everything is in 30-minute steps, so two separate
// times always have at least a 30-minute gap; anything closer is one continuous time.
const tidy = (list) =>
    [...list]
        .sort((x, y) => x.date.localeCompare(y.date) || x.from - y.from)
        .reduce((out, b) => {
            const last = out[out.length - 1];
            if (last && last.date === b.date && b.from <= last.to) out[out.length - 1] = { ...last, to: Math.max(last.to, b.to) };
            else out.push(b);
            return out;
        }, []);

export default function Reservation() {
    const [params] = useSearchParams();
    const code = params.get("room") in ROOMS ? params.get("room") : "CL-101";
    // key={code}: opening a different room remounts the form, which clears the selection
    return <Booking key={code} code={code} />;
}

function Booking({ code }) {
    const navigate = useNavigate();
    const room = ROOMS[code];

    const todayKey = iso();
    const now = new Date();
    const nowH = now.getHours() + now.getMinutes() / 60;
    const [offset, setOffset] = useState(0);
    const [date, setDate] = useState(todayKey); // the day shown on the schedule
    const [blocks, setBlocks] = useState([]);   // chosen times [{ date, from, to }]: sorted, never touching
    const [at, setAt] = useState(null);         // { date, h }: a slot inside the time being edited; null = next click starts a new time
    const [msg, setMsg] = useState("");
    const [purpose, setPurpose] = useState("");
    const [people, setPeople] = useState(10);

    const taken = (d, h) => approvedFor(d).some((b) => overlaps({ from: h, to: h + STEP }, b));
    const mine = (d, h) => MINE.some((m) => m.room === code && m.date === d && overlaps({ from: h, to: h + STEP }, m));
    const usable = (d, h) => h >= D0 && h + STEP <= D1 && !taken(d, h) && !mine(d, h) && !(d === todayKey && h < nowH);
    const isSel = (d, h) => blocks.some((b) => b.date === d && h >= b.from && h < b.to);
    const cur = at && blocks.find((b) => b.date === at.date && at.h >= b.from && at.h < b.to); // the time being edited

    // The single rulebook: returns an error message for a proposed list of times, or "" if it is fine
    const check = (list) => {
        if (list.length > MAX_BLOCKS) return `You can request at most ${MAX_BLOCKS} separate times at once.`;
        for (const b of list) {
            if (b.to - b.from > MAX) return `One time can be at most ${MAX} hours. Leave a 30-minute gap to add another.`;
            if (!range(b.from, b.to - STEP).every((h) => usable(b.date, h))) return "That time is not available.";
        }
        for (const d of new Set(list.map((b) => b.date))) {
            const had = sum(MINE, d);
            if (sum(list, d) + had > DAY_MAX) return `Daily limit is ${DAY_MAX} hours${had ? ` (you already have ${had} hr on ${dayLabel(d)})` : ""}.`;
        }
        return "";
    };

    const apply = (next, focus) => {
        const list = tidy(next);
        const err = check(list);
        setMsg(err);
        if (err) return;
        setBlocks(list);
        setAt(focus);
    };

    const clickSlot = (h) => {
        const hit = blocks.find((b) => b.date === date && h >= b.from && h < b.to);
        if (hit) { // a green slot: remove it (an end shrinks the time, a middle slot splits it in two)
            const pieces = [{ ...hit, to: h }, { ...hit, from: h + STEP }].filter((b) => b.to > b.from);
            apply([...blocks.filter((b) => b !== hit), ...pieces], pieces[0] ? { date, h: pieces[0].from } : null);
            return;
        }
        // A free slot: stretch the time being edited to reach it, or start a separate time if that is not allowed
        const others = blocks.filter((b) => b !== cur);
        const stretched = cur && cur.date === date && { ...cur, from: Math.min(cur.from, h), to: Math.max(cur.to, h + STEP) };
        if (stretched && !check(tidy([...others, stretched]))) apply([...others, stretched], { date, h });
        else apply([...blocks, { date, from: h, to: h + STEP }], { date, h });
    };

    const edit = (b, patch) => {
        const next = { ...b, ...patch };
        apply([...blocks.filter((x) => x !== b), next], { date: next.date, h: next.from });
    };
    const remove = (b) => { setBlocks(blocks.filter((x) => x !== b)); setAt(null); setMsg(""); };
    const clear = () => { setBlocks([]); setAt(null); setMsg(""); };
    const goDay = (d) => { setDate(d); setMsg(""); };

    // Dropdown options: only times the rulebook accepts
    const fits = (b, f, t) => !check(tidy([...blocks.filter((x) => x !== b), { ...b, from: f, to: t }]));
    const starts = (b) => range(D0, b.to - STEP).filter((h) => fits(b, h, b.to));
    const ends = (b) => range(b.from + STEP, D1).filter((t) => fits(b, b.from, t));

    const total = blocks.reduce((n, b) => n + b.to - b.from, 0);
    const problem = blocks.length ? check(blocks) : "Select at least one time on the schedule.";
    // Same user, different room, overlapping time: warn but allow
    const clashes = blocks.flatMap((b) =>
        MINE.filter((m) => m.room !== code && m.date === b.date && overlaps(b, m)).map((m) => `${ROOMS[m.room].name} (${dayLabel(m.date)}, ${fmt(m.from)}–${fmt(m.to)})`)
    );
    const hint = msg || (!blocks.length ? "Click a slot to start, then click a later slot to stretch your time."
        : cur ? "Click another slot to stretch this time, or a green slot to remove it."
            : "Pick the next time on the schedule.");

    const submit = (ev) => {
        ev.preventDefault();
        if (problem) return;
        // TODO: POST one reservation per time: { room: code, date, start, end, purpose, people }.
        // The server must re-check every rule below and save all of them or none (one transaction).
        navigate("/my-reservations");
    };

    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + offset + i); return d; });
    const [a, b] = [days[0], days[6]];
    const mo = (d, m) => d.toLocaleDateString([], { month: m });
    const monthLabel = a.getMonth() === b.getMonth() ? `${mo(a, "long")} ${a.getFullYear()}` : `${mo(a, "short")} – ${mo(b, "short")} ${b.getFullYear()}`;

    return (
        <div className="res">
            <section className="res-main">
                <Link to="/userRoom" className="res-back">← All rooms</Link>

                <header>
                    <p className="res-eyebrow">{code} · {room.type}</p>
                    <h1 className="res-title">{room.name}</h1>
                    <p className="res-meta">{room.place} · Up to {room.cap}</p>
                    <p className="res-desc">{room.desc}</p>
                    <ul className="res-tags">{room.tags.map((t) => <li key={t}>{t}</li>)}</ul>
                </header>

                <div>
                    <p className="res-month">{monthLabel}</p>
                    <div className="res-strip-wrap">
                        <button type="button" className="res-strip-nav" aria-label="Previous week" disabled={offset === 0} onClick={() => setOffset(offset - 7)}>‹</button>
                        <div className="res-strip">
                            {days.map((d) => {
                                const k = d.toLocaleDateString("en-CA");
                                return (
                                    <button key={k} type="button" className={`res-day${k === date ? " active" : ""}`} onClick={() => goDay(k)}>
                                        <small>{d.toLocaleDateString([], { weekday: "short" })}</small>
                                        <b>{d.getDate() === 1 ? `${mo(d, "short")} 1` : d.getDate()}</b>
                                    </button>
                                );
                            })}
                        </div>
                        <button type="button" className="res-strip-nav" aria-label="Next week" onClick={() => setOffset(offset + 7)}>›</button>
                    </div>
                </div>

                <div className="res-card" style={{ "--i": 1 }}>
                    <div className="res-head">
                        <h2>Schedule · {dayLabel(date)}</h2>
                        <ul className="res-legend">
                            <li><i className="res-sw" /> Available</li>
                            <li><i className="res-sw res-sw-sel" /> Selected</li>
                            <li><i className="res-sw res-sw-taken" /> Reserved</li>
                            <li><i className="res-sw res-sw-mine" /> Your request</li>
                        </ul>
                    </div>
                    <div className="res-bar-scroll">
                        <div className="res-bar-inner">
                            <div className="res-bar" role="group" aria-label="Time slots">
                                {SLOTS.map((h) => {
                                    const on = isSel(date, h);
                                    const t = taken(date, h);
                                    const m = mine(date, h);
                                    const off = !on && !usable(date, h);
                                    const cls = ["res-slot", on && "sel", on && !isSel(date, h - STEP) && "sel-first", on && !isSel(date, h + STEP) && "sel-last", t && "taken", m && "mine", off && !t && !m && "off"].filter(Boolean).join(" ");
                                    return (
                                        <button key={h} type="button" className={cls} disabled={off} aria-pressed={on} title={`${fmt(h)}–${fmt(h + STEP)}`}
                                            aria-label={`${fmt(h)} to ${fmt(h + STEP)}${t ? ", reserved" : m ? ", your request" : ""}`} onClick={() => clickSlot(h)} />
                                    );
                                })}
                            </div>
                            <div className="res-axis">{HOURS.map((h) => <span key={h}>{hourLabel(h)}</span>)}</div>
                        </div>
                    </div>
                    <p className={`res-note${msg ? " res-warn" : ""}`}>{hint}</p>
                </div>

                <p className="res-rules">Open 7 AM – 7 PM · Max 3 hours per time · Up to 3 times · 6 hours per day · Admin approval required</p>
            </section>

            <form className="res-card res-form" style={{ "--i": 2 }} onSubmit={submit}>
                <h2>Request reservation</h2>
                <label>Date<input type="date" min={todayKey} value={date} onChange={(ev) => ev.target.value >= todayKey && goDay(ev.target.value)} required /></label>

                {blocks.length ? (
                    <>
                        <div className="res-blocks">
                            {blocks.map((blk, i) => (
                                <div key={i} className={`res-block${blk === cur ? " active" : ""}`}>
                                    <span className="res-block-date">{dayLabel(blk.date)}</span>
                                    <select aria-label="Start" value={blk.from} onChange={(ev) => edit(blk, { from: +ev.target.value })}>
                                        {starts(blk).map((h) => <option key={h} value={h}>{fmt(h)}</option>)}
                                    </select>
                                    <span>to</span>
                                    <select aria-label="End" value={blk.to} onChange={(ev) => edit(blk, { to: +ev.target.value })}>
                                        {ends(blk).map((h) => <option key={h} value={h}>{fmt(h)}</option>)}
                                    </select>
                                    <button type="button" className="res-link res-x" aria-label="Remove this time" onClick={() => remove(blk)}>✕</button>
                                </div>
                            ))}
                        </div>

                        {cur && (
                            <div className="res-dur">
                                <span>Duration:</span>
                                {[1, 2, 3].map((d) => (
                                    <button key={d} type="button" className="res-chip" disabled={!fits(cur, cur.from, cur.from + d)} onClick={() => edit(cur, { to: cur.from + d })}>{d} hr{d > 1 && "s"}</button>
                                ))}
                                <button type="button" className="res-chip" aria-label="30 minutes shorter" disabled={cur.to - cur.from <= STEP} onClick={() => edit(cur, { to: cur.to - STEP })}>−</button>
                                <button type="button" className="res-chip" aria-label="30 minutes longer" disabled={!fits(cur, cur.from, cur.to + STEP)} onClick={() => edit(cur, { to: cur.to + STEP })}>+</button>
                            </div>
                        )}

                        <div className="res-total">
                            <span>{total} hr total · {blocks.length} of {MAX_BLOCKS} times</span>
                            <span className="res-actions">
                                <button type="button" className="res-chip" disabled={!cur || blocks.length >= MAX_BLOCKS} onClick={() => setAt(null)}>+ Add another time</button>
                                <button type="button" className="res-link" onClick={clear}>Clear all</button>
                            </span>
                        </div>
                    </>
                ) : (
                    <p className="res-empty">Click time slots on the schedule to select them.</p>
                )}

                {clashes.map((c) => <p key={c} className="res-warn">Heads up: you also have {c} at this time. You can still submit.</p>)}

                <label>Purpose<textarea rows="2" placeholder="e.g. Thesis defense rehearsal" value={purpose} onChange={(ev) => setPurpose(ev.target.value)} required /></label>
                <label>Number of people (max {room.cap})<input type="number" min="1" max={room.cap} value={people} onChange={(ev) => setPeople(Math.min(room.cap, Math.max(1, +ev.target.value || 1)))} required /></label>
                <button type="submit" className="res-submit" disabled={Boolean(problem)}>
                    {blocks.length > 1 ? `Submit ${blocks.length} requests` : "Submit request"}
                </button>
                <p className="res-note">{blocks.length && problem ? problem : "Requests stay PENDING until an administrator reviews them."}</p>
            </form>
        </div>
    );
}