import { reservations } from "../Dashboard/adminDashboardData.js";
import "./Analytics.css";

const uniqueRooms = [...new Set(reservations.map((item) => item.room))];
const roomBookings = uniqueRooms.map((room) => ({
	room,
	count: reservations.filter((item) => item.room === room).length,
}));
// Room hour usage: total booked hours per room.
const roomHours = uniqueRooms.map((room) => ({
	room,
	hours: reservations.filter((item) => item.room === room).reduce((sum, item) => sum + item.hours, 0),
}));
const totalHours = roomHours.reduce((sum, item) => sum + item.hours, 0);
const topFiveUsers = [...new Set(reservations.map((item) => item.requester))]
	.map((name) => ({ name, bookings: reservations.filter((item) => item.requester === name).length }))
	.sort((a, b) => b.bookings - a.bookings)
	.slice(0, 5);

// The horizontal bar list both statistics share.
function Bars({ kicker, title, note, rows, metric, spacing }) {
	const max = Math.max(...rows.map((row) => row[metric]));
	return (
		<section className={`analytics-chart${spacing ? ` ${spacing}` : ""}`}>
			<div className="analytics-section-heading">
				<div><p>{kicker}</p><h2>{title}</h2></div>
				<span>{note}</span>
			</div>
			<div className="analytics-bars">
				{rows.map((row) => (
					<div className="analytics-bar-row" key={row.room}>
						<span>{row.room}</span>
						<div className="analytics-bar-track"><div className="analytics-bar" style={{ width: `${row[metric] / max * 100}%` }} /></div>
						<strong>{row[metric]}</strong>
					</div>
				))}
			</div>
		</section>
	);
}

function AdminAnalytics() {
	return (
		<>
			<main className="admin-analytics">
				<header className="analytics-section-heading analytics-page-heading">
					<div><p>OVERVIEW</p><h2>Reservation activity</h2></div>
					<span>Based on today's bookings</span>
				</header>

				<Bars
					kicker="ROOM DEMAND" title="Bookings by room" note={`${roomBookings.length} rooms`}
					rows={roomBookings} metric="count"
				/>
				<Bars
					kicker="ROOM HOURS" title="Hours of use by room" note={`${totalHours} h booked today`}
					rows={roomHours} metric="hours" spacing="analytics-hours"
				/>

				<section className="analytics-chart analytics-top-users">
					<div className="analytics-section-heading">
						<div><p>FREQUENT USERS</p><h2>Top requesters today</h2></div>
						<span>Today</span>
					</div>
					<div className="analytics-user-table-wrap">
						<table className="analytics-user-table">
							<thead><tr><th>#</th><th>User</th><th>Bookings</th></tr></thead>
							<tbody>
								{topFiveUsers.map((user, index) => (
									<tr key={user.name}>
										<td>{index + 1}</td><td>{user.name}</td><td>{user.bookings}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</section>
			</main>
		</>
	);
}

export default AdminAnalytics;
