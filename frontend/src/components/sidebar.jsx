import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/Authcontext.jsx";
import "./componentsCss/sidebar.css";

// Named icon set shared by the sidebar and other tables.
const ICONS = {
	grid: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
	calendar: <path d="M3 5h18v16H3zM16 3v4M8 3v4M3 11h18" />,
	room: <path d="M3 21h18M5 21V5l7-2v18M12 8h7v13" />,
	analytics: <path d="M3 3v18h18M8 16v-5M13 16V6M18 16V9" />,
	users: <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />,
	bell: <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />,
	profile: <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />,
	settings: <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.5 7.5 0 0 0-.1-1.2l2-1.5-2-3.5-2.4 1a7.4 7.4 0 0 0-2-1.2L14.6 3h-4l-.4 2.6a7.4 7.4 0 0 0-2 1.2l-2.4-1-2 3.5 2 1.5a7.5 7.5 0 0 0 0 2.4l-2 1.5 2 3.5 2.4-1a7.4 7.4 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 2-1.2l2.4 1 2-3.5-2-1.5c.1-.4.1-.8.1-1.2Z" />,
	logs: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
	logout: <path d="M9 21H5V3h4M16 17l5-5-5-5M21 12H9" />,
};

// Reusable SVG icon; colors/sizing come from the CSS around it.
export function Icon({ name }) {
	return <svg viewBox="0 0 24 24">{ICONS[name]}</svg>;
}

const adminLinks = [
	["Admin Dashboard", "/AdminDash", "grid"],
	["Admin Analytics", "/admin-analytics", "analytics"],
	["Manage Reservation", "/manage-reservations", "calendar"],
	["Room Control", "/room-control", "room"],
	["User Control", "/user-control", "users"],
];

const userLinks = [
	["Find a room", "/userRoom", "room"],
	["My Reservations", "/my-reservations", "calendar"],
];

const NOTES = [ // mock: replace with API
	{ id: 1, text: "Lecture Hall A booking was approved", to: "/my-reservations" },
	{ id: 2, text: "Faculty Meeting Room request is pending", to: "/my-reservations" },
];

function Bell() {
	const [open, setOpen] = useState(false);
	const [seen, setSeen] = useState(false);
	const ref = useRef(null);

	useEffect(() => {
		const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
		document.addEventListener("mousedown", close);
		return () => document.removeEventListener("mousedown", close);
	}, []);

	return (
		<div className="bell" ref={ref}>
			<button className="sb-icon" onClick={() => { setOpen(!open); setSeen(true); }} aria-label="Notifications">
				<Icon name="bell" />
				{!seen && NOTES.length > 0 && <i className="bell-badge">{NOTES.length}</i>}
			</button>
			{open && (
				<div className="bell-menu">
					<p className="bell-title">Notifications</p>
					{NOTES.length
						? NOTES.map((n) => <Link key={n.id} to={n.to} className="bell-item" onClick={() => setOpen(false)}>{n.text}</Link>)
						: <p className="bell-empty">You're all caught up.</p>}
				</div>
			)}
		</div>
	);
}

function Sidebar() {
	const { role } = useAuth() || {};
	const navigate = useNavigate();
	const { pathname } = useLocation();

	const normalizedPath = pathname.replace(/\/+$/, "").toLowerCase() || "/";
	const isAdmin =
		String(role ?? "").trim().toLowerCase() === "admin" ||
		adminLinks.some(([, to]) => {
			const adminPath = to.toLowerCase();
			return normalizedPath === adminPath || normalizedPath.startsWith(`${adminPath}/`);
		});
	const links = isAdmin ? adminLinks : userLinks;
	const home = isAdmin ? "/AdminDash" : "/userRoom";

	let user = {};
	try { user = JSON.parse(sessionStorage.getItem("user") || "{}"); } catch { /* ignore bad data */ }
	const name = [user.first_name, user.last_name].filter(Boolean).join(" ") || "User";
	const roleLabel = user.role ? user.role[0].toUpperCase() + user.role.slice(1).toLowerCase() : "User";

	const logout = () => {
		sessionStorage.removeItem("user");
		navigate("/login");
	};

	return (
		<>
			{/* Desktop sidebar */}
			<aside className="sidebar">
				<div className="sb-header">
					<NavLink to={home} className="sb-brand"><span className="sb-logo">R</span>Roomly</NavLink>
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
						<Link to="/profile" className="sb-icon" aria-label="Profile"><Icon name="profile" /></Link>
						<span className="sb-name">{name}<small>{roleLabel}</small></span>
						<Link to="/settings" aria-label="Settings" className="sb-icon"><Icon name="settings" /></Link>
						<button className="sb-icon" onClick={logout} aria-label="Log out"><Icon name="logout" /></button>
					</div>
				</div>
			</aside>

			{/* Mobile top bar and bottom tabs */}
			<header className="mobile-top">
				<NavLink to={home} className="sb-brand"><span className="sb-logo">R</span>Roomly</NavLink>
				<div className="sb-group">
					<Bell />
					<button className="sb-icon" onClick={logout} aria-label="Log out"><Icon name="logout" /></button>
				</div>
			</header>
			<nav className="mobile-tabs">
				{links.map(([label, to, icon]) => (
					<NavLink key={to} to={to} className="mobile-tab"><Icon name={icon} />{label}</NavLink>
				))}
			</nav>
		</>
	);
}

export default Sidebar;