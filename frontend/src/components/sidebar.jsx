import { Link } from "react-router-dom";
import "./components.css";

// Import CDN-backed SVG Icons
import {
  ReservationLogoIcon,
  DashboardIcon,
  RoomsCatalogIcon,
  MyReservationIcon,
  HistoryIcon,
  LogoutIcon,
  PlusIcon
} from "./Icons";

function SideBar() {
  return (
    <div className="sidebar-box">

      {/* Logo Sidebar */}
      <div className="sidebar-logo">
        <div className="sidebar-logo-wrapper" aria-hidden="true">
          <div className="school-icon sidebar-school-icon">
            <ReservationLogoIcon size={28} />
          </div>
        </div>
        <p className="sidebar-title">Campus Room Reservation System</p>
      </div>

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
            <Link to="/userDash" className="nav-link">
              <div className="nav-icon"><DashboardIcon /></div>
              <span className="nav-text">Dashboard</span>
            </Link>
          </li>
          <li className="nav-item">
            <Link to="/userRoom" className="nav-link">
              <div className="nav-icon"><RoomsCatalogIcon /></div>
              <span className="nav-text">Rooms Catalog</span>
            </Link>
          </li>
          <li className="nav-item">
            <Link to="/userReserve" className="nav-link">
              <div className="nav-icon"><MyReservationIcon /></div>
              <span className="nav-text">My Reservation</span>
            </Link>
          </li>
          <li className="nav-item">
            <Link to="/userHistory" className="nav-link">
              <div className="nav-icon"><HistoryIcon /></div>
              <span className="nav-text">History</span>
            </Link>
          </li>
        </ul>
      </div>

      {/* Room Filters */}
      <div className="sidebar-filters">
        <span className="sidebar-section-label">ROOM FILTERS</span>
        <div className="filter-group">
          <label>Type:</label>
          <select className="sidebar-select" defaultValue="All">
            <option value="All">All</option>
            <option value="Lab">Lab</option>
            <option value="Lecture">Lecture</option>
          </select>
        </div>
        <div className="filter-group">
          <label>Cap:</label>
          <select className="sidebar-select" defaultValue="20">
            <option value="10">Min 10</option>
            <option value="20">Min 20</option>
            <option value="50">Min 50</option>
          </select>
        </div>
      </div>

      {/* Footer / Logout */}
      <div className="sidebar-footer">
        <Link to="/login" className="logout-btn">
          <div className="nav-icon"><LogoutIcon /></div>
          <span className="nav-text">Logout</span>
        </Link>
      </div>

    </div>
  );
}

export default SideBar;