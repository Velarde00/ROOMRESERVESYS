import api from "@/services/api.js";

// College Management
export const getAllColleges = () => api("/super-admin/colleges");
export const createCollege = (collegeData) => api("/super-admin/colleges", {
  method: "POST",
  body: collegeData,
});
export const updateCollege = (collegeId, collegeData) => api(`/super-admin/colleges/${collegeId}`, {
  method: "PATCH",
  body: collegeData,
});
export const createDepartment = (collegeId, departmentData) => api(`/super-admin/colleges/${collegeId}/departments`, {
  method: "POST",
  body: departmentData,
});
export const updateDepartment = (departmentId, departmentData) => api(`/super-admin/departments/${departmentId}`, {
  method: "PATCH",
  body: departmentData,
});

// College Admin Management
export const getCollegeAdmins = () => api("/super-admin/admins");
export const assignCollegeAdmin = (assignmentData) => api("/super-admin/admins", {
  method: "POST",
  body: assignmentData,
});
export const reassignCollegeAdmin = (userId, assignmentData) => api(`/super-admin/admins/${userId}/reassign`, {
  method: "PATCH",
  body: assignmentData,
});
export const suspendCollegeAdmin = (userId) => api(`/super-admin/admins/${userId}/suspend`, {
  method: "PATCH",
});

// Shared Venues Management
export const getSharedVenues = () => api("/rooms?shared_only=true");
export const createSharedVenue = (venueData) => api("/rooms", {
  method: "POST",
  body: { ...venueData, college_id: null },
});
export const updateSharedVenue = (roomId, venueData) => api(`/rooms/${roomId}`, {
  method: "PATCH",
  body: venueData,
});
export const deleteSharedVenue = (roomId) => api(`/rooms/${roomId}`, {
  method: "DELETE",
});

// Master Audit Logs
export const getMasterAuditLogs = (params = {}) => api(`/super-admin/audit/history?${new URLSearchParams(params)}`);

// User Search for Admin Assignment
export const searchUsers = (query) => api(`/users?search=${encodeURIComponent(query)}`);