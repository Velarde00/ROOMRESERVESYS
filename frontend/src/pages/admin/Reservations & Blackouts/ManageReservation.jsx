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
import {
	createRoomBlackout,
	deleteRoomBlackout,
	getRoomBlackouts,
} from "@/services/roomBlackoutService.js";
import { apiErrorMessage } from "@/services/api.js";
import "@/components/admin/Status.css";
import "@/components/admin/Buttons.css";
import "@/components/admin/AdminTools.css";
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
const formatDate = (date) => String(date).split("-").reverse().join("/");
const today = new Date().toISOString().slice(0, 10);
const emptyBlackout = () => ({
	start_date: today,
	end_date: today,
	start_time: "07:00",
	end_time: "08:00",
	reason: "",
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
	const { user } = useAuth();
	const [tab, setTab] = useState("reservations");
	const [requests, setRequests] = useState([]);
	const [rooms, setRooms] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	const [filter, setFilter] = useState("Pending");
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const [declineId, setDeclineId] = useState(null);
	const [detailsId, setDetailsId] = useState(null);
	const [reason, setReason] = useState("");
	const [detailsSuggestions, setDetailsSuggestions] = useState([]);
	const [detailsSuggestionsError, setDetailsSuggestionsError] = useState("");
	const [deciding, setDeciding] = useState(false);
	const [toast, setToast] = useState("");

	// Blackout state (consolidated from room management).
	const [blackoutRoomId, setBlackoutRoomId] = useState("");
	const [blackouts, setBlackouts] = useState([]);
	const [blackoutLoading, setBlackoutLoading] = useState(false);
	const [blackoutError, setBlackoutError] = useState("");
	const [blackoutDraft, setBlackoutDraft] = useState(emptyBlackout);

	const fetchReservationData = useCallback(async () => {
		try {
			setError("");

			const collegeId = user?.college_id || null;
			const roomsUrl = collegeId ? `${API_URL}/rooms?college_id=${collegeId}` : `${API_URL}/rooms`;

			// Load reservations and rooms together (rooms power the blackout selector).
			const [data, roomsResponse] = await Promise.all([
				fetchReservations(collegeId),
				fetch(roomsUrl, { credentials: "include" }),
			]);

			if (!Array.isArray(data)) {
				throw new Error("Unexpected reservation data received.");
			}

			if (roomsResponse.ok) {
				const roomsData = await roomsResponse.json();
				setRooms(Array.isArray(roomsData) ? roomsData : (roomsData.rooms ?? []));
			}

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

	// Load blackouts for the selected room.
	useEffect(() => {
		if (tab !== "blackouts" || !blackoutRoomId) return;
		let active = true;
		const timer = setTimeout(() => {
			if (!active) return;
			setBlackoutLoading(true);
			setBlackoutError("");
			getRoomBlackouts(blackoutRoomId)
				.then((data) => {
					if (active) setBlackouts(data.blackouts || []);
				})
				.catch((err) => {
					if (active) setBlackoutError(apiErrorMessage(err));
				})
				.finally(() => {
					if (active) setBlackoutLoading(false);
				});
		}, 0);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}, [tab, blackoutRoomId]);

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

	const handleSuggest = async (suggestion) => {
		if (deciding || !suggestion) return;
		setDeciding(true);
		try {
			const response = await fetch(
				`${API_URL}/reservations/${detailsId}/suggestions/${suggestion.suggestion_id}/book`,
				{ method: "POST", credentials: "include" },
			);
			if (!response.ok) {
				const data = await response.json().catch(() => ({}));
				throw new Error(data.error || data.message || "Unable to book alternative room.");
			}
			setDetailsSuggestions([]);
			setToast("Alternative room booked.");
		} catch (err) {
			setError(err.message || "Unable to book alternative room.");
		} finally {
			setDeciding(false);
		}
	};

	const addBlackout = async (event) => {
		event.preventDefault();
		if (!blackoutRoomId) return;
		try {
			setBlackoutError("");
			const data = await createRoomBlackout(blackoutRoomId, blackoutDraft);
			setBlackouts((current) => [...current, data.blackout]);
			setBlackoutDraft(emptyBlackout());
		} catch (err) {
			setBlackoutError(err.data?.error || apiErrorMessage(err));
		}
	};

	const removeBlackout = async (blackout) => {
		if (!window.confirm(`Delete blackout: ${blackout.reason}?`)) return;
		try {
			setBlackoutError("");
			await deleteRoomBlackout(blackout.blackout_id);
			setBlackouts((current) => current.filter((item) => item.blackout_id !== blackout.blackout_id));
		} catch (err) {
			setBlackoutError(apiErrorMessage(err));
		}
	};

	return (
		<main className="admin-tools">
			<header>
				<p className="eyebrow">Administration</p>
				<PageHeading icon="calendar">My College Reservations &amp; Blackouts</PageHeading>
				<p>Review reservations and manage room blackout schedules for your college.</p>
			</header>

			<div className="admin-tabs" role="tablist" aria-label="Reservations and blackouts">
				<button
					type="button"
					role="tab"
					aria-selected={tab === "reservations"}
					className={tab === "reservations" ? "active" : ""}
					onClick={() => setTab("reservations")}
				>
					Reservations
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={tab === "blackouts"}
					className={tab === "blackouts" ? "active" : ""}
					onClick={() => setTab("blackouts")}
				>
					Room Blackouts
				</button>
			</div>

			{error && <p className="admin-tools-alert" role="alert">{error}</p>}
			{toast && <p className="admin-tools-toast" role="status">{toast}</p>}

			{tab === "reservations" && (
				<>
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
									{visible.length === 0 && (
										<tr>
											<td colSpan="7" className="admin-tools-empty">
												No reservations match the current filters.
											</td>
										</tr>
									)}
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
				</>
			)}

			{tab === "blackouts" && (
				<div className="admin-tools-card">
					<h3>Room blackouts</h3>
					<p className="blackout-intro">
						Block rooms for maintenance or events. Blackouts prevent new reservations for the
						selected room and time range.
					</p>

					<div className="admin-tools-bar">
						<label className="blackout-room-select">
							<span>Room</span>
							<select
								value={blackoutRoomId}
								onChange={(event) => {
									setBlackoutRoomId(event.target.value);
									setBlackouts([]);
								}}
								aria-label="Select room"
							>
								<option value="">Select a room…</option>
								{rooms.map((room) => (
									<option key={room.room_id} value={room.room_id}>
										{room.room_name} · {room.location}
									</option>
								))}
							</select>
						</label>
					</div>

					{blackoutError && <p className="admin-tools-alert" role="alert">{blackoutError}</p>}

					{!blackoutRoomId ? (
						<p className="admin-tools-empty">Select a room to manage its blackout schedule.</p>
					) : (
						<>
							<form className="admin-tools-form blackout-form" onSubmit={addBlackout}>
								<div className="form-row-2">
									<label>
										Start date
										<input
											type="date"
											value={blackoutDraft.start_date}
											onChange={(event) => setBlackoutDraft({ ...blackoutDraft, start_date: event.target.value })}
											required
										/>
									</label>
									<label>
										End date
										<input
											type="date"
											value={blackoutDraft.end_date}
											onChange={(event) => setBlackoutDraft({ ...blackoutDraft, end_date: event.target.value })}
											required
										/>
									</label>
									<label>
										Start time
										<input
											type="time"
											value={blackoutDraft.start_time}
											onChange={(event) => setBlackoutDraft({ ...blackoutDraft, start_time: event.target.value })}
											required
										/>
									</label>
									<label>
										End time
										<input
											type="time"
											value={blackoutDraft.end_time}
											onChange={(event) => setBlackoutDraft({ ...blackoutDraft, end_time: event.target.value })}
											required
										/>
									</label>
								</div>
								<label>
									Reason
									<input
										value={blackoutDraft.reason}
										onChange={(event) => setBlackoutDraft({ ...blackoutDraft, reason: event.target.value })}
										required
										placeholder="e.g. Air-conditioning maintenance"
									/>
								</label>
								<div className="admin-tools-actions">
									<button type="submit" className="admin-tools-btn primary">Add blackout</button>
								</div>
							</form>

							<h4 className="blackout-list-title">Scheduled blackouts</h4>
							{blackoutLoading ? (
								<p>Loading blackouts...</p>
							) : blackouts.length ? (
								<ul className="blackout-list">
									{blackouts.map((blackout) => (
										<li className="blackout-item" key={blackout.blackout_id}>
											<div className="blackout-item-head">
												<span className="blackout-item-when">
													{blackout.start_date} {blackout.start_time} → {blackout.end_date} {blackout.end_time}
												</span>
												<button
													type="button"
													className="admin-tools-btn danger"
													onClick={() => removeBlackout(blackout)}
												>
													Delete
												</button>
											</div>
											<span className="blackout-item-reason">{blackout.reason}</span>
										</li>
									))}
								</ul>
							) : (
								<p className="admin-tools-empty">No blackouts scheduled.</p>
							)}
						</>
					)}
				</div>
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
										<div key={s.suggestion_id} className="suggestion-item">
											<strong>{s.room_name}</strong>
											<small>{s.location}</small>
											<small>
												{s.suggested_date} · {s.suggested_start_time}–{s.suggested_end_time}
											</small>
											{s.message && <small>{s.message}</small>}
											<div className="suggestion-actions">
												<button
													type="button"
													className="admin-tools-btn"
													onClick={() => handleSuggest(s)}
													disabled={deciding || Boolean(s.used_at)}
												>
													{s.used_at ? "Already booked" : "Book This Room"}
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