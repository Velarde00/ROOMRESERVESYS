import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./pages/login";
import Register from "./pages/register";
import "./App.css";

function StudentDashboard() {
  return (
    <main className="dashboard-page">
      <h1>Student Dashboard</h1>
      <p>Welcome to RoomReserve!</p>
      <p>You are logged in as a student.</p>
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
          <Route
            path="/"
            element={<Navigate to="/login" replace />}
          />

          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Temporary dashboard pages for testing */}
          <Route
            path="/student-dashboard"
            element={<StudentDashboard />}
          />

          <Route
            path="/faculty-dashboard"
            element={<FacultyDashboard />}
          />

          {/* Redirect unknown URLs to login */}
          <Route
            path="*"
            element={<Navigate to="/login" replace />}
          />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;