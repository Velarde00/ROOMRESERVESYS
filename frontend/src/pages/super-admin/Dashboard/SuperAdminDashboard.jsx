import { useEffect, useState, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import Icon from "@/components/Icon.jsx";
import {
  getAllColleges,
  getCollegeAdmins,
  getSharedVenues,
  getMasterAuditLogs,
  getReservationReports,
} from "@/services/superAdminService.js";
import "./SuperAdminDashboard.css";

const QUICK_LINKS = [
  { to: "/super-admin/colleges", label: "Manage colleges", icon: "room" },
  { to: "/super-admin/admins", label: "Assign admins", icon: "users" },
  { to: "/super-admin/shared-venues", label: "Shared venues", icon: "grid" },
  { to: "/super-admin/audit-logs", label: "Audit logs", icon: "logs" },
];

const RESERVATION_STATUS_ORDER = ["PENDING", "APPROVED", "DONE", "REJECTED", "CANCELLED"];
const RESERVATION_STATUS_LABELS = {
  PENDING: "Pending",
  APPROVED: "Approved",
  DONE: "Completed",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

const ACTION_TABLE_TITLES = {
  colleges: "College updated",
  departments: "Program updated",
  rooms: "Room updated",
  room_details: "Room updated",
  users: "User updated",
  reservations: "Reservation updated",
  room_blackouts: "Blackout updated",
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
  ROOM_BLACKOUT_CREATE: "created",
  ROOM_BLACKOUT_DELETE: "deleted",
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

function initialsFor(first, last) {
  const a = (first || "").trim().charAt(0).toUpperCase();
  const b = (last || "").trim().charAt(0).toUpperCase();
  if (a || b) return `${a}${b}` || "?";
  return "?";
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

function truncate(text, max) {
  if (!text) return "";
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function CoverageRing({ percentage }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  return (
    <div
      className="sa-dash-ring"
      style={{ "--sa-dash-ring": `${clamped}%` }}
      role="img"
      aria-label={`Admin coverage ${clamped} percent`}
    >
      <span className="sa-dash-ring-value">{clamped}%</span>
    </div>
  );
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

function StatusSplitBar({ counts }) {
  const total = RESERVATION_STATUS_ORDER.reduce((sum, s) => sum + (counts[s] || 0), 0);
  return (
    <div className="sa-dash-res">
      <div className="sa-dash-res-bar" role="img" aria-label="Reservation status split">
        {RESERVATION_STATUS_ORDER.map((status) => {
          const count = counts[status] || 0;
          if (!count || !total) return null;
          const pct = (count / total) * 100;
          return (
            <span
              key={status}
              className={`sa-dash-res-seg sa-dash-res-seg--${status.toLowerCase()}`}
              style={{ width: `${pct}%` }}
              title={`${RESERVATION_STATUS_LABELS[status]}: ${count}`}
            />
          );
        })}
        {!total && <span className="sa-dash-res-seg sa-dash-res-seg--empty" style={{ width: "100%" }} />}
      </div>
      <div className="sa-dash-res-legend">
        {RESERVATION_STATUS_ORDER.map((status) => (
          <div key={status} className="sa-dash-res-leg">
            <span className={`sa-dash-res-dot sa-dash-res-dot--${status.toLowerCase()}`} />
            <span className="sa-dash-res-leg-label">{RESERVATION_STATUS_LABELS[status]}</span>
            <span className="sa-dash-res-leg-count">{counts[status] || 0}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function MonthlyTrendChart({ trends }) {
  const data = trends.slice(-6);
  const max = data.reduce((m, d) => Math.max(m, Number(d.total_reservations) || 0), 0);
  if (!data.length || max === 0) {
    return <EmptyState variant="neutral" title="No reservation activity yet." />;
  }
  return (
    <div className="sa-dash-chart">
      {data.map((row) => {
        const count = Number(row.total_reservations) || 0;
        const heightPct = max > 0 ? Math.max(4, (count / max) * 100) : 0;
        const [year, month] = row.month.split("-");
        const label = new Date(Number(year), Number(month) - 1, 1).toLocaleDateString([], {
          month: "short",
        });
        return (
          <div key={row.month} className="sa-dash-chart-col">
            <span className="sa-dash-chart-count">{count}</span>
            <div className="sa-dash-chart-bar-wrap">
              <div className="sa-dash-chart-bar" style={{ height: `${heightPct}%` }} />
            </div>
            <span className="sa-dash-chart-label">{label}</span>
          </div>
        );
      })}
    </div>
  );
}

function KpiCard({ label, value, subtext, children }) {
  return (
    <div className="sa-dash-kpi">
      <span className="sa-dash-kpi-label">{label}</span>
      <span className="sa-dash-kpi-value">{value}</span>
      {children}
      {subtext && <span className="sa-dash-kpi-sub">{subtext}</span>}
    </div>
  );
}

export default function SuperAdminDashboard() {
  const [colleges, setColleges] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [venues, setVenues] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [reservationReport, setReservationReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [panelErrors, setPanelErrors] = useState({});
  const [lastUpdated, setLastUpdated] = useState(null);
  const [collegeQuery, setCollegeQuery] = useState("");
  const [collegeStatus, setCollegeStatus] = useState("All");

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
      getSharedVenues(),
      getMasterAuditLogs({ limit: 8 }),
      getReservationReports(),
    ]);

    const [collegesRes, adminsRes, venuesRes, auditRes, reportRes] = results;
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

    if (venuesRes.status === "fulfilled") {
      setVenues(Array.isArray(venuesRes.value) ? venuesRes.value : []);
    } else {
      nextPanelErrors.venues = errorMessage(venuesRes.reason, "Failed to load shared venues.");
    }

    if (auditRes.status === "fulfilled") {
      const payload = auditRes.value || {};
      setAuditLogs(Array.isArray(payload.logs) ? payload.logs : []);
    } else {
      nextPanelErrors.audit = errorMessage(auditRes.reason, "Failed to load audit history.");
    }

    if (reportRes.status === "fulfilled") {
      setReservationReport(reportRes.value || null);
    } else {
      nextPanelErrors.reservation = errorMessage(reportRes.reason, "Failed to load reservation reports.");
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
    const coveredColleges = activeColleges.filter(
      (c) => c.admin_user_id && c.admin_status === "ACTIVE"
    );
    const uncoveredColleges = activeColleges.filter(
      (c) => !c.admin_user_id || c.admin_status !== "ACTIVE"
    );
    const suspendedCollegeAdmins = admins.filter(
      (a) => !a.is_super_admin && a.account_status === "SUSPENDED"
    );
    const coveragePercentage =
      activeColleges.length > 0
        ? (coveredColleges.length / activeColleges.length) * 100
        : 0;

    const totalPrograms = colleges.reduce((acc, c) => acc + (Number(c.department_count) || 0), 0);

    const sharedVenueCounts = { ACTIVE: 0, MAINTENANCE: 0, INACTIVE: 0 };
    venues.forEach((v) => {
      const status = v.status || "INACTIVE";
      if (status in sharedVenueCounts) sharedVenueCounts[status] += 1;
      else sharedVenueCounts.INACTIVE += 1;
    });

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

    const pendingReservationCount = reservationStatusCounts.PENDING || 0;
    const approvedReservationCount = reservationStatusCounts.APPROVED || 0;
    const totalReservationCount = RESERVATION_STATUS_ORDER.reduce(
      (sum, s) => sum + (reservationStatusCounts[s] || 0),
      0
    );

    const sortedMonthlyTrends =
      reservationReport && Array.isArray(reservationReport.monthlyTrends)
        ? [...reservationReport.monthlyTrends].sort((a, b) =>
            String(a.month).localeCompare(String(b.month))
          )
        : [];

    const topRooms =
      reservationReport && Array.isArray(reservationReport.roomUtilization)
        ? reservationReport.roomUtilization
            .filter((r) => (Number(r.total_reservations) || 0) > 0)
            .sort((a, b) => (Number(b.total_reservations) || 0) - (Number(a.total_reservations) || 0))
            .slice(0, 3)
        : [];

    const attentionItems = [];
    uncoveredColleges.forEach((c) => {
      attentionItems.push({
        id: `uncovered-${c.college_id}`,
        severity: "danger",
        title: `No active admin for ${c.college_name}`,
        meta: c.college_code,
        to: "/super-admin/admins",
        cta: "Assign",
      });
    });
    suspendedCollegeAdmins.forEach((a) => {
      attentionItems.push({
        id: `suspended-${a.user_id}`,
        severity: "danger",
        title: `${a.first_name || ""} ${a.last_name || ""}`.trim() || a.email || "Admin suspended",
        meta: "Suspended admin",
        to: "/super-admin/admins",
        cta: "Review",
      });
    });
    inactiveColleges.forEach((c) => {
      attentionItems.push({
        id: `inactive-college-${c.college_id}`,
        severity: "warning",
        title: `${c.college_name} is inactive`,
        meta: c.college_code,
        to: "/super-admin/colleges",
        cta: "Manage",
      });
    });
    venues
      .filter((v) => v.status === "MAINTENANCE" || v.status === "INACTIVE")
      .forEach((v) => {
        attentionItems.push({
          id: `venue-${v.room_id}`,
          severity: "warning",
          title: `${v.room_name} (${v.status})`,
          meta: v.location || v.room_type,
          to: "/super-admin/shared-venues",
          cta: "Manage",
        });
      });

    const severityRank = { danger: 0, warning: 1 };
    const sortedAttentionItems = attentionItems
      .map((item, index) => ({ item, index }))
      .sort((a, b) => {
        const diff = severityRank[a.item.severity] - severityRank[b.item.severity];
        return diff !== 0 ? diff : a.index - b.index;
      })
      .map((entry) => entry.item);

    const needsAttention =
      uncoveredColleges.length > 0 ||
      suspendedCollegeAdmins.length > 0 ||
      inactiveColleges.length > 0;

    return {
      activeColleges,
      inactiveColleges,
      coveredColleges,
      uncoveredColleges,
      suspendedCollegeAdmins,
      coveragePercentage,
      totalPrograms,
      sharedVenueCounts,
      reservationStatusCounts,
      pendingReservationCount,
      approvedReservationCount,
      totalReservationCount,
      sortedMonthlyTrends,
      topRooms,
      sortedAttentionItems,
      needsAttention,
    };
  }, [colleges, admins, venues, reservationReport]);

  const filteredColleges = useMemo(() => {
    const query = collegeQuery.trim().toLowerCase();
    return colleges.filter((c) => {
      const statusOk =
        collegeStatus === "All" ||
        (collegeStatus === "Active" && c.is_active === true) ||
        (collegeStatus === "Inactive" && c.is_active !== true);
      if (!statusOk) return false;
      if (!query) return true;
      const haystack = [
        c.college_name,
        c.college_code,
        c.admin_first_name,
        c.admin_last_name,
        c.admin_email,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [colleges, collegeQuery, collegeStatus]);

  const handleRefresh = () => {
    loadData({ manual: true });
  };

  const activeVenueTotal = venues.length;
  const sharedVenuesNeedingAttention = venues.filter(
    (v) => v.status === "MAINTENANCE" || v.status === "INACTIVE"
  );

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
          <p className="sa-dash-subtitle">
            Monitor college coverage, shared venues, reservations, and system changes.
          </p>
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
              {derived.needsAttention ? "Needs attention" : "Operational"}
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
          label="Active colleges"
          value={loading ? "—" : derived.activeColleges.length}
          subtext={
            derived.inactiveColleges.length
              ? `${derived.inactiveColleges.length} inactive`
              : `of ${colleges.length} total colleges`
          }
        />
        <KpiCard
          label="Academic programs"
          value={loading ? "—" : derived.totalPrograms}
          subtext={`across ${colleges.length} colleges`}
        />
        <KpiCard
          label="Admin coverage"
          value={loading ? "—" : `${Math.round(derived.coveragePercentage)}%`}
          subtext={`${derived.coveredColleges.length} of ${derived.activeColleges.length} active colleges covered`}
        >
          <div className="sa-dash-kpi-progress" aria-hidden="true">
            <span style={{ width: `${derived.coveragePercentage}%` }} />
          </div>
        </KpiCard>
        <KpiCard
          label="Pending reservations"
          value={loading ? "—" : reservationReport ? derived.pendingReservationCount : "—"}
          subtext={
            reservationReport
              ? `${derived.approvedReservationCount} approved · ${derived.totalReservationCount} total bookings`
              : "Reservation insights unavailable"
          }
        />
      </section>

      <div className="sa-dash-grid">
        <div className="sa-dash-col sa-dash-col--main">
          <section className="sa-dash-panel" aria-label="Governance coverage">
            <div className="sa-dash-panel-head">
              <h2 className="sa-dash-panel-title">Governance coverage</h2>
            </div>
            {panelErrors.colleges ? (
              <PanelError message={panelErrors.colleges} />
            ) : (
              <div className="sa-dash-coverage">
                <div className="sa-dash-coverage-ring">
                  <CoverageRing percentage={derived.coveragePercentage} />
                </div>
                <div className="sa-dash-coverage-legend">
                  <div className="sa-dash-coverage-item">
                    <span className="sa-dash-coverage-dot sa-dash-coverage-dot--ok" />
                    <span className="sa-dash-coverage-label">Covered colleges</span>
                    <span className="sa-dash-coverage-count">
                      {derived.coveredColleges.length}
                    </span>
                  </div>
                  <div className="sa-dash-coverage-item">
                    <span className="sa-dash-coverage-dot sa-dash-coverage-dot--warn" />
                    <span className="sa-dash-coverage-label">Colleges needing an admin</span>
                    <span className="sa-dash-coverage-count">
                      {derived.uncoveredColleges.length}
                    </span>
                  </div>
                  <div className="sa-dash-coverage-item">
                    <span className="sa-dash-coverage-dot sa-dash-coverage-dot--danger" />
                    <span className="sa-dash-coverage-label">
                      Suspended college admin accounts
                    </span>
                    <span className="sa-dash-coverage-count">
                      {derived.suspendedCollegeAdmins.length}
                    </span>
                  </div>
                  <div className="sa-dash-coverage-item">
                    <span className="sa-dash-coverage-dot sa-dash-coverage-dot--muted" />
                    <span className="sa-dash-coverage-label">Inactive colleges</span>
                    <span className="sa-dash-coverage-count">
                      {derived.inactiveColleges.length}
                    </span>
                  </div>
                </div>
              </div>
            )}
            {panelErrors.colleges ? null : (
              <div className="sa-dash-uncovered">
                <h3 className="sa-dash-subhead">Colleges without an active admin</h3>
                {derived.uncoveredColleges.length === 0 ? (
                  <EmptyState
                    variant="success"
                    title="All active colleges have an active administrator."
                  />
                ) : (
                  <ul className="sa-dash-list">
                    {derived.uncoveredColleges.slice(0, 4).map((c) => (
                      <li key={c.college_id} className="sa-dash-list-item">
                        <span className="sa-dash-list-main">
                          <span className="sa-dash-code-badge">{c.college_code}</span>
                          {c.college_name}
                        </span>
                        <Link to="/super-admin/admins" className="sa-dash-link">
                          Assign
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          <section className="sa-dash-panel" aria-label="Needs attention">
            <div className="sa-dash-panel-head">
              <h2 className="sa-dash-panel-title">Needs attention</h2>
            </div>
            {derived.sortedAttentionItems.length === 0 ? (
              <EmptyState variant="success" title="Nothing needs attention." />
            ) : (
              <>
                <ul className="sa-dash-attention">
                  {derived.sortedAttentionItems.slice(0, 4).map((item) => (
                    <li
                      key={item.id}
                      className={`sa-dash-attention-item sa-dash-attention-item--${item.severity}`}
                    >
                      <span className="sa-dash-attention-main">
                        <span className="sa-dash-attention-title">{item.title}</span>
                        {item.meta && <span className="sa-dash-attention-meta">{item.meta}</span>}
                      </span>
                      <Link to={item.to} className="sa-dash-link">
                        {item.cta}
                      </Link>
                    </li>
                  ))}
                </ul>
                {derived.sortedAttentionItems.length > 4 && (
                  <div className="sa-dash-attention-more">
                    <Link
                      to={
                        derived.uncoveredColleges.length > 0 ||
                        derived.suspendedCollegeAdmins.length > 0
                          ? "/super-admin/admins"
                          : "/super-admin/colleges"
                      }
                      className="sa-dash-link"
                    >
                      View all
                    </Link>
                  </div>
                )}
              </>
            )}
          </section>

          <section className="sa-dash-panel" aria-label="College portfolio">
            <div className="sa-dash-panel-head">
              <h2 className="sa-dash-panel-title">College portfolio</h2>
              <span className="sa-dash-count-tag">{colleges.length}</span>
            </div>
            <div className="sa-dash-tools">
              <div className="sa-dash-search">
                <Icon name="users" className="sa-dash-search-icon" />
                <input
                  type="search"
                  className="sa-dash-input"
                  placeholder="Search college, code, or admin…"
                  value={collegeQuery}
                  onChange={(e) => setCollegeQuery(e.target.value)}
                  aria-label="Search colleges"
                />
              </div>
              <div className="sa-dash-filters" role="group" aria-label="Filter by status">
                {["All", "Active", "Inactive"].map((status) => (
                  <button
                    key={status}
                    type="button"
                    className="sa-dash-filter-btn"
                    aria-pressed={collegeStatus === status}
                    onClick={() => setCollegeStatus(status)}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
            {panelErrors.colleges ? (
              <PanelError message={panelErrors.colleges} />
            ) : filteredColleges.length === 0 ? (
              <EmptyState
                variant="neutral"
                title="No colleges match your search."
                message="Try a different term or filter."
              />
            ) : (
              <div className="sa-dash-table-wrap">
                <table className="sa-dash-table">
                  <thead>
                    <tr>
                      <th>College</th>
                      <th>Programs</th>
                      <th>Rooms</th>
                      <th>Administrator</th>
                      <th className="sa-dash-ta-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredColleges.map((c) => {
                      const hasActiveAdmin = c.admin_user_id && c.admin_status === "ACTIVE";
                      const adminStatus = c.admin_user_id
                        ? c.admin_status === "ACTIVE"
                          ? "Active"
                          : c.admin_status === "SUSPENDED"
                          ? "Suspended"
                          : "Unassigned"
                        : "Unassigned";
                      const initials = initialsFor(c.admin_first_name, c.admin_last_name);
                      return (
                        <tr key={c.college_id}>
                          <td>
                            <div className="sa-dash-college">
                              <span className="sa-dash-code-badge">{c.college_code}</span>
                              <div className="sa-dash-college-text">
                                <span className="sa-dash-college-name">{c.college_name}</span>
                                {c.description && (
                                  <span className="sa-dash-college-desc">
                                    {truncate(c.description, 60)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>{c.department_count ?? 0}</td>
                          <td>{c.room_count ?? 0}</td>
                          <td>
                            {hasActiveAdmin || c.admin_user_id ? (
                              <div className="sa-dash-admin">
                                <span className="sa-dash-avatar" aria-hidden="true">
                                  {initials}
                                </span>
                                <span className="sa-dash-admin-text">
                                  <span className="sa-dash-admin-name">
                                    {c.admin_first_name || ""} {c.admin_last_name || ""}
                                  </span>
                                  <span className="sa-dash-admin-email">{c.admin_email}</span>
                                </span>
                                <span className={`sa-dash-badge sa-dash-badge--${adminStatus.toLowerCase()}`}>
                                  {adminStatus}
                                </span>
                              </div>
                            ) : (
                              <span className="sa-dash-badge sa-dash-badge--unassigned">
                                Unassigned
                              </span>
                            )}
                          </td>
                          <td className="sa-dash-ta-right">
                            {hasActiveAdmin ? (
                              <Link to="/super-admin/colleges" className="sa-dash-link">
                                Manage
                              </Link>
                            ) : (
                              <Link to="/super-admin/admins" className="sa-dash-link">
                                Assign admin
                              </Link>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="sa-dash-col sa-dash-col--side">
          <section className="sa-dash-panel" aria-label="Shared venues">
            <div className="sa-dash-panel-head">
              <h2 className="sa-dash-panel-title">Shared venues</h2>
              <Link to="/super-admin/shared-venues" className="sa-dash-link">
                Manage
              </Link>
            </div>
            {panelErrors.venues ? (
              <PanelError message={panelErrors.venues} />
            ) : (
              <>
                <div className="sa-dash-venue-counts">
                  <span className="sa-dash-venue-count">
                    <span className="sa-dash-venue-dot sa-dash-venue-dot--active" />
                    {derived.sharedVenueCounts.ACTIVE} active
                  </span>
                  <span className="sa-dash-venue-count">
                    <span className="sa-dash-venue-dot sa-dash-venue-dot--maintenance" />
                    {derived.sharedVenueCounts.MAINTENANCE} maintenance
                  </span>
                  <span className="sa-dash-venue-count">
                    <span className="sa-dash-venue-dot sa-dash-venue-dot--inactive" />
                    {derived.sharedVenueCounts.INACTIVE} inactive
                  </span>
                </div>
                {activeVenueTotal === 0 ? (
                  <EmptyState variant="neutral" title="No shared venues configured." />
                ) : sharedVenuesNeedingAttention.length === 0 ? (
                  <EmptyState variant="success" title="All shared venues are active." />
                ) : (
                  <ul className="sa-dash-venues">
                    {sharedVenuesNeedingAttention.map((v) => (
                      <li key={v.room_id} className="sa-dash-venue-item">
                        <span className="sa-dash-venue-main">
                          <span className="sa-dash-venue-name">{v.room_name}</span>
                          <span className="sa-dash-venue-meta">
                            {[v.room_type, v.location].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span
                          className={`sa-dash-badge sa-dash-badge--${
                            v.status === "MAINTENANCE" ? "warning" : "muted"
                          }`}
                        >
                          {v.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>

          <section className="sa-dash-panel" aria-label="Reservation pulse">
            <div className="sa-dash-panel-head">
              <h2 className="sa-dash-panel-title">Reservation pulse</h2>
              <span className="sa-dash-count-tag">All-time</span>
            </div>
            {panelErrors.reservation ? (
              <PanelError message={panelErrors.reservation} />
            ) : !reservationReport ? (
              <EmptyState
                variant="neutral"
                title="Reservation insights unavailable"
                message="Could not load reservation reports."
              />
            ) : (
              <>
                <div className="sa-dash-res-section">
                  <h3 className="sa-dash-subhead">Status split</h3>
                  {derived.totalReservationCount === 0 ? (
                    <EmptyState variant="neutral" title="No reservations yet." />
                  ) : (
                    <StatusSplitBar counts={derived.reservationStatusCounts} />
                  )}
                </div>
                <div className="sa-dash-res-section">
                  <h3 className="sa-dash-subhead">Monthly trend</h3>
                  <MonthlyTrendChart trends={derived.sortedMonthlyTrends} />
                </div>
                <div className="sa-dash-res-section">
                  <h3 className="sa-dash-subhead">Top rooms</h3>
                  {derived.topRooms.length === 0 ? (
                    <EmptyState variant="neutral" title="No reservation activity yet." />
                  ) : (
                    <ul className="sa-dash-top-rooms">
                      {derived.topRooms.map((room) => (
                        <li key={room.room_id} className="sa-dash-top-room">
                          <span className="sa-dash-top-room-main">
                            <span className="sa-dash-top-room-name">{room.room_name}</span>
                            <span className="sa-dash-top-room-type">{room.room_type}</span>
                          </span>
                          <span className="sa-dash-top-room-count">
                            {room.total_reservations}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </section>

          <section className="sa-dash-panel" aria-label="Recent changes">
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