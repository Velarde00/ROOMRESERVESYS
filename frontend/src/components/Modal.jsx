import { useEffect, useRef } from "react";
import "./Modal.css";

export default function Modal({ open, title, headerContent, onClose, children, className = "" }) {
	const dialogRef = useRef(null);
	useEffect(() => {
		if (!open) return;
		const onKey = (event) => {
			if (event.key === "Escape") return onClose();
			if (event.key !== "Tab") return;
			const focusable = dialogRef.current?.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
			if (!focusable?.length) return event.preventDefault();
			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
			else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
		};
		const focusTimer = setTimeout(() => dialogRef.current?.querySelector("button, input, select, textarea")?.focus(), 0);
		window.addEventListener("keydown", onKey);
		return () => { clearTimeout(focusTimer); window.removeEventListener("keydown", onKey); };
	}, [open, onClose]);

	if (!open) return null;

	return (
		<div className="modal-overlay" onClick={(event) => event.target === event.currentTarget && onClose()}>
			<section className={`modal ${className}`.trim()} ref={dialogRef} role="dialog" aria-modal="true">
				<header className="modal-head">
					<div className="modal-title-group">
						<h3>{title}</h3>
						{headerContent}
					</div>
					<button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
				</header>
				{children}
			</section>
		</div>
	);
}
