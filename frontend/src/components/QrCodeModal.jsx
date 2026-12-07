import { useEffect, useState } from "react";
import QRCode from "qrcode";
import Modal from "@/components/Modal.jsx";
import { getReservationQr } from "@/services/qrService.js";
import { apiErrorMessage } from "@/services/api.js";
import "./QrCodeModal.css";

const formatBadge = (value) => String(value || "—").replace(/_/g, " ");

export default function QrCodeModal({ open, reservation, onClose }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [qrData, setQrData] = useState(null);
  const [qrImageUrl, setQrImageUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const reservationId = reservation?.id ?? reservation?.reservation_id;

  useEffect(() => {
    if (!open || !reservationId) return undefined;
    let active = true;

    const loadQr = async () => {
      setLoading(true);
      setError("");
      setCopied(false);
      try {
        const data = await getReservationQr(reservationId);
        if (!active) return;
        setQrData(data);

        const scanUrl = `${window.location.origin}/scan?token=${encodeURIComponent(data.qr_token)}`;
        const dataUrl = await QRCode.toDataURL(scanUrl, {
          width: 260,
          margin: 2,
          color: { dark: "#111827", light: "#ffffff" },
        });
        if (!active) return;
        setQrImageUrl(dataUrl);
      } catch (err) {
        if (!active) return;
        setError(apiErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadQr();
    return () => {
      active = false;
    };
  }, [open, reservationId]);

  const handleCopyToken = async () => {
    if (!qrData?.qr_token) return;
    try {
      await navigator.clipboard.writeText(qrData.qr_token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy token to clipboard.");
    }
  };

  const handlePrint = () => {
    if (!qrImageUrl || !qrData) return;
    const printWin = window.open("", "_blank", "width=480,height=640");
    if (!printWin) return;
    const roomName = qrData.room_name || reservation?.room || "Room";
    const requester = reservation?.requester || "Reservation Holder";
    printWin.document.write(`<!DOCTYPE html>
<html>
  <head>
    <title>RoomReserve QR — #${qrData.reservation_id}</title>
    <style>
      body { font-family: system-ui, sans-serif; text-align: center; padding: 32px; color: #111827; }
      h1 { font-size: 20px; margin: 0 0 6px; }
      p { margin: 4px 0; color: #4b5563; font-size: 14px; }
      img { width: 260px; height: 260px; margin: 20px auto; display: block; border: 1px solid #e5e7eb; padding: 12px; border-radius: 12px; }
      code { display: inline-block; background: #f3f4f6; padding: 6px 10px; border-radius: 6px; font-size: 12px; word-break: break-all; }
    </style>
  </head>
  <body>
    <h1>RoomReserve Check-In / Check-Out QR</h1>
    <p><strong>${roomName}</strong> · Reservation #${qrData.reservation_id}</p>
    <p>${requester} · ${qrData.reservation_date} (${String(qrData.start_time || "").slice(0, 5)} – ${String(qrData.end_time || "").slice(0, 5)})</p>
    <img src="${qrImageUrl}" alt="Reservation QR code" />
    <p>Token:</p>
    <code>${qrData.qr_token}</code>
    <p style="margin-top: 16px; font-size: 12px;">Scan with the reservation holder's logged-in account to record key pick-up (check-in) and key return (check-out).</p>
  </body>
</html>`);
    printWin.document.close();
    printWin.focus();
    printWin.print();
  };

  return (
    <Modal
      open={open}
      title={`Room Confirmation QR · #${reservationId || ""}`}
      onClose={onClose}
      className="qr-code-modal"
      adminScope
    >
      <div className="qr-code-modal-body">
        {loading ? (
          <p className="sa-dash-muted" role="status">Generating QR code…</p>
        ) : error ? (
          <p className="resv-alert resv-alert--danger" role="alert">{error}</p>
        ) : qrData ? (
          <>
            <p className="qr-code-modal-meta">
              <strong>{qrData.room_name || reservation?.room}</strong>
              <br />
              {reservation?.requester ? `${reservation.requester} · ` : ""}
              {qrData.reservation_date} ({String(qrData.start_time || "").slice(0, 5)} – {String(qrData.end_time || "").slice(0, 5)})
            </p>

            {qrImageUrl && (
              <div className="qr-code-modal-frame">
                <img
                  src={qrImageUrl}
                  alt={`QR code for reservation ${qrData.reservation_id}`}
                  className="qr-code-modal-img"
                />
              </div>
            )}

            <div className="qr-code-modal-statuses">
              <span className="qr-code-modal-pill">Reservation: {formatBadge(qrData.reservation_status)}</span>
              <span className="qr-code-modal-pill">Key: {formatBadge(qrData.key_status)}</span>
              <span className="qr-code-modal-pill">Room: {formatBadge(qrData.room_status)}</span>
            </div>

            <div className="qr-code-modal-token-box">
              <span className="qr-code-modal-token-label">Manual QR Token</span>
              <div className="qr-code-modal-token-row">
                <code className="qr-code-modal-token">{qrData.qr_token}</code>
                <button
                  type="button"
                  className="sa-dash-btn sa-dash-btn--sm"
                  onClick={handleCopyToken}
                >
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <p className="qr-code-modal-hint">
              The reservation holder scans this QR code when picking up the key (check-in) and again when returning the key (check-out).
            </p>

            <div className="qr-code-modal-actions">
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm"
                onClick={handlePrint}
              >
                Print QR Slip
              </button>
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm"
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
