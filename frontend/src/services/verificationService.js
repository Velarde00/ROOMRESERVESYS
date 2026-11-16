import { getProfile } from "@/services/profileService.js";
import { getCurrentSemester } from "@/services/semesterService.js";
import api from "@/services/api.js";

// GET /api/institutional-verifications?status=:status
export const listVerifications = (status) => api(`/institutional-verifications${status ? `?status=${encodeURIComponent(status)}` : ""}`);
// PATCH /api/institutional-verifications/:id/review
export const reviewVerification = (verificationId, status, remarks) => api(`/institutional-verifications/${verificationId}/review`, { method: "PATCH", body: { status, remarks } });

export async function getVerificationOverview() {
  const [profile, semester] = await Promise.all([getProfile(), getCurrentSemester()]);
  return { user: profile.user, semester };
}

// POST /api/institutional-verifications/:id/documents (multipart field: document)
export const uploadDocument = (verificationId, file) => {
  const body = new FormData();
  body.append("document", file);
  return api(`/institutional-verifications/${verificationId}/documents`, { method: "POST", body });
};

// GET /api/institutional-verifications/:id/documents
export const listDocuments = (verificationId) => api(`/institutional-verifications/${verificationId}/documents`);
// GET /api/institutional-verifications/documents/:documentId
export const downloadDocument = (documentId) => api(`/institutional-verifications/documents/${documentId}`, { responseType: "blob" });
// DELETE /api/institutional-verifications/:id/documents/:documentId
export const deleteDocument = (verificationId, documentId) => api(`/institutional-verifications/${verificationId}/documents/${documentId}`, { method: "DELETE" });
