import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/context/useAuth.js";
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

// Admin status labels
const statusLabels = {
	PENDING: "Pending",
	APPROVED: "Approved",
	REJECTED: "Declined",
	CANCELLED: "Cancelled",
	DONE: "Completed",
};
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
	const { user } = useAuth();
	const [requests, setRequests] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	const [filter, setFilter] = useState("Pending");
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const [declineId, setDeclineId] = useState(null);
	const [detailsId, setDetailsId] = useState(null);
	const [reason, setReason] = useState("");
	const [suggestions, setSuggestions] = useState([]);
	const [detailsSuggestions, setDetailsSuggestions] = useState([]);
	const [detailsSuggestionsError, setDetailsSuggestionsError] = useState("");
	const [deciding, setDeciding] = useState(false);
	const [toast, setToast] = useState("");

	const fetchReservationData = useCallback(async () => {
		try {
			setError("");

			const collegeId = user?.college_id || null;
			
			// Load reservations and rooms together.
			const [data, roomsResponse] = await Promise.all([
				fetchReservations(collegeId),
				fetch(`${API_URL}/rooms`, { credentials: "include" }),
			]);

			if (!Array.isArray(data)) {
				throw new Error("Unexpected reservation data received.");
			}

			if (roomsResponse.ok) {
				await roomsResponse.json();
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

			setRequests(mappedRequests);
		} catch (err) {
			setError(err.message || "Unable to load reservations.");
		} finally {
			setLoading(false);
		}
	}, [user]);

	useEffect(() => {
		const fetchDataAsync = async () => {
			await fetchReservationData();
		};
		fetchDataAsync();

		const intervalId = setInterval(fetchReservationData, 10000);

		return () => {
			clearInterval(intervalId);
		};
	}, [fetchReservationData]);

	useEffect(() => {
		if (!toast) return;
		const timer = setTimeout(() => setToast(""), 4000);
		return () => clearTimeout(timer);
	}, [toast]);

	// Load alternatives for the open details modal.
	useEffect(() => {
		if (!detailsId) return;

		const loadSuggestions = async () => {
			try {
				setDetailsSuggestionsError("");
				const data = await fetchReservationSuggestions(detailsId);
				setDetailsSuggestions(data ?? []);
			} catch (err) {
				setDetailsSuggestionsError(err.message || "Unable to load suggestions.");
			}
		};

		void loadSuggestions();
	}, [detailsId]);

	// When declining, prefill the reason field with the last reason used.
	useEffect(() => {
		if (!declineId) return;
		const lastDecline = requests.find((r) => r.id === declineId);
		const setReasonAsync = async () => {
			if (lastDecline?.rejectionReason) {
				setReason(lastDecline.rejectionReason);
			} else {
				setReason("");
			}
		};
		setReasonAsync();
	}, [declineId, requests]);

	const filtered = requests.filter(
		(r) =>
			r.status.toLowerCase().includes(filter.toLowerCase()) &&
			`${r.requester} ${r.room} ${r.purpose}`.toLowerCase().includes(search.toLowerCase()),
	);

	const pagesCount = Math.max(1, Math.ceil(filtered.length / pageSize));
	const currentPage = Math.min(page, pagesCount);
	const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

	const handleApprove = async (id) => {
		if (deciding) return;
		setDeciding(true);
		try {
			await approveReservation(id);
			setToast("Reservation approved.");
		} catch (err) {
			setError(err.message || "Unable to approve reservation.");
		} finally {
			setDeciding(false);
		}
	};

	const handleReject = async (id) => {
		if (deciding || !reason.trim()) return;
		setDeciding(true);
		try {
			await rejectReservation(id, { reason: reason.trim() });
			setReason("");
			setDeclineId(null);
			setToast("Reservation rejected.");
		} catch (err) {
			setError(err.message || "Unable to reject reservation.");
		} finally {
			setDeciding(false);
		}
	};

	const handleSuggest = async (id) => {
		if (deciding || suggestions.length === 0) return;
		setDeciding(true);
		try {
			await fetch(`/reservations/${id}/suggestions/${suggestions[0].suggestionId}/book`, {
				method: "POST",
				credentials: "include",
			});
			setSuggestions([]);
			setToast("Alternative room booked.");
		} catch (err) {
			setError(err.message || "Unable to book alternative room.");
		} finally {
			setDeciding(false);
		}
	};

	return (
		<main className="admin-tools">
			<header>
				<p className="eyebrow">Administration</p>
				<PageHeading icon="calendar">Manage Reservations</PageHeading>
				<p>Review and manage room reservation requests for your college.</p>
			</header>

			{error && <p className="admin-tools-alert" role="alert">{error}</p>}
			{toast && <p className="admin-tools-toast" role="status">{toast}</p>}

			<div className="admin-tools-bar">
				<select
					value={filter}
					onChange={(event) => {
						setFilter(event.target.value);
						setPage(1);
					}}
					aria-label="Filter by status"
				>
					{filters.map((f) => (
						<option key={f} value={f}>
							{f}
						</option>
					))}
				</select>
				<input
					value={search}
					onChange={(event) => {
						setSearch(event.target.value);
						setPage(1);
					}}
					placeholder="Search name, room, or purpose"
					aria-label="Search reservations"
				/>
			</div>

			{loading ? (
				<p>Loading reservations...</p>
			) : (
				<>
					<table className="admin-tools-table">
						<colgroup>
							{[20, 20, 15, 15, 20, 10].map((w) => (
								<col key={w} style={{ width: `${w}%` }} />
							))}
						</colgroup>
						<thead>
							<tr>
								<th>Requester</th>
								<th>Room</th>
								<th>Date</th>
								<th>Time</th>
								<th>Purpose</th>
								<th>Status</th>
								<th className="admin-action-header">Action</th>
							</tr>
						</thead>
						<tbody>
							{visible.map((r) => (
								<tr key={r.id} className="admin-tools-row">
									<td>
										<strong>{r.requester}</strong>
										<small>{r.schoolId && ` · ID: ${r.schoolId}`}</small>
									</td>
									<td>{r.room}</td>
									<td>{formatDate(r.date)}</td>
									<td>{r.time}</td>
									<td>{r.purpose}</td>
									<td>
										<span className={`admin-status ${r.status.toLowerCase()}`}>
											{r.status}
										</span>
									</td>
									<td className="admin-actions">
										{r.status === "Pending" && (
											<>
												<button
													type="button"
													className="admin-tools-btn"
													onClick={() => handleApprove(r.id)}
													disabled={deciding}
												>
													Approve
												</button>
												<button
													type="button"
													className="admin-tools-btn"
													onClick={() => setDeclineId(r.id)}
													disabled={deciding}
												>
													Reject
												</button>
											</>
										)}
										{r.status === "Rejected" && (
											<button
												type="button"
												className="admin-tools-btn"
												onClick={() => setDetailsId(r.id)}
											>
												View Details
											</button>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>

					<Pager
						current={currentPage}
						pageCount={pagesCount}
						onChange={setPage}
					/>
				</>
			)}

			{/* Decline Modal */}
			<Modal
				open={!!declineId}
				title="Reject Reservation"
				onClose={() => {
					setDeclineId(null);
					setReason("");
				}}
			>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						handleReject(declineId);
					}}
				>
					<div className="admin-tools-form">
						<div>
							<label>Reason for rejection *</label>
							<textarea
								value={reason}
								onChange={(event) => setReason(event.target.value)}
								required
								minLength={3}
								maxLength={200}
								placeholder="Explain why this reservation was rejected..."
							/>
						</div>
					</div>
					<div className="modal-actions">
						<button
							type="button"
							className="modal-cancel"
							onClick={() => {
								setDeclineId(null);
								setReason("");
							}}
						>
							Cancel
						</button>
						<button
							type="submit"
							className="modal-submit-reject"
							disabled={deciding || !reason.trim()}
						>
							{deciding ? "Rejecting..." : "Reject"}
						</button>
					</div>
				</form>
			</Modal>

			{/* Details Modal */}
			<Modal
				open={!!detailsId}
				title="Reservation Details"
				onClose={() => {
					setDetailsId(null);
					setDetailsSuggestions([]);
					setDetailsSuggestionsError("");
				}}
			>
				{detailsId && (
					<>
						{filtered.find((r) => r.id === detailsId) && (
							<div className="admin-tools-form">
								<div className="detail-grid">
									<div className="detail-item">
										<dt>Requester</dt>
										<dd>{filtered.find((r) => r.id === detailsId)?.requester}</dd>
									</div>
									<div className="detail-item">
										<dt>Room</dt>
										<dd>{filtered.find((r) => r.id === detailsId)?.room}</dd>
									</div>
									<div className="detail-item">
										<dt>Date</dt>
										<dd>{formatDate(filtered.find((r) => r.id === detailsId)?.date)}</dd>
									</div>
									<div className="detail-item">
										<dt>Time</dt>
										<dd>{filtered.find((r) => r.id === detailsId)?.time}</dd>
									</div>
									<div className="detail-item">
										<dt>Purpose</dt>
										<dd>{filtered.find((r) => r.id === detailsId)?.purpose}</dd>
									</div>
									<div className="detail-item">
										<dt>Status</dt>
										<dd>
											<span
												className={`admin-status ${filtered
													.find((r) => r.id === detailsId)
													?.status.toLowerCase()}`}
											>
												{filtered.find((r) => r.id === detailsId)?.status}
											</span>
										</dd>
									</div>
									<div className="detail-item">
										<dt>Rejection Reason</dt>
										<dd>{filtered.find((r) => r.id === detailsId)?.rejectionReason}</dd>
									</div>
								</div>
							</div>
						)}
						{detailsSuggestionsError && (
							<p className="admin-tools-alert">{detailsSuggestionsError}</p>
						)}
						{detailsSuggestions.length > 0 && (
							<div className="suggestions-section">
								<h3>Alternative Rooms</h3>
								<div className="suggestions-list">
									{detailsSuggestions.map((s) => (
										<div key={s.room_id} className="suggestion-item">
											<strong>{s.room_name}</strong>
											<small>{s.location}</small>
											<div className="suggestion-actions">
												<button
													type="button"
													className="admin-tools-btn"
													onClick={() => handleSuggest(detailsId)}
													disabled={deciding}
												>
													Book This Room
												</button>
											</div>
										</div>
									))}
								</div>
							</div>
						)}
						<div className="modal-actions">
							<button
								type="button"
								className="modal-cancel"
								onClick={() => {
									setDetailsId(null);
									setDetailsSuggestions([]);
									setDetailsSuggestionsError("");
								}}
							>
								Close
							</button>
						</div>
					</>
				)}
			</Modal>
		</main>
	);
}

export default ManageReservation;