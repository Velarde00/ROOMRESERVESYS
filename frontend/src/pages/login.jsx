
import { useState } from "react";
import { Link, Navigate, useNavigate} from "react-router-dom";
import "./auth.css";

function Login() {
  const [role, setRole] = useState("student");
  const navigate = useNavigate();

  function handleSubmit(event) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);

    const email = formData.get("email");
    const password = formData.get("password");

    // Backend authentication will be added later.
    // Never log the user's password.
    console.log("Login form submitted:", {
      email,
      role,
    });

    if(role == "student"){
      navigate("/userDash");
    }else{
      navigate("/adminDash");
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
                <button
                  type="button"
                  className={`role-option ${
                    role === "student" ? "active" : ""
                  }`}
                  onClick={() => setRole("student")}
                  aria-pressed={role === "student"}
                >
                  <span className="role-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 24 24"
                      width="25"
                      height="25"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
                    </svg>
                  </span>

                  <span className="role-name">Student</span>

                  <span className="role-description">
                  </span>
                </button>

                <button
                  type="button"
                  className={`role-option ${
                    role === "faculty" ? "active" : ""
                  }`}
                  onClick={() => setRole("faculty")}
                  aria-pressed={role === "faculty"}
                >
                  <span className="role-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 24 24"
                      width="25"
                      height="25"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m2 9 10-5 10 5-10 5L2 9Z" />
                      <path d="M6 11v5c3.5 3 8.5 3 12 0v-5" />
                      <path d="M22 9v6" />
                    </svg>
                  </span>

                  <span className="role-name">Faculty</span>

                  <span className="role-description">
                  </span>
                </button>

                <button
                  type="button"
                  className={`role-option ${
                    role === "admin" ? "active" : ""
                  }`}
                  onClick={() => setRole("admin")}
                  aria-pressed={role === "admin"}
                >
                  <span className="role-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 24 24"
                      width="25"
                      height="25"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                  </span>

                  <span className="role-name">Admin</span>

                  <span className="role-description">
                  </span>
                </button>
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

            <button
              className="primary-button login-button"
              type="submit"
            >
              Sign In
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