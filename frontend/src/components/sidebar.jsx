import { Link, NavLink, useNavigate } from "react-router-dom";
import "./components.css";

import {
  DashboardIcon,
  RoomsCatalogIcon,
  MyReservationIcon,
  HistoryIcon,
  LogoutIcon,
  PlusIcon,
  UsersIcon
} from "./icons";

// isOpen / onClose control the slide-in drawer on small screens.
// pendingCount: number of PENDING reservations (badge hidden when 0).
function SideBar({ isOpen = false, onClose = () => { }, pendingCount = 0, isAdmin = false }) {
  const navigate = useNavigate();

  const linkClass = ({ isActive }) => (isActive ? "nav-link active" : "nav-link");

  const handleLogout = () => {
    onClose();
    navigate("/login");
  };

  return (
    <aside className={`sidebar-box ${isOpen ? "open" : ""}`}>
      {!isAdmin && (
        <div className="sidebar-cta">
          <Link to="/userReserve" className="quick-reserve-btn" onClick={onClose}>
            <PlusIcon size={18} /> Quick Reserve
          </Link>
        </div>
      )}

      <nav className="sidebar-nav-item" aria-label="Main menu">
        <span className="sidebar-section-label">MAIN MENU</span>
        <ul>
          {isAdmin ? (
            <>
              <li className="nav-item">
                <NavLink to="/adminDash" className={linkClass} onClick={onClose}>
                  <div className="nav-icon"><DashboardIcon /></div>
                  <span className="nav-text">Dashboard</span>
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink to="/adminRooms" className={linkClass} onClick={onClose}>
                  <div className="nav-icon"><RoomsCatalogIcon /></div>
                  <span className="nav-text">Manage Rooms</span>
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink to="/adminReservations" className={linkClass} onClick={onClose}>
                  <div className="nav-icon"><MyReservationIcon /></div>
                  <span className="nav-text">Reservations</span>
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink to="/adminUsers" className={linkClass} onClick={onClose}>
                  <div className="nav-icon"><UsersIcon /></div>
                  <span className="nav-text">Manage Users</span>
                </NavLink>
              </li>
            </>
          ) : (
            <>
              <li className="nav-item">
                <NavLink to="/userDash" className={linkClass} onClick={onClose}>
                  <div className="nav-icon"><DashboardIcon /></div>
                  <span className="nav-text">Dashboard</span>
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink to="/userRoom" className={linkClass} onClick={onClose}>
                  <div className="nav-icon"><RoomsCatalogIcon /></div>
                  <span className="nav-text">Rooms Catalog</span>
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink to="/userMyReservation" className={linkClass} onClick={onClose}>
                  <div className="nav-icon"><MyReservationIcon /></div>
                  <span className="nav-text">My Reservations</span>
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink to="/userHistory" className={linkClass} onClick={onClose}>
                  <div className="nav-icon"><HistoryIcon /></div>
                  <span className="nav-text">History</span>
                </NavLink>
              </li>
            </>
          )}
        </ul>
      </nav>

      <div className="sidebar-footer">
        <button type="button" onClick={handleLogout} className="logout-btn">
          <div className="nav-icon"><LogoutIcon /></div>
          <span className="nav-text">Logout</span>
        </button>
      </div>
    </aside>
  );
}

export default SideBar;