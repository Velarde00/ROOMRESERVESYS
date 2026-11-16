import { useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/services/api.js";
import { deleteDocument, getVerificationOverview, listDocuments, uploadDocument } from "@/services/verificationService.js";
import "./account.css";

const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 5 * 1024 * 1024;
const messageFor = (error) => error.data?.message || error.data?.error || apiErrorMessage(error);
const fileSize = (size) => size == null ? "Size unavailable" : `${(size / 1024 / 1024).toFixed(size < 1024 * 1024 ? 0 : 1)} MB`;

export default function Verification() {
  const inputRef = useRef(null);
  const [overview, setOverview] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [uploads, setUploads] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const verificationId = overview?.user?.institutionalVerificationId ?? overview?.user?.verificationId;
  const status = String(overview?.user?.institutionalStatus || "NOT SUBMITTED").toUpperCase();
  const canUpload = status === "PENDING" && Boolean(verificationId);

  useEffect(() => {
    const load = async () => {
      try {
        const value = await getVerificationOverview();
        setOverview(value);
        const id = value.user?.institutionalVerificationId ?? value.user?.verificationId;
        if (id) {
          const data = await listDocuments(id);
          setDocuments(Array.isArray(data.documents) ? data.documents : []);
        }
      } catch (requestError) { setError(messageFor(requestError)); } finally { setLoading(false); }
    };
    void load();
  }, []);

  const updateUpload = (id, patch) => setUploads((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item));
  const upload = async (item) => {
    updateUpload(item.id, { status: "uploading", progress: 50, error: "" });
    try {
      const data = await uploadDocument(verificationId, item.file);
      setDocuments((current) => [...current, data.document]);
      setUploads((current) => current.filter((entry) => entry.id !== item.id));
    } catch (requestError) { updateUpload(item.id, { status: "failed", progress: 0, error: messageFor(requestError) }); }
  };
  const addFiles = (files) => {
    if (!canUpload) return setError(status !== "PENDING" ? "Documents can only be uploaded while verification is pending." : "The backend did not provide a verification ID for this account.");
    const entries = Array.from(files).map((file) => ({ id: `${file.name}-${file.lastModified}-${Math.random()}`, file, status: "queued", progress: 0, error: !ALLOWED_TYPES.includes(file.type) ? "Only PDF, JPEG, PNG, and WebP files are allowed." : file.size > MAX_SIZE ? "Each document must be 5 MB or smaller." : "" }));
    const invalid = entries.find((entry) => entry.error);
    if (invalid) return setError(invalid.error);
    setError(""); setUploads((current) => [...current, ...entries]); entries.forEach((entry) => { void upload(entry); });
  };
  const remove = async (documentId) => {
    if (!window.confirm("Remove this document?")) return;
    setError("");
    try { await deleteDocument(verificationId, documentId); setDocuments((current) => current.filter((document) => document.document_id !== documentId)); } catch (requestError) { setError(messageFor(requestError)); }
  };

  if (loading) return <main className="account-page">Loading verification details...</main>;
  if (!overview) return <main className="account-page"><p className="account-alert" role="alert">{error}</p></main>;
  const { user, semester } = overview;
  const next = status === "APPROVED" ? "Your institutional verification is approved." : status === "REJECTED" ? "Review the remarks below. Resubmission is not yet available through the backend." : "Your request is awaiting administrator review.";
  const disabledReason = status !== "PENDING" ? "Uploads are available only while verification is pending." : !verificationId ? "Document upload is unavailable because the verification ID is not included in the current-user response." : "";

  return <main className="account-page"><header><p className="eyebrow">Account</p><h1>Verification</h1><p>Check your academic and account verification status.</p></header>{error && <p className="account-alert" role="alert">{error}</p>}<div className="account-grid"><section className="account-card"><h2>Current semester</h2><p>{semester.academic_year} {semester.semester_name}</p><p className="account-muted">{semester.start_date} to {semester.end_date}</p></section><section className="account-card"><h2>Account verification</h2><ul className="account-list"><li><strong>Email:</strong> {user.isEmailVerified ? "Verified" : "Pending"}</li><li><strong>Institutional:</strong> {status}</li><li><strong>Reviewer remarks:</strong> {user.institutionalRemarks || "None yet."}</li><li><strong>Next step:</strong> {next}</li></ul></section><section className="account-card verification-documents"><h2>Documents</h2><p className="account-muted">PDF, JPEG, PNG, or WebP · maximum 5 MB per file.</p><input ref={inputRef} className="verification-file-input" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" multiple onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} /><div className={`verification-dropzone${canUpload ? "" : " is-disabled"}`} role="button" tabIndex={canUpload ? 0 : -1} aria-disabled={!canUpload} onClick={() => canUpload && inputRef.current?.click()} onKeyDown={(event) => { if (canUpload && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); inputRef.current?.click(); } }} onDragOver={(event) => { if (canUpload) event.preventDefault(); }} onDrop={(event) => { event.preventDefault(); if (canUpload) addFiles(event.dataTransfer.files); }}><strong>Drop documents here</strong><span>or press Enter to choose files</span></div>{disabledReason && <p className="account-muted">{disabledReason}</p>}{uploads.map((item) => <div className="verification-upload" key={item.id}><span>{item.file.name}</span><progress max="100" value={item.progress}>{item.progress}%</progress>{item.status === "failed" ? <><p className="account-alert" role="alert">{item.error}</p><button className="account-button" onClick={() => upload(item)}>Retry</button></> : <small>{item.status === "uploading" ? "Uploading…" : "Queued"}</small>}</div>)}<ul className="account-list verification-document-list">{documents.length ? documents.map((document) => <li key={document.document_id}><div><strong>{document.file_name}</strong><span>{fileSize(document.size)} · {new Date(document.uploaded_at).toLocaleDateString()}</span></div>{status === "PENDING" && <button className="account-button" onClick={() => remove(document.document_id)}>Remove</button>}</li>) : <li className="account-muted">No documents uploaded yet.</li>}</ul></section></div></main>;
}
