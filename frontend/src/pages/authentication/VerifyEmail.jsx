import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import "./auth.css";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const status = params.get("verification") || params.get("status");
  const email = params.get("email") || "";
  const isSuccess = status === "success" && Boolean(email);

  useEffect(() => {
    if (!isSuccess) return;
    const event = { type: "EMAIL_VERIFIED", timestamp: Date.now(), email };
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
    <main className="auth-verification-page">
      <section className={`auth-verification-card ${isSuccess ? "" : "is-error"}`} role="status">
        <span className="auth-verification-icon" aria-hidden="true">{isSuccess ? "✓" : "!"}</span>
        <h1>{isSuccess ? "Email has been verified." : "Verification failed"}</h1>
        {!isSuccess && <p>This link is invalid, expired, or has already been used.</p>}
      </section>
    </main>
  );
}
