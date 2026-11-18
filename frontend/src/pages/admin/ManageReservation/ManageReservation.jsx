import { useEffect, useState } from "react";
import Modal from "@/components/Modal.jsx";
import PageHeading from "@/components/PageHeading.jsx";
// Shared reservation API
import {
	approveReservation,
	fetchReservationSuggestions,
	fetchReservations,
	rejectReservation,
} from "@/services/reservationService.js";
import "@/pages/admin/Components/Status.css";
import "@/pages/admin/Components/Buttons.css";
import "./managereservations.css";
import API_URL from "@/config/api.js";

// Include DONE filter
const filters = ["All", "Pending", "Approved", "Completed", "Cancelled", "Declined"];
const pageSize = 5;
const today = new Date().toLocaleDateString("en-CA");
// Admin status labels
const statusLabels = {
	PENDING: "Pending",
	APPROVED: "Approved",
	REJECTED: "Declined",
	CANCELLED: "Cancelled",
	DONE: "Completed",
};
const formatDate = (date) => date.split("-").reverse().join("/");
// New alternative row
const emptySuggestion = () => ({
	room_id: "",
	suggested_date: "",
	suggested_start_time: "",
	suggested_end_time: "",
});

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
	const [requests, setRequests] = useState([]);
	// Suggestion room options
	const [rooms, setRooms] = useState([]);
	const [roomsError, setRoomsError] = useState("");

	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [refreshKey, setRefreshKey] = useState(0);

	const [filter, setFilter] = useState("Pending");
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const [declineId, setDeclineId] = useState(null);
	const [detailsId, setDetailsId] = useState(null);
	const [reason, setReason] = useState("");
	const [suggestions, setSuggestions] = useState([]);
	const [suggestionMessage, setSuggestionMessage] = useState("");
	const [detailsSuggestions, setDetailsSuggestions] = useState([]);
	const [detailsSuggestionsError, setDetailsSuggestionsError] = useState("");
	const [deciding, setDeciding] = useState(false);
	const [toast, setToast] = useState("");

	useEffect(() => {
		let stopped = false;

		const fetchReservationData = async () => {
			try {
				setError("");

				// Load reservations and rooms together.
				const [data, roomsResponse] = await Promise.all([
					fetchReservations(),
					fetch(`${API_URL}/rooms`, { credentials: "include" }),
				]);

				if (!Array.isArray(data)) {
					throw new Error("Unexpected reservation data received.");
				}

				if (roomsResponse.ok) {
					const roomsData = await roomsResponse.json();
					if (!stopped) {
						setRooms(Array.isArray(roomsData) ? roomsData : (roomsData.rooms ?? []));
						setRoomsError("");
					}
				} else if (!stopped) {
					setRoomsError("Unable to load rooms for suggestions.");
				}

				// BACKEND TODO: GET /api/reservations
				// Expects: { } (no query parameters)
				// Returns: { user_role: string, ... } (requester role is not returned)
				// Used by: ManageReservation
				const mappedRequests = data.map((r) => ({
					id: String(r.reservation_id),
					requester:
						`${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() ||
						"Unknown user",
					schoolId: r.school_id || "",
					room: r.room_name || `Room ${r.room_id}`,
					roomType: r.room_type || "",
					date: String(r.reservation_date).slice(0, 10),
					time: `${String(r.start_time).slice(0, 5)} - ${String(r.end_time).slice(0, 5)}`,
					purpose: r.purpose,
					status:
						statusLabels[String(r.status).toUpperCase()] ?? r.status,
					rejectionReason: r.rejection_reason ?? "",
					cancellationReason: r.cancellation_reason ?? "",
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

		fetchReservationData();

		const intervalId = setInterval(fetchReservationData, 10000);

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

	// Load alternatives for the open details modal.
	useEffect(() => {
		if (!detailsId) return;

		let stopped = false;

		const loadDetailsSuggestions = async () => {
			setDetailsSuggestions([]);
			setDetailsSuggestionsError("");

			try {
				const list = await fetchReservationSuggestions(detailsId);
				if (!stopped) setDetailsSuggestions(list);
			} catch {
				if (!stopped) {
					setDetailsSuggestionsError("Unable to load suggested alternatives.");
				}
			}
		};

		loadDetailsSuggestions();

		return () => {
			stopped = true;
		};
	}, [detailsId]);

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

	// Reject or approve through the API.
	async function decide(id, status, options = {}) {
		if (deciding) return;

		try {
			setDeciding(true);

			if (status === "Approved") {
				await approveReservation(id);
			} else {
				await rejectReservation(id, options);
			}

			setRequests((list) =>
				list.map((request) =>
					request.id === id
						? {
								...request,
								status,
								rejectionReason:
									status === "Declined"
										? (options.reason ?? request.rejectionReason)
										: request.rejectionReason,
							}
						: request,
				),
			);

			setRefreshKey((key) => key + 1);
			setToast(`Reservation ${id} ${status.toLowerCase()} successfully.`);
			setDeclineId(null);
			setReason("");
			setSuggestions([]);
			setSuggestionMessage("");
		} catch (err) {
			setToast(err.message || "Something went wrong.");
		} finally {
			setDeciding(false);
		}
	}

	// Submit the rejection with alternatives.
	function submitDecline() {
		const alternatives = suggestions.map((suggestion) => ({
			room_id: Number(suggestion.room_id),
			suggested_date: suggestion.suggested_date,
			suggested_start_time: suggestion.suggested_start_time,
			suggested_end_time: suggestion.suggested_end_time,
			...(suggestionMessage.trim()
				? { message: suggestionMessage.trim() }
				: {}),
		}));

		decide(declineId, "Declined", {
			reason: reason.trim(),
			suggestions: alternatives,
		});
	}

	// Open fresh reject form
	function openDecline(id) {
		setDeclineId(id);
		setReason("");
		setSuggestions([]);
		setSuggestionMessage("");
	}

	// Update one alternative
	function updateSuggestion(index, patch) {
		setSuggestions((list) =>
			list.map((suggestion, i) =>
				i === index ? { ...suggestion, ...patch } : suggestion,
			),
		);
	}

	// Validate every alternative before submission.
	const invalidSuggestion = suggestions.find(
		(suggestion) =>
			!suggestion.room_id ||
			!suggestion.suggested_date ||
			suggestion.suggested_date < today ||
			!suggestion.suggested_start_time ||
			!suggestion.suggested_end_time ||
			suggestion.suggested_end_time <= suggestion.suggested_start_time,
	);
	const canDecline = reason.trim() && !invalidSuggestion;

	return (
		<main className="manage-reservations">
			<section className="reservation-panel">
				<div className="reservation-heading">
					<p>REVIEW QUEUE</p>
					<PageHeading level={2} icon="calendar">Reservation requests</PageHeading>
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
											{request.status === "Pending" && (
												<>
													<button className="reservation-approve" disabled={deciding} onClick={() => decide(request.id, "Approved")}>Approve</button>
													<button className="reservation-decline" disabled={deciding} onClick={() => openDecline(request.id)}>Decline</button>
												</>
											)}
											<button className="reservation-details-btn" onClick={() => setDetailsId(request.id)} title={`View ${request.id}`}>
												<span className="details-dots">•••</span>
											</button>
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

			{/* Admin reservation review */}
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
							<div className="detail-item"><dt>Room name</dt><dd>{details.room}</dd></div>
							<div className="detail-item"><dt>Room type</dt><dd>{details.roomType || "—"}</dd></div>
							<div className="detail-item"><dt>Date</dt><dd>{formatDate(details.date)}</dd></div>
							<div className="detail-item"><dt>Time</dt><dd>{details.time}</dd></div>
							<div className="detail-item"><dt>Attendees</dt><dd>{details.attendeeCount ?? "—"}</dd></div>
							<div className="detail-item detail-item-full"><dt>Purpose</dt><dd>{details.purpose}</dd></div>
							{details.rejectionReason && (
								<div className="detail-item detail-item-full"><dt>Rejection reason</dt><dd>{details.rejectionReason}</dd></div>
							)}
							{details.cancellationReason && (
								<div className="detail-item detail-item-full"><dt>Cancellation reason</dt><dd>{details.cancellationReason}</dd></div>
							)}
							<div className="detail-item detail-item-full">
								<dt>Suggested alternatives</dt>
								<dd>
									{detailsSuggestionsError ? (
										detailsSuggestionsError
									) : detailsSuggestions.length ? (
										<ul className="reservation-suggestion-list">
											{detailsSuggestions.map((suggestion) => (
												<li key={suggestion.suggestion_id}>
													<strong>{suggestion.room_name}</strong>
													<span>
														{[suggestion.room_type, suggestion.location]
															.filter(Boolean)
															.join(" · ")}
													</span>
													<span>
														{formatDate(suggestion.suggested_date)} ·{" "}
														{String(suggestion.suggested_start_time).slice(0, 5)} -{" "}
														{String(suggestion.suggested_end_time).slice(0, 5)}
													</span>
													{suggestion.message && <span>{suggestion.message}</span>}
												</li>
											))}
										</ul>
									) : (
										"—"
									)}
								</dd>
							</div>
						</dl>

						<div className="modal-actions">
							<button className="modal-cancel" onClick={() => setDetailsId(null)}>Close</button>
						</div>
					</div>
				)}
			</Modal>

			{/* Rejection with optional alternatives */}
			<Modal open={!!declineId} title={`Decline ${declineId ?? ""}`} onClose={() => setDeclineId(null)}>
				<label className="modal-field">
					<span>Reason</span>
					<textarea placeholder="Why is this request declined?" value={reason} onChange={(event) => setReason(event.target.value)} />
				</label>

				<div className="suggestion-editor">
					{suggestions.map((suggestion, index) => (
						<div className="suggestion-row" key={index}>
							<div className="suggestion-row-head">
								<strong>Alternative {index + 1}</strong>
								<button
									type="button"
									className="modal-cancel"
									onClick={() => setSuggestions((list) => list.filter((_, i) => i !== index))}
								>
									Remove
								</button>
							</div>
							<label className="modal-field">
								<span>Room</span>
								<select
									value={suggestion.room_id}
									onChange={(event) => updateSuggestion(index, { room_id: event.target.value })}
								>
									<option value="">Select a room</option>
									{rooms
										.filter((room) => room.status === "ACTIVE")
										.map((room) => (
											<option key={room.room_id} value={room.room_id}>
												{room.room_name} · {room.capacity} seats
											</option>
										))}
								</select>
							</label>
							<label className="modal-field">
								<span>Date</span>
								<input
									type="date"
									min={today}
									value={suggestion.suggested_date}
									onChange={(event) => updateSuggestion(index, { suggested_date: event.target.value })}
								/>
							</label>
							<label className="modal-field">
								<span>Start time</span>
								<input
									type="time"
									value={suggestion.suggested_start_time}
									onChange={(event) => updateSuggestion(index, { suggested_start_time: event.target.value })}
								/>
							</label>
							<label className="modal-field">
								<span>End time</span>
								<input
									type="time"
									value={suggestion.suggested_end_time}
									onChange={(event) => updateSuggestion(index, { suggested_end_time: event.target.value })}
								/>
							</label>
							{suggestion.suggested_start_time &&
								suggestion.suggested_end_time &&
								suggestion.suggested_end_time <= suggestion.suggested_start_time && (
									<p className="suggestion-error" role="alert">
										End time must be after start time.
									</p>
								)}
						</div>
					))}

					<button
						type="button"
						className="modal-cancel suggestion-add"
						disabled={!rooms.length}
						onClick={() => setSuggestions((list) => [...list, emptySuggestion()])}
					>
						+ Add suggestion
					</button>
				</div>

				{suggestions.length > 0 && (
					<label className="modal-field suggestion-message">
						<span>Suggestion message (optional)</span>
						<textarea
							rows="2"
							value={suggestionMessage}
							onChange={(event) => setSuggestionMessage(event.target.value)}
							placeholder="Message shown to the requester"
						/>
					</label>
				)}

				{roomsError && <p className="suggestion-error" role="alert">{roomsError}</p>}

				<div className="modal-actions">
					<button className="modal-cancel" onClick={() => setDeclineId(null)}>Cancel</button>
					<button className="modal-reject" disabled={!canDecline || deciding} onClick={submitDecline}>
						{deciding ? "Declining..." : "Decline"}
					</button>
				</div>
			</Modal>
		</main>
	);
}

export default ManageReservation;
