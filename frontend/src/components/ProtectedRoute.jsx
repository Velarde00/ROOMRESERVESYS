import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/context/useAuth.js";

function LoadingScreen() {
  return <div>Loading...</div>;
}

function homeFor(role) {
  if (role === "admin") return "/AdminDash";
  if (role === "faculty") return "/faculty-dashboard";
  if (role === "super_admin") return "/super-admin";
  return "/userRoom";
}

export function ProtectedRoute({ role }) {
  const { user, role: userRole, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (role === "admin" && userRole !== "admin") return <Navigate to={homeFor(userRole)} replace />;
  if (role === "user" && userRole === "admin") return <Navigate to={homeFor(userRole)} replace />;
  if (role === "faculty" && userRole !== "faculty") return <Navigate to={homeFor(userRole)} replace />;
  if (location.pathname === "/onboarding/upload-cor" && userRole !== "student") {
    return <Navigate to={homeFor(userRole)} replace />;
  }
  const bookingPaths = ["/userRoom", "/reservation", "/my-reservations"];
  const verificationStatus = String(
    user.verification_status ??
    user.verificationStatus ??
    user.institutionalStatus ??
    user.institutional_status ??
    (user.is_verified === true || user.isVerified === true ? "APPROVED" : "PENDING"),
  ).toUpperCase();
  if (
    location.pathname === "/verification" &&
    userRole === "student" &&
    verificationStatus !== "APPROVED"
  ) {
    return <Navigate to="/onboarding/upload-cor" replace />;
  }
  if (
    role === "user" &&
    userRole === "student" &&
    bookingPaths.includes(location.pathname) &&
    verificationStatus !== "APPROVED"
  ) {
    return <Navigate to="/onboarding/upload-cor" replace />;
  }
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

export function SuperAdminRoute() {
  return <ProtectedRoute role="super_admin" />;
}
