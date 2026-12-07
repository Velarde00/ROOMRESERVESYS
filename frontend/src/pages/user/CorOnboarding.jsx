import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { apiErrorMessage } from "@/services/api.js";
import { useAuth } from "@/context/useAuth.js";
import PageHeading from "@/components/PageHeading.jsx";
import "./account.css";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 5 * 1024 * 1024;
const requestError = (error) =>
  error.data?.message || error.data?.error || apiErrorMessage(error);

async function loadCurrentVerification() {
  const data = await api("/institutional-verifications/me");
  const verification =
    data.verification ?? data.currentVerification ?? data.institutionalVerification ?? data;
  const sourceUser = data.user || {};
  const uploadedDocuments = data.documents ?? verification.documents ?? [];

  return {
    ...data,
    user: {
      ...sourceUser,
      ...verification,
      institutionalStatus:
        verification.status ??
        verification.institutionalStatus ??
        verification.institutional_status ??
        verification.verification_status ??
        sourceUser.institutionalStatus ??
        sourceUser.institutional_status ??
        sourceUser.verificationStatus ??
        sourceUser.verification_status ??
        "PENDING",
    },
    documents: Array.isArray(uploadedDocuments)
      ? uploadedDocuments.map((document) => ({
          ...document,
          document_id: document.document_id ?? document.documentId,
          file_name: document.file_name ?? document.fileName,
          uploaded_at: document.uploaded_at ?? document.uploadedAt,
        }))
      : [],
  };
}

function ProcessSteps({ active, approved = false, faculty = false }) {
  const steps = ["Email verified", faculty ? "Certificate of Employment" : "COR photo", "Admin approval"];
  return (
    <div className="cor-onboarding-process" aria-label="COR approval process">
      {steps.map((label, index) => {
        const complete = index + 1 < active || (approved && index + 1 === active);
        const current = !approved && index + 1 === active;
        return (
          <Fragment key={label}>
            <div className={`cor-onboarding-process-step${complete ? " is-complete" : current ? " is-active" : ""}`}>
              <span className="cor-onboarding-step-circle">
                {complete ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
                ) : index + 1}
              </span>
              <span>{label}</span>
            </div>
            {index < steps.length - 1 && (
              <svg className="cor-onboarding-process-arrow" viewBox="0 0 96 24" aria-hidden="true">
                <path d="M2 12h90m-7-7 7 7-7 7" />
              </svg>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

export default function CorOnboarding() {
  const inputRef = useRef(null);
  const approvalRedirected = useRef(false);
  const { user: sessionUser, login: updateSession, logout } = useAuth();
  const navigate = useNavigate();
  const sessionStatus = String(
    sessionUser?.verificationStatus ??
      sessionUser?.institutionalStatus ??
      (sessionUser?.isVerified === true ? "APPROVED" : "PENDING"),
  ).toUpperCase();
  const wasUnapproved = useRef(
    sessionUser?.requiresVerification === true || sessionStatus !== "APPROVED",
  );
  const [overview, setOverview] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const loadVerification = useCallback(async (preserveDocuments = false) => {
    try {
      const data = await loadCurrentVerification();
      setOverview(data);
      const currentDocuments = Array.isArray(data.documents) ? data.documents : [];
      setDocuments((current) =>
        preserveDocuments && currentDocuments.length === 0 ? current : currentDocuments,
      );
      setError("");

      const verificationStatus = String(data.user.institutionalStatus).toUpperCase();
      if (verificationStatus !== "APPROVED") wasUnapproved.current = true;
      const role = String(
        data.user.role || data.user.role_name || sessionUser?.role || sessionUser?.role_name || "",
      ).toLowerCase();
      if (
        verificationStatus === "APPROVED" &&
        wasUnapproved.current &&
        ["student", "faculty"].includes(role) &&
        !approvalRedirected.current
      ) {
        approvalRedirected.current = true;
        wasUnapproved.current = false;
        updateSession({
          ...sessionUser,
          ...data.user,
          role: data.user.role || sessionUser?.role || role,
          institutionalStatus: "APPROVED",
          verificationStatus: "APPROVED",
          isVerified: true,
          requiresVerification: false,
        });
        navigate(role === "faculty" ? "/faculty-dashboard" : "/userRoom", {
          replace: true,
          state: {
            successToast: "Institutional verification approved. Room booking is now available.",
          },
        });
      }
    } catch (loadError) {
      setError(requestError(loadError));
    } finally {
      setLoading(false);
    }
  }, [navigate, sessionUser, updateSession]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => void loadVerification(), 0);
    return () => window.clearTimeout(timeoutId);
  }, [loadVerification]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setLightboxOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [lightboxOpen]);

  const user = overview?.user || {};
  const isFaculty = String(
    user.role || user.role_name || sessionUser?.role || sessionUser?.role_name || "",
  ).toUpperCase() === "FACULTY";
  const documentLabel = isFaculty ? "Certificate of Employment" : "COR";
  const rawStatus = String(user.institutionalStatus || "PENDING").toUpperCase();
  const status = rawStatus === "PENDING"
    ? documents.length ? "PENDING_REVIEW" : "PENDING_UPLOAD"
    : rawStatus;
  const semester = overview?.semester || {};
  const semesterName = [semester.academic_year, semester.semester_name].filter(Boolean).join(" - ") ||
    user.semester || "Current Semester";
  const canUpload = ["PENDING_UPLOAD", "PENDING_REVIEW", "REJECTED"].includes(status) &&
    Boolean(user.institutionalVerificationId ?? user.verificationId ?? user.verification_id);
  const showWaiting = status === "PENDING_REVIEW";
  const approved = status === "APPROVED";

  useEffect(() => {
    if (status !== "PENDING_REVIEW") return undefined;
    const intervalId = window.setInterval(() => {
      void loadVerification(true);
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, [status, loadVerification]);

  const selectFile = (fileList) => {
    const selected = Array.from(fileList || []);
    setError("");
    if (selected.length > 1) {
      setError("Capture one image at a time.");
      return;
    }
    const file = selected[0];
    if (!file) return;
    const validType = ALLOWED_TYPES.includes(file.type) ||
      /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!validType) {
      setError("Use a JPG, PNG, or WEBP image.");
      return;
    }
    if (file.size > MAX_SIZE) {
      setError(
        `${file.name} exceeds the 5 MB limit.`,
      );
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const removeSelectedFile = () => {
    setSelectedFile(null);
    setPreviewUrl("");
  };

  const submitCor = async () => {
    if (!selectedFile || !canUpload || uploading) return;
    setUploading(true);
    setError("");
    try {
      const body = new FormData();
      body.append("document", selectedFile);
      const result = await api("/institutional-verifications/current/documents", {
        method: "POST",
        body,
      });
      const uploaded = result?.document || result?.documents?.[0] || {
        file_name: selectedFile.name,
        uploaded_at: new Date().toISOString(),
        size: selectedFile.size,
      };
      setOverview((current) => current && ({
        ...current,
        user: { ...current.user, institutionalStatus: "PENDING", institutionalRemarks: null },
      }));
      setDocuments((current) => [...current, {
        ...uploaded,
        document_id: uploaded.document_id ?? uploaded.documentId,
        file_name: uploaded.file_name ?? uploaded.fileName ?? selectedFile.name,
        uploaded_at: uploaded.uploaded_at ?? uploaded.uploadedAt ?? new Date().toISOString(),
        size: selectedFile.size,
      }]);
      removeSelectedFile();
      await loadVerification(true);
    } catch (uploadError) {
      setError(requestError(uploadError));
    } finally {
      setUploading(false);
    }
  };

  const goToDashboard = () => {
    const targetRole = String(
      overview?.user?.role || overview?.user?.role_name || sessionUser?.role || sessionUser?.role_name || "",
    ).toLowerCase();
    updateSession({
      ...sessionUser,
      ...(overview?.user || {}),
      role: overview?.user?.role || sessionUser?.role || targetRole,
      institutionalStatus: "APPROVED",
      verificationStatus: "APPROVED",
      isVerified: true,
      requiresVerification: false,
    });
    navigate(targetRole === "faculty" ? "/faculty-dashboard" : "/userRoom", { replace: true });
  };

  const backToLogin = async () => {
    try {
      await logout();
    } catch (logoutError) {
      setError(requestError(logoutError));
    } finally {
      navigate("/login", { replace: true });
    }
  };

  const card = (content) => (
    <main className="cor-onboarding-page">
      <section className="cor-onboarding-card">
        <header className="cor-onboarding-topbar">
          <div className="cor-onboarding-brand">
            <span className="cor-onboarding-brand-mark" aria-hidden="true">R</span>
            <span>RoomReserve</span>
          </div>
        </header>
        <div className="cor-onboarding-content">{content}</div>
      </section>
    </main>
  );

  if (loading) {
    return card(<p className="cor-onboarding-muted" role="status">Loading your COR status…</p>);
  }
  if (!overview) {
    return card(
      <>
        <p className="cor-onboarding-eyebrow">Institutional verification</p>
        <PageHeading icon="document">{documentLabel}</PageHeading>
        <p className="cor-onboarding-alert" role="alert">{error || "Unable to load your verification details."}</p>
      </>,
    );
  }
  if (status === "REJECTED") {
    return card(
      <div
        className="cor-onboarding-result"
        role="alert"
        style={{
          minHeight: 320,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          textAlign: "center",
        }}
      >
        <h2 style={{ width: "100%", margin: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, textAlign: "center" }}>
          <span aria-hidden="true" style={{ color: "#dc2626", fontSize: "1.2em", fontWeight: 700, lineHeight: 1 }}>
            ×
          </span>
          <span>
            Verification <span style={{ color: "#dc2626" }}>Rejected</span>
          </span>
        </h2>
        <p>Please check your email for details about your institutional verification.</p>
        <button type="button" className="cor-onboarding-submit" onClick={() => void backToLogin()}>
          Back to Login
        </button>
      </div>,
    );
  }
  if (approved || showWaiting) {
    return card(
      <>
        <ProcessSteps active={3} approved={approved} faculty={isFaculty} />
        <div className="cor-onboarding-result" role="status">
          <span className="cor-onboarding-check" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6" /></svg>
          </span>
          <PageHeading icon="document">
            {approved
              ? (isFaculty ? "Certificate of Employment approved" : "COR approved")
              : "Submitted — Awaiting College Admin Approval"}
          </PageHeading>
          <p>{approved
            ? `Your ${documentLabel} for ${semesterName} has been approved.`
            : "Your document has been submitted. Please wait for College Admin approval."}</p>
          {error && <p className="cor-onboarding-alert" role="alert">{error}</p>}
          {documents.length > 0 && (
            <ul className="cor-onboarding-documents">
              {documents.map((document, index) => (
                <li key={document.document_id || `${document.file_name}-${index}`}>
                  <strong>{document.file_name || "Uploaded document"}</strong>
                  <small>
                    {" · "}
                    {document.uploaded_at && Number.isFinite(new Date(document.uploaded_at).getTime())
                      ? new Date(document.uploaded_at).toLocaleString()
                      : "Upload time unavailable"}
                  </small>
                </li>
              ))}
            </ul>
          )}
          {approved ? (
            <button type="button" className="cor-onboarding-submit" onClick={goToDashboard}>
              Go to Dashboard
            </button>
          ) : (
            <button type="button" className="cor-onboarding-submit" onClick={() => void backToLogin()}>
              Back to Login
            </button>
          )}
        </div>
      </>,
    );
  }

  return card(
    <>
      <ProcessSteps active={2} faculty={isFaculty} />
      <div className="cor-onboarding-heading">
        <span className="cor-onboarding-document-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M6 3h8l4 4v14H6z" />
            <path d="M14 3v5h5M9 13h6M9 17h6" />
          </svg>
        </span>
        <div>
          <PageHeading icon="document">{isFaculty ? "Submit Certificate of Employment" : "Upload your COR"}</PageHeading>
          <p className="cor-onboarding-muted">
            Take a clear photo of your {documentLabel} for {semesterName}.
          </p>
        </div>
      </div>

      {error && <p className="cor-onboarding-alert" role="alert">{error}</p>}

      <input
        ref={inputRef}
        id="cor-onboarding-file"
        className="cor-onboarding-file-input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        disabled={!canUpload || uploading}
        onChange={(event) => {
          selectFile(event.target.files);
          event.target.value = "";
        }}
      />
      <div className="cor-onboarding-camera-card">
        {!selectedFile ? (
          <>
            <button
              type="button"
              className="cor-onboarding-camera"
              disabled={!canUpload || uploading}
              onClick={() => inputRef.current?.click()}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h3l1.5-2h7L17 7h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
              Tap to capture
            </button>
            <p className="cor-onboarding-photo-note">
              Capture a clear image of your {documentLabel}. JPG, PNG, or WEBP, up to 5 MB.
            </p>
          </>
        ) : (
          <>
            <div style={{ position: "relative", display: "inline-block", maxWidth: "100%" }}>
              <button
                type="button"
                aria-label="Open full-size image preview"
                onClick={() => setLightboxOpen(true)}
                style={{ display: "block", padding: 0, border: 0, background: "transparent", cursor: "zoom-in" }}
              >
                <img
                  src={previewUrl}
                  alt={`Preview of ${selectedFile.name}`}
                  style={{ display: "block", maxWidth: "100%", maxHeight: 240, borderRadius: 8 }}
                />
              </button>
              <button
                type="button"
                aria-label="Remove captured image"
                onClick={(event) => {
                  event.stopPropagation();
                  removeSelectedFile();
                }}
                style={{
                  position: "absolute",
                  top: 8,
                  right: 8,
                  width: 32,
                  height: 32,
                  border: 0,
                  borderRadius: "50%",
                  background: "rgba(0, 0, 0, 0.72)",
                  color: "white",
                  fontSize: 22,
                  lineHeight: 1,
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            </div>
            <p className="cor-onboarding-selected">
              {selectedFile.name} · {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
            </p>
            <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
              <button
                type="button"
                className="cor-onboarding-camera"
                disabled={!canUpload || uploading}
                onClick={() => inputRef.current?.click()}
              >
                Retake
              </button>
              <button
                type="button"
                className="cor-onboarding-submit"
                disabled={!canUpload || uploading}
                onClick={() => void submitCor()}
              >
                {uploading ? "Submitting…" : "Submit"}
              </button>
            </div>
          </>
        )}
      </div>
      {lightboxOpen && previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full-size image preview"
          onClick={() => setLightboxOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            display: "grid",
            placeItems: "center",
            padding: 24,
            background: "rgba(0, 0, 0, 0.82)",
          }}
        >
          <button
            type="button"
            aria-label="Close image preview"
            onClick={() => setLightboxOpen(false)}
            style={{
              position: "absolute",
              top: 16,
              right: 16,
              width: 40,
              height: 40,
              border: 0,
              borderRadius: "50%",
              background: "white",
              color: "#111",
              fontSize: 26,
              cursor: "pointer",
            }}
          >
            ×
          </button>
          <img
            src={previewUrl}
            alt={`Full-size preview of ${selectedFile?.name || "captured image"}`}
            onClick={(event) => event.stopPropagation()}
            style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
          />
        </div>
      )}
    </>,
  );
}
