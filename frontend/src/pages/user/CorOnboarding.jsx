import { Fragment, useEffect, useRef, useState } from "react";
import {
  getVerificationOverview,
  listDocuments,
  uploadDocument,
} from "@/services/verificationService.js";
import { apiErrorMessage } from "@/services/api.js";
import PageHeading from "@/components/PageHeading.jsx";
import "./account.css";

const ALLOWED_TYPES = ["image/jpeg", "image/png"];
const MAX_SIZE = 5 * 1024 * 1024;
const requestError = (error) =>
  error.data?.message || error.data?.error || apiErrorMessage(error);

function ProcessSteps({ active, approved = false }) {
  const steps = ["Email verified", "COR photo", "Admin approval"];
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
  const [overview, setOverview] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await getVerificationOverview();
        if (!active) return;
        const id = data.user?.institutionalVerificationId ?? data.user?.verificationId;
        const result = id ? await listDocuments(id) : { documents: [] };
        if (active) {
          setOverview(data);
          setDocuments(Array.isArray(result.documents) ? result.documents : []);
        }
      } catch (loadError) {
        if (active) setError(requestError(loadError));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, []);

  const user = overview?.user || {};
  const verificationId = user.institutionalVerificationId ?? user.verificationId;
  const rawStatus = String(user.institutionalStatus || "PENDING").toUpperCase();
  const status = rawStatus === "PENDING"
    ? documents.length ? "PENDING_REVIEW" : "PENDING_UPLOAD"
    : rawStatus;
  const semester = overview?.semester || {};
  const semesterName = [semester.academic_year, semester.semester_name].filter(Boolean).join(" - ") ||
    user.semester || "Current Semester";
  const rejectionReason = user.institutionalRemarks ||
    "Your College Admin did not include a reason. Please upload a corrected COR for review.";
  const canUpload = ["PENDING_UPLOAD", "REJECTED"].includes(status) &&
    Boolean(verificationId);
  const showSubmitted = submitted || status === "PENDING_REVIEW";
  const approved = status === "APPROVED";

  const selectFile = (fileList) => {
    const selected = Array.from(fileList || []);
    setError("");
    if (selected.length > 1) {
      setError("Select one COR file at a time.");
      return;
    }
    const file = selected[0];
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      setSelectedFile(null);
      setError("Take a photo in JPG or PNG format.");
      return;
    }
    if (file.size > MAX_SIZE) {
      setSelectedFile(null);
      setError("Your COR file must be 5 MB or smaller.");
      return;
    }
    setSelectedFile(file);
  };

  const submitCor = async () => {
    if (!selectedFile || !canUpload || uploading) return;
    setUploading(true);
    setError("");
    try {
      const result = await uploadDocument(verificationId, selectedFile);
      if (result.document) {
        setDocuments((current) => [...current, { ...result.document, size: selectedFile.size }]);
      }
      setSelectedFile(null);
      setSubmitted(true);
    } catch (uploadError) {
      setError(requestError(uploadError));
    } finally {
      setUploading(false);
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
        <p className="cor-onboarding-eyebrow">Student onboarding</p>
        <PageHeading icon="document">Certificate of Registration</PageHeading>
        <p className="cor-onboarding-alert" role="alert">{error || "Unable to load your verification details."}</p>
      </>,
    );
  }
  if (approved || showSubmitted) {
    return card(
      <>
        <ProcessSteps active={3} approved={approved} />
        <div className="cor-onboarding-result" role="status">
          <span className="cor-onboarding-check" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6" /></svg>
          </span>
          <PageHeading icon="document">{approved ? "COR approved" : "COR submitted"}</PageHeading>
          <p>{approved
            ? `Your COR for ${semesterName} has been approved.`
            : "Your COR has been submitted. Please wait for the admin's approval."}</p>
        </div>
      </>,
    );
  }

  return card(
    <>
      <ProcessSteps active={2} />
      <div className="cor-onboarding-heading">
        <span className="cor-onboarding-document-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M6 3h8l4 4v14H6z" />
            <path d="M14 3v5h5M9 13h6M9 17h6" />
          </svg>
        </span>
        <div>
          <PageHeading icon="document">Upload your COR</PageHeading>
          <p className="cor-onboarding-muted">
            Take a clear photo of your Certificate of Registration for {semesterName}.
          </p>
        </div>
      </div>

      {status === "REJECTED" && (
        <div className="cor-onboarding-alert" role="alert">
          <strong>Your COR needs an update.</strong> {rejectionReason}
        </div>
      )}
      {error && <p className="cor-onboarding-alert" role="alert">{error}</p>}

      <input
        ref={inputRef}
        id="cor-onboarding-file"
        className="cor-onboarding-file-input"
        type="file"
        accept="image/jpeg,image/png"
        capture="environment"
        disabled={!canUpload || uploading}
        onChange={(event) => {
          selectFile(event.target.files);
          event.target.value = "";
        }}
      />
      <div className="cor-onboarding-camera-card">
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
          {selectedFile ? "Retake photo" : "Take a photo of your COR"}
        </button>
        <p className="cor-onboarding-photo-note">
          Use your camera to capture a clear image. JPG or PNG, up to 5 MB.
        </p>
        {selectedFile && (
          <p className="cor-onboarding-selected">
            {selectedFile.name} · {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
          </p>
        )}
      </div>
      <button
        type="button"
        className="cor-onboarding-submit"
        disabled={!selectedFile || uploading}
        onClick={() => void submitCor()}
      >
        {uploading ? "Submitting COR…" : "Submit COR"}
      </button>
    </>,
  );
}
