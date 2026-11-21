import { useEffect, useState, useCallback } from "react";
import PageHeading from "@/components/PageHeading.jsx";
import { getCollegeAdmins, assignCollegeAdmin, reassignCollegeAdmin, suspendCollegeAdmin, searchUsers } from "@/services/superAdminService.js";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import "./AdminsPage.css";

export default function AdminsPage() {
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [showSuspendModal, setShowSuspendModal] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [assignmentData, setAssignmentData] = useState({
    college_id: "",
    user_id: "",
    force: false,
  });
  const [reassignmentData, setReassignmentData] = useState({
    new_college_id: "",
    force: false,
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await getCollegeAdmins();
      setAdmins(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to load administrators.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const loadDataAsync = async () => {
      await loadData();
    };
    loadDataAsync();
  }, [loadData]);

  const handleSearch = async (e) => {
    const query = e.target.value;
    setSearchQuery(query);
    
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }

    try {
      const results = await searchUsers(query);
      setSearchResults(results.filter(user => 
        user.role === "ADMIN" && !admins.some(admin => admin.user_id === user.user_id)
      ));
    } catch (err) {
      console.error("Search failed:", err);
    }
  };

  const handleAssignAdmin = async () => {
    try {
      await assignCollegeAdmin(assignmentData);
      setAssignmentData({ college_id: "", user_id: "", force: false });
      setShowAssignModal(false);
      setSearchResults([]);
      setSearchQuery("");
      loadData();
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to assign administrator.");
    }
  };

  const handleReassignAdmin = async () => {
    try {
      await reassignCollegeAdmin(selectedAdmin.user_id, reassignmentData);
      setReassignmentData({ new_college_id: "", force: false });
      setShowReassignModal(false);
      setSelectedAdmin(null);
      loadData();
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to reassign administrator.");
    }
  };

  const handleSuspendAdmin = async () => {
    try {
      await suspendCollegeAdmin(selectedAdmin.user_id);
      setShowSuspendModal(false);
      setSelectedAdmin(null);
      loadData();
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to suspend administrator.");
    }
  };

  const startAssignAdmin = () => {
    setAssignmentData({ college_id: "", user_id: "", force: false });
    setShowAssignModal(true);
  };

  const startReassignAdmin = (admin) => {
    setSelectedAdmin(admin);
    setReassignmentData({ 
      new_college_id: admin.college_id || "", 
      force: false 
    });
    setShowReassignModal(true);
  };

  const startSuspendAdmin = (admin) => {
    setSelectedAdmin(admin);
    setShowSuspendModal(true);
  };

  const getCollegeName = (collegeId) => {
    if (!collegeId) return "Not assigned";
    const college = admins.find(a => a.college_id === collegeId);
    return college?.college_name
      ? `${college.college_name} (${college.college_code || "—"})`
      : "Not assigned";
  };

  return (
    <main className="admin-tools">
      <header>
        <PageHeading icon="users">College Administrators</PageHeading>
        <p>Assign and manage college administrators.</p>
        <div className="admin-tools-bar">
          <button 
            type="button" 
            className="admin-tools-btn primary" 
            onClick={startAssignAdmin}
          >
            Assign Administrator
          </button>
        </div>
      </header>

      {error && <p className="admin-tools-alert" role="alert">{error}</p>}

      {loading ? (
        <p>Loading administrators...</p>
      ) : (
        <div className="admin-tools-table-container">
          <table className="admin-tools-table">
            <thead>
              <tr>
                <th>Administrator</th>
                <th>Email</th>
                <th>Assigned College</th>
                <th>Account Status</th>
                <th>Assigned Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((admin) => (
                <tr key={admin.user_id}>
                  <td>
                    <strong>{admin.first_name} {admin.last_name}</strong>
                  </td>
                  <td>{admin.email}</td>
                  <td>
                    {admin.college_id ? (
                      <span className="badge neutral">
                        {admin.college_code || "General"}
                      </span>
                    ) : (
                      <span className="badge muted">Unassigned</span>
                    )}
                    <br />
                    <small>{getCollegeName(admin.college_id)}</small>
                  </td>
                  <td>
                    <span className={`badge ${admin.account_status === "ACTIVE" ? "success" : "danger"}`}>
                      {admin.account_status}
                    </span>
                  </td>
                  <td>{admin.assigned_at ? new Date(admin.assigned_at).toLocaleDateString() : "—"}</td>
                  <td>
                    <div className="admin-tools-actions">
                      {admin.college_id && (
                        <button 
                          type="button" 
                          className="admin-tools-btn" 
                          onClick={() => startReassignAdmin(admin)}
                        >
                          Reassign
                        </button>
                      )}
                      <button 
                        type="button" 
                        className="admin-tools-btn" 
                        onClick={() => startSuspendAdmin(admin)}
                      >
                        {admin.account_status === "ACTIVE" ? "Suspend" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Assign Admin Modal */}
      <ConfirmDialog
        open={showAssignModal}
        title="Assign Administrator to College"
        message={
          <div className="admin-tools-form">
            <div>
              <label>Search Users (minimum 2 characters)</label>
              <input
                type="text"
                value={searchQuery}
                onChange={handleSearch}
                placeholder="Enter name or email..."
              />
              {searchResults.length > 0 && (
                <div className="search-results">
                  {searchResults.map(user => (
                    <div 
                      key={user.user_id} 
                      className="search-result"
                      onClick={() => setAssignmentData({...assignmentData, user_id: user.user_id})}
                    >
                      <strong>{user.first_name} {user.last_name}</strong>
                      <small>{user.email}</small>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label>College *</label>
              <select
                value={assignmentData.college_id}
                onChange={(e) => setAssignmentData({...assignmentData, college_id: e.target.value})}
                required
              >
                <option value="">Select a college</option>
                {Array.from(new Set(admins.map(a => a.college_id)))
                  .filter(id => id !== null && id !== undefined)
                  .map(collegeId => {
                    const college = admins.find(a => a.college_id === collegeId);
                    return (
                      <option key={collegeId} value={collegeId}>
                        {college?.college_name} ({college?.college_code})
                      </option>
                    );
                  })}
              </select>
            </div>
            <div>
              <label>
                <input
                  type="checkbox"
                  checked={assignmentData.force}
                  onChange={(e) => setAssignmentData({...assignmentData, force: e.target.checked})}
                />
                Replace existing administrator (if any)
              </label>
            </div>
          </div>
        }
        onConfirm={handleAssignAdmin}
        onCancel={() => {
          setShowAssignModal(false);
          setAssignmentData({ college_id: "", user_id: "", force: false });
          setSearchQuery("");
          setSearchResults([]);
        }}
      />

      {/* Reassign Admin Modal */}
      <ConfirmDialog
        open={showReassignModal}
        title="Reassign Administrator"
        message={
          <div className="admin-tools-form">
            <p>
              Reassigning <strong>{selectedAdmin?.first_name} {selectedAdmin?.last_name}</strong> from their current college.
            </p>
            <div>
              <label>New College *</label>
              <select
                value={reassignmentData.new_college_id}
                onChange={(e) => setReassignmentData({...reassignmentData, new_college_id: e.target.value})}
                required
              >
                <option value="">Select a college</option>
                {Array.from(new Set(admins.map(a => a.college_id)))
                  .filter(id => id !== null && id !== undefined && id !== selectedAdmin?.college_id)
                  .map(collegeId => {
                    const college = admins.find(a => a.college_id === collegeId);
                    return (
                      <option key={collegeId} value={collegeId}>
                        {college?.college_name} ({college?.college_code})
                      </option>
                    );
                  })}
              </select>
            </div>
            <div>
              <label>
                <input
                  type="checkbox"
                  checked={reassignmentData.force}
                  onChange={(e) => setReassignmentData({...reassignmentData, force: e.target.checked})}
                />
                Replace existing administrator at the new college
              </label>
            </div>
          </div>
        }
        onConfirm={handleReassignAdmin}
        onCancel={() => {
          setShowReassignModal(false);
          setSelectedAdmin(null);
          setReassignmentData({ new_college_id: "", force: false });
        }}
      />

      {/* Suspend Admin Modal */}
      <ConfirmDialog
        open={showSuspendModal}
        title={selectedAdmin?.account_status === "ACTIVE" ? "Suspend Administrator" : "Activate Administrator"}
        message={
          <p>
            Are you sure you want to {selectedAdmin?.account_status === "ACTIVE" ? "suspend" : "activate"} 
            <strong> {selectedAdmin?.first_name} {selectedAdmin?.last_name}</strong>?
            {selectedAdmin?.account_status === "ACTIVE" 
              ? " This will prevent them from accessing the system." 
              : " This will restore their access to the system."}
          </p>
        }
        onConfirm={handleSuspendAdmin}
        onCancel={() => {
          setShowSuspendModal(false);
          setSelectedAdmin(null);
        }}
      />
    </main>
  );
}