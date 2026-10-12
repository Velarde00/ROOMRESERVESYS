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
import AdminDashboard from "./admin/admindashboard";

function App() {
  return (
    <BrowserRouter>
      <div className="app">
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />

          {/* Pages without the navbar/sidebar */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/adminDash" element={<AdminDashboard />} />

          {/* User pages: NavBar + SideBar come from UserLayout */}
          <Route element={<UserLayout />}>
            <Route path="/userDash" element={<UserDashboard />} />
            <Route path="/userRoom" element={<UserRoom />} />
            <Route path="/userReserve" element={<UserReservation />} />
            {/* Placeholder: swap in your My Reservations component when it's ready */}
            <Route
              path="/userMyReservation"
              element={<h2>My Reservations (coming soon)</h2>}
            />
            <Route path="/userHistory" element={<UserHistory />} />
          </Route>
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;