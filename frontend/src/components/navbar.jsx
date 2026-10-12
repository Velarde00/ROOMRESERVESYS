    import { useEffect, useRef, useState } from "react";
    import { Link, NavLink, useNavigate } from "react-router-dom";
    import "./components.css";
    import { NotificationIcon } from "./icons";
    import CustomLogo from "../assets/room_reserve_logo.png";

    // onMenuClick: opens/closes the sidebar on small screens (state lives in UserLayout)
    // unreadCount: wire to backend later; the red dot hides when it is 0
    // user: { first_name, last_name, email } once login is connected
    function NavBar({ onMenuClick, isMenuOpen = false, unreadCount = 0, user, isAdmin = false }) {
        const navigate = useNavigate();
        const [profileOpen, setProfileOpen] = useState(false);
        const profileRef = useRef(null);

        const navLinkClass = ({ isActive }) => (isActive ? "navbar-nav-link active" : "navbar-nav-link");

        const fullName = user ? `${user.first_name} ${user.last_name}` : isAdmin ? "Administrator" : "Juan Santos";
        const initials = user
            ? `${user.first_name?.[0] ?? ""}${user.last_name?.[0] ?? ""}`.toUpperCase()
            : isAdmin ? "AD" : "JS";
        const dashboardPath = isAdmin ? "/adminDash" : "/userDash";

        // Close the dropdown on outside click or Escape
        useEffect(() => {
            const handleClickOutside = (e) => {
                if (profileRef.current && !profileRef.current.contains(e.target)) {
                    setProfileOpen(false);
                }
            };
            const handleEscape = (e) => {
                if (e.key === "Escape") setProfileOpen(false);
            };
            document.addEventListener("mousedown", handleClickOutside);
            document.addEventListener("keydown", handleEscape);
            return () => {
                document.removeEventListener("mousedown", handleClickOutside);
                document.removeEventListener("keydown", handleEscape);
            };
        }, []);

        const handleLogout = () => {
            setProfileOpen(false);
            navigate("/login");
        };

        return (
            <header className="navbar-box">
                <div className="navbar-left">
                    {/* Mobile hamburger menu toggle */}
                    <button
                        type="button"
                        className="hamburger-menu menu-toggle"
                        onClick={onMenuClick}
                        aria-label={isMenuOpen ? "Close menu" : "Open menu"}
                        aria-expanded={isMenuOpen}
                    >
                        <span className="hamburger-icon" aria-hidden="true">
                            {isMenuOpen ? "✕" : "☰"}
                        </span>
                    </button>

                    <Link to={dashboardPath} className="navbar-brand">
                        <img src={CustomLogo} alt="Room Reserve Logo" className="sidebar-logo-img" />
                        <h2 className="system-title">RoomReserve</h2>
                    </Link>
                </div>

                {/* Main navigation links in navbar */}
                <nav className="navbar-nav" aria-label="Main navigation">
                    {isAdmin ? (
                        <>
                            <NavLink to="/adminDash" className={navLinkClass}>Dashboard</NavLink>
                            <NavLink to="/adminRooms" className={navLinkClass}>Rooms</NavLink>
                            <NavLink to="/adminReservations" className={navLinkClass}>Reservations</NavLink>
                            <NavLink to="/adminUsers" className={navLinkClass}>Users</NavLink>
                        </>
                    ) : (
                        <>
                            <NavLink to="/userDash" className={navLinkClass}>Dashboard</NavLink>
                            <NavLink to="/userRoom" className={navLinkClass}>Rooms</NavLink>
                            <NavLink to="/userMyReservation" className={navLinkClass}>My Reservations</NavLink>
                        </>
                    )}
                </nav>

                <div className="navbar-controls">
                    <div className="notification-wrapper">
                        <button type="button" className="icon-btn" title="Notifications" aria-label="Notifications">
                            <NotificationIcon size={20} />
                            {unreadCount > 0 && <span className="notification-badge" />}
                        </button>
                    </div>

                    <div className="settings-wrapper" ref={profileRef}>
                        <button
                            type="button"
                            className="user-profile"
                            onClick={() => setProfileOpen((open) => !open)}
                            aria-haspopup="menu"
                            aria-expanded={profileOpen}
                        >
                            <div className="avatar">{initials}</div>
                            <span className="user-name">Profile ▾</span>
                        </button>

                        {profileOpen && (
                            <div className="profile-dropdown" role="menu">
                                <div className="profile-dropdown-header">
                                    <div className="profile-dropdown-name">{fullName}</div>
                                    {user?.email && <div className="profile-dropdown-email">{user.email}</div>}
                                </div>
                                {!isAdmin && (
                                    <Link to="/userProfile" className="profile-dropdown-item" role="menuitem" onClick={() => setProfileOpen(false)}>
                                        My profile
                                    </Link>
                                )}
                                <button type="button" className="profile-dropdown-item profile-dropdown-logout" role="menuitem" onClick={handleLogout}>
                                    Log out
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </header>
        );
    }

    export default NavBar;