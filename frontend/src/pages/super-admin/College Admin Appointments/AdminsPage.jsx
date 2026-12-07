import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Icon from "@/components/Icon.jsx";
import useLivePolling from "@/hooks/useLivePolling.js";
import {
  getAllColleges,
  getCollegeAdmins,
  assignCollegeAdmin,
  reassignCollegeAdmin,
  suspendCollegeAdmin,
  searchUsers,
  updateUserAccountStatus,
} from "@/services/superAdminService.js";
import { apiErrorMessage } from "@/services/api.js";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import "./AdminsPage.css";

const PAGE_SIZE = 10;
const UNASSIGNED = "unassigned";

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: UNASSIGNED, label: "Unassigned" },
];

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function initialsFor(first, last) {
  const a = (first || "").trim().charAt(0).toUpperCase();
  const b = (last || "").trim().charAt(0).toUpperCase();
  return `${a}${b}` || "?";
}

const isSuperAdmin = (admin) => admin.is_super_admin === true || admin.is_super_admin === "true";
const isActive = (admin) => admin.account_status === "ACTIVE";
const adminName = (admin) => `${admin.first_name || ""} ${admin.last_name || ""}`.trim() || admin.email;

function sortAdmins(list, order) {
  if (order === "college") {
    return [...list].sort((a, b) => (a.college_name || "~").localeCompare(b.college_name || "~"));
  }
  if (order === "assigned") {
    return [...list].sort((a, b) => {
      const aTime = a.assigned_at ? new Date(a.assigned_at).getTime() : 0;
      const bTime = b.assigned_at ? new Date(b.assigned_at).getTime() : 0;
      return bTime - aTime;
    });
  }
  return [...list].sort((a, b) =>
    `${a.last_name || ""} ${a.first_name || ""}`.localeCompare(`${b.last_name || ""} ${b.first_name || ""}`),
  );
}

function AccessBadge({ active }) {
  return (
    <span className={`sa-dash-badge sa-dash-badge--${active ? "active" : "suspended"}`}>
      {active ? "Active" : "Suspended"}
    </span>
  );
}

export default function AdminsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [admins, setAdmins] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const loadRequestId = useRef(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [collegeFilter, setCollegeFilter] = useState(() => {
    const collegeParam = searchParams.get("college");
    return collegeParam && /^\d+$/.test(collegeParam) ? collegeParam : "";
  });
  const [sortOrder, setSortOrder] = useState("name");
  const [page, setPage] = useState(1);

  const [selectedUserId, setSelectedUserId] = useState(null);

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignmentData, setAssignmentData] = useState({ college_id: "", user_id: "", force: false });
  const [candidates, setCandidates] = useState([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState("");

  const [showReassignModal, setShowReassignModal] = useState(false);
  const [reassignmentData, setReassignmentData] = useState({ new_college_id: "", force: false });

  const [accessTarget, setAccessTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");

  const loadData = useCallback(async ({ background = false } = {}) => {
    const requestId = ++loadRequestId.current;
    if (!background) {
      setLoading(true);
      setError("");
    }
    try {
      const [adminsData, collegesData] = await Promise.all([getCollegeAdmins(), getAllColleges()]);
      if (requestId !== loadRequestId.current) return;
      setAdmins(Array.isArray(adminsData) ? adminsData : []);
      setColleges(Array.isArray(collegesData) ? collegesData : []);
      setError("");
      setLastUpdated(new Date());
    } catch (err) {
      if (requestId !== loadRequestId.current) return;
      setError(apiErrorMessage(err));
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const run = async () => {
      await loadData();
    };
    void run();
  }, [loadData]);

  useLivePolling({
    poll: () => loadData({ background: true }),
    paused: showAssignModal || showReassignModal || accessTarget !== null || saving,
  });

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  // The API mixes super administrators into this list. They don't hold college
  // appointments, so keep them out of the directory and counts.
  const superAdmins = useMemo(() => admins.filter(isSuperAdmin), [admins]);
  const collegeAdmins = useMemo(() => admins.filter((admin) => !isSuperAdmin(admin)), [admins]);

  const appointedAdmins = useMemo(
    () => collegeAdmins.filter((admin) => Boolean(admin.college_id)),
    [collegeAdmins],
  );
  const activeAdmins = useMemo(
    () => appointedAdmins.filter((admin) => isActive(admin)),
    [appointedAdmins],
  );
  const suspendedAdmins = useMemo(
    () => appointedAdmins.filter((admin) => !isActive(admin)),
    [appointedAdmins],
  );
  const unassignedAdmins = useMemo(
    () => collegeAdmins.filter((admin) => !admin.college_id),
    [collegeAdmins],
  );

  const activeCoverage = useMemo(
    () => colleges.filter((college) => college.admin_user_id && college.admin_status === "ACTIVE"),
    [colleges],
  );

  const coveragePercent = colleges.length
    ? Math.round((activeCoverage.length / colleges.length) * 100)
    : 0;

  const attentionColleges = useMemo(
    () =>
      colleges
        .filter((college) => !college.admin_user_id || college.admin_status !== "ACTIVE")
        .sort((a, b) => {
          const aMissing = a.admin_user_id ? 1 : 0;
          const bMissing = b.admin_user_id ? 1 : 0;
          if (aMissing !== bMissing) return aMissing - bMissing;
          return (a.college_name || "").localeCompare(b.college_name || "");
        }),
    [colleges],
  );

  const statusCounts = {
    all: collegeAdmins.length,
    active: collegeAdmins.filter(isActive).length,
    suspended: collegeAdmins.filter((admin) => !isActive(admin)).length,
    [UNASSIGNED]: unassignedAdmins.length,
  };

  const filteredAdmins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = collegeAdmins
      .filter((admin) => {
        if (statusFilter === UNASSIGNED) return !admin.college_id;
        if (statusFilter === "active") return isActive(admin);
        if (statusFilter === "suspended") return !isActive(admin);
        return true;
      })
      .filter((admin) => {
        if (!collegeFilter) return true;
        if (collegeFilter === UNASSIGNED) return !admin.college_id;
        return String(admin.college_id) === collegeFilter;
      })
      .filter((admin) => {
        if (!q) return true;
        return [
          admin.first_name,
          admin.last_name,
          admin.email,
          admin.school_id,
          admin.college_name,
          admin.college_code,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      });

    return sortAdmins(list, sortOrder);
  }, [collegeAdmins, statusFilter, collegeFilter, searchQuery, sortOrder]);

  const pages = Math.max(1, Math.ceil(filteredAdmins.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visibleAdmins = filteredAdmins.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const selectedAdmin = useMemo(
    () => collegeAdmins.find((admin) => admin.user_id === selectedUserId) ?? null,
    [collegeAdmins, selectedUserId],
  );
  const selectedCollege = useMemo(
    () => (selectedAdmin?.college_id
      ? colleges.find((college) => college.college_id === selectedAdmin.college_id)
      : null),
    [colleges, selectedAdmin],
  );

  const assignedUserIds = useMemo(
    () => new Set(appointedAdmins.map((admin) => admin.user_id)),
    [appointedAdmins],
  );

  const superAdminUserIds = useMemo(
    () => new Set(superAdmins.map((admin) => admin.user_id)),
    [superAdmins],
  );

  const candidatePool = useMemo(
    () =>
      candidates.filter((candidate) => {
        const role = String(candidate.role_name || candidate.role || "").toUpperCase();
        const status = String(candidate.account_status || "ACTIVE").toUpperCase();
        return (
          ["ADMIN", "FACULTY"].includes(role) &&
          status === "ACTIVE" &&
          !assignedUserIds.has(candidate.user_id) &&
          !superAdminUserIds.has(candidate.user_id)
        );
      }),
    [candidates, assignedUserIds, superAdminUserIds],
  );

  const candidateResults = useMemo(() => {
    const q = userSearchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return candidatePool
      .filter((candidate) =>
        [candidate.first_name, candidate.last_name, candidate.email, candidate.school_id]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 8);
  }, [candidatePool, userSearchQuery]);

  const selectedCandidate =
    candidatePool.find((candidate) => candidate.user_id === assignmentData.user_id) ?? null;

  const assignCollege = colleges.find(
    (college) => String(college.college_id) === String(assignmentData.college_id),
  );
  const reassignCollege = colleges.find(
    (college) => String(college.college_id) === String(reassignmentData.new_college_id),
  );

  const collegeOptions = useMemo(
    () => [...colleges].sort((a, b) => (a.college_name || "").localeCompare(b.college_name || "")),
    [colleges],
  );

  const resetPage = () => setPage(1);

  const loadCandidates = async () => {
    setCandidatesLoading(true);
    setModalError("");
    try {
      const data = await searchUsers("");
      const list = Array.isArray(data) ? data : data?.users ?? [];
      setCandidates(list);
    } catch (err) {
      setModalError(apiErrorMessage(err));
    } finally {
      setCandidatesLoading(false);
    }
  };

  const startAssign = (preselectedCollegeId = "", preselectedUserId = "") => {
    setAssignmentData({ college_id: preselectedCollegeId, user_id: preselectedUserId, force: false });
    setUserSearchQuery("");
    setModalError("");
    setShowAssignModal(true);
    if (!candidates.length) void loadCandidates();
  };

  const closeAssign = () => {
    if (saving) return;
    setShowAssignModal(false);
    setAssignmentData({ college_id: "", user_id: "", force: false });
    setUserSearchQuery("");
    setModalError("");
  };

  const startReassign = (admin) => {
    setSelectedUserId(admin.user_id);
    setReassignmentData({ new_college_id: "", force: false });
    setModalError("");
    setShowReassignModal(true);
  };

  const closeReassign = () => {
    if (saving) return;
    setShowReassignModal(false);
    setReassignmentData({ new_college_id: "", force: false });
    setModalError("");
  };

  const startAccess = (admin) => {
    setAccessTarget(admin);
    setModalError("");
  };

  const closeAccess = () => {
    if (saving) return;
    setAccessTarget(null);
    setModalError("");
  };

  const handleAssign = async () => {
    if (!assignmentData.college_id || !assignmentData.user_id) {
      setModalError("Select an administrator account and a college.");
      return;
    }
    if (assignCollege?.admin_user_id && !assignmentData.force) {
      setModalError(
        `${assignCollege.college_name} already has an administrator assigned. Tick the replace option to continue.`,
      );
      return;
    }

    setSaving(true);
    setModalError("");
    try {
      await assignCollegeAdmin(assignmentData);
      setShowAssignModal(false);
      setAssignmentData({ college_id: "", user_id: "", force: false });
      setUserSearchQuery("");
      setToast({ tone: "success", message: "College administrator appointed." });
      await loadData();
    } catch (err) {
      setModalError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReassign = async () => {
    if (!selectedAdmin || !reassignmentData.new_college_id) {
      setModalError("Select the college to move this administrator to.");
      return;
    }
    if (reassignCollege?.admin_user_id && !reassignmentData.force) {
      setModalError(
        `${reassignCollege.college_name} already has an administrator. Tick the replace option to continue.`,
      );
      return;
    }

    setSaving(true);
    setModalError("");
    try {
      await reassignCollegeAdmin(selectedAdmin.user_id, reassignmentData);
      setShowReassignModal(false);
      setReassignmentData({ new_college_id: "", force: false });
      setToast({ tone: "success", message: `${adminName(selectedAdmin)} reassigned.` });
      await loadData();
    } catch (err) {
      setModalError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAccess = async () => {
    if (!accessTarget) return;
    const nextStatus = accessTarget.account_status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    setSaving(true);
    setModalError("");
    try {
      if (nextStatus === "SUSPENDED") {
        await suspendCollegeAdmin(accessTarget.user_id);
      } else {
        await updateUserAccountStatus(accessTarget.user_id, "ACTIVE");
      }
      setToast({
        tone: "success",
        message: `${adminName(accessTarget)} ${nextStatus === "SUSPENDED" ? "suspended" : "reactivated"}.`,
      });
      setAccessTarget(null);
      await loadData();
    } catch (err) {
      setModalError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const accessIsSuspend = accessTarget?.account_status === "ACTIVE";

  return (
    <main className="sa-dash">
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">Super Admin</p>
          <h1 className="sa-dash-title">College Administrators</h1>
        </div>
        <div className="sa-dash-header-side">
          <div className="caa-header-actions">
            <button type="button" className="sa-dash-btn" onClick={() => navigate("/super-admin/create-admin")}>
              Create admin
            </button>
            <button type="button" className="sa-dash-btn" onClick={() => startAssign()}>
              Appoint administrator
            </button>
          </div>
          {lastUpdated && (
            <span className="sa-dash-updated">
              Updated {lastUpdated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </span>
          )}
        </div>
      </header>

      {error && <p className="sa-dash-panel-error" role="alert">{error}</p>}
      {toast && <p className={`caa-toast caa-toast--${toast.tone}`} role="status">{toast.message}</p>}

      <section className="caa-metrics" aria-label="Appointment metrics">
        <div className="caa-metric">
          <span className="caa-metric-label">Appointed</span>
          <span className="caa-metric-value">{appointedAdmins.length}</span>
          <span className="caa-metric-sub">of {collegeAdmins.length} admin accounts</span>
        </div>
        <div className="caa-metric">
          <span className="caa-metric-label">Active access</span>
          <span className="caa-metric-value">{activeAdmins.length}</span>
          <span className="caa-metric-sub">Can sign in</span>
        </div>
        <div className="caa-metric">
          <span className="caa-metric-label">Suspended</span>
          <span className="caa-metric-value">{suspendedAdmins.length}</span>
          <span className="caa-metric-sub">Appointed but blocked</span>
        </div>
        <div className="caa-metric">
          <span className="caa-metric-label">Unassigned</span>
          <span className="caa-metric-value">{unassignedAdmins.length}</span>
          <span className="caa-metric-sub">Admin accounts without a college</span>
        </div>
        <div className="caa-metric">
          <span className="caa-metric-label">Coverage</span>
          <span className="caa-metric-value">
            {activeCoverage.length}/{colleges.length}
          </span>
          <span className="caa-metric-sub">{coveragePercent}% with an active administrator</span>
        </div>
      </section>

      <div className="caa-layout">
        <section className="caa-directory" aria-label="College administrators">
          <div className="caa-directory-head">
            <h2 className="caa-directory-title">Administrators</h2>
            <span className="sa-dash-count-tag">{filteredAdmins.length} shown</span>
          </div>

          <div className="caa-toolbar">
            <div className="caa-tabs" role="group" aria-label="Filter by status">
              {STATUS_FILTERS.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  className="caa-tab"
                  aria-pressed={statusFilter === filter.value}
                  onClick={() => {
                    setStatusFilter(filter.value);
                    resetPage();
                  }}
                >
                  {filter.label}
                  <i>{statusCounts[filter.value]}</i>
                </button>
              ))}
            </div>

            <div className="caa-tools">
              <select
                className="sa-dash-input caa-select"
                value={collegeFilter}
                onChange={(event) => {
                  setCollegeFilter(event.target.value);
                  resetPage();
                }}
                aria-label="Filter by college"
              >
                <option value="">All colleges</option>
                <option value={UNASSIGNED}>Unassigned</option>
                {collegeOptions.map((college) => (
                  <option key={college.college_id} value={String(college.college_id)}>
                    {college.college_name}
                  </option>
                ))}
              </select>

              <select
                className="sa-dash-input caa-select"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
                aria-label="Sort administrators"
              >
                <option value="name">Name A–Z</option>
                <option value="college">College A–Z</option>
                <option value="assigned">Recently appointed</option>
              </select>

              <div className="sa-dash-search caa-search">
                <Icon name="users" className="sa-dash-search-icon" />
                <input
                  type="search"
                  className="sa-dash-input"
                  placeholder="Name, email, college"
                  value={searchQuery}
                  onChange={(event) => {
                    setSearchQuery(event.target.value);
                    resetPage();
                  }}
                  aria-label="Search administrators"
                />
              </div>
            </div>
          </div>

          {loading ? (
            <div className="sa-dash-skeleton-wrap" aria-busy="true">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="sa-dash-skeleton-row" />
              ))}
            </div>
          ) : visibleAdmins.length === 0 ? (
            <div className="sa-dash-empty">
              <Icon name="profile" className="sa-dash-empty-icon" />
              <p className="sa-dash-empty-title">
                {collegeAdmins.length === 0 ? "No administrator accounts yet" : "No administrators match this view"}
              </p>
              <p className="sa-dash-empty-msg">
                {collegeAdmins.length === 0
                  ? "Create or appoint an ADMIN account to cover a college."
                  : "Adjust the status, college, or search filters."}
              </p>
            </div>
          ) : (
            <>
              <div className="caa-table-wrap">
                <table className="caa-table">
                  <thead>
                    <tr>
                      <th>Administrator</th>
                      <th>Assigned college</th>
                      <th>Access</th>
                      <th>Appointed</th>
                      <th className="caa-col-action" aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {visibleAdmins.map((admin) => {
                      const active = isActive(admin);
                      const isSelected = admin.user_id === selectedUserId;
                      return (
                        <tr
                          key={admin.user_id}
                          className={isSelected ? "is-selected" : undefined}
                          onClick={() => setSelectedUserId(admin.user_id)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedUserId(admin.user_id);
                            }
                          }}
                          tabIndex={0}
                          aria-selected={isSelected}
                        >
                          <td>
                            <div className="caa-person">
                              <span className="caa-avatar" aria-hidden="true">
                                {initialsFor(admin.first_name, admin.last_name)}
                              </span>
                              <div className="caa-person-text">
                                <strong>{adminName(admin)}</strong>
                                <span>{admin.email}</span>
                              </div>
                            </div>
                          </td>
                          <td>
                            {admin.college_id ? (
                              <div className="caa-college">
                                <span className="sa-dash-code-badge">{admin.college_code || "—"}</span>
                                <span>{admin.college_name}</span>
                              </div>
                            ) : (
                              <span className="sa-dash-badge sa-dash-badge--muted">Unassigned</span>
                            )}
                          </td>
                          <td><AccessBadge active={active} /></td>
                          <td className="caa-assigned">{formatDate(admin.assigned_at)}</td>
                          <td className="caa-col-action">
                            <button
                              type="button"
                              className="sa-dash-link"
                              onClick={(event) => {
                                event.stopPropagation();
                                setSelectedUserId(admin.user_id);
                              }}
                              aria-label={`Open ${adminName(admin)}`}
                            >
                              Open
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="caa-pager">
                <span>
                  Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredAdmins.length)} of{" "}
                  {filteredAdmins.length}
                </span>
                <div className="caa-pager-actions">
                  <button
                    type="button"
                    className="sa-dash-btn sa-dash-btn--sm"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    Previous
                  </button>
                  <span className="caa-pager-page">Page {currentPage} of {pages}</span>
                  <button
                    type="button"
                    className="sa-dash-btn sa-dash-btn--sm"
                    disabled={currentPage >= pages}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        <aside className="caa-rail" aria-label={selectedAdmin ? "Administrator details" : "College coverage"}>
          {selectedAdmin ? (
            <>
              <header className="caa-rail-head">
                <div className="caa-rail-title">
                  <p className="caa-rail-eyebrow">Administrator · ID {selectedAdmin.user_id}</p>
                  <h2>{adminName(selectedAdmin)}</h2>
                  <p className="caa-rail-sub">
                    <a className="sa-dash-link" href={`mailto:${selectedAdmin.email}`}>{selectedAdmin.email}</a>
                  </p>
                </div>
                <AccessBadge active={isActive(selectedAdmin)} />
              </header>

              <dl className="caa-facts">
                <div>
                  <dt>School ID</dt>
                  <dd>{selectedAdmin.school_id || "—"}</dd>
                </div>
                <div>
                  <dt>Account</dt>
                  <dd>{isActive(selectedAdmin) ? "Active" : "Suspended"}</dd>
                </div>
                <div>
                  <dt>College</dt>
                  <dd>{selectedAdmin.college_name || "Unassigned"}</dd>
                </div>
                <div>
                  <dt>College code</dt>
                  <dd>{selectedAdmin.college_code || "—"}</dd>
                </div>
                <div>
                  <dt>Appointed</dt>
                  <dd>{formatDate(selectedAdmin.assigned_at)}</dd>
                </div>
                <div>
                  <dt>College status</dt>
                  <dd>{selectedCollege ? (selectedCollege.is_active === false ? "Inactive" : "Active") : "—"}</dd>
                </div>
              </dl>

              {selectedCollege && (
                <div className="caa-college-stats">
                  <div>
                    <span>{selectedCollege.department_count ?? 0}</span>
                    <small>Departments</small>
                  </div>
                  <div>
                    <span>{selectedCollege.room_count ?? 0}</span>
                    <small>Rooms</small>
                  </div>
                </div>
              )}

              {!isActive(selectedAdmin) && (
                <p className="caa-note caa-note--warning">
                  This administrator is suspended. Their sessions were invalidated and their college counts as
                  uncovered until access is restored.
                </p>
              )}
              {!selectedAdmin.college_id && (
                <p className="caa-note">
                  This ADMIN account has no college yet. Appoint it to a college to give it administrative scope.
                </p>
              )}

              <section className="caa-actions-block">
                <h3>Actions</h3>
                <div className="caa-action-row">
                  {selectedAdmin.college_id ? (
                    <button
                      type="button"
                      className="sa-dash-btn sa-dash-btn--sm"
                      onClick={() => startReassign(selectedAdmin)}
                      disabled={saving}
                    >
                      Reassign college
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="sa-dash-btn sa-dash-btn--sm"
                      onClick={() => startAssign("", selectedAdmin.user_id)}
                      disabled={saving}
                    >
                      Appoint to a college
                    </button>
                  )}
                  <button
                    type="button"
                    className={`sa-dash-btn sa-dash-btn--sm ${isActive(selectedAdmin) ? "sa-dash-btn--danger" : ""}`}
                    onClick={() => startAccess(selectedAdmin)}
                    disabled={saving}
                  >
                    {isActive(selectedAdmin) ? "Suspend access" : "Restore access"}
                  </button>
                </div>
              </section>

              <footer className="caa-rail-foot">
                <button type="button" className="sa-dash-link" onClick={() => setSelectedUserId(null)}>
                  ← Back to coverage
                </button>
                <span className="sa-dash-muted">{superAdmins.length} super admin account{superAdmins.length === 1 ? "" : "s"} hidden</span>
              </footer>
            </>
          ) : (
            <>
              <header className="caa-rail-head">
                <div className="caa-rail-title">
                  <p className="caa-rail-eyebrow">University-wide</p>
                  <h2>College coverage</h2>
                  <p className="caa-rail-sub">
                    {activeCoverage.length} of {colleges.length} colleges have an active administrator.
                  </p>
                </div>
              </header>

              <div className="caa-coverage">
                <div className="caa-coverage-bar" role="img" aria-label={`Coverage ${coveragePercent}%`}>
                  <span style={{ width: `${coveragePercent}%` }} />
                </div>
                <div className="caa-coverage-meta">
                  <strong>{coveragePercent}%</strong>
                  <span>{attentionColleges.length} need attention</span>
                </div>
              </div>

              <section className="caa-attention">
                <div className="caa-section-head">
                  <h3>Needs attention</h3>
                  <span className="sa-dash-count-tag">{attentionColleges.length}</span>
                </div>

                {loading ? (
                  <div className="sa-dash-skeleton-wrap" aria-busy="true">
                    {Array.from({ length: 3 }).map((_, index) => (
                      <div key={index} className="sa-dash-skeleton-row" />
                    ))}
                  </div>
                ) : attentionColleges.length === 0 ? (
                  <div className="caa-coverage-ok">
                    <Icon name="document" className="sa-dash-empty-icon" />
                    <p className="sa-dash-empty-title">Every college has an active administrator.</p>
                  </div>
                ) : (
                  <ul className="caa-college-list">
                    {attentionColleges.map((college) => {
                      const assignedAdmin = college.admin_user_id
                        ? collegeAdmins.find((admin) => admin.user_id === college.admin_user_id)
                        : null;
                      return (
                        <li key={college.college_id} className="caa-college-item">
                          <div className="caa-college-item-main">
                            <div className="caa-college-item-title">
                              <span className="sa-dash-code-badge">{college.college_code}</span>
                              <strong>{college.college_name}</strong>
                            </div>
                            <span className="caa-college-item-meta">
                              {college.department_count ?? 0} departments · {college.room_count ?? 0} rooms
                            </span>
                          </div>
                          {assignedAdmin ? (
                            <button
                              type="button"
                              className="sa-dash-link"
                              onClick={() => setSelectedUserId(assignedAdmin.user_id)}
                            >
                              Review admin
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="sa-dash-link"
                              onClick={() => startAssign(college.college_id)}
                            >
                              Appoint
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {unassignedAdmins.length > 0 && (
                <p className="caa-note">
                  {unassignedAdmins.length} ADMIN account{unassignedAdmins.length === 1 ? "" : "s"} {unassignedAdmins.length === 1 ? "is" : "are"} not
                  appointed yet — use “Appoint administrator” or the coverage list.
                </p>
              )}

              <footer className="caa-rail-foot">
                <span className="sa-dash-muted">
                  {superAdmins.length} super admin account{superAdmins.length === 1 ? "" : "s"} excluded from appointments
                </span>
              </footer>
            </>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={showAssignModal}
        title="Appoint college administrator"
        message={
          <div className="sa-dash-form">
            {modalError && <div className="sa-dash-form-alert" role="alert">{modalError}</div>}

            <div className="sa-dash-field">
              <label htmlFor="caa-user-search">Faculty or administrator account</label>
              <input
                id="caa-user-search"
                type="text"
                placeholder="Search active Faculty or unassigned Admin accounts by name or email…"
                value={userSearchQuery}
                onChange={(event) => setUserSearchQuery(event.target.value)}
                disabled={saving}
                autoComplete="off"
              />
              {candidatesLoading ? (
                <span className="sa-dash-field-hint">Loading eligible accounts…</span>
              ) : candidatePool.length === 0 ? (
                <span className="sa-dash-field-hint">
                  No eligible Faculty or unassigned Admin accounts are available.
                </span>
              ) : userSearchQuery.trim().length < 2 ? (
                <span className="sa-dash-field-hint">
                  Type at least 2 characters to search. Appointing a Faculty member automatically promotes them to College Admin.
                </span>
              ) : candidateResults.length === 0 ? (
                <span className="sa-dash-field-hint">No eligible Faculty or unassigned Admin account matches that search.</span>
              ) : null}

              {selectedCandidate && (
                <div className="caa-picked">
                  <span>
                    <strong>{adminName(selectedCandidate)}</strong>
                    <small>{selectedCandidate.email}</small>
                  </span>
                  <button
                    type="button"
                    className="sa-dash-link"
                    onClick={() => setAssignmentData((prev) => ({ ...prev, user_id: "" }))}
                    disabled={saving}
                  >
                    Clear
                  </button>
                </div>
              )}

              {candidateResults.length > 0 && (
                <ul className="sa-dash-search-results">
                  {candidateResults.map((candidate) => (
                    <li key={candidate.user_id}>
                      <button
                        type="button"
                        className={`sa-dash-search-result ${
                          assignmentData.user_id === candidate.user_id ? "selected" : ""
                        }`}
                        onClick={() => {
                          setAssignmentData((prev) => ({ ...prev, user_id: candidate.user_id }));
                          setUserSearchQuery("");
                        }}
                        disabled={saving}
                      >
                        <span className="sa-dash-search-result-name">
                          {adminName(candidate)}
                        </span>
                        <span className="sa-dash-search-result-email">
                          {candidate.email}
                          {candidate.school_id ? ` · ${candidate.school_id}` : ""}
                          {` · ${String(candidate.role_name || candidate.role || "").toUpperCase() === "FACULTY" ? "Faculty (will be promoted)" : "Admin"}`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="sa-dash-field">
              <label htmlFor="caa-college-select">College <span aria-hidden="true">*</span></label>
              <select
                id="caa-college-select"
                value={assignmentData.college_id}
                onChange={(event) =>
                  setAssignmentData((prev) => ({ ...prev, college_id: event.target.value, force: false }))
                }
                disabled={saving}
              >
                <option value="">Select a college</option>
                {collegeOptions.map((college) => (
                  <option key={college.college_id} value={String(college.college_id)}>
                    {college.college_name} ({college.college_code})
                    {college.admin_user_id ? " — assigned" : " — open"}
                  </option>
                ))}
              </select>
            </div>

            {assignCollege && (
              <div className={`caa-callout${assignCollege.admin_user_id ? " caa-callout--warning" : ""}`}>
                {assignCollege.admin_user_id ? (
                  <>
                    <strong>{assignCollege.college_name} already has an administrator.</strong>
                    <span>Replacing them removes the current appointment and revokes their college scope.</span>
                  </>
                ) : (
                  <>
                    <strong>{assignCollege.college_name} is open.</strong>
                    <span>
                      {assignCollege.department_count ?? 0} departments · {assignCollege.room_count ?? 0} rooms
                    </span>
                  </>
                )}
              </div>
            )}

            <label className="sa-dash-checkbox">
              <input
                type="checkbox"
                checked={assignmentData.force}
                onChange={(event) =>
                  setAssignmentData((prev) => ({ ...prev, force: event.target.checked }))
                }
                disabled={saving || !assignCollege?.admin_user_id}
              />
              Replace the current administrator
            </label>
          </div>
        }
        confirmLabel="Appoint"
        variant="primary"
        loading={saving}
        onConfirm={handleAssign}
        onCancel={closeAssign}
      />

      <ConfirmDialog
        open={showReassignModal}
        title="Reassign administrator"
        message={
          <div className="sa-dash-form">
            {modalError && <div className="sa-dash-form-alert" role="alert">{modalError}</div>}
            <p className="sa-dash-form-intro">
              Moving <strong>{selectedAdmin ? adminName(selectedAdmin) : "this administrator"}</strong> from{" "}
              <strong>{selectedAdmin?.college_name || "their current college"}</strong>.
            </p>
            <div className="sa-dash-field">
              <label htmlFor="caa-new-college">New college <span aria-hidden="true">*</span></label>
              <select
                id="caa-new-college"
                value={reassignmentData.new_college_id}
                onChange={(event) =>
                  setReassignmentData((prev) => ({ ...prev, new_college_id: event.target.value, force: false }))
                }
                disabled={saving}
              >
                <option value="">Select a college</option>
                {collegeOptions
                  .filter((college) => college.college_id !== selectedAdmin?.college_id)
                  .map((college) => (
                    <option key={college.college_id} value={String(college.college_id)}>
                      {college.college_name} ({college.college_code})
                      {college.admin_user_id ? " — assigned" : " — open"}
                    </option>
                  ))}
              </select>
            </div>

            {reassignCollege?.admin_user_id && (
              <div className="caa-callout caa-callout--warning">
                <strong>{reassignCollege.college_name} already has an administrator.</strong>
                <span>Replacing them removes the current appointment.</span>
              </div>
            )}

            <label className="sa-dash-checkbox">
              <input
                type="checkbox"
                checked={reassignmentData.force}
                onChange={(event) =>
                  setReassignmentData((prev) => ({ ...prev, force: event.target.checked }))
                }
                disabled={saving || !reassignCollege?.admin_user_id}
              />
              Replace the administrator at the new college
            </label>
          </div>
        }
        confirmLabel="Reassign"
        variant="primary"
        loading={saving}
        onConfirm={handleReassign}
        onCancel={closeReassign}
      />

      <ConfirmDialog
        open={Boolean(accessTarget)}
        title={accessIsSuspend ? "Suspend administrator access?" : "Restore administrator access?"}
        message={
          <span>
            {accessIsSuspend
              ? `${accessTarget ? adminName(accessTarget) : "This administrator"} will be signed out immediately. Their college will show as uncovered until access is restored.`
              : `${accessTarget ? adminName(accessTarget) : "This administrator"} will be able to sign in and manage their college again.`}
            {modalError && <span className="sa-dash-confirm-error" role="alert">{modalError}</span>}
          </span>
        }
        confirmLabel={accessIsSuspend ? "Suspend access" : "Restore access"}
        variant={accessIsSuspend ? "danger" : "primary"}
        loading={saving}
        loadingLabel="Updating…"
        onConfirm={handleAccess}
        onCancel={closeAccess}
      />
    </main>
  );
}
