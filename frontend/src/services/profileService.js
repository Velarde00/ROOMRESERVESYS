import api from "@/services/api.js";

// GET /api/users/me
export const getMe = () => api("/users/me");
// PATCH /api/users/me
export const updateMe = (profile) => api("/users/me", { method: "PATCH", body: profile });
// POST /api/users/me/change-password
export const changePassword = (password) => api("/users/me/change-password", { method: "POST", body: password });

export const getProfile = getMe;
export const updateProfile = updateMe;
