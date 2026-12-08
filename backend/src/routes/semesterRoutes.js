const express = require("express");
const {
  getSemesters,
  getSemesterById,
  createSemester,
  updateSemester,
  setCurrentSemester,
  archiveSemester,
} = require("../controllers/semesterController");
const { requireSuperAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", getSemesters);
router.get("/:id", getSemesterById);
router.post("/", requireSuperAdmin, createSemester);
router.patch("/:id", requireSuperAdmin, updateSemester);
router.post("/:id/set-current", requireSuperAdmin, setCurrentSemester);
router.post("/:id/archive", requireSuperAdmin, archiveSemester);

module.exports = router;
