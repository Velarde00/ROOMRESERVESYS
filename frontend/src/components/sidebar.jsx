import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/useAuth.js";
import Icon from "@/components/Icon.jsx";
import "./Sidebar.css";
import api from "@/services/api.js";

const adminLinks = [
	["Admin Dashboard", "/AdminDash", "grid"],
	["Admin Analytics", "/admin-analytics", "analytics"],
	["Manage Reservation", "/manage-reservations", "calendar"],
	["Room Control", "/room-control", "room"],
	["User Control", "/user-control", "users"],
	["Semesters", "/admin/semesters", "calendar"],
	["Audit Logs", "/admin/audit-logs", "logs"],
	["Verifications", "/admin/verifications", "profile"],
	["Faculty Approvals", "/admin/faculty-approvals", "profile"],
	["Assign Admin", "/admin/assign-admin", "user"],
];

const superAdminLinks = [
	["Governance Dashboard", "/super-admin", "grid"],
	["Colleges & Programs", "/super-admin/colleges", "room"],
	["College Admins", "/super-admin/admins", "users"],
	["Create Admin", "/admin/create-admin", "user"],
	["Shared Venues", "/super-admin/shared-venues", "room"],
	["Master Audit Logs", "/super-admin/audit-logs", "logs"],
];

const userLinks = [
	["Find a room", "/userRoom", "room"],
	["My Reservations", "/my-reservations", "calendar"],
	["History", "/history", "logs"],
	["Verification", "/verification", "profile"],
];

const facultyLinks = [
	["Find a room", "/faculty-dashboard", "room"],
	["My Reservations", "/faculty-my-reservations", "calendar"],
	["History", "/history", "logs"],
];
const facultyOnlyPaths = ["/faculty-dashboard", "/faculty-reservation", "/faculty-my-reservations"];

function Bell() {
	const [open, setOpen] = useState(false);
	const [notifications, setNotifications] = useState([]);
	const [loading, setLoading] = useState(true);
	const ref = useRef(null);

	const loadNotifications = async () => {
		try {
			const data = await api("/notifications");
			setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
		} catch (error) {
			console.error("Unable to load notifications:", error);
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		const timeoutId = setTimeout(() => {
			void loadNotifications();
		}, 0);
		const intervalId = setInterval(loadNotifications, 15000);
		return () => {
			clearTimeout(timeoutId);
			clearInterval(intervalId);
		};
	}, []);

	useEffect(() => {
		const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
		document.addEventListener("mousedown", close);
		return () => document.removeEventListener("mousedown", close);
	}, []);

	const openNotifications = async () => {
		setOpen((current) => !current);
		if (!open) {
			setNotifications((current) =>
				current.map((notification) => ({ ...notification, is_read: true })),
			);
			try {
				await api("/notifications/read", { method: "POST" });
			} catch (error) {
				console.error("Unable to mark notifications as read:", error);
			}
		}
	};

	const unreadCount = notifications.filter((notification) => !notification.is_read).length;

	return (
		<div className="bell" ref={ref}>
			<button className="sb-icon" onClick={openNotifications} aria-label="Notifications">
				<Icon name="bell" />
				{unreadCount > 0 && <i className="bell-badge">{unreadCount}</i>}
			</button>
			{open && (
				<div className="bell-menu">
					<p className="bell-title">Notifications</p>
					{loading ? <p className="bell-empty">Loading notifications…</p> :
						notifications.length
							? notifications.map((notification) => (
								<Link
									key={notification.notification_id}
									to={notification.link || "/my-reservations"}
									className={`bell-item ${notification.is_read ? "" : "bell-item-unread"}`}
									onClick={() => setOpen(false)}
								>
									<strong>{notification.title}</strong>
									<span>{notification.message}</span>
								</Link>
							))
							: <p className="bell-empty">You're all caught up.</p>}
				</div>
			)}
		</div>
	);
}

function Sidebar() {
	const { user, role, logout } = useAuth();
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const [showMobileMore, setShowMobileMore] = useState(false);

	const normalizedPath = pathname.replace(/\/+$/, "").toLowerCase() || "/";
	const normalizedRole = String(role ?? "").trim().toLowerCase();

	const isSuperAdmin =
		normalizedRole === "super_admin" ||
		superAdminLinks.some(([, to]) => {
			const superAdminPath = to.toLowerCase();
			return normalizedPath === superAdminPath || normalizedPath.startsWith(`${superAdminPath}/`);
		});

	const isAdmin =
		normalizedRole === "admin" ||
		adminLinks.some(([, to]) => {
			const adminPath = to.toLowerCase();
			return normalizedPath === adminPath || normalizedPath.startsWith(`${adminPath}/`);
		});

	const isFaculty =
		!isAdmin && !isSuperAdmin &&
		(normalizedRole === "faculty" ||
			facultyOnlyPaths.some((path) =>
				normalizedPath === path || normalizedPath.startsWith(`${path}/`),
			));

	const links = isSuperAdmin ? superAdminLinks : isAdmin ? adminLinks : isFaculty ? facultyLinks : userLinks;
	const home = isSuperAdmin ? "/super-admin" : isAdmin ? "/AdminDash" : isFaculty ? "/faculty-dashboard" : "/userRoom";
	const mobileLinks = links.slice(0, 4);
	const extraMobileLinks = links.slice(4);

	const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || "User";
	const roleLabel = user.role ? user.role[0].toUpperCase() + user.role.slice(1).toLowerCase() : "User";
	const collegeName = user.college_name ? `${user.college_name} Admin` : "Admin";

	const handleLogout = async () => {
		try {
			await logout();
		} finally {
			navigate("/login");
		}
	};

	return (
		<>
			{/* Desktop sidebar */}
			<aside className="sidebar">
				<div className="sb-header">
					<NavLink to={home} className="sb-brand"><span className="sb-logo">R</span>RoomReserve</NavLink>
					<Bell />
				</div>

				<p className="sb-label">Main Menu</p>
				<nav className="sb-links">
					{links.map(([label, to, icon]) => (
						<NavLink key={to} to={to} className="sb-link"><Icon name={icon} />{label}</NavLink>
					))}
				</nav>

				<div className="sb-account">
					<p className="sb-label">Account</p>
					<div className="sb-user">
						<span className="sb-account-avatar" aria-hidden="true"><Icon name="profile" /></span>
						<span className="sb-name">{name}<small>{roleLabel}{user.college_name && ` • ${collegeName}`}</small></span>
						<Link to="/settings" aria-label="Settings" className="sb-icon"><Icon name="settings" /></Link>
						<button className="sb-icon" onClick={handleLogout} aria-label="Log out"><Icon name="logout" /></button>
					</div>
				</div>
			</aside>

			{/* Mobile top bar and bottom tabs */}
			<header className="mobile-top">
				<NavLink to={home} className="sb-brand"><span className="sb-logo">R</span>RoomReserve</NavLink>
				<div className="sb-group">
					<Bell />
					<button className="sb-icon" onClick={handleLogout} aria-label="Log out"><Icon name="logout" /></button>
				</div>
			</header>
			<nav className="mobile-tabs">
				{mobileLinks.map(([label, to, icon]) => (
					<NavLink key={to} to={to} className="mobile-tab"><Icon name={icon} />{label}</NavLink>
				))}
				{extraMobileLinks.length > 0 && <div className="mobile-more"><button type="button" className="mobile-tab" onClick={() => setShowMobileMore((current) => !current)} aria-expanded={showMobileMore}><Icon name="logs" />More</button>{showMobileMore && <div className="mobile-more-menu">{extraMobileLinks.map(([label, to, icon]) => <NavLink key={to} to={to} className="mobile-more-link" onClick={() => setShowMobileMore(false)}><Icon name={icon} />{label}</NavLink>)}</div>}</div>}
			</nav>
		</>
	);
}

export default Sidebar;
