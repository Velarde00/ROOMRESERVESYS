import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/Authcontext.jsx";
import AuthHero, { Field, PasswordField, Alert, Submit } from "./AuthHero.jsx";
import "./auth.css";
import API_URL from "@/config/api.js";

const LOGIN_API_URL = `${API_URL}/auth/login`;
const HOME = {
  student: "/userRoom",
  faculty: "/faculty-dashboard",
  admin: "/AdminDash",
};
const saved = () => { try { return localStorage.getItem("roomly_email") || ""; } catch { return ""; } };

export default function Login() {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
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
    verification === "success"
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
      const res = await fetch(LOGIN_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password: String(fd.get("password")), remember }),
      });
      const data = await res.json().catch(() => null);

      if (!data) return setError(`Unexpected server response (HTTP ${res.status}). Check the backend terminal.`);
      if (!res.ok) return setError(data.message || `Login failed (HTTP ${res.status}).`);

      const role = String(data.user?.role || "").toLowerCase();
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
      navigate(HOME[role]);
    } catch {
      setError("Cannot connect to the server. Check that the backend is running.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthHero title="Welcome back" subtitle="Sign in with your school account." switchText="Don't have an account?" switchTo="/register" switchLabel="Create an account">
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field label="Email" id="email" type="email" placeholder="name@school.edu" autoComplete="username" defaultValue={email} required />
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
  );
}
