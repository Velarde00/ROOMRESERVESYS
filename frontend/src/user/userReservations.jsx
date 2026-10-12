import { useState } from "react";
import { Link } from "react-router-dom";
import { demoUserId } from "../context/demoDataStore";
import { useDemoData } from "../context/useDemoData";
import { EmptyState, StatusBadge, WorkflowPage } from "../components/WorkflowPage";

const filters = ["ALL", "PENDING", "APPROVED", "REJECTED"];

function formatDate(value) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${value}T12:00:00`));
}

function UserReservations() {
    const { reservations, rooms } = useDemoData();
    const [filter, setFilter] = useState("ALL");
    const roomNames = new Map(rooms.map((room) => [room.id, room.name]));
    const visibleReservations = reservations
        .filter((reservation) => reservation.userId === demoUserId)
        .filter((reservation) => filter === "ALL" || reservation.status === filter)
        .sort((first, second) => `${first.date}${first.startTime}`.localeCompare(`${second.date}${second.startTime}`));

    return (
        <WorkflowPage
            eyebrow="ROOM RESERVE / MY BOOKINGS"
            title="My reservations"
            description="Check upcoming bookings and review decisions on your requests."
            action={<Link className="workflow-button workflow-button-primary" to="/userReserve">New reservation</Link>}
        >
            <section className="workflow-panel" aria-label="My reservation list">
                <div className="workflow-toolbar">
                    <div className="workflow-filter-group" aria-label="Filter reservations">
                        {filters.map((status) => (
                            <button
                                className={`workflow-filter ${filter === status ? "active" : ""}`}
                                type="button"
                                key={status}
                                aria-pressed={filter === status}
                                onClick={() => setFilter(status)}
                            >
                                {status === "ALL" ? "All" : status.charAt(0) + status.slice(1).toLowerCase()}
                            </button>
                        ))}
                    </div>
                    <span className="workflow-result-count">{visibleReservations.length} requests</span>
                </div>
                {visibleReservations.length ? (
                    <div className="workflow-table-wrap">
                        <table className="workflow-table">
                            <thead>
                                <tr><th scope="col">Room and purpose</th><th scope="col">Date</th><th scope="col">Time</th><th scope="col">Status</th></tr>
                            </thead>
                            <tbody>
                                {visibleReservations.map((reservation) => (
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
                    <EmptyState title="No requests in this view" action={filter !== "ALL" && (
                        <button className="workflow-button workflow-button-secondary" type="button" onClick={() => setFilter("ALL")}>Show all requests</button>
                    )}>
                        Submit a reservation to see its status here.
                    </EmptyState>
                )}
            </section>
        </WorkflowPage>
    );
}

export default UserReservations;
