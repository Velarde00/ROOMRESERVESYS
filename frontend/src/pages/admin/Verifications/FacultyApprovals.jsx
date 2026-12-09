import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/useAuth.js";
import Icon from "@/components/Icon.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import Modal from "@/components/Modal.jsx";
import { apiErrorMessage } from "@/services/api.js";
import {
  downloadDocument,
  listDocuments,
  listVerifications,
  reviewVerification,
} from "@/services/verificationService.js";
import "@/pages/admin/AdminTablePage.css";

const PAGE_SIZE = 10;
const MAX_DOCUMENTS = 5;

const errorMessage = (error) => {
  if ([401, 403, 404, 409].includes(error.status)) return error.data?.message || apiErrorMessage(error);
  return error.data?.message || error.data?.error || apiErrorMessage(error);
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
};

const daysSince = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 0;
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / 86400000));
};

const fullName = (item) =>
  [item.first_name, item.middle_name, item.last_name].filter(Boolean).join(" ").trim();

const termLabel = (item) => [item.academic_year, item.semester_name].filter(Boolean).join(" · ") || "—";
const departmentKey = (item) => item.department_name || "";
const departmentLabel = (key) => key || "—";

const statusTone = (status) =>
  status === "APPROVED" ? "active" : status === "REJECTED" ? "suspended" : "warning";

const fileExtension = (document) => {
  const parts = String(document.file_name || "").split(".");
  if (parts.length > 1) return parts.pop().toUpperCase().slice(0, 4);
  return String(document.mime_type || "").split("/").pop()?.toUpperCase().slice(0, 4) || "FILE";
};

const sortBySubmitted = (direction) => (a, b) =>
  direction === "newest"
    ? new Date(b.submitted_at) - new Date(a.submitted_at)
    : new Date(a.submitted_at) - new Date(b.submitted_at);

export default function FacultyApprovals() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const loadInFlightRef = useRef(false);

  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [termFilter, setTermFilter] = useState("");
  const [sortOrder, setSortOrder] = useState("oldest");
  const [page, setPage] = useState(1);

  const [selectedId, setSelectedId] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentsError, setDocumentsError] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewLoadingId, setPreviewLoadingId] = useState(null);

  const [remarks, setRemarks] = useState("");
  const [sending, setSending] = useState(false);
  const [reviewError, setReviewError] = useState("");

  const load = useCallback(async ({ background = false } = {}) => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    if (!background) setLoading(true);
    setError("");
    try {
      const collegeId = user?.college_id ?? user?.collegeId ?? null;
      const data = await listVerifications("", collegeId);
      const all = Array.isArray(data?.verifications) ? data.verifications : [];
      setItems(
        all.filter((item) => {
          if (item.verification_type !== "FACULTY") return false;
          if (collegeId == null) return true;
          const itemCollegeId = item.college_id ?? item.user_college_id ?? null;
          return itemCollegeId != null && Number(itemCollegeId) === Number(collegeId);
        }),
      );
      setLastUpdated(new Date());
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      loadInFlightRef.current = false;
      if (!background) setLoading(false);
    }
  }, [user]);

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
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;

    const run = async () => {
      setDocumentsLoading(true);
      setDocumentsError("");
      try {
        const data = await listDocuments(selectedId);
        if (active) setDocuments(Array.isArray(data?.documents) ? data.documents : []);
      } catch (requestError) {
        if (active) setDocumentsError(errorMessage(requestError));
      } finally {
        if (active) setDocumentsLoading(false);
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [selectedId]);

  useEffect(() => {
    if (!preview) return undefined;
    const url = preview.url;
    return () => URL.revokeObjectURL(url);
  }, [preview]);

  const pendingQueue = useMemo(
    () => items.filter((item) => item.status === "PENDING").sort(sortBySubmitted("oldest")),
    [items],
  );

  const counts = useMemo(
    () => ({
      PENDING: items.filter((item) => item.status === "PENDING").length,
      APPROVED: items.filter((item) => item.status === "APPROVED").length,
      REJECTED: items.filter((item) => item.status === "REJECTED").length,
    }),
    [items],
  );

  const departmentStats = useMemo(() => {
    const map = new Map();
    pendingQueue.forEach((item) => {
      const key = departmentKey(item);
      map.set(key, (map.get(key) || 0) + 1);
    });
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [pendingQueue]);

  const termOptions = useMemo(() => {
    const seen = new Map();
    items.forEach((item) => {
      if (item.semester_id && !seen.has(item.semester_id)) {
        seen.set(item.semester_id, termLabel(item));
      }
    });
    return [...seen.entries()];
  }, [items]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = items
      .filter((item) => statusFilter === "ALL" || item.status === statusFilter)
      .filter((item) => !departmentFilter || departmentKey(item) === departmentFilter)
      .filter((item) => !termFilter || String(item.semester_id) === termFilter)
      .filter((item) => {
        if (!query) return true;
        return [
          item.first_name,
          item.middle_name,
          item.last_name,
          item.email,
          item.school_id,
          item.program_code,
          item.department_name,
          item.college_name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);
      });

    if (sortOrder === "newest") return list.sort(sortBySubmitted("newest"));
    if (sortOrder === "name") {
      return list.sort((a, b) => fullName(a).localeCompare(fullName(b)));
    }
    return list.sort(sortBySubmitted("oldest"));
  }, [items, statusFilter, departmentFilter, termFilter, search, sortOrder]);

  const selected = useMemo(
    () => items.find((item) => item.verification_id === selectedId) ?? null,
    [items, selectedId],
  );

  const previousApplications = useMemo(() => {
    if (!selected) return [];
    return items
      .filter(
        (item) =>
          item.user_id === selected.user_id && item.verification_id !== selected.verification_id,
      )
      .sort(sortBySubmitted("newest"));
  }, [items, selected]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const queuePosition = selected
    ? pendingQueue.findIndex((item) => item.verification_id === selected.verification_id) + 1
    : 0;

  const openModal = (item) => {
    setSelectedId(item.verification_id);
    setRemarks(item.remarks || "");
    setPreview(null);
    setReviewError("");
  };

  const closeModal = () => {
    if (sending) return;
    setSelectedId(null);
    setPreview(null);
    setReviewError("");
  };

  const review = async (decision) => {
    if (!selected) return;
    if (decision === "REJECTED" && !remarks.trim()) {
      setReviewError("Remarks are required when rejecting a faculty application.");
      return;
    }

    setSending(true);
    setReviewError("");
    try {
      await reviewVerification(selected.verification_id, decision, remarks.trim() || undefined);
      const currentIndex = pendingQueue.findIndex(
        (item) => item.verification_id === selected.verification_id,
      );
      const nextPending = currentIndex >= 0
        ? pendingQueue[currentIndex + 1] ?? null
        : pendingQueue[0] ?? null;

      setToast({
        tone: "success",
        message: `Faculty application ${decision === "APPROVED" ? "approved" : "rejected"} for ${fullName(selected) || selected.email}.`,
      });

      await load();

      if (nextPending) {
        setSelectedId(nextPending.verification_id);
        setRemarks(nextPending.remarks || "");
      } else {
        setSelectedId(null);
        setRemarks("");
      }
      setPreview(null);
    } catch (requestError) {
      setReviewError(errorMessage(requestError));
    } finally {
      setSending(false);
    }
  };

  const openPreview = async (document) => {
    setDocumentsError("");
    setPreviewLoadingId(document.document_id);
    try {
      const blob = await downloadDocument(document.document_id);
      const url = URL.createObjectURL(blob);
      setPreview({ url, name: document.file_name, mime: document.mime_type });
    } catch (requestError) {
      setDocumentsError(errorMessage(requestError));
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const downloadFile = async (document) => {
    setDocumentsError("");
    try {
      const blob = await downloadDocument(document.document_id);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = document.file_name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setDocumentsError(errorMessage(requestError));
    }
  };

  const jumpToNextPending = () => {
    const next = pendingQueue.find((item) => item.verification_id !== selectedId);
    if (next) openModal(next);
  };

  return (
    <main className="atp-page">
      <header className="atp-header role-page-header">
        <div className="atp-header-main role-page-header-main">
          <p className="role-page-eyebrow">College Administration</p>
          <PageHeading className="atp-title role-page-title" icon="profile">Faculty Approvals</PageHeading>
          <p className="atp-subtitle">
            Review faculty verification applications for your college, inspect supporting documents, and approve access.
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

      <section className="atp-surface" aria-label="Faculty applications">
        <div className="atp-controls">
          <div className="atp-tabs-row">
            <div className="atp-tabs" role="group" aria-label="Filter by status">
              {[
                { key: "PENDING", label: "Pending" },
                { key: "APPROVED", label: "Approved" },
                { key: "REJECTED", label: "Rejected" },
                { key: "ALL", label: "All" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className="atp-tab"
                  aria-pressed={statusFilter === tab.key}
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setPage(1);
                  }}
                >
                  {tab.label}
                  <i className="atp-tab-count">{tab.key === "ALL" ? items.length : counts[tab.key]}</i>
                </button>
              ))}
            </div>
            <span className="atp-count-pill">{filtered.length} shown</span>
          </div>

          {departmentStats.length > 0 && (
            <div className="atp-chips-bar" aria-label="Pending workload by department">
              <span className="atp-chips-label">Pending by dept</span>
              <button
                type="button"
                className="atp-chip"
                aria-pressed={departmentFilter === ""}
                onClick={() => {
                  setDepartmentFilter("");
                  setPage(1);
                }}
              >
                All <i>{pendingQueue.length}</i>
              </button>
              {departmentStats.map(([key, count]) => (
                <button
                  key={key}
                  type="button"
                  className="atp-chip"
                  aria-pressed={departmentFilter === key}
                  onClick={() => {
                    setDepartmentFilter(key);
                    setPage(1);
                  }}
                >
                  {departmentLabel(key)} <i>{count}</i>
                </button>
              ))}
            </div>
          )}

          <div className="atp-filter-row">
            <div className="atp-search">
              <Icon name="search" className="atp-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search name, email, school ID, or department"
                aria-label="Search faculty applications"
              />
            </div>

            <select
              className="atp-select"
              value={termFilter}
              onChange={(event) => {
                setTermFilter(event.target.value);
                setPage(1);
              }}
              aria-label="Filter by term"
            >
              <option value="">All terms</option>
              {termOptions.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>

            <select
              className="atp-select"
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
              aria-label="Sort applications"
            >
              <option value="oldest">Oldest first</option>
              <option value="newest">Newest first</option>
              <option value="name">Name A–Z</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="atp-skeleton" aria-busy="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="atp-skeleton-row" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="atp-empty">
            <Icon name="profile" className="atp-empty-icon" />
            <p className="atp-empty-title">No faculty applications match this view</p>
            <p className="atp-empty-msg">
              Adjust the filters or clear the search to see other applications.
            </p>
          </div>
        ) : (
          <>
            <div className="atp-table-wrap">
              <table className="atp-table">
                <thead>
                  <tr>
                    <th className="atp-col-num">Queue</th>
                    <th>Applicant</th>
                    <th>Department</th>
                    <th>Term</th>
                    <th>Submitted</th>
                    <th>Status</th>
                    <th className="atp-col-action">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((item) => {
                    const pendingIndex = pendingQueue.findIndex(
                      (entry) => entry.verification_id === item.verification_id,
                    );
                    const waitDays = daysSince(item.submitted_at);
                    return (
                      <tr
                        key={item.verification_id}
                        onClick={() => openModal(item)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            openModal(item);
                          }
                        }}
                        tabIndex={0}
                      >
                        <td className="atp-col-num">
                          {pendingIndex >= 0 ? `#${pendingIndex + 1}` : "—"}
                        </td>
                        <td>
                          <div className="atp-cell-stack">
                            <span className="atp-cell-primary">{fullName(item) || item.email}</span>
                            <span className="atp-cell-secondary">
                              {item.school_id ? `ID ${item.school_id}` : item.email}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="atp-cell-stack">
                            <span className="atp-cell-primary">{item.department_name || "—"}</span>
                            <span className="atp-cell-secondary">{item.program_code || "—"}</span>
                          </div>
                        </td>
                        <td>{termLabel(item)}</td>
                        <td>
                          <div className="atp-cell-stack">
                            <span className="atp-cell-primary">{formatDate(item.submitted_at)}</span>
                            {item.status === "PENDING" ? (
                              <span
                                className={`atp-wait${waitDays >= 5 ? " atp-wait--late" : waitDays >= 2 ? " atp-wait--warn" : ""}`}
                              >
                                {waitDays === 0 ? "Submitted today" : `Waiting ${waitDays}d`}
                              </span>
                            ) : (
                              <span className="atp-cell-secondary">Reviewed {formatDate(item.reviewed_at)}</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className={`atp-badge atp-badge--${statusTone(item.status)}`}>
                            {item.status}
                          </span>
                        </td>
                        <td className="atp-col-action">
                          <button
                            type="button"
                            className="atp-row-btn"
                            onClick={(event) => {
                              event.stopPropagation();
                              openModal(item);
                            }}
                          >
                            Review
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
        open={Boolean(selected)}
        title={selected ? fullName(selected) || selected.email : "Faculty Application"}
        headerContent={
          selected ? (
            <span className={`atp-badge atp-badge--${statusTone(selected.status)}`}>
              {selected.status}
            </span>
          ) : null
        }
        onClose={closeModal}
        className="atp-modal"
        adminScope
      >
        {selected && (
          <div className="atp-modal-content">
            <p className="atp-modal-sub">
              Application #{selected.verification_id}
              {queuePosition > 0 ? ` · Queue #${queuePosition}` : ""}
              {selected.email ? (
                <>
                  {" · "}
                  <a href={`mailto:${selected.email}`}>{selected.email}</a>
                </>
              ) : null}
            </p>

            <dl className="atp-facts">
              <div>
                <dt>School ID</dt>
                <dd>{selected.school_id || "—"}</dd>
              </div>
              <div>
                <dt>Department</dt>
                <dd>{selected.department_name || "—"}</dd>
              </div>
              <div>
                <dt>Program</dt>
                <dd>{selected.program_code || "—"}</dd>
              </div>
              <div>
                <dt>College</dt>
                <dd>{selected.college_name || "—"}</dd>
              </div>
              <div>
                <dt>Term</dt>
                <dd>{termLabel(selected)}</dd>
              </div>
              <div>
                <dt>Submitted</dt>
                <dd>{formatDateTime(selected.submitted_at)}</dd>
              </div>
              <div>
                <dt>{selected.status === "PENDING" ? "Waiting" : "Reviewed"}</dt>
                <dd>
                  {selected.status === "PENDING"
                    ? `${daysSince(selected.submitted_at)} day${daysSince(selected.submitted_at) === 1 ? "" : "s"}`
                    : formatDateTime(selected.reviewed_at)}
                </dd>
              </div>
            </dl>

            {previousApplications.length > 0 && (
              <section className="atp-section">
                <div className="atp-section-head">
                  <h4 className="atp-section-title">Previous applications</h4>
                  <span className="atp-count-pill">{previousApplications.length}</span>
                </div>
                <ul className="atp-list">
                  {previousApplications.map((entry) => (
                    <li key={entry.verification_id} className="atp-list-item">
                      <span>{termLabel(entry)}</span>
                      <span className={`atp-badge atp-badge--${statusTone(entry.status)}`}>
                        {entry.status}
                      </span>
                      <span className="atp-cell-secondary">{formatDate(entry.submitted_at)}</span>
                    </li>
                  ))}
                </ul>
                {previousApplications.some((entry) => entry.status === "REJECTED") && (
                  <p className="atp-modal-alert">
                    This applicant has a previously rejected submission — check what changed before deciding.
                  </p>
                )}
              </section>
            )}

            <section className="atp-section">
              <div className="atp-section-head">
                <h4 className="atp-section-title">Supporting documents</h4>
                <span className="atp-count-pill">{documents.length}/{MAX_DOCUMENTS}</span>
              </div>

              {documentsError && (
                <p className="atp-modal-alert atp-modal-alert--danger" role="alert">{documentsError}</p>
              )}

              {documentsLoading ? (
                <p className="atp-modal-note">Loading documents…</p>
              ) : documents.length === 0 ? (
                <p className="atp-modal-note">No documents uploaded for this application.</p>
              ) : (
                <ul className="atp-docs">
                  {documents.map((document) => (
                    <li key={document.document_id} className="atp-doc">
                      <span className="atp-doc-ext">{fileExtension(document)}</span>
                      <div className="atp-doc-main">
                        <strong>{document.file_name}</strong>
                        <span>{formatDate(document.uploaded_at)}</span>
                      </div>
                      <div className="atp-doc-actions">
                        <button
                          type="button"
                          className="atp-link-btn"
                          onClick={() => void openPreview(document)}
                          disabled={previewLoadingId === document.document_id}
                        >
                          {previewLoadingId === document.document_id ? "Opening…" : "Preview"}
                        </button>
                        <button
                          type="button"
                          className="atp-link-btn"
                          onClick={() => void downloadFile(document)}
                        >
                          Download
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {preview && (
                <div className="atp-preview">
                  <div className="atp-preview-head">
                    <span>{preview.name}</span>
                    <button type="button" className="atp-link-btn" onClick={() => setPreview(null)}>
                      Close preview
                    </button>
                  </div>
                  {preview.mime === "application/pdf" ? (
                    <iframe title={preview.name} src={preview.url} className="atp-preview-frame" />
                  ) : preview.mime?.startsWith("image/") ? (
                    <img src={preview.url} alt={preview.name} className="atp-preview-image" />
                  ) : (
                    <p className="atp-modal-note" style={{ padding: 14 }}>
                      This file type cannot be previewed. Download it instead.
                    </p>
                  )}
                </div>
              )}
            </section>

            <section className="atp-section">
              <div className="atp-section-head">
                <label htmlFor="fac-modal-remarks" className="atp-section-title">Reviewer remarks</label>
                <span className="atp-modal-note" style={{ textAlign: "right", flex: "none" }}>{remarks.length}/500</span>
              </div>
              <textarea
                id="fac-modal-remarks"
                className="atp-textarea"
                value={remarks}
                maxLength={500}
                onChange={(event) => setRemarks(event.target.value)}
                disabled={selected.status !== "PENDING" || sending}
                placeholder={
                  selected.status === "PENDING"
                    ? "Optional when approving. Required when rejecting — explain what the applicant must correct."
                    : "This application has already been reviewed."
                }
              />
            </section>

            {reviewError && (
              <p className="atp-modal-alert atp-modal-alert--danger" role="alert">{reviewError}</p>
            )}

            <footer className={`atp-modal-footer${selected.status !== "PENDING" ? " atp-modal-footer--split" : ""}`}>
              {selected.status === "PENDING" ? (
                <>
                  <button type="button" className="atp-btn atp-btn--ghost" onClick={closeModal} disabled={sending}>
                    Close
                  </button>
                  <button
                    type="button"
                    className="atp-btn atp-btn--danger"
                    disabled={sending}
                    onClick={() => void review("REJECTED")}
                  >
                    {sending ? "Saving…" : "Reject"}
                  </button>
                  <button
                    type="button"
                    className="atp-btn"
                    disabled={sending}
                    onClick={() => void review("APPROVED")}
                  >
                    {sending ? "Saving…" : "Approve & next"}
                  </button>
                </>
              ) : (
                <>
                  <span className="atp-modal-note">
                    {selected.remarks ? `“${selected.remarks}”` : "No remarks recorded."}
                  </span>
                  <div className="atp-cell-inline">
                    <button type="button" className="atp-btn atp-btn--ghost" onClick={closeModal}>
                      Close
                    </button>
                    <button
                      type="button"
                      className="atp-btn"
                      onClick={jumpToNextPending}
                      disabled={!pendingQueue.length}
                    >
                      Next pending
                    </button>
                  </div>
                </>
              )}
            </footer>
          </div>
        )}
      </Modal>
    </main>
  );
}
