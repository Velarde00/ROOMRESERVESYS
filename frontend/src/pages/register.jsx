
import { Link } from "react-router-dom";

function Register() {
  function handleSubmit(event) {
    event.preventDefault();

    // Account creation will be connected to the backend later.
    console.log("Registration form submitted");
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <header className="login-header">
          <h1>Campus RoomReserve</h1>
          <p>Campus Room Reservation Portal</p>
        </header>

        <div className="login-content">
          <h2>Create your account</h2>
          <p className="login-description">
            Register to access campus rooms and manage your reservations.
          </p>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="fullName">Full Name</label>
              <input
                className="form-input"
                id="fullName"
                name="fullName"
                type="text"
                placeholder="Enter your full name"
                autoComplete="name"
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
                <option value="faculty">Professor / Faculty</option>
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
              <small className="field-hint">
                Use at least 8 characters.
              </small>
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

            <button
              className="primary-button login-button"
              type="submit"
            >
              Create Account
            </button>
          </form>

          <p className="register-prompt">
            Already have an account?{" "}
            <Link to="/login">Sign in</Link>
          </p>
        </div>
      </section>
    </main>
  );
}

export default Register;