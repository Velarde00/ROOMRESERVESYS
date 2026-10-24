import { useState } from "react";
import { reservations } from "../Dashboard/adminDashboardData.js";
import "@/pages/admin/Components/Status.css";
import "@/pages/admin/Components/Buttons.css";

const pageSize = 5;
const filters = ["Pending", "Approved", "In use", "Declined"];

// Reuses the plus SVG from the other admin pages.
const PlusIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
// A reply arrow for responding to a pending request, like the settings gear.
const ReplyIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 6 6v4" /></svg>;

// Same pagination control as the dashboard: < 1 >, < 1 2 >, or max < 1 2 3 >.
function Pager({ page, pageCount, onChange, label }) {
    const current = Math.min(page, pageCount);
    const first = Math.max(1, Math.min(current, pageCount - 2));
    const pages = Array.from({ length: Math.min(3, pageCount) }, (_, index) => first + index);

    return (
        <nav className="table-pagination" aria-label={label}>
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

function ManageReservation() {
    const [requests, setRequests] = useState(reservations);
    const [filter, setFilter] = useState("Pending"); // pending requests are the first thing admins should see
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const filteredRequests = requests.filter((request) => {
        const matchesFilter = !filter || request.status === filter;
        const text = `${request.id} ${request.requester} ${request.room} ${request.purpose}`.toLowerCase();
        return matchesFilter && text.includes(search.toLowerCase());
    });
    // Same paging method as the dashboard: 5 rows per page.
    const pageCount = Math.ceil(filteredRequests.length / pageSize) || 1;
    const currentPage = Math.min(page, pageCount);
    const visibleRequests = filteredRequests.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const emptyRows = pageSize - Math.max(visibleRequests.length, 1); // keeps the table height steady

    // Adds the next demo request so the button always makes a visible reservation.
    function createReservation() {
        const nextId = Math.max(...requests.map((request) => Number(request.id.slice(3)))) + 1;
        setRequests((current) => [
            { id: `RR-${nextId}`, requester: "You", purpose: "New booking", room: "Conference A", time: "4:00 PM", hours: 1, status: "Pending" },
            ...current,
        ]);
        setFilter("Pending"); // jump to the queue where the new request appears
        setPage(1);
    }

    return (
        <>
            <main className="manage-reservations">
                <section className="reservation-list">
                    <div className="reservation-list-heading">
                        <div><p>REVIEW QUEUE</p><h2>Reservation requests</h2></div>
                        <div className="admin-heading-tools">
                            <label>
                                <span>Search</span>
                                <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Name, room, or request ID" />
                            </label>
                            <button className="admin-add-button" type="button" onClick={createReservation}>
                                <PlusIcon />Create reservation
                            </button>
                        </div>
                    </div>
                    <nav className="reservation-filters" aria-label="Filter reservation requests">
                        {filters.map((item) => (
                            <button key={item} type="button" aria-pressed={filter === item} onClick={() => { setFilter(item); setPage(1); }}>
                                {item}<span>{requests.filter((request) => request.status === item).length}</span>
                            </button>
                        ))}
                    </nav>
                    <div className="reservation-table-wrap">
                        <table className="reservation-table">
                            {/* Even widths; the fixed layout keeps columns steady when filters switch. */}
                            <colgroup>
                                <col /><col /><col /><col /><col /><col />
                            </colgroup>
                            <thead><tr><th>Request</th><th>Requester</th><th>Room</th><th>Date &amp; time</th><th>Status</th><th className="action-col">Action</th></tr></thead>
                            <tbody>
                                {visibleRequests.length ? visibleRequests.map((request) => (
                                    <tr key={request.id}>
                                        <td className="reservation-id">{request.id}<small>{request.purpose}</small></td>
                                        <td>{request.requester}</td><td>{request.room}</td><td>Today, {request.time}</td>
                                        <td><span className={`admin-status ${request.status.toLowerCase().replaceAll(" ", "-")}`}>{request.status}</span></td>
                                        <td><div className="table-actions">{request.status === "Pending" ? <button type="button" className="table-action" title={`Respond to ${request.id}`} aria-label={`Respond to ${request.id}`}><ReplyIcon /></button> : "-"}</div></td>
                                    </tr>
                                )) : <tr><td className="reservation-empty" colSpan="6">No requests match your search.</td></tr>}
                                {/* Invisible rows keep the table height steady between pages. */}
                                {Array.from({ length: emptyRows }, (_, index) => (
                                    <tr className="reservation-filler" aria-hidden="true" key={`filler-${index}`}>
                                        <td /><td /><td /><td /><td /><td />
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <Pager page={page} pageCount={pageCount} onChange={setPage} label="Reservation table pages" />
                </section>
            </main>
        </>
    );
}

export default ManageReservation;