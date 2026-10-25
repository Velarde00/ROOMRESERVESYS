import "./Analytics.css";

const statusColor = { Approved: "#397c53", Pending: "#7186a0", "In use": "#ce8a27" };

const mockReservations = [
	{ room: "Room 101", status: "Approved", requester: "Maria Santos" },
	{ room: "Room 101", status: "Approved", requester: "Maria Santos" },
	{ room: "Room 101", status: "Pending", requester: "David Cruz" },
	{ room: "Room 202", status: "Approved", requester: "Nicole Lim" },
	{ room: "Room 202", status: "In use", requester: "Andrea Dela Cruz" },
	{ room: "Room 202", status: "Pending", requester: "Rafael Gomez" },
	{ room: "Room 303", status: "Approved", requester: "Sofia Bautista" },
	{ room: "Room 303", status: "Approved", requester: "Sofia Bautista" },
	{ room: "Room 303", status: "In use", requester: "Paolo Garcia" },
	{ room: "Room 404", status: "Pending", requester: "Liza Ramos" },
	{ room: "Room 404", status: "Approved", requester: "Jose Reyes" },
	{ room: "Room 505", status: "Approved", requester: "Gabriel Mendoza" },
	{ room: "Room 505", status: "Pending", requester: "Gabriel Mendoza" },
	{ room: "Room 505", status: "In use", requester: "Maria Santos" },
];

const roomBookings = [...new Set(mockReservations.map((item) => item.room))]
	.map((room) => ({ label: room, value: mockReservations.filter((item) => item.room === room).length }));

const statusShare = Object.keys(statusColor).map((label) => ({
	label,
	value: mockReservations.filter((item) => item.status === label).length,
	color: statusColor[label],
}));

const topUsers = [...new Set(mockReservations.map((item) => item.requester))]
	.map((name) => ({ name, count: mockReservations.filter((item) => item.requester === name).length }))
	.sort((a, b) => b.count - a.count)
	.slice(0, 4);

// bar chart
function Columns({ rows, max }) {
	const highestValue = max > 0 ? max : 1;
	return (
		<div className="analytics-columns" aria-label="Bookings by room">
			{rows.map((row) => (
				<div key={row.label} className="analytics-column">
					<strong>{row.value}</strong>
					<div className="analytics-column-track">
						<div className="analytics-column-bar" style={{ height: `${(row.value / highestValue) * 100}%` }} />
					</div>
					<span>{row.label}</span>
				</div>
			))}
		</div>
	);
}

// pie chart
function Donut({ slices }) {
	const total = slices.reduce((sum, slice) => sum + slice.value, 0);
	const radius = 40;
	const circumference = 2 * Math.PI * radius;
	let used = 0;

	return (
		<div className="analytics-donut">
			<svg viewBox="0 0 100 100" role="img" aria-label="Bookings by status" transform="rotate(-90 50 50)">
				<circle className="analytics-donut-ring" cx="50" cy="50" r={radius} />
				{slices.map(({ label, value, color }) => {
					const share = total > 0 ? value / total : 0;
					const dash = share * circumference;
					const dashOffset = -used;
					used += dash;

					return (
						<circle
							key={label}
							cx="50"
							cy="50"
							r={radius}
							stroke={color}
							strokeWidth="15"
							fill="none"
							strokeDasharray={`${dash} ${circumference}`}
							strokeDashoffset={dashOffset}
						/>
					);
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
	const max = Math.max(0, ...roomBookings.map((row) => row.value));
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
