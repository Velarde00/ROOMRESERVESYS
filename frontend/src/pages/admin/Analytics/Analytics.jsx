import { reservations } from "../Dashboard/adminDashboardData.js";
import "./Analytics.css";

// analytics data
const statusColor = { Approved: "#397c53", Pending: "#7186a0", "In use": "#ce8a27" };

const roomBookings = [...new Set(reservations.map((item) => item.room))]
	.map((room) => ({ label: room, value: reservations.filter((item) => item.room === room).length }));
const statusShare = Object.keys(statusColor).map((label) => ({
	label,
	value: reservations.filter((item) => item.status === label).length,
	color: statusColor[label],
}));

const topUsers = [...new Set(reservations.map((item) => item.requester))]
	.map((name) => ({ name, count: reservations.filter((item) => item.requester === name).length }))
	.sort((a, b) => b.count - a.count)
	.slice(0, 4);

// bar chart
function Columns({ rows, max }) {
	return (
		<div className="analytics-columns" aria-label="Bookings by room">
			{rows.map((row) => (
				<div key={row.label} className="analytics-column">
					<strong>{row.value}</strong>
					<div className="analytics-column-track"><div className="analytics-column-bar" style={{ height: `${row.value / max * 100}%` }} /></div>
					<span>{row.label}</span>
				</div>
			))}
		</div>
	);
}

// pie chart
function Donut({ slices }) {
	const total = slices.reduce((sum, slice) => sum + slice.value, 0);
	// pie math
	const C = 2 * Math.PI * 40;
	let used = 0;
	return (
		<div className="analytics-donut">
			<svg viewBox="0 0 100 100" role="img" aria-label="Bookings by status">
				<circle className="analytics-donut-ring" cx="50" cy="50" r="40" />
				{slices.map(({ label, value, color }) => {
					const slice = (
						<circle
							key={label}
							cx="50" cy="50" r="40"
							stroke={color} strokeWidth="15" fill="none"
							strokeDasharray={`${value / total * C - 2} ${C}`}
							strokeDashoffset={C * (0.25 - used / total)}
						/>
					);
					used += value;
					return slice;
				})}
			</svg>
			<ul className="analytics-legend">
				{slices.map(({ label, value, color }) => (
					<li key={label}>
						<i style={{ background: color }} />
						<span>{label}</span>
						<b>{value}</b>
					</li>
				))}
			</ul>
		</div>
	);
}

function AdminAnalytics() {
	const max = Math.max(...roomBookings.map((row) => row.value));
	return (
		<main className="admin-analytics">
			<header className="analytics-heading">
				<h1 className="analytics-title">Overview</h1>
			</header>

			<div className="analytics-grid">
				<section className="analytics-card">
					<div className="analytics-card-head">
						<div><p className="analytics-eyebrow">ROOM DEMAND</p><h2>Bookings by room</h2></div>
						<span>{roomBookings.length} rooms</span>
					</div>
					<Columns rows={roomBookings} max={max} />
				</section>

				<section className="analytics-card">
					<div className="analytics-card-head">
						<div><p className="analytics-eyebrow">STATUS BREAKDOWN</p><h2>Booking status</h2></div>
					</div>
					<Donut slices={statusShare} />
				</section>
			</div>

			<section className="analytics-card">
				<div className="analytics-card-head">
					<div><p className="analytics-eyebrow">FREQUENT USERS</p><h2>Top requesters today</h2></div>
					<span>Today</span>
				</div>
				<table className="analytics-users">
					<thead><tr><th>#</th><th>User</th><th>Bookings</th></tr></thead>
					<tbody>
						{topUsers.map((user, index) => (
							<tr key={user.name}>
								<td><i>{index + 1}</i></td>
								<td>{user.name}</td>
								<td><b>{user.count} booking{user.count > 1 ? "s" : ""}</b></td>
							</tr>
						))}
					</tbody>
				</table>
			</section>
		</main>
	);
}

export default AdminAnalytics;
