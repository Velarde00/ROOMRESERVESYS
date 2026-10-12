import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useDemoData } from "../context/useDemoData";
import { WorkflowPage } from "../components/WorkflowPage";

function today() {
    const date = new Date();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

function UserReservation() {
    const { rooms, reservations, addReservation } = useDemoData();
    const [searchParams] = useSearchParams();
    const [error, setError] = useState("");
    const [submitted, setSubmitted] = useState(false);
    const requestableRooms = rooms.filter((room) => room.status === "ACTIVE");
    const selectedRoom = searchParams.get("room") || "";

    function handleSubmit(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const reservation = {
            roomId: Number(form.get("roomId")),
            date: form.get("date"),
            startTime: form.get("startTime"),
            endTime: form.get("endTime"),
            purpose: form.get("purpose").trim(),
        };

        if (reservation.startTime >= reservation.endTime) {
            setError("Choose an end time later than the start time.");
            return;
        }

        const conflict = reservations.some((item) =>
            item.roomId === reservation.roomId &&
            item.date === reservation.date &&
            item.status === "APPROVED" &&
            item.startTime < reservation.endTime &&
            item.endTime > reservation.startTime,
        );

        if (conflict) {
            setError("That room is already approved for part of this time. Choose another time.");
            return;
        }

        addReservation(reservation);
        setError("");
        setSubmitted(true);
        event.currentTarget.reset();
    }

    return (
        <WorkflowPage
            eyebrow="ROOM RESERVE / NEW REQUEST"
            title="Request a room"
            description="Set the time and purpose. Your request will be added as pending."
        >
            <div className="workflow-split">
                <section className="workflow-panel">
                    <div className="workflow-panel-heading">
                        <div>
                            <h2>Reservation details</h2>
                            <p>Fields marked required must be completed.</p>
                        </div>
                    </div>
                    <div className="workflow-panel-body">
                        {submitted && (
                            <p className="workflow-feedback" role="status">
                                Request added. You can follow its status in My reservations.
                            </p>
                        )}
                        {error && <p className="workflow-form-error" role="alert">{error}</p>}
                        {requestableRooms.length ? (
                            <form onSubmit={handleSubmit}>
                                <div className="workflow-form-grid">
                                    <label className="workflow-field workflow-field-full" htmlFor="roomId">
                                        Room
                                        <select id="roomId" name="roomId" defaultValue={selectedRoom} required>
                                            <option value="" disabled>Select a room</option>
                                            {requestableRooms.map((room) => (
                                                <option key={room.id} value={room.id}>
                                                    {room.name} · {room.location} · {room.capacity} seats
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <label className="workflow-field" htmlFor="reservationDate">
                                        Date
                                        <input id="reservationDate" name="date" type="date" min={today()} required />
                                    </label>
                                    <div className="workflow-time-fields">
                                        <label className="workflow-field" htmlFor="startTime">
                                            Starts
                                            <input id="startTime" name="startTime" type="time" required />
                                        </label>
                                        <label className="workflow-field" htmlFor="endTime">
                                            Ends
                                            <input id="endTime" name="endTime" type="time" required />
                                        </label>
                                    </div>
                                    <label className="workflow-field workflow-field-full" htmlFor="purpose">
                                        Purpose
                                        <textarea id="purpose" name="purpose" maxLength="500" placeholder="What will the room be used for?" required />
                                    </label>
                                </div>
                                <div className="workflow-form-actions">
                                    <Link className="workflow-button workflow-button-secondary" to="/userRoom">Back to rooms</Link>
                                    <button className="workflow-button workflow-button-primary" type="submit">Submit request</button>
                                </div>
                            </form>
                        ) : (
                            <p className="workflow-form-error">There are no requestable rooms in this workspace.</p>
                        )}
                    </div>
                </section>

                <aside className="workflow-form-aside">
                    <h2>Before you submit</h2>
                    <p>Check the room and time carefully. A request is not confirmed until its status changes to approved.</p>
                    <ul>
                        <li>Choose a room marked active.</li>
                        <li>End time must be later than start time.</li>
                        <li>Approved bookings cannot overlap in the same room.</li>
                    </ul>
                </aside>
            </div>
        </WorkflowPage>
    );
}

export default UserReservation;