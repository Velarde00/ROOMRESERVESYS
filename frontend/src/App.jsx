import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./pages/login";
import Register from "./pages/register";
import "./pages/auth.css";
import UserLayout from "./components/UserLayout"; // adjust the path to where NavBar.jsx lives
import UserDashboard from "./user/userDashboard";
import UserRoom from "./user/userRoom";
import UserReservation from "./user/userReservation";
import UserHistory from "./user/userHistory";
import UserReservations from "./user/userReservations";
import AdminDashboard from "./admin/admindashboard";
import AdminRoom from "./admin/managerooms";
import AdminReservation from "./admin/managereversations";
import AdminUsermanage from "./admin/manageusers";
import { DemoDataProvider } from "./context/DemoDataContext";

function App() {
  return (
    <BrowserRouter>
      <DemoDataProvider>
        <div className="app">
          <Routes>
            <Route path="/" element={<Navigate to="/login" replace />} />

            {/* Pages without the navbar/sidebar */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            {/* User pages: NavBar + SideBar come from UserLayout */}
            <Route element={<UserLayout />}>
              <Route path="/userDash" element={<UserDashboard />} />
              <Route path="/userRoom" element={<UserRoom />} />
              <Route path="/userReserve" element={<UserReservation />} />
              <Route path="/userMyReservation" element={<UserReservations />} />
              <Route path="/userHistory" element={<UserHistory />} />
            </Route>

            {/* Admin pages use the same responsive shell with admin navigation. */}
            <Route element={<UserLayout isAdmin />}>
              <Route path="/adminDash" element={<AdminDashboard />} />
              <Route path="/adminRooms" element={<AdminRoom />} />
              <Route path="/adminReservations" element={<AdminReservation />} />
              <Route path="/adminUsers" element={<AdminUsermanage />} />
            </Route>
          </Routes>
        </div>
      </DemoDataProvider>
    </BrowserRouter>
  );
}

export default App;