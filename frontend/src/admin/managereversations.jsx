import { useState } from "react";
import { useDemoData } from "../context/useDemoData";
import { EmptyState, StatusBadge, WorkflowPage } from "../components/WorkflowPage";

const filters = ["ALL", "PENDING", "APPROVED", "CLOSED"];

function formatDate(value) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${value}T12:00:00`));
}

function AdminReservation() {
    const { reservations, rooms, users, updateReservationStatus } = useDemoData();
    const [filter, setFilter] = useState("PENDING");
    const [message, setMessage] = useState("");
    const roomNames = new Map(rooms.map((room) => [room.id, room.name]));
    const userNames = new Map(users.map((user) => [user.id, user.name]));
    const pendingCount = reservations.filter((reservation) => reservation.status === "PENDING").length;
    const visibleReservations = reservations
        .filter((reservation) => {
            if (filter === "CLOSED") return ["REJECTED", "CANCELLED", "COMPLETED"].includes(reservation.status);
            return filter === "ALL" || reservation.status === filter;
        })
        .sort((first, second) => `${first.date}${first.startTime}`.localeCompare(`${second.date}${second.startTime}`));

    function decide(reservation, status) {
        if (status === "APPROVED") {
            const room = rooms.find((item) => item.id === reservation.roomId);
            if (!room || room.status !== "ACTIVE") {
                setMessage("This room is not active. Update the room before approving its request.");
                return;
            }

            const conflict = reservations.some((item) =>
                item.id !== reservation.id &&
                item.roomId === reservation.roomId &&
                item.date === reservation.date &&
                item.status === "APPROVED" &&
                item.startTime < reservation.endTime &&
                item.endTime > reservation.startTime,
            );

            if (conflict) {
                setMessage("This room already has an approved booking during that time.");
                return;
            }
        }

        updateReservationStatus(reservation.id, status);
        setMessage(`Request ${status.toLowerCase()}.`);
    }

    return (
        <WorkflowPage
            eyebrow="ROOM RESERVE / REQUEST QUEUE"
            title="Review reservations"
            description="Approve requests that fit the room schedule or decline those that do not."
        >
            {message && <p className="workflow-feedback" role="status">{message}</p>}
            <section className="workflow-panel" aria-label="Reservation requests">
                <div className="workflow-panel-heading">
                    <div><h2>Requests</h2><p>{pendingCount} awaiting review</p></div>
                    <span className="status-badge status-pending">{pendingCount} PENDING</span>
                </div>
                <div className="workflow-toolbar">
                    <div className="workflow-filter-group" aria-label="Filter reservation requests">
                        {filters.map((status) => (
                            <button
                                className={`workflow-filter ${filter === status ? "active" : ""}`}
                                type="button"
                                key={status}
                                aria-pressed={filter === status}
                                onClick={() => setFilter(status)}
                            >
                                {status === "ALL" ? "All" : status === "CLOSED" ? "Closed" : status.charAt(0) + status.slice(1).toLowerCase()}
                            </button>
                        ))}
                    </div>
                    <span className="workflow-result-count">{visibleReservations.length} shown</span>
                </div>
                <div className="reservation-review-list">
                    {visibleReservations.map((reservation) => (
                        <article className="reservation-review-row" key={reservation.id}>
                            <div className="reservation-review-date">
                                <strong>{formatDate(reservation.date)}</strong>
                                <span>{reservation.startTime}–{reservation.endTime}</span>
                            </div>
                            <div className="reservation-review-details">
                                <h3>{roomNames.get(reservation.roomId) || "Room removed"}</h3>
                                <p>{reservation.purpose}</p>
                                <span>Requested by {userNames.get(reservation.userId) || "Unknown user"}</span>
                            </div>
                            <div className="reservation-review-status"><StatusBadge status={reservation.status} /></div>
                            {reservation.status === "PENDING" ? (
                                <div className="workflow-row-actions">
                                    <button className="workflow-button workflow-button-primary" type="button" onClick={() => decide(reservation, "APPROVED")}>Approve</button>
                                    <button className="workflow-button workflow-button-danger" type="button" onClick={() => decide(reservation, "REJECTED")}>Decline</button>
                                </div>
                            ) : <span className="reservation-reviewed">Reviewed</span>}
                        </article>
                    ))}
                    {!visibleReservations.length && (
                        <EmptyState title={filter === "PENDING" ? "Queue is clear" : "No matching reservations"}>
                            {filter === "PENDING" ? "New requests will appear here for review." : "Choose another status filter to see more requests."}
                        </EmptyState>
                    )}
                </div>
            </section>
        </WorkflowPage>
    );
}

export default AdminReservation;