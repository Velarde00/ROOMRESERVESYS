
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./pages/login";
import Register from "./pages/register";
import "./App.css";
import UserDashboard from "./user/user-dashboard";
import UserRoom from "./user/user-rooms";
import UserReservation from "./user/userReservation";
import UserHistory from "./user/userHistory";
import AdminDashboard from "./admin/admindashboard";


function App() {
  return (
    <BrowserRouter>
      <div className="app">
        <Routes>
          <Route
            path="/"
            element={<Navigate to="/login" replace />}
          />

          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/userDash" element={<UserDashboard/>} />
          <Route path="/userRoom" element={<UserRoom/>} />
          <Route path="/userReserve" element={<UserReservation/>} />
          <Route path="/userHistory" element={<UserHistory/>} />
          <Route path="/adminDash" element={<AdminDashboard/>} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;