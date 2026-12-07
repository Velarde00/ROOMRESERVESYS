import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/useAuth.js";
import Icon from "@/components/Icon.jsx";
import { apiErrorMessage } from "@/services/api.js";
import {
  downloadDocument,
  listDocuments,
  listVerifications,
  reviewVerification,
} from "@/services/verificationService.js";
import "./FacultyApprovals.css";

const PAGE_SIZE = 10;
const MAX_DOCUMENTS = 5;
const UNASSIGNED = "__NONE__";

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
const departmentKey = (item) => item.department_name || UNASSIGNED;
const departmentLabel = (key) => (key === UNASSIGNED ? "Unassigned" : key);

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
  const reviewRef = useRef(null);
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
      const collegeId = user?.college_id || null;
      const data = await listVerifications("", collegeId);
      const all = Array.isArray(data?.verifications) ? data.verifications : [];
      setItems(all.filter((item) => item.verification_type === "FACULTY"));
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
    if (!selectedId || !window.matchMedia("(max-width: 700px)").matches) return;
    reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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

  const oldestPendingDays = pendingQueue.length ? daysSince(pendingQueue[0].submitted_at) : 0;
  const queuePosition = selected
    ? pendingQueue.findIndex((item) => item.verification_id === selected.verification_id) + 1
    : 0;

  const selectItem = (item) => {
    setSelectedId(item.verification_id);
    setRemarks(item.remarks || "");
    setPreview(null);
    setReviewError("");
  };

  const returnToQueue = () => {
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
    if (next) selectItem(next);
  };

  return (
    <main className={`sa-dash fac-page${selectedId ? " fac-page--review" : ""}`}>
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">College Administration</p>
          <h1 className="sa-dash-title">Faculty Approvals</h1>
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
        <p className={`fac-toast fac-toast--${toast.tone}`} role="status">{toast.message}</p>
      )}

      <section className="fac-metrics" aria-label="Faculty application metrics">
        <div className="fac-metric">
          <span className="fac-metric-label">Pending</span>
          <span className="fac-metric-value">{counts.PENDING}</span>
        </div>
        <div className="fac-metric">
          <span className="fac-metric-label">Oldest pending</span>
          <span className="fac-metric-value">
            {oldestPendingDays}
            <small>{oldestPendingDays === 1 ? "day" : "days"}</small>
          </span>
        </div>
        <div className="fac-metric">
          <span className="fac-metric-label">Approved</span>
          <span className="fac-metric-value">{counts.APPROVED}</span>
        </div>
        <div className="fac-metric">
          <span className="fac-metric-label">Rejected</span>
          <span className="fac-metric-value">{counts.REJECTED}</span>
        </div>
        <div className="fac-metric fac-metric--wide">
          <span className="fac-metric-label">Reviewed</span>
          <span className="fac-metric-value">
            {counts.APPROVED + counts.REJECTED}
            <small>of {items.length} applications</small>
          </span>
        </div>
      </section>

      <div className="fac-layout">
        <section className="fac-queue" aria-label="Faculty applications">
          <div className="fac-queue-head">
            <h2 className="fac-queue-title">Applications</h2>
            <span className="sa-dash-count-tag">{filtered.length} shown</span>
          </div>

          {departmentStats.length > 0 && (
            <div className="fac-departments" aria-label="Pending workload by department">
              <span className="fac-departments-label">Pending by department</span>
              <div className="fac-department-chips">
                <button
                  type="button"
                  className="fac-dept-chip"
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
                    className="fac-dept-chip"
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
            </div>
          )}

          <div className="fac-toolbar">
            <div className="fac-tabs" role="group" aria-label="Filter by status">
              {[
                { key: "PENDING", label: "Pending" },
                { key: "APPROVED", label: "Approved" },
                { key: "REJECTED", label: "Rejected" },
                { key: "ALL", label: "All" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className="fac-tab"
                  aria-pressed={statusFilter === tab.key}
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setPage(1);
                  }}
                >
                  {tab.label}
                  <i>{tab.key === "ALL" ? items.length : counts[tab.key]}</i>
                </button>
              ))}
            </div>

            <div className="fac-tools">
              <div className="sa-dash-search fac-search">
                <Icon name="users" className="sa-dash-search-icon" />
                <input
                  type="search"
                  className="sa-dash-input"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search name, email, department"
                  aria-label="Search faculty applications"
                />
              </div>

              <select
                className="sa-dash-input fac-select"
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
                className="sa-dash-input fac-select"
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
            <div className="sa-dash-skeleton-wrap">
              <div className="sa-dash-skeleton-row" />
              <div className="sa-dash-skeleton-row" />
              <div className="sa-dash-skeleton-row" />
            </div>
          ) : visible.length === 0 ? (
            <div className="sa-dash-empty">
              <Icon name="profile" className="sa-dash-empty-icon" />
              <p className="sa-dash-empty-title">No faculty applications match this view</p>
              <p className="sa-dash-empty-msg">Adjust the filters or clear the search to see other applications.</p>
            </div>
          ) : (
            <>
              <div className="fac-table-wrap">
                <table className="fac-table">
                  <thead>
                    <tr>
                      <th className="fac-col-pos">Queue</th>
                      <th>Applicant</th>
                      <th>Department</th>
                      <th>Term</th>
                      <th>Submitted</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((item) => {
                      const isSelected = item.verification_id === selectedId;
                      const pendingIndex = pendingQueue.findIndex(
                        (entry) => entry.verification_id === item.verification_id,
                      );
                      const waitDays = daysSince(item.submitted_at);
                      return (
                        <tr
                          key={item.verification_id}
                          className={isSelected ? "is-selected" : undefined}
                          onClick={() => selectItem(item)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              selectItem(item);
                            }
                          }}
                          tabIndex={0}
                          aria-selected={isSelected}
                        >
                          <td className="fac-col-pos">
                            {pendingIndex >= 0 ? `#${pendingIndex + 1}` : "—"}
                          </td>
                          <td>
                            <div className="fac-applicant">
                              <strong>{fullName(item) || item.email}</strong>
                              <span>{item.school_id ? `ID ${item.school_id}` : item.email}</span>
                            </div>
                          </td>
                          <td>
                            <div className="fac-applicant">
                              <strong>{item.department_name || "Unassigned"}</strong>
                              <span>{item.program_code || "—"}</span>
                            </div>
                          </td>
                          <td>{termLabel(item)}</td>
                          <td>
                            <div className="fac-applicant">
                              <strong>{formatDate(item.submitted_at)}</strong>
                              {item.status === "PENDING" ? (
                                <span
                                  className={`fac-wait${waitDays >= 5 ? " is-late" : waitDays >= 2 ? " is-warn" : ""}`}
                                >
                                  {waitDays === 0 ? "Submitted today" : `Waiting ${waitDays}d`}
                                </span>
                              ) : (
                                <span>Reviewed {formatDate(item.reviewed_at)}</span>
                              )}
                            </div>
                          </td>
                          <td>
                            <span className={`sa-dash-badge sa-dash-badge--${statusTone(item.status)}`}>
                              {item.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="fac-pager">
                <span>
                  Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of{" "}
                  {filtered.length}
                </span>
                <div className="fac-pager-actions">
                  <button
                    type="button"
                    className="sa-dash-btn sa-dash-btn--sm"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    Previous
                  </button>
                  <span className="fac-pager-page">Page {currentPage} of {pages}</span>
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

        <aside ref={reviewRef} className="fac-review" aria-label="Application review panel">
          {selectedId && (
            <button type="button" className="fac-mobile-back" onClick={returnToQueue}>
              <Icon name="chevron" className="fac-back-icon" />
              <span>Back to applications</span>
            </button>
          )}
          {!selected ? (
            <div className="fac-review-empty">
              <Icon name="profile" className="sa-dash-empty-icon" />
              <p className="sa-dash-empty-title">Select an application</p>
              <p className="sa-dash-empty-msg">
                Pick a row in the queue to inspect credentials, documents, and prior applications.
              </p>
            </div>
          ) : (
            <>
              <header className="fac-review-head">
                <div className="fac-review-title">
                  <p className="fac-review-eyebrow">
                    Application #{selected.verification_id}
                    {queuePosition > 0 && ` · position #${queuePosition} in queue`}
                  </p>
                  <h2>{fullName(selected) || selected.email}</h2>
                  <p className="fac-review-sub">
                    <a className="sa-dash-link" href={`mailto:${selected.email}`}>{selected.email}</a>
                  </p>
                </div>
                <span className={`sa-dash-badge sa-dash-badge--${statusTone(selected.status)}`}>
                  {selected.status}
                </span>
              </header>

              <dl className="fac-facts">
                <div>
                  <dt>School ID</dt>
                  <dd>{selected.school_id || "—"}</dd>
                </div>
                <div>
                  <dt>Department</dt>
                  <dd>{selected.department_name || "Unassigned"}</dd>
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
                <section className="fac-section">
                  <div className="fac-section-head">
                    <h3>Previous applications</h3>
                    <span className="sa-dash-count-tag">{previousApplications.length}</span>
                  </div>
                  <ul className="fac-history">
                    {previousApplications.map((entry) => (
                      <li key={entry.verification_id}>
                        <span className="fac-history-term">{termLabel(entry)}</span>
                        <span className={`sa-dash-badge sa-dash-badge--${statusTone(entry.status)}`}>
                          {entry.status}
                        </span>
                        <span className="fac-history-date">{formatDate(entry.submitted_at)}</span>
                      </li>
                    ))}
                  </ul>
                  {previousApplications.some((entry) => entry.status === "REJECTED") && (
                    <p className="fac-note">
                      This applicant has a previously rejected submission — check what changed before deciding.
                    </p>
                  )}
                </section>
              )}

              <section className="fac-section">
                <div className="fac-section-head">
                  <h3>Supporting documents</h3>
                  <span className="sa-dash-count-tag">{documents.length}/{MAX_DOCUMENTS}</span>
                </div>

                {documentsError && <p className="fac-inline-error" role="alert">{documentsError}</p>}

                {documentsLoading ? (
                  <p className="sa-dash-muted">Loading documents…</p>
                ) : documents.length === 0 ? (
                  <p className="sa-dash-muted">No documents uploaded for this application.</p>
                ) : (
                  <ul className="fac-docs">
                    {documents.map((document) => (
                      <li key={document.document_id} className="fac-doc">
                        <span className="fac-doc-ext">{fileExtension(document)}</span>
                        <div className="fac-doc-main">
                          <strong>{document.file_name}</strong>
                          <span>{formatDate(document.uploaded_at)}</span>
                        </div>
                        <div className="fac-doc-actions">
                          <button
                            type="button"
                            className="sa-dash-link"
                            onClick={() => void openPreview(document)}
                            disabled={previewLoadingId === document.document_id}
                          >
                            {previewLoadingId === document.document_id ? "Opening…" : "Preview"}
                          </button>
                          <button
                            type="button"
                            className="sa-dash-link"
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
                  <div className="fac-preview">
                    <div className="fac-preview-head">
                      <span>{preview.name}</span>
                      <button type="button" className="sa-dash-link" onClick={() => setPreview(null)}>
                        Close
                      </button>
                    </div>
                    {preview.mime === "application/pdf" ? (
                      <iframe title={preview.name} src={preview.url} className="fac-preview-frame" />
                    ) : preview.mime?.startsWith("image/") ? (
                      <img src={preview.url} alt={preview.name} className="fac-preview-image" />
                    ) : (
                      <p className="sa-dash-muted">This file type cannot be previewed. Download it instead.</p>
                    )}
                  </div>
                )}
              </section>

              <section className="fac-section">
                <div className="fac-section-head">
                  <h3>Reviewer remarks</h3>
                  <span className="fac-remarks-count">{remarks.length}/500</span>
                </div>
                <textarea
                  className="fac-remarks"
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

              {reviewError && <p className="fac-inline-error" role="alert">{reviewError}</p>}

              <footer className="fac-decision">
                {selected.status === "PENDING" ? (
                  <>
                    <button
                      type="button"
                      className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger"
                      disabled={sending}
                      onClick={() => void review("REJECTED")}
                    >
                      {sending ? "Saving…" : "Reject"}
                    </button>
                    <button
                      type="button"
                      className="sa-dash-btn sa-dash-btn--sm"
                      disabled={sending}
                      onClick={() => void review("APPROVED")}
                    >
                      {sending ? "Saving…" : "Approve & next"}
                    </button>
                  </>
                ) : (
                  <>
                    <span className="fac-decision-note">
                      {selected.remarks ? `“${selected.remarks}”` : "No remarks recorded."}
                    </span>
                    <button
                      type="button"
                      className="sa-dash-btn sa-dash-btn--sm"
                      onClick={jumpToNextPending}
                      disabled={!pendingQueue.length}
                    >
                      Next pending
                    </button>
                  </>
                )}
              </footer>
            </>
          )}
        </aside>
      </div>
    </main>
  );
}
