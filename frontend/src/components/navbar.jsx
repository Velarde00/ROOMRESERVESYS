import { Link } from "react-router-dom";
import "./components.css";
import { NotificationIcon } from "./Icons";
import CustomLogo from "../assets/room_reserve_logo.png";

function NavBar() {
    return (
        <div className="navbar-box">
            {/* System Title on Navbar Header */}
            <div className="navbar-brand">
                <img
                    src={CustomLogo}
                    alt="Room Reserve Logo"
                    className="sidebar-logo-img"
                />
                <h2 className="system-title">CCS Room Reservation System</h2>
            </div>

            {/* Right Side Controls */}
            <div className="navbar-controls">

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