import { Link } from "react-router-dom";
import "./components.css";
import { SearchIcon, NotificationIcon } from "./Icons";

function NavBar() {
    return (
        <div className="navbar-box">
            <div className="navbar-links">
                <Link to="/userRoom" className="top-link">Browse Rooms</Link>
                <Link to="/userDash" className="top-link">Schedule View</Link>
                <Link to="/userReserve" className="top-link">My Requests</Link>
            </div>

            <div className="navbar-controls">
                <div className="search-box">
                    <span className="search-icon"><SearchIcon size={16} /></span>
                    <input type="text" placeholder="Quick search..." />
                </div>

                <div className="notification-wrapper">
                    <button className="icon-btn" title="Notifications">
                        <NotificationIcon size={20} />
                        <span className="notification-badge"></span>
                    </button>
                </div>

                <div className="settings-wrapper">
                    <div className="user-profile">
                        <div className="avatar">JS</div>
                        <span className="user-name">Profile ▾</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default NavBar;