import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/useAuth.js";
import Modal from "@/components/Modal.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import { apiErrorMessage } from "@/services/api.js";
import {
  downloadDocument,
  listDocuments,
  listVerifications,
  reviewVerification,
} from "@/services/verificationService.js";
import "@/components/admin/AdminTools.css";

const PAGE_SIZE = 10;

const errorMessage = (error) => {
  if ([401, 403, 404, 409].includes(error.status)) return error.data?.message || apiErrorMessage(error);
  return error.data?.message || error.data?.error || apiErrorMessage(error);
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
};

export default function AdminVerifications() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const collegeId = user?.college_id || null;
      const data = await listVerifications(status, collegeId);
      const all = Array.isArray(data?.verifications) ? data.verifications : [];
      // Student COR queue only — faculty review lives in Faculty Approvals.
      setItems(all.filter((item) => item.verification_type === "STUDENT"));
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [status, user]);

  useEffect(() => {
    const loadAsync = async () => {
      await load();
    };
    loadAsync();
  }, [load]);

  const filtered = useMemo(
    () =>
      items.filter((item) =>
        `${item.first_name} ${item.middle_name || ""} ${item.last_name} ${item.email}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
      ),
    [items, search],
  );

  const pendingCount = items.filter((item) => item.status === "PENDING").length;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const open = async (item) => {
    setSelected(item);
    setRemarks(item.remarks || "");
    setDocuments([]);
    setDocumentsLoading(true);
    setError("");
    try {
      const data = await listDocuments(item.verification_id);
      setDocuments(Array.isArray(data?.documents) ? data.documents : []);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setDocumentsLoading(false);
    }
  };

  const review = async (decision) => {
    if (decision === "REJECTED" && !remarks.trim()) {
      return setError("Remarks are required when rejecting a COR submission.");
    }
    setSending(true);
    setError("");
    try {
      const result = await reviewVerification(selected.verification_id, decision, remarks);
      setSelected(null);
      await load();
      if (result?.emailSent === false) setError(result.message);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSending(false);
    }
  };

  const openDocument = async (file, mode) => {
    setError("");
    try {
      const blob = await downloadDocument(file.document_id);
      const url = URL.createObjectURL(blob);
      if (mode === "preview") {
        window.open(url, "_blank", "noopener,noreferrer");
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = file.file_name;
        link.click();
        URL.revokeObjectURL(url);
      }
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const close = () => {
    if (sending) return;
    setSelected(null);
    setDocuments([]);
  };

  return (
    <main className="admin-tools">
      <header>
        <p className="eyebrow">Administration</p>
        <PageHeading icon="document">My College Student COR Queue</PageHeading>
        <p>Review student COR submissions, preview documents, and approve or reject them.</p>
      </header>

      {error && <p className="admin-tools-alert" role="alert">{error}</p>}

      <div className="admin-tools-bar">
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          <option value="PENDING">Pending {pendingCount > 0 && `(${pendingCount})`}</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
        <input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search name or email"
          aria-label="Search name or email"
        />
      </div>

      {loading ? (
        <p role="status">Loading student COR queue...</p>
      ) : !visible.length ? (
        <p className="admin-tools-empty">No student COR submissions match these filters.</p>
      ) : (
        <>
          <table className="admin-tools-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Email</th>
                <th>Program</th>
                <th>Submitted</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr
                  className="admin-tools-row"
                  key={item.verification_id}
                  onClick={() => void open(item)}
                  tabIndex="0"
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      void open(item);
                    }
                  }}
                >
                  <td>
                    <strong>{item.first_name} {item.last_name}</strong>
                    {item.school_id && <small><br />ID: {item.school_id}</small>}
                  </td>
                  <td>{item.email}</td>
                  <td>{item.program_code || item.department_name || "—"}</td>
                  <td>{formatDate(item.submitted_at)}</td>
                  <td>{item.status}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="admin-tools-actions" style={{ marginTop: 14 }}>
            <button disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
            <span>Page {currentPage} of {pages}</span>
            <button disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Next</button>
          </div>
        </>
      )}

      <Modal open={Boolean(selected)} title="Student COR submission" onClose={close}>
        {selected && (
          <div className="admin-tools-form">
            <dl className="detail-grid">
              <div className="detail-item">
                <dt>Student</dt>
                <dd>{selected.first_name} {selected.middle_name} {selected.last_name}</dd>
              </div>
              <div className="detail-item">
                <dt>School ID</dt>
                <dd>{selected.school_id || "—"}</dd>
              </div>
              <div className="detail-item">
                <dt>Email</dt>
                <dd>{selected.email}</dd>
              </div>
              <div className="detail-item">
                <dt>Program</dt>
                <dd>{selected.program_code || selected.department_name || "—"}</dd>
              </div>
              <div className="detail-item">
                <dt>Term</dt>
                <dd>{selected.academic_year} {selected.semester_name}</dd>
              </div>
              <div className="detail-item">
                <dt>Submitted</dt>
                <dd>{formatDate(selected.submitted_at)}</dd>
              </div>
              <div className="detail-item">
                <dt>Status</dt>
                <dd>{selected.status}</dd>
              </div>
              {selected.remarks && (
                <div className="detail-item detail-item-full">
                  <dt>Reviewer remarks</dt>
                  <dd>{selected.remarks}</dd>
                </div>
              )}
            </dl>

            <div>
              <strong>Documents</strong>
              {documentsLoading ? (
                <p>Loading documents...</p>
              ) : documents.length ? (
                <ul className="account-list">
                  {documents.map((document) => (
                    <li key={document.document_id}>
                      <span>{document.file_name}</span>
                      <span className="document-actions">
                        <button type="button" onClick={() => void openDocument(document, "preview")}>Preview</button>
                        <button type="button" onClick={() => void openDocument(document, "download")}>Download</button>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="admin-tools-empty">No documents uploaded.</p>
              )}
            </div>

            <label className="modal-field">
              <span>Remarks</span>
              <textarea
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
                disabled={selected.status !== "PENDING" || sending}
                placeholder="Reviewer remarks (required when rejecting)..."
              />
            </label>

            {selected.status === "PENDING" && (
              <div className="modal-actions">
                <button className="modal-cancel" disabled={sending} onClick={close}>Cancel</button>
                <button className="primary" disabled={sending} onClick={() => void review("APPROVED")}>
                  {sending ? "Saving..." : "Approve"}
                </button>
                <button className="modal-submit-reject" disabled={sending} onClick={() => void review("REJECTED")}>
                  {sending ? "Saving..." : "Reject"}
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </main>
  );
}