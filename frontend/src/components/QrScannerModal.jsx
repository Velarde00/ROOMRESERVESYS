import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, CheckCircle2, Clock3, DoorOpen, Keyboard, KeyRound, ScanLine } from "lucide-react";
import QrScanner from "qr-scanner";
import Modal from "@/components/Modal.jsx";
import { apiErrorMessage } from "@/services/api.js";
import { checkInReservation, checkOutReservation, extractQrToken } from "@/services/qrService.js";
import { formatTimestamp12 } from "@/pages/user/timeFormat.js";
import "./QrScannerModal.css";

const modeCopy = {
  checkin: {
    title: "Scan Check-In",
    button: "Confirm check-in",
    success: "Check-in confirmed",
    status: "CHECKED_IN",
    keyLabel: "Key status",
  },
  checkout: {
    title: "Scan Check-Out",
    button: "Confirm check-out",
    success: "Check-out confirmed",
    status: "CHECKED_OUT",
    keyLabel: "Key status",
  },
};

export default function QrScannerModal({ open, reservation, mode = "checkin", onClose, onCompleted }) {
  const [manualToken, setManualToken] = useState("");
  const [error, setError] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const videoRef = useRef(null);
  const scannerRef = useRef(null);
  const submittingRef = useRef(false);
  const cameraUnavailable = typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia;

  const submitToken = useCallback(async (value) => {
    const token = extractQrToken(value);
    const reservationId = reservation?.id ?? reservation?.reservation_id;

    if (!token || submittingRef.current) return;
    if (!reservationId) {
      setError("This reservation is not available for QR scanning.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError("");

    try {
      const response = mode === "checkout"
        ? await checkOutReservation(reservationId, token)
        : await checkInReservation(reservationId, token);
      setResult(response);
      onCompleted?.(response);
    } catch (requestError) {
      setError(apiErrorMessage(requestError));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [mode, onCompleted, reservation]);

  const startScanner = useCallback(async (scanner) => {
    try {
      await scanner.start();
    } catch {
      setCameraError("Camera access was unavailable. Use the manual token field below.");
    }
  }, []);

  useEffect(() => {
    if (!open || !reservation || result || cameraUnavailable || !videoRef.current) return undefined;

    const scanner = new QrScanner(videoRef.current, (decoded) => {
      void submitToken(decoded?.data || "");
    }, {
      preferredCamera: "environment",
      highlightScanRegion: true,
      highlightCodeOutline: true,
      maxScansPerSecond: 5,
    });
    scannerRef.current = scanner;
    void startScanner(scanner);

    return () => {
      scannerRef.current = null;
      try {
        void scanner.stop();
        scanner.destroy();
      } catch {
        scanner.destroy();
      }
    };
  }, [cameraUnavailable, open, reservation, result, startScanner, submitToken]);

  if (!reservation) return null;

  const copy = modeCopy[mode] || modeCopy.checkin;
  const roomCode = reservation.roomCode || reservation.room_code || `ROOM-${reservation.room_id || reservation.roomId}`;
  const roomName = reservation.roomName || reservation.room_name || `Room ${reservation.room_id || reservation.roomId}`;
  const timestamp = mode === "checkout" ? result?.actual_checkout_time : result?.actual_checkin_time;
  const resultStatus = result?.reservation_status || copy.status;
  const keyStatus = result?.key_status || "";

  const close = () => {
    setManualToken("");
    setError("");
    setCameraError("");
    setSubmitting(false);
    setResult(null);
    submittingRef.current = false;
    onClose();
  };

  return (
    <Modal
      open={open}
      title={<span className="ui-modal-title"><span className="ui-modal-title-icon"><ScanLine aria-hidden="true" /></span>{copy.title}</span>}
      className="qr-scanner-modal"
      onClose={() => !submitting && close()}
    >
      {result ? (
        <div className="qr-scan-result" role="status">
          <span className="qr-scan-result-icon"><CheckCircle2 aria-hidden="true" /></span>
          <h4>{copy.success}</h4>
          <p>{result.message || `${roomCode} is now ${resultStatus.toLowerCase().replace(/_/g, " ")}.`}</p>
          <div className="qr-scan-result-details">
            <div><span><DoorOpen aria-hidden="true" /> Room</span><strong>{roomName}</strong></div>
            <div><span><KeyRound aria-hidden="true" /> {copy.keyLabel}</span><strong>{keyStatus || "—"}</strong></div>
            <div><span><Clock3 aria-hidden="true" /> Timestamp</span><strong>{formatTimestamp12(timestamp)}</strong></div>
          </div>
          <div className="ui-modal-actions">
            <button type="button" className="ui-btn ui-btn-primary" onClick={close}>Done</button>
          </div>
        </div>
      ) : (
        <div className="qr-scanner-body">
          <p className="qr-scanner-intro">Scan the QR code for <strong>{roomCode}</strong>, or enter its token manually.</p>

          <div className="qr-scanner-video-frame">
            <video ref={videoRef} className="qr-scanner-video" muted playsInline aria-label="QR code camera preview" />
            <span className="qr-scanner-frame" aria-hidden="true" />
            {(cameraUnavailable || cameraError) && (
              <div className="qr-scanner-camera-message">
                <Camera aria-hidden="true" />
                <span>{cameraError || "Camera access is unavailable on this device. Use the manual token field below."}</span>
              </div>
            )}
          </div>

          <form className="qr-scanner-form" onSubmit={(event) => { event.preventDefault(); void submitToken(manualToken); }}>
            <label htmlFor="qr-manual-token"><Keyboard aria-hidden="true" /> Manual token</label>
            <div className="qr-scanner-input-row">
              <input
                id="qr-manual-token"
                value={manualToken}
                onChange={(event) => setManualToken(event.target.value)}
                placeholder="Paste token or /scan?token=..."
                autoComplete="off"
              />
              <button type="submit" className="ui-btn ui-btn-primary" disabled={!manualToken.trim() || submitting}>
                {submitting ? "Submitting…" : copy.button}
              </button>
            </div>
          </form>

          {error && <p className="qr-scanner-error" role="alert"><AlertCircle aria-hidden="true" />{error}</p>}
          <div className="ui-modal-actions">
            <button type="button" className="ui-btn ui-btn-outline" disabled={submitting} onClick={close}>Cancel</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
