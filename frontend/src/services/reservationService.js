import api from "@/services/api.js";

// Load reservation records.
export function fetchReservations(collegeId = null) {
  const url = collegeId ? `/reservations?college_id=${collegeId}` : "/reservations";
  return api(url);
}

// GET /api/reservations/availability
export function fetchAvailability() {
  return api("/reservations/availability");
}

// Load alternatives for one reservation.
export async function fetchReservationSuggestions(id) {
  const data = await api(`/reservations/${id}/suggestions`);
  return data.suggestions ?? [];
}

// Approve a reservation.
export function approveReservation(id) {
  return api(`/reservations/${id}/approve`, { method: "POST" });
}

// Reject with optional alternatives.
export function rejectReservation(id, { reason, suggestions = [] } = {}) {
  const body = { reason };

  if (suggestions.length) {
    body.suggestions = suggestions;
  }

  return api(`/reservations/${id}/reject`, {
    method: "POST",
    body,
  });
}

// Cancel with a required reason.
export function cancelReservation(id, cancellationReason) {
  return api(`/reservations/${id}/cancel`, {
    method: "POST",
    body: { cancellation_reason: cancellationReason },
  });
}

// GET /api/reservations/:id/history
export const getHistory = (id) => api(`/reservations/${id}/history`);
