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

const requireAdmin = requireRole("ADMIN");
const requireStudentOrFaculty = requireRole("STUDENT", "FACULTY");

module.exports = {
  requireAuth,
  requireRole,
  requireAdmin,
  requireStudentOrFaculty,
};
