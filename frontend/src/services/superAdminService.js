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
export const updateUserAccountStatus = (userId, status) => api(`/users/${userId}/status`, {
  method: "PATCH",
  body: { status },
});

// Shared Venues Management
export const getSharedVenues = (params = {}) => api(`/rooms?${new URLSearchParams({ shared_only: "true", ...params })}`);
export const createSharedVenue = (venueData) => api("/rooms", {
  method: "POST",
  body: { ...venueData, college_id: venueData.college_id ?? null, is_shared: true },
});
export const updateSharedVenue = (roomId, venueData) => api(`/rooms/${roomId}`, {
  method: "PATCH",
  body: { ...venueData, is_shared: true },
});
export const updateSharedVenueStatus = (roomId, status) => api(`/rooms/${roomId}/status`, {
  method: "PATCH",
  body: { status },
});
export const deleteSharedVenue = (roomId) => api(`/rooms/${roomId}`, {
  method: "DELETE",
});
export const restoreSharedVenue = (roomId) => api("/history/restore", {
  method: "POST",
  body: { table: "rooms", id: roomId },
});


// Entity change history for a single record
export const getEntityHistory = (table, recordId) => api(`/history?${new URLSearchParams({ table, id: recordId })}`);

// Master Audit Logs
export const getMasterAuditLogs = (params = {}) => api(`/super-admin/audit/history?${new URLSearchParams(params)}`);

export const getMasterLoginLogs = (params = {}) => api(`/super-admin/audit/logins?${new URLSearchParams(params)}`);

// Reservation Reports (all-time summary for governance overview)
export const getReservationReports = () => api("/reservations/reports/summary");
export const getReservationAnalytics = (filters = {}) => {
  const params = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value !== undefined && value !== "")
  );
  return api(`/super-admin/analytics/reservations?${params}`);
};

// User Search for Admin Assignment
export const searchUsers = (query) => api(`/users?search=${encodeURIComponent(query)}`);

// All users (dashboard totals)
export const getAllUsers = () => api("/users");