
import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";

function Navbar() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => {
    try {
      const savedUser = sessionStorage.getItem("user");
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });

  const [menuOpen, setMenuOpen] = useState(false);

  const role = String(user?.role || "").toLowerCase();

  const navLinks = {
    student: [
      { label: "Dashboard", path: "/student-dashboard" },
      { label: "Rooms", path: "/rooms" },
      { label: "My Reservations", path: "/my-reservations" },
    ],
    faculty: [
      { label: "Dashboard", path: "/faculty-dashboard" },
      { label: "Rooms", path: "/rooms" },
      { label: "My Reservations", path: "/my-reservations" },
    ],
    admin: [
      { label: "Dashboard", path: "/admin-dashboard" },
      { label: "Room Management", path: "/admin/rooms" },
      { label: "Reservations", path: "/admin/reservations" },
      { label: "Users", path: "/admin/users" },
    ],
  };

  function handleLogout() {
    // Clear the local frontend login information.
    sessionStorage.removeItem("user");
    setUser(null);
    setMenuOpen(false);

    // Return to the login page.
    navigate("/login", { replace: true });
  }

  const links = navLinks[role] || [];

  return (
    <nav className="navbar">
      <div className="navbar-container">
        <Link
          to="/"
          className="navbar-brand"
          onClick={() => setMenuOpen(false)}
        >
          RoomReserve
        </Link>

        <button
          type="button"
          className="navbar-toggle"
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          ☰
        </button>

        <div
          className={`navbar-menu ${menuOpen ? "open" : ""}`}
        >
          <div className="navbar-links">
            {user ? (
              links.map((link) => (
                <NavLink
                  key={link.path}
                  to={link.path}
                  className={({ isActive }) =>
                    `navbar-link ${isActive ? "active" : ""}`
                  }
                  onClick={() => setMenuOpen(false)}
                >
                  {link.label}
                </NavLink>
              ))
            ) : (
              <>
                <NavLink
                  to="/login"
                  className={({ isActive }) =>
                    `navbar-link ${isActive ? "active" : ""}`
                  }
                  onClick={() => setMenuOpen(false)}
                >
                  Login
                </NavLink>

                <NavLink
                  to="/register"
                  className={({ isActive }) =>
                    `navbar-link ${isActive ? "active" : ""}`
                  }
                  onClick={() => setMenuOpen(false)}
                >
                  Register
                </NavLink>
              </>
            )}
          </div>

          {user && (
            <div className="navbar-account">
              <span className="navbar-user">
                {user.first_name || user.firstName || user.email || "User"}
              </span>

              <button
                type="button"
                className="navbar-logout"
                onClick={handleLogout}
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}

export default Navbar;
