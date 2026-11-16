import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "@/context/useAuth.js";

function LoadingScreen() {
  return <div>Loading...</div>;
}

function homeFor(role) {
  if (role === "admin") return "/AdminDash";
  if (role === "faculty") return "/faculty-dashboard";
  return "/userRoom";
}

export function ProtectedRoute({ role }) {
  const { user, role: userRole, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (role === "admin" && userRole !== "admin") return <Navigate to={homeFor(userRole)} replace />;
  if (role === "user" && userRole === "admin") return <Navigate to={homeFor(userRole)} replace />;
  if (role === "faculty" && userRole !== "faculty") return <Navigate to={homeFor(userRole)} replace />;
  return <Outlet />;
}

export function AdminRoute() {
  return <ProtectedRoute role="admin" />;
}

export function UserRoute() {
  return <ProtectedRoute role="user" />;
}

export function FacultyRoute() {
  return <ProtectedRoute role="faculty" />;
}
