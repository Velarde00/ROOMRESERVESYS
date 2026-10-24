import { useState } from "react";
import { Link } from "react-router-dom";
import AuthHero from "./AuthHero.jsx";
import "./auth.css";

const API_BASE_URL = "http://192.168.1.29:5000";
const API_URL = `${API_BASE_URL}/api/auth/register`;

const REGISTER_ROLES = [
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
];

function Register() {
  const [role, setRole] = useState("student");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    const form = event.currentTarget;
    const formData = new FormData(form);

    const firstName = String(formData.get("firstName") || "").trim();
    const middleName = String(formData.get("middleName") || "").trim();
    const lastName = String(formData.get("lastName") || "").trim();
    const email = String(formData.get("email") || "").trim();
    const roleValue = String(formData.get("role") || role).toUpperCase();
    const password = String(formData.get("password") || "");
    const confirmPassword = String(
      formData.get("confirmPassword") || ""
    );

    if (!firstName || !lastName || !email || !password) {
      setError("Please complete all required fields.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      console.log("Registration started.");
      console.log("Frontend address:", window.location.origin);
      console.log("Registration API:", API_URL);

      console.log("Testing backend connection...");
      const connectionResponse = await fetch(API_BASE_URL, {
        method: "GET",
        cache: "no-store",
      });

      if (!connectionResponse.ok) {
        throw new Error(
          `Backend connection test returned HTTP ${connectionResponse.status}.`
        );
      }

      console.log("Backend connection test succeeded.");
      console.log("Sending registration request...");

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          firstName,
          middleName,
          lastName,
          email,
          password,
          role: roleValue,
        }),
      });

      const data = await response.json().catch(() => ({}));

      console.log("Registration HTTP status:", response.status);
      console.log("Registration response:", data);

      if (!response.ok) {
        throw new Error(
          data.message ||
            `Registration failed with HTTP status ${response.status}.`
        );
      }

      setSuccess(
        data.message ||
          "Registration successful! Please check your email for verification."
      );

      form.reset();
    } catch (err) {
      console.error("Registration error:", err);

      if (err.name === "TypeError") {
        setError(
          "The browser could not complete the connection. Check the backend terminal for a CORS error. If the backend shows no request, check the browser connection and network."
        );
      } else if (err.name === "AbortError") {
        setError("The request was interrupted. Please try again.");
      } else {
        setError(err.message || "Registration failed. Please try again.");
      }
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
            <h2>Create account</h2>
            <p className="auth-subtitle">Register to access campus room reservations.</p>
          </header>

          <div className="auth-role-group">
            {REGISTER_ROLES.map((r) => (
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
            <input type="hidden" name="role" value={role} />

            <div className="auth-field-row">
              <div className="auth-field">
                <label htmlFor="firstName">First Name</label>
                <input
                  className="auth-input"
                  id="firstName"
                  name="firstName"
                  type="text"
                  placeholder="First name"
                  autoComplete="given-name"
                  required
                />
              </div>

              <div className="auth-field">
                <label htmlFor="lastName">Last Name</label>
                <input
                  className="auth-input"
                  id="lastName"
                  name="lastName"
                  type="text"
                  placeholder="Last name"
                  autoComplete="family-name"
                  required
                />
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="middleName">Middle Name (Optional)</label>
              <input
                className="auth-input"
                id="middleName"
                name="middleName"
                type="text"
                placeholder="Middle name"
                autoComplete="additional-name"
              />
            </div>

            <div className="auth-field">
              <label htmlFor="email">School Email Address</label>
              <input
                className="auth-input"
                id="email"
                name="email"
                type="email"
                placeholder="name@school.edu"
                autoComplete="email"
                required
              />
            </div>

            <div className="auth-field-row">
              <div className="auth-field">
                <label htmlFor="password">Password</label>
                <input
                  className="auth-input"
                  id="password"
                  name="password"
                  type="password"
                  placeholder="At least 8 chars"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>

              <div className="auth-field">
                <label htmlFor="confirmPassword">Confirm Password</label>
                <input
                  className="auth-input"
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>
            </div>

            {error && (
              <p className="auth-alert auth-alert-error" role="alert">
                {error}
              </p>
            )}

            {success && (
              <p className="auth-alert auth-alert-success" role="status">
                {success}
              </p>
            )}

            <button
              className="auth-submit-btn"
              type="submit"
              disabled={loading}
            >
              <span>{loading ? "Creating Account..." : "Create Account"}</span>
              <span className="btn-arrow">→</span>
            </button>
          </form>

          <p className="auth-switch-link">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </section>
    </main>
  );
}

export default Register;
