import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import Icon from "@/components/Icon.jsx";
import api, { apiErrorMessage } from "@/services/api.js";
import "./ManageUsers.css";

const PAGE_SIZE = 12;
const UNASSIGNED = "__NONE__";

const roleOf = (user) => String(user.role_name || user.role || "").toUpperCase();
const accountStatusOf = (user) => String(user.account_status || "").toUpperCase();
const verificationStatusOf = (user) => String(user.institutional_status || "").toUpperCase();
const departmentKey = (user) => user.department_name || UNASSIGNED;
const departmentLabel = (key) => (key === UNASSIGNED ? "Unassigned" : key);
const isDirectoryUser = (user) => ["STUDENT", "FACULTY"].includes(roleOf(user));

// Only COR-verified students and faculty belong in User Control. GET /api/users
// already exposes each account's latest institutional_status, so no extra
// endpoint is needed to scope the directory.
const isVerifiedDirectoryUser = (user) =>
  isDirectoryUser(user) && verificationStatusOf(user) === "APPROVED";

const displayRole = (user) => (roleOf(user) === "FACULTY" ? "Faculty" : "Student");

const sortUsers = (users, order) => {
  const list = [...users];
  if (order === "name-desc") return list.sort((a, b) => b.name.localeCompare(a.name));
  if (order === "id-desc") return list.sort((a, b) => b.id - a.id);
  if (order === "id-asc") return list.sort((a, b) => a.id - b.id);
  return list.sort((a, b) => a.name.localeCompare(b.name));
};

export default function UserControl() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const loadInFlightRef = useRef(false);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [sortOrder, setSortOrder] = useState("name-asc");
  const [page, setPage] = useState(1);

  const [selectedId, setSelectedId] = useState(null);
  const detailRef = useRef(null);
  const [checkedIds, setCheckedIds] = useState(() => new Set());
  const [pendingAction, setPendingAction] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async ({ background = false } = {}) => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    if (!background) setLoading(true);
    setError("");
    try {
      const data = await api("/users");
      const list = Array.isArray(data?.users) ? data.users : [];
      setUsers(list.filter(isVerifiedDirectoryUser));
      setLastUpdated(new Date());
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      loadInFlightRef.current = false;
      if (!background) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const run = async () => {
      await load();
    };
    void run();
    const refreshInterval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void load({ background: true });
      }
    }, 30000);
    const refreshOnVisible = () => {
      if (document.visibilityState === "visible") {
        void load({ background: true });
      }
    };
    document.addEventListener("visibilitychange", refreshOnVisible);
    return () => {
      window.clearInterval(refreshInterval);
      document.removeEventListener("visibilitychange", refreshOnVisible);
    };
  }, [load]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const roleCounts = useMemo(
    () => ({
      ALL: users.length,
      STUDENT: users.filter((user) => roleOf(user) === "STUDENT").length,
      FACULTY: users.filter((user) => roleOf(user) === "FACULTY").length,
    }),
    [users],
  );

  const accessCounts = useMemo(
    () => ({
      ACTIVE: users.filter((user) => accountStatusOf(user) === "ACTIVE").length,
      SUSPENDED: users.filter((user) => accountStatusOf(user) === "SUSPENDED").length,
    }),
    [users],
  );

  const departments = useMemo(() => {
    const seen = new Map();
    users.forEach((user) => {
      const key = departmentKey(user);
      seen.set(key, departmentLabel(key));
    });
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [users]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = users
      .filter((user) => roleFilter === "ALL" || roleOf(user) === roleFilter)
      .filter((user) => statusFilter === "ALL" || accountStatusOf(user) === statusFilter)
      .filter((user) => !departmentFilter || departmentKey(user) === departmentFilter)
      .filter((user) => {
        if (!query) return true;
        return [
          user.id,
          user.name,
          user.email,
          user.school_id || user.schoolId,
          user.department_name,
          user.program_code,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);
      });

    return sortUsers(list, sortOrder);
  }, [users, roleFilter, statusFilter, departmentFilter, search, sortOrder]);

  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedId) ?? null,
    [users, selectedId],
  );

  useEffect(() => {
    if (selectedId === null || !window.matchMedia("(max-width: 700px)").matches) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    detailRef.current?.scrollIntoView({ behavior, block: "start" });
  }, [selectedId]);

  const checkedUsers = useMemo(
    () => users.filter((user) => checkedIds.has(user.id)),
    [users, checkedIds],
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const allVisibleChecked = visible.length > 0 && visible.every((user) => checkedIds.has(user.id));
  const selectedActive = checkedUsers.filter((user) => accountStatusOf(user) === "ACTIVE");
  const selectedSuspended = checkedUsers.filter((user) => accountStatusOf(user) === "SUSPENDED");

  const resetPage = () => setPage(1);

  const returnToDirectory = () => {
    setSelectedId(null);
    if (window.matchMedia("(max-width: 700px)").matches) {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      window.scrollTo({ top: 0, behavior });
    }
  };

  const toggleChecked = (id) => {
    setCheckedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    setCheckedIds((current) => {
      const next = new Set(current);
      if (allVisibleChecked) visible.forEach((user) => next.delete(user.id));
      else visible.forEach((user) => next.add(user.id));
      return next;
    });
  };

  const askSingle = (user, status) => {
    setPendingAction({
      status,
      ids: [user.id],
      label: user.name,
      scope: "single",
    });
  };

  const askBulk = (status) => {
    const targets = status === "SUSPENDED" ? selectedActive : selectedSuspended;
    if (!targets.length) return;
    setPendingAction({
      status,
      ids: targets.map((user) => user.id),
      scope: "bulk",
    });
  };

  const runAction = async () => {
    if (!pendingAction || busy) return;
    const { status, ids } = pendingAction;
    setBusy(true);
    setError("");

    const updatedIds = [];
    let failed = 0;

    for (const id of ids) {
      try {
        await api(`/users/${id}/status`, { method: "PATCH", body: { status } });
        updatedIds.push(id);
      } catch {
        failed += 1;
      }
    }

    if (updatedIds.length) {
      setUsers((list) =>
        list.map((user) =>
          updatedIds.includes(user.id) ? { ...user, account_status: status } : user,
        ),
      );
      setCheckedIds((current) => {
        const next = new Set(current);
        updatedIds.forEach((id) => next.delete(id));
        return next;
      });
    }

    const verb = status === "SUSPENDED" ? "suspended" : "restored";
    if (failed === 0) {
      setToast({
        tone: "success",
        message:
          ids.length === 1
            ? `${pendingAction.label ?? "Account"} ${verb}.`
            : `${updatedIds.length} account${updatedIds.length === 1 ? "" : "s"} ${verb}.`,
      });
    } else {
      setToast({
        tone: "warning",
        message: `${updatedIds.length} of ${ids.length} account${ids.length === 1 ? "" : "s"} ${verb}; ${failed} failed. Try again.`,
      });
    }

    setPendingAction(null);
    setBusy(false);
  };

  const actionIsSuspend = pendingAction?.status === "SUSPENDED";
  const confirmMessage = pendingAction
    ? actionIsSuspend
      ? pendingAction.scope === "single"
        ? `${pendingAction.label} will be signed out immediately and blocked from signing in until access is restored.`
        : `${pendingAction.ids.length} accounts will be signed out immediately and blocked from signing in.`
      : pendingAction.scope === "single"
        ? `${pendingAction.label} will be able to sign in again.`
        : `${pendingAction.ids.length} accounts will be able to sign in again.`
    : "";

  return (
    <main className={`sa-dash uc-page${selectedId !== null ? " uc-page--detail" : ""}`}>
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">College Administration</p>
          <h1 className="sa-dash-title">User Control</h1>
        </div>
        <div className="sa-dash-header-side">
          {lastUpdated && (
            <span className="sa-dash-updated">
              Updated {lastUpdated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </span>
          )}
        </div>
      </header>

      {error && <p className="sa-dash-panel-error" role="alert">{error}</p>}
      {toast && (
        <p className={`uc-toast uc-toast--${toast.tone}`} role="status">{toast.message}</p>
      )}

      <section className="uc-metrics" aria-label="Directory metrics">
        <div className="uc-metric">
          <span className="uc-metric-label">Verified directory</span>
          <span className="uc-metric-value">{users.length}</span>
          <span className="uc-metric-sub">COR-approved accounts</span>
        </div>
        <div className="uc-metric">
          <span className="uc-metric-label">Active access</span>
          <span className="uc-metric-value">{accessCounts.ACTIVE}</span>
          <span className="uc-metric-sub">Can sign in</span>
        </div>
        <div className="uc-metric">
          <span className="uc-metric-label">Suspended</span>
          <span className="uc-metric-value">{accessCounts.SUSPENDED}</span>
          <span className="uc-metric-sub">Access revoked</span>
        </div>
        <div className="uc-metric">
          <span className="uc-metric-label">Students</span>
          <span className="uc-metric-value">{roleCounts.STUDENT}</span>
          <span className="uc-metric-sub">Verified students</span>
        </div>
        <div className="uc-metric">
          <span className="uc-metric-label">Faculty</span>
          <span className="uc-metric-value">{roleCounts.FACULTY}</span>
          <span className="uc-metric-sub">Verified faculty</span>
        </div>
      </section>

      <div className="uc-layout">
        <section className="uc-directory" aria-label="User directory">
          <div className="uc-directory-head">
            <h2 className="uc-directory-title">Directory</h2>
            <span className="sa-dash-count-tag">{filtered.length} shown</span>
            <label className="uc-mobile-select-all">
              <input
                type="checkbox"
                checked={allVisibleChecked}
                onChange={toggleAllVisible}
                aria-label="Select all visible users"
              />
              <span>Select all on this page</span>
            </label>
          </div>

          <div className="uc-toolbar">
            <div className="uc-tabs" role="group" aria-label="Filter by role">
              {[
                { key: "ALL", label: "Everyone" },
                { key: "STUDENT", label: "Students" },
                { key: "FACULTY", label: "Faculty" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className="uc-tab"
                  aria-pressed={roleFilter === tab.key}
                  onClick={() => {
                    setRoleFilter(tab.key);
                    resetPage();
                  }}
                >
                  {tab.label}
                  <i>{roleCounts[tab.key]}</i>
                </button>
              ))}
            </div>

            <div className="uc-tools">
              <select
                className="sa-dash-input uc-select"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  resetPage();
                }}
                aria-label="Filter by account access"
              >
                <option value="ALL">All access</option>
                <option value="ACTIVE">Active</option>
                <option value="SUSPENDED">Suspended</option>
              </select>

              <select
                className="sa-dash-input uc-select"
                value={departmentFilter}
                onChange={(event) => {
                  setDepartmentFilter(event.target.value);
                  resetPage();
                }}
                aria-label="Filter by department"
              >
                <option value="">All departments</option>
                {departments.map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>

              <select
                className="sa-dash-input uc-select"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
                aria-label="Sort directory"
              >
                <option value="name-asc">Name A–Z</option>
                <option value="name-desc">Name Z–A</option>
                <option value="id-desc">Newest IDs</option>
                <option value="id-asc">Oldest IDs</option>
              </select>

              <div className="sa-dash-search uc-search">
                <Icon name="users" className="sa-dash-search-icon" />
                <input
                  type="search"
                  className="sa-dash-input"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    resetPage();
                  }}
                  placeholder="Name, email, school ID"
                  aria-label="Search directory"
                />
              </div>
            </div>
          </div>

          {checkedIds.size > 0 && (
            <div className="uc-bulk" role="region" aria-label="Bulk access actions">
              <span className="uc-bulk-count">
                <strong>{checkedIds.size}</strong> selected
              </span>
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger"
                onClick={() => askBulk("SUSPENDED")}
                disabled={busy || !selectedActive.length}
              >
                Suspend access
              </button>
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm"
                onClick={() => askBulk("ACTIVE")}
                disabled={busy || !selectedSuspended.length}
              >
                Restore access
              </button>
              <button
                type="button"
                className="sa-dash-link"
                onClick={() => setCheckedIds(new Set())}
                disabled={busy}
              >
                Clear
              </button>
            </div>
          )}

          {loading ? (
            <div className="sa-dash-skeleton-wrap">
              <div className="sa-dash-skeleton-row" />
              <div className="sa-dash-skeleton-row" />
              <div className="sa-dash-skeleton-row" />
            </div>
          ) : visible.length === 0 ? (
            <div className="sa-dash-empty">
              <Icon name="users" className="sa-dash-empty-icon" />
              <p className="sa-dash-empty-title">No verified users match this view</p>
              <p className="sa-dash-empty-msg">
                Accounts appear here after their COR submission is approved. Adjust the filters to see others.
              </p>
            </div>
          ) : (
            <>
              <div className="uc-table-wrap">
                <table className="uc-table">
                  <thead>
                    <tr>
                      <th className="uc-col-check">
                        <input
                          type="checkbox"
                          checked={allVisibleChecked}
                          onChange={toggleAllVisible}
                          aria-label="Select all visible users"
                        />
                      </th>
                      <th>User</th>
                      <th>Role</th>
                      <th>Department</th>
                      <th>Access</th>
                      <th className="uc-col-action" aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((user) => {
                      const suspended = accountStatusOf(user) === "SUSPENDED";
                      const isSelected = user.id === selectedId;
                      return (
                        <tr
                          key={user.id}
                          className={isSelected ? "is-selected" : undefined}
                          onClick={() => setSelectedId(user.id)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedId(user.id);
                            }
                          }}
                          tabIndex={0}
                          aria-selected={isSelected}
                        >
                          <td className="uc-col-check" onClick={(event) => event.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={checkedIds.has(user.id)}
                              onChange={() => toggleChecked(user.id)}
                              aria-label={`Select ${user.name}`}
                            />
                          </td>
                          <td>
                            <div className="uc-user">
                              <strong>{user.name}</strong>
                              <span>
                                {user.school_id || user.schoolId || "No school ID"}
                                {user.email ? ` · ${user.email}` : ""}
                              </span>
                            </div>
                          </td>
                          <td>{displayRole(user)}</td>
                          <td>
                            <div className="uc-user">
                              <strong>{user.department_name || "Unassigned"}</strong>
                              <span>{user.program_code || "—"}</span>
                            </div>
                          </td>
                          <td>
                            <span className={`sa-dash-badge sa-dash-badge--${suspended ? "suspended" : "active"}`}>
                              {suspended ? "Suspended" : "Active"}
                            </span>
                          </td>
                          <td className="uc-col-action">
                            <button
                              type="button"
                              className="sa-dash-link"
                              onClick={(event) => {
                                event.stopPropagation();
                                setSelectedId(user.id);
                              }}
                              aria-label={`Open ${user.name}`}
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

              <div className="uc-pager">
                <span>
                  Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of{" "}
                  {filtered.length}
                </span>
                <div className="uc-pager-actions">
                  <button
                    type="button"
                    className="sa-dash-btn sa-dash-btn--sm"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    Previous
                  </button>
                  <span className="uc-pager-page">Page {currentPage} of {pages}</span>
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

        <aside className="uc-detail" aria-label="User details" ref={detailRef}>
          {!selectedUser ? (
            <div className="uc-detail-empty">
              <Icon name="profile" className="sa-dash-empty-icon" />
              <p className="sa-dash-empty-title">Select a user</p>
              <p className="sa-dash-empty-msg">
                Open a row to inspect verification status and manage account access.
              </p>
            </div>
          ) : (
            <>
              <button
                type="button"
                className="uc-detail-back"
                onClick={returnToDirectory}
              >
                Back to directory
              </button>
              <header className="uc-detail-head">
                <div className="uc-detail-title">
                  <p className="uc-detail-eyebrow">
                    {displayRole(selectedUser)} · ID {selectedUser.id}
                  </p>
                  <h2>{selectedUser.name}</h2>
                  <p className="uc-detail-sub">
                    <a className="sa-dash-link" href={`mailto:${selectedUser.email}`}>{selectedUser.email}</a>
                  </p>
                </div>
                <span
                  className={`sa-dash-badge sa-dash-badge--${
                    accountStatusOf(selectedUser) === "SUSPENDED" ? "suspended" : "active"
                  }`}
                >
                  {accountStatusOf(selectedUser) === "SUSPENDED" ? "Suspended" : "Active"}
                </span>
              </header>

              <dl className="uc-facts">
                <div>
                  <dt>School ID</dt>
                  <dd>{selectedUser.school_id || selectedUser.schoolId || "—"}</dd>
                </div>
                <div>
                  <dt>Role</dt>
                  <dd>{displayRole(selectedUser)}</dd>
                </div>
                <div>
                  <dt>Department</dt>
                  <dd>{selectedUser.department_name || "Unassigned"}</dd>
                </div>
                <div>
                  <dt>Program</dt>
                  <dd>{selectedUser.program_code || "—"}</dd>
                </div>
                <div>
                  <dt>College</dt>
                  <dd>{selectedUser.college_name || "—"}</dd>
                </div>
                <div>
                  <dt>Verification</dt>
                  <dd>
                    <span className="sa-dash-badge sa-dash-badge--active">Verified</span>
                  </dd>
                </div>
              </dl>

              <section className="uc-access">
                <div className="uc-section-head">
                  <h3>Account access</h3>
                  <span className={`sa-dash-badge sa-dash-badge--${accountStatusOf(selectedUser) === "SUSPENDED" ? "suspended" : "active"}`}>
                    {accountStatusOf(selectedUser) === "SUSPENDED" ? "Blocked" : "Allowed"}
                  </span>
                </div>
                <p className="uc-access-copy">
                  {accountStatusOf(selectedUser) === "SUSPENDED"
                    ? "Sign-in is blocked and any active sessions were invalidated. Restoring access lets this user sign in again."
                    : "The user can sign in and use the system. Suspending invalidates active sessions immediately."}
                </p>
                <button
                  type="button"
                  className={`sa-dash-btn sa-dash-btn--sm ${
                    accountStatusOf(selectedUser) === "SUSPENDED" ? "" : "sa-dash-btn--danger"
                  }`}
                  disabled={busy}
                  onClick={() =>
                    askSingle(selectedUser, accountStatusOf(selectedUser) === "SUSPENDED" ? "ACTIVE" : "SUSPENDED")
                  }
                >
                  {accountStatusOf(selectedUser) === "SUSPENDED" ? "Restore access" : "Suspend access"}
                </button>
              </section>

              <footer className="uc-detail-foot">
                <span className="sa-dash-muted">Record ID {selectedUser.id}</span>
                <span className="sa-dash-muted">COR verified</span>
              </footer>
            </>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={actionIsSuspend ? "Suspend account access?" : "Restore account access?"}
        message={confirmMessage}
        confirmLabel={actionIsSuspend ? "Suspend access" : "Restore access"}
        variant={actionIsSuspend ? "danger" : "primary"}
        loading={busy}
        loadingLabel="Updating…"
        onConfirm={() => void runAction()}
        onCancel={() => {
          if (!busy) setPendingAction(null);
        }}
      />
    </main>
  );
}
