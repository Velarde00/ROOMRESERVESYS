import api from "@/services/api.js";

// GET /api/rooms/:id/blackouts
export const listBlackouts = (roomId) => api(`/rooms/${roomId}/blackouts`);
// POST /api/rooms/:id/blackouts
export const createBlackout = (roomId, blackout) => api(`/rooms/${roomId}/blackouts`, { method: "POST", body: blackout });
// DELETE /api/rooms/blackouts/:blackoutId
export const deleteBlackout = (blackoutId) => api(`/rooms/blackouts/${blackoutId}`, { method: "DELETE" });

export const getRoomBlackouts = listBlackouts;
export const createRoomBlackout = createBlackout;
export const deleteRoomBlackout = deleteBlackout;
