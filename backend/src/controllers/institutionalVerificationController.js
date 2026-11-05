const pool = require("../../db");

function requireAdmin(req, res) {
  if (!req.session?.user || req.session.user.role !== "ADMIN") {
    res.status(403).json({ message: "Admin access required." });
    return false;
  }

  return true;
}

async function getInstitutionalVerifications(req, res) {
  if (!requireAdmin(req, res)) return;

  const status = req.query.status;
  const allowedStatuses = ["PENDING", "APPROVED", "REJECTED"];

  if (status !== undefined && !allowedStatuses.includes(status)) {
    return res.status(400).json({ message: "Invalid verification status." });
  }

  try {
    const values = [];
    const conditions = [];

    if (status) {
      values.push(status);
      conditions.push(`iv.status = $${values.length}`);
    }

    const result = await pool.query(
      `SELECT
         iv.verification_id,
         iv.user_id,
         iv.semester_id,
         s.academic_year,
         s.semester_name,
         iv.verification_type,
         iv.status,
         iv.submitted_at,
         iv.reviewed_by,
         iv.reviewed_at,
         iv.remarks,
         u.first_name,
         u.middle_name,
         u.last_name,
         u.email,
         u.school_id
       FROM public.institutional_verifications iv
       JOIN public.users u ON u.user_id = iv.user_id
       JOIN public.semesters s ON s.semester_id = iv.semester_id
       ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
       ORDER BY iv.submitted_at ASC, iv.verification_id ASC`,
      values,
    );

    return res.json({ verifications: result.rows });
  } catch (error) {
    console.error("Get institutional verifications error:", error);
    return res.status(500).json({
      message: "Failed to load institutional verifications.",
    });
  }
}

async function reviewInstitutionalVerification(req, res) {
  if (!requireAdmin(req, res)) return;

  const verificationId = Number(req.params.id);
  const { status, remarks } = req.body || {};

  if (!Number.isInteger(verificationId) || verificationId < 1) {
    return res.status(400).json({ message: "Invalid verification ID." });
  }

  if (!["APPROVED", "REJECTED"].includes(status)) {
    return res.status(400).json({
      message: "Review status must be APPROVED or REJECTED.",
    });
  }

  if (
    remarks !== undefined &&
    remarks !== null &&
    typeof remarks !== "string"
  ) {
    return res.status(400).json({ message: "Remarks must be a string." });
  }

  try {
    const result = await pool.query(
      `UPDATE public.institutional_verifications
       SET status = $1,
           reviewed_by = $2,
           reviewed_at = CURRENT_TIMESTAMP,
           remarks = $3
       WHERE verification_id = $4
         AND status = 'PENDING'
       RETURNING verification_id, user_id, verification_type, status,
                 reviewed_by, reviewed_at, remarks`,
      [
        status,
        req.session.user.userId,
        remarks?.trim() || null,
        verificationId,
      ],
    );

    if (!result.rowCount) {
      return res.status(404).json({
        message: "Pending institutional verification not found.",
      });
    }

    return res.json({
      message: `Institutional verification ${status.toLowerCase()}.`,
      verification: result.rows[0],
    });
  } catch (error) {
    console.error("Review institutional verification error:", error);
    return res.status(500).json({
      message: "Failed to review institutional verification.",
    });
  }
}

module.exports = {
  getInstitutionalVerifications,
  reviewInstitutionalVerification,
};
