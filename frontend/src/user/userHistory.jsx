import { useState } from "react";
import { demoUserId } from "../context/demoDataStore";
import { useDemoData } from "../context/useDemoData";
import { EmptyState, StatusBadge, WorkflowPage } from "../components/WorkflowPage";

function formatDate(value) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${value}T12:00:00`));
}

function UserHistory() {
    const { reservations, rooms } = useDemoData();
    const [query, setQuery] = useState("");
    const roomNames = new Map(rooms.map((room) => [room.id, room.name]));
    const history = reservations
        .filter((reservation) => reservation.userId === demoUserId)
        .filter((reservation) => ["COMPLETED", "CANCELLED", "REJECTED"].includes(reservation.status))
        .filter((reservation) => `${roomNames.get(reservation.roomId)} ${reservation.purpose}`.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((first, second) => second.date.localeCompare(first.date));

    return (
        <WorkflowPage
            eyebrow="ROOM RESERVE / PAST BOOKINGS"
            title="Reservation history"
            description="A record of completed, cancelled, and declined requests."
        >
            <section className="workflow-panel" aria-label="Reservation history">
                <div className="workflow-toolbar">
                    <span className="workflow-result-count">{history.length} past requests</span>
                    <label className="workflow-field workflow-search">
                        <span className="visually-hidden">Search reservation history</span>
                        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search room or purpose" />
                    </label>
                </div>
                {history.length ? (
                    <div className="workflow-table-wrap">
                        <table className="workflow-table">
                            <thead>
                                <tr><th scope="col">Room and purpose</th><th scope="col">Date</th><th scope="col">Time</th><th scope="col">Outcome</th></tr>
                            </thead>
                            <tbody>
                                {history.map((reservation) => (
                                    <tr key={reservation.id}>
                                        <td><strong>{roomNames.get(reservation.roomId) || "Room removed"}</strong><small>{reservation.purpose}</small></td>
                                        <td>{formatDate(reservation.date)}</td>
                                        <td>{reservation.startTime}–{reservation.endTime}</td>
                                        <td><StatusBadge status={reservation.status} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <EmptyState title="No past requests found">
                        {query ? "Try a different room name or purpose." : "Completed or closed requests will appear here."}
                    </EmptyState>
                )}
            </section>
        </WorkflowPage>
    );
}

export default UserHistory;