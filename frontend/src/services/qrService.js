import api from "@/services/api.js";
import { fetchReservations } from "@/services/reservationService.js";

export function extractQrToken(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  try {
    const url = new URL(raw, window.location.origin);
    const token = url.searchParams.get("token") || url.searchParams.get("qr_token");
    if (token) return token.trim();
  } catch {
    return raw;
  }

  return raw;
}

export function getReservationQr(id) {
  return api(`/reservations/${id}/qr`);
}

export function checkInReservation(id, qrToken) {
  return api(`/reservations/${id}/checkin`, {
    method: "POST",
    body: { qr_token: qrToken },
  });
}

export function checkOutReservation(id, qrToken) {
  return api(`/reservations/${id}/checkout`, {
    method: "POST",
    body: { qr_token: qrToken },
  });
}

export async function resolveReservationByToken(value) {
  const token = extractQrToken(value);
  if (!token) {
    throw new Error("A QR token is required.");
  }

  const data = await fetchReservations();
  const reservations = Array.isArray(data) ? data : data.reservations || [];
  const reservation = reservations.find((item) => String(item.qr_token || "").trim() === token);

  if (!reservation) {
    const error = new Error("This QR token was not found in your reservations.");
    error.data = { error: "This QR token was not found in your reservations." };
    throw error;
  }

  return { reservation, token };
}
