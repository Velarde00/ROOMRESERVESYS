import { useEffect, useState } from "react";
import Modal from "@/components/Modal.jsx";
import Icon from "@/components/Icon.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import { apiErrorMessage } from "@/services/api.js";
import { archive, create, list, setCurrent, update } from "@/services/semesterService.js";
import "./Semesters.css";

const blank = { academic_year: "", semester_name: "", start_date: "", end_date: "", is_current: false };

export default function Semesters() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await list();
      setItems(Array.isArray(data?.semesters) ? data.semesters : []);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = { ...draft, is_current: Boolean(draft.is_current) };
      if (draft.semester_id) await update(draft.semester_id, payload);
      else await create(payload);
      setDraft(null);
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const archiveReason = (item) =>
    item.is_current
      ? "Set another semester as current first"
      : item.period_status !== "PAST"
      ? "Only ended semesters can be archived"
      : "";

  const act = async () => {
    setError("");
    try {
      if (confirm.type === "current") await setCurrent(confirm.item.semester_id);
      else await archive(confirm.item.semester_id);
      setConfirm(null);
      await load();
    } catch (err) {
      setError(err.data?.error || err.data?.message || apiErrorMessage(err));
    }
  };

  return (
    <main className="sa-dash">
      <header className="sa-dash-header role-page-header">
        <div className="sa-dash-header-main role-page-header-main">
          <p className="sa-dash-eyebrow role-page-eyebrow">College Administration</p>
          <PageHeading className="sa-dash-title role-page-title" icon="calendar">Semesters</PageHeading>
        </div>
        <div className="sa-dash-header-actions role-page-header-side">
          <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={() => setDraft(blank)}>
            Create semester
          </button>
        </div>
      </header>

      {error && <p className="sa-dash-panel-error" role="alert">{error}</p>}

      <section className="sa-dash-panel" aria-label="Semesters">
        <div className="sa-dash-panel-head">
          <h2 className="sa-dash-panel-title">All Semesters</h2>
          <span className="sa-dash-count-tag">{items.length}</span>
        </div>
        {loading ? (
          <div className="sa-dash-skeleton-wrap">
            <div className="sa-dash-skeleton-row" />
            <div className="sa-dash-skeleton-row" />
            <div className="sa-dash-skeleton-row" />
          </div>
        ) : !items.length ? (
          <div className="sa-dash-empty">
            <p className="sa-dash-empty-title">No semesters found.</p>
          </div>
        ) : (
          <div className="sa-dash-table-wrap">
            <table className="sa-dash-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Dates</th>
                  <th>Status</th>
                  <th className="sa-dash-ta-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const reason = archiveReason(item);
                  return (
                    <tr key={item.semester_id}>
                      <td><strong>{item.academic_year} {item.semester_name}</strong></td>
                      <td>{item.start_date} to {item.end_date}</td>
                      <td>
                        <span className={`sa-dash-badge sa-dash-badge--${item.is_current ? "active" : item.is_archived ? "muted" : "muted"}`}>
                          {item.is_current ? "Current" : item.is_archived ? "Archived" : item.period_status}
                        </span>
                      </td>
                      <td className="sa-dash-ta-right">
                        <div className="sa-dash-row-actions">
                          <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={() => setDraft(item)}>
                            Edit
                          </button>
                          <button type="button" className="sa-dash-btn sa-dash-btn--sm" disabled={item.is_current || item.is_archived} onClick={() => setConfirm({ type: "current", item })}>
                            Set current
                          </button>
                          {!item.is_archived && (
                            <span title={reason}>
                              <button type="button" className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger" disabled={Boolean(reason)} onClick={() => setConfirm({ type: "archive", item })}>
                                Archive
                              </button>
                              {reason && <small className="sa-dash-muted" style={{ marginLeft: 4 }}>{reason}</small>}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={!!draft} title={draft?.semester_id ? "Edit semester" : "Create semester"} onClose={() => setDraft(null)}>
        {draft && (
          <form className="sa-dash-form" onSubmit={save}>
            <div className="sa-dash-field">
              <label>Academic year</label>
              <input value={draft.academic_year} onChange={(e) => setDraft({ ...draft, academic_year: e.target.value })} required />
            </div>
            <div className="sa-dash-field">
              <label>Semester name</label>
              <select value={draft.semester_name} onChange={(e) => setDraft({ ...draft, semester_name: e.target.value })} required>
                <option value="">Select</option>
                <option>1ST SEMESTER</option>
                <option>2ND SEMESTER</option>
                <option>SUMMER</option>
              </select>
            </div>
            <div className="sa-dash-field">
              <label>Start date</label>
              <input type="date" value={draft.start_date} onChange={(e) => setDraft({ ...draft, start_date: e.target.value })} required />
            </div>
            <div className="sa-dash-field">
              <label>End date</label>
              <input type="date" value={draft.end_date} onChange={(e) => setDraft({ ...draft, end_date: e.target.value })} required />
            </div>
            <div className="sa-dash-form-actions">
              <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={() => setDraft(null)}>Cancel</button>
              <button type="submit" className="sa-dash-btn sa-dash-btn--sm" disabled={saving}>
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!confirm} title="Confirm action" onClose={() => setConfirm(null)}>
        {confirm && (
          <div className="sa-dash-form">
            <p>Are you sure you want to {confirm.type === "current" ? "set this as the current semester" : "archive this semester"}?</p>
            <div className="sa-dash-form-actions">
              <button type="button" className="sa-dash-btn sa-dash-btn--sm" onClick={() => setConfirm(null)}>Cancel</button>
              <button type="button" className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--danger" onClick={act}>Confirm</button>
            </div>
          </div>
        )}
      </Modal>
    </main>
  );
}