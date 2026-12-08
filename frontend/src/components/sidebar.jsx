import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { createPortal } from "react-dom";
import { useAuth } from "@/context/useAuth.js";
import Icon from "@/components/Icon.jsx";
import Modal from "@/components/Modal.jsx";
import "./Sidebar.css";
import api from "@/services/api.js";

// College Admin portal — six primary sections.
const adminLinks = [
	["Dashboard", "/AdminDash", "grid"],
	["Rooms & Amenities", "/admin/manage-rooms", "room"],
	["Reservations", "/admin/manage-reservations", "calendar"],
	["Student COR Queue", "/admin/student-verifications", "document"],
	["Faculty Approvals", "/admin/faculty-approvals", "profile"],
	["User Control", "/admin/users", "users"],
];

// Super Admin portal — seven primary sections.
const superAdminLinks = [
	["Dashboard", "/super-admin", "grid"],
	["Colleges & Programs", "/super-admin/colleges", "room"],
	["College Admin Appointments", "/super-admin/admins", "users"],
	["Shared University Venues", "/super-admin/shared-venues", "grid"],
	["Venue Reservations", "/super-admin/reservations", "calendar"],
	["Semesters", "/super-admin/semesters", "calendar"],
	["Master System Audit Logs", "/super-admin/audit-logs", "logs"],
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
	["Verification", "/verification", "profile"],
];

const facultyOnlyPaths = ["/faculty-dashboard", "/faculty-reservation", "/faculty-my-reservations"];

// Legacy College Admin entry points that still resolve to the admin portal.
const adminOnlyPaths = [
	"/AdminDash",
	"/admin",
	"/admin-analytics",
	"/user-control",
	"/admin/users",
	"/manage-reservations",
	"/room-control",
];

export function Bell({ className = "" }) {
	const [open, setOpen] = useState(false);
	const [notifications, setNotifications] = useState([]);
	const [loading, setLoading] = useState(true);
	const [markingRead, setMarkingRead] = useState(false);
	const ref = useRef(null);
	const readIdsRef = useRef(new Set());

	const loadNotifications = async () => {
		try {
			const data = await api("/notifications");
			const rows = Array.isArray(data.notifications) ? data.notifications : [];
			setNotifications(rows.map((notification) => ({
				...notification,
				is_read: Boolean(notification.is_read || readIdsRef.current.has(notification.notification_id)),
			})));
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

	const markNotificationAsRead = (notificationId) => {
		readIdsRef.current.add(notificationId);
		setNotifications((current) => current.map((notification) =>
			notification.notification_id === notificationId ? { ...notification, is_read: true } : notification,
		));
	};

	const markAllAsRead = async () => {
		if (markingRead || !notifications.some((notification) => !notification.is_read)) return;
		const ids = notifications.map((notification) => notification.notification_id);
		setMarkingRead(true);
		setNotifications((current) => current.map((notification) => ({ ...notification, is_read: true })));
		try {
			await api("/notifications/read", { method: "POST" });
			ids.forEach((id) => readIdsRef.current.add(id));
		} catch (error) {
			console.error("Unable to mark notifications as read:", error);
			await loadNotifications().catch(() => {});
		} finally {
			setMarkingRead(false);
		}
	};

	const unreadCount = notifications.filter((notification) => !notification.is_read).length;

	return (
		<div className={`bell ${className}`.trim()} ref={ref}>
			<button type="button" className="sb-icon" onClick={() => setOpen((current) => !current)} aria-label="Notifications">
				<Icon name="bell" />
				{unreadCount > 0 && <i className="bell-badge">{unreadCount}</i>}
			</button>
			{open && (
				<div className="bell-menu">
					<div className="bell-menu-head">
						<p className="bell-title">Notifications</p>
						<button
							type="button"
							className="bell-mark-all"
							disabled={loading || markingRead}
							onClick={() => void markAllAsRead()}
						>
							{markingRead ? "Marking…" : "Mark all as read"}
						</button>
					</div>
					{loading ? <p className="bell-empty">Loading notifications…</p> :
						notifications.length
							? notifications.map((notification) => (
								<Link
									key={notification.notification_id}
									to={notification.link || "/my-reservations"}
									className={`bell-item ${notification.is_read ? "bell-item-read" : "bell-item-unread"}`}
									onClick={() => { markNotificationAsRead(notification.notification_id); setOpen(false); }}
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
	const [mobileMorePosition, setMobileMorePosition] = useState(null);
	const mobileMoreButtonRef = useRef(null);
	const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
	const [logoutLoading, setLogoutLoading] = useState(false);

	const normalizedPath = pathname.replace(/\/+$/, "").toLowerCase() || "/";
	const normalizedRole = String(role ?? "").trim().toLowerCase();

	const onAdminPath = adminOnlyPaths.some((path) => {
		const target = path.toLowerCase();
		return normalizedPath === target || normalizedPath.startsWith(`${target}/`);
	});

	const isSuperAdmin = normalizedRole === "super_admin";
	const isAdmin =
		!isSuperAdmin && (normalizedRole === "admin" || onAdminPath);

	const isFaculty =
		!isAdmin && !isSuperAdmin &&
		(normalizedRole === "faculty" ||
			facultyOnlyPaths.some((path) =>
				normalizedPath === path || normalizedPath.startsWith(`${path}/`),
			));

	const links = isSuperAdmin ? superAdminLinks : isAdmin ? adminLinks : isFaculty ? facultyLinks : userLinks;
	const home = isSuperAdmin ? "/super-admin" : isAdmin ? "/AdminDash" : isFaculty ? "/faculty-dashboard" : "/userRoom";
	const sectionLabel = isSuperAdmin || isAdmin ? "Administration" : "Main Menu";
	const mobileLinks = links.slice(0, 4);
	const extraMobileLinks = links.slice(4);

	const toggleMobileMore = () => {
		if (showMobileMore) {
			setShowMobileMore(false);
			return;
		}

		const rect = mobileMoreButtonRef.current?.getBoundingClientRect();
		if (rect) {
			setMobileMorePosition({
				right: Math.max(8, window.innerWidth - rect.right),
				bottom: Math.max(8, window.innerHeight - rect.top + 8),
			});
		}
		setShowMobileMore(true);
	};

	useEffect(() => {
		if (!showMobileMore) return undefined;

		const repositionMenu = () => {
			if (window.matchMedia("(min-width: 992px)").matches) {
				setShowMobileMore(false);
				return;
			}

			const rect = mobileMoreButtonRef.current?.getBoundingClientRect();
			if (!rect) return;

			setMobileMorePosition({
				right: Math.max(8, window.innerWidth - rect.right),
				bottom: Math.max(8, window.innerHeight - rect.top + 8),
			});
		};

		window.addEventListener("resize", repositionMenu);
		window.addEventListener("orientationchange", repositionMenu);
		return () => {
			window.removeEventListener("resize", repositionMenu);
			window.removeEventListener("orientationchange", repositionMenu);
		};
	}, [showMobileMore]);

	const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "User";
	const roleLabel = user?.role ? user.role[0].toUpperCase() + user.role.slice(1).toLowerCase() : "User";
	const collegeName = user?.college_name || user?.collegeName || "";
	const collegeCode = user?.college_code || user?.collegeCode || "";
	const collegeLabel = [collegeCode, collegeName].filter(Boolean).join(" · ");
	const accountSubtitle = [roleLabel, collegeLabel].filter(Boolean).join(" • ");

	const handleLogout = async () => {
		setLogoutLoading(true);
		try {
			await logout();
		} finally {
			setLogoutLoading(false);
			setShowLogoutConfirm(false);
			navigate("/login");
		}
	};

	const requestLogout = () => {
		if (isSuperAdmin || isAdmin) {
			setShowLogoutConfirm(true);
			return;
		}
		void handleLogout();
	};

	const closeLogoutConfirm = () => {
		if (logoutLoading) return;
		setShowLogoutConfirm(false);
	};

	const renderLinks = (items, onNavigate) =>
		items.map(([label, to, icon]) => (
			<NavLink
				key={to}
				to={to}
				end
				className="sb-link"
				onClick={onNavigate}
			>
				<Icon name={icon} />
				<span className="sb-link-label">{label}</span>
			</NavLink>
		));

	return (
		<>
			{/* Desktop sidebar */}
			<aside className="sidebar">
				<div className="sb-header">
					<NavLink to={home} className="sb-brand"><span className="sb-logo">R</span>RoomReserve</NavLink>
					<Bell className="sidebar-bell" />
				</div>

				{isAdmin && collegeLabel && (
					<div className="sb-college" title={collegeLabel}>
						<span className="sb-college-dot" aria-hidden="true" />
						<span className="sb-college-text">{collegeLabel}</span>
					</div>
				)}

				<p className="sb-label">{sectionLabel}</p>
				<nav className="sb-links">
					{renderLinks(links)}
				</nav>

				<div className="sb-account">
					<p className="sb-label">Account</p>
					<div className="sb-user">
						<span className="sb-account-avatar" aria-hidden="true"><Icon name="profile" /></span>
						<span className="sb-name">{name}<small>{accountSubtitle}</small></span>
						<Link to="/settings" aria-label="Settings" className="sb-icon"><Icon name="settings" /></Link>
						<button className="sb-icon" onClick={requestLogout} aria-label="Log out"><Icon name="logout" /></button>
					</div>
				</div>
			</aside>

			{/* Mobile top bar and bottom tabs */}
			<header className="mobile-top">
				<NavLink to={home} className="sb-brand"><span className="sb-logo">R</span>RoomReserve</NavLink>
				<div className="sb-group">
					<Link to="/settings" aria-label="Settings" className="sb-icon"><Icon name="settings" /></Link>
					<Bell />
					<button className="sb-icon" onClick={requestLogout} aria-label="Log out"><Icon name="logout" /></button>
				</div>
			</header>
			<nav className="mobile-tabs">
				{mobileLinks.map(([label, to, icon]) => (
					<NavLink key={to} to={to} end className="mobile-tab"><Icon name={icon} /><span>{label}</span></NavLink>
				))}
				{extraMobileLinks.length > 0 && (
					<div className="mobile-more">
						<button
							ref={mobileMoreButtonRef}
							type="button"
							className="mobile-tab"
							onClick={toggleMobileMore}
							aria-controls="mobile-more-menu"
							aria-expanded={showMobileMore}
						>
							<Icon name="logs" /><span>More</span>
						</button>
					</div>
				)}
			</nav>
			{showMobileMore && createPortal(
				<div
					id="mobile-more-menu"
					className="mobile-more-menu"
					style={mobileMorePosition ? {
						right: `${mobileMorePosition.right}px`,
						bottom: `${mobileMorePosition.bottom}px`,
					} : undefined}
				>
					{extraMobileLinks.map(([label, to, icon]) => (
						<NavLink
							key={to}
							to={to}
							end
							className="mobile-more-link"
							onClick={() => setShowMobileMore(false)}
						>
							<Icon name={icon} /><span>{label}</span>
						</NavLink>
					))}
				</div>,
				document.body,
			)}

			<Modal
				open={showLogoutConfirm}
				title=""
				onClose={closeLogoutConfirm}
				className="sb-logout-modal"
				adminScope={isAdmin || isSuperAdmin}
			>
				<div className="sb-logout">
					<span className="sb-logout-icon" aria-hidden="true"><Icon name="logout" /></span>
					<h2>Log out of RoomReserve?</h2>
					<p>
						You will need to sign in again to access your{" "}
						{isSuperAdmin ? "super admin" : "admin"} account.
					</p>
					<div className="sb-logout-actions">
						<button
							type="button"
							className="sb-logout-cancel"
							onClick={closeLogoutConfirm}
							disabled={logoutLoading}
						>
							Cancel
						</button>
						<button
							type="button"
							className="sb-logout-confirm"
							onClick={handleLogout}
							disabled={logoutLoading}
						>
							{logoutLoading ? "Logging out…" : "Log out"}
						</button>
					</div>
				</div>
			</Modal>
		</>
	);
}

export default Sidebar;