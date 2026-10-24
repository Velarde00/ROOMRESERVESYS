import { useEffect } from "react";
import "./Modal.css";

// modal
export default function Modal({ open, title, onClose, children }) {
	// esc to close
	useEffect(() => {
		if (!open) return;
		const onKey = (event) => event.key === "Escape" && onClose();
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open, onClose]);

	if (!open) return null;

	return (
		<div className="modal-overlay" onClick={onClose}>
			<section className="modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
				<header className="modal-head">
					<h3>{title}</h3>
					<button type="button" className="modal-close" onClick={onClose} aria-label="Close">✕</button>
				</header>
				<div className="modal-body">{children}</div>
			</section>
		</div>
	);
}
