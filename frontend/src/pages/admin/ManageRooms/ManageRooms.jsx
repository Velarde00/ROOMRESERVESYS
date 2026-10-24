import { useState } from "react";
import { reservations, roomList } from "../Dashboard/adminDashboardData.js";
import { Icon } from "@/components/sidebar.jsx";
import "./ManageRooms.css";
import "@/pages/admin/Components/Buttons.css";
import "@/pages/admin/Components/Status.css";

const filters = ["All", "Available", "Reserved", "In use", "Unavailable"];

const pageSize = 5;

function RoomControl() {
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("All");
    const [page, setPage] = useState(1);
    // Room status comes straight from today's reservation list.
    const rooms = roomList.map((room) => {
        const bookings = reservations.filter((item) => item.room === room.name);
        const status = bookings.find((item) => item.status === "In use") ? "In use"
            : bookings.find((item) => item.status === "Approved") ? "Reserved" : "Available";
        return { ...room, status };
    });
    const filteredRooms = rooms.filter((room) => {
        const matchesFilter = filter === "All" || room.status === filter;
        const text = `${room.name} ${room.location}`.toLowerCase();
        return matchesFilter && text.includes(search.toLowerCase());
    });
    // Same paging method as User Control: 5 rows per page.
    const pageCount = Math.max(1, Math.ceil(filteredRooms.length / pageSize));
    const currentPage = Math.min(page, pageCount);
    const firstPage = Math.max(1, Math.min(currentPage, pageCount - 2));
    const visiblePages = Array.from({ length: Math.min(3, pageCount) }, (_, index) => firstPage + index);
    // Select the current page's rooms and fill empty slots to keep the table height steady.
    const visibleRooms = filteredRooms.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const fillerRows = visibleRooms.length ? pageSize - visibleRooms.length : pageSize - 1;

    return (
        <>
            <main className="room-control">
                <header className="room-control-heading">
                    <div><p>ROOMS</p><h2>Room control</h2></div>
                    <div className="admin-heading-tools">
                        <label className="room-control-search"><span>Search</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Room or location" /></label>
                        <button className="admin-add-button" type="button">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                            Create room
                        </button>
                    </div>
                </header>

                <section className="room-control-list">
                    <nav className="room-control-filters" aria-label="Filter rooms by availability">
                        {filters.map((item) => (
                            <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)}>
                                {item}<span>{item === "All" ? rooms.length : rooms.filter((room) => room.status === item).length}</span>
                            </button>
                        ))}
                    </nav>
                    <div className="room-control-table-wrap">
                        <table className="room-control-table">
                            {/* Fixed widths so filtering never moves the columns. */}
                            <colgroup>
                                <col style={{ width: "20%" }} />
                                <col style={{ width: "28%" }} />
                                <col style={{ width: "20%" }} />
                                <col style={{ width: "16%" }} />
                                <col style={{ width: "16%" }} />
                            </colgroup>
                            <thead><tr><th>Room</th><th>Location</th><th>Status</th><th className="action-col">Logs</th><th className="action-col">Access</th></tr></thead>
                            <tbody>
                                {visibleRooms.length ? visibleRooms.map((room) => (
                                    <tr key={room.name}>
                                        <td className="room-control-name">{room.name}</td>
                                        <td>{room.location}</td>
                                        <td><span className={`admin-status ${room.status.toLowerCase().replaceAll(" ", "-")}`}>{room.status}</span></td>
                                        <td>
                                            <div className="table-actions">
                                                <button className="table-action" type="button" title={`Logs for ${room.name}`} aria-label={`Logs for ${room.name}`}><Icon name="logs" /></button>
                                            </div>
                                        </td>
                                        <td>
                                            <div className="table-actions">
                                                <button className="table-action" type="button" title={`Access for ${room.name}`} aria-label={`Access for ${room.name}`}><Icon name="settings" /></button>
                                            </div>
                                        </td>
                                    </tr>
                                )) : <tr><td className="room-control-empty" colSpan="5">No rooms match your search.</td></tr>}
                                {/* Invisible rows keep the table exactly as tall as the full list. */}
                                {Array.from({ length: fillerRows }, (_, index) => (
                                    <tr className="room-control-filler" aria-hidden="true" key={`filler-${index}`}>
                                        <td /><td /><td /><td /><td />
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {/* Always shown so the position stays the same; arrows disable at either end. */}
                    <nav className="table-pagination" aria-label="Room table pages">
                        <button onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1} aria-label="Previous page">{"<"}</button>
                        {visiblePages.map((pageNumber) => (
                            <button key={pageNumber} onClick={() => setPage(pageNumber)} aria-current={currentPage === pageNumber ? "page" : undefined}>
                                {pageNumber}
                            </button>
                        ))}
                        <button onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount} aria-label="Next page">{">"}</button>
                    </nav>
                </section>
            </main>
        </>
    );
}

export default RoomControl;