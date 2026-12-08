import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useAuth } from "@/context/useAuth.js";

import Login from "@/pages/authentication/Login";
import Register from "@/pages/authentication/Register";
import ForgotPassword from "@/pages/authentication/ForgotPassword";
import ResetPassword from "@/pages/authentication/ResetPassword";
import VerifyEmail from "@/pages/authentication/VerifyEmail";
import Settings from "@/pages/user/Settings";
import Help from "@/pages/user/Help";
import History from "@/pages/user/History";
import CorOnboarding from "@/pages/user/CorOnboarding";
import Verification from "@/pages/user/Verification";
import ScanPage from "@/pages/user/ScanPage.jsx";
import "./App.css";
import "@/pages/user/user-ui.css";
import UserRoom from "@/pages/user/BrowseRooms/BrowseRooms";
import UserReservations from "@/pages/user/MyReservations/MyReservations";
import Reservation from "@/pages/user/Reservation/reservation";
import AdminDash from "@/pages/admin/Dashboard/Dashboard";
import RoomControl from "@/pages/admin/Rooms & Amenities/ManageRooms";
import ManageReservation from "@/pages/admin/Reservations & Blackouts/ManageReservation";
import Semesters from "@/pages/admin/Reservations & Blackouts/Semesters/Semesters";
import AdminVerifications from "@/pages/admin/Verifications/Verifications";
import FacultyApprovals from "@/pages/admin/Verifications/FacultyApprovals";
import UserControl from "@/pages/admin/User Control/ManageUsers";
import AssignAdmin from "@/pages/admin/User Control/AssignAdmin/AssignAdmin";
import AuditLogs from "@/pages/admin/User Control/AuditLogs/AuditLogs";
import CreateAdmin from "@/pages/super-admin/College Admin Appointments/CreateAdmin/CreateAdmin";

import SuperAdminDashboard from "@/pages/super-admin/Dashboard/SuperAdminDashboard";
import CollegesPage from "@/pages/super-admin/Colleges & Programs/CollegesPage";
import AdminsPage from "@/pages/super-admin/College Admin Appointments/AdminsPage";
import SharedVenuesPage from "@/pages/super-admin/Shared University Venues/SharedVenuesPage";
import MasterAuditLogsPage from "@/pages/super-admin/Master System Audit Logs/MasterAuditLogsPage";
import SideBar from "@/components/sidebar";
import { AdminRoute, FacultyRoute, ProtectedRoute, UserRoute, SuperAdminRoute } from "@/components/ProtectedRoute";

// Shows the navbar + sidebar around every page placed inside it.
// Same layout for user, faculty, and admin pages: the sidebar picks its links based on role.
function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { role } = useAuth();
  const adminSurface =
    role === "admin" ? " app-main--admin" : role === "super_admin" ? " app-main--super-admin" : "";

  useEffect(() => {
    document.documentElement.dataset.surface = role || "user";
    return () => {
      delete document.documentElement.dataset.surface;
    };
  }, [role]);

  return (
    <div className="app-shell">
      <SideBar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className={`app-main${adminSurface}`}>
        <Outlet />
      </div>
    </div>
  );
}

function RouteToast() {
  const location = useLocation();
  const navigate = useNavigate();
  const message = location.state?.successToast;

  useEffect(() => {
    if (!message) return undefined;
    const timeoutId = window.setTimeout(() => {
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    }, 5000);
    return () => window.clearTimeout(timeoutId);
  }, [location.pathname, location.search, message, navigate]);

  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        top: "1.25rem",
        right: "1.25rem",
        zIndex: 10000,
        padding: "0.75rem 1rem",
        borderRadius: "0.5rem",
        background: "#166534",
        color: "white",
        boxShadow: "0 4px 16px rgba(0, 0, 0, 0.18)",
      }}
    >
      {message}
    </div>
  );
}

function InstitutionalApprovalRoute() {
  const { user } = useAuth();
  const role = String(user?.role || user?.role_name || "").toUpperCase();
  const status = String(
    user?.verificationStatus ??
      user?.verification_status ??
      user?.institutionalStatus ??
      user?.institutional_status ??
      (user?.isVerified === true || user?.is_verified === true ? "APPROVED" : "PENDING"),
  ).toUpperCase();

  if (
    ["STUDENT", "FACULTY"].includes(role) &&
    (user?.requiresVerification === true || status !== "APPROVED")
  ) {
    return <Navigate to="/onboarding/upload-cor" replace />;
  }
  return <Outlet />;
}

function App() {
  return (
    <BrowserRouter>
      <div className="app">
        <RouteToast />
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />

          {/* Every page gets the navbar and sidebar from Layout */}
          <Route element={<ProtectedRoute />}>
            <Route path="/onboarding/upload-cor" element={<CorOnboarding />} />
            <Route path="/scan" element={<ScanPage />} />
            <Route element={<Layout />}>
            {/* Settings is shared by every role; the page adapts its sections to the signed-in role. */}
            <Route path="/settings" element={<Settings />} />
            <Route element={<UserRoute />}>
              <Route path="/history" element={<History />} />
              <Route path="/help" element={<Help />} />
              <Route path="/verification" element={<Verification />} />
            </Route>

              <Route element={<InstitutionalApprovalRoute />}>
                <Route element={<UserRoute />}>
                  <Route path="/userRoom" element={<UserRoom />} />
                  <Route path="/reservation" element={<Reservation />} />
                  <Route path="/my-reservations" element={<UserReservations />} />
                </Route>

                <Route element={<FacultyRoute />}>
                  <Route path="/faculty-dashboard" element={<UserRoom />} />
                  <Route path="/faculty-reservation" element={<Reservation />} />
                  <Route path="/faculty-my-reservations" element={<UserReservations />} />
                </Route>
              </Route>

            <Route element={<AdminRoute />}>
              {/* College Admin landing dashboard */}
              <Route path="/AdminDash" element={<AdminDash />} />

              {/* College Admin primary sections */}
              <Route path="/admin/manage-rooms" element={<RoomControl />} />
              <Route path="/admin/manage-reservations" element={<ManageReservation />} />
              <Route path="/admin/student-verifications" element={<AdminVerifications />} />
              <Route path="/admin/faculty-approvals" element={<FacultyApprovals />} />
              <Route path="/admin/users" element={<UserControl />} />

              {/* Preserved college-admin pages (available, not primary nav) */}
              <Route path="/admin-analytics" element={<Navigate to="/AdminDash" replace />} />
              <Route path="/user-control" element={<Navigate to="/admin/users" replace />} />
              <Route path="/admin/assign-admin" element={<AssignAdmin />} />
              <Route path="/admin/audit-logs" element={<AuditLogs />} />

              {/* Backwards-compatible aliases for renamed primary routes */}
              <Route path="/room-control" element={<Navigate to="/admin/manage-rooms" replace />} />
              <Route path="/manage-reservations" element={<Navigate to="/admin/manage-reservations" replace />} />
              <Route path="/admin/verifications" element={<Navigate to="/admin/student-verifications" replace />} />
            </Route>

            {/* Super Admin routes */}
            <Route element={<SuperAdminRoute />}>
              <Route path="/super-admin" element={<SuperAdminDashboard />} />

              {/* Super Admin primary sections */}
              <Route path="/super-admin/colleges" element={<CollegesPage />} />
              <Route path="/super-admin/admins" element={<AdminsPage />} />
              <Route path="/super-admin/shared-venues" element={<SharedVenuesPage />} />
              <Route path="/super-admin/reservations" element={<ManageReservation generalOnly />} />
              <Route path="/super-admin/semesters" element={<Semesters />} />
              <Route path="/super-admin/audit-logs" element={<MasterAuditLogsPage />} />

              {/* Preserved super-admin pages (available, not primary nav) */}
              <Route path="/super-admin/create-admin" element={<CreateAdmin />} />
              <Route path="/admin/create-admin" element={<CreateAdmin />} />
            </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
