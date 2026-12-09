import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/useAuth.js";
import Icon from "@/components/Icon.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import "./AssignAdmin.css";
import API_URL from "@/config/api.js";

export default function AssignAdmin() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [admins, setAdmins] = useState([]);
  const [availableUsers, setAvailableUsers] = useState([]);

  const [formData, setFormData] = useState({ userId: "", role: "ADMIN" });

  const loadAdmins = useCallback(async () => {
    try {
      setLoading(true);
      const collegeId = user?.college_id;
      const response = await fetch(`/api/admins/college/${collegeId}`);
      if (response.ok) {
        const data = await response.json();
        setAdmins(data.admins || []);
      }
      const usersResponse = await fetch(`/api/users/available-admins/${collegeId}`);
      if (usersResponse.ok) {
        const usersData = await usersResponse.json();
        setAvailableUsers(usersData.users || []);
      }
    } catch {
      setError("Failed to load admin data.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const loadAdminsAsync = async () => {
      await loadAdmins();
    };
    loadAdminsAsync();
  }, [user, loadAdmins]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleAssignAdmin = async (e) => {
    e.preventDefault();
    setSuccess("");
    setError("");
    if (!formData.userId) {
      setError("Please select a user to assign as admin.");
      return;
    }
    setLoading(true);
    try {
      const collegeId = user?.college_id;
      const response = await fetch(`/api/admins/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: formData.userId, role: formData.role, collegeId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to assign admin.");
      setSuccess("Admin assigned successfully!");
      setFormData({ userId: "", role: "ADMIN" });
      loadAdmins();
    } catch (err) {
      setError(err.message || "An error occurred while assigning the admin.");
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveAdmin = async (adminId) => {
    if (!window.confirm("Are you sure you want to remove this admin?")) return;
    setLoading(true);
    try {
      const collegeId = user?.college_id;
      const response = await fetch(`/api/admins/remove/${adminId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collegeId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to remove admin.");
      setSuccess("Admin removed successfully!");
      loadAdmins();
    } catch (err) {
      setError(err.message || "An error occurred while removing the admin.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="sa-dash">
      <header className="sa-dash-header role-page-header">
        <div className="sa-dash-header-main role-page-header-main">
          <p className="sa-dash-eyebrow role-page-eyebrow">College Administration</p>
          <PageHeading className="sa-dash-title role-page-title" icon="profile">Assign College Administrator</PageHeading>
        </div>
      </header>

      {success && <p className="sa-dash-panel-error" style={{ background: "#e8f3eb", color: "#067647", borderColor: "#b7e0c2" }} role="status">{success}</p>}
      {error && <p className="sa-dash-panel-error" role="alert">{error}</p>}

      <section className="sa-dash-panel" aria-label="Assign new administrator">
        <div className="sa-dash-panel-head">
          <h2 className="sa-dash-panel-title">Assign New Administrator</h2>
        </div>
        <form onSubmit={handleAssignAdmin} className="sa-dash-form">
          <div className="sa-dash-field">
            <label>Select User *</label>
            <select name="userId" value={formData.userId} onChange={handleInputChange} required disabled={loading}>
              <option value="">Choose a user...</option>
              {availableUsers.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.first_name} {u.last_name} ({u.email})
                </option>
              ))}
            </select>
          </div>
          <div className="sa-dash-field">
            <label>Admin Role *</label>
            <select name="role" value={formData.role} onChange={handleInputChange} required disabled={loading}>
              <option value="ADMIN">College Administrator</option>
              <option value="FACULTY">Faculty Coordinator</option>
            </select>
          </div>
          <div className="sa-dash-form-actions">
            <button type="submit" className="sa-dash-btn sa-dash-btn--sm" disabled={loading}>
              {loading ? "Assigning..." : "Assign Administrator"}
            </button>
          </div>
        </form>
      </section>

      <section className="sa-dash-panel" aria-label="Current administrators">
        <div className="sa-dash-panel-head">
          <h2 className="sa-dash-panel-title">Current College Administrators</h2>
          <span className="sa-dash-count-tag">{admins.length}</span>
        </div>
        {loading ? (
          <p className="sa-dash-muted">Loading administrators...</p>
        ) : admins.length === 0 ? (
          <div className="sa-dash-empty">
            <p className="sa-dash-empty-title">No administrators assigned to this college.</p>
          </div>
        ) : (
          <div className="sa-dash-table-wrap">
            <table className="sa-dash-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th className="sa-dash-ta-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((admin) => (
                  <tr key={admin.admin_id}>
                    <td><strong>{admin.first_name} {admin.last_name}</strong></td>
                    <td>{admin.email}</td>
                    <td>
                      <span className={`sa-dash-badge sa-dash-badge--${String(admin.role).toLowerCase() === "admin" ? "active" : "muted"}`}>
                        {admin.role}
                      </span>
                    </td>
                    <td className="sa-dash-ta-right">
                      <button type="button" className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger" onClick={() => handleRemoveAdmin(admin.admin_id)} disabled={loading}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="sa-dash-panel" aria-label="Administrator information">
        <div className="sa-dash-panel-head">
          <h2 className="sa-dash-panel-title">Administrator Information</h2>
        </div>
        <div className="sa-dash-form">
          <div className="sa-dash-field">
            <label>College Assignment</label>
            <p className="sa-dash-muted">
              All administrators are assigned to: <strong style={{ color: "var(--sa-dash-ink)" }}>{user?.college_name || "Your College"}</strong>
            </p>
          </div>
          <div className="sa-dash-field">
            <label>Role Descriptions</label>
            <ul className="sa-dash-list">
              <li className="sa-dash-list-item">
                <span className="sa-dash-list-main"><strong>College Administrator</strong> — Full administrative access to manage rooms, reservations, verifications, and faculty approvals for the college.</span>
              </li>
              <li className="sa-dash-list-item">
                <span className="sa-dash-list-main"><strong>Faculty Coordinator</strong> — Limited access to manage faculty-related operations and approvals within the college.</span>
              </li>
            </ul>
          </div>
          <div className="sa-dash-field">
            <label>Permissions</label>
            <ul className="sa-dash-list">
              {["View and manage room reservations", "Review and approve faculty applications", "Verify student COR documents", "Set room availability"].map((p) => (
                <li key={p} className="sa-dash-list-item">
                  <span className="sa-dash-list-main">{p}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}