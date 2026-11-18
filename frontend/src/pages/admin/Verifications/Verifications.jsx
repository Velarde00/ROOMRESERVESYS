import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/useAuth.js";
import Modal from "@/components/Modal.jsx";
import PageHeading from "@/components/PageHeading.jsx";
import { apiErrorMessage } from "@/services/api.js";
import { downloadDocument, listDocuments, listVerifications, reviewVerification } from "@/services/verificationService.js";
import "../AdminTools.css";

const PAGE_SIZE = 10;
const errorMessage = (error) => {
  if ([401, 403, 404, 409].includes(error.status)) return error.data?.message || apiErrorMessage(error);
  return error.data?.message || error.data?.error || apiErrorMessage(error);
};

export default function AdminVerifications() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [role, setRole] = useState("STUDENT");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { 
      const collegeId = user?.college_id;
      const data = await listVerifications(status, collegeId); 
      setItems(Array.isArray(data.verifications) ? data.verifications : []); 
    }
    catch (requestError) { setError(errorMessage(requestError)); }
    finally { setLoading(false); }
  }, [status, user]);
  useEffect(() => { 
    const loadAsync = async () => {
      await load();
    };
    loadAsync();
  }, [load]);

  const filtered = useMemo(() => items.filter((item) => item.verification_type === role && `${item.first_name} ${item.middle_name || ""} ${item.last_name} ${item.email}`.toLowerCase().includes(search.trim().toLowerCase())), [items, role, search]);
  const pendingCount = items.filter((item) => item.verification_type === role && item.status === "PENDING").length;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const open = async (item) => {
    setSelected(item); setRemarks(item.remarks || ""); setDocuments([]); setDocumentsLoading(true); setError("");
    try { const data = await listDocuments(item.verification_id); setDocuments(Array.isArray(data.documents) ? data.documents : []); }
    catch (requestError) { setError(errorMessage(requestError)); }
    finally { setDocumentsLoading(false); }
  };
  const review = async (decision) => {
    if (decision === "REJECTED" && !remarks.trim()) return setError("Remarks are required when rejecting a verification.");
    setSending(true); setError("");
    try {
      const result = await reviewVerification(selected.verification_id, decision, remarks);
      setSelected(null);
      await load();
      if (result.emailSent === false) setError(result.message);
    }
    catch (requestError) { setError(errorMessage(requestError)); }
    finally { setSending(false); }
  };
  const download = async (file) => {
    setError("");
    try {
      const blob = await downloadDocument(file.document_id);
      const url = URL.createObjectURL(blob); const link = document.createElement("a");
      link.href = url; link.download = file.file_name; link.click(); URL.revokeObjectURL(url);
    } catch (requestError) { setError(errorMessage(requestError)); }
  };

  return <main className="admin-tools"><header><p className="eyebrow">Administration</p><PageHeading icon="profile">Verification review</PageHeading><p>Review student and faculty institutional verification requests.</p></header>{error && <p className="admin-tools-alert" role="alert">{error}</p>}<div className="admin-tools-bar" role="tablist" aria-label="Verification type"><button className={role === "STUDENT" ? "primary" : ""} role="tab" aria-selected={role === "STUDENT"} onClick={() => { setRole("STUDENT"); setPage(1); }}>Student {role === "STUDENT" && `(${pendingCount})`}</button><button className={role === "FACULTY" ? "primary" : ""} role="tab" aria-selected={role === "FACULTY"} onClick={() => { setRole("FACULTY"); setPage(1); }}>Faculty {role === "FACULTY" && `(${pendingCount})`}</button><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} aria-label="Filter by status"><option value="">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name or email" aria-label="Search name or email" /></div>{loading ? <p role="status">Loading verifications...</p> : !visible.length ? <p className="admin-tools-empty">No {role.toLowerCase()} verifications match these filters.</p> : <><table className="admin-tools-table"><thead><tr><th>Applicant</th><th>Email</th><th>Semester</th><th>Status</th></tr></thead><tbody>{visible.map((item) => <tr className="admin-tools-row" key={item.verification_id} onClick={() => void open(item)} tabIndex="0" onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); void open(item); } }}><td>{item.first_name} {item.last_name}</td><td>{item.email}</td><td>{item.academic_year} {item.semester_name}</td><td>{item.status}</td></tr>)}</tbody></table><div className="admin-tools-actions" style={{ marginTop: 14 }}><button disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button><span>Page {currentPage} of {pages}</span><button disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Next</button></div></>}<Modal open={Boolean(selected)} title="Verification details" onClose={() => !sending && setSelected(null)}>{selected && <div className="admin-tools-form"><dl className="detail-grid"><div><dt>Applicant</dt><dd>{selected.first_name} {selected.middle_name} {selected.last_name}</dd></div><div><dt>School ID</dt><dd>{selected.school_id}</dd></div><div><dt>Email</dt><dd>{selected.email}</dd></div><div><dt>Status</dt><dd>{selected.status}</dd></div></dl><div><strong>Documents</strong>{documentsLoading ? <p>Loading documents...</p> : documents.length ? <ul className="account-list">{documents.map((document) => <li key={document.document_id}><span>{document.file_name}</span><button type="button" onClick={() => void download(document)}>View or download</button></li>)}</ul> : <p className="admin-tools-empty">No documents uploaded.</p>}</div><label className="modal-field">Remarks<textarea value={remarks} onChange={(event) => setRemarks(event.target.value)} disabled={selected.status !== "PENDING" || sending} /></label>{selected.status === "PENDING" && <div className="modal-actions"><button className="modal-cancel" disabled={sending} onClick={() => setSelected(null)}>Cancel</button><button className="primary" disabled={sending} onClick={() => void review("APPROVED")}>{sending ? "Saving..." : "Approve"}</button><button className="modal-reject" disabled={sending} onClick={() => void review("REJECTED")}>{sending ? "Saving..." : "Reject"}</button></div>}</div>}</Modal></main>;
}
