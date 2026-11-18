
import { useEffect, useState } from "react";
import PageHeading from "@/components/PageHeading.jsx";
import "./Analytics.css";
import API_URL from "@/config/api.js";

const statusColor = {
  APPROVED: "#397c53",
  PENDING: "#7186a0",
  REJECTED: "#bd5555",
  CANCELLED: "#999999",
  // DONE status color
  DONE: "#24563c",
};

// Bar chart
function Columns({ rows, max }) {
  const highestValue = max > 0 ? max : 1;

  if (!rows.length) {
    return <p>No reservation data available.</p>;
  }

  return (
    <div className="analytics-columns" aria-label="Bookings by room">
      {rows.map((row) => (
        <div key={row.label} className="analytics-column">
          <strong>{row.value}</strong>
          <div className="analytics-column-track">
            <div
              className="analytics-column-bar"
              style={{
                height: `${(row.value / highestValue) * 100}%`,
              }}
            />
          </div>
          <span>{row.label}</span>
        </div>
      ))}
    </div>
  );
}

// Donut chart
function Donut({ slices }) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="analytics-donut">
      <svg
        viewBox="0 0 100 100"
        role="img"
        aria-label="Bookings by status"
        transform="rotate(-90 50 50)"
      >
        <circle
          className="analytics-donut-ring"
          cx="50"
          cy="50"
          r={radius}
        />

        {slices.map(({ label, value, color }, index) => {
          const share = total > 0 ? value / total : 0;
          const dash = share * circumference;
          const dashOffset = -slices.slice(0, index).reduce(
            (sum, slice) => sum + (total > 0 ? slice.value / total : 0) * circumference,
            0,
          );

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
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchReservations() {
      try {
        const response = await fetch(
          `${API_URL}/reservations`,
          { credentials: "include" }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Failed to load analytics."
          );
        }

        const rows = Array.isArray(data)
          ? data
          : data.reservations ?? [];

        setReservations(rows);
      } catch (err) {
        setError(err.message || "Could not connect to the server.");
      } finally {
        setLoading(false);
      }
    }

    fetchReservations();
  }, []);

  if (loading) {
    return (
      <main className="admin-analytics">
        Loading analytics...
      </main>
    );
  }

  if (error) {
    return (
      <main className="admin-analytics">
        <p>Error loading analytics: {error}</p>
      </main>
    );
  }

  // Normalize reservation data from the backend.
  const records = reservations.map((item) => ({
    room:
      item.room_name ??
      item.room ??
      `Room ${item.room_id ?? "Unknown"}`,

    status: String(item.status ?? "UNKNOWN").toUpperCase(),

    requester:
      item.requester_name ||
      item.full_name ||
      [
        item.first_name,
        item.middle_name,
        item.last_name,
      ]
        .filter(Boolean)
        .join(" ") ||
      item.email ||
      "Unknown user",

    date: item.reservation_date,
  }));

  // Number of reservations per room.
  const roomBookings = Object.entries(
    records.reduce((counts, item) => {
      counts[item.room] = (counts[item.room] || 0) + 1;
      return counts;
    }, {})
  ).map(([label, value]) => ({ label, value }));

  // Reservation counts by status.
  const statusShare = Object.entries(statusColor).map(
    ([status, color]) => ({
      label:
        status.charAt(0) + status.slice(1).toLowerCase(),
      value: records.filter(
        (item) => item.status === status
      ).length,
      color,
    })
  );

  // Use the local calendar date.
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  // Most frequent requesters with reservations today.
  const topUsers = Object.entries(
    records
      .filter((item) => {
        if (!item.date) return false;

        const date =
          item.date instanceof Date
            ? [
                item.date.getUTCFullYear(),
                String(item.date.getUTCMonth() + 1).padStart(2, "0"),
                String(item.date.getUTCDate()).padStart(2, "0"),
              ].join("-")
            : String(item.date).slice(0, 10);

        return date === today;
      })
      .reduce((counts, item) => {
        counts[item.requester] =
          (counts[item.requester] || 0) + 1;
        return counts;
      }, {})
  )
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  const max = Math.max(
    0,
    ...roomBookings.map((row) => row.value)
  );

  return (
    <main className="admin-analytics">
      <header className="analytics-heading">
        <PageHeading className="analytics-title" icon="analytics">Overview</PageHeading>
      </header>

      <div className="analytics-grid">
        <section className="analytics-card">
          <div className="analytics-card-head">
            <div>
              <p className="analytics-eyebrow">ROOM DEMAND</p>
              <h2>Bookings by room</h2>
            </div>
            <span>{roomBookings.length} rooms</span>
          </div>

          <Columns rows={roomBookings} max={max} />
        </section>

        <section className="analytics-card">
          <div className="analytics-card-head">
            <div>
              <p className="analytics-eyebrow">
                STATUS BREAKDOWN
              </p>
              <h2>Booking status</h2>
            </div>
          </div>

          <Donut slices={statusShare} />
        </section>
      </div>

      <section className="analytics-card">
        <div className="analytics-card-head">
          <div>
            <p className="analytics-eyebrow">FREQUENT USERS</p>
            <h2>Top requesters today</h2>
          </div>
          <span>Today</span>
        </div>

        <table className="analytics-users">
          <thead>
            <tr>
              <th>#</th>
              <th>User</th>
              <th>Bookings</th>
            </tr>
          </thead>

          <tbody>
            {topUsers.length > 0 ? (
              topUsers.map((user, index) => (
                <tr key={user.name}>
                  <td>
                    <i>{index + 1}</i>
                  </td>
                  <td>{user.name}</td>
                  <td>
                    <b>
                      {user.count} booking
                      {user.count !== 1 ? "s" : ""}
                    </b>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="3">
                  No bookings found for today.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}

export default AdminAnalytics;
