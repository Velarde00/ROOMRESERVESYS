import { getProfile } from "@/services/profileService.js";
import { getCurrentSemester } from "@/services/semesterService.js";
import api from "@/services/api.js";

// GET /api/institutional-verifications?status=:status&college_id=:college_id
export const listVerifications = (status, collegeId = null) => {
  const params = [];
  let url = "/institutional-verifications";
  
  if (status) {
    params.push(`status=${encodeURIComponent(status)}`);
  }
  
  if (collegeId) {
    params.push(`college_id=${collegeId}`);
  }
  
  if (params.length > 0) {
    url += `?${params.join("&")}`;
  }
  
  return api(url);
};
// PATCH /api/institutional-verifications/:id/review
export const reviewVerification = (verificationId, status, remarks) => api(`/institutional-verifications/${verificationId}/review`, { method: "PATCH", body: { status, remarks } });

export async function getVerificationOverview() {
  const [profile, semester] = await Promise.all([
    getProfile(),
    getCurrentSemester(),
  ]);
  const user = profile.user || profile;
  const verificationId = user.verificationId ?? user.verification_id ??
    user.institutionalVerificationId ?? null;
  const status = user.institutionalStatus ?? user.institutional_status ??
    user.verificationStatus ?? user.verification_status ??
    (user.is_verified === true || user.isVerified === true ? "APPROVED" : "PENDING");
  const remarks = user.institutionalRemarks ?? user.institutional_remarks ?? null;
  const verification = verificationId
    ? {
        verification_id: verificationId,
        status,
        remarks,
        college_name: user.collegeName ?? user.college_name ?? null,
      }
    : null;

  return {
    user: {
      ...user,
      institutionalVerificationId: verificationId,
      institutionalStatus: status,
      institutionalRemarks: remarks,
    },
    semester,
    verification,
  };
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
