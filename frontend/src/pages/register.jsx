
import { useState } from "react";
import { Link } from "react-router-dom";

function Register() {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    const form = event.currentTarget;
    const formData = new FormData(form);

    const firstName = formData.get("firstName").trim();
    const middleName = formData.get("middleName").trim();
    const lastName = formData.get("lastName").trim();
    const email = formData.get("email").trim();
    const role = formData.get("role").toUpperCase();
    const password = formData.get("password");
    const confirmPassword = formData.get("confirmPassword");

    // 1. Validate that the passwords match.
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    // 2. Prevent duplicate submissions.
    setLoading(true);

    try {
      // 3. Send registration data to the backend.
      const response = await fetch(
        "http://localhost:5000/api/auth/register",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            firstName,
            middleName,
            lastName,
            email,
            password,
            role,
          }),
        }
      );

      // 4. Read the backend response.
      const data = await response.json();

      // 5. Show more information if the backend returns an error.
      if (!response.ok) {
        console.error("Backend response:", data);

        throw new Error(
          [
            data.message || "Registration failed.",
            data.debug,
            data.code ? `Error code: ${data.code}` : "",
          ]
            .filter(Boolean)
            .join(" — ")
        );
      }

      // 6. Show the result returned by the backend.
      setSuccess(
        data.message ||
          "Registration submitted! Please check your email for verification."
      );

      // 7. Clear the form only after successful registration.
      form.reset();
    } catch (err) {
      console.error("Registration error:", err);

      setError(
        err.message ||
          "Unable to connect to the server. Please try again."
      );
    } finally {
      // 8. Allow another submission.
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

          <h1>Campus Room Reserve</h1>
          <p>Campus Room Reservation Portal</p>
        </header>

        <div className="login-content">
          <div className="welcome-section">
            <h2>Create an Account</h2>
            <p className="login-description">
              Register to access campus room reservations.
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
              <label htmlFor="email">
                School Email Address
              </label>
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
              <p
                className="form-message error-message"
                role="alert"
              >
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
              disabled={loading}
            >
              {loading
                ? "Creating Account..."
                : "Create Account"}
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
