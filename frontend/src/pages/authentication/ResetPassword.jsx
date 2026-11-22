import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import AuthHero, { Alert, PasswordField, Submit } from "./AuthHero.jsx";
import { resetPassword } from "@/services/authService.js";
import "./auth.css";

function requestNewLink() {
  return <Link to="/forgot-password">Request a new reset link</Link>;
}

function messageFor(error) {
  if (error.status === 401) return "Your session has expired. Please sign in again.";
  if (error.status === 403) return error.data?.message || "You do not have permission to reset this password.";
  if (error.status === 404) return "The requested reset link was not found.";
  if (error.status === 409) return "This reset link can no longer be used.";
  return error.data?.message || error.message || "Unable to reset your password. Please try again.";
}

export default function ResetPassword() {
  const [error, setError] = useState("");
  const [invalidToken, setInvalidToken] = useState(false);
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const token = new URLSearchParams(useLocation().search).get("token")?.trim();

  if (!token) {
    return (
      <AuthHero title="Reset your password" subtitle="This reset link is incomplete." switchText="Need a new link?" switchTo="/forgot-password" switchLabel="Request one">
        <Alert type="error">A reset token is required.</Alert>
      </AuthHero>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setInvalidToken(false);
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("newPassword"));

    if (newPassword !== String(form.get("confirmPassword"))) {
      setError("Passwords do not match.");
      return;
    }

    setSaving(true);
    try {
      await resetPassword(token, newPassword);
      setSuccess(true);
    } catch (requestError) {
      const text = requestError.data?.message || "";
      if (
        requestError.status === 404 ||
        requestError.status === 409 ||
        (requestError.status === 400 && /invalid, expired, or has already been used/i.test(text))
      ) {
        setInvalidToken(true);
      } else {
        setError(messageFor(requestError));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthHero title="Choose a new password" subtitle="Your new password must be at least 8 characters long." switchText="Back to" switchTo="/login" switchLabel="Sign in" hideSwitch={success}>
      {success ? (
        <>
          <Alert type="success">Your password has been reset successfully.</Alert>
          <Link to="/login" className="auth-submit auth-login-button">
            <span>Sign in</span><span className="auth-arrow">→</span>
          </Link>
        </>
      ) : invalidToken ? (
        <Alert type="error">This reset link is invalid, expired, or has already been used. {requestNewLink()}</Alert>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          <PasswordField label="New password" id="newPassword" autoComplete="new-password" minLength="8" required />
          <PasswordField label="Confirm new password" id="confirmPassword" autoComplete="new-password" minLength="8" required />
          <Alert type="error">{error}</Alert>
          <Submit loading={saving}>{saving ? "Resetting…" : "Reset password"}</Submit>
        </form>
      )}
    </AuthHero>
  );
}
