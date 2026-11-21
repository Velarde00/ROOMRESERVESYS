import { useState } from "react";
import { XCircle } from "lucide-react";
import Modal from "@/components/Modal.jsx";
import { cancelReservation } from "@/services/reservationService.js";

export default function CancelReservationModal({ open, reservation, onClose, onCancelled }) {
	const [reason, setReason] = useState("");
	const [error, setError] = useState("");
	const [submitting, setSubmitting] = useState(false);

	if (!reservation) return null;

	const roomCode = reservation.roomCode || reservation.room_code || `ROOM-${reservation.room_id || reservation.roomId}`;
	const close = () => {
		setReason("");
		setError("");
		setSubmitting(false);
		onClose();
	};

	const submit = async (event) => {
		event.preventDefault();
		const value = reason.trim();
		if (!value || submitting) return;
		setSubmitting(true);
		setError("");
		try {
			await cancelReservation(reservation.id ?? reservation.reservation_id, value);
			onCancelled?.(reservation.id ?? reservation.reservation_id, value);
			close();
		} catch (requestError) {
			setError(requestError.data?.message || requestError.message || "Unable to cancel this reservation.");
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<Modal
			open={open}
			title={<span className="ui-modal-title"><span className="ui-modal-title-icon"><XCircle aria-hidden="true" /></span>Cancel Reservation</span>}
			className="ui-cancel-modal"
			onClose={() => !submitting && close()}
		>
			<form className="ui-cancel-form" onSubmit={(event) => void submit(event)}>
				<p>Cancel <strong>{roomCode}</strong>? Please provide a reason for the cancellation.</p>
				<label>
					Cancellation reason
					<textarea required value={reason} onChange={(event) => setReason(event.target.value)} />
				</label>
				{error && <p className="ui-cancel-error" role="alert">{error}</p>}
				<div className="ui-modal-actions">
					<button type="button" className="ui-btn ui-btn-outline" disabled={submitting} onClick={close}>Keep booking</button>
					<button type="submit" className="ui-btn ui-btn-danger" disabled={!reason.trim() || submitting}>
						{submitting ? "Cancelling…" : "Confirm cancellation"}
					</button>
				</div>
			</form>
		</Modal>
	);
}
