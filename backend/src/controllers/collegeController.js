/**
 * College and Super Admin Controller
 * Manages colleges, academic programs/departments, College Admin appointments,
 * college scoping, and change data history.
 */

const pool = require("../../db");
const { logEntityChange, getEntityHistory, queryChangeLogs } = require("../services/entityChangeLogService");
const { handleErrorResponse } = require("../middleware/dbErrorMapper");

/**
 * Public/General endpoint: List active colleges with their programs.
 * Suitable for registration dropdowns and general browsing.
 */
async function getPublicColleges(req, res) {
  try {
    const result = await pool.query(`
      SELECT
        c.college_id,
        c.college_name,
        c.college_code,
        c.description,
        c.is_active,
        COALESCE(
          json_agg(
            json_build_object(
              'department_id', d.department_id,
              'department_name', d.department_name,
              'program_code', d.program_code,
              'is_active', d.is_active
            ) ORDER BY d.program_code
          ) FILTER (WHERE d.department_id IS NOT NULL AND d.is_active = TRUE),
          '[]'::json
        ) AS departments
      FROM public.colleges c
      LEFT JOIN public.departments d ON d.college_id = c.college_id AND d.is_active = TRUE
      WHERE c.is_active = TRUE
      GROUP BY c.college_id
      ORDER BY c.college_code ASC
    `);

    return res.json(result.rows);
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to load colleges");
  }
}

/**
 * Public/General endpoint: List programs for a specific college.
 */
async function getPublicDepartments(req, res) {
  const collegeId = Number(req.params.id);
  if (!Number.isInteger(collegeId) || collegeId < 1) {
    return res.status(400).json({ error: "Invalid college ID" });
  }

  try {
    const result = await pool.query(
      `SELECT department_id, college_id, department_name, program_code, is_active
       FROM public.departments
       WHERE college_id = $1 AND is_active = TRUE
       ORDER BY program_code ASC`,
      [collegeId]
    );

    return res.json(result.rows);
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to load academic programs");
  }
}

/**
 * Super Admin: List all colleges including assigned admins, stats, and programs.
 */
async function getAllColleges(req, res) {
  try {
    const result = await pool.query(`
      SELECT
        c.college_id,
        c.college_name,
        c.college_code,
        c.description,
        c.is_active,
        c.created_at,
        ca.user_id AS admin_user_id,
        u.first_name AS admin_first_name,
        u.last_name AS admin_last_name,
        u.email AS admin_email,
        u.account_status AS admin_status,
        COUNT(DISTINCT d.department_id)::int AS department_count,
        COUNT(DISTINCT rd.room_id)::int AS room_count
      FROM public.colleges c
      LEFT JOIN public.college_admins ca ON ca.college_id = c.college_id
      LEFT JOIN public.users u ON u.user_id = ca.user_id
      LEFT JOIN public.departments d ON d.college_id = c.college_id
      LEFT JOIN public.room_details rd ON rd.college_id = c.college_id AND rd.is_deleted = FALSE
      GROUP BY c.college_id, ca.user_id, u.first_name, u.last_name, u.email, u.account_status
      ORDER BY c.college_code ASC
    `);

    return res.json(result.rows);
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to load colleges for Super Admin");
  }
}

/**
 * Super Admin: Create a new college.
 */
async function createCollege(req, res) {
  const { college_name, college_code, description } = req.body || {};

  if (!college_name || typeof college_name !== "string" || !college_name.trim()) {
    return res.status(400).json({ error: "College name is required" });
  }
  if (!college_code || typeof college_code !== "string" || !college_code.trim()) {
    return res.status(400).json({ error: "College code is required (e.g. 'CCS', 'COE')" });
  }

  const name = college_name.trim();
  const code = college_code.trim().toUpperCase();
  const desc = description ? String(description).trim() : null;

  try {
    const result = await pool.query(
      `INSERT INTO public.colleges (college_name, college_code, description)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name, code, desc]
    );

    const created = result.rows[0];

    await logEntityChange({
      tableName: "colleges",
      recordId: created.college_id,
      action: "INSERT",
      changedBy: req.session?.user?.userId || null,
      oldData: null,
      newData: created,
      ipAddress: req.ip || null,
    });

    return res.status(201).json(created);
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to create college");
  }
}

/**
 * Super Admin: Update college details or status.
 */
async function updateCollege(req, res) {
  const collegeId = Number(req.params.id);
  if (!Number.isInteger(collegeId) || collegeId < 1) {
    return res.status(400).json({ error: "Invalid college ID" });
  }

  const { college_name, college_code, description, is_active } = req.body || {};

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existingRes = await client.query(
      `SELECT * FROM public.colleges WHERE college_id = $1 FOR UPDATE`,
      [collegeId]
    );

    if (existingRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "College not found" });
    }

    const oldData = existingRes.rows[0];

    const newName = typeof college_name === "string" && college_name.trim() ? college_name.trim() : oldData.college_name;
    const newCode = typeof college_code === "string" && college_code.trim() ? college_code.trim().toUpperCase() : oldData.college_code;
    const newDesc = description !== undefined ? (description ? String(description).trim() : null) : oldData.description;
    const newActive = typeof is_active === "boolean" ? is_active : oldData.is_active;

    const result = await client.query(
      `UPDATE public.colleges
       SET college_name = $1, college_code = $2, description = $3, is_active = $4
       WHERE college_id = $5
       RETURNING *`,
      [newName, newCode, newDesc, newActive, collegeId]
    );

    const updated = result.rows[0];

    await logEntityChange({
      client,
      tableName: "colleges",
      recordId: collegeId,
      action: "UPDATE",
      changedBy: req.session?.user?.userId || null,
      oldData,
      newData: updated,
      ipAddress: req.ip || null,
    });

    await client.query("COMMIT");
    return res.json(updated);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return handleErrorResponse(error, res, "Failed to update college");
  } finally {
    client.release();
  }
}

/**
 * Super Admin: Add an academic program / department under a college.
 */
async function createDepartment(req, res) {
  const collegeId = Number(req.params.id);
  if (!Number.isInteger(collegeId) || collegeId < 1) {
    return res.status(400).json({ error: "Invalid college ID" });
  }

  const { department_name, program_code } = req.body || {};
  if (!department_name || typeof department_name !== "string" || !department_name.trim()) {
    return res.status(400).json({ error: "Program / department name is required" });
  }
  if (!program_code || typeof program_code !== "string" || !program_code.trim()) {
    return res.status(400).json({ error: "Program code is required (e.g. 'BSCS', 'BSIT')" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO public.departments (college_id, department_name, program_code)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [collegeId, department_name.trim(), program_code.trim().toUpperCase()]
    );

    const created = result.rows[0];

    await logEntityChange({
      tableName: "departments",
      recordId: created.department_id,
      action: "INSERT",
      changedBy: req.session?.user?.userId || null,
      oldData: null,
      newData: created,
      ipAddress: req.ip || null,
    });

    return res.status(201).json(created);
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to create academic program");
  }
}

/**
 * Super Admin: Update department / academic program.
 */
async function updateDepartment(req, res) {
  const departmentId = Number(req.params.id);
  if (!Number.isInteger(departmentId) || departmentId < 1) {
    return res.status(400).json({ error: "Invalid department ID" });
  }

  const { department_name, program_code, is_active } = req.body || {};

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existingRes = await client.query(
      `SELECT * FROM public.departments WHERE department_id = $1 FOR UPDATE`,
      [departmentId]
    );

    if (existingRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Academic program not found" });
    }

    const oldData = existingRes.rows[0];
    const newName = typeof department_name === "string" && department_name.trim() ? department_name.trim() : oldData.department_name;
    const newCode = typeof program_code === "string" && program_code.trim() ? program_code.trim().toUpperCase() : oldData.program_code;
    const newActive = typeof is_active === "boolean" ? is_active : oldData.is_active;

    const result = await client.query(
      `UPDATE public.departments
       SET department_name = $1, program_code = $2, is_active = $3
       WHERE department_id = $4
       RETURNING *`,
      [newName, newCode, newActive, departmentId]
    );

    const updated = result.rows[0];

    await logEntityChange({
      client,
      tableName: "departments",
      recordId: departmentId,
      action: "UPDATE",
      changedBy: req.session?.user?.userId || null,
      oldData,
      newData: updated,
      ipAddress: req.ip || null,
    });

    await client.query("COMMIT");
    return res.json(updated);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return handleErrorResponse(error, res, "Failed to update academic program");
  } finally {
    client.release();
  }
}

/**
 * Super Admin: List all admins and their assigned colleges.
 */
async function getCollegeAdmins(req, res) {
  try {
    const result = await pool.query(`
      SELECT
        u.user_id,
        u.first_name,
        u.last_name,
        u.email,
        u.school_id,
        u.account_status,
        ca.college_id,
        c.college_name,
        c.college_code,
        ca.assigned_at,
        CASE WHEN sa.user_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_super_admin
      FROM public.users u
      JOIN public.roles r ON r.role_id = u.role_id
      LEFT JOIN public.college_admins ca ON ca.user_id = u.user_id
      LEFT JOIN public.colleges c ON c.college_id = ca.college_id
      LEFT JOIN public.super_admins sa ON sa.user_id = u.user_id
      WHERE r.role_name = 'ADMIN' OR sa.user_id IS NOT NULL
      ORDER BY u.last_name ASC, u.first_name ASC
    `);

    return res.json(result.rows);
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to load administrators");
  }
}

/**
 * Super Admin: Appoint/Assign College Admin to a college.
 * Enforces: Exactly 1 College Admin per college, and 1 college per admin.
 */
async function assignCollegeAdmin(req, res) {
  const { college_id, user_id, force = false } = req.body || {};

  const collegeId = Number(college_id);
  const userId = Number(user_id);

  if (!Number.isInteger(collegeId) || collegeId < 1) {
    return res.status(400).json({ error: "Valid college_id is required" });
  }
  if (!Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ error: "Valid user_id is required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Verify user exists and has ADMIN role
    const userRes = await client.query(
      `SELECT u.user_id, u.email, r.role_name, u.account_status
       FROM public.users u
       JOIN public.roles r ON r.role_id = u.role_id
       WHERE u.user_id = $1`,
      [userId]
    );

    if (userRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "User not found" });
    }

    const targetUser = userRes.rows[0];
    if (targetUser.role_name !== "ADMIN") {
      // Elevate to ADMIN role if appointing a regular user to College Admin
      const adminRoleRes = await client.query(`SELECT role_id FROM public.roles WHERE role_name = 'ADMIN'`);
      await client.query(`UPDATE public.users SET role_id = $1 WHERE user_id = $2`, [adminRoleRes.rows[0].role_id, userId]);
    }

    // 2. Verify college exists
    const collegeRes = await client.query(
      `SELECT college_id, college_name, college_code FROM public.colleges WHERE college_id = $1`,
      [collegeId]
    );

    if (collegeRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "College not found" });
    }

    // 3. Check if college already has an assigned admin
    const existingAdminRes = await client.query(
      `SELECT user_id FROM public.college_admins WHERE college_id = $1`,
      [collegeId]
    );

    if (existingAdminRes.rowCount > 0 && existingAdminRes.rows[0].user_id !== userId) {
      if (!force) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          error: "This college already has an assigned College Admin. Provide force=true to reassign.",
          current_admin_user_id: existingAdminRes.rows[0].user_id,
        });
      }
      // Remove old assignment for this college
      await client.query(`DELETE FROM public.college_admins WHERE college_id = $1`, [collegeId]);
    }

    // 4. Remove any existing college assignment for this user (1 college per admin)
    await client.query(`DELETE FROM public.college_admins WHERE user_id = $1`, [userId]);

    // 5. Insert new assignment
    const assignRes = await client.query(
      `INSERT INTO public.college_admins (college_id, user_id, assigned_by)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [collegeId, userId, req.session?.user?.userId || null]
    );

    // 6. Update user_colleges record
    await client.query(
      `INSERT INTO public.user_colleges (user_id, college_id, is_deleted)
       VALUES ($1, $2, FALSE)
       ON CONFLICT (user_id) DO UPDATE
       SET college_id = $2, is_deleted = FALSE`,
      [userId, collegeId]
    );

    // Also attempt direct column update if table owner has granted it
    await client.query(
      `UPDATE public.users SET college_id = $1 WHERE user_id = $2`,
      [collegeId, userId]
    ).catch(() => {});

    await logEntityChange({
      client,
      tableName: "college_admins",
      recordId: `${collegeId}-${userId}`,
      action: "INSERT",
      changedBy: req.session?.user?.userId || null,
      oldData: null,
      newData: { college_id: collegeId, user_id: userId },
      ipAddress: req.ip || null,
    });

    await client.query("COMMIT");

    return res.status(200).json({
      message: "College Admin successfully assigned",
      assignment: assignRes.rows[0],
      college: collegeRes.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return handleErrorResponse(error, res, "Failed to assign College Admin");
  } finally {
    client.release();
  }
}

/**
 * Super Admin: Reassign College Admin to a different college.
 */
async function reassignCollegeAdmin(req, res) {
  const userId = Number(req.params.id);
  const { new_college_id, force = false } = req.body || {};
  const newCollegeId = Number(new_college_id);

  if (!Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ error: "Invalid user ID" });
  }
  if (!Number.isInteger(newCollegeId) || newCollegeId < 1) {
    return res.status(400).json({ error: "Invalid new_college_id" });
  }

  // Delegate to assignCollegeAdmin logic
  req.body = { college_id: newCollegeId, user_id: userId, force };
  return assignCollegeAdmin(req, res);
}

/**
 * Super Admin: Suspend a College Admin.
 * Sets account_status = 'SUSPENDED' and revokes active sessions.
 */
async function suspendCollegeAdmin(req, res) {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ error: "Invalid user ID" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const userRes = await client.query(
      `SELECT user_id, email, account_status FROM public.users WHERE user_id = $1 FOR UPDATE`,
      [userId]
    );

    if (userRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "User not found" });
    }

    const oldData = userRes.rows[0];

    await client.query(
      `UPDATE public.users SET account_status = 'SUSPENDED' WHERE user_id = $1`,
      [userId]
    );

    // Invalidate any active sessions in persistent session store
    await client.query(
      `DELETE FROM public.session WHERE sess::jsonb->'user'->>'userId' = $1`,
      [String(userId)]
    ).catch(() => {});

    await logEntityChange({
      client,
      tableName: "users",
      recordId: userId,
      action: "UPDATE",
      changedBy: req.session?.user?.userId || null,
      oldData,
      newData: { ...oldData, account_status: "SUSPENDED" },
      ipAddress: req.ip || null,
    });

    await client.query("COMMIT");

    return res.json({
      message: "College Admin suspended successfully and active sessions invalidated.",
      user_id: userId,
      account_status: "SUSPENDED",
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return handleErrorResponse(error, res, "Failed to suspend College Admin");
  } finally {
    client.release();
  }
}

/**
 * Super Admin & Audit: Query system-wide entity change history.
 */
async function getAuditHistory(req, res) {
  const { table, action, changedBy, limit, offset } = req.query;

  try {
    const data = await queryChangeLogs({
      tableName: table,
      action,
      changedBy,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
    });

    return res.json(data);
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to query change history");
  }
}

/**
 * Entity-specific change history (e.g. GET /api/history?table=rooms&id=12)
 */
async function getEntityHistoryHandler(req, res) {
  const { table, id } = req.query;

  if (!table || !id) {
    return res.status(400).json({ error: "Both 'table' and 'id' query parameters are required" });
  }

  try {
    const history = await getEntityHistory(table, id);
    return res.json({
      table,
      record_id: id,
      history,
    });
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to load entity history");
  }
}

/**
 * Revert soft-deleted records (e.g. POST /api/history/restore)
 */
async function restoreEntity(req, res) {
  const { table, id } = req.body || {};

  if (!table || !id) {
    return res.status(400).json({ error: "Both 'table' and 'id' are required in request body" });
  }

  const recordId = Number(id);
  if (!Number.isInteger(recordId) || recordId < 1) {
    return res.status(400).json({ error: "Invalid record ID" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (table === "rooms") {
      const roomCheck = await client.query(
        `SELECT r.room_id, rd.is_deleted FROM public.rooms r
         LEFT JOIN public.room_details rd ON rd.room_id = r.room_id
         WHERE r.room_id = $1`,
        [recordId]
      );

      if (roomCheck.rowCount === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Room not found" });
      }

      await client.query(
        `INSERT INTO public.room_details (room_id, is_deleted, deleted_at)
         VALUES ($1, FALSE, NULL)
         ON CONFLICT (room_id) DO UPDATE
         SET is_deleted = FALSE, deleted_at = NULL`,
        [recordId]
      );

      await client.query(
        `UPDATE public.rooms SET is_deleted = FALSE, deleted_at = NULL WHERE room_id = $1`,
        [recordId]
      ).catch(() => {});

      await logEntityChange({
        client,
        tableName: "rooms",
        recordId,
        action: "RESTORE",
        changedBy: req.session?.user?.userId || null,
        oldData: { is_deleted: true },
        newData: { is_deleted: false },
        ipAddress: req.ip || null,
      });
    } else if (table === "users") {
      await client.query(
        `INSERT INTO public.user_colleges (user_id, is_deleted, deleted_at)
         VALUES ($1, FALSE, NULL)
         ON CONFLICT (user_id) DO UPDATE
         SET is_deleted = FALSE, deleted_at = NULL`,
        [recordId]
      );

      await client.query(
        `UPDATE public.users SET account_status = 'ACTIVE' WHERE user_id = $1`,
        [recordId]
      );

      await logEntityChange({
        client,
        tableName: "users",
        recordId,
        action: "RESTORE",
        changedBy: req.session?.user?.userId || null,
        oldData: { is_deleted: true },
        newData: { is_deleted: false, account_status: "ACTIVE" },
        ipAddress: req.ip || null,
      });
    } else {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: `Restoration for table '${table}' is not supported.` });
    }

    await client.query("COMMIT");
    return res.json({
      message: `Successfully restored ${table} record #${recordId}`,
      table,
      record_id: recordId,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return handleErrorResponse(error, res, `Failed to restore ${table} record`);
  } finally {
    client.release();
  }
}

module.exports = {
  getPublicColleges,
  getPublicDepartments,
  getAllColleges,
  createCollege,
  updateCollege,
  createDepartment,
  updateDepartment,
  getCollegeAdmins,
  assignCollegeAdmin,
  reassignCollegeAdmin,
  suspendCollegeAdmin,
  getAuditHistory,
  getEntityHistoryHandler,
  restoreEntity,
};
