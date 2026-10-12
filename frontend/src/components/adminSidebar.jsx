import { useState } from "react";
import "./adminComponent.css";
import CustomLogo from "../assets/room_reserve_logo.png";

const iconProps = {
    width: 24,
    height: 24,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true
};

function AdminSidebar(){
    const [expanded, setExpanded] = useState(false);
    const expandedItemClass = expanded ? " sidebar-expanded-item" : "";
    const labelClass = expanded ? "sidebar-label sidebar-label-visible" : "sidebar-label";
    const bottomClass = expanded ? "sidebar-bottom sidebar-bottom-expanded" : "sidebar-bottom";

    return (
        <div className={expanded ? "side-main sidebar-expanded" : "side-main"}>
            <button
                className={`sidebar-icon logo${expandedItemClass}`}
                type="button"
                onClick={() => setExpanded((open) => !open)}
                aria-label="Toggle sidebar"
                aria-expanded={expanded}
            >
                <img src={CustomLogo} alt="" />
                <span className={labelClass}>Room Reserve</span>
            </button>
            <button className={`sidebar-icon active${expandedItemClass}`} type="button" aria-label="Dashboard" title="Dashboard" aria-current="page">
                <svg {...iconProps}>
                    <rect width="7" height="9" x="3" y="3" rx="1" />
                    <rect width="7" height="5" x="14" y="3" rx="1" />
                    <rect width="7" height="9" x="14" y="12" rx="1" />
                    <rect width="7" height="5" x="3" y="16" rx="1" />
                </svg>
                <span className={labelClass}>Dashboard</span>
            </button>
            <button className={`sidebar-icon${expandedItemClass}`} type="button" aria-label="Reservations" title="Reservations">
                <svg {...iconProps}>
                    <path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4" />
                    <path d="M2 6h4M2 10h4M2 14h4M2 18h4" />
                    <path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />
                </svg>
                <span className={labelClass}>Reservations</span>
            </button>
            <button className={`sidebar-icon${expandedItemClass}`} type="button" aria-label="Rooms" title="Rooms">
                <svg {...iconProps}>
                    <path d="M14 21v-3a2 2 0 0 0-4 0v3" />
                    <path d="M18 4.933V21" />
                    <path d="m4 6 7.106-3.79a2 2 0 0 1 1.788 0L20 6" />
                    <path d="m6 11-3.52 2.147a1 1 0 0 0-.48.854V19a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a1 1 0 0 0-.48-.853L18 11" />
                    <path d="M6 4.933V21" />
                    <circle cx="12" cy="9" r="2" />
                </svg>
                <span className={labelClass}>Rooms</span>
            </button>
            <button className={`sidebar-icon${expandedItemClass}`} type="button" aria-label="Users" title="Users">
                <svg {...iconProps}>
                    <path d="M18 21a8 8 0 0 0-16 0" />
                    <circle cx="10" cy="8" r="5" />
                    <path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3" />
                </svg>
                <span className={labelClass}>Users</span>
            </button>
            <div className={bottomClass}>
                <button
                    className={`sidebar-icon sidebar-profile sidebar-bottom-button${expanded ? " profile-expanded" : ""}`}
                    type="button"
                    aria-label="Profile"
                    title="Profile"
                >
                    <span className="profile-initial">P</span>
                    <span className={labelClass}>Profile</span>
                </button>
                <button className={`sidebar-icon sidebar-settings sidebar-bottom-button${expanded ? " settings-expanded" : ""}`} type="button" aria-label="Settings" title="Settings">
                    <svg {...iconProps}>
                        <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />
                        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9 2 2 0 1 1-2.8 2.8 1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6 2 2 0 1 1-4 0 1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3 2 2 0 1 1-2.8-2.8 1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1 2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9 2 2 0 1 1 2.8-2.8 1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6 2 2 0 1 1 4 0 1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3 2 2 0 1 1 2.8 2.8 1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1 2 2 0 1 1 0 4 1.7 1.7 0 0 0-1.6 1Z" />
                    </svg>
                </button>
            </div>
        </div>
    );
}

export default AdminSidebar;
