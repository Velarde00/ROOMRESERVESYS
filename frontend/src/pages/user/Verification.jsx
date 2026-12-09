import { useCallback, useEffect, useRef, useState } from "react";
import { Calendar, ClipboardCheck, FileText } from "lucide-react";
import {
  downloadDocument,
} from "@/services/verificationService.js";
import api, { apiErrorMessage } from "@/services/api.js";
import { useAuth } from "@/context/useAuth.js";
import PageHeading from "@/components/PageHeading.jsx";
import "./account.css";

const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_SIZE = 5 * 1024 * 1024;
const prettyStatus = {
  PENDING_UPLOAD: "Pending Upload",
  PENDING_REVIEW: "Under Admin Review",
  PENDING: "Pending",
  APPROVED: "Verified",
  REJECTED: "Rejected",
};
const statusClass = (status) => ({
  APPROVED: "is-confirmed",
  PENDING_UPLOAD: "is-pending",
  PENDING_REVIEW: "is-pending",
  PENDING: "is-pending",
  REJECTED: "is-cancelled",
})[status] || "";
const requestError = (error) =>
  error.data?.message || error.data?.error || apiErrorMessage(error);

async function loadCurrentVerification() {
  const data = await api("/institutional-verifications/me");
  const verification =
    data.verification ?? data.currentVerification ?? data.institutionalVerification ?? data;
  const sourceUser = data.user || {};
  const verificationId =
    verification.verification_id ??
    verification.verificationId ??
    verification.institutional_verification_id ??
    sourceUser.institutionalVerificationId ??
    sourceUser.institutional_verification_id ??
    sourceUser.verificationId ??
    sourceUser.verification_id;
  const status =
    verification.status ??
    verification.institutionalStatus ??
    verification.institutional_status ??
    verification.verification_status ??
    sourceUser.institutionalStatus ??
    sourceUser.institutional_status ??
    sourceUser.verificationStatus ??
    sourceUser.verification_status ??
    "PENDING";

  return {
    ...data,
    semester: data.semester || {},
    user: {
      ...sourceUser,
      ...verification,
      institutionalVerificationId: verificationId,
      institutionalStatus: status,
      institutionalRemarks:
        verification.remarks ??
        verification.institutionalRemarks ??
        verification.institutional_remarks ??
        sourceUser.institutionalRemarks ??
        sourceUser.institutional_remarks,
    },
    documents: data.documents ?? verification.documents ?? [],
  };
}

function Step({ number, title, detail, state }) {
  return (
    <div className={`cor-step is-${state}`}>
      <span className="cor-step-number">{state === "complete" ? "✓" : number}</span>
      <span><strong>{title}</strong><small>{detail}</small></span>
    </div>
  );
}

export default function Verification() {
  const inputRef = useRef(null);
  const { user: sessionUser } = useAuth();
  const [overview, setOverview] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const refreshVerification = useCallback(async (showLoading = false) => {
    if (showLoading) setRefreshing(true);
    setError("");
    try {
      const data = await loadCurrentVerification();
      setOverview(data);
      setDocuments(Array.isArray(data.documents) ? data.documents : []);
    } catch (loadError) {
      setError(requestError(loadError));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await loadCurrentVerification();
        if (active) {
          setOverview(data);
          setDocuments(Array.isArray(data.documents) ? data.documents : []);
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
  const isFaculty = String(
    user.role || user.role_name || sessionUser?.role || sessionUser?.role_name || "",
  ).toUpperCase() === "FACULTY";
  const documentLabel = isFaculty ? "Certificate of Employment" : "COR";
  const verificationId = user.institutionalVerificationId ?? user.verificationId;
  const rawStatus = String(user.institutionalStatus || "PENDING").toUpperCase();
  const status = rawStatus === "PENDING"
    ? documents.length ? "PENDING_REVIEW" : "PENDING_UPLOAD"
    : rawStatus;
  const canUpload = ["PENDING_UPLOAD", "REJECTED"].includes(status) &&
    Boolean(verificationId);
  const semester = overview?.semester || {};
  const semesterName = [semester.academic_year, semester.semester_name].filter(Boolean).join(" - ") ||
    user.semester || "Current Semester";
  const rejectionReason = user.institutionalRemarks ||
    `Your College Admin did not include a reason. Please upload a corrected ${documentLabel} for review.`;
  const emailVerified = user.isEmailVerified ?? user.is_email_verified ?? true;

  const selectFile = (fileList) => {
    const selected = Array.from(fileList || []);
    setError("");
    setSuccess("");
    if (selected.length > 1) {
      setError(`Select one ${documentLabel} file at a time.`);
      return;
    }
    const file = selected[0];
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      setSelectedFile(null);
      setError("Only PDF, PNG, and JPEG files are allowed.");
      return;
    }
    if (file.size > MAX_SIZE) {
      setSelectedFile(null);
      setError(`Your ${documentLabel} file must be 5 MB or smaller.`);
      return;
    }
    setSelectedFile(file);
  };

  const submitCor = async () => {
    if (!selectedFile || !canUpload || uploading) return;
    setUploading(true);
    setError("");
    setSuccess("");
    try {
      const body = new FormData();
      body.append("document", selectedFile);
      await api("/institutional-verifications/current/documents", {
        method: "POST",
        body,
      });
      setSelectedFile(null);
      setSuccess(`${documentLabel} submitted! Please wait for College Admin approval.`);
      await refreshVerification();
    } catch (uploadError) {
      setError(requestError(uploadError));
    } finally {
      setUploading(false);
    }
  };

  const viewDocument = async (document) => {
    setError("");
    try {
      const blob = await downloadDocument(document.document_id);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = document.file_name || "cor-document";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setError(requestError(downloadError));
    }
  };

  if (loading) {
    return <main className="portal-page verification-page" role="status">Loading verification details…</main>;
  }
  if (!overview) {
    return (
      <main className="portal-page verification-page">
        
        <header className="portal-header">
          <div>          <p className="portal-eyebrow">Institutional Verification</p><PageHeading className="portal-title" icon="profile">Verification details</PageHeading></div>
        </header>
        <p className="portal-alert" role="alert">{error || "Unable to load your verification details."}</p>
      </main>
    );
  }

  const approvalStep = status === "APPROVED" ? "complete" : "waiting";
  const uploadStep = documents.length > 0 || ["APPROVED", "REJECTED"].includes(status)
    ? "complete"
    : "active";
  const adminStepLabel = status === "APPROVED" ? "Verified" :
    status === "REJECTED" ? "Rejected" :
      status === "PENDING_REVIEW" ? "Pending review" : "Awaiting upload";

  return (
    <main className="portal-page verification-page">
      
      <header className="portal-header">
        <div>
          <p className="portal-eyebrow">Institutional Verification</p>
          <PageHeading className="portal-title" icon="profile">Verification details</PageHeading>
        </div>
        <span className={`ui-status ${statusClass(status)}`}>{prettyStatus[status] || status}</span>
      </header>

      <section className="portal-card cor-stepper ui-surface" aria-label="Verification progress">
        
        <Step number="1" title="Email Verified" detail={emailVerified ? "Completed" : "Verify your school email"} state={emailVerified ? "complete" : "active"} />
        <span className="cor-step-line" aria-hidden="true" />
        <Step number="2" title={isFaculty ? "Certificate of Employment" : "COR Uploaded"} detail={documents.length ? `${documents.length} file${documents.length === 1 ? "" : "s"} submitted` : `Upload your current ${documentLabel}`} state={uploadStep} />
        <span className="cor-step-line" aria-hidden="true" />
        <Step number="3" title="Admin Approval" detail={adminStepLabel} state={approvalStep === "complete" ? "complete" : status === "REJECTED" ? "rejected" : "waiting"} />
      </section>

      {error && <p className="portal-alert" role="alert">{error}</p>}
      {success && <p className="portal-success" role="status">{success}</p>}

      <div className="cor-layout">
        <section className="portal-card cor-main-card ui-surface">
          
          <div className="portal-card-heading">
            <div>
              <p className="portal-eyebrow">Required document</p>
              <h2 className="heading-with-icon"><FileText className="lucide-icon" />{isFaculty ? "Certificate of Employment" : "Certificate of Registration"}</h2>
              <p className="portal-muted">Upload a clear {documentLabel} for {semesterName} to activate room reservations.</p>
            </div>
            <span className={`ui-status ${statusClass(status)}`}>{prettyStatus[status] || status}</span>
          </div>

          {status === "REJECTED" && (
            <div className="cor-rejection" role="alert">
              <strong>Your {documentLabel} needs an update</strong>
              <p>{rejectionReason}</p>
              <span>Review the feedback, then upload a corrected document below.</span>
            </div>
          )}
          {status === "APPROVED" && (
            <div className="cor-approved" role="status">
              <strong>Your {documentLabel} is verified for {semesterName}.</strong>
              <span>Your room reservation privileges are active.</span>
            </div>
          )}
          {status === "PENDING_REVIEW" && (
            <>
              <p className="cor-review-note"><span className="status-dot" /> Waiting for College Admin Approval.</p>
              <button type="button" className="portal-text-button" disabled={refreshing} onClick={() => void refreshVerification(true)}>
                {refreshing ? "Refreshing…" : "Refresh status"}
              </button>
            </>
          )}
          {status === "PENDING_UPLOAD" && (
            <p className="portal-muted">No {documentLabel} has been submitted for this semester yet. Choose a file to begin review.</p>
          )}

          <input
            ref={inputRef}
            className="cor-file-input"
            type="file"
            accept=".pdf,.png,.jpg,.jpeg"
            disabled={!canUpload || uploading}
            onChange={(event) => {
              selectFile(event.target.files);
              event.target.value = "";
            }}
          />
          {canUpload && (
            <>
              <div
                className={`cor-dropzone${dragging ? " is-dragging" : ""}`}
                onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  selectFile(event.dataTransfer.files);
                }}
              >
                <span className="cor-upload-mark" aria-hidden="true">↑</span>
                <strong>{status === "REJECTED" ? `Drop your corrected ${documentLabel} here` : `Drag and drop your ${documentLabel} here`}</strong>
                <span>PDF, PNG, JPEG · up to 5 MB</span>
                <button type="button" className="portal-button" disabled={uploading} onClick={() => inputRef.current?.click()}>
                  Choose file
                </button>
              </div>
              {selectedFile && (
                <div className="cor-selected-file">
                  <span className="cor-file-icon" aria-hidden="true">PDF</span>
                  <span><strong>{selectedFile.name}</strong><small>{(selectedFile.size / 1024 / 1024).toFixed(2)} MB · Ready to submit</small></span>
                  <button type="button" className="portal-text-button tone-red" disabled={uploading} onClick={() => setSelectedFile(null)}>Remove</button>
                </div>
              )}
              <button type="button" className="portal-button cor-submit" disabled={!selectedFile || uploading} onClick={() => void submitCor()}>
                {uploading ? "Submitting…" : status === "REJECTED" ? "Submit again" : "Submit"}
              </button>
            </>
          )}

          <div className="cor-documents">
            <div className="portal-card-heading">
              <h3>Uploaded {isFaculty ? "Faculty Documents" : "COR files"}</h3>
              <span className="portal-muted">{documents.length} file{documents.length === 1 ? "" : "s"}</span>
            </div>
            {documents.length ? (
              <ul className="cor-document-list">
                {documents.map((document) => (
                  <li key={document.document_id}>
                    <span className="cor-file-icon" aria-hidden="true">FILE</span>
                    <span className="cor-document-info">
                      <strong>{document.file_name}</strong>
                      <small>
                        {document.uploaded_at ? new Date(document.uploaded_at).toLocaleDateString() : "Date unavailable"}
                        {" · "}
                        {document.size == null ? "Size unavailable" : `${(document.size / 1024 / 1024).toFixed(2)} MB`}
                      </small>
                    </span>
                    <span className={`ui-status ${statusClass(status)}`}>{prettyStatus[status] || status}</span>
                    <button type="button" className="portal-text-button" onClick={() => void viewDocument(document)}>View / Download</button>
                  </li>
                ))}
              </ul>
            ) : status === "APPROVED" ? (
              <p className="portal-muted">Approval is recorded for this semester; no file metadata was returned.</p>
            ) : (
              <p className="portal-muted">No verification documents uploaded yet.</p>
            )}
          </div>
        </section>

        <aside className="cor-sidebar">
          <section className="portal-card ui-surface">
            
            <p className="portal-eyebrow heading-with-icon"><Calendar className="lucide-icon" />Current term</p>
            <h2>{semesterName}</h2>
            {semester.start_date && <p className="portal-muted">{semester.start_date} – {semester.end_date || "End date unavailable"}</p>}
            <div className="cor-semester-divider" />
            <p className="portal-muted">Your account is routed to {user.collegeName || user.college_name || "your college"} for {isFaculty ? "COE" : "COR"} review.</p>
          </section>
          <section className="portal-card ui-surface">
            
            <p className="portal-eyebrow heading-with-icon">
              <ClipboardCheck className="lucide-icon" />
              {isFaculty ? "Faculty document checklist" : "COR checklist"}
            </p>
            <h2>Before you upload</h2>
            <ul className="cor-checklist">
              <li>{isFaculty ? "Faculty name is clearly visible" : "Student name is clearly visible"}</li>
              <li>School ID is shown</li>
              {isFaculty ? (
                <li>Certificate of Employment is clear and current</li>
              ) : (
                <li>Enrolled subjects are readable</li>
              )}
              <li>Current semester or term is shown</li>
            </ul>
            <p className="portal-muted">Accepted formats: PDF, PNG, or JPEG. Maximum size: 5 MB.</p>
          </section>
        </aside>
      </div>
    </main>
  );
}
