import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AuthHero, { Alert } from "./AuthHero.jsx";
import "./auth.css";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const status = params.get("status") ||
    (params.get("verification") === "error" ? "error" : "success");
  const isSuccess = status === "success" || params.get("emailVerified") === "1";
  const email = params.get("email") || "";

  useEffect(() => {
    if (!isSuccess) return;
    const event = { type: "EMAIL_VERIFIED", timestamp: Date.now(), email: email || undefined };
    if ("BroadcastChannel" in window) {
      const channel = new BroadcastChannel("roomreserve_auth");
      channel.postMessage(event);
      channel.close();
    }
    try {
      localStorage.setItem("roomreserve_auth", JSON.stringify(event));
    } catch (storageError) {
      console.warn("Unable to publish email verification event:", storageError);
    }
  }, [email, isSuccess]);

  return (
    <AuthHero
      title={isSuccess ? "Email verified" : "Verification failed"}
      subtitle={
        isSuccess
          ? "Your institutional account email has been confirmed."
          : "We could not verify your email address."
      }
      switchText="Need to log in?"
      switchTo="/login"
      switchLabel="Sign in"
    >
      <div className="auth-confirmation-box">
        <div
          className="auth-success-badge"
          style={!isSuccess ? { background: "#fee2e2", color: "#991b1b", boxShadow: "0 0 0 6px rgba(239, 68, 68, 0.15)" } : {}}
          aria-hidden="true"
        >
          {isSuccess ? "✓" : "✕"}
        </div>

        {isSuccess ? (
          <>
            <p className="auth-confirmation-desc" style={{ fontWeight: 600, color: "#166534" }}>
              Email has been verified! You may close this tab and return to your registration page.
            </p>
            <div className="auth-credentials-card" style={{ background: "#f0fdf4", borderColor: "#bbf7d0" }}>
              <p style={{ margin: "4px 0", color: "#166534", fontWeight: 600 }}>
                Your registration tab will continue to login.
              </p>
              <p style={{ margin: "4px 0", color: "#475569", fontSize: "12.5px" }}>
                If it is closed, you can proceed to login below.
              </p>
            </div>
          </>
        ) : (
          <>
            <Alert type="error">
              This verification link is invalid, expired, or has already been used.
            </Alert>
            <p className="auth-confirmation-desc">
              Please sign in to request a fresh verification link if your account is not yet confirmed.
            </p>
          </>
        )}

        <Link
          to={email ? `/login?email=${encodeURIComponent(email)}` : "/login"}
          className="auth-link-button"
        >
          Proceed to Login
        </Link>
      </div>
    </AuthHero>
  );
}
