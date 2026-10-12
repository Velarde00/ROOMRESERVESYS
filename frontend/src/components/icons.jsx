// src/components/Icons.jsx
import React from 'react';

// Common SVG Props for consistent sizing & styling
const defaultProps = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
};

// Menu Icon (Hamburger)
export const MenuIcon = ({ size = 20 }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
    >
        <line x1="4" x2="20" y1="12" y2="12" />
        <line x1="4" x2="20" y1="6" y2="6" />
        <line x1="4" x2="20" y1="18" y2="18" />
    </svg>
);

// 1. Campus Reservation Logo Icon
export const ReservationLogoIcon = ({ size = 28, className = "" }) => (
    <svg {...defaultProps} width={size} height={size} className={className}>
        <path d="M22 10v6M2 10l10-6 10 6-10 6-10-6Z" />
        <path d="M6 12.5V17c3.5 2.8 8.5 2.8 12 0v-4.5" />
    </svg>
);

// 2. Dashboard Icon
export const DashboardIcon = ({ size = 20 }) => (
    <svg {...defaultProps} width={size} height={size}>
        <rect width="7" height="9" x="3" y="3" rx="1" />
        <rect width="7" height="5" x="14" y="3" rx="1" />
        <rect width="7" height="9" x="14" y="12" rx="1" />
        <rect width="7" height="5" x="3" y="16" rx="1" />
    </svg>
);

// 3. Rooms Catalog Icon
export const RoomsCatalogIcon = ({ size = 20 }) => (
    <svg {...defaultProps} width={size} height={size}>
        <rect width="16" height="20" x="4" y="2" rx="2" ry="2" />
        <path d="M9 22v-4h6v4" />
        <path d="M8 6h.01M16 6h.01M8 10h.01M16 10h.01M8 14h.01M16 14h.01" />
    </svg>
);

// 4. My Reservation / Requests Icon
export const MyReservationIcon = ({ size = 20 }) => (
    <svg {...defaultProps} width={size} height={size}>
        <rect width="16" height="16" x="4" y="4" rx="2" />
        <path d="M9 9h6M9 13h6M9 17h4" />
    </svg>
);

// 5. History Icon
export const HistoryIcon = ({ size = 20 }) => (
    <svg {...defaultProps} width={size} height={size}>
        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5M12 7v5l4 2" />
    </svg>
);

// 6. Notification Bell Icon
export const NotificationIcon = ({ size = 20 }) => (
    <svg {...defaultProps} width={size} height={size}>
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
);

// 7. Search Icon
export const SearchIcon = ({ size = 16 }) => (
    <svg {...defaultProps} width={size} height={size}>
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
    </svg>
);

// 8. Logout Icon
export const LogoutIcon = ({ size = 20 }) => (
    <svg {...defaultProps} width={size} height={size}>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" x2="9" y1="12" y2="12" />
    </svg>
);

// 9. Plus / Quick Reserve Icon
export const PlusIcon = ({ size = 18 }) => (
    <svg {...defaultProps} width={size} height={size}>
        <path d="M5 12h14M12 5v14" />
    </svg>
);

export const UsersIcon = ({ size = 20 }) => (
    <svg {...defaultProps} width={size} height={size}>
        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="10" cy="7" r="4" />
        <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
);