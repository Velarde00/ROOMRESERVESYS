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
import "./App.css";
import UserRoom from "@/pages/user/BrowseRooms/BrowseRooms";
import UserReservations from "@/pages/user/MyReservations/MyReservations";
import Reservation from "@/pages/user/Reservation/reservation";
import AdminDash from "@/pages/admin/Dashboard/Dashboard";
import AdminAnalytics from "@/pages/admin/Analytics/Analytics";
import ManageReservation from "@/pages/admin/ManageReservation/ManageReservation";
import RoomControl from "@/pages/admin/ManageRooms/ManageRooms";
import UserControl from "@/pages/admin/ManageUsers/ManageUsers";
import SideBar from "@/components/Sidebar";


// Shows the navbar + sidebar around every page placed inside it.
// Same layout for user and admin pages: the sidebar picks its links itself.
function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-shell">
      <SideBar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="app-main">
        <Outlet /> {/* the current page appears here */}
      </div>
    </div>
  );
}

// Temporary page. Replace it with the real page when it's ready.
function Soon({ title }) {
  return (
    <main className="dashboard">
      <h1>{title}</h1>
      <p>This page is not built yet.</p>
    </main>
  );
}

function FacultyDashboard() {
  return (
    <main className="dashboard-page">
      <h1>Faculty Dashboard</h1>
      <p>Welcome to RoomReserve!</p>
      <p>You are logged in as faculty.</p>
    </main>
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

          {/* Every page gets the navbar and sidebar from Layout */}
          <Route element={<Layout />}>
            <Route path="/userRoom" element={<UserRoom />} />
            <Route path="/reservation" element={<Reservation title="Make a reservation" />} />
            <Route path="/my-reservations" element={<UserReservations />} />
            <Route path="/history" element={<Soon title="History" />} />
            <Route path="/profile" element={<Soon title="Profile" />} />
            <Route path="/help" element={<Soon title="Help" />} />
            <Route path="/settings" element={<Soon title="Settings" />} />

            <Route path="/AdminDash" element={<AdminDash />} />
            <Route path="/admin-analytics" element={<AdminAnalytics />} />
            <Route path="/manage-reservations" element={<ManageReservation />} />
            <Route path="/room-control" element={<RoomControl />} />
            <Route path="/user-control" element={<UserControl />} />
          </Route>

          <Route path="/faculty-dashboard" element={<FacultyDashboard />} />

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;