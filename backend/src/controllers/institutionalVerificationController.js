const pool = require("../../db");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const multer = require("multer");
const { handleErrorResponse } = require("../middleware/dbErrorMapper");

const UPLOADS_DIR = path.resolve(__dirname, "../../uploads/verification_documents");
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function validateMagicBytes(filePath, expectedMime) {
  try {
    const buffer = Buffer.alloc(16);
    const fd = fs.openSync(filePath, "r");
    fs.readSync(fd, buffer, 0, 16, 0);
    fs.closeSync(fd);

    if (expectedMime === "application/pdf") {
      return buffer.toString("utf8", 0, 5) === "%PDF-";
    }
    if (expectedMime === "image/png") {
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    }
    if (expectedMime === "image/jpeg") {
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (expectedMime === "image/webp") {
      return buffer.toString("utf8", 0, 4) === "RIFF" && buffer.toString("utf8", 8, 12) === "WEBP";
    }
    return false;
  } catch (err) {
    console.error("Magic byte validation error:", err);
    return false;
  }
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${crypto.randomUUID()}${ext}`;
    cb(null, safeName);
  },
});

const uploadMiddleware = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
    ];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF, JPEG, PNG, and WebP files are allowed."));
    }
  },
});

async function ensureUserInstitutionalVerification(clientOrPool, userId, roleName) {
  const semRes = await clientOrPool.query(
    `SELECT semester_id, academic_year, semester_name FROM public.semesters WHERE is_current = TRUE LIMIT 1`
  );
  if (semRes.rowCount === 0) {
    return null;
  }
  const currentSemester = semRes.rows[0];
  const normalizedRole = (roleName || "STUDENT").toUpperCase();

  const existing = await clientOrPool.query(
    `SELECT iv.verification_id, iv.user_id, iv.semester_id, iv.verification_type, iv.status, iv.submitted_at, iv.remarks
     FROM public.institutional_verifications iv
     WHERE iv.user_id = $1 AND iv.semester_id = $2
     ORDER BY iv.submitted_at DESC, iv.verification_id DESC
     LIMIT 1`,
    [userId, currentSemester.semester_id]
  );

  if (existing.rowCount > 0) {
    return { ...existing.rows[0], ...currentSemester };
  }

  const insertRes = await clientOrPool.query(
    `INSERT INTO public.institutional_verifications
       (user_id, semester_id, verification_type, status)
     VALUES ($1, $2, $3, 'PENDING')
     RETURNING verification_id, user_id, semester_id, verification_type, status, submitted_at, remarks`,
    [userId, currentSemester.semester_id, normalizedRole]
  );
  const newVerif = insertRes.rows[0];

  const ucRes = await clientOrPool.query(
    `SELECT college_id FROM public.user_colleges WHERE user_id = $1`,
    [userId]
  );
  const collegeId = ucRes.rows[0]?.college_id;
  if (collegeId) {
    await clientOrPool.query(
      `INSERT INTO public.institutional_verification_colleges (verification_id, college_id)
       VALUES ($1, $2)
       ON CONFLICT (verification_id) DO UPDATE SET college_id = $2`,
      [newVerif.verification_id, collegeId]
    ).catch(() => {});
  }

  return { ...newVerif, ...currentSemester };
}

function requireAdmin(req, res) {
  if (!req.session?.user || !["ADMIN", "SUPER_ADMIN"].includes(req.session.user.role)) {
    res.status(403).json({ message: "Admin access required." });
    return false;
  }

  return true;
}

async function getCurrentUserVerification(req, res) {
  const user = req.session?.user;
  if (!user) {
    return res.status(401).json({ message: "Authentication required." });
  }

  const sessionUserId = user.userId || user.user_id || user.id;
  try {
    const verif = await ensureUserInstitutionalVerification(pool, sessionUserId, user.role);
    if (!verif) {
      return res.status(404).json({ message: "No active semester configured for verification." });
    }

    const docsRes = await pool.query(
      `SELECT document_id, verification_id, file_name, mime_type, uploaded_at
       FROM public.verification_documents
       WHERE verification_id = $1
       ORDER BY uploaded_at ASC`,
      [verif.verification_id]
    );

    return res.json({
      verification: {
        ...verif,
        verification_id: verif.verification_id,
        verificationId: verif.verification_id,
        documents: docsRes.rows,
      },
      documents: docsRes.rows,
    });
  } catch (err) {
    console.error("Get current user verification error:", err);
    return res.status(500).json({ message: "Failed to load user verification." });
  }
}

async function getInstitutionalVerifications(req, res) {
  const user = req.session?.user;
  if (!user) {
    return res.status(401).json({ message: "Authentication required." });
  }

  const sessionUserId = user.userId || user.user_id || user.id;

  // Non-admin users (students/faculty) fetch their own institutional verification record
  if (!["ADMIN", "SUPER_ADMIN"].includes(user.role)) {
    try {
      const verif = await ensureUserInstitutionalVerification(pool, sessionUserId, user.role);
      if (!verif) {
        return res.status(404).json({ message: "No active semester configured for verification." });
      }

      const docsRes = await pool.query(
        `SELECT document_id, verification_id, file_name, mime_type, uploaded_at
         FROM public.verification_documents
         WHERE verification_id = $1
         ORDER BY uploaded_at ASC`,
        [verif.verification_id]
      );

      const verificationData = {
        ...verif,
        verification_id: verif.verification_id,
        verificationId: verif.verification_id,
        status: verif.status,
        documents: docsRes.rows,
      };

      return res.json({
        verification: verificationData,
        documents: docsRes.rows,
        verifications: [verificationData],
      });
    } catch (err) {
      console.error("Error retrieving student institutional verification:", err);
      return res.status(500).json({ message: "Failed to load verification status." });
    }
  }

  const status = req.query.status;
  const collegeIdQuery = req.query.college_id;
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

    // Scoping: College Admin sees only their assigned college's verifications
    if (req.session.user.role === "ADMIN") {
      let adminCollegeId = req.session.user.collegeId;
      if (adminCollegeId === undefined) {
        const caRes = await pool.query(
          `SELECT college_id FROM public.college_admins WHERE user_id = $1`,
          [req.session.user.userId]
        );
        adminCollegeId = caRes.rows[0]?.college_id || null;
        req.session.user.collegeId = adminCollegeId;
      }

      if (adminCollegeId) {
        values.push(adminCollegeId);
        conditions.push(`COALESCE(ivc.college_id, uc.college_id) = $${values.length}`);
      }
    } else if (req.session.user.role === "SUPER_ADMIN" && collegeIdQuery) {
      const parsedCollegeId = Number(collegeIdQuery);
      if (Number.isInteger(parsedCollegeId) && parsedCollegeId > 0) {
        values.push(parsedCollegeId);
        conditions.push(`COALESCE(ivc.college_id, uc.college_id) = $${values.length}`);
      }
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
         u.school_id,
         COALESCE(ivc.college_id, uc.college_id) AS college_id,
         c.college_name,
         c.college_code,
         d.department_name,
         d.program_code
       FROM public.institutional_verifications iv
       JOIN public.users u ON u.user_id = iv.user_id
       JOIN public.semesters s ON s.semester_id = iv.semester_id
       LEFT JOIN public.institutional_verification_colleges ivc ON ivc.verification_id = iv.verification_id
       LEFT JOIN public.user_colleges uc ON uc.user_id = iv.user_id
       LEFT JOIN public.colleges c ON c.college_id = COALESCE(ivc.college_id, uc.college_id)
       LEFT JOIN public.departments d ON d.department_id = uc.department_id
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

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Scoping check for College Admin
    if (req.session.user.role === "ADMIN") {
      const scopeCheck = await client.query(
        `SELECT COALESCE(ivc.college_id, uc.college_id) AS college_id
         FROM public.institutional_verifications iv
         LEFT JOIN public.institutional_verification_colleges ivc ON ivc.verification_id = iv.verification_id
         LEFT JOIN public.user_colleges uc ON uc.user_id = iv.user_id
         WHERE iv.verification_id = $1`,
        [verificationId]
      );

      const targetCollegeId = scopeCheck.rows[0]?.college_id;
      if (
        targetCollegeId !== null &&
        targetCollegeId !== undefined &&
        targetCollegeId !== req.session.user.collegeId
      ) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          message: "You are only authorized to review verification requests for your assigned college.",
        });
      }
    }

    const result = await client.query(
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
      await client.query("ROLLBACK");
      return res.status(404).json({
        message: "Pending institutional verification not found.",
      });
    }

    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address, user_agent)
       VALUES ($1, $2, 'INSTITUTIONAL_VERIFICATION', $3, $4, $5, $6)`,
      [
        req.session.user.userId,
        status === "APPROVED" ? "VERIFICATION_APPROVE" : "VERIFICATION_REJECT",
        String(verificationId),
        JSON.stringify({
          status,
          remarks: remarks?.trim() || null,
          target_user_id: result.rows[0].user_id,
        }),
        req.ip || null,
        req.headers["user-agent"] || null,
      ]
    );

    await client.query("COMMIT");

    return res.json({
      message: `Institutional verification ${status.toLowerCase()}.`,
      verification: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Review institutional verification error:", error);
    return res.status(500).json({
      message: "Failed to review institutional verification.",
    });
  } finally {
    client.release();
  }
}

// UPLOAD DOCUMENT
async function uploadVerificationDocument(req, res) {
  const user = req.session?.user;
  if (!user) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(401).json({ message: "Authentication required." });
  }

  const sessionUserId = user.userId || user.user_id || user.id;

  if (!req.file) {
    return res.status(400).json({ message: "No document file was uploaded." });
  }

  const paramId = req.params.id;
  let verificationId = null;

  try {
    let verification = null;

    if (paramId === "current" || paramId === "me") {
      verification = await ensureUserInstitutionalVerification(pool, sessionUserId, user.role);
      if (verification) {
        verificationId = verification.verification_id;
      }
    } else {
      const parsedId = Number(paramId);
      if (!Number.isInteger(parsedId) || parsedId < 1) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(400).json({ message: "Invalid verification ID." });
      }

      // First check if parsedId is an existing verification_id
      const verifRes = await pool.query(
        `SELECT verification_id, user_id, status
         FROM public.institutional_verifications
         WHERE verification_id = $1`,
        [parsedId]
      );

      if (verifRes.rowCount > 0) {
        verification = verifRes.rows[0];
        verificationId = verification.verification_id;
      } else if (Number(parsedId) === Number(sessionUserId)) {
        // Fallback: If frontend sent student's user_id, resolve their active verification
        verification = await ensureUserInstitutionalVerification(pool, sessionUserId, user.role);
        if (verification) {
          verificationId = verification.verification_id;
        }
      }
    }

    if (!verification) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(404).json({ message: "Institutional verification not found." });
    }

    // Only Admin/Super Admin or the applicant may upload (CRITICAL: OWNERSHIP CHECK PRESERVED)
    if (!["ADMIN", "SUPER_ADMIN"].includes(user.role) && Number(verification.user_id) !== Number(sessionUserId)) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(403).json({ message: "You are not authorized to upload documents for this verification." });
    }

    // Check verification status:
    // If APPROVED, block further uploads
    if (verification.status === "APPROVED") {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        message: "Cannot upload documents because verification status is already APPROVED.",
      });
    }

    // If REJECTED, student is allowed to re-upload and status transitions back to PENDING for re-review
    if (verification.status === "REJECTED") {
      await pool.query(
        `UPDATE public.institutional_verifications
         SET status = 'PENDING',
             submitted_at = CURRENT_TIMESTAMP,
             reviewed_by = NULL,
             reviewed_at = NULL
         WHERE verification_id = $1`,
        [verificationId]
      );
      verification.status = "PENDING";
    }

    // Limit maximum documents per verification
    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS count FROM public.verification_documents WHERE verification_id = $1`,
      [verificationId]
    );
    if (countRes.rows[0].count >= 5) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        message: "Maximum document limit reached (5 documents per verification).",
      });
    }

    // Inspect file content magic bytes to prevent forged MIME types
    const validMagic = validateMagicBytes(req.file.path, req.file.mimetype);
    if (!validMagic) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        message: "Invalid file content. File header does not match declared type.",
      });
    }

    // Read file bytes so they persist in PostgreSQL across ephemeral container restarts (e.g. Render)
    const fileBuffer = fs.readFileSync(req.file.path);

    const docResult = await pool.query(
      `INSERT INTO public.verification_documents
         (verification_id, file_name, file_path, mime_type)
       VALUES ($1, $2, $3, $4)
       RETURNING document_id, verification_id, file_name, mime_type, uploaded_at`,
      [
        verificationId,
        req.file.originalname.slice(0, 255),
        req.file.path,
        req.file.mimetype,
      ]
    );

    await pool.query(
      `INSERT INTO public.verification_document_blobs (document_id, file_data)
       VALUES ($1, $2)
       ON CONFLICT (document_id) DO UPDATE SET file_data = EXCLUDED.file_data`,
      [docResult.rows[0].document_id, fileBuffer]
    );

    // Tag verification with student's college for automatic routing
    const studentCollegeRes = await pool.query(
      `SELECT college_id FROM public.user_colleges WHERE user_id = $1`,
      [verification.user_id]
    );
    const studentCollegeId = studentCollegeRes.rows[0]?.college_id;
    if (studentCollegeId) {
      await pool.query(
        `INSERT INTO public.institutional_verification_colleges (verification_id, college_id)
         VALUES ($1, $2)
         ON CONFLICT (verification_id) DO UPDATE SET college_id = $2`,
        [verificationId, studentCollegeId]
      );
    }

    await pool.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address)
       VALUES ($1, 'DOCUMENT_UPLOAD', 'VERIFICATION_DOCUMENT', $2, $3, $4)`,
      [
        sessionUserId,
        String(docResult.rows[0].document_id),
        JSON.stringify({
          verification_id: verificationId,
          file_name: req.file.originalname,
          size: req.file.size,
        }),
        req.ip || null,
      ]
    );

    // Refresh session verification cache
    req.session.user.verificationId = verificationId;
    req.session.user.verificationStatus = "PENDING";

    return res.status(201).json({
      message: "Verification document uploaded successfully.",
      document: docResult.rows[0],
      verification_id: verificationId,
    });
  } catch (error) {
    if (req.file) {
      fs.unlink(req.file.path, () => {});
    }
    console.error("Upload verification document error:", error);
    return res.status(500).json({ message: "Failed to upload document." });
  }
}

// GET DOCUMENTS FOR A VERIFICATION
async function getVerificationDocuments(req, res) {
  const user = req.session?.user;
  if (!user) {
    return res.status(401).json({ message: "Authentication required." });
  }
  const sessionUserId = user.userId || user.user_id || user.id;

  const verificationId = Number(req.params.id);
  if (!Number.isInteger(verificationId) || verificationId < 1) {
    return res.status(400).json({ message: "Invalid verification ID." });
  }

  try {
    const verifRes = await pool.query(
      `SELECT verification_id, user_id FROM public.institutional_verifications WHERE verification_id = $1`,
      [verificationId]
    );

    if (verifRes.rowCount === 0) {
      return res.status(404).json({ message: "Institutional verification not found." });
    }

    if (!["ADMIN", "SUPER_ADMIN"].includes(user.role) && Number(verifRes.rows[0].user_id) !== Number(sessionUserId)) {
      return res.status(403).json({ message: "You are not authorized to view these documents." });
    }

    const docs = await pool.query(
      `SELECT document_id, verification_id, file_name, mime_type, uploaded_at
       FROM public.verification_documents
       WHERE verification_id = $1
       ORDER BY uploaded_at ASC`,
      [verificationId]
    );

    return res.json({ documents: docs.rows });
  } catch (error) {
    console.error("Get verification documents error:", error);
    return res.status(500).json({ message: "Failed to load verification documents." });
  }
}

// DOWNLOAD DOCUMENT
async function downloadVerificationDocument(req, res) {
  const user = req.session?.user;
  if (!user) {
    return res.status(401).json({ message: "Authentication required." });
  }
  const sessionUserId = user.userId || user.user_id || user.id;

  const documentId = Number(req.params.documentId);
  if (!Number.isInteger(documentId) || documentId < 1) {
    return res.status(400).json({ message: "Invalid document ID." });
  }

  try {
    const docRes = await pool.query(
      `SELECT vd.document_id, vd.file_name, vd.file_path, vd.mime_type, iv.user_id, vdb.file_data
       FROM public.verification_documents vd
       JOIN public.institutional_verifications iv ON iv.verification_id = vd.verification_id
       LEFT JOIN public.verification_document_blobs vdb ON vdb.document_id = vd.document_id
       WHERE vd.document_id = $1`,
      [documentId]
    );

    if (docRes.rowCount === 0) {
      return res.status(404).json({ message: "Document not found." });
    }

    const doc = docRes.rows[0];

    if (!["ADMIN", "SUPER_ADMIN"].includes(user.role) && Number(doc.user_id) !== Number(sessionUserId)) {
      return res.status(403).json({ message: "You are not authorized to download this document." });
    }

    const hasDbBlob = Buffer.isBuffer(doc.file_data) && doc.file_data.length > 0;
    let resolvedPath = null;

    if (!hasDbBlob) {
      resolvedPath = path.resolve(doc.file_path);
      const uploadsDir = path.resolve(__dirname, "../../uploads");
      if (!resolvedPath.startsWith(uploadsDir)) {
        return res.status(403).json({ message: "Access to document path denied." });
      }

      if (!fs.existsSync(resolvedPath)) {
        return res.status(404).json({ message: "Document file not found on disk." });
      }
    }

    // Record document download audit log
    await pool.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address)
       VALUES ($1, 'DOCUMENT_DOWNLOAD', 'VERIFICATION_DOCUMENT', $2, $3, $4)`,
      [
        sessionUserId,
        String(documentId),
        JSON.stringify({ file_name: doc.file_name }),
        req.ip || null,
      ]
    ).catch((err) => console.error("Audit error on document download:", err.message));

    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(doc.file_name)}"`);
    res.setHeader("Content-Type", doc.mime_type);
    if (hasDbBlob) {
      return res.send(doc.file_data);
    }
    return res.sendFile(resolvedPath);
  } catch (error) {
    console.error("Download verification document error:", error);
    return res.status(500).json({ message: "Failed to download document." });
  }
}

// DELETE DOCUMENT
async function deleteVerificationDocument(req, res) {
  const user = req.session?.user;
  if (!user) {
    return res.status(401).json({ message: "Authentication required." });
  }
  const sessionUserId = user.userId || user.user_id || user.id;

  const documentId = Number(req.params.documentId);
  if (!Number.isInteger(documentId) || documentId < 1) {
    return res.status(400).json({ message: "Invalid document ID." });
  }

  try {
    const docRes = await pool.query(
      `SELECT vd.document_id, vd.verification_id, vd.file_name, vd.file_path, iv.user_id, iv.status
       FROM public.verification_documents vd
       JOIN public.institutional_verifications iv ON iv.verification_id = vd.verification_id
       WHERE vd.document_id = $1`,
      [documentId]
    );

    if (docRes.rowCount === 0) {
      return res.status(404).json({ message: "Document not found." });
    }

    const doc = docRes.rows[0];

    if (!["ADMIN", "SUPER_ADMIN"].includes(user.role) && Number(doc.user_id) !== Number(sessionUserId)) {
      return res.status(403).json({ message: "You are not authorized to delete this document." });
    }

    if (!["ADMIN", "SUPER_ADMIN"].includes(user.role) && doc.status !== "PENDING") {
      return res.status(400).json({
        message: "Cannot delete documents after verification has been processed.",
      });
    }

    await pool.query("DELETE FROM public.verification_documents WHERE document_id = $1", [documentId]);

    if (doc.file_path && fs.existsSync(doc.file_path)) {
      fs.unlink(doc.file_path, (err) => {
        if (err) console.error("Error unlinking deleted document:", err.message);
      });
    }

    await pool.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address)
       VALUES ($1, 'DOCUMENT_DELETE', 'VERIFICATION_DOCUMENT', $2, $3, $4)`,
      [
        sessionUserId,
        String(documentId),
        JSON.stringify({
          verification_id: doc.verification_id,
          file_name: doc.file_name,
        }),
        req.ip || null,
      ]
    );

    return res.json({ message: "Verification document deleted successfully." });
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to delete document.");
  }
}

module.exports = {
  ensureUserInstitutionalVerification,
  getCurrentUserVerification,
  getInstitutionalVerifications,
  reviewInstitutionalVerification,
  uploadMiddleware,
  uploadVerificationDocument,
  getVerificationDocuments,
  downloadVerificationDocument,
  deleteVerificationDocument,
};
