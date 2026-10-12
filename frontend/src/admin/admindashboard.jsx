import "./admin.css";
import { Link } from "react-router-dom";
import {
    DashboardIcon,
    MyReservationIcon,
    RoomsCatalogIcon,
    UsersIcon,
} from "../components/icons";
import { useDemoData } from "../context/useDemoData";
import { DemoNotice } from "../components/WorkflowPage";

const adminSections = [
    {
        title: "Reservation requests",
        detail: "Review and process room requests.",
        to: "/adminReservations",
        icon: MyReservationIcon,
        action: "Open requests",
    },
    {
        title: "Room inventory",
        detail: "Keep room details and availability current.",
        to: "/adminRooms",
        icon: RoomsCatalogIcon,
        action: "Manage rooms",
    },
    {
        title: "User directory",
        detail: "View the people using the reservation system.",
        to: "/adminUsers",
        icon: UsersIcon,
        action: "Manage users",
    },
];

function AdminDashboard() {
    const { reservations } = useDemoData();
    const pendingCount = reservations.filter((reservation) => reservation.status === "PENDING").length;

    return (
        <main className="admin-dashboard">
            <header className="admin-page-heading">
                <div>
                    <p className="admin-eyebrow">ROOM RESERVE / ADMINISTRATION</p>
                    <h1>Operations overview</h1>
                    <p className="admin-page-summary">
                        {pendingCount
                            ? `${pendingCount} reservation ${pendingCount === 1 ? "request needs" : "requests need"} review.`
                            : "All reservation requests have been reviewed."}
                    </p>
                </div>
                <span className="admin-heading-mark" aria-hidden="true">
                    <DashboardIcon size={22} />
                </span>
            </header>

            <DemoNotice />

            <section className="admin-priority" aria-labelledby="admin-priority-title">
                <div className="admin-priority-copy">
                    <span className="admin-priority-label">{pendingCount} PENDING</span>
                    <h2 id="admin-priority-title">Review reservation requests</h2>
                    <p>{pendingCount ? "Check the requested room and time before deciding." : "The review queue is clear for now."}</p>
                </div>
                <Link className="admin-priority-link" to="/adminReservations">
                    Review reservations <span aria-hidden="true">→</span>
                </Link>
            </section>

            <section className="admin-workspace" aria-labelledby="admin-workspace-title">
                <div className="admin-section-heading">
                    <div>
                        <p className="admin-eyebrow">WORKSPACE</p>
                        <h2 id="admin-workspace-title">Management areas</h2>
                    </div>
                    <span className="admin-section-note">3 AREAS</span>
                </div>

                <div className="admin-management-list">
                    {adminSections.map(({ title, detail, to, icon: Icon, action }, index) => (
                        <Link className="admin-management-row" to={to} key={to}>
                            <span className="admin-row-index">0{index + 1}</span>
                            <span className="admin-row-icon"><Icon size={21} /></span>
                            <span className="admin-row-copy">
                                <span className="admin-row-title">{title}</span>
                                <span className="admin-row-detail">{detail}</span>
                            </span>
                            <span className="admin-row-action">{action}</span>
                            <span className="admin-row-arrow" aria-hidden="true">→</span>
                        </Link>
                    ))}
                </div>
            </section>
        </main>
    );
}

export default AdminDashboard;