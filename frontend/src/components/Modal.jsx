import { useEffect, useRef } from "react";
import "./Modal.css";

export default function Modal({ open, title, headerContent, onClose, children, className = "" }) {
	const dialogRef = useRef(null);

	// Move focus into the dialog once per opening. This must not depend on
	// onClose (which is usually an inline function), otherwise every parent
	// re-render - including each keystroke in a form - refocuses the dialog
	// and yanks the caret out of the field being typed in.
	useEffect(() => {
		if (!open) return undefined;
		const focusTimer = setTimeout(() => {
			dialogRef.current?.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')?.focus();
		}, 0);
		return () => clearTimeout(focusTimer);
	}, [open]);

	useEffect(() => {
		if (!open) return undefined;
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
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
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
