import API_URL from "@/config/api.js";

// Shared API request wrapper.
async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      data.error || data.message || `Request failed (${response.status}).`,
    );
    error.status = response.status;
    throw error;
  }

  return data;
}

// Load reservation records.
export function fetchReservations() {
  return request("/reservations");
}

// Load alternatives for one reservation.
export async function fetchReservationSuggestions(id) {
  const data = await request(`/reservations/${id}/suggestions`);
  return data.suggestions ?? [];
}

// Approve a reservation.
export function approveReservation(id) {
  return request(`/reservations/${id}/approve`, { method: "POST" });
}

// Reject with optional alternatives.
export function rejectReservation(id, { reason, suggestions = [] } = {}) {
  const body = { reason };

  if (suggestions.length) {
    body.suggestions = suggestions;
  }

  return request(`/reservations/${id}/reject`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// Cancel with a required reason.
export function cancelReservation(id, cancellationReason) {
  return request(`/reservations/${id}/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cancellation_reason: cancellationReason }),
  });
}
