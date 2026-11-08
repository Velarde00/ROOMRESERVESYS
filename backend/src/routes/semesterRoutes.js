const express = require("express");
const {
  getSemesters,
  getSemesterById,
  createSemester,
  updateSemester,
  setCurrentSemester,
  archiveSemester,
} = require("../controllers/semesterController");

const router = express.Router();

router.get("/", getSemesters);
router.get("/:id", getSemesterById);
router.post("/", createSemester);
router.patch("/:id", updateSemester);
router.post("/:id/set-current", setCurrentSemester);
router.post("/:id/archive", archiveSemester);

module.exports = router;
