import { useEffect, useState, useCallback } from "react";
import PageHeading from "@/components/PageHeading.jsx";
import { getMasterAuditLogs } from "@/services/superAdminService.js";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import "./MasterAuditLogsPage.css";

export default function MasterAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    table: "",
    action: "",
    changedBy: "",
    from: "",
    to: "",
    page: 1,
    pageSize: 20,
  });
  const [pagination, setPagination] = useState({
    total: 0,
    totalPages: 1,
  });
  const [selectedLog, setSelectedLog] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await getMasterAuditLogs(filters);
      setLogs(data.logs || []);
      setPagination({
        total: data.total || 0,
        totalPages: Math.ceil((data.total || 0) / (filters.pageSize || 20)),
      });
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const loadDataAsync = async () => {
      await loadData();
    };
    loadDataAsync();
  }, [loadData]);

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({
      ...prev,
      [key]: value,
      page: 1,
    }));
  };

  const handlePageChange = (page) => {
    setFilters(prev => ({ ...prev, page }));
  };

  const viewLogDetail = async (logId) => {
    try {
      const log = logs.find(l => l.log_id === logId);
      if (log) {
        setSelectedLog(log);
        setShowDetailModal(true);
      }
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to load log detail.");
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  const getActionBadgeClass = (action) => {
    switch (action) {
      case "INSERT": return "success";
      case "UPDATE": return "neutral";
      case "DELETE": return "danger";
      default: return "muted";
    }
  };

  const tableOptions = [
    "colleges",
    "departments",
    "users",
    "rooms",
    "reservations",
    "room_blackouts",
    "college_admins",
    "super_admins",
    "user_colleges",
    "room_details",
    "institutional_verification_colleges",
    "entity_change_logs",
  ];

  const actionOptions = [
    "INSERT",
    "UPDATE",
    "DELETE",
    "RESTORE",
    "ROOM_CREATE",
    "ROOM_UPDATE",
    "ROOM_STATUS_CHANGE",
    "ROOM_DELETE",
    "ROOM_BLACKOUT_CREATE",
    "ROOM_BLACKOUT_DELETE",
    "COLLEGE_ADMIN_ASSIGN",
    "COLLEGE_ADMIN_SUSPEND",
  ];

  return (
    <main className="admin-tools">
      <header>
        <PageHeading icon="logs">Master Audit Logs</PageHeading>
        <p>System-wide audit logs showing all entity changes across the university.</p>
        
        <div className="admin-tools-bar">
          <select 
            value={filters.table} 
            onChange={(e) => handleFilterChange("table", e.target.value)}
          >
            <option value="">All Tables</option>
            {tableOptions.map(table => (
              <option key={table} value={table}>{table}</option>
            ))}
          </select>
          
          <select 
            value={filters.action} 
            onChange={(e) => handleFilterChange("action", e.target.value)}
          >
            <option value="">All Actions</option>
            {actionOptions.map(action => (
              <option key={action} value={action}>{action}</option>
            ))}
          </select>
          
          <input 
            type="number" 
            placeholder="Actor ID" 
            value={filters.changedBy}
            onChange={(e) => handleFilterChange("changedBy", e.target.value)}
          />
          
          <input 
            type="date" 
            value={filters.from}
            onChange={(e) => handleFilterChange("from", e.target.value)}
          />
          
          <input 
            type="date" 
            value={filters.to}
            onChange={(e) => handleFilterChange("to", e.target.value)}
          />
          
          <button 
            type="button" 
            className="admin-tools-btn primary" 
            onClick={loadData}
          >
            Apply Filters
          </button>
        </div>
      </header>

      {error && <p className="admin-tools-alert" role="alert">{error}</p>}

      {loading ? (
        <p>Loading audit logs...</p>
      ) : (
        <>
          <div className="admin-tools-table-container">
            <table className="admin-tools-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Table</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Record ID</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.log_id} onClick={() => viewLogDetail(log.log_id)}>
                    <td>{formatDate(log.changed_at)}</td>
                    <td><strong>{log.table_name}</strong></td>
                    <td>
                      <span className={`badge ${getActionBadgeClass(log.action)}`}>
                        {log.action}
                      </span>
                    </td>
                    <td>
                      {log.actor_email || "System"}
                      {log.actor_first_name && log.actor_last_name && (
                        <small><br />{log.actor_first_name} {log.actor_last_name}</small>
                      )}
                    </td>
                    <td>{log.record_id}</td>
                    <td>
                      {log.old_data ? "Changed" : "New"}
                      {log.details && (
                        <small><br />{JSON.stringify(log.details).substring(0, 50)}...</small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="admin-tools-pagination">
            <button 
              disabled={filters.page <= 1}
              onClick={() => handlePageChange(filters.page - 1)}
            >
              Previous
            </button>
            <span>
              Page {filters.page} of {pagination.totalPages} ({pagination.total} records)
            </span>
            <button 
              disabled={filters.page >= pagination.totalPages}
              onClick={() => handlePageChange(filters.page + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}

      {/* Log Detail Modal */}
      <ConfirmDialog
        open={showDetailModal}
        title="Audit Log Details"
        message={
          selectedLog && (
            <div className="log-detail">
              <div className="detail-row">
                <strong>Log ID:</strong> {selectedLog.log_id}
              </div>
              <div className="detail-row">
                <strong>Table:</strong> {selectedLog.table_name}
              </div>
              <div className="detail-row">
                <strong>Action:</strong> 
                <span className={`badge ${getActionBadgeClass(selectedLog.action)}`}>
                  {selectedLog.action}
                </span>
              </div>
              <div className="detail-row">
                <strong>Record ID:</strong> {selectedLog.record_id}
              </div>
              <div className="detail-row">
                <strong>Actor:</strong> {selectedLog.actor_email || "System"}
                {selectedLog.actor_first_name && selectedLog.actor_last_name && (
                  <span> ({selectedLog.actor_first_name} {selectedLog.actor_last_name})</span>
                )}
              </div>
              <div className="detail-row">
                <strong>Timestamp:</strong> {formatDate(selectedLog.changed_at)}
              </div>
              <div className="detail-row">
                <strong>IP Address:</strong> {selectedLog.ip_address || "N/A"}
              </div>
              
              {selectedLog.old_data && (
                <div className="data-section">
                  <h4>Previous Data:</h4>
                  <pre>{JSON.stringify(selectedLog.old_data, null, 2)}</pre>
                </div>
              )}
              
              {selectedLog.new_data && (
                <div className="data-section">
                  <h4>New Data:</h4>
                  <pre>{JSON.stringify(selectedLog.new_data, null, 2)}</pre>
                </div>
              )}
              
              {selectedLog.details && (
                <div className="data-section">
                  <h4>Details:</h4>
                  <pre>{JSON.stringify(selectedLog.details, null, 2)}</pre>
                </div>
              )}
            </div>
          )
        }
        onCancel={() => {
          setShowDetailModal(false);
          setSelectedLog(null);
        }}
      />
    </main>
  );
}