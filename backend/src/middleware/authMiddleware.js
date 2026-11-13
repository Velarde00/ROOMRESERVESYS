/**
 * Shared Authentication and Authorization Middleware for RoomReserve
 */

function requireAuth(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({
      error: "Authentication required.",
      message: "Authentication required.",
    });
  }
  next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.session?.user) {
      return res.status(401).json({
        error: "Authentication required.",
        message: "Authentication required.",
      });
    }

    const userRole = req.session.user.role;
    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({
        error: `Access denied. Requires one of: ${allowedRoles.join(", ")}`,
        message: "Access denied.",
      });
    }

    next();
  };
}

// Administrators (both College Admin and Super Admin)
const requireAdmin = requireRole("ADMIN", "SUPER_ADMIN");
const requireCollegeAdmin = requireRole("ADMIN", "SUPER_ADMIN");
const requireSuperAdmin = requireRole("SUPER_ADMIN");
const requireStudentOrFaculty = requireRole("STUDENT", "FACULTY");

module.exports = {
  requireAuth,
  requireRole,
  requireAdmin,
  requireCollegeAdmin,
  requireSuperAdmin,
  requireStudentOrFaculty,
};
