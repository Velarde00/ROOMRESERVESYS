import { useEffect, useState } from "react";
import PageHeading from "@/components/PageHeading.jsx";
import api from "@/services/api.js";
import "./superadmin.css";

export default function SuperAdminDashboard() {
  const [colleges, setColleges] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("colleges"); // 'colleges' | 'admins' | 'governance'

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");
      const [collegesData, adminsData] = await Promise.all([
        api("/super-admin/colleges"),
        api("/super-admin/admins"),
      ]);
      setColleges(Array.isArray(collegesData) ? collegesData : []);
      setAdmins(Array.isArray(adminsData) ? adminsData : []);
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to load governance data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <main className="superadmin-page">
      <header className="superadmin-header">
        <div>
          <p className="eyebrow">System Administration</p>
          <PageHeading icon="grid">Governance Dashboard</PageHeading>
          <p className="superadmin-sub">
            Institution-wide multi-college management, college admin appointments, and system audit governance.
          </p>
        </div>
        <button type="button" className="superadmin-btn primary" onClick={loadData} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh data"}
        </button>
      </header>

      {error && <p className="superadmin-alert" role="alert">{error}</p>}

      {/* KPI Stats */}
      <section className="superadmin-stats">
        <div className="stat-card">
          <span className="stat-num">{colleges.length}</span>
          <span className="stat-label">Active Colleges</span>
        </div>
        <div className="stat-card">
          <span className="stat-num">
            {colleges.reduce((acc, c) => acc + (Number(c.department_count) || 0), 0)}
          </span>
          <span className="stat-label">Academic Departments</span>
        </div>
        <div className="stat-card">
          <span className="stat-num">{admins.length}</span>
          <span className="stat-label">College Administrators</span>
        </div>
        <div className="stat-card">
          <span className="stat-num">
            {colleges.reduce((acc, c) => acc + (Number(c.room_count) || 0), 0)}
          </span>
          <span className="stat-label">College-Managed Rooms</span>
        </div>
      </section>

      {/* Governance Tabs */}
      <div className="superadmin-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className={`tab-btn ${tab === "colleges" ? "active" : ""}`}
          onClick={() => setTab("colleges")}
        >
          Colleges & Departments ({colleges.length})
        </button>
        <button
          type="button"
          role="tab"
          className={`tab-btn ${tab === "admins" ? "active" : ""}`}
          onClick={() => setTab("admins")}
        >
          College Admins ({admins.length})
        </button>
      </div>

      {loading ? (
        <div className="superadmin-loading">Loading governance records...</div>
      ) : tab === "colleges" ? (
        <section className="superadmin-section">
          <div className="superadmin-table-wrap">
            <table className="superadmin-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>College Name</th>
                  <th>Appointed Admin</th>
                  <th>Programs / Depts</th>
                  <th>Rooms</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {colleges.map((col) => (
                  <tr key={col.college_id}>
                    <td><strong>{col.college_code}</strong></td>
                    <td>
                      <div>{col.college_name}</div>
                      <small className="muted">{col.description || "No description"}</small>
                    </td>
                    <td>
                      {col.admin_first_name ? (
                        <div>
                          <span>{col.admin_first_name} {col.admin_last_name}</span>
                          <br />
                          <small className="muted">{col.admin_email}</small>
                        </div>
                      ) : (
                        <span className="badge warning">Unassigned</span>
                      )}
                    </td>
                    <td>{col.department_count ?? 0}</td>
                    <td>{col.room_count ?? 0}</td>
                    <td>
                      <span className={`badge ${col.is_active ? "success" : "muted"}`}>
                        {col.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="superadmin-section">
          <div className="superadmin-table-wrap">
            <table className="superadmin-table">
              <thead>
                <tr>
                  <th>Admin Name</th>
                  <th>Email</th>
                  <th>Assigned College</th>
                  <th>Account Status</th>
                  <th>Assigned Date</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((adm) => (
                  <tr key={adm.user_id}>
                    <td><strong>{adm.first_name} {adm.last_name}</strong></td>
                    <td>{adm.email}</td>
                    <td>
                      <span className="badge neutral">
                        {adm.college_code || "General"}
                      </span>{" "}
                      {adm.college_name}
                    </td>
                    <td>
                      <span className={`badge ${adm.account_status === "ACTIVE" ? "success" : "danger"}`}>
                        {adm.account_status}
                      </span>
                    </td>
                    <td>{adm.assigned_at ? new Date(adm.assigned_at).toLocaleDateString() : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
