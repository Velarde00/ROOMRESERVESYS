import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import Icon from "@/components/Icon.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import useLivePolling from "@/hooks/useLivePolling.js";
import {
  getAllColleges,
  getCollegeAdmins,
  getMasterAuditLogs,
  getReservationReports,
  getReservationAnalytics,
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

// Dashboard tables have little room, so "College of Computer Studies" reads as
// "Computer Studies". Full names stay in the page titles and aria labels.
function shortCollegeName(name) {
  if (!name) return name;
  const stripped = name
    .replace(/^(college\s+of|college)\s+/i, "")
    .replace(/^the\s+/i, "")
    .trim();
  return stripped || name;
}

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

function SummaryMetric({ label, value }) {
  return (
    <div className="sa-dash-summary-item">
      <span className="sa-dash-kpi-label">{label}</span>
      <span className="sa-dash-kpi-value">{value}</span>
    </div>
  );
}

function formatCount(value) {
  return new Intl.NumberFormat().format(Number(value) || 0);
}

function trendLabel(bucket, windowKey, index, compact = false) {
  const date = new Date(bucket.bucket_start);
  if (windowKey === "24h") {
    return index % (compact ? 6 : 4) === 0
      ? date.toLocaleTimeString([], { hour: "numeric" })
      : "";
  }
  if (windowKey === "7d") {
    return date.toLocaleDateString([], { weekday: "short" });
  }
  return index % (compact ? 7 : 5) === 0 || index === 29
    ? date.toLocaleDateString([], { month: "short", day: "numeric" })
    : "";
}

function trendBucketLabel(bucket, windowKey) {
  const date = new Date(bucket.bucket_start);
  if (windowKey === "24h") {
    const time = date.toLocaleTimeString([], { hour: "numeric" });
    return `${date.toLocaleDateString([], { weekday: "short" })} ${time}`;
  }
  return date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

function ReservationTrend({ analytics, windowKey, onWindowChange, loading }) {
  const buckets = analytics?.trend?.buckets || [];
  const [activePoint, setActivePoint] = useState(null);

  // The SVG is drawn in real pixels rather than a fixed 760-wide viewBox, so the
  // axis text keeps its size on phones instead of shrinking with the card.
  const chartRef = useRef(null);
  const [chartBoxWidth, setChartBoxWidth] = useState(0);
  useEffect(() => {
    const node = chartRef.current;
    if (!node || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect?.width;
      if (nextWidth) setChartBoxWidth(Math.round(nextWidth));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // The selection is tagged with its window, so switching 24H/7D/30D drops it
  // without needing an effect to reset state.
  const activeIndex =
    activePoint && activePoint.window === windowKey ? activePoint.index : null;

  const values = buckets.flatMap((bucket) => [
    Number(bucket.current_count) || 0,
    Number(bucket.previous_count) || 0,
  ]);
  const maxValue = Math.max(1, ...values);
  const width = Math.max(280, chartBoxWidth || 760);
  const compact = width < 560;
  const height = compact ? 220 : Math.round((width * 230) / 760);
  const top = compact ? 14 : 18;
  const bottom = height - (compact ? 30 : 40);
  const left = compact ? 34 : 42;
  const right = width - (compact ? 10 : 16);
  const pointFor = (value, index) => ({
    x: left + (buckets.length <= 1 ? 0 : (index * (right - left)) / (buckets.length - 1)),
    y: bottom - ((Number(value) || 0) / maxValue) * (bottom - top),
  });
  const currentPoints = buckets.map((bucket, index) => pointFor(bucket.current_count, index));
  const previousPoints = buckets.map((bucket, index) => pointFor(bucket.previous_count, index));
  const linePath = (points) => points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");
  const areaPath = (points) => `${linePath(points)} L ${points[points.length - 1].x} ${bottom} L ${points[0].x} ${bottom} Z`;

  // The green current-period line is only drawn where the current period actually
  // has reservations. Otherwise it lies flat on zero and hides the red previous
  // period dashes underneath it. One neighbour either side is kept so an isolated
  // spike still shows its rise and fall.
  const hasCurrentActivity = (index) => (Number(buckets[index].current_count) || 0) > 0;
  const keepCurrent = buckets.map((_, index) =>
    hasCurrentActivity(index) ||
    (index > 0 && hasCurrentActivity(index - 1)) ||
    (index + 1 < buckets.length && hasCurrentActivity(index + 1))
  );
  const currentSegments = [];
  let currentRun = [];
  keepCurrent.forEach((keep, index) => {
    if (keep) {
      currentRun.push(index);
    } else if (currentRun.length) {
      currentSegments.push(currentRun);
      currentRun = [];
    }
  });
  if (currentRun.length) currentSegments.push(currentRun);

  const currentPaths = currentSegments
    .map((segment) => segment.map((index) => currentPoints[index]))
    .filter((points) => points.length > 1);
  const previousPath = linePath(previousPoints);
  const activeBucket = activeIndex === null ? null : buckets[activeIndex];
  const activeCurrent = activeIndex === null ? null : currentPoints[activeIndex];
  const activePrevious = activeIndex === null ? null : previousPoints[activeIndex];
  const activeLeftPercent = activeCurrent
    ? Math.min(88, Math.max(12, (activeCurrent.x / width) * 100))
    : 0;

  const handlePointPointer = (event) => {
    if (!buckets.length) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const xUser = ((event.clientX - rect.left) / rect.width) * width;
    const ratio = (xUser - left) / (right - left);
    const index = Math.round(ratio * (buckets.length - 1));
    setActivePoint({
      index: Math.min(buckets.length - 1, Math.max(0, index)),
      window: windowKey,
    });
  };
  return (
    <section className="sa-dash-panel sa-dash-trend-panel" aria-labelledby="sa-dash-trend-title">
      <div className="sa-dash-panel-head sa-dash-analytics-head">
        <div>
          <h2 className="sa-dash-panel-title" id="sa-dash-trend-title">Reservation activity</h2>
        </div>
        <div className="sa-dash-period-control" role="group" aria-label="Trend time window">
          {[
            ["24h", "24H"],
            ["7d", "7D"],
            ["30d", "30D"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={windowKey === value}
              onClick={() => onWindowChange(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading && !analytics ? (
        <p className="sa-dash-analytics-loading" role="status">Loading reservation trend…</p>
      ) : buckets.length === 0 ? (
        <EmptyState variant="neutral" title="No reservation activity in this period." />
      ) : (
        <>
          <div className="sa-dash-trend-chart" ref={chartRef} style={{ height: `${height}px` }}>
            <svg
              key={`trend-${windowKey}-${buckets.length}`}
              viewBox={`0 0 ${width} ${height}`}
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label="Reservation counts by time bucket for the current and previous periods"
              onPointerMove={handlePointPointer}
              onPointerDown={handlePointPointer}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") setActivePoint(null);
              }}
              style={{ touchAction: "pan-y" }}
            >
              {(compact ? [0, 1, 2] : [0, 1, 2, 3]).map((line, _, ticks) => {
                const steps = ticks.length - 1;
                const y = top + ((bottom - top) * line) / steps;
                const label = Math.round(maxValue * (1 - line / steps));
                return (
                  <g key={line}>
                    <line x1={left} x2={right} y1={y} y2={y} className="sa-dash-chart-gridline" />
                    <text x={left - 8} y={y + 4} textAnchor="end" className="sa-dash-chart-axis">
                      {formatCount(label)}
                    </text>
                  </g>
                );
              })}
              {currentPaths.map((points, index) => (
                <path
                  key={`area-${index}`}
                  d={areaPath(points)}
                  className="sa-dash-chart-area"
                />
              ))}
              <path d={previousPath} className="sa-dash-chart-line sa-dash-chart-line--previous" />
              {currentPaths.map((points, index) => (
                <path
                  key={`current-${index}`}
                  d={linePath(points)}
                  className="sa-dash-chart-line sa-dash-chart-line--current"
                />
              ))}
              {activeCurrent && activePrevious && (
                <g aria-hidden="true">
                  <line
                    x1={activeCurrent.x}
                    x2={activeCurrent.x}
                    y1={top}
                    y2={bottom}
                    className="sa-dash-chart-crosshair"
                  />
                  <circle
                    cx={activePrevious.x}
                    cy={activePrevious.y}
                    r="3.5"
                    className="sa-dash-chart-dot sa-dash-chart-dot--previous"
                  />
                  <circle
                    cx={activeCurrent.x}
                    cy={activeCurrent.y}
                    r="4"
                    className="sa-dash-chart-dot sa-dash-chart-dot--current"
                  />
                </g>
              )}
              {buckets.map((bucket, index) => {
                const label = trendLabel(bucket, windowKey, index, compact);
                return label ? (
                  <text
                    key={bucket.bucket_start}
                    x={currentPoints[index].x}
                    y={height - 8}
                    textAnchor="middle"
                    className="sa-dash-chart-axis"
                  >
                    {label}
                  </text>
                ) : null;
              })}
            </svg>
            {activeBucket && activeCurrent && (
              <div
                className="sa-dash-chart-tooltip"
                style={{
                  left: `${activeLeftPercent}%`,
                  top: `${(activeCurrent.y / height) * 100}%`,
                }}
              >
                <span className="sa-dash-chart-tooltip-date">
                  {trendBucketLabel(activeBucket, windowKey)}
                </span>
                <span className="sa-dash-chart-tooltip-row">
                  <i className="sa-dash-chart-tooltip-dot sa-dash-chart-tooltip-dot--current" />
                  Reservations
                  <strong>{formatCount(activeBucket.current_count)}</strong>
                </span>
                <span className="sa-dash-chart-tooltip-row">
                  <i className="sa-dash-chart-tooltip-dot sa-dash-chart-tooltip-dot--previous" />
                  Previous
                  <strong>{formatCount(activeBucket.previous_count)}</strong>
                </span>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default function SuperAdminDashboard() {
  const [colleges, setColleges] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [reservationReport, setReservationReport] = useState(null);
  const [users, setUsers] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [panelErrors, setPanelErrors] = useState({});
  const [lastUpdated, setLastUpdated] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState("");
  const [analyticsFilters, setAnalyticsFilters] = useState({
    window: "7d",
    venue_scope: "all",
  });

  const loadData = useCallback(async ({ background = false } = {}) => {
    if (!background) {
      setLoading(true);
      setLoadError("");
      setPanelErrors({});
    }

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

    if (collegesRes.status === "rejected" && adminsRes.status === "rejected" && !background) {
      setLoadError("Unable to load governance data. Please try again.");
    }

    if (background && (collegesRes.status === "fulfilled" || adminsRes.status === "fulfilled")) {
      setLoadError("");
    }

    setPanelErrors(nextPanelErrors);
    setLastUpdated(new Date());
    if (!background) setLoading(false);
  }, []);

  useEffect(() => {
    const loadDataAsync = async () => {
      await loadData();
    };
    loadDataAsync();
  }, [loadData]);

  const loadAnalytics = useCallback(async () => {
    try {
      const report = await getReservationAnalytics(analyticsFilters);
      setAnalytics(report);
      setAnalyticsError("");
    } catch (error) {
      setAnalyticsError(errorMessage(error, "Failed to load reservation analytics."));
    } finally {
      setAnalyticsLoading(false);
    }
  }, [analyticsFilters]);

  useEffect(() => {
    let active = true;
    const fetchAnalytics = async () => {
      try {
        const report = await getReservationAnalytics(analyticsFilters);
        if (active) {
          setAnalytics(report);
          setAnalyticsError("");
        }
      } catch (error) {
        if (active) setAnalyticsError(errorMessage(error, "Failed to load reservation analytics."));
      } finally {
        if (active) setAnalyticsLoading(false);
      }
    };

    fetchAnalytics();
    return () => {
      active = false;
    };
  }, [analyticsFilters]);

  useLivePolling({
    poll: () => Promise.all([
      loadData({ background: true }),
      loadAnalytics(),
    ]),
  });

  const updateAnalyticsFilter = (key, value) => {
    setAnalyticsLoading(true);
    setAnalyticsFilters((current) => ({ ...current, [key]: value }));
  };

  // Only the top five are shown, and they are re-ranked from the data each load so
  // the leaderboard follows whoever is on top instead of a fixed list.
  const rankings = useMemo(() => {
    const topFive = (rows, key) => [...(rows || [])]
      .sort((a, b) => (Number(b[key]) || 0) - (Number(a[key]) || 0))
      .slice(0, 5);
    const topColleges = topFive(analytics?.colleges, "total_reservations");
    return {
      colleges: topColleges,
      collegeMax: Math.max(1, ...topColleges.map((entry) => Number(entry.total_reservations) || 0)),
      venues: topFive(analytics?.venues?.rows, "total_reservations"),
    };
  }, [analytics]);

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
      <header className="sa-dash-header role-page-header">
        <div className="sa-dash-header-main role-page-header-main">
          <p className="sa-dash-eyebrow role-page-eyebrow">Super Admin</p>
          <PageHeading className="sa-dash-title role-page-title" icon="grid">Dashboard</PageHeading>
          <div className="sa-dash-quick">
            {QUICK_LINKS.map((link) => (
              <Link key={link.to} to={link.to} className="sa-dash-quick-link">
                <Icon name={link.icon} className="sa-dash-quick-icon" />
                {link.label}
              </Link>
            ))}
          </div>
        </div>
        <div className="sa-dash-header-side role-page-header-side">
          <div className="sa-dash-status">
            <span className="sa-dash-updated">{formatUpdated(lastUpdated)}</span>
          </div>
        </div>
      </header>

      {loadError && <PanelError message={loadError} />}

      <section className="sa-dash-summary" aria-label="Key metrics">
        <SummaryMetric
          label="Total Colleges"
          value={loading ? "—" : colleges.length}
        />
        <SummaryMetric
          label="Total Academic Programs"
          value={loading ? "—" : derived.totalPrograms}
        />
        <SummaryMetric
          label="Total Users"
          value={loading || derived.totalUsers === null ? "—" : derived.totalUsers}
        />
        <SummaryMetric
          label="Total Reservations"
          value={loading || !reservationReport ? "—" : derived.totalReservationCount}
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
                            <span className="sa-dash-latest-college-name">{shortCollegeName(c.college_name)}</span>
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
              <Link to="/super-admin/audit-logs" className="sa-dash-latest-link">
                Go to Audit logs
                <Icon name="arrowRight" className="sa-dash-latest-link-icon" />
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

      <div className="sa-dash-analytics">
        <ReservationTrend
          analytics={analytics}
          windowKey={analyticsFilters.window}
          loading={analyticsLoading}
          onWindowChange={(value) => updateAnalyticsFilter("window", value)}
        />
        {analyticsError && (
          <div className="sa-dash-analytics-error" role="alert">
            <PanelError message={analyticsError} />
            <button
              type="button"
              className="sa-dash-btn"
              onClick={() => {
                setAnalyticsLoading(true);
                loadAnalytics();
              }}
            >
              Retry analytics
            </button>
          </div>
        )}
        <div className="sa-dash-analytics-grid">
          <section className="sa-dash-panel" aria-labelledby="sa-dash-college-comparison-title">
            <div className="sa-dash-panel-head sa-dash-analytics-head">
              <div>
                <h2 className="sa-dash-panel-title" id="sa-dash-college-comparison-title">
                  Reservations by college
                </h2>
                <p className="sa-dash-analytics-description">All-time totals by the reserving user’s college.</p>
              </div>
              <Link to="/super-admin/colleges" className="sa-dash-latest-link">
                Go to Colleges &amp; Programs
                <Icon name="arrowRight" className="sa-dash-latest-link-icon" />
              </Link>
            </div>
            {analyticsLoading && !analytics ? (
              <p className="sa-dash-analytics-loading" role="status">Loading college totals…</p>
            ) : analyticsError && !analytics ? (
              <EmptyState variant="error" title="College comparison unavailable." />
            ) : !analytics || analytics.colleges.length === 0 ? (
              <EmptyState variant="neutral" title="No college reservation data yet." />
            ) : (
              <>
                <div className="sa-dash-rank-head" aria-hidden="true">
                  <span>College</span>
                  <span>Reservations</span>
                </div>
                <ol className="sa-dash-rank-list">
                  {rankings.colleges.map((college) => {
                    const max = rankings.collegeMax;
                    const count = Number(college.total_reservations) || 0;
                    return (
                      <li key={college.college_id ?? `college-${college.college_name}`} className="sa-dash-rank-item">
                        <div className="sa-dash-rank-line">
                          <span className="sa-dash-rank-name">{shortCollegeName(college.college_name)}</span>
                          <strong>{formatCount(count)}</strong>
                        </div>
                        <div
                          className="sa-dash-rank-track"
                          role="meter"
                          aria-label={`${college.college_name}: ${count} reservations`}
                          aria-valuemin="0"
                          aria-valuemax={max}
                          aria-valuenow={count}
                        >
                          <span style={{ width: `${(count / max) * 100}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
          </section>

          <section className="sa-dash-panel" aria-labelledby="sa-dash-venue-ranking-title">
            <div className="sa-dash-panel-head sa-dash-analytics-head">
              <div>
                <h2 className="sa-dash-panel-title" id="sa-dash-venue-ranking-title">Most-booked venues</h2>
                <p className="sa-dash-analytics-description">Ranked by all-time reservation count.</p>
              </div>
              <Link to="/super-admin/colleges#reservations" className="sa-dash-latest-link">
                Go to Reservations by college
                <Icon name="arrowRight" className="sa-dash-latest-link-icon" />
              </Link>
            </div>
            {analyticsLoading && !analytics ? (
              <p className="sa-dash-analytics-loading" role="status">Loading venue rankings…</p>
            ) : rankings.venues.length ? (
              <>
                <div className="sa-dash-rank-head" aria-hidden="true">
                  <span>Venue</span>
                  <span>Reservations</span>
                </div>
                <ol className="sa-dash-venue-list">
                  {rankings.venues.map((venue, index) => (
                    <li key={venue.room_id} className="sa-dash-venue-row">
                      <span className="sa-dash-venue-rank">{String(index + 1).padStart(2, "0")}</span>
                      <span className="sa-dash-venue-info">
                        <strong>{venue.room_name}</strong>
                        <span>{venue.is_shared ? "Shared venue" : shortCollegeName(venue.college_name) || "College venue"} · {venue.location}</span>
                      </span>
                      <strong className="sa-dash-venue-count">{formatCount(venue.total_reservations)}</strong>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <EmptyState variant="neutral" title="No booked venues match this scope." />
            )}
          </section>
        </div>

        <section className="sa-dash-panel" aria-labelledby="sa-dash-user-ranking-title">
          <div className="sa-dash-panel-head sa-dash-user-panel-head">
            <div>
              <h2 className="sa-dash-panel-title" id="sa-dash-user-ranking-title">Reservation activity by user</h2>
              <p className="sa-dash-analytics-description">
                Top five users by all-time reservation count across all colleges.
              </p>
            </div>
            <Link to="/super-admin/admins" className="sa-dash-latest-link">
              Go to Appointments
              <Icon name="arrowRight" className="sa-dash-latest-link-icon" />
            </Link>
          </div>
          {analyticsLoading && !analytics ? (
            <p className="sa-dash-analytics-loading" role="status">Loading user rankings…</p>
          ) : analyticsError && !analytics ? (
            <PanelError message={analyticsError} />
          ) : !analytics?.users?.rows?.length ? (
            <EmptyState variant="neutral" title="No users have matching reservations." />
          ) : (
            <div
              className="sa-dash-table-wrap sa-dash-user-table-wrap"
              role="region"
              aria-label="Top five users ranked by reservation count"
              tabIndex={0}
            >
              <table className="sa-dash-table sa-dash-user-table">
                <thead>
                  <tr>
                    <th>School ID</th>
                    <th>Name</th>
                    <th>College</th>
                    <th>Program</th>
                    <th className="sa-dash-ta-right">Reservations</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.users.rows.slice(0, 5).map((user) => (
                    <tr key={user.user_id}>
                      <td>{user.school_id || "—"}</td>
                      <td>{user.name}</td>
                      <td>{shortCollegeName(user.college_name) || "—"}</td>
                      <td>{user.program_name || "—"}</td>
                      <td className="sa-dash-ta-right">{formatCount(user.total_reservations)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

    </main>
  );
}