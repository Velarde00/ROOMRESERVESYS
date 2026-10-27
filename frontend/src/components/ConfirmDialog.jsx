import Modal from "@/components/Modal.jsx";
import "./ConfirmDialog.css";

export default function ConfirmDialog({
	open,
	title,
	message,
	confirmLabel = "Confirm",
	cancelLabel = "Cancel",
	variant = "primary",
	onConfirm,
	onCancel,
}) {
	return (
		<Modal open={open} title="" onClose={onCancel}>
			<div className="confirm-dialog">
				<div className="confirm-dialog-message">
					<span className={`confirm-dialog-icon ${variant}`} aria-hidden="true">!</span>
					{title && <h4>{title}</h4>}
					<p>{message}</p>
				</div>
				<div className="confirm-dialog-actions">
					<button className={`confirm-dialog-confirm ${variant}`} type="button" onClick={onConfirm}>
						{confirmLabel}
					</button>
					<button className="confirm-dialog-cancel" type="button" onClick={onCancel}>
						{cancelLabel}
					</button>
				</div>
			</div>
		</Modal>
	);
}