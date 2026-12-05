import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon.jsx";
import useLivePolling from "@/hooks/useLivePolling.js";
import {
  getAllColleges,
  createCollege,
  updateCollege,
  createDepartment,
  updateDepartment,
} from "@/services/superAdminService.js";
import { getPublicDepartments } from "@/services/collegeService.js";
import { apiErrorMessage } from "@/services/api.js";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import CollegeFormModal from "./CollegeFormModal.jsx";
import ProgramFormModal from "./ProgramFormModal.jsx";
import "./CollegesPage.css";

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const TOAST_DURATION = 6000;

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function EmptyState({ variant = "neutral", title, message, children }) {
  return (
    <div className={`sa-dash-empty sa-dash-empty--${variant}`}>
      <Icon name={variant === "success" ? "document" : "analytics"} className="sa-dash-empty-icon" />
      {title && <p className="sa-dash-empty-title">{title}</p>}
      {message && <p className="sa-dash-empty-msg">{message}</p>}
      {children}
    </div>
  );
}

function StatusBadge({ active }) {
  return (
    <span className={`sa-dash-badge ${active ? "sa-dash-badge--active" : "sa-dash-badge--muted"}`}>
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function ProgramStatusBadge({ active }) {
  return (
    <span className={`sa-dash-badge ${active ? "sa-dash-badge--active" : "sa-dash-badge--muted"}`}>
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export default function CollegesPage() {
  const [colleges, setColleges] = useState([]);
  const [loadingColleges, setLoadingColleges] = useState(true);
  const [collegesError, setCollegesError] = useState("");
  const collegesRequestId = useRef(0);

  const [selectedCollegeId, setSelectedCollegeId] = useState(null);

  const [programs, setPrograms] = useState([]);
  const [loadingPrograms, setLoadingPrograms] = useState(false);
  const [programsError, setProgramsError] = useState("");
  const [programsBackgroundError, setProgramsBackgroundError] = useState("");
  const programsRequestId = useRef(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [collegeFormOpen, setCollegeFormOpen] = useState(false);
  const [editingCollege, setEditingCollege] = useState(null);
  const [collegeSaving, setCollegeSaving] = useState(false);
  const [collegeFormError, setCollegeFormError] = useState("");

  const [programFormOpen, setProgramFormOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState(null);
  const [programSaving, setProgramSaving] = useState(false);
  const [programFormError, setProgramFormError] = useState("");

  const [confirmState, setConfirmState] = useState(null);
  const [confirmSaving, setConfirmSaving] = useState(false);
  const [confirmError, setConfirmError] = useState("");

  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const detailRef = useRef(null);

  const showToast = useCallback((message, options = {}) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    const id = { id: Date.now(), message, ...options };
    setToast(id);
    toastTimer.current = setTimeout(() => {
      setToast((current) => (current && current.id === id.id ? null : current));
    }, TOAST_DURATION);
  }, []);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const loadColleges = useCallback(async ({ background = false } = {}) => {
    const requestId = ++collegesRequestId.current;
    if (!background) {
      setLoadingColleges(true);
      setCollegesError("");
    }
    try {
      const data = await getAllColleges();
      if (requestId !== collegesRequestId.current) return;
      const list = Array.isArray(data) ? data : [];
      setColleges(list);
      setCollegesError("");
      setSelectedCollegeId((current) => {
        if (current && list.some((c) => c.college_id === current)) return current;
        return list.length > 0 ? list[0].college_id : null;
      });
    } catch (err) {
      if (requestId !== collegesRequestId.current) return;
      setCollegesError(apiErrorMessage(err));
    } finally {
      if (requestId === collegesRequestId.current) setLoadingColleges(false);
    }
  }, []);

  const loadPrograms = useCallback(async (collegeId, { background = false } = {}) => {
    const requestId = ++programsRequestId.current;
    if (!background) {
      setPrograms([]);
      setProgramsError("");
      setProgramsBackgroundError("");
    }
    if (!collegeId) {
      if (!background) setLoadingPrograms(false);
      return;
    }
    if (!background) setLoadingPrograms(true);
    try {
      const data = await getPublicDepartments(collegeId);
      if (requestId !== programsRequestId.current) return;
      setPrograms(Array.isArray(data) ? data : []);
      setProgramsError("");
      setProgramsBackgroundError("");
    } catch (err) {
      if (requestId !== programsRequestId.current) return;
      if (background) setProgramsBackgroundError(apiErrorMessage(err));
      else setProgramsError(apiErrorMessage(err));
    } finally {
      if (requestId === programsRequestId.current) setLoadingPrograms(false);
    }
  }, []);

  useEffect(() => {
    const run = async () => {
      await loadColleges();
    };
    run();
  }, [loadColleges]);

  useEffect(() => {
    const run = async () => {
      await loadPrograms(selectedCollegeId);
    };
    run();
  }, [selectedCollegeId, loadPrograms]);

  useLivePolling({
    poll: async () => {
      await loadColleges({ background: true });
      if (selectedCollegeId) await loadPrograms(selectedCollegeId, { background: true });
    },
    paused:
      collegeFormOpen ||
      programFormOpen ||
      confirmState !== null ||
      collegeSaving ||
      programSaving ||
      confirmSaving,
  });

  const selectedCollege = useMemo(
    () => colleges.find((c) => c.college_id === selectedCollegeId) || null,
    [colleges, selectedCollegeId]
  );

  const stats = useMemo(() => ({
    total: colleges.length,
    active: colleges.filter((c) => c.is_active === true).length,
    programs: colleges.reduce((sum, c) => sum + (Number(c.department_count) || 0), 0),
    unassigned: colleges.filter((c) => !c.admin_user_id).length,
  }), [colleges]);

  const filteredColleges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return colleges.filter((college) => {
      if (statusFilter === "active" && college.is_active !== true) return false;
      if (statusFilter === "inactive" && college.is_active === true) return false;
      if (!q) return true;
      const name = (college.college_name || "").toLowerCase();
      const code = (college.college_code || "").toLowerCase();
      return name.includes(q) || code.includes(q);
    });
  }, [colleges, searchQuery, statusFilter]);

  const selectedCollegeIsHidden = useMemo(() => {
    if (!selectedCollegeId) return false;
    return !filteredColleges.some((c) => c.college_id === selectedCollegeId);
  }, [filteredColleges, selectedCollegeId]);

  const activeProgramsCount = programs.filter((p) => p.is_active !== false).length;
  const totalProgramsCount = Number(selectedCollege?.department_count) || 0;

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
  };

  const handleSelectCollege = (collegeId) => {
    setSelectedCollegeId(collegeId);
    if (window.matchMedia("(max-width: 900px)").matches) {
      requestAnimationFrame(() => {
        detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  };

  const openAddCollege = () => {
    setEditingCollege(null);
    setCollegeFormError("");
    setCollegeFormOpen(true);
  };

  const openEditCollege = () => {
    if (!selectedCollege) return;
    setEditingCollege(selectedCollege);
    setCollegeFormError("");
    setCollegeFormOpen(true);
  };

  const handleCollegeSubmit = async (payload) => {
    setCollegeSaving(true);
    setCollegeFormError("");
    try {
      if (editingCollege) {
        await updateCollege(editingCollege.college_id, payload);
        setCollegeFormOpen(false);
        setEditingCollege(null);
        showToast("College updated.");
      } else {
        const created = await createCollege(payload);
        const newId = created?.college_id ?? created?.id ?? null;
        setCollegeFormOpen(false);
        setSearchQuery("");
        setStatusFilter("all");
        if (newId != null) setSelectedCollegeId(newId);
        showToast("College added.");
      }
      await loadColleges();
    } catch (err) {
      setCollegeFormError(extractMutationError(err));
    } finally {
      setCollegeSaving(false);
    }
  };

  const openAddProgram = () => {
    if (!selectedCollege) return;
    setEditingProgram(null);
    setProgramFormError("");
    setProgramFormOpen(true);
  };

  const openEditProgram = (program) => {
    setEditingProgram(program);
    setProgramFormError("");
    setProgramFormOpen(true);
  };

  const handleProgramSubmit = async (payload) => {
    setProgramSaving(true);
    setProgramFormError("");
    try {
      if (editingProgram) {
        await updateDepartment(editingProgram.department_id, payload);
        setProgramFormOpen(false);
        setEditingProgram(null);
        showToast("Program updated.");
      } else {
        await createDepartment(selectedCollege.college_id, payload);
        setProgramFormOpen(false);
        setEditingProgram(null);
        showToast("Program added.");
      }
      await loadColleges();
      await loadPrograms(selectedCollege.college_id);
    } catch (err) {
      setProgramFormError(extractMutationError(err));
    } finally {
      setProgramSaving(false);
    }
  };

  const requestCollegeStatusToggle = () => {
    if (!selectedCollege) return;
    const activating = selectedCollege.is_active !== true;
    setConfirmError("");
    setConfirmState({
      type: "college",
      id: selectedCollege.college_id,
      nextActive: activating,
      title: activating ? "Activate college?" : "Deactivate college?",
      message: activating
        ? `${selectedCollege.college_code} — ${selectedCollege.college_name} will become available in the registration college selector.`
        : `${selectedCollege.college_code} — ${selectedCollege.college_name} will be hidden from the registration college selector. Existing users, rooms, and reservations are not affected. You can reactivate it at any time.`,
      confirmLabel: activating ? "Activate" : "Deactivate",
      variant: activating ? "primary" : "danger",
    });
  };

  const requestProgramDeactivation = (program) => {
    setConfirmError("");
    setConfirmState({
      type: "program",
      id: program.department_id,
      programName: program.department_name,
      programCode: program.program_code,
      title: "Deactivate program?",
      message: `${program.program_code} — ${program.department_name} will be hidden from registration. This cannot be undone from this page after the undo window closes because the API does not list inactive programs.`,
      confirmLabel: "Deactivate",
      variant: "danger",
    });
  };

  const handleConfirm = async () => {
    if (!confirmState) return;
    setConfirmSaving(true);
    setConfirmError("");
    try {
      if (confirmState.type === "college") {
        await updateCollege(confirmState.id, { is_active: confirmState.nextActive });
        setConfirmState(null);
        showToast(confirmState.nextActive ? "College activated." : "College deactivated.");
        await loadColleges();
      } else if (confirmState.type === "program") {
        await updateDepartment(confirmState.id, { is_active: false });
        const collegeId = selectedCollegeId;
        setConfirmState(null);
        showToast("Program deactivated.", {
          actionLabel: "Undo",
          onAction: async () => {
            try {
              await updateDepartment(confirmState.id, { is_active: true });
              showToast("Program restored.");
              if (collegeId) await loadPrograms(collegeId);
              await loadColleges();
            } catch (undoErr) {
              showToast(`Could not restore program: ${extractMutationError(undoErr)}`);
            }
          },
        });
        await loadColleges();
        if (collegeId) await loadPrograms(collegeId);
      }
    } catch (err) {
      setConfirmError(extractMutationError(err));
    } finally {
      setConfirmSaving(false);
    }
  };

  const handleConfirmCancel = () => {
    if (confirmSaving) return;
    setConfirmState(null);
    setConfirmError("");
  };

  return (
    <main className="sa-dash">
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">Super Admin</p>
          <h1 className="sa-dash-title">Colleges &amp; Programs</h1>
        </div>
        <div className="sa-dash-header-side">
          <button type="button" className="sa-dash-btn" onClick={openAddCollege}>
            Add College
          </button>
        </div>
      </header>

      <section className="sa-dash-kpis" aria-label="Key metrics">
        <div className="sa-dash-kpi">
          <span className="sa-dash-kpi-label">Total colleges</span>
          <span className="sa-dash-kpi-value">{loadingColleges ? "—" : stats.total}</span>
        </div>
        <div className="sa-dash-kpi">
          <span className="sa-dash-kpi-label">Active colleges</span>
          <span className="sa-dash-kpi-value">{loadingColleges ? "—" : stats.active}</span>
        </div>
        <div className="sa-dash-kpi">
          <span className="sa-dash-kpi-label">Academic programs</span>
          <span className="sa-dash-kpi-value">{loadingColleges ? "—" : stats.programs}</span>
        </div>
        <div className="sa-dash-kpi">
          <span className="sa-dash-kpi-label">Colleges without admin</span>
          <span className="sa-dash-kpi-value">{loadingColleges ? "—" : stats.unassigned}</span>
        </div>
      </section>

      {collegesError && colleges.length === 0 ? (
        <div className="sa-dash-error-shell">
          <EmptyState variant="error" title="Colleges unavailable" message={collegesError} />
          <button type="button" className="sa-dash-btn" onClick={() => loadColleges()}>Retry</button>
        </div>
      ) : (
        <>
          {collegesError && <p className="sa-dash-panel-error" role="alert">{collegesError}</p>}
          <div className="sa-dash-grid sa-dash-grid--colleges">
          <aside className="sa-dash-panel sa-dash-panel--list" aria-label="Colleges">
            <div className="sa-dash-panel-head">
              <h2 className="sa-dash-panel-title">Colleges</h2>
              <span className="sa-dash-count-tag">
                {filteredColleges.length} of {colleges.length}
              </span>
            </div>
            <div className="sa-dash-tools">
              <div className="sa-dash-search">
                <Icon name="room" className="sa-dash-search-icon" />
                <input
                  type="search"
                  className="sa-dash-input"
                  placeholder="Search by name or code…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search colleges"
                />
              </div>
              <div className="sa-dash-filters" role="group" aria-label="Filter by status">
                {STATUS_FILTERS.map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    className="sa-dash-filter-btn"
                    aria-pressed={statusFilter === filter.value}
                    onClick={() => setStatusFilter(filter.value)}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingColleges ? (
              <div className="sa-dash-skeleton-wrap" aria-busy="true">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="sa-dash-skeleton-row" />
                ))}
              </div>
            ) : colleges.length === 0 ? (
              <EmptyState
                variant="neutral"
                title="No colleges yet."
                message="Add your first college to get started."
              />
            ) : filteredColleges.length === 0 ? (
              <EmptyState
                variant="neutral"
                title="No colleges match your search."
                message="Try a different term or filter."
              >
                <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={clearFilters}>
                  Clear filters
                </button>
              </EmptyState>
            ) : (
              <ul className="sa-dash-college-list">
                {filteredColleges.map((college) => {
                  const isSelected = college.college_id === selectedCollegeId;
                  return (
                    <li key={college.college_id}>
                      <button
                        type="button"
                        className={`sa-dash-college-item ${isSelected ? "selected" : ""}`}
                        onClick={() => handleSelectCollege(college.college_id)}
                        aria-current={isSelected ? "true" : undefined}
                      >
                        <span className="sa-dash-code-badge">{college.college_code}</span>
                        <span className="sa-dash-college-item-name">{college.college_name}</span>
                        <StatusBadge active={college.is_active === true} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <section className="sa-dash-panel sa-dash-panel--detail" ref={detailRef} aria-label="College details">
            {selectedCollege ? (
              <>
                {selectedCollegeIsHidden && (
                  <p className="sa-dash-hidden-note">This college is hidden by the current filter.</p>
                )}
                <div className="sa-dash-detail-head">
                  <div className="sa-dash-detail-title">
                    <span className="sa-dash-code-badge sa-dash-code-badge--lg">{selectedCollege.college_code}</span>
                    <div className="sa-dash-detail-title-text">
                      <h2 className="sa-dash-panel-title">{selectedCollege.college_name}</h2>
                      <StatusBadge active={selectedCollege.is_active === true} />
                    </div>
                  </div>
                  <p className="sa-dash-detail-description">
                    {selectedCollege.description || "No description."}
                  </p>
                  <div className="sa-dash-detail-actions">
                    <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={openEditCollege}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className={`sa-dash-btn sa-dash-btn--sm ${
                        selectedCollege.is_active === true ? "sa-dash-btn--danger" : ""
                      }`}
                      onClick={requestCollegeStatusToggle}
                    >
                      {selectedCollege.is_active === true ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>

                <dl className="sa-dash-detail-grid">
                  <div className="sa-dash-detail-item">
                    <dt>Assigned admin</dt>
                    <dd>
                      {selectedCollege.admin_user_id ? (
                        <div className="sa-dash-admin">
                          <span className="sa-dash-admin-text">
                            <span className="sa-dash-admin-name">
                              {selectedCollege.admin_first_name} {selectedCollege.admin_last_name}
                              {selectedCollege.admin_status && (
                                <span className={`sa-dash-badge ${
                                  selectedCollege.admin_status === "ACTIVE"
                                    ? "sa-dash-badge--active"
                                    : "sa-dash-badge--muted"
                                }`}>
                                  {selectedCollege.admin_status}
                                </span>
                              )}
                            </span>
                            {selectedCollege.admin_email && (
                              <span className="sa-dash-admin-email">{selectedCollege.admin_email}</span>
                            )}
                          </span>
                        </div>
                      ) : (
                        <span className="sa-dash-badge sa-dash-badge--unassigned">Unassigned</span>
                      )}
                    </dd>
                  </div>
                  <div className="sa-dash-detail-item">
                    <dt>Programs</dt>
                    <dd>
                      {activeProgramsCount} active
                      {totalProgramsCount > activeProgramsCount && (
                        <span className="sa-dash-muted"> · {totalProgramsCount} total</span>
                      )}
                    </dd>
                  </div>
                  <div className="sa-dash-detail-item">
                    <dt>Rooms</dt>
                    <dd>{selectedCollege.room_count ?? 0}</dd>
                  </div>
                  <div className="sa-dash-detail-item">
                    <dt>Created</dt>
                    <dd>{formatDate(selectedCollege.created_at)}</dd>
                  </div>
                </dl>

                <div className="sa-dash-programs">
                  <div className="sa-dash-programs-head">
                    <h3 className="sa-dash-subhead">Academic Programs</h3>
                    <span className="sa-dash-count-tag">{activeProgramsCount} active</span>
                    <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={openAddProgram}>
                      Add Program
                    </button>
                  </div>

                  {programsBackgroundError && (
                    <p className="sa-dash-panel-error" role="alert">{programsBackgroundError}</p>
                  )}

                  {loadingPrograms ? (
                    <div className="sa-dash-skeleton-wrap" aria-busy="true">
                      {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="sa-dash-skeleton-row" />
                      ))}
                    </div>
                  ) : programsError ? (
                    <div className="sa-dash-panel-error" role="alert">
                      <span>{programsError}</span>
                      <button
                        type="button"
                        className="sa-dash-btn sa-dash-btn--sm"
                        onClick={() => loadPrograms(selectedCollegeId)}
                      >
                        Retry
                      </button>
                    </div>
                  ) : programs.length === 0 ? (
                    <EmptyState
                      variant="neutral"
                      title="No programs yet."
                      message="Add the first academic program for this college."
                    />
                  ) : (
                    <div className="sa-dash-table-wrap">
                      <table className="sa-dash-table">
                        <thead>
                          <tr>
                            <th>Program name</th>
                            <th>Code</th>
                            <th>Status</th>
                            <th className="sa-dash-ta-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {programs.map((program) => (
                            <tr key={program.department_id}>
                              <td>{program.department_name}</td>
                              <td><span className="sa-dash-code-badge">{program.program_code}</span></td>
                              <td><ProgramStatusBadge active={program.is_active !== false} /></td>
                              <td className="sa-dash-ta-right">
                                <div className="sa-dash-actions">
                                  <button
                                    type="button"
                                    className="sa-dash-btn sa-dash-btn--sm"
                                    onClick={() => openEditProgram(program)}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger"
                                    onClick={() => requestProgramDeactivation(program)}
                                  >
                                    Deactivate
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <EmptyState
                variant="neutral"
                title="Select a college"
                message="Select a college to view and manage its programs."
              />
            )}
          </section>
          </div>
        </>
      )}

      <CollegeFormModal
        key={`college-form-${editingCollege?.college_id ?? "new"}-${collegeFormOpen}`}
        open={collegeFormOpen}
        initialValues={editingCollege}
        saving={collegeSaving}
        serverError={collegeFormError}
        onSubmit={handleCollegeSubmit}
        onCancel={() => {
          if (collegeSaving) return;
          setCollegeFormOpen(false);
          setEditingCollege(null);
          setCollegeFormError("");
        }}
      />

      <ProgramFormModal
        key={`program-form-${editingProgram?.department_id ?? "new"}-${programFormOpen}`}
        open={programFormOpen}
        initialValues={editingProgram}
        saving={programSaving}
        serverError={programFormError}
        onSubmit={handleProgramSubmit}
        onCancel={() => {
          if (programSaving) return;
          setProgramFormOpen(false);
          setEditingProgram(null);
          setProgramFormError("");
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={
          <>
            <span>{confirmState?.message}</span>
            {confirmError && <span className="sa-dash-confirm-error" role="alert">{confirmError}</span>}
          </>
        }
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant || "primary"}
        loading={confirmSaving}
        onConfirm={handleConfirm}
        onCancel={handleConfirmCancel}
      />

      {toast && (
        <div className="sa-dash-toast" role="status">
          <span>{toast.message}</span>
          {toast.actionLabel && (
            <button
              type="button"
              className="sa-dash-toast-action"
              onClick={() => {
                const action = toast.onAction;
                setToast(null);
                if (action) action();
              }}
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </main>
  );
}

function extractMutationError(err) {
  if (err?.status === 409) {
    return err.data?.message || err.data?.error || err.message || "This request conflicts with the current server state.";
  }
  return apiErrorMessage(err);
}