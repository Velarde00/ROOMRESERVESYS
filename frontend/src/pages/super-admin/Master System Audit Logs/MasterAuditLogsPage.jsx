import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon.jsx";
import Modal from "@/components/Modal.jsx";
import { getMasterAuditLogs } from "@/services/superAdminService.js";
import { apiErrorMessage } from "@/services/api.js";
import "./MasterAuditLogsPage.css";

const PAGE_SIZES = [10, 20, 50, 100];

const TABLE_OPTIONS = [
  { value: "colleges", label: "Colleges" },
  { value: "departments", label: "Programs" },
  { value: "users", label: "Users" },
  { value: "rooms", label: "Rooms" },
  { value: "college_admins", label: "College admins" },
];

const ACTION_OPTIONS = [
  { value: "INSERT", label: "Insert", tone: "active" },
  { value: "UPDATE", label: "Update", tone: "info" },
  { value: "DELETE", label: "Delete", tone: "suspended" },
  { value: "RESTORE", label: "Restore", tone: "active" },
];

const EMPTY_DRAFT = { table: "", changedBy: "", limit: 20 };

function actionTone(action) {
  return ACTION_OPTIONS.find((option) => option.value === action)?.tone || "muted";
}

function tableLabel(value) {
  return TABLE_OPTIONS.find((option) => option.value === value)?.label
    || (value ? value.replace(/_/g, " ") : "—");
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatUpdated(timestamp) {
  if (!timestamp) return "";
  return `Updated ${new Date(timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

function relativeTime(value) {
  if (!value) return "";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "";
  const diffMs = Date.now() - then;
  const diffMin = Math.round(diffMs / 60000);
  const diffHr = Math.round(diffMs / 3600000);
  const diffDay = Math.round(diffMs / 86400000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay === 1) return "Yesterday";
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(value).toLocaleDateString([], { month: "short", day: "numeric" });
}

function initialsFor(first, last) {
  const a = (first || "").trim().charAt(0).toUpperCase();
  const b = (last || "").trim().charAt(0).toUpperCase();
  return `${a}${b}` || "?";
}

function formatValue(value) {
  if (value === undefined) return "—";
  if (value === null) return "null";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function buildFieldDiff(oldData, newData) {
  const oldObj = oldData && typeof oldData === "object" ? oldData : {};
  const newObj = newData && typeof newData === "object" ? newData : {};
  const keys = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)]));
  return keys
    .map((key) => {
      const hasOld = Object.prototype.hasOwnProperty.call(oldObj, key);
      const hasNew = Object.prototype.hasOwnProperty.call(newObj, key);
      const before = hasOld ? oldObj[key] : undefined;
      const after = hasNew ? newObj[key] : undefined;
      let status = "changed";
      if (!hasOld) status = "added";
      else if (!hasNew) status = "removed";
      else if (JSON.stringify(before) === JSON.stringify(after)) status = "unchanged";
      return { key, before, after, hasOld, hasNew, status };
    })
    .filter((row) => row.status !== "unchanged");
}

function summarizeChanges(log) {
  const fields = buildFieldDiff(log.old_data, log.new_data);
  return {
    fields,
    added: fields.filter((row) => row.status === "added").length,
    removed: fields.filter((row) => row.status === "removed").length,
    changed: fields.filter((row) => row.status === "changed").length,
  };
}

function getPageItems(current, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const pages = [...new Set([1, totalPages, current - 1, current, current + 1])]
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);
  const items = [];
  pages.forEach((page, index) => {
    if (index > 0 && page - pages[index - 1] > 1) items.push(`gap-${page}`);
    items.push(page);
  });
  return items;
}

function EmptyState({ title, message, children }) {
  return (
    <div className="sa-dash-empty">
      <Icon name="logs" className="sa-dash-empty-icon" />
      {title && <p className="sa-dash-empty-title">{title}</p>}
      {message && <p className="sa-dash-empty-msg">{message}</p>}
      {children}
    </div>
  );
}

function ActionBadge({ action }) {
  return <span className={`sa-dash-badge sa-dash-badge--${actionTone(action)}`}>{action || "CHANGE"}</span>;
}

function ChangeSummary({ log }) {
  const summary = summarizeChanges(log);
  if (!log.old_data && log.new_data) {
    return <span className="sa-dash-change sa-dash-change--add">New record</span>;
  }
  if (log.old_data && !log.new_data) {
    return <span className="sa-dash-change sa-dash-change--del">Removed</span>;
  }
  if (!summary.added && !summary.changed && !summary.removed) {
    return <span className="sa-dash-muted">—</span>;
  }
  return (
    <div className="sa-dash-change-set">
      {summary.added > 0 && <span className="sa-dash-change sa-dash-change--add">+{summary.added}</span>}
      {summary.changed > 0 && <span className="sa-dash-change sa-dash-change--mod">~{summary.changed}</span>}
      {summary.removed > 0 && <span className="sa-dash-change sa-dash-change--del">−{summary.removed}</span>}
    </div>
  );
}

function AuditLogDetail({ log, copied, onCopy }) {
  const summary = summarizeChanges(log);
  const actorName = [log.actor_first_name, log.actor_last_name].filter(Boolean).join(" ");
  const changeCount = summary.added + summary.changed + summary.removed;

  return (
    <div className="sa-dash-detail">
      <div className="sa-dash-detail-top">
        <span className="sa-dash-code-badge">{log.table_name}</span>
        <ActionBadge action={log.action} />
        <span className="sa-dash-detail-time">
          {formatDate(log.changed_at)} · {relativeTime(log.changed_at)}
        </span>
      </div>

      <dl className="sa-dash-detail-grid">
        <div className="sa-dash-detail-item">
          <dt>Log ID</dt>
          <dd>{log.log_id}</dd>
        </div>
        <div className="sa-dash-detail-item">
          <dt>Table</dt>
          <dd>{tableLabel(log.table_name)}</dd>
        </div>
        <div className="sa-dash-detail-item">
          <dt>Record ID</dt>
          <dd>{log.record_id}</dd>
        </div>
        <div className="sa-dash-detail-item">
          <dt>Action</dt>
          <dd>{log.action}</dd>
        </div>
        <div className="sa-dash-detail-item">
          <dt>Actor</dt>
          <dd>{actorName || "System"}</dd>
        </div>
        <div className="sa-dash-detail-item">
          <dt>Actor email</dt>
          <dd>{log.actor_email || (log.changed_by ? `User #${log.changed_by}` : "Automated change")}</dd>
        </div>
        <div className="sa-dash-detail-item">
          <dt>Timestamp</dt>
          <dd>{formatDate(log.changed_at)}</dd>
        </div>
        <div className="sa-dash-detail-item">
          <dt>IP address</dt>
          <dd>{log.ip_address || "N/A"}</dd>
        </div>
      </dl>

      <div className="sa-dash-change-summary">
        <span className="sa-dash-change sa-dash-change--add">+{summary.added} added</span>
        <span className="sa-dash-change sa-dash-change--mod">~{summary.changed} changed</span>
        <span className="sa-dash-change sa-dash-change--del">−{summary.removed} removed</span>
        <span className="sa-dash-muted">{changeCount} field{changeCount === 1 ? "" : "s"} affected</span>
      </div>

      {summary.fields.length > 0 && (
        <section className="sa-dash-detail-section">
          <div className="sa-dash-detail-section-head">
            <h4>Field changes</h4>
            <span className="sa-dash-count-tag">{summary.fields.length}</span>
          </div>
          <div className="sa-dash-diff-wrap">
            <table className="sa-dash-diff-table">
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Before</th>
                  <th>After</th>
                </tr>
              </thead>
              <tbody>
                {summary.fields.map((row) => (
                  <tr key={row.key} className={`sa-dash-diff-row sa-dash-diff-row--${row.status}`}>
                    <td><code>{row.key}</code></td>
                    <td className="sa-dash-diff-before">{row.hasOld ? formatValue(row.before) : "—"}</td>
                    <td className="sa-dash-diff-after">{row.hasNew ? formatValue(row.after) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(log.old_data || log.new_data) ? (
        <div className="sa-dash-json-grid">
          {log.old_data && (
            <section className="sa-dash-json-panel">
              <div className="sa-dash-json-head">
                <h4>Previous data</h4>
                <button
                  type="button"
                  className="sa-dash-copy-btn"
                  onClick={() => onCopy(JSON.stringify(log.old_data, null, 2), "old")}
                >
                  {copied === "old" ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="sa-dash-pre">{JSON.stringify(log.old_data, null, 2)}</pre>
            </section>
          )}
          {log.new_data && (
            <section className="sa-dash-json-panel">
              <div className="sa-dash-json-head">
                <h4>New data</h4>
                <button
                  type="button"
                  className="sa-dash-copy-btn"
                  onClick={() => onCopy(JSON.stringify(log.new_data, null, 2), "new")}
                >
                  {copied === "new" ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="sa-dash-pre">{JSON.stringify(log.new_data, null, 2)}</pre>
            </section>
          )}
        </div>
      ) : (
        <p className="sa-dash-muted">No data payload was recorded for this change.</p>
      )}
    </div>
  );
}

export default function MasterAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const loadRequestId = useRef(0);

  const [applied, setApplied] = useState({ table: "", changedBy: "", limit: 20, page: 1 });
  const [draft, setDraft] = useState(EMPTY_DRAFT);

  const [selectedLog, setSelectedLog] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [copied, setCopied] = useState("");

  const totalPages = Math.max(1, Math.ceil(total / applied.limit));
  const pageStart = total ? (applied.page - 1) * applied.limit + 1 : 0;
  const pageEnd = Math.min(applied.page * applied.limit, total);

  const loadData = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setError("");
    try {
      const params = {
        limit: applied.limit,
        offset: (applied.page - 1) * applied.limit,
      };
      if (applied.table) params.table = applied.table;
      if (applied.changedBy) params.changedBy = applied.changedBy;
      const data = await getMasterAuditLogs(params);
      if (requestId !== loadRequestId.current) return;
      const nextTotal = Number(data?.total) || 0;
      const nextTotalPages = Math.max(1, Math.ceil(nextTotal / applied.limit));
      setLogs(Array.isArray(data?.logs) ? data.logs : []);
      setTotal(nextTotal);
      setLastUpdated(new Date());
      if (applied.page > nextTotalPages) {
        setApplied((prev) => ({ ...prev, page: nextTotalPages }));
      }
    } catch (err) {
      if (requestId !== loadRequestId.current) return;
      setError(apiErrorMessage(err));
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, [applied]);

  useEffect(() => {
    const run = async () => { await loadData(); };
    run();
  }, [loadData]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") void loadData();
    }, 30000);
    return () => clearInterval(intervalId);
  }, [autoRefresh, loadData]);

  useEffect(() => {
    if (!copied) return undefined;
    const timeoutId = setTimeout(() => setCopied(""), 1500);
    return () => clearTimeout(timeoutId);
  }, [copied]);

  const stats = useMemo(() => {
    const actionCounts = ACTION_OPTIONS.reduce((acc, option) => ({ ...acc, [option.value]: 0 }), {});
    const tables = new Set();
    const actors = new Set();
    logs.forEach((log) => {
      if (actionCounts[log.action] !== undefined) actionCounts[log.action] += 1;
      if (log.table_name) tables.add(log.table_name);
      actors.add(log.changed_by || "system");
    });
    return { actionCounts, tables: tables.size, actors: actors.size };
  }, [logs]);

  const actionMix = ACTION_OPTIONS.map((option) => ({
    ...option,
    count: stats.actionCounts[option.value] || 0,
  }));
  const knownCount = actionMix.reduce((sum, item) => sum + item.count, 0);
  const otherCount = Math.max(0, logs.length - knownCount);
  const mixTotal = logs.length;

  const hasDraftChanges =
    draft.table !== applied.table ||
    draft.changedBy !== applied.changedBy ||
    Number(draft.limit) !== applied.limit;

  const applyFilters = () => {
    const next = {
      table: draft.table,
      changedBy: draft.changedBy.trim(),
      limit: Number(draft.limit) || 20,
    };
    setDraft(next);
    setApplied((prev) => ({ ...prev, ...next, page: 1 }));
  };

  const resetFilters = () => {
    const next = { ...EMPTY_DRAFT, limit: applied.limit };
    setDraft(next);
    setApplied((prev) => ({ ...prev, ...next, page: 1 }));
  };

  const goToPage = (page) => {
    setApplied((prev) => ({
      ...prev,
      page: Math.min(Math.max(1, page), totalPages),
    }));
  };

  const copyText = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      setCopied("");
    }
  };

  const pageItems = getPageItems(applied.page, totalPages);

  return (
    <main className="sa-dash">
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">Super Admin</p>
          <h1 className="sa-dash-title">Master Audit Logs</h1>
          <p className="sa-dash-subtitle">
            System-wide change history for every audited table, with before and after snapshots.
          </p>
        </div>
        <div className="sa-dash-header-side">
          <span className="sa-dash-updated">{formatUpdated(lastUpdated)}</span>
          <div className="sa-dash-header-actions">
            <button
              type="button"
              className={`sa-dash-btn sa-dash-btn--sm${autoRefresh ? " is-active" : ""}`}
              aria-pressed={autoRefresh}
              onClick={() => setAutoRefresh((current) => !current)}
            >
              {autoRefresh ? "Auto-refresh on" : "Auto-refresh"}
            </button>
            <button type="button" className="sa-dash-btn" onClick={loadData} disabled={loading}>
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="sa-dash-error-shell">
          <EmptyState title="Audit logs unavailable" message={error} />
          <button type="button" className="sa-dash-btn" onClick={loadData}>Retry</button>
        </div>
      )}

      {!error && (
        <>
          <section className="sa-dash-kpis" aria-label="Audit summary">
            <div className="sa-dash-kpi">
              <span className="sa-dash-kpi-label">Total records</span>
              <span className="sa-dash-kpi-value">{loading ? "—" : total.toLocaleString()}</span>
              <span className="sa-dash-kpi-sub">Across all audited tables</span>
            </div>
            <div className="sa-dash-kpi">
              <span className="sa-dash-kpi-label">On this page</span>
              <span className="sa-dash-kpi-value">{loading ? "—" : logs.length}</span>
              <span className="sa-dash-kpi-sub">Page {applied.page} of {totalPages}</span>
            </div>
            <div className="sa-dash-kpi">
              <span className="sa-dash-kpi-label">Tables in view</span>
              <span className="sa-dash-kpi-value">{loading ? "—" : stats.tables}</span>
              <span className="sa-dash-kpi-sub">Distinct tables on this page</span>
            </div>
            <div className="sa-dash-kpi">
              <span className="sa-dash-kpi-label">Actors in view</span>
              <span className="sa-dash-kpi-value">{loading ? "—" : stats.actors}</span>
              <span className="sa-dash-kpi-sub">Including system changes</span>
            </div>
          </section>

          <section className="sa-dash-panel sa-dash-mix" aria-label="Change mix">
            <div className="sa-dash-panel-head">
              <div className="sa-dash-panel-title-wrap">
                <h2 className="sa-dash-panel-title">Change mix</h2>
                <span className="sa-dash-count-tag">This page</span>
              </div>
              <span className="sa-dash-muted">{mixTotal} change{mixTotal === 1 ? "" : "s"}</span>
            </div>
            <div className="sa-dash-mix-bar" role="img" aria-label="Change action distribution">
              {mixTotal === 0 ? (
                <span className="sa-dash-mix-seg sa-dash-mix-seg--empty" style={{ width: "100%" }} />
              ) : (
                <>
                  {actionMix.map((item) => (
                    item.count > 0 && (
                      <span
                        key={item.value}
                        className={`sa-dash-mix-seg sa-dash-mix-seg--${item.tone}`}
                        style={{ width: `${(item.count / mixTotal) * 100}%` }}
                        title={`${item.label}: ${item.count}`}
                      />
                    )
                  ))}
                  {otherCount > 0 && (
                    <span
                      className="sa-dash-mix-seg sa-dash-mix-seg--muted"
                      style={{ width: `${(otherCount / mixTotal) * 100}%` }}
                      title={`Other actions: ${otherCount}`}
                    />
                  )}
                </>
              )}
            </div>
            <div className="sa-dash-mix-legend">
              {actionMix.map((item) => (
                <span key={item.value} className="sa-dash-mix-leg">
                  <span className={`sa-dash-mix-dot sa-dash-mix-dot--${item.tone}`} aria-hidden="true" />
                  {item.label}
                  <strong>{loading ? "—" : item.count}</strong>
                </span>
              ))}
              {otherCount > 0 && (
                <span className="sa-dash-mix-leg">
                  <span className="sa-dash-mix-dot sa-dash-mix-dot--muted" aria-hidden="true" />
                  Other
                  <strong>{otherCount}</strong>
                </span>
              )}
            </div>
          </section>

          <section className="sa-dash-panel" aria-label="Audit logs">
            <div className="sa-dash-panel-head">
              <div className="sa-dash-panel-title-wrap">
                <h2 className="sa-dash-panel-title">Audit trail</h2>
                <span className="sa-dash-count-tag">{total.toLocaleString()} records</span>
                {hasDraftChanges && (
                  <span className="sa-dash-badge sa-dash-badge--warning">Unsaved changes</span>
                )}
              </div>
              <span className="sa-dash-count-tag">Server-side</span>
            </div>

            <div className="sa-dash-audit-toolbar">
              <div className="sa-dash-filter-grid sa-dash-filter-grid--audit">
                <div className="sa-dash-field">
                  <label htmlFor="aud-table">Table</label>
                  <select
                    id="aud-table"
                    value={draft.table}
                    onChange={(event) => setDraft((prev) => ({ ...prev, table: event.target.value }))}
                  >
                    <option value="">All tables</option>
                    {TABLE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </div>
                <div className="sa-dash-field">
                  <label htmlFor="aud-actor">Actor ID</label>
                  <input
                    id="aud-actor"
                    type="number"
                    min="1"
                    placeholder="e.g. 42"
                    value={draft.changedBy}
                    onChange={(event) => setDraft((prev) => ({ ...prev, changedBy: event.target.value }))}
                  />
                </div>
                <div className="sa-dash-field">
                  <label htmlFor="aud-limit">Rows per page</label>
                  <select
                    id="aud-limit"
                    value={draft.limit}
                    onChange={(event) => setDraft((prev) => ({ ...prev, limit: Number(event.target.value) }))}
                  >
                    {PAGE_SIZES.map((size) => (
                      <option key={size} value={size}>{size}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="sa-dash-form-actions">
                <button type="button" className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--ghost" onClick={resetFilters}>
                  Reset
                </button>
                <button
                  type="button"
                  className="sa-dash-btn sa-dash-btn--sm"
                  onClick={applyFilters}
                  disabled={!hasDraftChanges}
                >
                  Apply filters
                </button>
              </div>
            </div>

            {loading ? (
              <div className="sa-dash-skeleton-wrap" aria-busy="true">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div key={index} className="sa-dash-skeleton-row" />
                ))}
              </div>
            ) : logs.length === 0 ? (
              <EmptyState
                title="No audit logs match your filters."
                message="Try a different table or actor."
              >
                <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={resetFilters}>
                  Clear filters
                </button>
              </EmptyState>
            ) : (
              <>
                <div className="sa-dash-table-wrap">
                  <table className="sa-dash-table sa-dash-table--clickable">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Table</th>
                        <th>Action</th>
                        <th>Actor</th>
                        <th>Record</th>
                        <th>Changes</th>
                        <th>IP address</th>
                        <th className="sa-dash-ta-right">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.map((log) => {
                        const actorName = [log.actor_first_name, log.actor_last_name].filter(Boolean).join(" ");
                        const actorInitials = actorName
                          ? initialsFor(log.actor_first_name, log.actor_last_name)
                          : log.changed_by ? `#${log.changed_by}` : "SY";
                        return (
                          <tr
                            key={log.log_id}
                            onClick={() => setSelectedLog(log)}
                            tabIndex={0}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                setSelectedLog(log);
                              }
                            }}
                          >
                            <td>
                              <div className="sa-dash-time">
                                <span>{relativeTime(log.changed_at)}</span>
                                <small>{formatDate(log.changed_at)}</small>
                              </div>
                            </td>
                            <td><span className="sa-dash-code-badge">{log.table_name}</span></td>
                            <td><ActionBadge action={log.action} /></td>
                            <td>
                              <div className="sa-dash-actor">
                                <span className="sa-dash-avatar" aria-hidden="true">{actorInitials}</span>
                                <div className="sa-dash-admin-text">
                                  <span className="sa-dash-admin-name">{actorName || "System"}</span>
                                  <span className="sa-dash-admin-email">
                                    {log.actor_email || (log.changed_by ? `User #${log.changed_by}` : "Automated change")}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td><span className="sa-dash-record-id">{log.record_id}</span></td>
                            <td><ChangeSummary log={log} /></td>
                            <td><span className="sa-dash-ip">{log.ip_address || "—"}</span></td>
                            <td className="sa-dash-ta-right">
                              <button
                                type="button"
                                className="sa-dash-row-btn"
                                aria-label={`View details for log ${log.log_id}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setSelectedLog(log);
                                }}
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="sa-dash-pagination">
                  <span className="sa-dash-muted">
                    Showing <strong>{pageStart}–{pageEnd}</strong> of <strong>{total.toLocaleString()}</strong>
                  </span>
                  <div className="sa-dash-pagination-pages">
                    <button
                      type="button"
                      className="sa-dash-btn sa-dash-btn--sm"
                      disabled={applied.page <= 1}
                      onClick={() => goToPage(applied.page - 1)}
                    >
                      Previous
                    </button>
                    {pageItems.map((item) => (
                      typeof item === "number" ? (
                        <button
                          key={item}
                          type="button"
                          className={`sa-dash-page-btn${item === applied.page ? " is-active" : ""}`}
                          aria-current={item === applied.page ? "page" : undefined}
                          onClick={() => goToPage(item)}
                        >
                          {item}
                        </button>
                      ) : (
                        <span key={item} className="sa-dash-page-ellipsis">…</span>
                      )
                    ))}
                    <button
                      type="button"
                      className="sa-dash-btn sa-dash-btn--sm"
                      disabled={applied.page >= totalPages}
                      onClick={() => goToPage(applied.page + 1)}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      )}

      <Modal
        open={Boolean(selectedLog)}
        title={selectedLog ? `Audit log #${selectedLog.log_id}` : "Audit log"}
        onClose={() => setSelectedLog(null)}
        className="sa-dash-detail-modal"
      >
        {selectedLog && (
          <AuditLogDetail log={selectedLog} copied={copied} onCopy={copyText} />
        )}
      </Modal>
    </main>
  );
}