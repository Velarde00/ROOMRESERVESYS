import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/context/useAuth.js";
import { getCurrentUser } from "@/services/authService.js";
import "./VerificationBanner.css";

export default function VerificationBanner() {
  const { user, role, setUser } = useAuth();
  const location = useLocation();
  const [dismissed, setDismissed] = useState(false);
  const [notice, setNotice] = useState("");
  const lastStatus = useRef(String(user?.verification_status || "PENDING").toUpperCase());
  const setUserRef = useRef(setUser);
  useEffect(() => {
    setUserRef.current = setUser;
  }, [setUser]);

  const canonicalRole = String(role || "").toLowerCase().replace(/[-\s]/g, "_");
  useEffect(() => {
    if (canonicalRole !== "student" || !user?.userId) return undefined;
    let active = true;
    let loading = false;
    const refreshStatus = async () => {
      if (loading) return;
      loading = true;
      try {
        const data = await getCurrentUser();
        if (!active || !data?.user) return;
        const nextStatus = String(
          data.user.verification_status ||
          data.user.verificationStatus ||
          data.user.institutional_status ||
          data.user.institutionalStatus ||
          (data.user.is_verified === true ? "APPROVED" : "PENDING"),
        ).toUpperCase();
        const previousStatus = lastStatus.current;
        if (previousStatus !== nextStatus) {
          lastStatus.current = nextStatus;
          setUserRef.current((current) => ({ ...current, ...data.user }));
          if (["APPROVED", "REJECTED"].includes(nextStatus)) {
            setDismissed(false);
            const message = nextStatus === "APPROVED"
              ? "Your COR verification was approved. You can now reserve rooms."
              : "Your COR verification was rejected. Review the admin feedback and upload a corrected COR.";
            setNotice(message);
            if ("Notification" in window && Notification.permission === "granted") {
              new Notification("RoomReserve verification update", { body: message });
            }
          }
        }
      } catch (error) {
        console.error("Unable to refresh verification status:", error);
      } finally {
        loading = false;
      }
    };
    const timeoutId = setTimeout(() => void refreshStatus(), 0);
    const intervalId = setInterval(() => void refreshStatus(), 15000);
    return () => {
      active = false;
      clearTimeout(timeoutId);
      clearInterval(intervalId);
    };
  }, [canonicalRole, user?.userId]);

  useEffect(() => {
    if (!notice) return undefined;
    const timeoutId = setTimeout(() => setNotice(""), 8000);
    return () => clearTimeout(timeoutId);
  }, [notice]);

  if (canonicalRole !== "student") return null;

  const status = (user?.verification_status || user?.verificationStatus || "PENDING").toUpperCase();

  if (notice) {
    const approved = status === "APPROVED";
    return (
      <aside className={`verification-banner ${approved ? "banner-approved" : "banner-rejected"}`} role="status" aria-live="polite">
        <div className="verification-banner-content">
          <strong>{notice}</strong>
        </div>
        {status === "REJECTED" && <Link to="/onboarding/upload-cor" className="banner-btn primary">Review COR</Link>}
        <button type="button" className="banner-btn dismiss" onClick={() => setNotice("")} aria-label="Dismiss status update">✕</button>
      </aside>
    );
  }

  if (status === "APPROVED" || dismissed || location.pathname === "/onboarding/upload-cor") {
    return null;
  }

  const isRejected = status === "REJECTED";

  return (
    <aside
      className={`verification-banner ${isRejected ? "banner-rejected" : "banner-pending"}`}
      role="alert"
    >
      <div className="verification-banner-content">
        <span className="verification-banner-icon" aria-hidden="true">
          {isRejected ? "⚠️" : "📋"}
        </span>
        <div className="verification-banner-text">
          <strong>
            {isRejected
              ? "Institutional Verification Rejected"
              : "Institutional Verification Required"}
          </strong>
          <span>
            {isRejected
              ? "Your COR was rejected. Review the admin feedback and upload a corrected document."
              : "Please upload your Certificate of Registration (COR) below and wait for your college admin to approve or reject your verification."}
          </span>
        </div>
      </div>
      <div className="verification-banner-actions">
        <Link to="/onboarding/upload-cor" className="banner-btn primary">
          Upload COR / View status
        </Link>
        <button
          type="button"
          className="banner-btn dismiss"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss banner"
        >
          ✕
        </button>
      </div>
    </aside>
  );
}
