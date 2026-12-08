import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import "./Modal.css";

export default function Modal({
	open,
	title,
	headerContent,
	onClose,
	children,
	className = "",
	adminScope = false,
}) {
	const dialogRef = useRef(null);
	const portalMarkerRef = useRef(null);
	const overlayRef = useRef(null);

	// Move focus into the dialog once per opening. This must not depend on
	// onClose (which is usually an inline function), otherwise every parent
	// re-render - including each keystroke in a form - refocuses the dialog
	// and yanks the caret out of the field being typed in.
	useEffect(() => {
		if (!open) return undefined;
		const focusTimer = setTimeout(() => {
			const dialog = dialogRef.current;
			if (!dialog) return;
			// Form dialogs should land in the first field, not on the close
			// button; only fall back to the generic focusable order otherwise.
			const firstField = dialog.querySelector(
				'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)',
			);
			const target = firstField ?? dialog.querySelector(
				'button, [href], [tabindex]:not([tabindex="-1"])',
			);
			target?.focus();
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

	useLayoutEffect(() => {
		if (!open || !portalMarkerRef.current || !overlayRef.current) return;
		const inheritedStyle = window.getComputedStyle(portalMarkerRef.current);
		const overlay = overlayRef.current;
		const isAdminDialog = adminScope || Boolean(portalMarkerRef.current.closest(".sa-dash"));
		overlay.classList.toggle("modal-overlay--admin", isAdminDialog);

		for (let index = 0; index < inheritedStyle.length; index += 1) {
			const property = inheritedStyle.item(index);
			if (property.startsWith("--")) {
				overlay.style.setProperty(property, inheritedStyle.getPropertyValue(property));
			}
		}
	}, [open, adminScope]);

	if (!open) return null;

	return (
		<>
			<span ref={portalMarkerRef} hidden aria-hidden="true" />
			{createPortal(
				<div
					ref={overlayRef}
					className="modal-overlay"
					onClick={(event) => event.target === event.currentTarget && onClose()}
				>
					<section className={`modal ${className}`.trim()} ref={dialogRef} role="dialog" aria-modal="true">
						<header className="modal-head">
							<div className="modal-title-group">
								<h3>{title}</h3>
								{headerContent}
							</div>
							<button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
						</header>
						<div className="modal-body">{children}</div>
					</section>
				</div>,
				document.body,
			)}
		</>
	);
}
