import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Clock3, DoorOpen, KeyRound } from "lucide-react";
import { apiErrorMessage } from "@/services/api.js";
import { checkInReservation, checkOutReservation, resolveReservationByToken } from "@/services/qrService.js";
import { formatTimestamp12 } from "@/pages/user/timeFormat.js";
import "./ScanPage.css";

export default function ScanPage() {
  const [searchParams] = useSearchParams();
  const submitted = useRef(false);
  const [state, setState] = useState({
    phase: "loading",
    message: "Verifying your QR code and updating the reservation…",
    reservation: null,
    result: null,
  });

  useEffect(() => {
    if (submitted.current) return;
    submitted.current = true;

    const run = async () => {
      try {
        const rawToken = searchParams.get("token") || "";
        if (!rawToken.trim()) {
          setState({
            phase: "error",
            message: "This scan link is missing a QR token.",
            reservation: null,
            result: null,
          });
          return;
        }

        const { reservation, token } = await resolveReservationByToken(rawToken);
        const status = String(reservation.status || reservation.reservation_status || "").toUpperCase();
        const reservationId = reservation.reservation_id ?? reservation.id;

        if (!["APPROVED", "CHECKED_IN"].includes(status)) {
          setState({
            phase: "blocked",
            message: status === "CHECKED_OUT" || status === "DONE"
              ? "This reservation has already been checked out."
              : status === "NO_SHOW"
                ? "This reservation was marked as a no-show and cannot be scanned."
                : `This reservation cannot be scanned while its status is ${status || "unknown"}.`,
            reservation,
            result: null,
          });
          return;
        }

        const result = status === "CHECKED_IN"
          ? await checkOutReservation(reservationId, token)
          : await checkInReservation(reservationId, token);

        setState({
          phase: "success",
          message: result.message || "QR scan completed successfully.",
          reservation,
          result,
        });
      } catch (requestError) {
        setState({
          phase: "error",
          message: apiErrorMessage(requestError),
          reservation: null,
          result: null,
        });
      }
    };

    void run();
  }, [searchParams]);

  const reservation = state.reservation;
  const result = state.result;
  const roomCode = reservation?.room_code || `ROOM-${reservation?.room_id || ""}`;
  const roomName = reservation?.room_name || (reservation?.room_id ? `Room ${reservation.room_id}` : "—");
  const timestamp = result?.actual_checkin_time || result?.actual_checkout_time;
  const keyStatus = result?.key_status || "";
  const isError = state.phase === "error" || state.phase === "blocked";

  return (
    <main className="scan-page">
      <section className={`scan-card ui-surface is-${state.phase}`} aria-live="polite">
        <span className="scan-card-icon">
          {state.phase === "loading" && <Clock3 aria-hidden="true" />}
          {state.phase === "success" && <CheckCircle2 aria-hidden="true" />}
          {isError && <AlertCircle aria-hidden="true" />}
        </span>

        <p className="scan-eyebrow">RoomReserve QR</p>
        <h1>
          {state.phase === "loading" && "Processing scan"}
          {state.phase === "success" && "Scan complete"}
          {isError && "Scan could not be completed"}
        </h1>
        <p className="scan-message">{state.message}</p>

        {state.phase === "success" && (
          <div className="scan-details">
            <div><span><DoorOpen aria-hidden="true" /> Room</span><strong>{roomCode} · {roomName}</strong></div>
            <div><span><CheckCircle2 aria-hidden="true" /> Status</span><strong>{String(result?.reservation_status || "").replace(/_/g, " ")}</strong></div>
            <div><span><KeyRound aria-hidden="true" /> Key</span><strong>{keyStatus || "—"}</strong></div>
            <div><span><Clock3 aria-hidden="true" /> Time</span><strong>{formatTimestamp12(timestamp)}</strong></div>
            {result?.is_late && (
              <div><span><AlertCircle aria-hidden="true" /> Return</span><strong>Late by {result.late_minutes || 0} min</strong></div>
            )}
            {result?.is_early && (
              <div><span><Clock3 aria-hidden="true" /> Return</span><strong>Early check-out</strong></div>
            )}
          </div>
        )}

        <Link className="ui-btn ui-btn-primary scan-return" to="/my-reservations">
          Back to My Reservations
        </Link>
      </section>
    </main>
  );
}
