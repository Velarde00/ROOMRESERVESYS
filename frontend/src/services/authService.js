
import api from "@/services/api.js";

// Send registration details to the backend.
export async function registerUser(userData) {
  return api("/auth/register", {
    method: "POST",
    body: userData,
  });
}

// Send login credentials to the backend.
export async function loginUser(email, password, remember) {
  return api("/auth/login", {
    method: "POST",
    body: { email, password, remember },
  });
}

// Get the currently authenticated user.
export async function getCurrentUser() {
  return api("/auth/me");
}

// Log out the current user.
export async function logoutUser() {
  return api("/auth/logout", {
    method: "POST",
  });
}

// POST /api/auth/forgot-password
export const forgotPassword = (email) => api("/auth/forgot-password", { method: "POST", body: { email } });

// POST /api/auth/reset-password
export const resetPassword = (token, newPassword) => api("/auth/reset-password", { method: "POST", body: { token, newPassword } });
