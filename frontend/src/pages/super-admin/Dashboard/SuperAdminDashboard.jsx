import { useEffect, useState, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import Icon from "@/components/Icon.jsx";
import {
  getAllColleges,
  getCollegeAdmins,
  getMasterAuditLogs,
  getReservationReports,
  getAllUsers,
} from "@/services/superAdminService.js";
import "./SuperAdminDashboard.css";

const QUICK_LINKS = [
  { to: "/super-admin/colleges", label: "Manage colleges", icon: "room" },
  { to: "/super-admin/admins", label: "Assign admins", icon: "users" },
  { to: "/super-admin/shared-venues", label: "Shared venues", icon: "grid" },
  { to: "/super-admin/audit-logs", label: "Audit logs", icon: "logs" },
];

const RESERVATION_STATUS_ORDER = ["PENDING", "APPROVED", "DONE", "REJECTED", "CANCELLED"];

const ACTION_TABLE_TITLES = {
  colleges: "College updated",
  departments: "Program updated",
  rooms: "Room updated",
  room_details: "Room updated",
  users: "User updated",
  reservations: "Reservation updated",
  college_admins: "College admin updated",
  super_admins: "Super admin updated",
  user_colleges: "User assignment updated",
  institutional_verification_colleges: "Verification updated",
  entity_change_logs: "Audit log updated",
};

const ACTION_VERBS = {
  INSERT: "created",
  CREATE: "created",
  UPDATE: "updated",
  DELETE: "deleted",
  RESTORE: "restored",
  ROOM_CREATE: "created",
  ROOM_UPDATE: "updated",
  ROOM_STATUS_CHANGE: "status changed",
  ROOM_DELETE: "deleted",
  COLLEGE_ADMIN_ASSIGN: "assigned",
  COLLEGE_ADMIN_SUSPEND: "suspended",
};

function errorMessage(error, fallback) {
  return error?.data?.message || error?.message || fallback;
}

function formatUpdated(timestamp) {
  if (!timestamp) return "";
  return `Updated ${new Date(timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

function relativeTime(isoString) {
  if (!isoString) return "";
  const then = new Date(isoString).getTime();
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
  return new Date(isoString).toLocaleDateString([], { month: "short", day: "numeric" });
}

const COLLEGE_NAME_CONNECTORS = new Set(["of", "and", "the", "for", "&"]);

function collegeInitials(name, code) {
  const withoutPrefix = (name || "").replace(/^college\s+of\s+/i, "").trim();
  const words = withoutPrefix
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean)
    .filter((word) => !COLLEGE_NAME_CONNECTORS.has(word.toLowerCase()));

  if (words.length >= 2) return `${words[0].charAt(0)}${words[1].charAt(0)}`.toUpperCase();

  const fallback = (words[0] || code || "").replace(/[^A-Za-z0-9]/g, "");
  return fallback.slice(0, 2).toUpperCase() || "?";
}

function humanizeAction(action) {
  const verb = ACTION_VERBS[action] || "changed";
  return verb.charAt(0).toUpperCase() + verb.slice(1);
}

function humanizeTitle(log) {
  const table = log.table_name ? ACTION_TABLE_TITLES[log.table_name] : null;
  const base = table || (log.table_name ? log.table_name.replace(/_/g, " ") : "Record");
  const titled = base.charAt(0).toUpperCase() + base.slice(1);
  return `${titled} ${humanizeAction(log.action)}`;
}

function EmptyState({ variant = "neutral", title, message }) {
  return (
    <div className={`sa-dash-empty sa-dash-empty--${variant}`}>
      {variant === "success" ? (
        <Icon name="document" className="sa-dash-empty-icon" />
      ) : (
        <Icon name="analytics" className="sa-dash-empty-icon" />
      )}
      {title && <p className="sa-dash-empty-title">{title}</p>}
      {message && <p className="sa-dash-empty-msg">{message}</p>}
    </div>
  );
}

function PanelError({ message }) {
  return <p className="sa-dash-panel-error" role="alert">{message}</p>;
}

function KpiCard({ label, value, icon }) {
  return (
    <div className="sa-dash-kpi">
      <span className="sa-dash-kpi-icon" aria-hidden="true">
        <Icon name={icon} />
      </span>
      <span className="sa-dash-kpi-label">{label}</span>
      <span className="sa-dash-kpi-value">{value}</span>
    </div>
  );
}

export default function SuperAdminDashboard() {
  const [colleges, setColleges] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [reservationReport, setReservationReport] = useState(null);
  const [users, setUsers] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [panelErrors, setPanelErrors] = useState({});
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadData = useCallback(async ({ manual = false } = {}) => {
    if (manual) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setLoadError("");
    setPanelErrors({});

    const results = await Promise.allSettled([
      getAllColleges(),
      getCollegeAdmins(),
      getMasterAuditLogs({ limit: 6 }),
      getReservationReports(),
      getAllUsers(),
    ]);

    const [collegesRes, adminsRes, auditRes, reportRes, usersRes] = results;
    const nextPanelErrors = {};

    if (collegesRes.status === "fulfilled") {
      setColleges(Array.isArray(collegesRes.value) ? collegesRes.value : []);
    } else {
      nextPanelErrors.colleges = errorMessage(collegesRes.reason, "Failed to load colleges.");
    }

    if (adminsRes.status === "fulfilled") {
      setAdmins(Array.isArray(adminsRes.value) ? adminsRes.value : []);
    } else {
      nextPanelErrors.admins = errorMessage(adminsRes.reason, "Failed to load admins.");
    }

    if (auditRes.status === "fulfilled") {
      const payload = auditRes.value || {};
      setAuditLogs(Array.isArray(payload.logs) ? payload.logs : []);
    } else {
      nextPanelErrors.audit = errorMessage(auditRes.reason, "Failed to load audit history.");
    }

    if (reportRes.status === "fulfilled") {
      setReservationReport(reportRes.value || null);
    }

    if (usersRes.status === "fulfilled") {
      const payload = usersRes.value || {};
      setUsers(Array.isArray(payload.users) ? payload.users : []);
    }

    if (collegesRes.status === "rejected" && adminsRes.status === "rejected") {
      setLoadError("Unable to load governance data. Please try again.");
    }

    setPanelErrors(nextPanelErrors);
    setLastUpdated(new Date());
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    const loadDataAsync = async () => {
      await loadData();
    };
    loadDataAsync();
  }, [loadData]);

  const derived = useMemo(() => {
    const activeColleges = colleges.filter((c) => c.is_active === true);
    const inactiveColleges = colleges.filter((c) => c.is_active !== true);
    const uncoveredColleges = activeColleges.filter(
      (c) => !c.admin_user_id || c.admin_status !== "ACTIVE"
    );
    const suspendedCollegeAdmins = admins.filter(
      (a) => !a.is_super_admin && a.account_status === "SUSPENDED"
    );
    const latestColleges = [...colleges]
      .sort((a, b) => {
        const aTime = a.created_at ? new Date(a.created_at).getTime() : NaN;
        const bTime = b.created_at ? new Date(b.created_at).getTime() : NaN;
        const aValid = !Number.isNaN(aTime);
        const bValid = !Number.isNaN(bTime);
        if (aValid && bValid) return bTime - aTime;
        if (aValid) return -1;
        if (bValid) return 1;
        return (Number(b.college_id) || 0) - (Number(a.college_id) || 0);
      })
      .slice(0, 5);

    const totalPrograms = colleges.reduce((acc, c) => acc + (Number(c.department_count) || 0), 0);

    const reservationStatusCounts = {};
    RESERVATION_STATUS_ORDER.forEach((s) => {
      reservationStatusCounts[s] = 0;
    });
    if (reservationReport && Array.isArray(reservationReport.statusCounts)) {
      reservationReport.statusCounts.forEach((row) => {
        const status = (row.status || "").toUpperCase();
        if (status in reservationStatusCounts) {
          reservationStatusCounts[status] += Number(row.count) || 0;
        }
      });
    }

    const totalReservationCount = RESERVATION_STATUS_ORDER.reduce(
      (sum, s) => sum + (reservationStatusCounts[s] || 0),
      0
    );

    const needsAttention =
      uncoveredColleges.length > 0 ||
      suspendedCollegeAdmins.length > 0 ||
      inactiveColleges.length > 0;

    return {
      latestColleges,
      totalPrograms,
      totalUsers:
        users === null
          ? null
          : users.filter((user) => user.role_name !== "SUPER_ADMIN").length,
      totalReservationCount,
      needsAttention,
    };
  }, [colleges, admins, reservationReport, users]);

  const handleRefresh = () => {
    loadData({ manual: true });
  };

  if (loadError) {
    return (
      <main className="sa-dash">
        <div className="sa-dash-error-shell">
          <EmptyState variant="error" title="Dashboard unavailable" message={loadError} />
          <button type="button" className="sa-dash-btn" onClick={() => loadData()}>
            Retry
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="sa-dash">
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">University Control Center</p>
          <h1 className="sa-dash-title">Governance overview</h1>
          <div className="sa-dash-quick">
            {QUICK_LINKS.map((link) => (
              <Link key={link.to} to={link.to} className="sa-dash-quick-link">
                <Icon name={link.icon} className="sa-dash-quick-icon" />
                {link.label}
              </Link>
            ))}
          </div>
        </div>
        <div className="sa-dash-header-side">
          <div className="sa-dash-status">
            <span className="sa-dash-updated">{formatUpdated(lastUpdated)}</span>
            <span
              className={`sa-dash-health ${
                derived.needsAttention ? "sa-dash-health--warn" : "sa-dash-health--ok"
              }`}
            >
              {derived.needsAttention ? "Attention required" : "Operational"}
            </span>
          </div>
          <button
            type="button"
            className="sa-dash-btn"
            onClick={handleRefresh}
            disabled={loading || refreshing}
          >
            {refreshing || loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </header>

      {loadError && <PanelError message={loadError} />}

      <section className="sa-dash-kpis" aria-label="Key metrics">
        <KpiCard
          label="Total Colleges"
          value={loading ? "—" : colleges.length}
          icon="room"
        />
        <KpiCard
          label="Total Academic Programs"
          value={loading ? "—" : derived.totalPrograms}
          icon="document"
        />
        <KpiCard
          label="Total Users"
          value={loading || derived.totalUsers === null ? "—" : derived.totalUsers}
          icon="users"
        />
        <KpiCard
          label="Total Reservations"
          value={loading || !reservationReport ? "—" : derived.totalReservationCount}
          icon="calendar"
        />
      </section>

      <div className="sa-dash-grid">
        <div className="sa-dash-col sa-dash-col--main">
          <section className="sa-dash-panel sa-dash-latest-panel" aria-label="Latest colleges">
            <div className="sa-dash-panel-head">
              <h2 className="sa-dash-panel-title">Latest colleges</h2>
              <Link to="/super-admin/admins" className="sa-dash-latest-link">
                Go to Admin Appointments
                <Icon name="arrowRight" className="sa-dash-latest-link-icon" />
              </Link>
            </div>
            {panelErrors.colleges ? (
              <PanelError message={panelErrors.colleges} />
            ) : derived.latestColleges.length === 0 ? (
              <EmptyState variant="neutral" title="No colleges yet." />
            ) : (
              <div className="sa-dash-table-wrap sa-dash-latest">
                <table className="sa-dash-table sa-dash-latest-table">
                  <thead>
                    <tr>
                      <th>College</th>
                      <th className="sa-dash-ta-right">
                        <span className="sa-dash-latest-action-label">Action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {derived.latestColleges.map((c) => (
                      <tr key={c.college_id}>
                        <td>
                          <span className="sa-dash-latest-college">
                            <span className="sa-dash-latest-badge" aria-hidden="true">
                              {collegeInitials(c.college_name, c.college_code)}
                            </span>
                            <span className="sa-dash-latest-college-name">{c.college_name}</span>
                          </span>
                        </td>
                        <td className="sa-dash-ta-right">
                          <Link
                            to={`/super-admin/admins?college=${c.college_id}`}
                            className="sa-dash-latest-view"
                            aria-label={`View ${c.college_name}`}
                          >
                            <span className="sa-dash-latest-view-label">View</span>
                            <Icon name="chevron" className="sa-dash-latest-view-icon" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

        </div>

        <div className="sa-dash-col sa-dash-col--side">
          <section className="sa-dash-panel sa-dash-recent-panel" aria-label="Recent changes">
            <div className="sa-dash-panel-head">
              <h2 className="sa-dash-panel-title">Recent changes</h2>
              <Link to="/super-admin/audit-logs" className="sa-dash-link">
                Audit logs
              </Link>
            </div>
            {panelErrors.audit ? (
              <PanelError message={panelErrors.audit} />
            ) : auditLogs.length === 0 ? (
              <EmptyState variant="neutral" title="No recent changes." />
            ) : (
              <ul className="sa-dash-feed">
                {auditLogs.map((log) => {
                  const actor = log.actor_email
                    ? `${log.actor_first_name || ""} ${log.actor_last_name || ""}`.trim() ||
                      log.actor_email
                    : "System";
                  return (
                    <li key={log.log_id} className="sa-dash-feed-item">
                      <span
                        className={`sa-dash-feed-icon ${
                          log.action === "INSERT" || log.action === "ROOM_CREATE"
                            ? "sa-dash-feed-icon--create"
                            : log.action === "DELETE" || log.action === "ROOM_DELETE"
                            ? "sa-dash-feed-icon--danger"
                            : "sa-dash-feed-icon--update"
                        }`}
                        aria-hidden="true"
                      >
                        <Icon name="logs" />
                      </span>
                      <span className="sa-dash-feed-content">
                        <span className="sa-dash-feed-title">{humanizeTitle(log)}</span>
                        <span className="sa-dash-feed-meta">
                          {actor} · #{log.record_id}
                        </span>
                      </span>
                      <span className="sa-dash-feed-time">{relativeTime(log.changed_at)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}