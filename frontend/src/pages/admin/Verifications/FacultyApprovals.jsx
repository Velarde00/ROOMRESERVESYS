import { useEffect, useState, useCallback } from "react";
import Modal from "@/components/Modal.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import api, { apiErrorMessage } from "@/services/api.js";
import {
  downloadDocument,
  listDocuments,
  reviewVerification,
} from "@/services/verificationService.js";
import "@/components/admin/Status.css";
import "@/components/admin/AdminTools.css";

const statusClass = (status) => {
  const value = String(status || "").toLowerCase();
  if (value === "active" || value === "approved") return "approved";
  if (value === "rejected") return "declined";
  return "pending";
};

export default function FacultyApprovals() {
  const [facultyApplications, setFacultyApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [sending, setSending] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);

  const loadFacultyApplications = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      // The backend exposes the college-scoped user directory (which includes
      // each faculty applicant's latest institutional verification). There is
      // no separate faculty-applications endpoint.
      const data = await api("/users");
      const users = Array.isArray(data?.users) ? data.users : [];
      setFacultyApplications(
        users.filter(
          (user) => String(user.role_name || user.role).toUpperCase() === "FACULTY",
        ),
      );
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const loadAsync = async () => {
      await loadFacultyApplications();
    };
    loadAsync();
  }, [loadFacultyApplications]);

  const decide = async (decision) => {
    if (!selectedApplication) return;
    if (decision === "REJECTED" && !remarks.trim()) {
      setError("Remarks are required when rejecting a faculty application.");
      return;
    }

    try {
      setSending(true);
      setError("");
      await reviewVerification(
        selectedApplication.verification_id,
        decision,
        remarks.trim() || undefined,
      );
      setSelectedApplication(null);
      setRemarks("");
      await loadFacultyApplications();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const openApplication = async (application) => {
    setSelectedApplication(application);
    setRemarks(application.remarks || "");
    setDocuments([]);
    if (!application.verification_id) return;
    try {
      setDocumentsLoading(true);
      const result = await listDocuments(application.verification_id);
      setDocuments(Array.isArray(result.documents) ? result.documents : []);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setDocumentsLoading(false);
    }
  };

  const closeApplication = () => {
    if (sending) return;
    setSelectedApplication(null);
    setRemarks("");
    setDocuments([]);
  };

  const viewDocument = async (document) => {
    try {
      const blob = await downloadDocument(document.document_id);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = document.file_name || "faculty-verification";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  const pendingApplications = facultyApplications.filter(
    (app) => app.status === "Pending",
  );
  const approvedApplications = facultyApplications.filter(
    (app) => app.status === "Active",
  );
  const rejectedApplications = facultyApplications.filter(
    (app) => app.status === "Rejected",
  );

  const canReview =
    selectedApplication?.status === "Pending" &&
    Boolean(selectedApplication?.verification_id);

  return (
    <main className="admin-tools">
      <header>
        <p className="eyebrow">Administration</p>
        <PageHeading icon="profile">My College Faculty Approvals</PageHeading>
        <p>Review and approve faculty applications for your college.</p>
      </header>

      {error && <p className="admin-tools-alert" role="alert">{error}</p>}

      {loading ? (
        <p>Loading faculty applications...</p>
      ) : (
        <>
          <div className="admin-tools-stats">
            <div className="stat-card">
              <span className="stat-num">{pendingApplications.length}</span>
              <span className="stat-label">Pending</span>
            </div>
            <div className="stat-card">
              <span className="stat-num">{approvedApplications.length}</span>
              <span className="stat-label">Approved</span>
            </div>
            <div className="stat-card">
              <span className="stat-num">{rejectedApplications.length}</span>
              <span className="stat-label">Rejected</span>
            </div>
          </div>

          <div className="admin-tools-table-container">
            <table className="admin-tools-table">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Email</th>
                  <th>Department</th>
                  <th>Program</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {facultyApplications.map((application) => (
                  <tr
                    key={application.id}
                    className="admin-tools-row"
                    onClick={() => openApplication(application)}
                    tabIndex="0"
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openApplication(application);
                      }
                    }}
                  >
                    <td>
                      <strong>{application.name}</strong>
                      {application.school_id && (
                        <small><br />ID: {application.school_id}</small>
                      )}
                    </td>
                    <td>{application.email}</td>
                    <td>{application.department_name || "N/A"}</td>
                    <td>{application.program_code || "N/A"}</td>
                    <td>
                      <span className={`admin-status ${statusClass(application.status)}`}>
                        {application.status}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="admin-tools-btn"
                        onClick={(event) => {
                          event.stopPropagation();
                          openApplication(application);
                        }}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
                {facultyApplications.length === 0 && (
                  <tr>
                    <td colSpan="6" className="admin-tools-empty">
                      No faculty applications found for your college.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal
        open={!!selectedApplication}
        title={`Faculty Application · ${selectedApplication?.name ?? ""}`}
        onClose={closeApplication}
      >
        {selectedApplication && (
          <div className="admin-tools-form">
            <div className="detail-grid">
              <div className="detail-item">
                <dt>Full Name</dt>
                <dd>{selectedApplication.name}</dd>
              </div>
              <div className="detail-item">
                <dt>Email</dt>
                <dd>{selectedApplication.email}</dd>
              </div>
              <div className="detail-item">
                <dt>School ID</dt>
                <dd>{selectedApplication.school_id || "N/A"}</dd>
              </div>
              <div className="detail-item">
                <dt>Department</dt>
                <dd>{selectedApplication.department_name || "N/A"}</dd>
              </div>
              <div className="detail-item">
                <dt>Program</dt>
                <dd>{selectedApplication.program_code || "N/A"}</dd>
              </div>
              <div className="detail-item">
                <dt>Status</dt>
                <dd>
                  <span className={`admin-status ${statusClass(selectedApplication.status)}`}>
                    {selectedApplication.status}
                  </span>
                </dd>
              </div>
            </div>

            <section className="admin-tools-form">
              <h3>Uploaded faculty documents</h3>
              {documentsLoading ? (
                <p>Loading documents...</p>
              ) : documents.length ? (
                <ul>
                  {documents.map((document) => (
                    <li key={document.document_id}>
                      {document.file_name || "Faculty document"}{" "}
                      <button
                        type="button"
                        className="admin-tools-btn"
                        onClick={() => void viewDocument(document)}
                      >
                        View / Download
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No documents have been uploaded.</p>
              )}
            </section>

            {canReview && (
              <>
                <label className="modal-field">
                  <span>Remarks {selectedApplication.status === "Pending" ? "(required to reject)" : ""}</span>
                  <textarea
                    value={remarks}
                    onChange={(event) => setRemarks(event.target.value)}
                    disabled={sending}
                    placeholder="Reviewer remarks or reason for rejection..."
                  />
                </label>
                <div className="modal-actions">
                  <button type="button" className="modal-cancel" onClick={closeApplication} disabled={sending}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="modal-submit-reject"
                    onClick={() => decide("REJECTED")}
                    disabled={sending || !remarks.trim()}
                  >
                    {sending ? "Rejecting..." : "Reject"}
                  </button>
                  <button
                    type="button"
                    className="modal-submit-approve"
                    onClick={() => decide("APPROVED")}
                    disabled={sending}
                  >
                    {sending ? "Approving..." : "Approve"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>
    </main>
  );
}