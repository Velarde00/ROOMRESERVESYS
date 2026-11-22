import Modal from "@/components/Modal.jsx";
import "./ConfirmDialog.css";

export default function ConfirmDialog({
	open,
	title,
	message,
	confirmLabel = "Confirm",
	cancelLabel = "Cancel",
	variant = "primary",
	loading = false,
	loadingLabel = "Saving…",
	onConfirm,
	onCancel,
}) {
	const handleCancel = () => {
		if (!loading) onCancel();
	};

	return (
		<Modal open={open} title="" onClose={handleCancel}>
			<div className="confirm-dialog">
				<div className="confirm-dialog-message" aria-busy={loading || undefined}>
					<span className={`confirm-dialog-icon ${variant}`} aria-hidden="true">!</span>
					{title && <h4>{title}</h4>}
					<div className="confirm-dialog-copy">{message}</div>
				</div>
				<div className="confirm-dialog-actions">
					<button
						className={`confirm-dialog-confirm ${variant}`}
						type="button"
						onClick={onConfirm}
						disabled={loading}
					>
						{loading ? (
							<>
								<span className="confirm-dialog-spinner" aria-hidden="true" />
								{loadingLabel}
							</>
						) : (
							confirmLabel
						)}
					</button>
					<button className="confirm-dialog-cancel" type="button" onClick={handleCancel} disabled={loading}>
						{cancelLabel}
					</button>
				</div>
			</div>
		</Modal>
	);
}