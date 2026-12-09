import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/useAuth.js";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import Icon from "@/components/Icon.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import Modal from "@/components/Modal.jsx";
import api, { apiErrorMessage } from "@/services/api.js";
import "@/pages/admin/AdminTablePage.css";

const PAGE_SIZE = 10;
const roleOf = (user) => String(user.role_name || user.role || "").toUpperCase();
const accountStatusOf = (user) => String(user.account_status || "").toUpperCase();
const verificationStatusOf = (user) => String(user.institutional_status || "").toUpperCase();
const departmentKey = (user) => user.department_name || "";
const departmentLabel = (key) => key || "—";
const isDirectoryUser = (user) => ["STUDENT", "FACULTY"].includes(roleOf(user));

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
  const { user } = useAuth();
  const adminCollegeId = user?.college_id ?? user?.collegeId ?? null;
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
  const [checkedIds, setCheckedIds] = useState(() => new Set());
  const [pendingAction, setPendingAction] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async ({ background = false } = {}) => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    if (!background) setLoading(true);
    setError("");
    try {
      const endpoint = adminCollegeId != null
        ? `/users?college_id=${encodeURIComponent(adminCollegeId)}`
        : "/users";
      const data = await api(endpoint);
      const list = Array.isArray(data?.users) ? data.users : [];
      setUsers(
        list.filter((entry) => {
          if (!isVerifiedDirectoryUser(entry)) return false;
          if (adminCollegeId == null) return true;
          const entryCollegeId = entry.college_id ?? entry.collegeId ?? null;
          return entryCollegeId != null && Number(entryCollegeId) === Number(adminCollegeId);
        }),
      );
      setLastUpdated(new Date());
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      loadInFlightRef.current = false;
      if (!background) setLoading(false);
    }
  }, [adminCollegeId]);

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
      STUDENT: users.filter((entry) => roleOf(entry) === "STUDENT").length,
      FACULTY: users.filter((entry) => roleOf(entry) === "FACULTY").length,
    }),
    [users],
  );

  const departments = useMemo(() => {
    const seen = new Map();
    users.forEach((entry) => {
      const key = departmentKey(entry);
      if (key) seen.set(key, departmentLabel(key));
    });
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [users]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = users
      .filter((entry) => roleFilter === "ALL" || roleOf(entry) === roleFilter)
      .filter((entry) => statusFilter === "ALL" || accountStatusOf(entry) === statusFilter)
      .filter((entry) => !departmentFilter || departmentKey(entry) === departmentFilter)
      .filter((entry) => {
        if (!query) return true;
        return [
          entry.id,
          entry.name,
          entry.email,
          entry.school_id || entry.schoolId,
          entry.department_name,
          entry.program_code,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);
      });

    return sortUsers(list, sortOrder);
  }, [users, roleFilter, statusFilter, departmentFilter, search, sortOrder]);

  const selectedUser = useMemo(
    () => users.find((entry) => entry.id === selectedId) ?? null,
    [users, selectedId],
  );

  const checkedUsers = useMemo(
    () => users.filter((entry) => checkedIds.has(entry.id)),
    [users, checkedIds],
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const allVisibleChecked = visible.length > 0 && visible.every((entry) => checkedIds.has(entry.id));
  const selectedActive = checkedUsers.filter((entry) => accountStatusOf(entry) === "ACTIVE");
  const selectedSuspended = checkedUsers.filter((entry) => accountStatusOf(entry) === "SUSPENDED");

  const resetPage = () => setPage(1);

  const closeModal = () => {
    if (!busy) setSelectedId(null);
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
      if (allVisibleChecked) visible.forEach((entry) => next.delete(entry.id));
      else visible.forEach((entry) => next.add(entry.id));
      return next;
    });
  };

  const askSingle = (entry, status) => {
    setPendingAction({
      status,
      ids: [entry.id],
      label: entry.name,
      scope: "single",
    });
  };

  const askBulk = (status) => {
    const targets = status === "SUSPENDED" ? selectedActive : selectedSuspended;
    if (!targets.length) return;
    setPendingAction({
      status,
      ids: targets.map((entry) => entry.id),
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
        list.map((entry) =>
          updatedIds.includes(entry.id) ? { ...entry, account_status: status } : entry,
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
    <main className="atp-page">
      <header className="atp-header role-page-header">
        <div className="atp-header-main role-page-header-main">
          <p className="role-page-eyebrow">College Administration</p>
          <PageHeading className="atp-title role-page-title" icon="users">User Control</PageHeading>
          <p className="atp-subtitle">
            Manage verified students and faculty in your college and control account sign-in access.
          </p>
        </div>
        <div className="atp-header-meta role-page-header-side">
          {lastUpdated && (
            <span className="atp-updated">
              Updated {lastUpdated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </span>
          )}
        </div>
      </header>

      {error && <p className="atp-banner atp-banner--error" role="alert">{error}</p>}
      {toast && (
        <p className={`atp-banner atp-banner--${toast.tone}`} role="status">{toast.message}</p>
      )}

      <section className="atp-surface" aria-label="User directory">
        <div className="atp-controls">
          <div className="atp-tabs-row">
            <div className="atp-tabs" role="group" aria-label="Filter by role">
              {[
                { key: "ALL", label: "Everyone" },
                { key: "STUDENT", label: "Students" },
                { key: "FACULTY", label: "Faculty" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className="atp-tab"
                  aria-pressed={roleFilter === tab.key}
                  onClick={() => {
                    setRoleFilter(tab.key);
                    resetPage();
                  }}
                >
                  {tab.label}
                  <i className="atp-tab-count">{roleCounts[tab.key]}</i>
                </button>
              ))}
            </div>
            <span className="atp-count-pill">{filtered.length} shown</span>
          </div>

          <div className="atp-filter-row">
            <div className="atp-search">
              <Icon name="search" className="atp-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  resetPage();
                }}
                placeholder="Search name, email, or school ID"
                aria-label="Search directory"
              />
            </div>

            <select
              className="atp-select"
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
              className="atp-select"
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
              className="atp-select"
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
              aria-label="Sort directory"
            >
              <option value="name-asc">Name A–Z</option>
              <option value="name-desc">Name Z–A</option>
              <option value="id-desc">Newest IDs</option>
              <option value="id-asc">Oldest IDs</option>
            </select>
          </div>
        </div>

        {checkedIds.size > 0 && (
          <div className="atp-bulk-bar" role="region" aria-label="Bulk access actions">
            <span className="atp-bulk-count">
              <strong>{checkedIds.size}</strong> selected
            </span>
            <button
              type="button"
              className="atp-btn atp-btn--sm atp-btn--danger"
              onClick={() => askBulk("SUSPENDED")}
              disabled={busy || !selectedActive.length}
            >
              Suspend access
            </button>
            <button
              type="button"
              className="atp-btn atp-btn--sm"
              onClick={() => askBulk("ACTIVE")}
              disabled={busy || !selectedSuspended.length}
            >
              Restore access
            </button>
            <button
              type="button"
              className="atp-link-btn"
              onClick={() => setCheckedIds(new Set())}
              disabled={busy}
            >
              Clear
            </button>
          </div>
        )}

        {loading ? (
          <div className="atp-skeleton" aria-busy="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="atp-skeleton-row" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="atp-empty">
            <Icon name="users" className="atp-empty-icon" />
            <p className="atp-empty-title">No verified users match this view</p>
            <p className="atp-empty-msg">
              Accounts appear here after their COR submission is approved. Adjust the filters to see others.
            </p>
          </div>
        ) : (
          <>
            <div className="atp-table-wrap">
              <table className="atp-table">
                <thead>
                  <tr>
                    <th className="atp-col-check">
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
                    <th className="atp-col-action">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((entry) => {
                    const suspended = accountStatusOf(entry) === "SUSPENDED";
                    return (
                      <tr
                        key={entry.id}
                        onClick={() => setSelectedId(entry.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelectedId(entry.id);
                          }
                        }}
                        tabIndex={0}
                      >
                        <td className="atp-col-check" onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={checkedIds.has(entry.id)}
                            onChange={() => toggleChecked(entry.id)}
                            aria-label={`Select ${entry.name}`}
                          />
                        </td>
                        <td>
                          <div className="atp-cell-stack">
                            <span className="atp-cell-primary">{entry.name}</span>
                            <span className="atp-cell-secondary">
                              {entry.school_id || entry.schoolId || "No school ID"}
                              {entry.email ? ` · ${entry.email}` : ""}
                            </span>
                          </div>
                        </td>
                        <td>{displayRole(entry)}</td>
                        <td>
                          <div className="atp-cell-stack">
                            <span className="atp-cell-primary">{entry.department_name || "—"}</span>
                            <span className="atp-cell-secondary">{entry.program_code || "—"}</span>
                          </div>
                        </td>
                        <td>
                          <span className={`atp-badge atp-badge--${suspended ? "suspended" : "active"}`}>
                            {suspended ? "Suspended" : "Active"}
                          </span>
                        </td>
                        <td className="atp-col-action">
                          <button
                            type="button"
                            className="atp-row-btn"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedId(entry.id);
                            }}
                            aria-label={`Manage ${entry.name}`}
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="atp-pager">
              <span>
                Showing <strong>{(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)}</strong> of{" "}
                <strong>{filtered.length}</strong>
              </span>
              <div className="atp-pager-controls">
                <button
                  type="button"
                  className="atp-btn atp-btn--sm atp-btn--ghost"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Previous
                </button>
                <span className="atp-pager-indicator">Page {currentPage} of {pages}</span>
                <button
                  type="button"
                  className="atp-btn atp-btn--sm atp-btn--ghost"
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

      <Modal
        open={Boolean(selectedUser)}
        title={selectedUser ? selectedUser.name : "User Details"}
        headerContent={
          selectedUser ? (
            <span
              className={`atp-badge atp-badge--${
                accountStatusOf(selectedUser) === "SUSPENDED" ? "suspended" : "active"
              }`}
            >
              {accountStatusOf(selectedUser) === "SUSPENDED" ? "Suspended" : "Active"}
            </span>
          ) : null
        }
        onClose={closeModal}
        className="atp-modal"
        adminScope
      >
        {selectedUser && (
          <div className="atp-modal-content">
            <p className="atp-modal-sub">
              {displayRole(selectedUser)} · ID {selectedUser.id}
              {selectedUser.email ? (
                <>
                  {" · "}
                  <a href={`mailto:${selectedUser.email}`}>{selectedUser.email}</a>
                </>
              ) : null}
            </p>

            <dl className="atp-facts">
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
                <dd>{selectedUser.department_name || "—"}</dd>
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
                  <span className="atp-badge atp-badge--active">Verified</span>
                </dd>
              </div>
            </dl>

            <section className="atp-access-box">
              <div className="atp-section-head">
                <h4 className="atp-section-title">Account access</h4>
                <span
                  className={`atp-badge atp-badge--${
                    accountStatusOf(selectedUser) === "SUSPENDED" ? "suspended" : "active"
                  }`}
                >
                  {accountStatusOf(selectedUser) === "SUSPENDED" ? "Blocked" : "Allowed"}
                </span>
              </div>
              <p>
                {accountStatusOf(selectedUser) === "SUSPENDED"
                  ? "Sign-in is blocked and any active sessions were invalidated. Restoring access lets this user sign in again."
                  : "This user can sign in and reserve rooms. Suspending invalidates active sessions immediately."}
              </p>
            </section>

            <footer className="atp-modal-footer">
              <button type="button" className="atp-btn atp-btn--ghost" onClick={closeModal}>
                Close
              </button>
              <button
                type="button"
                className={`atp-btn ${
                  accountStatusOf(selectedUser) === "SUSPENDED" ? "" : "atp-btn--danger"
                }`}
                disabled={busy}
                onClick={() =>
                  askSingle(
                    selectedUser,
                    accountStatusOf(selectedUser) === "SUSPENDED" ? "ACTIVE" : "SUSPENDED",
                  )
                }
              >
                {accountStatusOf(selectedUser) === "SUSPENDED" ? "Restore access" : "Suspend access"}
              </button>
            </footer>
          </div>
        )}
      </Modal>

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
