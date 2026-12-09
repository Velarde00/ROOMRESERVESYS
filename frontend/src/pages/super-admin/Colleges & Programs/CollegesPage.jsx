import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import Icon from "@/components/Icon.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import useLivePolling from "@/hooks/useLivePolling.js";
import {
  getAllColleges,
  createCollege,
  updateCollege,
  createDepartment,
  updateDepartment,
  getReservationAnalytics,
} from "@/services/superAdminService.js";
import { getPublicDepartments } from "@/services/collegeService.js";
import { apiErrorMessage } from "@/services/api.js";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import Modal from "@/components/Modal.jsx";
import CollegeFormModal from "./CollegeFormModal.jsx";
import ProgramFormModal from "./ProgramFormModal.jsx";
import "./CollegesPage.css";

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const TOAST_DURATION = 6000;
const COLLEGE_PAGE_SIZE = 5;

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
  const { hash } = useLocation();
  const [colleges, setColleges] = useState([]);
  const [loadingColleges, setLoadingColleges] = useState(true);
  const [collegesError, setCollegesError] = useState("");
  const collegesRequestId = useRef(0);

  const [selectedCollegeId, setSelectedCollegeId] = useState(null);
  const [collegeDetailsOpen, setCollegeDetailsOpen] = useState(false);

  const [programs, setPrograms] = useState([]);
  const [loadingPrograms, setLoadingPrograms] = useState(false);
  const [programsError, setProgramsError] = useState("");
  const [programsBackgroundError, setProgramsBackgroundError] = useState("");
  const programsRequestId = useRef(0);

  const [reservationRows, setReservationRows] = useState([]);
  const [loadingReservations, setLoadingReservations] = useState(true);
  const [reservationsError, setReservationsError] = useState("");
  const reservationsRequestId = useRef(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [collegePage, setCollegePage] = useState(1);
  const [reservationPage, setReservationPage] = useState(1);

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

  // Deep link from the dashboard's "Most-booked venues" panel: scroll the
  // reservations table into view once this page has mounted.
  useEffect(() => {
    if (hash !== "#reservations") return undefined;
    const frame = requestAnimationFrame(() => {
      document.getElementById("reservations")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);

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

  const loadReservations = useCallback(async ({ background = false } = {}) => {
    const requestId = ++reservationsRequestId.current;
    if (!background) setLoadingReservations(true);
    try {
      const report = await getReservationAnalytics({});
      if (requestId !== reservationsRequestId.current) return;
      setReservationRows(Array.isArray(report?.colleges) ? report.colleges : []);
      setReservationsError("");
    } catch (err) {
      if (requestId !== reservationsRequestId.current) return;
      setReservationsError(apiErrorMessage(err));
    } finally {
      if (requestId === reservationsRequestId.current) setLoadingReservations(false);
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
      await loadReservations();
    };
    run();
  }, [loadReservations]);

  useEffect(() => {
    const run = async () => {
      await loadPrograms(selectedCollegeId);
    };
    run();
  }, [selectedCollegeId, loadPrograms]);

  useLivePolling({
    poll: async () => {
      await loadColleges({ background: true });
      await loadReservations({ background: true });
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

  const rankedReservations = useMemo(
    () => [...reservationRows].sort(
      (a, b) => (Number(b.total_reservations) || 0) - (Number(a.total_reservations) || 0)
    ),
    [reservationRows]
  );

  // Five codes stay on screen; the directory pages rather than growing a long scroll.
  const collegePageCount = Math.max(1, Math.ceil(filteredColleges.length / COLLEGE_PAGE_SIZE));
  const currentCollegePage = Math.min(collegePage, collegePageCount);
  const visibleColleges = filteredColleges.slice(
    (currentCollegePage - 1) * COLLEGE_PAGE_SIZE,
    currentCollegePage * COLLEGE_PAGE_SIZE,
  );

  const reservationPageCount = Math.max(1, Math.ceil(rankedReservations.length / COLLEGE_PAGE_SIZE));
  const currentReservationPage = Math.min(reservationPage, reservationPageCount);
  const visibleReservations = rankedReservations.slice(
    (currentReservationPage - 1) * COLLEGE_PAGE_SIZE,
    currentReservationPage * COLLEGE_PAGE_SIZE,
  );

  const activeProgramsCount = programs.filter((p) => p.is_active !== false).length;
  const totalProgramsCount = Number(selectedCollege?.department_count) || 0;

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setCollegePage(1);
  };

  const handleViewCollege = (collegeId) => {
    setSelectedCollegeId(collegeId);
    setCollegeDetailsOpen(true);
  };

  const openAddCollege = () => {
    setEditingCollege(null);
    setCollegeFormError("");
    setCollegeFormOpen(true);
  };

  const openEditCollege = () => {
    if (!selectedCollege) return;
    setCollegeDetailsOpen(false);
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
    setCollegeDetailsOpen(false);
    setEditingProgram(null);
    setProgramFormError("");
    setProgramFormOpen(true);
  };

  const openEditProgram = (program) => {
    setCollegeDetailsOpen(false);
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
    setCollegeDetailsOpen(false);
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
    setCollegeDetailsOpen(false);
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
      <header className="sa-dash-header role-page-header">
        <div className="sa-dash-header-main role-page-header-main">
          <p className="sa-dash-eyebrow role-page-eyebrow">Super Admin</p>
          <PageHeading className="sa-dash-title role-page-title" icon="people">Colleges &amp; Programs</PageHeading>
        </div>
        <div className="sa-dash-header-side role-page-header-side">
          <button type="button" className="sa-dash-btn" onClick={openAddCollege}>
            Add College
          </button>
        </div>
      </header>

      {collegesError && colleges.length === 0 ? (
        <div className="sa-dash-error-shell">
          <EmptyState variant="error" title="Colleges unavailable" message={collegesError} />
          <button type="button" className="sa-dash-btn" onClick={() => loadColleges()}>Retry</button>
        </div>
      ) : (
        <>
          {collegesError && <p className="sa-dash-panel-error" role="alert">{collegesError}</p>}
          <section className="sa-dash-panel sa-dash-colleges-panel" aria-label="Colleges">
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
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCollegePage(1);
                  }}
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
                    onClick={() => {
                      setStatusFilter(filter.value);
                      setCollegePage(1);
                    }}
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
              <div className="sa-dash-table-wrap sa-dash-colleges-table-wrap">
                <table className="sa-dash-table sa-dash-colleges-table">
                  <thead>
                    <tr>
                      <th>College</th>
                      <th>Programs</th>
                      <th>Rooms</th>
                      <th>College admin</th>
                      <th>Status</th>
                      <th className="sa-dash-ta-right">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleColleges.map((college) => (
                      <tr key={college.college_id}>
                        <td>
                          <div className="sa-dash-college">
                            <span className="sa-dash-code-badge">{college.college_code}</span>
                            <span className="sa-dash-college-name">{college.college_name}</span>
                          </div>
                        </td>
                        <td>{college.department_count ?? 0}</td>
                        <td>{college.room_count ?? 0}</td>
                        <td>
                          {college.admin_user_id ? (
                            <div className="sa-dash-admin-text">
                              <span className="sa-dash-admin-name">
                                {college.admin_first_name} {college.admin_last_name}
                              </span>
                              {college.admin_email && (
                                <span className="sa-dash-admin-email">{college.admin_email}</span>
                              )}
                            </div>
                          ) : (
                            <span className="sa-dash-badge sa-dash-badge--unassigned">Admin required</span>
                          )}
                        </td>
                        <td><StatusBadge active={college.is_active === true} /></td>
                        <td className="sa-dash-ta-right">
                          <button
                            type="button"
                            className="sa-dash-btn sa-dash-btn--sm"
                            onClick={() => handleViewCollege(college.college_id)}
                            aria-label={`View ${college.college_name} details`}
                          >
                            View details
                          </button>
                        </td>
                      </tr>
                    ))}
                    {Array.from({ length: COLLEGE_PAGE_SIZE - visibleColleges.length }).map(
                      (_, i) => (
                        <tr key={`filler-${i}`} className="sa-dash-colleges-filler" aria-hidden="true">
                          <td colSpan={6} />
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {!loadingColleges && filteredColleges.length > 0 && (
              <nav className="sa-dash-colleges-pager" aria-label="College list pagination">
                <span>
                  Showing {(currentCollegePage - 1) * COLLEGE_PAGE_SIZE + 1}–
                  {Math.min(currentCollegePage * COLLEGE_PAGE_SIZE, filteredColleges.length)} of{" "}
                  {filteredColleges.length}
                </span>
                <div className="sa-dash-colleges-pager-actions">
                  <button
                    type="button"
                    className="sa-dash-pagination-btn"
                    onClick={() => setCollegePage((prev) => Math.max(1, prev - 1))}
                    disabled={currentCollegePage <= 1}
                  >
                    Previous
                  </button>
                  <span className="sa-dash-colleges-pager-page">
                    Page {currentCollegePage} of {collegePageCount}
                  </span>
                  <button
                    type="button"
                    className="sa-dash-pagination-btn"
                    onClick={() => setCollegePage((prev) => Math.min(collegePageCount, prev + 1))}
                    disabled={currentCollegePage >= collegePageCount}
                  >
                    Next
                  </button>
                </div>
              </nav>
            )}
          </section>

          <section id="reservations" className="sa-dash-panel sa-dash-reservations-panel" aria-label="Reservations by college">
            <div className="sa-dash-panel-head">
              <div>
                <h2 className="sa-dash-panel-title">Reservations by college</h2>
                <p className="sa-dash-analytics-description">
                  All-time totals by the reserving user’s college.
                </p>
              </div>
              <span className="sa-dash-count-tag">
                {rankedReservations.length} {rankedReservations.length === 1 ? "college" : "colleges"}
              </span>
            </div>

            {loadingReservations && reservationRows.length === 0 ? (
              <div className="sa-dash-skeleton-wrap" aria-busy="true">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="sa-dash-skeleton-row" />
                ))}
              </div>
            ) : reservationsError ? (
              <div className="sa-dash-panel-error" role="alert">
                <span>{reservationsError}</span>
                <button
                  type="button"
                  className="sa-dash-btn sa-dash-btn--sm"
                  onClick={() => loadReservations()}
                >
                  Retry
                </button>
              </div>
            ) : rankedReservations.length === 0 ? (
              <EmptyState
                variant="neutral"
                title="No college reservation data yet."
                message="Counts appear once students and faculty start booking rooms."
              />
            ) : (
              <div className="sa-dash-table-wrap sa-dash-reservations-table-wrap">
                <table className="sa-dash-table sa-dash-reservations-table">
                  <thead>
                    <tr>
                      <th>College</th>
                      <th>Reservations</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleReservations.map((row) => (
                      <tr key={row.college_id ?? row.college_name}>
                        <td>
                          <span className="sa-dash-college-name">{row.college_name}</span>
                        </td>
                        <td>{Number(row.total_reservations) || 0}</td>
                      </tr>
                    ))}
                    {Array.from({ length: COLLEGE_PAGE_SIZE - visibleReservations.length }).map(
                      (_, i) => (
                        <tr key={`filler-${i}`} className="sa-dash-reservations-filler" aria-hidden="true">
                          <td colSpan={2} />
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {!loadingReservations && rankedReservations.length > 0 &&
              !reservationsError && (
                <nav className="sa-dash-colleges-pager" aria-label="Reservation totals pagination">
                  <span>
                    Showing {(currentReservationPage - 1) * COLLEGE_PAGE_SIZE + 1}–
                    {Math.min(
                      currentReservationPage * COLLEGE_PAGE_SIZE,
                      rankedReservations.length,
                    )}{" "}
                    of {rankedReservations.length}
                  </span>
                  <div className="sa-dash-colleges-pager-actions">
                    <button
                      type="button"
                      className="sa-dash-pagination-btn"
                      onClick={() => setReservationPage((prev) => Math.max(1, prev - 1))}
                      disabled={currentReservationPage <= 1}
                    >
                      Previous
                    </button>
                    <span className="sa-dash-colleges-pager-page">
                      Page {currentReservationPage} of {reservationPageCount}
                    </span>
                    <button
                      type="button"
                      className="sa-dash-pagination-btn"
                      onClick={() =>
                        setReservationPage((prev) => Math.min(reservationPageCount, prev + 1))
                      }
                      disabled={currentReservationPage >= reservationPageCount}
                    >
                      Next
                    </button>
                  </div>
                </nav>
              )}
          </section>

          <Modal
            open={collegeDetailsOpen && Boolean(selectedCollege)}
            title={selectedCollege?.college_name || "College details"}
            headerContent={selectedCollege && (
              <>
                <span className="sa-dash-code-badge">{selectedCollege.college_code}</span>
                <StatusBadge active={selectedCollege.is_active === true} />
              </>
            )}
            className="sa-dash-college-details-modal"
            onClose={() => setCollegeDetailsOpen(false)}
          >
            {selectedCollege && (
              <div className="sa-dash-panel--detail">
                <div className="sa-dash-detail-head">
                  <p className="sa-dash-detail-description">
                    {selectedCollege.description || "No description."}
                  </p>
                  <div className="sa-dash-detail-actions">
                    <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={openEditCollege}>
                      Edit college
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
                        <span className="sa-dash-badge sa-dash-badge--unassigned">Admin required</span>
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
              </div>
            )}
          </Modal>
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