import { useEffect, useState } from "react";
import Modal from "@/components/Modal.jsx";
import "@/pages/admin/Components/Status.css";
import "@/pages/admin/Components/Buttons.css";
import "./managereservations.css";
import API_URL from "@/config/api.js";

const filters = ["All", "Pending", "Approved", "Cancelled", "Declined"];
const viewableStatuses = ["Approved", "In use", "Declined"];
const pageSize = 5;
const formatDate = (date) => date.split("-").reverse().join("/");

function Pager({ current, pageCount, onChange }) {
	const first = Math.max(1, Math.min(current, pageCount - 2));
	const pages = Array.from({ length: Math.min(3, pageCount) }, (_, index) => first + index);

	return (
		<nav className="table-pagination" aria-label="Reservation table pages">
			<button onClick={() => onChange(current - 1)} disabled={current === 1} aria-label="Previous page">{"<"}</button>
			{pages.map((number) => (
				<button key={number} onClick={() => onChange(number)} aria-current={current === number ? "page" : undefined}>{number}</button>
			))}
			<button onClick={() => onChange(current + 1)} disabled={current === pageCount} aria-label="Next page">{">"}</button>
		</nav>
	);
}

function ManageReservation() {
	// TODO(api)
	const [requests, setRequests] = useState([]);

	const [loading, setLoading] = useState(true);
const [error, setError] = useState("");
const [refreshKey, setRefreshKey] = useState(0);

	const [filter, setFilter] = useState("Pending");
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const [declineId, setDeclineId] = useState(null);
	const [viewId, setViewId] = useState(null);
	const [detailsId, setDetailsId] = useState(null);
	const [reason, setReason] = useState("");
	const [toast, setToast] = useState("");

	useEffect(() => {
	let stopped = false;

	const fetchReservations = async () => {
		try {
			setError("");

			const response = await fetch(
				`${API_URL}/reservations`,
				{ credentials: "include" }
			);

			if (!response.ok) {
				throw new Error("Failed to load reservations.");
			}

			const data = await response.json();

			if (!Array.isArray(data)) {
				throw new Error("Unexpected reservation data received.");
			}

			const mappedRequests = data.map((r) => ({
				id: String(r.reservation_id),
				requester:
					`${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() ||
					"Unknown user",
				schoolId: r.school_id || "",
				room: r.room_name || `Room ${r.room_id}`,
				date: String(r.reservation_date).slice(0, 10),
				time: `${String(r.start_time).slice(0, 5)} - ${String(r.end_time).slice(0, 5)}`,
				purpose: r.purpose,
				status:
					({
						PENDING: "Pending",
						APPROVED: "Approved",
						REJECTED: "Declined",
						CANCELLED: "Cancelled",
					})[String(r.status).toUpperCase()] ?? r.status,
				reason: r.rejection_reason ?? "",
				attendeeCount: r.attendee_count,
			}));

			if (!stopped) {
				setRequests(mappedRequests);
			}
		} catch (err) {
			if (!stopped) {
				setError(err.message || "Unable to load reservations.");
			}
		} finally {
			if (!stopped) {
				setLoading(false);
			}
		}
	};

	fetchReservations();

	const intervalId = setInterval(fetchReservations, 10000);

	return () => {
		stopped = true;
		clearInterval(intervalId);
	};
}, [refreshKey]);

	useEffect(() => {
		if (!toast) return;
		const timer = setTimeout(() => setToast(""), 4000);
		return () => clearTimeout(timer);
	}, [toast]);

	const filtered = requests
		.filter((request) => {
			const text = `${request.id} ${request.requester} ${request.room} ${request.purpose}`.toLowerCase();
			return (filter === "All" || request.status === filter) && text.includes(search.toLowerCase());
		})
		.sort((a, b) => a.date.localeCompare(b.date));
	const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
	const currentPage = Math.min(Math.max(1, page), pageCount);
	const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
	const fillerRows = visible.length ? pageSize - visible.length : 0;
	const details = requests.find((request) => request.id === detailsId);


async function decide(id, status, note = "") {
    try {
        const endpoint =
            status === "Approved" ? "approve" : "reject";

        const response = await fetch(
            `${API_URL}/reservations/${id}/${endpoint}`,
            {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                },
                body:
                    status === "Declined"
                        ? JSON.stringify({ reason: note })
                        : undefined,
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || `Failed to ${endpoint} reservation.`
            );
        }

        setRequests((list) =>
            list.map((request) =>
                request.id === id
                    ? {
                          ...request,
                          status,
                          reason: note,
                      }
                    : request
            )
        );

		setRefreshKey((key) => key + 1);

        setToast(
            `Reservation ${id} ${status.toLowerCase()} successfully.`
        );
        setDeclineId(null);
        setReason("");
    } catch (err) {
        setToast(err.message || "Something went wrong.");
    }
}


	function openDetails(request) {
		request.status === "Declined" ? setViewId(request.id) : setDetailsId(request.id);
	}

	return (
		<main className="manage-reservations">
			<section className="reservation-panel">
				<div className="reservation-heading">
					<p>REVIEW QUEUE</p>
					<h2>Reservation requests</h2>
				</div>

				{loading && <p>Loading reservations...</p>}

{error && (
    <p role="alert" style={{ color: "red" }}>
        {error}
    </p>
)}

				<div className="reservation-toolbar">
					<nav className="reservation-filters" aria-label="Filter reservation requests">
						{filters.map((item) => (
							<button key={item} aria-pressed={filter === item} onClick={() => { setFilter(item); setPage(1); }}>
								{item}<span>{item === "All" ? requests.length : requests.filter((request) => request.status === item).length}</span>
							</button>
						))}
					</nav>
					<label>
						<span>Search</span>
						<input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Name, room, or request ID" />
					</label>
				</div>

				<div className="reservation-table-wrap">
					<table className="reservation-table">
						<colgroup>
							<col style={{ width: "10%" }} />
<col style={{ width: "14%" }} />
<col style={{ width: "12%" }} />
<col style={{ width: "18%" }} />
<col style={{ width: "16%" }} />
<col style={{ width: "10%" }} />
<col style={{ width: "20%" }} />
						</colgroup>
						<thead>
							<tr>
    <th>Request ID</th>
    <th>User</th>
    <th>Room</th>
    <th>Date &amp; time</th>
    <th>Purpose</th>
    <th className="reservation-status-header">Status</th>
    <th className="reservation-action-header">Action</th>
</tr>
						</thead>
						<tbody>
							{visible.length ? visible.map((request) => (
								<tr key={request.id}>
									<td><span className="reservation-id-code">{request.id}</span></td>
									<td title={request.requester}>{request.requester}</td>
<td title={request.room}>{request.room}</td>
<td>{formatDate(request.date)} {request.time}</td>
<td
    className="reservation-purpose-cell"
    title={request.purpose || "No purpose provided"}
>
    {request.purpose || "No purpose provided"}
</td>
<td className="reservation-status-cell">
										<span className={`admin-status ${request.status.toLowerCase().replaceAll(" ", "-")}`}>{request.status}</span>
									</td>
									<td className="reservation-action-cell">
										<div className="reservation-actions">
											{request.status === "Pending" ? (
												<>
													<button className="reservation-approve" onClick={() => decide(request.id, "Approved")}>Approve</button>
													<button className="reservation-decline" onClick={() => { setDeclineId(request.id); setReason(""); }}>Decline</button>
												</>
											) : viewableStatuses.includes(request.status) ? (
												<button className="reservation-details-btn" onClick={() => openDetails(request)} title={`View ${request.id}`}>
													<span className="details-dots">•••</span>
												</button>
											) : (
												<span className="reservation-no-action">—</span>
											)}
										</div>
									</td>
								</tr>
							)) : (
								<tr className="reservation-empty-row">
									<td className="reservation-empty" colSpan="7">No {filter === "All" ? "" : filter.toLowerCase()} requests found.</td>
								</tr>
							)}
							{Array.from({ length: fillerRows }, (_, index) => (
								<tr className="reservation-filler" aria-hidden="true" key={`filler-${index}`}>
									<td /><td /><td /><td /><td /><td /><td />
								</tr>
							))}
						</tbody>
					</table>
				</div>

				<Pager current={currentPage} pageCount={pageCount} onChange={setPage} />
			</section>

			{toast && <p className="reservation-toast" role="status">{toast}</p>}

			<Modal open={!!details} title={`Reservation details · ${detailsId ?? ""}`} onClose={() => setDetailsId(null)}>
				{details && (
					<div className="reservation-detail-modal">
						<div className="detail-status-banner">
							<span className="detail-banner-label">Status</span>
							<span className={`admin-status ${details.status.toLowerCase().replaceAll(" ", "-")}`}>{details.status}</span>
						</div>

						<dl className="detail-grid">
							<div className="detail-item"><dt>Requester</dt><dd>{details.requester}</dd></div>
							<div className="detail-item"><dt>School ID</dt><dd>{details.schoolId || "—"}</dd></div>
							<div className="detail-item"><dt>Room</dt><dd>{details.room}</dd></div>
							<div className="detail-item"><dt>Date &amp; Time</dt><dd>{formatDate(details.date)} {details.time}</dd></div>
							<div className="detail-item"><dt>Duration</dt><dd>{details.hours || 1} hr{(details.hours || 1) === 1 ? "" : "s"}</dd></div>
							<div className="detail-item detail-item-full"><dt>Purpose</dt><dd>{details.purpose}</dd></div>
						</dl>

						<div className="modal-actions">
							<button className="modal-cancel" onClick={() => setDetailsId(null)}>Close</button>
						</div>
					</div>
				)}
			</Modal>

			<Modal open={!!viewId} title={`Decline reason · ${viewId ?? ""}`} onClose={() => setViewId(null)}>
				<p className="modal-reason-text">{requests.find((request) => request.id === viewId)?.reason || "No reason given."}</p>
			</Modal>

			<Modal open={!!declineId} title={`Decline ${declineId ?? ""}`} onClose={() => setDeclineId(null)}>
				<label className="modal-field">
					<span>Reason</span>
					<textarea placeholder="Why is this request declined?" value={reason} onChange={(event) => setReason(event.target.value)} />
				</label>
				<div className="modal-actions">
					<button className="modal-cancel" onClick={() => setDeclineId(null)}>Cancel</button>
					<button className="modal-reject" disabled={!reason.trim()} onClick={() => decide(declineId, "Declined", reason.trim())}>Decline</button>
				</div>
			</Modal>
		</main>
	);
}

export default ManageReservation;
