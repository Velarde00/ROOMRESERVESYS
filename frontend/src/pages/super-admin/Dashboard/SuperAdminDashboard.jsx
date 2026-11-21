import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import PageHeading from "@/components/PageHeading.jsx";
import Icon from "@/components/Icon.jsx";
import { getAllColleges, getCollegeAdmins } from "@/services/superAdminService.js";
import "./SuperAdminDashboard.css";

export default function SuperAdminDashboard() {
  const [colleges, setColleges] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [collegesData, adminsData] = await Promise.all([
        getAllColleges(),
        getCollegeAdmins(),
      ]);
      setColleges(Array.isArray(collegesData) ? collegesData : []);
      setAdmins(Array.isArray(adminsData) ? adminsData : []);
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to load governance data.");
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

  const stats = {
    totalColleges: colleges.length,
    totalDepartments: colleges.reduce((acc, c) => acc + (Number(c.department_count) || 0), 0),
    totalAdmins: admins.length,
    totalRooms: colleges.reduce((acc, c) => acc + (Number(c.room_count) || 0), 0),
  };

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
        <button 
          type="button" 
          className="superadmin-btn primary" 
          onClick={loadData} 
          disabled={loading}
        >
          {loading ? "Refreshing…" : "Refresh data"}
        </button>
      </header>

      {error && <p className="superadmin-alert" role="alert">{error}</p>}

      {/* KPI Stats */}
      <section className="superadmin-stats">
        <div className="stat-card">
          <span className="stat-num">{stats.totalColleges}</span>
          <span className="stat-label">Active Colleges</span>
        </div>
        <div className="stat-card">
          <span className="stat-num">{stats.totalDepartments}</span>
          <span className="stat-label">Academic Departments</span>
        </div>
        <div className="stat-card">
          <span className="stat-num">{stats.totalAdmins}</span>
          <span className="stat-label">College Administrators</span>
        </div>
        <div className="stat-card">
          <span className="stat-num">{stats.totalRooms}</span>
          <span className="stat-label">College-Managed Rooms</span>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="superadmin-actions">
        <h3>Quick Actions</h3>
        <div className="action-grid">
          <button 
            type="button" 
            className="action-card"
            onClick={() => navigate("/super-admin/colleges")}
          >
            <div className="action-icon"><Icon name="room" /></div>
            <div className="action-title">Manage Colleges</div>
            <div className="action-desc">Add, edit colleges and academic programs</div>
          </button>
          
          <button 
            type="button" 
            className="action-card"
            onClick={() => navigate("/super-admin/admins")}
          >
            <div className="action-icon"><Icon name="users" /></div>
            <div className="action-title">Manage Admins</div>
            <div className="action-desc">Assign and manage college administrators</div>
          </button>
          
          <button 
            type="button" 
            className="action-card"
            onClick={() => navigate("/super-admin/shared-venues")}
          >
            <div className="action-icon"><Icon name="grid" /></div>
            <div className="action-title">Shared Venues</div>
            <div className="action-desc">Manage university-wide shared venues</div>
          </button>
          
          <button 
            type="button" 
            className="action-card"
            onClick={() => navigate("/super-admin/audit-logs")}
          >
            <div className="action-icon"><Icon name="logs" /></div>
            <div className="action-title">Audit Logs</div>
            <div className="action-desc">View system-wide change history</div>
          </button>
        </div>
      </section>

      {/* Recent Activity */}
      <section className="superadmin-recent">
        <h3>Recent Activity</h3>
        <div className="activity-list">
          {loading ? (
            <p>Loading recent activity...</p>
          ) : (
            <>
              <div className="activity-item">
                <div className="activity-icon"><Icon name="analytics" /></div>
                <div className="activity-content">
                  <div className="activity-title">System Overview</div>
                  <div className="activity-desc">
                    {stats.totalColleges} colleges • {stats.totalDepartments} departments • 
                    {stats.totalAdmins} administrators • {stats.totalRooms} rooms
                  </div>
                </div>
                <div className="activity-time">Just now</div>
              </div>
              
              <div className="activity-item">
                <div className="activity-icon"><Icon name="room" /></div>
                <div className="activity-content">
                  <div className="activity-title">College Distribution</div>
                  <div className="activity-desc">
                    {colleges.slice(0, 3).map(c => c.college_name).join(", ")}
                    {colleges.length > 3 && " and more"}
                  </div>
                </div>
                <div className="activity-time">Recent</div>
              </div>
              
              <div className="activity-item">
                <div className="activity-icon"><Icon name="users" /></div>
                <div className="activity-content">
                  <div className="activity-title">Administrator Coverage</div>
                  <div className="activity-desc">
                    {stats.totalAdmins} administrators managing {stats.totalColleges} colleges
                  </div>
                </div>
                <div className="activity-time">Recent</div>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}