import { useState } from "react";
import { useDemoData } from "../context/useDemoData";
import { EmptyState, StatusBadge, WorkflowPage } from "../components/WorkflowPage";

function AdminRoom() {
    const { rooms, addRoom, updateRoomStatus } = useDemoData();
    const [formOpen, setFormOpen] = useState(false);
    const [saved, setSaved] = useState(false);

    function handleSubmit(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        addRoom({
            name: form.get("name").trim(),
            location: form.get("location").trim(),
            capacity: Number(form.get("capacity")),
            status: "ACTIVE",
        });
        event.currentTarget.reset();
        setFormOpen(false);
        setSaved(true);
    }

    return (
        <WorkflowPage
            eyebrow="ROOM RESERVE / INVENTORY"
            title="Manage rooms"
            description="Maintain room details and keep requestable spaces up to date."
            action={(
                <button className="workflow-button workflow-button-primary" type="button" onClick={() => setFormOpen((open) => !open)}>
                    {formOpen ? "Close form" : "+ Add room"}
                </button>
            )}
        >
            {saved && <p className="workflow-feedback" role="status">Room added to the inventory.</p>}

            {formOpen && (
                <section className="workflow-panel room-create-panel">
                    <div className="workflow-panel-heading">
                        <div><h2>New room</h2><p>New rooms are active and can receive requests.</p></div>
                    </div>
                    <div className="workflow-panel-body">
                        <form onSubmit={handleSubmit}>
                            <div className="workflow-form-grid">
                                <label className="workflow-field" htmlFor="roomName">Room name
                                    <input id="roomName" name="name" maxLength="100" required />
                                </label>
                                <label className="workflow-field" htmlFor="roomCapacity">Capacity
                                    <input id="roomCapacity" name="capacity" type="number" min="1" max="1000" required />
                                </label>
                                <label className="workflow-field workflow-field-full" htmlFor="roomLocation">Location
                                    <input id="roomLocation" name="location" maxLength="100" required />
                                </label>
                            </div>
                            <div className="workflow-form-actions">
                                <button className="workflow-button workflow-button-secondary" type="button" onClick={() => setFormOpen(false)}>Cancel</button>
                                <button className="workflow-button workflow-button-primary" type="submit">Add room</button>
                            </div>
                        </form>
                    </div>
                </section>
            )}

            <section className="workflow-panel" aria-label="Room inventory">
                <div className="workflow-panel-heading">
                    <div><h2>Room inventory</h2><p>{rooms.length} rooms</p></div>
                </div>
                {rooms.length ? (
                    <div className="workflow-table-wrap">
                        <table className="workflow-table room-inventory-table">
                            <thead><tr><th scope="col">Room</th><th scope="col">Location</th><th scope="col">Capacity</th><th scope="col">Status</th><th scope="col">Change status</th></tr></thead>
                            <tbody>
                                {rooms.map((room) => (
                                    <tr key={room.id}>
                                        <td>
                                            <strong>{room.name}</strong>
                                            <small className="room-inventory-location-mobile">{room.location}</small>
                                            <small>Room {String(room.id).slice(-3)}</small>
                                        </td>
                                        <td>{room.location}</td>
                                        <td>{room.capacity}</td>
                                        <td><StatusBadge status={room.status} /></td>
                                        <td>
                                            <label className="visually-hidden" htmlFor={`status-${room.id}`}>Status for {room.name}</label>
                                            <select id={`status-${room.id}`} className="workflow-inline-select" value={room.status} onChange={(event) => updateRoomStatus(room.id, event.target.value)}>
                                                <option value="ACTIVE">Active</option>
                                                <option value="MAINTENANCE">Maintenance</option>
                                                <option value="INACTIVE">Inactive</option>
                                            </select>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <EmptyState title="No rooms in the inventory">Add a room to start accepting reservation requests.</EmptyState>
                )}
            </section>
        </WorkflowPage>
    );
}

export default AdminRoom;