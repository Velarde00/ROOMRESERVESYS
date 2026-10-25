import { Fragment, useState } from "react";
import { reservations, rooms as roomData } from "./adminDashboardData.js";
import "./Dashboard.css";

const NOW = new Date();
const TODAY = NOW.toLocaleDateString("en-CA");
const NOW_H = NOW.getHours() + NOW.getMinutes() / 60;
const PAGE = 5;
const FILTERS = ["all", "pending", "approved", "in use", "rejected", "completed", "cancelled"];
const SCOPES = [["upcoming", "Today & upcoming"], ["today", "Today only"], ["all", "All dates"]];

const fmt = (h) => `${Math.floor(h) % 12 || 12}:${h % 1 ? "30" : "00"} ${h < 12 ? "AM" : "PM"}`;
const dateLabel = (d) => new Date(`${d}T00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
const ended = (r) => r.date < TODAY || (r.date === TODAY && r.end <= NOW_H);
const live = (r) => r.status !== "approved" ? r.status : ended(r) ? "completed" : r.date === TODAY && r.start <= NOW_H ? "in use" : "approved";
const Badge = ({ s }) => <span className={`dash-badge ${s.replace(" ", "-")}`}><span className="dash-dot" />{s}</span>;
const has = (text, q) => text.toLowerCase().includes(q.trim().toLowerCase());

function Pager({ page, count, onChange, label }) {
	const cur = Math.min(page, count);
	const first = Math.max(1, Math.min(cur, count - 2));
	return (
		<nav className="dash-pager" aria-label={label}>
			<button type="button" onClick={() => onChange(cur - 1)} disabled={cur === 1} aria-label="Previous page">‹</button>
			{Array.from({ length: Math.min(3, count) }, (_, i) => first + i).map((n) => (
				<button key={n} type="button" onClick={() => onChange(n)} aria-current={cur === n ? "page" : undefined}>{n}</button>
			))}
			<button type="button" onClick={() => onChange(cur + 1)} disabled={cur === count} aria-label="Next page">›</button>
		</nav>
	);
}

export default function AdminDash() {
	const [items, setItems] = useState(reservations);
	const [rooms, setRooms] = useState(roomData);
	const [f, setF] = useState({ q: "", status: "all", scope: "upcoming", page: 1, rq: "", rpage: 1 });
	const [rejecting, setRejecting] = useState(null);
	const [note, setNote] = useState("");
	const [feedback, setFeedback] = useState("");
	const set = (p) => setF({ ...f, page: 1, rpage: 1, ...p });

	const notify = (msg) => { setFeedback(msg); setTimeout(() => setFeedback(""), 3500); };
	const patch = (id, p) => { setItems((list) => list.map((r) => (r.id === id ? { ...r, ...p } : r))); notify(`Request ${id} updated.`); };
	const reject = (id) => { patch(id, { status: "rejected", note: note.trim() }); setRejecting(null); setNote(""); };
	const clash = (r) => items.find((o) => o.id !== r.id && o.status === "approved" && o.code === r.code && o.date === r.date && r.start < o.end && r.end > o.start);

	const byCode = Object.fromEntries(rooms.map((r) => [r.code, r]));
	const scoped = items
		.map((r) => ({ ...r, s: live(r), room: byCode[r.code] }))
		.filter((r) => (f.scope === "all" || (f.scope === "today" ? r.date === TODAY : r.date >= TODAY)) && has(`${r.id} ${r.requester} ${r.purpose} ${r.code} ${r.room?.name || ""}`, f.q))
		.sort((a, b) => (a.date + String(a.start).padStart(5, "0")).localeCompare(b.date + String(b.start).padStart(5, "0")));
	const rows = scoped.filter((r) => f.status === "all" || r.s === f.status);
	const count = (s) => (s === "all" ? scoped : scoped.filter((r) => r.s === s)).length;
	const pages = Math.ceil(rows.length / PAGE) || 1;
	const page = Math.min(f.page, pages);
	const visible = rows.slice((page - 1) * PAGE, page * PAGE);

	const todays = items.filter((r) => r.date === TODAY && r.status === "approved");
	const roomRows = rooms.map((r) => {
		const mine = todays.filter((b) => b.code === r.code).sort((a, b) => a.start - b.start);
		const cur = mine.find((b) => b.start <= NOW_H && NOW_H < b.end);
		const nxt = mine.find((b) => b.start > NOW_H);
		return {
			...r,
			s: !r.active ? "inactive" : cur ? "in use" : nxt ? "reserved" : "available",
			next: !r.active ? "Closed for booking" : cur ? `Until ${fmt(cur.end)}` : nxt ? `Next at ${fmt(nxt.start)}` : "Free rest of today",
		};
	});
	const shownRooms = roomRows.filter((r) => has(`${r.name} ${r.code} ${r.building} ${r.s}`, f.rq));
	const rPages = Math.ceil(shownRooms.length / PAGE) || 1;
	const rPage = Math.min(f.rpage, rPages);
	const open = roomRows.filter((r) => r.s !== "in use" && r.s !== "inactive").length;
	const pendingCount = items.filter((r) => r.status === "pending" && !ended(r)).length;
	const activeCount = roomRows.filter((r) => r.s === "in use").length;

	const stats = [
		{
			label: "Pending Requests",
			v: pendingCount,
			sub: pendingCount > 0 ? "Requires review" : "All cleared",
			flag: pendingCount > 0 ? "alert" : "ok",
			icon: <svg viewBox="0 0 24 24" className="dash-stat-icon"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
			onClick: () => set({ status: "pending" })
		},
		{
			label: "Bookings Today",
			v: todays.length,
			sub: `${activeCount} currently in use`,
			flag: "info",
			icon: <svg viewBox="0 0 24 24" className="dash-stat-icon"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></svg>,
			onClick: () => set({ scope: "today", status: "all" })
		},
		{
			label: "Rooms Open Now",
			v: `${open}/${rooms.length}`,
			sub: `${rooms.length - open} in use / closed`,
			flag: "neutral",
			icon: <svg viewBox="0 0 24 24" className="dash-stat-icon"><path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 9h1M14 9h1M9 13h1M14 13h1" /></svg>,
			onClick: () => set({ rq: "" })
		},
	];

	return (
		<main className="dash">
			<header className="dash-topbar">
				<div>
					<p className="dash-eyebrow">Facility Admin Portal</p>
					<h1 className="dash-title">Dashboard</h1>
				</div>
				<div className="dash-time-tag">
					<span className="dash-pulse" />
					<span>Live · {NOW.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
				</div>
			</header>

			{feedback && <div className="dash-toast" role="status">{feedback}</div>}

			<div className="dash-stats">
				{stats.map((s, idx) => (
					<button key={s.label} type="button" className={`dash-stat is-${s.flag}`} style={{ "--i": idx }} onClick={s.onClick}>
						<div className="dash-stat-top">
							<div className="dash-stat-meta">
								<span className="dash-stat-title">{s.label}</span>
								<b className="dash-stat-val">{s.v}</b>
							</div>
							<div className="dash-stat-badge">{s.icon}</div>
						</div>
						<small className="dash-stat-sub">{s.sub} →</small>
					</button>
				))}
			</div>

			<div className="dash-content">
				<section className="dash-panel">
					<div className="dash-head">
						<h2>Reservation Oversight</h2>
						<span className="dash-count-tag">{rows.length} records</span>
					</div>
					<div className="dash-tools">
						<div className="dash-search-wrap">
							<svg className="dash-icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
							<input className="dash-input" type="search" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Search requester, room, purpose, or ID..." aria-label="Search reservations" />
						</div>
						<select className="dash-input dash-select" value={f.scope} onChange={(e) => set({ scope: e.target.value })} aria-label="Date range">
							{SCOPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
						</select>
					</div>

					<div className="dash-filters" role="group" aria-label="Filter by status">
						{FILTERS.map((s) => (
							<button key={s} type="button" aria-pressed={f.status === s} onClick={() => set({ status: s })}>
								{s} <i>{count(s)}</i>
							</button>
						))}
					</div>

					<div className="dash-wrap">
						<table className="dash-table">
							<thead>
								<tr><th>Request ID & Purpose</th><th>Requester</th><th>Room</th><th>Schedule</th><th>Status</th><th>Review Action</th></tr>
							</thead>
							<tbody>
								{visible.length === 0 && (
									<tr>
										<td className="dash-none" colSpan="6">
											<div className="dash-empty-content">
												<p>No reservations found matching current criteria.</p>
												{(f.q || f.status !== "all" || f.scope !== "upcoming") && (
													<button type="button" className="dash-link-btn" onClick={() => set({ q: "", status: "all", scope: "upcoming" })}>Reset filters</button>
												)}
											</div>
										</td>
									</tr>
								)}
								{visible.map((r) => {
									const hit = r.status === "pending" && clash(r);
									return (
										<Fragment key={r.id}>
											<tr className={r.status === "pending" && hit ? "has-clash" : ""}>
												<td className="dash-id" title={`Group ${r.group}`}>
													<strong>{r.id}</strong>
													<small>{r.purpose} · {r.people} pax</small>
													{r.note && <small className="dash-note">Note: {r.note}</small>}
												</td>
												<td className="dash-user"><b>{r.requester}</b></td>
												<td><b>{r.room?.name || r.code}</b><small>{r.code}</small></td>
												<td><b>{dateLabel(r.date)}</b><small>{fmt(r.start)} – {fmt(r.end)}</small></td>
												<td><Badge s={r.s} /></td>
												<td>
													{r.status === "pending" ? (
														<div className="dash-actions">
															<button type="button" className="dash-btn" disabled={Boolean(hit) || ended(r)} title={ended(r) ? "Time passed" : hit ? "Clash detected" : undefined} onClick={() => patch(r.id, { status: "approved" })}>Approve</button>
															<button type="button" className="dash-btn ghost" onClick={() => { setRejecting(r.id); setNote(""); }}>Reject</button>
															{hit && <span className="dash-warn" title={`Overlaps with approved booking ${hit.id}`}>⚠️ Clash w/ {hit.id}</span>}
														</div>
													) : <span className="dash-done">—</span>}
												</td>
											</tr>
											{rejecting === r.id && (
												<tr className="dash-reject">
													<td colSpan="6">
														<div className="dash-reject-box">
															<input className="dash-input" autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="Provide rejection explanation for requester..." aria-label="Rejection reason" />
															<button type="button" className="dash-btn danger" disabled={note.trim().length < 5} onClick={() => reject(r.id)}>Confirm Reject</button>
															<button type="button" className="dash-btn ghost" onClick={() => setRejecting(null)}>Cancel</button>
														</div>
													</td>
												</tr>
											)}
										</Fragment>
									);
								})}
							</tbody>
						</table>
					</div>
					<Pager page={page} count={pages} onChange={(n) => setF({ ...f, page: n })} label="Reservation pages" />
				</section>

				<aside className="dash-panel dash-rooms">
					<div className="dash-head">
						<h2>Facility Live Status</h2>
						<span className="dash-count-tag">{open} available</span>
					</div>
					<div className="dash-search-wrap">
						<svg className="dash-icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
						<input className="dash-input" type="search" value={f.rq} onChange={(e) => set({ rq: e.target.value })} placeholder="Filter by room, code or building..." aria-label="Search rooms" />
					</div>
					<div className="dash-wrap">
						<table className="dash-table">
							<thead><tr><th>Facility</th><th>Status</th><th>Utilization</th></tr></thead>
							<tbody>
								{shownRooms.length === 0 && <tr><td className="dash-none" colSpan="3">No rooms match filter.</td></tr>}
								{shownRooms.slice((rPage - 1) * PAGE, rPage * PAGE).map((r) => (
									<tr key={r.code}>
										<td className="dash-id">
											<strong>{r.name}</strong>
											<small>{r.code} · {r.building}</small>
										</td>
										<td><Badge s={r.s} /></td>
										<td>
											<span className="dash-next-text">{r.next}</span>
											<button type="button" className={`dash-toggle-btn ${r.active ? "is-off" : "is-on"}`} onClick={() => {
												setRooms(rooms.map((o) => (o.code === r.code ? { ...o, active: !o.active } : o)));
												notify(`${r.name} marked ${r.active ? "Inactive" : "Active"}.`);
											}}>
												{r.active ? "Deactivate" : "Activate"}
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<Pager page={rPage} count={rPages} onChange={(n) => setF({ ...f, rpage: n })} label="Room pages" />
				</aside>
			</div>
		</main>
	);
}
