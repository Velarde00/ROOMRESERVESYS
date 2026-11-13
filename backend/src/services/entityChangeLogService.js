/**
 * Universal Entity Change Log Service
 * Tracks point-in-time audit logs with JSON diffs for insertions, updates, and soft deletions.
 */

const pool = require("../../db");

/**
 * Log an entity change event into entity_change_logs.
 * @param {object} params
 * @param {object} [params.client] - Optional active database client inside a transaction.
 * @param {string} params.tableName - Name of the table (e.g. 'rooms', 'users', 'colleges').
 * @param {string|number} params.recordId - Primary key of the affected record.
 * @param {'INSERT'|'UPDATE'|'DELETE'|'RESTORE'} params.action - Mutation action type.
 * @param {number|null} [params.changedBy] - user_id of the actor making the change.
 * @param {object|null} [params.oldData] - JSON snapshot before change.
 * @param {object|null} [params.newData] - JSON snapshot after change.
 * @param {string|null} [params.ipAddress] - IP address of the requesting client.
 */
async function logEntityChange({
  client = null,
  tableName,
  recordId,
  action,
  changedBy = null,
  oldData = null,
  newData = null,
  ipAddress = null,
}) {
  const executor = client || pool;

  try {
    const result = await executor.query(
      `INSERT INTO public.entity_change_logs
         (table_name, record_id, action, changed_by, old_data, new_data, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        String(tableName),
        String(recordId),
        String(action).toUpperCase(),
        changedBy || null,
        oldData ? JSON.stringify(oldData) : null,
        newData ? JSON.stringify(newData) : null,
        ipAddress || null,
      ]
    );

    return result.rows[0];
  } catch (error) {
    console.error(`Failed to record entity_change_log for ${tableName} #${recordId}:`, error.message);
    // Do not throw to avoid crashing the main transaction if audit logging encounters a transient issue
    return null;
  }
}

/**
 * Fetch chronological change history for a given record.
 */
async function getEntityHistory(tableName, recordId) {
  const result = await pool.query(
    `SELECT
       l.log_id,
       l.table_name,
       l.record_id,
       l.action,
       l.changed_by,
       l.old_data,
       l.new_data,
       l.ip_address,
       l.changed_at,
       u.email AS actor_email,
       u.first_name AS actor_first_name,
       u.last_name AS actor_last_name
     FROM public.entity_change_logs l
     LEFT JOIN public.users u ON u.user_id = l.changed_by
     WHERE l.table_name = $1 AND l.record_id = $2
     ORDER BY l.changed_at DESC, l.log_id DESC`,
    [String(tableName), String(recordId)]
  );

  return result.rows;
}

/**
 * System-wide change log retrieval with pagination and filtering.
 */
async function queryChangeLogs({ tableName, action, changedBy, limit = 50, offset = 0 }) {
  const conditions = [];
  const values = [];

  if (tableName) {
    values.push(tableName);
    conditions.push(`l.table_name = $${values.length}`);
  }

  if (action) {
    values.push(action.toUpperCase());
    conditions.push(`l.action = $${values.length}`);
  }

  if (changedBy) {
    values.push(Number(changedBy));
    conditions.push(`l.changed_by = $${values.length}`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  values.push(Number(limit));
  const limitPlaceholder = `$${values.length}`;
  values.push(Number(offset));
  const offsetPlaceholder = `$${values.length}`;

  const query = `
    SELECT
      l.log_id,
      l.table_name,
      l.record_id,
      l.action,
      l.changed_by,
      l.old_data,
      l.new_data,
      l.ip_address,
      l.changed_at,
      u.email AS actor_email,
      u.first_name AS actor_first_name,
      u.last_name AS actor_last_name
    FROM public.entity_change_logs l
    LEFT JOIN public.users u ON u.user_id = l.changed_by
    ${whereClause}
    ORDER BY l.changed_at DESC, l.log_id DESC
    LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}
  `;

  const countQuery = `
    SELECT COUNT(*)::int AS total
    FROM public.entity_change_logs l
    ${whereClause}
  `;

  const [rowsRes, countRes] = await Promise.all([
    pool.query(query, values),
    pool.query(countQuery, values.slice(0, conditions.length)),
  ]);

  return {
    logs: rowsRes.rows,
    total: countRes.rows[0]?.total || 0,
    limit,
    offset,
  };
}

module.exports = {
  logEntityChange,
  getEntityHistory,
  queryChangeLogs,
};
