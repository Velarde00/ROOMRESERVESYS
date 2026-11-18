import { useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";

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
import "./App.css";
import UserRoom from "@/pages/user/BrowseRooms/BrowseRooms";
import UserReservations from "@/pages/user/MyReservations/MyReservations";
import Reservation from "@/pages/user/Reservation/reservation";
import AdminDash from "@/pages/admin/Dashboard/Dashboard";
import AdminAnalytics from "@/pages/admin/Analytics/Analytics";
import ManageReservation from "@/pages/admin/ManageReservation/ManageReservation";
import RoomControl from "@/pages/admin/ManageRooms/ManageRooms";
import UserControl from "@/pages/admin/ManageUsers/ManageUsers";
import Semesters from "@/pages/admin/Semesters/Semesters";
import AuditLogs from "@/pages/admin/AuditLogs/AuditLogs";
import AdminVerifications from "@/pages/admin/Verifications/Verifications";
import FacultyApprovals from "@/pages/admin/FacultyApprovals/FacultyApprovals";
import CreateAdmin from "@/pages/admin/CreateAdmin/CreateAdmin";
import AssignAdmin from "@/pages/admin/AssignAdmin/AssignAdmin";
import SideBar from "@/components/sidebar";
import { AdminRoute, FacultyRoute, ProtectedRoute, UserRoute, SuperAdminRoute } from "@/components/ProtectedRoute";
import SuperAdminDashboard from "@/pages/admin/SuperAdminDashboard/SuperAdminDashboard";
import CollegesPage from "@/pages/admin/SuperAdminDashboard/CollegesPage/CollegesPage";
import AdminsPage from "@/pages/admin/SuperAdminDashboard/AdminsPage/AdminsPage";
import SharedVenuesPage from "@/pages/admin/SuperAdminDashboard/SharedVenuesPage/SharedVenuesPage";
import MasterAuditLogsPage from "@/pages/admin/SuperAdminDashboard/MasterAuditLogsPage/MasterAuditLogsPage";

// Shows the navbar + sidebar around every page placed inside it.
// Same layout for user, faculty, and admin pages: the sidebar picks its links based on role.
function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-shell">
      <SideBar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="app-main">
        <Outlet />
      </div>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <div className="app">
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />

          {/* Every page gets the navbar and sidebar from Layout */}
          <Route element={<ProtectedRoute />}>
            <Route element={<UserRoute />}>
              <Route path="/onboarding/upload-cor" element={<CorOnboarding />} />
            </Route>
            <Route element={<Layout />}>
            <Route element={<UserRoute />}>
            {/* Student routes */}
              <Route path="/userRoom" element={<UserRoom />} />
            <Route path="/reservation" element={<Reservation />} />
            <Route path="/my-reservations" element={<UserReservations />} />
            <Route path="/history" element={<History />} />
            <Route path="/help" element={<Help />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/verification" element={<Verification />} />
            {/* Faculty routes — reuse the same pages; role context is read from session */}
            </Route>

            <Route element={<FacultyRoute />}>
            <Route path="/faculty-dashboard" element={<UserRoom />} />
            <Route path="/faculty-reservation" element={<Reservation />} />
            <Route path="/faculty-my-reservations" element={<UserReservations />} />
            </Route>

            <Route element={<AdminRoute />}>
              {/* Admin routes */}
              <Route path="/AdminDash" element={<AdminDash />} />
              <Route path="/admin-analytics" element={<AdminAnalytics />} />
              <Route path="/manage-reservations" element={<ManageReservation />} />
              <Route path="/room-control" element={<RoomControl />} />
              <Route path="/user-control" element={<UserControl />} />
              <Route path="/admin/semesters" element={<Semesters />} />
              <Route path="/admin/audit-logs" element={<AuditLogs />} />
              <Route path="/admin/verifications" element={<AdminVerifications />} />
              <Route path="/admin/faculty-approvals" element={<FacultyApprovals />} />
              <Route path="/admin/assign-admin" element={<AssignAdmin />} />
            </Route>

            {/* Super Admin routes */}
            <Route element={<SuperAdminRoute />}>
              <Route path="/super-admin" element={<SuperAdminDashboard />} />
              <Route path="/super-admin/colleges" element={<CollegesPage />} />
              <Route path="/super-admin/admins" element={<AdminsPage />} />
              <Route path="/admin/create-admin" element={<CreateAdmin />} />
              <Route path="/super-admin/shared-venues" element={<SharedVenuesPage />} />
              <Route path="/super-admin/audit-logs" element={<MasterAuditLogsPage />} />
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
