const express = require("express");
const {
  getSemesters,
  getSemesterById,
  createSemester,
  updateSemester,
  setCurrentSemester,
  archiveSemester,
} = require("../controllers/semesterController");
const { requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", getSemesters);
router.get("/:id", getSemesterById);
router.post("/", requireAdmin, createSemester);
router.patch("/:id", requireAdmin, updateSemester);
router.post("/:id/set-current", requireAdmin, setCurrentSemester);
router.post("/:id/archive", requireAdmin, archiveSemester);

module.exports = router;
