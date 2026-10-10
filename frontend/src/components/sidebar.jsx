import { Link } from "react-router-dom";
import "./components.css";

function SideBar() {
  return (
    <div className="sidebar-box">

        {/* logo sidebar */}
      <div className="sidebar-logo">
        <div className="sidebar-logo-wrapper" aria-hidden="true">
          <div className="school-icon sidebar-school-icon">
            <svg
              viewBox="0 0 24 24"
              width="28"
              height="28"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 10 12 4l10 6-10 6-10-6Z" />
              <path d="M6 12.5V17c3.5 2.8 8.5 2.8 12 0v-4.5" />
              <path d="M22 10v6" />
            </svg>
          </div>
        </div>
        <p className="sidebar-title">Campus Room Reservation System</p>
      </div>

        {/* sidebar navigation */}
      <div className="sidebar-nav-item">
        <ul>
          <li className="nav-item">
            <Link to="/userDash" className="nav-link">
              <div className="nav-icon">1</div>
              <span className="nav-text">Dashboard</span>
            </Link>
          </li>
          <li className="nav-item">
            <Link to="/userReserve" className="nav-link">
              <div className="nav-icon">2</div>
              <span className="nav-text">My Reservation</span>
            </Link>
          </li>
          <li className="nav-item">
            <Link to="/userHistory" className="nav-link">
              <div className="nav-icon">3</div>
              <span className="nav-text">History</span>
            </Link>
          </li>
          <li className="nav-item">
            <Link to="/userRoom" className="nav-link">
              <div className="nav-icon">4</div>
              <span className="nav-text">Room</span>
            </Link>
          </li>
        </ul>
      </div>
    </div>
  );
}

export default SideBar;