const pool = require("../../db");
const { handleErrorResponse } = require("../middleware/dbErrorMapper");

/**
 * Controller for Administrator Audit Logs
 */

// GET /api/admin/audit-logs
async function getAuditLogs(req, res) {
  try {
    const {
      action_type,
      entity_type,
      entity_id,
      user_id,
      from,
      to,
      page = 1,
      pageSize,
      limit,
    } = req.query;

    const parsedPage = Math.max(1, parseInt(page, 10) || 1);
    const resolvedLimit = Math.min(
      100,
      Math.max(1, parseInt(limit || pageSize, 10) || 20)
    );
    const offset = (parsedPage - 1) * resolvedLimit;

    const conditions = [];
    const values = [];
    let paramIndex = 1;

    if (action_type && typeof action_type === "string") {
      conditions.push(`a.action_type = $${paramIndex++}`);
      values.push(action_type.trim());
    }

    if (entity_type && typeof entity_type === "string") {
      conditions.push(`a.entity_type = $${paramIndex++}`);
      values.push(entity_type.trim());
    }

    if (entity_id !== undefined && entity_id !== null && entity_id !== "") {
      conditions.push(`a.entity_id = $${paramIndex++}`);
      values.push(String(entity_id));
    }

    if (user_id) {
      const parsedUserId = parseInt(user_id, 10);
      if (!Number.isNaN(parsedUserId)) {
        conditions.push(`a.user_id = $${paramIndex++}`);
        values.push(parsedUserId);
      }
    }

    if (from) {
      const fromDate = new Date(from);
      if (!Number.isNaN(fromDate.getTime())) {
        conditions.push(`a.created_at >= $${paramIndex++}`);
        values.push(fromDate.toISOString());
      }
    }

    if (to) {
      const toDate = new Date(to);
      if (!Number.isNaN(toDate.getTime())) {
        conditions.push(`a.created_at <= $${paramIndex++}`);
        values.push(toDate.toISOString());
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    // Count total matching logs
    const countQuery = `
      SELECT COUNT(*)::int AS total
      FROM public.admin_audit_logs a
      ${whereClause}
    `;
    const countResult = await pool.query(countQuery, values);
    const total = countResult.rows[0]?.total || 0;

    // Fetch paginated logs
    const dataQuery = `
      SELECT
        a.log_id,
        a.user_id,
        u.email AS user_email,
        u.first_name AS user_first_name,
        u.last_name AS user_last_name,
        r.role_name AS user_role,
        a.action_type,
        a.entity_type,
        a.entity_id,
        a.details,
        a.ip_address,
        a.user_agent,
        a.created_at
      FROM public.admin_audit_logs a
      LEFT JOIN public.users u ON u.user_id = a.user_id
      LEFT JOIN public.roles r ON r.role_id = u.role_id
      ${whereClause}
      ORDER BY a.created_at DESC, a.log_id DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;

    values.push(resolvedLimit, offset);

    const logsResult = await pool.query(dataQuery, values);

    return res.json({
      logs: logsResult.rows,
      pagination: {
        total,
        page: parsedPage,
        pageSize: resolvedLimit,
        totalPages: Math.ceil(total / resolvedLimit) || 1,
      },
    });
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to fetch administrator audit logs");
  }
}

// GET /api/admin/audit-logs/:id
async function getAuditLogById(req, res) {
  const logId = parseInt(req.params.id, 10);
  if (Number.isNaN(logId) || logId < 1) {
    return res.status(400).json({ error: "Invalid audit log ID." });
  }

  try {
    const query = `
      SELECT
        a.log_id,
        a.user_id,
        u.email AS user_email,
        u.first_name AS user_first_name,
        u.last_name AS user_last_name,
        r.role_name AS user_role,
        a.action_type,
        a.entity_type,
        a.entity_id,
        a.details,
        a.ip_address,
        a.user_agent,
        a.created_at
      FROM public.admin_audit_logs a
      LEFT JOIN public.users u ON u.user_id = a.user_id
      LEFT JOIN public.roles r ON r.role_id = u.role_id
      WHERE a.log_id = $1
    `;

    const result = await pool.query(query, [logId]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Audit log entry not found." });
    }

    return res.json({ log: result.rows[0] });
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to fetch audit log entry");
  }
}

module.exports = {
  getAuditLogs,
  getAuditLogById,
};
