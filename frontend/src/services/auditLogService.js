import api from "@/services/api.js";

// GET /api/admin/audit-logs
export const listAuditLogs = (params = {}) => api(`/admin/audit-logs?${new URLSearchParams(params)}`);
// GET /api/admin/audit-logs/:id
export const getAuditLog = (id) => api(`/admin/audit-logs/${id}`);

export const getAuditLogs = listAuditLogs;
