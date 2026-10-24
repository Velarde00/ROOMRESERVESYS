import { useState } from "react";
import { reservations, roomList } from "./adminDashboardData.js";
import "./Dashboard.css";
import "@/pages/admin/Components/Status.css";

const pageSize = 5;
const roomPageSize = 5;

// Shared pagination control used by both tables: < 1 >, < 1 2 >, or max < 1 2 3 >.
function Pager({ page, pageCount, onChange, label }) {
    const current = Math.min(page, pageCount);
    const first = Math.max(1, Math.min(current, pageCount - 2));
    const pages = Array.from({ length: Math.min(3, pageCount) }, (_, index) => first + index);

    return (
        <nav className="dashboard-pagination" aria-label={label}>
            <button onClick={() => onChange(current - 1)} disabled={current === 1} aria-label="Previous page">{"<"}</button>
            {pages.map((pageNumber) => (
                <button key={pageNumber} onClick={() => onChange(pageNumber)} aria-current={current === pageNumber ? "page" : undefined}>
                    {pageNumber}
                </button>
            ))}
            <button onClick={() => onChange(current + 1)} disabled={current === pageCount} aria-label="Next page">{">"}</button>
        </nav>
    );
}


function AdminDash() {
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState(""); // "" = no filter, so everything shows
    const [page, setPage] = useState(1);
    const [roomPage, setRoomPage] = useState(1);
    const [roomSearch, setRoomSearch] = useState("");
    const rooms = roomList.map((room) => {
        const bookings = reservations.filter((item) => item.room === room.name);
        const active = bookings.find((item) => item.status === "In use");
        const approved = bookings.find((item) => item.status === "Approved");
        const pending = bookings.find((item) => item.status === "Pending");
        const status = active ? "In use" : approved ? "Reserved" : "Available";
        const next = active
            ? "Currently occupied"
            : approved
                ? `Reserved at ${approved.time}`
                : pending
                    ? `Pending request at ${pending.time}`
                    : "Open all day";

        return { ...room, status, next };
    });
    const availableCount = rooms.filter((room) => room.status === "Available").length;
    const filteredReservations = reservations.filter(
        (item) =>
            (!statusFilter || item.status === statusFilter) &&
            `${item.id} ${item.requester} ${item.room} ${item.purpose}`.toLowerCase().includes(search.toLowerCase())
    );
    // Same paging method as User Control: 5 rows per page.
    const pageCount = Math.ceil(filteredReservations.length / pageSize) || 1;
    const currentPage = Math.min(page, pageCount);
    const visibleReservations = filteredReservations.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const emptyRows = pageSize - Math.max(visibleReservations.length, 1); // keeps the table height steady

    const filteredRooms = rooms.filter((room) =>
        `${room.name} ${room.location} ${room.status}`.toLowerCase().includes(roomSearch.toLowerCase())
    );
    const roomPageCount = Math.ceil(filteredRooms.length / roomPageSize) || 1;
    const currentRoomPage = Math.min(roomPage, roomPageCount);
    const visibleRooms = filteredRooms.slice((currentRoomPage - 1) * roomPageSize, currentRoomPage * roomPageSize);
    const emptyRoomRows = roomPageSize - Math.max(visibleRooms.length, 1); // keeps the room table height steady

    return (
        <>
            <main className="admin-dashboard">
                <div className="dashboard-content">
                    <section className="dashboard-reservations">
                        <div className="dashboard-section-heading">
                            <div><p className="dashboard-eyebrow">REQUESTS</p><h2>Today's Reservations</h2></div>
                            <span>{filteredReservations.length} results</span>
                        </div>
                        <div className="dashboard-tools">
                            <label className="dashboard-search">
                                <span>Search</span>
                                <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Name, room, or request ID" />
                            </label>
                            <div className="dashboard-filters" aria-label="Filter reservations by status">
                                {["Pending", "Approved", "In use"].map((status) => (
                                    <button key={status} type="button" aria-pressed={statusFilter === status} onClick={() => { setStatusFilter(statusFilter === status ? "" : status); setPage(1); }}>{status}</button>
                                ))}
                            </div>
                        </div>
                        <div className="dashboard-table-wrap">
                            <table className="dashboard-table">
                                {/* Fixed column widths so the text never shifts when rows change. */}
                                <colgroup>
                                    <col style={{ width: "22%" }} />
                                    <col style={{ width: "24%" }} />
                                    <col style={{ width: "18%" }} />
                                    <col style={{ width: "18%" }} />
                                    <col />
                                </colgroup>
                                <thead><tr><th>Request</th><th>Requester</th><th>Room</th><th>Time</th><th>Status</th></tr></thead>
                                <tbody>
                                    {visibleReservations.length ? visibleReservations.map((item) => (
                                        <tr key={item.id}>
                                            <td className="dashboard-request-id">{item.id}<small>{item.purpose}</small></td>
                                            <td>{item.requester}</td><td>{item.room}</td><td>{item.time}</td>
                                            <td><span className={`admin-status ${item.status.toLowerCase().replaceAll(" ", "-")}`}>{item.status}</span></td>
                                        </tr>
                                    )) : <tr><td className="dashboard-empty" colSpan="5">No reservations match this search.</td></tr>}
                                    {/* Invisible rows fill the page so the table keeps the same height. */}
                                    {Array.from({ length: emptyRows }, (_, index) => (
                                        <tr className="dashboard-empty-row" aria-hidden="true" key={`empty-${index}`}>
                                            <td /><td /><td /><td /><td />
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {/* Always shown so the position stays the same. */}
                        <Pager page={page} pageCount={pageCount} onChange={setPage} label="Reservation table pages" />
                    </section>

                    <aside className="dashboard-rooms">
                        <div className="dashboard-section-heading">
                            <div><p className="dashboard-eyebrow">CAPACITY</p><h2>Room availability</h2></div>
                            <span>{availableCount} open</span>
                        </div>
                        <label className="dashboard-search dashboard-room-search">
                            <span>Search</span>
                            <input value={roomSearch} onChange={(event) => { setRoomSearch(event.target.value); setRoomPage(1); }} placeholder="Room name or location" />
                        </label>
                        <div className="dashboard-room-table-wrap">
                            <table className="dashboard-room-table">
                                <colgroup>
                                    <col style={{ width: "40%" }} />
                                    <col style={{ width: "28%" }} />
                                    <col />
                                </colgroup>
                                <thead><tr><th>Room</th><th>Status</th><th>Next</th></tr></thead>
                                <tbody>
                                    {visibleRooms.map((room) => (
                                        <tr key={room.name}>
                                            <td className="dashboard-room-name">{room.name}<small>{room.location}</small></td>
                                            <td><span className={`admin-status ${room.status.toLowerCase().replaceAll(" ", "-")}`}>{room.status}</span></td>
                                            <td className="dashboard-room-next">{room.next}</td>
                                        </tr>
                                    ))}
                                    {/* Blank rows fill the page so new rooms drop into a ready slot. */}
                                    {Array.from({ length: emptyRoomRows }, (_, index) => (
                                        <tr className="dashboard-room-empty-row" aria-hidden="true" key={`room-empty-${index}`}>
                                            <td /><td /><td />
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <Pager page={roomPage} pageCount={roomPageCount} onChange={setRoomPage} label="Room list pages" />
                    </aside>
                </div>
            </main>
        </>
    );
}

export default AdminDash;