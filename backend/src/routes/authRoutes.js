
const express = require("express");

const {
    register,
    resendVerification,
    login,
    verifyEmail,
    getMe,
    logout,
    forgotPassword,
    resetPassword,
} = require("../controllers/authController");

const router = express.Router();

router.post("/register", register);
router.post("/resend-verification", resendVerification);
router.post("/login", login);
router.get("/verify-email", verifyEmail);
router.get("/me", getMe);
router.post("/logout", logout);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);

module.exports = router;
