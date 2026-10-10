
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

function Login() {
  const [role, setRole] = useState("student");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (role === "admin") {
      setError("Admin login is not available yet.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    const email = formData.get("email");
    const password = formData.get("password");

    setLoading(true);

    try {
      const response = await fetch(
        "http://localhost:5000/api/auth/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            email,
            password,
          }),
        }
      );

      // Read the response as text first so HTML responses
      // do not cause a JSON parsing error.
      const responseText = await response.text();

      console.log("Login response status:", response.status);
      console.log("Login response content:", responseText);

      let data;

      try {
        data = JSON.parse(responseText);
      } catch {
        console.error(
          "The server returned a response that is not JSON."
        );

        setError(
          "The server returned an unexpected response. Check the browser Console."
        );
        return;
      }

      // Handle unsuccessful login responses.
      if (!response.ok) {
        setError(data.message || "Login failed. Please try again.");
        return;
      }

      // Confirm that the account matches the selected role.
      if (
        !data.user ||
        !data.user.role ||
        data.user.role.toLowerCase() !== role
      ) {
        setError(
          "Your selected account type does not match your account."
        );
        return;
      }

      // Save user information for frontend convenience.
      sessionStorage.setItem("user", JSON.stringify(data.user));

      // Redirect to the appropriate dashboard.
      if (role === "student") {
        navigate("/student-dashboard");
      } else if (role === "faculty") {
        navigate("/faculty-dashboard");
      }
    } catch (err) {
      console.error("Login request failed:", err);

      setError(
        "Cannot connect to the server. Check your backend and browser Console."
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
