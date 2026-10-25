import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import "./reservation.css";

// ---------- Dates ----------
const key = (d) => d.toLocaleDateString("en-CA"); // local YYYY-MM-DD
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const NOW = new Date();
const TODAY = key(NOW);
const NOW_H = Math.ceil((NOW.getHours() + NOW.getMinutes() / 60) * 2) / 2;
const diff = (d) => Math.round((new Date(`${d}T00:00`) - new Date(`${TODAY}T00:00`)) / 864e5);
const mon = (d, m) => d.toLocaleDateString([], { month: m });
const dateLabel = (d) => new Date(`${d}T00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

// ---------- Booking rules ----------
const START = 7, END = 19, STEP = 0.5, MAX_HRS = 3, MAX_AHEAD = 60, MAX_CARDS = 5, MIN_PURPOSE = 5;
const LAST = key(day(MAX_AHEAD));
const SLOTS = Array.from({ length: (END - START) / STEP }, (_, i) => START + i * STEP);
const fmt = (h) => `${Math.floor(h) % 12 || 12}:${h % 1 ? "30" : "00"} ${h < 12 ? "AM" : "PM"}`;
const hrs = (h) => (h < 1 ? `${h * 60} min` : `${h} hr${h > 1 ? "s" : ""}`);
const within = (list, h) => list.some((r) => h >= r.from && h < r.to);
const overlap = (a, b) => a.from < b.to && a.to > b.from;
const LABEL = { incomplete: "Incomplete", available: "Ready", conflict: "Conflict" };
const RULES = [
	`Open ${fmt(START)} – ${fmt(END)}`,
	`Max ${MAX_HRS} hours per reservation`,
	`Book up to ${MAX_AHEAD} days ahead`,
	`Up to ${MAX_CARDS} requests per submission`,
	"On the time bar, click a start slot, then an end slot. Click the start again to remove it",
	"Only reservations added to the summary are submitted",
	"Each request is approved or rejected separately",
];

// TODO: replace with API data
const ROOMS = {
	"CL-101": { name: "Computer Lab 1", type: "Laboratory", place: "Main Building, Floor 1", cap: 40, desc: "40 workstations with dual monitors and a teaching console.", tags: ["Projector", "PCs", "Aircon"] },
	"CL-102": { name: "Computer Lab 2", type: "Laboratory", place: "Main Building, Floor 1", cap: 30, desc: "30 workstations with a whiteboard wall.", tags: ["PCs", "Whiteboard", "Aircon"] },
	"LH-201": { name: "Lecture Room 1", type: "Lecture", place: "Main Building, Floor 2", cap: 80, desc: "Tiered seating with a projector and mic.", tags: ["Projector", "Mic", "Aircon"] },
	"MR-305": { name: "Lecture Room 2", type: "Meeting", place: "Main Building, Floor 2", cap: 12, desc: "Small room for group meetings.", tags: ["TV Display", "Whiteboard"] },
	"AUD-01": { name: "Lecture Room 3", type: "Auditorium", place: "Old High School Building, Floor 2", cap: 300, desc: "Large hall with a stage and sound system.", tags: ["Stage", "Mic", "Sound", "Aircon"] },
};
// Approved bookings only: pending requests never block a slot
const book = (code, n, ...r) => [`${code}|${key(day(n))}`, r.map(([from, to]) => ({ from, to }))];
const BOOKED = Object.fromEntries([book("CL-101", 0, [9, 10], [14, 16]), book("CL-101", 1, [7, 9]), book("CL-101", 2, [7, 19]), book("CL-102", 1, [10, 12])]);
const taken = (room, d) => BOOKED[`${room}|${d}`] || [];
const isFull = (room, d) => (d === TODAY && NOW_H >= END) || taken(room, d).reduce((s, b) => s + b.to - b.from, 0) >= END - START;

// ---------- Card logic (every card is stored and validated on its own) ----------
// open = expanded, added = included in the summary
let uid = 0;
const blank = (room, date, people = "") => ({ id: ++uid, room, date, start: null, len: 1, purpose: "", people, week: Math.floor(diff(date) / 7) * 7, open: true, added: false });
// First open day after `from` for that room, so a new card doesn't start on a duplicate date
const nextFree = (room, from) => { for (let n = diff(from) + 1; n <= MAX_AHEAD; n++) if (!isFull(room, key(day(n)))) return key(day(n)); return from; };

// Ranges held by the user's OTHER cards for the same room and date
const blocks = (cards, c) => cards.filter((o) => o.id !== c.id && o.room === c.room && o.date === c.date && o.start != null).map((o) => ({ from: o.start, to: o.start + o.len }));
const busy = (cards, c, h) => within(taken(c.room, c.date), h) || within(blocks(cards, c), h) || (c.date === TODAY && h < NOW_H);
const maxLen = (cards, c, h) => { let m = 0; while (m < MAX_HRS && h + m < END && !busy(cards, c, h + m)) m += STEP; return m; };

// After a room/date change, keep the time only if it still fits
const refit = (list, id) => list.map((c) => {
	if (c.id !== id || c.start == null) return c;
	const m = maxLen(list, c, c.start);
	return m ? { ...c, len: Math.min(c.len, m) } : { ...c, start: null };
});

function check(cards, c) {
	const room = ROOMS[c.room];
	const t = c.start != null;
	const me = { from: c.start, to: c.start + c.len };
	const hit = taken(c.room, c.date).find((b) => overlap(me, b));
	const clash = blocks(cards, c).find((b) => overlap(me, b));
	const err =
		c.date < TODAY || (t && c.date === TODAY && c.start < NOW_H) ? "That time has already passed."
			: diff(c.date) > MAX_AHEAD ? `Bookings open up to ${MAX_AHEAD} days ahead.`
				: t && (me.from < START || me.to > END) ? "Outside booking hours (7 AM – 7 PM)."
					: t && c.len > MAX_HRS ? "Maximum is 3 hours per reservation."
						: t && hit ? `Already reserved ${fmt(hit.from)}–${fmt(hit.to)}.`
							: t && clash ? "Overlaps another request in this submission."
								: +c.people > room.cap ? `Over capacity (max ${room.cap}).`
									: "";
	if (err) return ["conflict", err];
	const missing = [!t && "a time", c.purpose.trim().length < MIN_PURPOSE && "a purpose", !c.people && "attendees"].filter(Boolean);
	return missing.length ? ["incomplete", `Add ${missing.join(", ")}.`] : ["available", "Ready to add to your summary."];
}

// ---------- One reservation card ----------
function Card({ c, i, cards, status, msg, canRemove, onToggle, onRemove, onPatch, onDate }) {
	const room = ROOMS[c.room];
	const has = c.start != null;
	const end = c.start + c.len;
	const days = Array.from({ length: 7 }, (_, n) => day(c.week + n));
	const [a, b] = [days[0], days[6]];
	const month = a.getMonth() === b.getMonth() ? `${mon(a, "long")} ${a.getFullYear()}` : `${mon(a, "short")} – ${mon(b, "short")} ${b.getFullYear()}`;

	const mine = has ? [{ from: c.start, to: end }] : [];
	const others = blocks(cards, c);
	const edges = [...mine, ...others];
	const cls = (h) => within(taken(c.room, c.date), h) ? "taken" : within(others, h) ? "added" : within(mine, h) ? "picking" : c.date === TODAY && h < NOW_H ? "off" : "";
	const starts = SLOTS.filter((h) => !busy(cards, c, h));
	const mx = has ? maxLen(cards, c, c.start) : 0;
	const ends = Array.from({ length: mx / STEP }, (_, n) => c.start + (n + 1) * STEP);

	// Click a start slot, then an end slot (the end slot is included in the range)
	const pick = (h) => {
		if (!has) return onPatch({ start: h, len: STEP });
		if (h >= c.start && h < end) {
			if (c.len === STEP) return onPatch({ start: null }); // single slot: toggle it off
			if (h === c.start) return onPatch({ start: end - STEP, len: STEP }); // start removed: the end becomes the new start
			if (h === end - STEP) return onPatch({ len: STEP }); // end removed: the start stays
			return onPatch({ len: h + STEP - c.start }); // inside the range: move the end here
		}
		const [from, to] = h < c.start ? [h, end] : [c.start, h + STEP];
		const fits = to - from <= MAX_HRS && SLOTS.filter((x) => x >= from && x < to).every((x) => !busy(cards, c, x));
		onPatch(fits ? { start: from, len: to - from } : { start: h, len: STEP }); // can't join them: restart here
	};

	return (
		<article className={`res-card res-rcard${c.open ? " open" : ""}`}>
			<div className="res-rhead">
				<button type="button" className="res-rtoggle" aria-expanded={c.open} onClick={onToggle}>
					<span className="res-num">{i + 1}</span>
					<span className="res-rsum">
						<b>{dateLabel(c.date)} · {has ? `${fmt(c.start)}–${fmt(end)}` : "No time yet"}</b>
						<small>{[room.name, c.purpose.trim(), c.people && `${c.people} people`].filter(Boolean).join(" · ")}</small>
					</span>
					<span className={`res-badge ${status}`}>{c.added && status === "available" ? "Added ✓" : LABEL[status]}</span>
					<span className="res-chev" aria-hidden="true">▾</span>
				</button>
				{canRemove && <button type="button" className="res-link res-x" onClick={onRemove} aria-label={`Remove reservation ${i + 1}`}>✕</button>}
			</div>

			<div className="res-collapse"><div className="res-clip"><div className="res-rbody">
				<label>Room
					<select value={c.room} onChange={(e) => onPatch({ room: e.target.value })}>
						{Object.entries(ROOMS).map(([k, r]) => <option key={k} value={k}>{r.name} · up to {r.cap}</option>)}
					</select>
				</label>

				<div>
					<div className="res-monthrow">
						<span>{month}</span>
						<input type="date" min={TODAY} max={LAST} value={c.date} aria-label="Jump to date"
							onChange={(e) => e.target.value >= TODAY && e.target.value <= LAST && onDate(e.target.value)} />
					</div>
					<div className="res-strip-wrap">
						<button type="button" className="res-strip-nav" disabled={c.week === 0} onClick={() => onPatch({ week: c.week - 7 })} aria-label="Previous week">‹</button>
						<div className="res-strip">
							{days.map((d) => {
								const k = key(d);
								const off = diff(k) > MAX_AHEAD || isFull(c.room, k);
								return (
									<button key={k} type="button" className={`res-day${k === c.date ? " active" : ""}`} disabled={off} title={off ? "Unavailable" : undefined} onClick={() => onDate(k)}>
										<small>{d.toLocaleDateString([], { weekday: "short" })}</small>
										<b>{d.getDate() === 1 ? `${mon(d, "short")} 1` : d.getDate()}</b>
									</button>
								);
							})}
						</div>
						<button type="button" className="res-strip-nav" disabled={c.week + 7 > MAX_AHEAD} onClick={() => onPatch({ week: c.week + 7 })} aria-label="Next week">›</button>
					</div>
				</div>

				<div>
					<ul className="res-legend">
						<li><i className="res-sw" />Available</li>
						<li><i className="res-sw res-sw-pick" />This request</li>
						<li><i className="res-sw res-sw-add" />Your other requests</li>
						<li><i className="res-sw res-sw-taken" />Reserved</li>
					</ul>
					<div className="res-bar-scroll"><div className="res-bar-inner">
						<div className="res-bar" role="group" aria-label={`Time slots for reservation ${i + 1}`}>
							{SLOTS.map((h) => {
								const k = cls(h);
								const edge = k === "picking" || k === "added";
								return (
									<button key={h} type="button" disabled={busy(cards, c, h)} title={fmt(h)} aria-label={fmt(h)} aria-pressed={has && h >= c.start && h < end}
										className={`res-slot ${k}${edge && edges.some((r) => r.from === h) ? " first" : ""}${edge && edges.some((r) => r.to === h + STEP) ? " last" : ""}`}
										onClick={() => pick(h)} />
								);
							})}
						</div>
						<div className="res-axis">
							{SLOTS.filter((h) => h % 1 === 0).map((h) => <span key={h}>{h === START ? "7 AM" : h === 12 ? "12 PM" : h % 12}</span>)}
						</div>
					</div></div>
				</div>

				<div className="res-dur">
					<label>Start
						<select value={has ? c.start : ""} onChange={(e) => onPatch(e.target.value === "" ? { start: null } : { start: +e.target.value, len: Math.min(c.len, maxLen(cards, c, +e.target.value)) })}>
							<option value="">Start</option>
							{starts.map((h) => <option key={h} value={h}>{fmt(h)}</option>)}
						</select>
					</label>
					<label>End
						<select value={has ? end : ""} disabled={!has} onChange={(e) => onPatch({ len: +e.target.value - c.start })}>
							{!has && <option value="">End</option>}
							{ends.map((h) => <option key={h} value={h}>{fmt(h)}</option>)}
						</select>
					</label>
					<p className="res-readout">{has ? `${hrs(c.len)} · ${fmt(c.start)} – ${fmt(end)}` : "Click a slot for the start, then another for the end."}</p>
				</div>

				<label>Purpose
					<textarea rows="2" value={c.purpose} onChange={(e) => onPatch({ purpose: e.target.value })} placeholder="e.g. Programming laboratory activity" />
				</label>
				<label>Number of attendees (max {room.cap})
					<input type="number" min="1" max={room.cap} value={c.people}
						onChange={(e) => onPatch({ people: e.target.value && String(Math.min(room.cap, Math.max(1, +e.target.value))) })} />
				</label>

				<div className="res-foot">
					<p className={status === "conflict" ? "res-warn" : "res-note"}>{c.added ? "Added to your summary." : msg}</p>
					<button type="button" className={`res-add-btn${c.added ? " ghost" : ""}`} disabled={!c.added && status !== "available"}
						onClick={() => onPatch(c.added ? { added: false } : { added: true, open: false })}>
						{c.added ? "Remove" : "Add"}
					</button>
				</div>
			</div></div></div>
		</article>
	);
}

// ---------- Page ----------
export default function Reservation() {
	const [params] = useSearchParams();
	const code = params.get("room") in ROOMS ? params.get("room") : "CL-101";
	const wanted = params.get("date"); // may arrive from the Find a room filter
	const first = wanted >= TODAY ? wanted : key(day(NOW_H >= END ? 1 : 0));

	const [cards, setCards] = useState(() => {
		const c = blank(code, first);
		const [from, to] = [params.get("from"), params.get("to")];
		return [wanted === first && from ? { ...c, start: +from, len: Math.min(MAX_HRS, Math.max(STEP, to ? +to - +from : 1)) } : c];
	});
	const [sameRoom, setSameRoom] = useState(false); // off by default: each card keeps its own room
	const [sameCount, setSameCount] = useState(false);
	const [sending, setSending] = useState(false);
	const [done, setDone] = useState(null);
	const ref = useRef(`GRP-${NOW.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`); // sent as the idempotency key

	const active = cards.find((c) => c.open) || cards[0];
	const room = ROOMS[active.room];
	const results = cards.map((c) => check(cards, c));
	const added = cards.map((c, i) => ({ c, i, r: results[i] })).filter((x) => x.c.added); // the summary
	const bad = added.find((x) => x.r[0] !== "available");
	const ok = added.length > 0 && !bad;
	const total = added.reduce((s, x) => s + (x.c.start != null ? x.c.len : 0), 0);
	const waiting = cards.length - added.length;

	const update = (id, p) => setCards((list) => {
		let next = list.map((c) => c.id === id ? { ...c, ...p } : {
			...c,
			...(sameRoom && p.room ? { room: p.room } : {}),
			...(sameCount && "people" in p ? { people: p.people } : {}),
		});
		if ("room" in p || "date" in p) next = next.reduce((l, c) => refit(l, c.id), next);
		return next;
	});
	const add = () => {
		const last = cards[cards.length - 1];
		setCards([...cards, blank(last.room, nextFree(last.room, last.date), sameCount ? last.people : "")]);
	};
	const submit = async (ev) => {
		ev.preventDefault();
		if (sending || !ok) return; // blocks double submits and invalid cards
		setSending(true);
		// TODO backend: POST { groupId: ref.current, reservations: added.map(({ c }) => ({ room: c.room, date: c.date, start: c.start, len: c.len, purpose: c.purpose, people: c.people })) }
		// On a conflict response: setSending(false) and show the returned error on that card.
		await new Promise((r) => setTimeout(r, 600));
		setDone(added.map((x) => x.c));
	};

	if (done) return (
		<div className="res res-done">
			<section className="res-card res-form">
				<p className="res-eyebrow">Submitted</p>
				<h1 className="res-title">{done.length} request{done.length > 1 ? "s" : ""} sent</h1>
				<ul className="res-times">
					{done.map((c) => (
						<li key={c.id} className="res-time">
							<span><b>{dateLabel(c.date)}, {fmt(c.start)}–{fmt(c.start + c.len)}</b><br />{ROOMS[c.room].name} · {c.purpose.trim()}</span>
							<small>Pending approval</small>
						</li>
					))}
				</ul>
				<p className="res-note">Reference {ref.current}. Each request is reviewed separately. Track them in My Reservations.</p>
				<Link to="/my-reservations" className="res-submit">View my reservations</Link>
			</section>
		</div>
	);

	return (
		<div className="res">
			<div className="res-main">
				<Link to="/userRoom" className="res-back">← All rooms</Link>
				<header>
					<p className="res-eyebrow">{active.room} · {room.type}</p>
					<h1 className="res-title">{room.name}</h1>
					<p className="res-meta">{room.place} · Up to {room.cap} people</p>
					<p className="res-desc">{room.desc}</p>
					<ul className="res-tags">{room.tags.map((t) => <li key={t}>{t}</li>)}</ul>
				</header>

				<div className="res-listhead">
					<h2>Reservations <span>{cards.length}/{MAX_CARDS}</span></h2>
					<button type="button" className="res-link" onClick={() => setCards([blank(code, first)])}>Clear all</button>
				</div>

				<div className="res-cardlist">
					{cards.map((c, i) => (
						<Card key={c.id} c={c} i={i} cards={cards} status={results[i][0]} msg={results[i][1]} canRemove={cards.length > 1}
							onToggle={() => update(c.id, { open: !c.open })} onRemove={() => setCards(cards.filter((o) => o.id !== c.id))}
							onPatch={(p) => update(c.id, p)} onDate={(d) => update(c.id, { date: d, week: Math.floor(diff(d) / 7) * 7 })} />
					))}
				</div>

				{cards.length < MAX_CARDS && <button type="button" className="res-dashed" onClick={add}>+ Add Another Reservation</button>}

			</div>

			<aside className="res-side">
				<form className="res-card res-form" onSubmit={submit}>
					<h2>Summary</h2>
					{added.length === 0 ? <p className="res-empty">Nothing added yet.</p> : (
						<ul className="res-times">
							{added.map(({ c, i, r }) => (
								<li key={c.id}>
									<button type="button" className="res-sumrow" onClick={() => update(c.id, { open: true })}>
										<span>{i + 1}. {dateLabel(c.date)}{c.start != null && `, ${fmt(c.start)}–${fmt(c.start + c.len)}`}</span>
										<span className={`res-badge ${r[0]}`}>{LABEL[r[0]]}</span>
									</button>
								</li>
							))}
						</ul>
					)}
					<p className="res-total"><span>{added.length} reservation{added.length === 1 ? "" : "s"}</span><span>{hrs(total)} total</span></p>
					<button type="submit" className="res-submit" disabled={!ok || sending}>
						{sending ? "Submitting…" : `Submit ${added.length} reservation${added.length === 1 ? "" : "s"}`}
					</button>
					<p className="res-note">
						{!added.length ? "Add at least one reservation to submit." : bad ? `Reservation ${bad.i + 1}: ${bad.r[1]}` : waiting ? `${waiting} not added yet, so ${waiting === 1 ? "it" : "they"} won't be submitted.` : "Each request is reviewed separately."}
					</p>
				</form>

				<section className="res-card">
					<h2>Rules</h2>
					<ul className="res-rules">{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
				</section>
			</aside>
		</div>
	);
}
