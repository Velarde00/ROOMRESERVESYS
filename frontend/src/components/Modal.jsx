import { useEffect } from "react";
import "./Modal.css";

export default function Modal({ open, title, onClose, children }) {
	useEffect(() => {
		if (!open) return;
		const onKey = (event) => event.key === "Escape" && onClose();
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open, onClose]);

	if (!open) return null;

	return (
		<div className="modal-overlay" onClick={(event) => event.target === event.currentTarget && onClose()}>
			<section className="modal" role="dialog" aria-modal="true">
				<header className="modal-head">
					<h3>{title}</h3>
					<button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
				</header>
				{children}
			</section>
		</div>
	);
}
