import api from "@/services/api.js";
import { getHistory } from "@/services/reservationService.js";

export const getReservationHistory = () => api("/reservations");
export const getReservationTimeline = getHistory;
