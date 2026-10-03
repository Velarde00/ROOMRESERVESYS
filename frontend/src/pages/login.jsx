
import { Link } from "react-router-dom";

function Login() {
  function handleSubmit(event) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);

    const email = formData.get("email");
    const password = formData.get("password");
    const role = formData.get("role");

    // Connect these values to the backend authentication API later.
    console.log("Login submitted:", {
      email,
      role,
      passwordProvided: Boolean(password),
    });
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <header className="login-header">
          <h1>Campus RoomReserve</h1>
          <p>Campus Room Reservation Portal</p>
        </header>

        <div className="login-content">
          <h2>Welcome Back</h2>
          <p className="login-description">
            Sign in to access your campus room reservations.
          </p>

          <form onSubmit={handleSubmit}>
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
                <option value="admin">Administrator</option>
              </select>
            </div>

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

          <p className="register-prompt">
            Don't have an account?{" "}
            <Link to="/register">Create an account</Link>
          </p>
        </div>
      </section>
    </main>
  );
}

export default Login;