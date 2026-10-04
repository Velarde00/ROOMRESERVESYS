
import { useState } from "react";
import { Link } from "react-router-dom";

function Register() {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    const formData = new FormData(event.currentTarget);

    const firstName = formData.get("firstName").trim();
    const middleName = formData.get("middleName").trim();
    const lastName = formData.get("lastName").trim();
    const email = formData.get("email").trim();
    const role = formData.get("role");
    const password = formData.get("password");
    const confirmPassword = formData.get("confirmPassword");

    // Check whether the passwords match.
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    // Create the complete name.
    const fullName = [firstName, middleName, lastName]
      .filter((name) => name !== "")
      .join(" ");

    // Frontend demonstration only.
    // Connect this form to your backend API later.
    console.log("Registration details:", {
      firstName,
      middleName,
      lastName,
      fullName,
      email,
      role,
    });

    setSuccess(
      "Registration form validated! Backend connection is still needed."
    );

    event.currentTarget.reset();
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

          <h1>Campus RoomReserve</h1>
          <p>Campus Room Reservation Portal</p>
        </header>

        <div className="login-content">
          <div className="welcome-section">
            <h2>Create an Account</h2>
            <p className="login-description">
              Register to access campus room reservations
              and booking requests.
            </p>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="firstName">First Name</label>
              <input
                className="form-input"
                id="firstName"
                name="firstName"
                type="text"
                placeholder="Enter your first name"
                autoComplete="given-name"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="middleName">
                Middle Name (Optional)
              </label>
              <input
                className="form-input"
                id="middleName"
                name="middleName"
                type="text"
                placeholder="Enter your middle name"
                autoComplete="additional-name"
              />
            </div>

            <div className="form-group">
              <label htmlFor="lastName">Last Name</label>
              <input
                className="form-input"
                id="lastName"
                name="lastName"
                type="text"
                placeholder="Enter your last name"
                autoComplete="family-name"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="email">School Email Address</label>
              <input
                className="form-input"
                id="email"
                name="email"
                type="email"
                placeholder="Enter your school email"
                autoComplete="email"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="role">Account Type</label>
              <select
                className="form-input"
                id="role"
                name="role"
                defaultValue="student"
                required
              >
                <option value="student">Student</option>
                <option value="faculty">Faculty</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                className="form-input"
                id="password"
                name="password"
                type="password"
                placeholder="Create a password"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="confirmPassword">
                Confirm Password
              </label>
              <input
                className="form-input"
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                placeholder="Re-enter your password"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </div>

            {error && (
              <p className="form-message error-message" role="alert">
                {error}
              </p>
            )}

            {success && (
              <p
                className="form-message success-message"
                role="status"
              >
                {success}
              </p>
            )}

            <button
              className="primary-button login-button"
              type="submit"
            >
              Create Account
            </button>
          </form>

          <div className="register-section">
            <p>
              Already have an account?{" "}
              <Link to="/login">Sign in</Link>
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

export default Register;
