import { useState } from "react";
import AuthHero, { Alert, Field, Submit } from "./AuthHero.jsx";
import { forgotPassword } from "@/services/authService.js";
import "./auth.css";

const SUCCESS_MESSAGE =
  "If an account is associated with this email, a password reset link has been sent.";

export default function ForgotPassword() {
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSending(true);

    try {
      const email = String(new FormData(event.currentTarget).get("email")).trim();
      await forgotPassword(email);
      setSent(true);
    } catch (requestError) {
      if (requestError.status) {
        setSent(true);
      } else {
        setError("Unable to send the reset request. Please try again.");
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <AuthHero title="Reset your password" subtitle="Enter your email and we will send a reset link." switchText="Remembered your password?" switchTo="/login" switchLabel="Sign in">
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field label="Email" id="email" type="email" placeholder="name@school.edu" autoComplete="email" required />
        <Alert type="error">{error}</Alert>
        <Alert type="success">{sent ? SUCCESS_MESSAGE : ""}</Alert>
        <Submit loading={sending}>{sending ? "Sending…" : "Send reset link"}</Submit>
      </form>
    </AuthHero>
  );
}
