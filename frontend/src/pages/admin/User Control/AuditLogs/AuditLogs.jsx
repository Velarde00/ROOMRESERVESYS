import { useEffect, useState } from "react";
import Modal from "@/components/Modal.jsx";
import Icon from "@/components/Icon.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import { apiErrorMessage } from "@/services/api.js";
import { getAuditLog, listAuditLogs } from "@/services/auditLogService.js";
import "./AuditLogs.css";

export default function AuditLogs() {
  const [filters, setFilters] = useState({ user_id: "", action_type: "", from: "", to: "", page: 1, pageSize: 20 });
  const [data, setData] = useState({ logs: [], pagination: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      listAuditLogs(filters)
        .then(setData)
        .catch((err) => setError(apiErrorMessage(err)))
        .finally(() => setLoading(false));
    }, 0);
    return () => clearTimeout(timer);
  }, [filters]);

  const change = (key, value) => setFilters((current) => ({ ...current, [key]: value, page: key === "page" ? value : 1 }));
  const open = async (id) => {
    try {
      setDetail({ loading: true });
      const value = await getAuditLog(id);
      setDetail(value.log);
    } catch (err) {
      setDetail({ error: apiErrorMessage(err) });
    }
  };

  const page = data.pagination.page || 1;
  const totalPages = data.pagination.totalPages || 1;

  return (
    <main className="sa-dash">
      <header className="sa-dash-header role-page-header">
        <div className="sa-dash-header-main role-page-header-main">
          <p className="sa-dash-eyebrow role-page-eyebrow">College Administration</p>
          <PageHeading className="sa-dash-title role-page-title" icon="logs">Audit Logs</PageHeading>
        </div>
      </header>

      {error && <p className="sa-dash-panel-error" role="alert">{error}</p>}

      <section className="sa-dash-panel" aria-label="Audit log filters">
        <div className="sa-dash-panel-head">
          <h2 className="sa-dash-panel-title">Filters</h2>
          <span className="sa-dash-count-tag">{data.logs.length}</span>
        </div>
        <div className="sa-dash-tools">
          <div className="sa-dash-search">
            <Icon name="users" className="sa-dash-search-icon" />
            <input className="sa-dash-input" placeholder="Actor ID" value={filters.user_id} onChange={(e) => change("user_id", e.target.value)} />
          </div>
          <div className="sa-dash-search">
            <Icon name="logs" className="sa-dash-search-icon" />
            <input className="sa-dash-input" placeholder="Action type" value={filters.action_type} onChange={(e) => change("action_type", e.target.value)} />
          </div>
          <input className="sa-dash-input" style={{ paddingLeft: 10, width: "auto" }} type="date" value={filters.from} onChange={(e) => change("from", e.target.value)} />
          <input className="sa-dash-input" style={{ paddingLeft: 10, width: "auto" }} type="date" value={filters.to} onChange={(e) => change("to", e.target.value)} />
        </div>
      </section>

      <section className="sa-dash-panel" aria-label="Audit logs">
        {loading ? (
          <div className="sa-dash-skeleton-wrap">
            <div className="sa-dash-skeleton-row" />
            <div className="sa-dash-skeleton-row" />
            <div className="sa-dash-skeleton-row" />
          </div>
        ) : !data.logs.length ? (
          <div className="sa-dash-empty">
            <p className="sa-dash-empty-title">No audit logs match these filters.</p>
          </div>
        ) : (
          <>
            <div className="sa-dash-table-wrap">
              <table className="sa-dash-table">
                <thead>
                  <tr>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {data.logs.map((log) => (
                    <tr key={log.log_id} onClick={() => open(log.log_id)} style={{ cursor: "pointer" }}>
                      <td>{log.user_email || "System"}</td>
                      <td>{log.action_type}</td>
                      <td>{log.entity_type} #{log.entity_id}</td>
                      <td>{new Date(log.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="sa-dash-actions" style={{ marginTop: 8 }}>
              <button type="button" className="sa-dash-btn sa-dash-btn--sm" disabled={page <= 1} onClick={() => change("page", page - 1)}>
                Previous
              </button>
              <span className="sa-dash-muted">Page {page} of {totalPages}</span>
              <button type="button" className="sa-dash-btn sa-dash-btn--sm" disabled={page >= totalPages} onClick={() => change("page", page + 1)}>
                Next
              </button>
            </div>
          </>
        )}
      </section>

      <Modal open={!!detail} title="Audit log detail" onClose={() => setDetail(null)}>
        {detail?.loading ? (
          <p className="sa-dash-muted">Loading detail...</p>
        ) : detail?.error ? (
          <p className="sa-dash-panel-error" role="alert">{detail.error}</p>
        ) : detail ? (
          <div className="sa-dash-form">
            <dl className="sa-dash-detail-grid">
              <div className="sa-dash-detail-item">
                <dt>Actor</dt>
                <dd>{detail.user_email || "System"}</dd>
              </div>
              <div className="sa-dash-detail-item">
                <dt>Action</dt>
                <dd>{detail.action_type}</dd>
              </div>
              <div className="sa-dash-detail-item">
                <dt>Entity</dt>
                <dd>{detail.entity_type} #{detail.entity_id}</dd>
              </div>
              <div className="sa-dash-detail-item">
                <dt>When</dt>
                <dd>{new Date(detail.created_at).toLocaleString()}</dd>
              </div>
              <div className="sa-dash-detail-item">
                <dt>IP address</dt>
                <dd>{detail.ip_address || "—"}</dd>
              </div>
              <div className="sa-dash-detail-item" style={{ gridColumn: "1 / -1" }}>
                <dt>Details</dt>
                <dd>
                  <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, margin: 0 }}>
                    {typeof detail.details === "string" ? detail.details : JSON.stringify(detail.details, null, 2)}
                  </pre>
                </dd>
              </div>
            </dl>
          </div>
        ) : null}
      </Modal>
    </main>
  );
}