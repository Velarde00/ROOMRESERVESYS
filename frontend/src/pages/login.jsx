import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

const API_URL = "http://192.168.1.29:5000/api/auth/login";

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
    <main className="login-page">
      <section className="login-card">
        <header className="login-header">
          <div className="school-icon" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="32"
              height="32"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 10 12 4l10 6-10 6-10-6Z" />
              <path d="M6 12.5V17c3.5 2.8 8.5 2.8 12 0v-4.5" />
              <path d="M22 10v6" />
            </svg>
          </div>

          <h1>Room Reserve</h1>
          <p>Campus Room Reservation Portal</p>
        </header>

        <div className="login-content">
          <div className="welcome-section">
            <h2>Welcome Back</h2>
            <p className="login-description">
              Sign in to access your campus room reservations.
            </p>
          </div>

          <form onSubmit={handleSubmit}>
            <fieldset className="role-fieldset">
              <legend>Select Account Type</legend>

              <div className="role-options">
                {["student", "faculty", "admin"].map((accountRole) => (
                  <button
                    key={accountRole}
                    type="button"
                    className={`role-option ${
                      role === accountRole ? "active" : ""
                    }`}
                    onClick={() => setRole(accountRole)}
                    aria-pressed={role === accountRole}
                  >
                    <span className="role-name">
                      {accountRole.charAt(0).toUpperCase() +
                        accountRole.slice(1)}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="form-group">
              <label htmlFor="email">School Email Address</label>
              <input
                className="form-input"
                id="email"
                name="email"
                type="email"
                placeholder="Enter your school email"
                autoComplete="username"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                className="form-input"
                id="password"
                name="password"
                type="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
            </div>

            {error && (
              <p role="alert" className="login-error">
                {error}
              </p>
            )}

            <button
              className="primary-button login-button"
              type="submit"
              disabled={loading}
            >
              {loading ? "Signing In..." : "Sign In"}
            </button>
          </form>

          <div className="register-section">
            <p>
              Don't have an account?{" "}
              <Link to="/register">Create an account</Link>
            </p>
          </div>

          <p className="login-footer">
            Campus Room Reservation and Management System
          </p>
        </div>
      </section>
    </main>
  );
}

export default Login;