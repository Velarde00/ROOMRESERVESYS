import { Link, NavLink, useNavigate } from "react-router-dom";
import "./components.css";

import {
  DashboardIcon,
  RoomsCatalogIcon,
  MyReservationIcon,
  HistoryIcon,
  LogoutIcon,
  PlusIcon
} from "./icons";

function SideBar() {
  const navigate = useNavigate();

  const handleLogout = () => {
    navigate('/login');
  };

  return (
    <div className="sidebar-box">

      {/* Quick Reserve CTA */}
      <div className="sidebar-cta">
        <Link to="/userReserve" className="quick-reserve-btn">
          <PlusIcon size={18} /> Quick Reserve
        </Link>
      </div>

      {/* Navigation Links */}
      <div className="sidebar-nav-item">
        <span className="sidebar-section-label">MAIN MENU</span>
        <ul>
          <li className="nav-item">
            <NavLink to="/userDash" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
              <div className="nav-icon"><DashboardIcon /></div>
              <span className="nav-text">Dashboard</span>
            </NavLink>
          </li>
          <li className="nav-item">
            <NavLink to="/userRoom" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
              <div className="nav-icon"><RoomsCatalogIcon /></div>
              <span className="nav-text">Rooms Catalog</span>
            </NavLink>
          </li>
          <li className="nav-item">
            <NavLink to="/userReserve" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
              <div className="nav-icon"><MyReservationIcon /></div>
              <span className="nav-text">My Reservation</span>
            </NavLink>
          </li>
          <li className="nav-item">
            <NavLink to="/userHistory" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
              <div className="nav-icon"><HistoryIcon /></div>
              <span className="nav-text">History</span>
            </NavLink>
          </li>
        </ul>
      </div>

      {/* Footer / Logout */}
      <div className="sidebar-footer">
        <button onClick={handleLogout} className="logout-btn">
          <div className="nav-icon"><LogoutIcon /></div>
          <span className="nav-text">Logout</span>
        </button>
      </div>

    </div>
  );
}

export default SideBar;