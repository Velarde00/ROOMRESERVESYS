import { useEffect, useState } from "react";
import { reservations } from "../Dashboard/adminDashboardData.js";
import Modal from "@/components/Modal.jsx";
import "@/pages/admin/Components/Status.css";
import "@/pages/admin/Components/Buttons.css";
import "./managereservations.css";

// pager
function Pager({ page, pageCount, onChange, label }) {
	const current = Math.min(page, pageCount);
	const first = Math.max(1, Math.min(current, pageCount - 2));
	const pages = Array.from({ length: Math.min(3, pageCount) }, (_, index) => first + index);

	return (
		<nav className="table-pagination" aria-label={label}>
			<button onClick={() => onChange(current - 1)} disabled={current === 1} aria-label="Previous page">{"<"}</button>
			{pages.map((pageNumber) => (
				<button key={pageNumber} onClick={() => onChange(pageNumber)} aria-current={current === pageNumber ? "page" : undefined}>
					{pageNumber}
				</button>
			))}
			<button onClick={() => onChange(current + 1)} disabled={current === pageCount} aria-label="Next page">{">"}</button>
		</nav>
	);
}

// filters
const filters = ["All", "Pending", "Approved", "Cancelled", "Declined"];
const pageSize = 5;

function ManageReservation() {
	const [requests, setRequests] = useState(reservations);
	const [filter, setFilter] = useState("Pending");
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const [declineId, setDeclineId] = useState(null);
	const [viewId, setViewId] = useState(null);
	const [detailsId, setDetailsId] = useState(null);
	const [reason, setReason] = useState("");
	const [toast, setToast] = useState("");

	// toast timeout
	useEffect(() => {
		if (!toast) return;
		const timer = setTimeout(() => setToast(""), 4000);
		return () => clearTimeout(timer);
	}, [toast]);

	// table data
	const filtered = requests.filter((request) => {
		const text = `${request.id} ${request.requester} ${request.room} ${request.purpose}`.toLowerCase();
		return (filter === "All" || request.status === filter) && text.includes(search.toLowerCase());
	}).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
	const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
	const currentPage = Math.min(Math.max(1, page), pageCount);
	const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
	const fillerRows = visible.length ? pageSize - visible.length : 0;

	// Keep page consistent if requests change (e.g. after declining an item)
	useEffect(() => {
		if (page > pageCount) {
			setPage(pageCount);
		}
	}, [page, pageCount]);

	// approve / decline
	function decide(id, nextStatus, reason) {
		setRequests((list) => list.map((request) => (request.id === id ? { ...request, status: nextStatus, reason } : request)));
		setToast(`${id} ${nextStatus.toLowerCase()}.`);
		setDeclineId(null);
		setReason("");
	}

	return (
		<main className="manage-reservations">
			<section className="reservation-panel">
				<div className="reservation-heading">
					<p>REVIEW QUEUE</p>
					<h2>Reservation requests</h2>
				</div>

				{/* toolbar */}
				<div className="reservation-toolbar">
					<nav className="reservation-filters" aria-label="Filter reservation requests">
						{filters.map((item) => (
							<button key={item} type="button" aria-pressed={filter === item} onClick={() => { setFilter(item); setPage(1); }}>
								{item}<span>{item === "All" ? requests.length : requests.filter((request) => request.status === item).length}</span>
							</button>
						))}
					</nav>
					{/* search */}
					<label>
						<span>Search</span>
						<input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Name, room, or request ID" />
					</label>
				</div>

				<div className="reservation-board">
					<div className="reservation-table-wrap">
						<table className="reservation-table">
							{/* columns: generous 27% width for action buttons placed right beside status */}
							<colgroup>
								<col style={{ width: "15%" }} />
								<col style={{ width: "13%" }} />
								<col style={{ width: "13%" }} />
								<col style={{ width: "20%" }} />
								<col style={{ width: "12%" }} />
								<col style={{ width: "27%" }} />
							</colgroup>
							<thead>
								<tr>
									<th>Request ID</th>
									<th>User</th>
									<th>Room</th>
									<th>Date &amp; time</th>
									<th className="reservation-status-header">Status</th>
									<th className="reservation-action-header">Action</th>
								</tr>
							</thead>
							<tbody>
								{visible.length ? visible.map((request) => (
									<tr key={request.id}>
										<td className="reservation-id">
											<span className="reservation-id-code">{request.id}</span>
										</td>
										<td title={request.requester}>{request.requester}</td>
										<td title={request.room}>{request.room}</td>
										<td>{(request.date || "").split("-").reverse().join("/")} {request.time}</td>
										<td className="reservation-status-cell">
											<span className={`admin-status ${request.status.toLowerCase().replaceAll(" ", "-")}`}>
												{request.status}
											</span>
										</td>
										<td className="reservation-action-cell">
											<div className="reservation-actions">
												{request.status === "Pending" ? (
													<>
														<button type="button" className="reservation-approve" onClick={() => decide(request.id, "Approved")}>Approve</button>
														<button type="button" className="reservation-decline" onClick={() => { setDeclineId(request.id); setReason(""); }}>Decline</button>
													</>
												) : request.status === "Approved" || request.status === "In use" ? (
													<button
														type="button"
														className="reservation-details-btn"
														onClick={() => setDetailsId(request.id)}
														title={`View reservation details for ${request.id}`}
													>
														<span className="details-dots">•••</span> View
													</button>
												) : request.status === "Declined" ? (
													<button
														type="button"
														className="reservation-details-btn reservation-reason-btn"
														onClick={() => setViewId(request.id)}
														title={`View decline reason for ${request.id}`}
													>
														<span className="details-dots">•••</span> View
													</button>
												) : (
													<span className="reservation-no-action">—</span>
												)}
											</div>
										</td>
									</tr>
								)) : (
									<tr className="reservation-empty-row">
										<td className="reservation-empty" colSpan="6">
											No {filter === "All" ? "" : filter.toLowerCase()} requests found.
										</td>
									</tr>
								)}
								{/* Filler rows maintain fixed 5-row height when fewer than pageSize items */}
								{Array.from({ length: fillerRows }, (_, index) => (
									<tr className="reservation-filler" aria-hidden="true" key={`filler-${index}`}>
										<td /><td /><td /><td /><td /><td />
									</tr>
								))}
							</tbody>
						</table>
					</div>

					<Pager page={currentPage} pageCount={pageCount} onChange={setPage} label="Reservation table pages" />
				</div>
			</section>

			{/* toast */}
			{toast && <p className="reservation-toast" role="status">{toast}</p>}

			{/* reservation details modal */}
			<Modal open={!!detailsId} title={`Reservation details · ${detailsId ?? ""}`} onClose={() => setDetailsId(null)}>
				{(() => {
					const item = requests.find((r) => r.id === detailsId);
					if (!item) return null;
					return (
						<div className="reservation-detail-modal">
							<div className="detail-status-banner">
								<span className="detail-banner-label">Status</span>
								<span className={`admin-status ${item.status.toLowerCase().replaceAll(" ", "-")}`}>
									{item.status}
								</span>
							</div>

							<dl className="detail-grid">
								<div className="detail-item">
									<dt>Requester</dt>
									<dd>{item.requester}</dd>
								</div>
								<div className="detail-item">
									<dt>School ID</dt>
									<dd>{item.schoolId || item.school_id || `2024-${item.id.replace(/\D/g, "") || "1048"}`}</dd>
								</div>
								<div className="detail-item">
									<dt>Room</dt>
									<dd>{item.room}</dd>
								</div>
								<div className="detail-item">
									<dt>Date &amp; Time</dt>
									<dd>Today, {item.time}</dd>
								</div>
								<div className="detail-item">
									<dt>Duration</dt>
									<dd>{item.hours || 1} hr{(item.hours || 1) === 1 ? "" : "s"}</dd>
								</div>
								<div className="detail-item detail-item-full">
									<dt>Purpose</dt>
									<dd>{item.purpose}</dd>
								</div>
							</dl>

							<div className="modal-actions">
								<button type="button" className="modal-cancel" onClick={() => setDetailsId(null)}>Close</button>
							</div>
						</div>
					);
				})()}
			</Modal>

			{/* reason view */}
			<Modal open={!!viewId} title={`Decline reason · ${viewId ?? ""}`} onClose={() => setViewId(null)}>
				<p className="modal-reason-text">{requests.find((request) => request.id === viewId)?.reason || "No reason given."}</p>
			</Modal>

			{/* decline modal */}
			<Modal open={!!declineId} title={`Decline ${declineId ?? ""}`} onClose={() => setDeclineId(null)}>
				<label className="modal-field">
					<span>Reason</span>
					<textarea
						rows="3"
						placeholder="Why is this request declined?"
						value={reason}
						onChange={(event) => setReason(event.target.value)}
					/>
				</label>
				<div className="modal-actions">
					<button type="button" className="modal-cancel" onClick={() => setDeclineId(null)}>Cancel</button>
					<button type="button" className="modal-reject" disabled={!reason.trim()} onClick={() => decide(declineId, "Declined", reason.trim())}>Decline</button>
				</div>
			</Modal>
		</main>
	);
}

export default ManageReservation;
