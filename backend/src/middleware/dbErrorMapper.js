/**
 * PostgreSQL Error Mapper for RoomReserve
 * Maps common database error codes (unique violations, exclusion conflicts,
 * check constraints, trigger exceptions) to appropriate HTTP response shapes.
 */

function mapDbError(error) {
  if (!error || !error.code) return null;

  switch (error.code) {
    case "23505": // unique_violation
      return {
        status: 409,
        error: error.detail || "A record with these details already exists.",
      };
    case "23P01": // exclusion_violation
      return {
        status: 409,
        error: "The requested time slot or date range conflicts with an existing entry.",
      };
    case "23514": // check_violation
      return {
        status: 400,
        error: error.message || "Validation constraint failed.",
      };
    case "23503": // foreign_key_violation
      return {
        status: 400,
        error: "Referenced resource was not found or is invalid.",
      };
    case "P0001": // raise_exception from custom triggers
      return {
        status: 400,
        error: error.message || "Operation rejected by business rule trigger.",
      };
    default:
      return null;
  }
}

function handleErrorResponse(err, res, defaultMessage = "An unexpected error occurred.") {
  console.error("Database/Operation error:", err);
  const mapped = mapDbError(err);
  if (mapped) {
    return res.status(mapped.status).json({
      error: mapped.error,
      message: mapped.error,
      code: err.code,
    });
  }
  return res.status(500).json({
    error: defaultMessage,
    message: defaultMessage,
  });
}

module.exports = {
  mapDbError,
  handleErrorResponse,
};
