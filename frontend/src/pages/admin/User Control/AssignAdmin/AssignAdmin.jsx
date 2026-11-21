import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/useAuth.js";
import PageHeading from "@/components/PageHeading.jsx";
import "@/components/admin/AdminTools.css";
import "./AssignAdmin.css";

export default function AssignAdmin() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [admins, setAdmins] = useState([]);
  const [availableUsers, setAvailableUsers] = useState([]);
  
  const [formData, setFormData] = useState({
    userId: "",
    role: "ADMIN",
  });

  // Load existing admins for this college
  const loadAdmins = useCallback(async () => {
    try {
      setLoading(true);
      const collegeId = user?.college_id;
      
      // Load admins for this college
      const response = await fetch(`/api/admins/college/${collegeId}`);
      if (response.ok) {
        const data = await response.json();
        setAdmins(data.admins || []);
      }
      
      // Load available users who are not yet admins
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
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleAssignAdmin = async (e) => {
    e.preventDefault();
    
    // Reset messages
    setSuccess("");
    setError("");
    
    // Validation
    if (!formData.userId) {
      setError("Please select a user to assign as admin.");
      return;
    }
    
    setLoading(true);
    
    try {
      const collegeId = user?.college_id;
      const response = await fetch(`/api/admins/assign`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: formData.userId,
          role: formData.role,
          collegeId: collegeId,
        }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || "Failed to assign admin.");
      }
      
      setSuccess("Admin assigned successfully!");
      setFormData({
        userId: "",
        role: "ADMIN",
      });
      
      // Reload the admin list
      loadAdmins();
    } catch (err) {
      setError(err.message || "An error occurred while assigning the admin.");
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveAdmin = async (adminId) => {
    if (!confirm("Are you sure you want to remove this admin?")) {
      return;
    }
    
    setLoading(true);
    
    try {
      const collegeId = user?.college_id;
      const response = await fetch(`/api/admins/remove/${adminId}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          collegeId: collegeId,
        }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || "Failed to remove admin.");
      }
      
      setSuccess("Admin removed successfully!");
      loadAdmins();
    } catch (err) {
      setError(err.message || "An error occurred while removing the admin.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="admin-tools">
      <header>
        <p className="eyebrow">Administration</p>
        <PageHeading icon="user">Assign College Administrator</PageHeading>
        <p>Assign administrators to manage your college's operations.</p>
      </header>

      {success && <p className="admin-tools-toast" role="status">{success}</p>}
      {error && <p className="admin-tools-alert" role="alert">{error}</p>}

      {/* Assign Admin Form */}
      <div className="admin-tools-card">
        <h3>Assign New Administrator</h3>
        <form onSubmit={handleAssignAdmin} className="admin-tools-form">
          <div>
            <label htmlFor="userId">Select User *</label>
            <select
              id="userId"
              name="userId"
              value={formData.userId}
              onChange={handleInputChange}
              required
              disabled={loading}
            >
              <option value="">Choose a user...</option>
              {availableUsers.map(user => (
                <option key={user.user_id} value={user.user_id}>
                  {user.first_name} {user.last_name} ({user.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="role">Admin Role *</label>
            <select
              id="role"
              name="role"
              value={formData.role}
              onChange={handleInputChange}
              required
              disabled={loading}
            >
              <option value="ADMIN">College Administrator</option>
              <option value="FACULTY">Faculty Coordinator</option>
            </select>
          </div>

          <div className="admin-tools-actions">
            <button
              type="submit"
              className="admin-tools-btn primary"
              disabled={loading}
            >
              {loading ? "Assigning..." : "Assign Administrator"}
            </button>
          </div>
        </form>
      </div>

      {/* Current Admins */}
      <div className="admin-tools-card">
        <h3>Current College Administrators</h3>
        
        {loading ? (
          <p>Loading administrators...</p>
        ) : admins.length === 0 ? (
          <p className="admin-tools-empty">No administrators assigned to this college.</p>
        ) : (
          <table className="admin-tools-table">
            <colgroup>
              {[30, 30, 20, 20].map((w) => (
                <col key={w} style={{ width: `${w}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {admins.map(admin => (
                <tr key={admin.admin_id} className="admin-tools-row">
                  <td>
                    <strong>{admin.first_name} {admin.last_name}</strong>
                  </td>
                  <td>{admin.email}</td>
                  <td>
                    <span className={`admin-status ${admin.role.toLowerCase()}`}>
                      {admin.role}
                    </span>
                  </td>
                  <td className="admin-actions">
                    <button
                      type="button"
                      className="admin-tools-btn"
                      onClick={() => handleRemoveAdmin(admin.admin_id)}
                      disabled={loading}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Information Panel */}
      <div className="admin-tools-card">
        <h3>Administrator Information</h3>
        <div className="admin-tools-form">
          <div>
            <label>College Assignment</label>
            <p className="info-text">
              All administrators are assigned to: <strong>{user?.college_name || "Your College"}</strong>
            </p>
          </div>
          <div>
            <label>Role Descriptions</label>
            <ul className="info-list">
              <li>
                <strong>College Administrator</strong> - Full administrative access to manage rooms, 
                reservations, verifications, and faculty approvals for the college.
              </li>
              <li>
                <strong>Faculty Coordinator</strong> - Limited access to manage faculty-related 
                operations and approvals within the college.
              </li>
            </ul>
          </div>
          <div>
            <label>Permissions</label>
            <ul className="info-list">
              <li>View and manage room reservations</li>
              <li>Review and approve faculty applications</li>
              <li>Verify student COR documents</li>
              <li>Set room availability and blackouts</li>
            </ul>
          </div>
        </div>
      </div>
    </main>
  );
}