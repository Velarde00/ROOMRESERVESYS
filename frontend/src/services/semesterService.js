import api from "@/services/api.js";

export const getCurrentSemester = () => api("/semesters?current=true");
// GET /api/semesters
export const list = () => api("/semesters");
// POST /api/semesters
export const create = (semester) => api("/semesters", { method: "POST", body: semester });
// PATCH /api/semesters/:id
export const update = (id, semester) => api(`/semesters/${id}`, { method: "PATCH", body: semester });
// POST /api/semesters/:id/set-current
export const setCurrent = (id) => api(`/semesters/${id}/set-current`, { method: "POST" });
// POST /api/semesters/:id/archive
export const archive = (id) => api(`/semesters/${id}/archive`, { method: "POST" });
