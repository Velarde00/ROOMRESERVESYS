import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import NavBar from "./navbar";
import SideBar from "./sidebar";
import "./components.css";

function UserLayout({ isAdmin = false }) {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const location = useLocation();
    // If you are using a function helper:
    

    // Close the drawer whenever the route changes
    useEffect(() => {
        setSidebarOpen(false);
    }, [location.pathname]);

    return (
        <div className="user-layout">
            <NavBar
                isAdmin={isAdmin}
                isMenuOpen={sidebarOpen}
                onMenuClick={() => setSidebarOpen((open) => !open)}
            />

            <div className="user-layout-body">
                <SideBar isAdmin={isAdmin} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

                {sidebarOpen && (
                    <div
                        className="sidebar-backdrop"
                        onClick={() => setSidebarOpen(false)}
                        aria-hidden="true"
                    />
                )}

                <main className="user-layout-content">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}

export default UserLayout;