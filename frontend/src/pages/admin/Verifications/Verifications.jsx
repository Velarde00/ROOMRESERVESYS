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
import "./Verifications.css";

const PAGE_SIZE = 12;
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

export default function AdminVerifications() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const loadInFlightRef = useRef(false);

  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [search, setSearch] = useState("");
  const [programFilter, setProgramFilter] = useState("");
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
      setItems(all.filter((item) => item.verification_type === "STUDENT"));
      setLastUpdated(new Date());
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      loadInFlightRef.current = false;
      if (!background) setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const runInitialLoad = async () => {
      await load();
    };
    void runInitialLoad();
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

  const programOptions = useMemo(
    () =>
      [...new Set(items.map((item) => item.program_code || item.department_name).filter(Boolean))].sort(),
    [items],
  );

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
      .filter((item) => !programFilter || (item.program_code || item.department_name) === programFilter)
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
          item.college_code,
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
  }, [items, statusFilter, programFilter, termFilter, search, sortOrder]);

  const selected = useMemo(
    () => items.find((item) => item.verification_id === selectedId) ?? null,
    [items, selectedId],
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const oldestPendingDays = pendingQueue.length ? daysSince(pendingQueue[0].submitted_at) : 0;
  const queuePosition = selected ? pendingQueue.findIndex((item) => item.verification_id === selected.verification_id) + 1 : 0;

  const resetPage = () => setPage(1);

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
      setReviewError("Remarks are required when rejecting a COR submission.");
      return;
    }

    setSending(true);
    setReviewError("");
    try {
      const result = await reviewVerification(selected.verification_id, decision, remarks);
      const currentQueueIndex = pendingQueue.findIndex(
        (item) => item.verification_id === selected.verification_id,
      );
      const nextPending = currentQueueIndex >= 0
        ? pendingQueue[currentQueueIndex + 1] ?? null
        : pendingQueue[0] ?? null;

      setToast({
        tone: result?.emailSent === false ? "warning" : "success",
        message: result?.emailSent === false
          ? `${result.message} The student may not have been notified.`
          : `COR ${decision === "APPROVED" ? "approved" : "rejected"} for ${fullName(selected)}.`,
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
    if (next) {
      selectItem(next);
    }
  };

  return (
    <main className={`sa-dash cor-page${selectedId ? " cor-page--review" : ""}`}>
      <header className="sa-dash-header">
        <div className="sa-dash-header-main">
          <p className="sa-dash-eyebrow">College Administration</p>
          <h1 className="sa-dash-title">Student COR Queue</h1>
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
        <p className={`cor-toast cor-toast--${toast.tone}`} role="status">{toast.message}</p>
      )}

      <section className="cor-metrics" aria-label="COR queue metrics">
        <div className="cor-metric">
          <span className="cor-metric-label">Pending</span>
          <span className="cor-metric-value">{counts.PENDING}</span>
        </div>
        <div className="cor-metric">
          <span className="cor-metric-label">Oldest pending</span>
          <span className="cor-metric-value">
            {oldestPendingDays}
            <small>{oldestPendingDays === 1 ? "day" : "days"}</small>
          </span>
        </div>
        <div className="cor-metric">
          <span className="cor-metric-label">Approved</span>
          <span className="cor-metric-value">{counts.APPROVED}</span>
        </div>
        <div className="cor-metric">
          <span className="cor-metric-label">Rejected</span>
          <span className="cor-metric-value">{counts.REJECTED}</span>
        </div>
        <div className="cor-metric cor-metric--wide">
          <span className="cor-metric-label">Already reviewed</span>
          <span className="cor-metric-value">
            {counts.APPROVED + counts.REJECTED}
            <small>of {items.length} submissions</small>
          </span>
        </div>
      </section>

      <div className="cor-layout">
        <section className="cor-queue" aria-label="COR submissions">
          <div className="cor-queue-head">
            <h2 className="cor-queue-title">Submissions</h2>
            <span className="sa-dash-count-tag">{filtered.length} shown</span>
          </div>

          <div className="cor-toolbar">
            <div className="cor-tabs" role="group" aria-label="Filter by status">
              {[
                { key: "PENDING", label: "Pending" },
                { key: "APPROVED", label: "Approved" },
                { key: "REJECTED", label: "Rejected" },
                { key: "ALL", label: "All" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className="cor-tab"
                  aria-pressed={statusFilter === tab.key}
                  onClick={() => {
                    setStatusFilter(tab.key);
                    resetPage();
                  }}
                >
                  {tab.label}
                  <i>{tab.key === "ALL" ? items.length : counts[tab.key]}</i>
                </button>
              ))}
            </div>

            <div className="cor-tools">
              <div className="sa-dash-search cor-search">
                <Icon name="users" className="sa-dash-search-icon" />
                <input
                  type="search"
                  className="sa-dash-input"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    resetPage();
                  }}
                  placeholder="Search student, ID, program"
                  aria-label="Search submissions"
                />
              </div>

              <select
                className="sa-dash-input cor-select"
                value={programFilter}
                onChange={(event) => {
                  setProgramFilter(event.target.value);
                  resetPage();
                }}
                aria-label="Filter by program"
              >
                <option value="">All programs</option>
                {programOptions.map((program) => (
                  <option key={program} value={program}>{program}</option>
                ))}
              </select>

              <select
                className="sa-dash-input cor-select"
                value={termFilter}
                onChange={(event) => {
                  setTermFilter(event.target.value);
                  resetPage();
                }}
                aria-label="Filter by term"
              >
                <option value="">All terms</option>
                {termOptions.map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>

              <select
                className="sa-dash-input cor-select"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
                aria-label="Sort submissions"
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
              <Icon name="document" className="sa-dash-empty-icon" />
              <p className="sa-dash-empty-title">No submissions match this view</p>
              <p className="sa-dash-empty-msg">Adjust the filters or clear the search to see other COR submissions.</p>
            </div>
          ) : (
            <>
              <div className="cor-table-wrap">
                <table className="cor-table">
                  <thead>
                    <tr>
                      <th className="cor-col-pos">Queue</th>
                      <th>Student</th>
                      <th>Program</th>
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
                          <td className="cor-col-pos">
                            {pendingIndex >= 0 ? `#${pendingIndex + 1}` : "—"}
                          </td>
                          <td>
                            <div className="cor-student">
                              <strong>{fullName(item)}</strong>
                              <span>{item.school_id ? `ID ${item.school_id}` : item.email}</span>
                            </div>
                          </td>
                          <td>
                            <div className="cor-student">
                              <strong>{item.program_code || "—"}</strong>
                              <span>{item.department_name || "—"}</span>
                            </div>
                          </td>
                          <td>{termLabel(item)}</td>
                          <td>
                            <div className="cor-student">
                              <strong>{formatDate(item.submitted_at)}</strong>
                              {item.status === "PENDING" ? (
                                <span
                                  className={`cor-wait${waitDays >= 5 ? " is-late" : waitDays >= 2 ? " is-warn" : ""}`}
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

              <div className="cor-pager">
                <span>
                  Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of{" "}
                  {filtered.length}
                </span>
                <div className="cor-pager-actions">
                  <button
                    type="button"
                    className="sa-dash-btn sa-dash-btn--sm"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    Previous
                  </button>
                  <span className="cor-pager-page">Page {currentPage} of {pages}</span>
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

        <aside ref={reviewRef} className="cor-review" aria-label="Review panel">
          {selectedId && (
            <button type="button" className="cor-mobile-back" onClick={returnToQueue}>
              <Icon name="chevron" className="cor-back-icon" />
              <span>Back to COR queue</span>
            </button>
          )}
          {!selected ? (
            <div className="cor-review-empty">
              <Icon name="document" className="sa-dash-empty-icon" />
              <p className="sa-dash-empty-title">Select a submission</p>
              <p className="sa-dash-empty-msg">Pick a row in the queue to inspect documents and record a decision.</p>
            </div>
          ) : (
            <>
              <header className="cor-review-head">
                <div className="cor-review-title">
                  <p className="cor-review-eyebrow">
                    COR #{selected.verification_id}
                    {queuePosition > 0 && ` · position #${queuePosition} in queue`}
                  </p>
                  <h2>{fullName(selected)}</h2>
                  <p className="cor-review-sub">{selected.email}</p>
                </div>
                <span className={`sa-dash-badge sa-dash-badge--${statusTone(selected.status)}`}>
                  {selected.status}
                </span>
              </header>

              <dl className="cor-facts">
                <div>
                  <dt>School ID</dt>
                  <dd>{selected.school_id || "—"}</dd>
                </div>
                <div>
                  <dt>Program</dt>
                  <dd>{selected.program_code || "—"}</dd>
                </div>
                <div>
                  <dt>Department</dt>
                  <dd>{selected.department_name || "—"}</dd>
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

              <section className="cor-section">
                <div className="cor-section-head">
                  <h3>Documents</h3>
                  <span className="sa-dash-count-tag">{documents.length}/{MAX_DOCUMENTS}</span>
                </div>

                {documentsError && <p className="cor-inline-error" role="alert">{documentsError}</p>}

                {documentsLoading ? (
                  <p className="sa-dash-muted">Loading documents…</p>
                ) : documents.length === 0 ? (
                  <p className="sa-dash-muted">No documents uploaded for this submission.</p>
                ) : (
                  <ul className="cor-docs">
                    {documents.map((document) => (
                      <li key={document.document_id} className="cor-doc">
                        <span className="cor-doc-ext">{fileExtension(document)}</span>
                        <div className="cor-doc-main">
                          <strong>{document.file_name}</strong>
                          <span>{formatDate(document.uploaded_at)}</span>
                        </div>
                        <div className="cor-doc-actions">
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
                  <div className="cor-preview">
                    <div className="cor-preview-head">
                      <span>{preview.name}</span>
                      <button type="button" className="sa-dash-link" onClick={() => setPreview(null)}>
                        Close
                      </button>
                    </div>
                    {preview.mime === "application/pdf" ? (
                      <iframe title={preview.name} src={preview.url} className="cor-preview-frame" />
                    ) : preview.mime?.startsWith("image/") ? (
                      <img src={preview.url} alt={preview.name} className="cor-preview-image" />
                    ) : (
                      <p className="sa-dash-muted">This file type cannot be previewed. Download it instead.</p>
                    )}
                  </div>
                )}
              </section>

              <section className="cor-section">
                <div className="cor-section-head">
                  <h3>Reviewer remarks</h3>
                  <span className="cor-remarks-count">{remarks.length}/500</span>
                </div>
                <textarea
                  className="cor-remarks"
                  value={remarks}
                  maxLength={500}
                  onChange={(event) => setRemarks(event.target.value)}
                  disabled={selected.status !== "PENDING" || sending}
                  placeholder={
                    selected.status === "PENDING"
                      ? "Optional when approving. Required when rejecting — tell the student what to fix."
                      : "This submission has already been reviewed."
                  }
                />
              </section>

              {reviewError && <p className="cor-inline-error" role="alert">{reviewError}</p>}

              <footer className="cor-decision">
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
                    <span className="cor-decision-note">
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
