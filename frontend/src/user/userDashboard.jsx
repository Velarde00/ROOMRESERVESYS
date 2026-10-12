import "./userDashboard.css";
import { Link } from "react-router-dom";
import {
    HistoryIcon,
    MyReservationIcon,
    PlusIcon,
    RoomsCatalogIcon,
} from "../components/icons";
import { demoUserId } from "../context/demoDataStore";
import { useDemoData } from "../context/useDemoData";
import { DemoNotice } from "../components/WorkflowPage";

function UserDashboard() {
    const { reservations, rooms } = useDemoData();
    const currentDate = new Date();
    const today = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(currentDate.getDate()).padStart(2, "0")}`;
    const roomNames = new Map(rooms.map((room) => [room.id, room.name]));
    const upcomingReservations = reservations
        .filter((reservation) => reservation.userId === demoUserId)
        .filter((reservation) => reservation.date >= today && ["PENDING", "APPROVED"].includes(reservation.status))
        .sort((first, second) => `${first.date}${first.startTime}`.localeCompare(`${second.date}${second.startTime}`))
        .slice(0, 3);

    return (
        <main className="user-dashboard">
            <header className="user-dashboard-heading">
                <div>
                    <p className="user-dashboard-eyebrow">ROOM RESERVE / MY SPACE</p>
                    <h1>Room reservations, made clear.</h1>
                    <p className="user-dashboard-summary">
                        Find a space, send a request, and keep track of what happens next.
                    </p>
                </div>
                <Link className="user-primary-action" to="/userReserve">
                    <PlusIcon size={18} />
                    <span>New reservation</span>
                </Link>
            </header>

            <DemoNotice />

            <section className="user-dashboard-grid" aria-label="Reservation tasks">
                <div className="user-dashboard-main">
                    <section className="user-next-step">
                        <div className="user-step-number" aria-hidden="true">01</div>
                        <div className="user-next-step-copy">
                            <p className="user-dashboard-eyebrow">START HERE</p>
                            <h2>Find the right room</h2>
                            <p>Browse available spaces and choose one that fits your session.</p>
                            <Link to="/userRoom" className="user-text-action">
                                Browse rooms <span aria-hidden="true">→</span>
                            </Link>
                        </div>
                        <div className="user-next-step-icon" aria-hidden="true">
                            <RoomsCatalogIcon size={30} />
                        </div>
                    </section>

                    <section className="user-activity" aria-labelledby="user-activity-title">
                        <div className="user-activity-heading">
                            <div>
                                <p className="user-dashboard-eyebrow">YOUR BOOKINGS</p>
                                <h2 id="user-activity-title">Reservation activity</h2>
                            </div>
                            <Link to="/userMyReservation" className="user-subtle-link">
                                View all <span aria-hidden="true">→</span>
                            </Link>
                        </div>
                        {upcomingReservations.length ? (
                            <div className="user-booking-list">
                                {upcomingReservations.map((reservation) => (
                                    <div className="user-booking-row" key={reservation.id}>
                                        <span className="user-booking-date">
                                            {new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(`${reservation.date}T12:00:00`))}
                                        </span>
                                        <span className="user-booking-copy">
                                            <strong>{roomNames.get(reservation.roomId) || "Room removed"}</strong>
                                            <small>{reservation.startTime}–{reservation.endTime} · {reservation.purpose}</small>
                                        </span>
                                        <span className={`status-badge status-${reservation.status.toLowerCase()}`}>{reservation.status}</span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="user-empty-state">
                                <span className="user-empty-icon"><MyReservationIcon size={22} /></span>
                                <div>
                                    <h3>No upcoming reservations</h3>
                                    <p>New requests and approved bookings will appear here.</p>
                                </div>
                                <Link to="/userReserve" className="user-empty-link">Make a request</Link>
                            </div>
                        )}
                    </section>
                </div>

                <aside className="user-dashboard-aside" aria-label="Shortcuts">
                    <div className="user-aside-heading">
                        <p className="user-dashboard-eyebrow">QUICK ACCESS</p>
                        <h2>Keep things moving</h2>
                    </div>
                    <Link to="/userReserve" className="user-shortcut">
                        <span className="user-shortcut-icon"><PlusIcon size={18} /></span>
                        <span><strong>Request a room</strong><small>Choose a date and time</small></span>
                        <span className="user-shortcut-arrow" aria-hidden="true">→</span>
                    </Link>
                    <Link to="/userMyReservation" className="user-shortcut">
                        <span className="user-shortcut-icon"><MyReservationIcon size={18} /></span>
                        <span><strong>My reservations</strong><small>Check request status</small></span>
                        <span className="user-shortcut-arrow" aria-hidden="true">→</span>
                    </Link>
                    <Link to="/userHistory" className="user-shortcut">
                        <span className="user-shortcut-icon"><HistoryIcon size={18} /></span>
                        <span><strong>Booking history</strong><small>Review past requests</small></span>
                        <span className="user-shortcut-arrow" aria-hidden="true">→</span>
                    </Link>
                    <div className="user-aside-note">
                        <span className="user-note-rule" aria-hidden="true" />
                        <p>Need a different space? Room details are in the catalog.</p>
                        <Link to="/userRoom">Open room catalog</Link>
                    </div>
                </aside>
            </section>
        </main>
    );
}

export default UserDashboard;