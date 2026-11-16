import api from "@/services/api.js";

// GET /api/colleges (public list of active colleges with nested active departments)
export async function getPublicColleges() {
  const data = await api("/colleges");
  const colleges = Array.isArray(data) ? data : data?.colleges;
  if (!Array.isArray(colleges)) {
    throw new Error("The college list response is invalid.");
  }

  return colleges
    .filter((college) => college.is_active !== false && college.isActive !== false)
    .map((college) => ({
      ...college,
      departments: (Array.isArray(college.departments) ? college.departments : [])
        .filter((department) => department.is_active !== false && department.isActive !== false),
    }));
}

// GET /api/colleges/:id/departments
export const getPublicDepartments = (collegeId) => api(`/colleges/${collegeId}/departments`);
