
import { useState } from "react";
import AuthHero, {
  Field,
  PasswordField,
  Alert,
  Submit,
} from "./AuthHero.jsx";
import "./auth.css";
import API_URL from "@/config/api.js";

const REGISTER_API_URL = `${API_URL}/auth/register`;

export default function Register() {
  const [f, setF] = useState({
    email: "",
    schoolId: "",
  });

  const [accountType, setAccountType] = useState("STUDENT");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [submittedCredentials, setSubmittedCredentials] = useState(null);
  const [resendMessage, setResendMessage] = useState("");
  const [resendLoading, setResendLoading] = useState(false);

  const on = (k) => (e) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    const form = e.currentTarget;
    const v = Object.fromEntries(new FormData(form));
    const t = (k) => String(v[k] ?? "").trim();

    if (v.password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (v.password !== v.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(REGISTER_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          firstName: t("firstName"),
          middleName: t("middleName"),
          lastName: t("lastName"),
          email: t("email"),
          schoolId: t("schoolId"),
          password: v.password,
          role: accountType,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data.message || `Registration failed (HTTP ${res.status}).`
        );
      }

      setSuccess(
        data.message ||
          "Verification email sent. It may take several minutes to arrive."
      );
      setSubmittedCredentials({
        email: t("email"),
        password: v.password,
      });

      form.reset();
      setF({ email: "", schoolId: "" });
      setAccountType("STUDENT");
    } catch (err) {
      setError(
        err.name === "TypeError"
          ? "Cannot connect to the server. Check that the backend is running and CORS is allowed."
          : err.message
      );
    } finally {
      setLoading(false);
    }

  }

  async function resendVerification() {
    if (!submittedCredentials) return;

    setResendLoading(true);
    setSuccess("");
    setError("");
    setResendMessage("");

    try {
      const response = await fetch(
        `${API_URL}/auth/resend-verification`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(submittedCredentials),
        },
      );
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || "Unable to resend verification email.");
      }

      setResendMessage(data.message);
    } catch (err) {
      setResendMessage(err.message);
    } finally {
      setResendLoading(false);
    }
  }

  return (
    <AuthHero
      title="Create account"
      subtitle="Register to access campus room reservations."
      switchText="Already have an account?"
      switchTo="/login"
      switchLabel="Sign in"
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        {/* Account type selector */}
        <div
          className="account-selector"
          role="group"
          aria-labelledby="account-selector-label"
        >
          <span className="account-selector-label" id="account-selector-label">
            Create account as
          </span>

          <div className="account-options">
            <button
              type="button"
              className={`account-option ${
                accountType === "STUDENT" ? "active" : ""
              }`}
              onClick={() => setAccountType("STUDENT")}
              aria-pressed={accountType === "STUDENT"}
              disabled={loading}
            >
              Student
            </button>

            <button
              type="button"
              className={`account-option ${
                accountType === "FACULTY" ? "active" : ""
              }`}
              onClick={() => setAccountType("FACULTY")}
              aria-pressed={accountType === "FACULTY"}
              disabled={loading}
            >
              Faculty
            </button>
          </div>
        </div>

        <div className="auth-row">
          <Field
            label="First name"
            id="firstName"
            placeholder="First name"
            autoComplete="given-name"
            required
          />

          <Field
            label="Last name"
            id="lastName"
            placeholder="Last name"
            autoComplete="family-name"
            required
          />
        </div>

        <Field
          label="Middle name (optional)"
          id="middleName"
          placeholder="Middle name"
          autoComplete="additional-name"
        />

        <Field
          label="School email"
          id="email"
          type="email"
          placeholder="name@school.edu"
          autoComplete="email"
          value={f.email}
          onChange={on("email")}
          required
        />

        <Field
          label="School / User ID"
          id="schoolId"
          placeholder="Enter your school ID"
          autoComplete="off"
          value={f.schoolId}
          onChange={on("schoolId")}
          required
        />

        <div className="auth-row">
          <PasswordField
            label="Password"
            id="password"
            placeholder="Min. 8 characters"
            autoComplete="new-password"
            minLength={8}
            required
          />

          <PasswordField
            label="Confirm password"
            id="confirmPassword"
            placeholder="Repeat password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </div>

        <Alert type="error">{error}</Alert>
        <Alert type="success">{success}</Alert>
        {submittedCredentials && (
          <button
            type="button"
            className="auth-resend"
            onClick={resendVerification}
            disabled={resendLoading}
          >
            {resendLoading ? "Sending…" : "Resend verification email"}
          </button>
        )}
        <Alert type="success">{resendMessage}</Alert>

        <Submit loading={loading}>
          {loading ? "Creating account…" : "Create account"}
        </Submit>
      </form>
    </AuthHero>
  );
}
