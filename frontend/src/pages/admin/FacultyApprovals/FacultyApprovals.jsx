import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/context/useAuth.js";
import Modal from "@/components/Modal.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import "../AdminTools.css";

export default function FacultyApprovals() {
  const { user } = useAuth();
  const [facultyApplications, setFacultyApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  // Load faculty applications for the admin's college
  const loadFacultyApplications = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      
      const collegeId = user?.college_id;
      if (!collegeId) {
        throw new Error("College information not available.");
      }

      const response = await fetch(`/api/faculty-applications?college_id=${collegeId}`, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to load faculty applications.");
      }

      const data = await response.json();
      setFacultyApplications(Array.isArray(data.applications) ? data.applications : []);
    } catch (err) {
      setError(err.message || "Unable to load faculty applications.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const loadFacultyApplicationsAsync = async () => {
      await loadFacultyApplications();
    };
    loadFacultyApplicationsAsync();
  }, [loadFacultyApplications]);

  const handleApprove = async () => {
    if (!selectedApplication) return;

    try {
      setApproving(true);
      setError("");

      const response = await fetch(`/api/faculty-applications/${selectedApplication.application_id}/approve`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        throw new Error("Failed to approve faculty application.");
      }

      setSelectedApplication(null);
      setRejectionReason("");
      loadFacultyApplications();
    } catch (err) {
      setError(err.message || "Unable to approve faculty application.");
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async () => {
    if (!selectedApplication || !rejectionReason.trim()) return;

    try {
      setRejecting(true);
      setError("");

      const response = await fetch(`/api/faculty-applications/${selectedApplication.application_id}/reject`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reason: rejectionReason.trim() }),
      });

      if (!response.ok) {
        throw new Error("Failed to reject faculty application.");
      }

      setSelectedApplication(null);
      setRejectionReason("");
      loadFacultyApplications();
    } catch (err) {
      setError(err.message || "Unable to reject faculty application.");
    } finally {
      setRejecting(false);
    }
  };

  const openApplication = (application) => {
    setSelectedApplication(application);
    setRejectionReason(application.rejection_reason || "");
  };

  const closeApplication = () => {
    setSelectedApplication(null);
    setRejectionReason("");
  };

  const pendingApplications = facultyApplications.filter(app => app.status === "PENDING");
  const approvedApplications = facultyApplications.filter(app => app.status === "APPROVED");
  const rejectedApplications = facultyApplications.filter(app => app.status === "REJECTED");

  return (
    <main className="admin-tools">
      <header>
        <p className="eyebrow">Administration</p>
        <PageHeading icon="profile">Faculty Approval Queue</PageHeading>
        <p>Review and approve faculty applications for your college.</p>
      </header>

      {error && <p className="admin-tools-alert" role="alert">{error}</p>}

      {loading ? (
        <p>Loading faculty applications...</p>
      ) : (
        <>
          {/* Stats Summary */}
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

          {/* Applications Table */}
          <div className="admin-tools-table-container">
            <table className="admin-tools-table">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Email</th>
                  <th>Department</th>
                  <th>Position</th>
                  <th>Applied Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {facultyApplications.map((application) => (
                  <tr 
                    key={application.application_id} 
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
                      <strong>{application.first_name} {application.last_name}</strong>
                      {application.school_id && (
                        <small><br />ID: {application.school_id}</small>
                      )}
                    </td>
                    <td>{application.email}</td>
                    <td>{application.department || "N/A"}</td>
                    <td>{application.position || "N/A"}</td>
                    <td>{new Date(application.applied_at).toLocaleDateString()}</td>
                    <td>
                      <span className={`admin-status ${application.status.toLowerCase()}`}>
                        {application.status}
                      </span>
                    </td>
                    <td>
                      <button 
                        type="button" 
                        className="admin-tools-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          openApplication(application);
                        }}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Application Detail Modal */}
      <Modal
        open={!!selectedApplication}
        title={`Faculty Application · ${selectedApplication?.first_name} ${selectedApplication?.last_name}`}
        onClose={closeApplication}
      >
        {selectedApplication && (
          <div className="admin-tools-form">
            <div className="detail-grid">
              <div className="detail-item">
                <dt>Full Name</dt>
                <dd>{selectedApplication.first_name} {selectedApplication.last_name}</dd>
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
                <dd>{selectedApplication.department || "N/A"}</dd>
              </div>
              <div className="detail-item">
                <dt>Position</dt>
                <dd>{selectedApplication.position || "N/A"}</dd>
              </div>
              <div className="detail-item">
                <dt>Applied Date</dt>
                <dd>{new Date(selectedApplication.applied_at).toLocaleDateString()}</dd>
              </div>
              <div className="detail-item">
                <dt>Status</dt>
                <dd>
                  <span className={`admin-status ${selectedApplication.status.toLowerCase()}`}>
                    {selectedApplication.status}
                  </span>
                </dd>
              </div>
              {selectedApplication.rejection_reason && (
                <div className="detail-item">
                  <dt>Rejection Reason</dt>
                  <dd>{selectedApplication.rejection_reason}</dd>
                </div>
              )}
            </div>

            {selectedApplication.status === "PENDING" && (
              <div className="modal-actions">
                <button 
                  type="button" 
                  className="modal-cancel"
                  onClick={closeApplication}
                >
                  Cancel
                </button>
                <button 
                  type="button" 
                  className="modal-submit-reject"
                  onClick={() => {
                    setRejecting(true);
                    handleReject();
                  }}
                  disabled={rejecting}
                >
                  {rejecting ? "Rejecting..." : "Reject"}
                </button>
                <button 
                  type="button" 
                  className="modal-submit-approve"
                  onClick={() => {
                    setApproving(true);
                    handleApprove();
                  }}
                  disabled={approving}
                >
                  {approving ? "Approving..." : "Approve"}
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </main>
  );
}