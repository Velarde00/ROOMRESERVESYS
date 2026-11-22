import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/useAuth.js";
import Modal from "@/components/Modal.jsx";
import { getCurrentSemester } from "@/services/semesterService.js";
import AuthHero, { Field, PasswordField, Alert, Submit } from "./AuthHero.jsx";
import "./auth.css";
import { loginUser } from "@/services/authService.js";

const HOME = {
  student: "/userRoom",
  faculty: "/faculty-dashboard",
  admin: "/AdminDash",
  super_admin: "/super-admin",
};
const saved = () => { try { return localStorage.getItem("roomly_email") || ""; } catch { return ""; } };
const returnPath = (location) => {
  const from = location.state?.from;
  return typeof from === "string" && from.startsWith("/") && !from.startsWith("//") ? from : "";
};
// Only honour a saved "from" path when it belongs to the signed-in role, so
// e.g. a college admin is never dropped onto a super-admin URL.
const returnPathForRole = (location, role) => {
  const target = returnPath(location);
  if (!target) return "";
  const isSuperPath = target === "/super-admin" || target.startsWith("/super-admin/");
  const isAdminPath =
    target === "/AdminDash" ||
    target.startsWith("/AdminDash/") ||
    target.startsWith("/admin/") ||
    ["/admin-analytics", "/user-control", "/room-control", "/manage-reservations"].includes(target);
  if (role === "super_admin") return isAdminPath ? "" : target;
  if (role === "admin") return isSuperPath ? "" : target;
  return isSuperPath || isAdminPath ? "" : target;
};

export default function Login() {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [rolloverSemester, setRolloverSemester] = useState(null);
  const [email] = useState(saved); // prefilled when "Remember me" was used
  const location = useLocation();
  const navigate = useNavigate();
  const { login } = useAuth();
  const verification = new URLSearchParams(location.search).get("verification");
  const verificationError =
    verification === "error"
      ? "This verification link is invalid, expired, or already used."
      : "";
  const verificationSuccess =
    verification === "success" || new URLSearchParams(location.search).get("emailVerified") === "1"
      ? "Email verified successfully. You can now log in."
      : "";

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email")).trim();
    const remember = fd.get("remember") === "on";
    setLoading(true);

    try {
      const data = await loginUser(email, String(fd.get("password")), remember);

      const role = String(data.user?.role || data.user?.role_name || "").toLowerCase().replace(/[-\s]/g, "_");
      if (!role) return setError("Login response did not include account information.");
      if (!HOME[role]) return setError("This account type is not supported yet.");

      try {
        remember
          ? localStorage.setItem("roomly_email", email)
          : localStorage.removeItem("roomly_email");
      } catch (storageError) {
        console.warn("Unable to save the remembered email:", storageError);
      }
      login(data.user);
      const rawStatus = data.user?.verification_status ??
        data.user?.verificationStatus ??
        data.user?.institutionalStatus ??
        data.user?.institutional_status;
      const verificationStatus = String(
        rawStatus ?? (data.user?.is_verified === true || data.user?.isVerified === true
          ? "APPROVED"
          : "PENDING"),
      ).toUpperCase();
      if (role === "student") {
        try {
          const response = await getCurrentSemester();
          const semester = response?.semester || response?.current_semester || response;
          const semesterKey = semester?.semester_id ??
            [semester?.academic_year, semester?.semester_name].filter(Boolean).join(" - ");
          if (semesterKey) {
            const userKey = data.user.userId ?? data.user.user_id ?? email.toLowerCase();
            const storageKey = `roomreserve_last_semester_${userKey}`;
            let previousSemester;
            try {
              previousSemester = localStorage.getItem(storageKey);
              localStorage.setItem(storageKey, String(semesterKey));
            } catch (storageError) {
              console.warn("Unable to save the current semester:", storageError);
            }
            if (previousSemester && previousSemester !== String(semesterKey)) {
              setRolloverSemester(semester);
              return;
            }
          }
        } catch (semesterError) {
          console.error("Unable to check the current semester:", semesterError);
        }
      }
      const needsInstitutionalApproval =
        ["student", "faculty"].includes(role) &&
        (data.requiresVerification === true || verificationStatus !== "APPROVED");
      const redirectTo = returnPathForRole(location, role);
      navigate(
        redirectTo || (needsInstitutionalApproval ? "/onboarding/upload-cor" : HOME[role]),
        { replace: true },
      );
    } catch (requestError) {
      setError(requestError.data?.message || requestError.message || "Cannot connect to the server. Check that the backend is running.");
    } finally {
      setLoading(false);
    }
  }

  const continueToUpload = () => {
    setRolloverSemester(null);
    navigate("/onboarding/upload-cor", { replace: true });
  };
  const semesterName = rolloverSemester
    ? [rolloverSemester.academic_year, rolloverSemester.semester_name].filter(Boolean).join(" - ")
    : "";

  return (
    <>
      <AuthHero title="Welcome back" subtitle="Sign in with your school account." switchText="Don't have an account?" switchTo="/register" switchLabel="Create an account">
        <form className="auth-form" onSubmit={handleSubmit}>
          <Field label="Email" id="email" type="email" placeholder="name@school.edu" autoComplete="username" defaultValue={new URLSearchParams(location.search).get("email") || email} required />
          <PasswordField label="Password" id="password" placeholder="••••••••" autoComplete="current-password" required />

          <div className="auth-meta">
            <label className="auth-check"><input type="checkbox" name="remember" defaultChecked={Boolean(email)} /> Remember me</label>
            <Link to="/forgot-password">Forgot password?</Link>
          </div>

          <Alert type="error">{error || verificationError}</Alert>
          <Alert type="success">{success || verificationSuccess}</Alert>
          <Submit loading={loading}>{loading ? "Signing in…" : "Sign in"}</Submit>
        </form>
      </AuthHero>
      <Modal
        open={Boolean(rolloverSemester)}
        title="New academic semester"
        onClose={continueToUpload}
      >
        <p>
          A new academic semester ({semesterName || "current semester"}) has started. Please upload your new COR to continue booking rooms.
        </p>
        <div className="modal-actions">
          <button type="button" className="auth-submit" onClick={continueToUpload}>
            Upload new COR
          </button>
        </div>
      </Modal>
    </>
  );
}
