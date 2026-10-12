import { useState } from "react";
import { Link } from "react-router-dom";
import { useDemoData } from "../context/useDemoData";
import { EmptyState, StatusBadge, WorkflowPage } from "../components/WorkflowPage";

function UserRoom() {
    const { rooms } = useDemoData();
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState("ALL");

    const search = query.trim().toLowerCase();
    const visibleRooms = rooms.filter((room) => {
        const matchesSearch = `${room.name} ${room.location}`.toLowerCase().includes(search);
        const matchesFilter = filter === "ALL" || room.status === "ACTIVE";
        return matchesSearch && matchesFilter;
    });

    return (
        <WorkflowPage
            eyebrow="ROOM RESERVE / ROOM CATALOG"
            title="Find a room"
            description="Compare locations and capacities, then start a reservation request."
        >
            <section className="workflow-panel" aria-label="Room catalog">
                <div className="workflow-toolbar">
                    <div className="workflow-filter-group" aria-label="Room status filter">
                        <button
                            type="button"
                            className={`workflow-filter ${filter === "ALL" ? "active" : ""}`}
                            onClick={() => setFilter("ALL")}
                            aria-pressed={filter === "ALL"}
                        >All rooms</button>
                        <button
                            type="button"
                            className={`workflow-filter ${filter === "ACTIVE" ? "active" : ""}`}
                            onClick={() => setFilter("ACTIVE")}
                            aria-pressed={filter === "ACTIVE"}
                        >Requestable</button>
                    </div>
                    <label className="workflow-field workflow-search">
                        <span className="visually-hidden">Search rooms</span>
                        <input
                            type="search"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Search by room or location"
                        />
                    </label>
                </div>

                <div className="workflow-panel-body">
                    {visibleRooms.length ? (
                        <div className="room-card-grid">
                            {visibleRooms.map((room) => (
                                <article className="room-card" key={room.id}>
                                    <div className="room-card-top">
                                        <span className="room-card-capacity">ROOM {String(room.id).slice(-3)}</span>
                                        <StatusBadge status={room.status} />
                                    </div>
                                    <h2>{room.name}</h2>
                                    <p className="room-card-location">{room.location}</p>
                                    <div className="room-card-bottom">
                                        <span className="room-card-capacity">Capacity <strong>{room.capacity}</strong></span>
                                        {room.status === "ACTIVE" ? (
                                            <Link className="workflow-button workflow-button-primary" to={`/userReserve?room=${room.id}`}>
                                                Request room
                                            </Link>
                                        ) : (
                                            <span className="room-card-unavailable">Not requestable</span>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    ) : (
                        <EmptyState title="No matching rooms" action={query && (
                            <button className="workflow-button workflow-button-secondary" type="button" onClick={() => setQuery("")}>
                                Clear search
                            </button>
                        )}>
                            Try another room name or location.
                        </EmptyState>
                    )}
                </div>
            </section>
        </WorkflowPage>
    );
}

export default UserRoom;
