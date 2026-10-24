import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/Authcontext.jsx";
import AuthHero from "./AuthHero.jsx";
import "./auth.css";

const API_URL = "http://192.168.1.29:5000/api/auth/login";

const ROLES = [
  {
    id: "student",
    title: "Student",
    desc: "Request rooms & track status",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
        <path d="M6 12v5c3 3 9 3 12 0v-5" />
      </svg>
    ),
  },
  {
    id: "faculty",
    title: "Faculty",
    desc: "Book for classes & meetings",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      </svg>
    ),
  },
  {
    id: "admin",
    title: "Administrator",
    desc: "Review requests & manage rooms",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
];

function Login() {
  const [role, setRole] = useState("student");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const { login } = useAuth();

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (role === "admin") {
      setError("Admin login is not available yet.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") || "").trim();
    const password = String(formData.get("password") || "");

    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    try {
      console.log("Login API:", API_URL);

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          email,
          password,
        }),
      });

      const responseText = await response.text();
      console.log("Login response status:", response.status);

      let data;
      try {
        data = JSON.parse(responseText);
      } catch {
        console.error("Server returned a non-JSON response.");
        setError(
          `Unexpected server response (HTTP ${response.status}). Check the backend terminal.`
        );
        return;
      }

      if (!response.ok) {
        setError(
          data.message || `Login failed (HTTP ${response.status}).`
        );
        return;
      }

      if (!data.user || !data.user.role) {
        console.error("Login response is missing user information.");
        setError(
          "Login response did not include account information. Check your backend login controller."
        );
        return;
      }

      const returnedRole = String(data.user.role).toLowerCase();

      if (returnedRole !== role) {
        setError(
          "Your selected account type does not match your account."
        );
        return;
      }

      // Save the user and update AuthContext.
      login(data.user);

      // Redirect according to the authenticated user's role.
      if (returnedRole === "student") {
        navigate("/student-dashboard");
      } else if (returnedRole === "faculty") {
        navigate("/faculty-dashboard");
      } else {
        setError("This account type is not supported yet.");
      }
    } catch (err) {
      console.error("Login request failed:", err);
      setError(
        "Cannot connect to the server. Check that the backend is running and that the API URL is correct."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <AuthHero />

      <section className="auth-main">
        <div className="auth-form-card">
          <header className="auth-header">
            <h2>Welcome back</h2>
            <p className="auth-subtitle">Sign in with your school account.</p>
          </header>

          <div className="auth-role-group">
            {ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`auth-role-card ${role === r.id ? "active" : ""}`}
                onClick={() => setRole(r.id)}
                aria-pressed={role === r.id}
              >
                <div className="auth-role-icon">{r.icon}</div>
                <div className="auth-role-info">
                  <span className="auth-role-title">{r.title}</span>
                  <span className="auth-role-desc">{r.desc}</span>
                </div>
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="auth-form">
            <div className="auth-field">
              <label htmlFor="email">Email</label>
              <input
                className="auth-input"
                id="email"
                name="email"
                type="email"
                placeholder="demo@school.edu"
                autoComplete="username"
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="password">Password</label>
              <input
                className="auth-input"
                id="password"
                name="password"
                type="password"
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
            </div>

            {error && (
              <p role="alert" className="auth-alert auth-alert-error">
                {error}
              </p>
            )}

            <button
              className="auth-submit-btn"
              type="submit"
              disabled={loading}
            >
              <span>{loading ? "Signing in..." : "Sign in"}</span>
              <span className="btn-arrow">→</span>
            </button>
          </form>

          <p className="auth-demo-hint">Demo mode — pick a role to explore.</p>

          <p className="auth-switch-link">
            Don't have an account?{" "}
            <Link to="/register">Create an account</Link>
          </p>
        </div>
      </section>
    </main>
  );
}

export default Login;