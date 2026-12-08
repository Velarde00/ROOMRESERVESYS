const express = require("express");
const {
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
} = require("../controllers/collegeController");
const { getReservationAnalytics } = require("../controllers/superAdminAnalyticsController");
const { requireSuperAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

// All super admin endpoints are strictly guarded by requireSuperAdmin
router.use(requireSuperAdmin);

// College and Program Governance
router.get("/colleges", getAllColleges);
router.post("/colleges", createCollege);
router.patch("/colleges/:id", updateCollege);
router.post("/colleges/:id/departments", createDepartment);
router.patch("/departments/:id", updateDepartment);

// College Admin Appointments and Lifecycle
router.get("/admins", getCollegeAdmins);
router.post("/admins", assignCollegeAdmin);
router.patch("/admins/:id/reassign", reassignCollegeAdmin);
router.patch("/admins/:id/suspend", suspendCollegeAdmin);

// System-wide Change Data Capture History
router.get("/audit/history", getAuditHistory);
router.get("/analytics/reservations", getReservationAnalytics);

module.exports = router;
