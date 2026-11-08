/**
 * RoomReserve API End-to-End Integration Test Suite
 * Tests all Express endpoints, security middleware, authorization guards,
 * password reset, semester administration, profile management, and database tables.
 */

const path = require("path");
const http = require("http");

require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
});

const pool = require("../db");
const app = require("../server");

async function runApiTests() {
  console.log("\n=======================================================");
  console.log("             ROOMRESERVE API TEST SUITE               ");
  console.log("=======================================================\n");

  let passes = 0;
  let fails = 0;

  function assert(name, condition, details = "") {
    if (condition) {
      passes++;
      console.log(`  [PASS] ${name}`);
    } else {
      fails++;
      console.log(`  [FAIL] ${name} ${details ? "- " + details : ""}`);
    }
  }

  // Use the port from environment or fallback to 5000
  const port = process.env.PORT || 5000;
  const baseUrl = `http://localhost:${port}`;

  try {
    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/health`);
    const healthData = await healthRes.json();
    assert(
      "GET /health returns 200 and database connected",
      healthRes.status === 200 && healthData.database === "connected" && healthData.status === "healthy"
    );

    // 2. Auth - unauthenticated /me
    const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
    assert("GET /api/auth/me without session returns 401", unauthMe.status === 401);

    // 3. Auth - invalid registration email
    const badReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "not-an-email",
        password: "short",
        role: "STUDENT",
        first_name: "Test",
        last_name: "User",
      }),
    });
    assert("POST /api/auth/register with invalid data returns 400", badReg.status === 400);

    // 4. Auth - invalid login credentials
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "nonexistent_test_account@example.com",
        password: "wrongpassword",
      }),
    });
    assert("POST /api/auth/login with wrong credentials returns 401", badLogin.status === 401);

    // 5. Auth - forgot password for unknown email (must return 200 for security)
    const fpUnknown = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "unknown@example.com" }),
    });
    assert("POST /api/auth/forgot-password for unknown email returns 200", fpUnknown.status === 200);

    // 6. Auth - forgot password for existing user records token in DB
    const existingUser = await pool.query("SELECT user_id, email FROM public.users LIMIT 1");
    if (existingUser.rows.length > 0) {
      const u = existingUser.rows[0];
      const fpKnown = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: u.email }),
      });
      assert("POST /api/auth/forgot-password for existing user returns 200", fpKnown.status === 200);

      const tokenCheck = await pool.query(
        "SELECT reset_id FROM public.password_resets WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1",
        [u.user_id]
      );
      assert("Password reset token persisted in password_resets table", tokenCheck.rows.length > 0);

      // Clean up token
      if (tokenCheck.rows.length > 0) {
        await pool.query("DELETE FROM public.password_resets WHERE reset_id = $1", [tokenCheck.rows[0].reset_id]);
      }
    }

    // 7. Auth - reset password with invalid token
    const badReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "invalid-token-xyz", newPassword: "ValidPassword123" }),
    });
    assert("POST /api/auth/reset-password with invalid token returns 400", badReset.status === 400);

    // 8. User Profile - unauthenticated
    const unauthProfile = await fetch(`${baseUrl}/api/users/me`);
    assert("GET /api/users/me without session returns 401", unauthProfile.status === 401);

    const unauthPatchProfile = await fetch(`${baseUrl}/api/users/me`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: "NewName" }),
    });
    assert("PATCH /api/users/me without session returns 401", unauthPatchProfile.status === 401);

    const unauthChangePw = await fetch(`${baseUrl}/api/users/me/change-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: "foo", newPassword: "bar" }),
    });
    assert("POST /api/users/me/change-password without session returns 401", unauthChangePw.status === 401);

    // 9. Semesters API - public GET
    const semestersRes = await fetch(`${baseUrl}/api/semesters`);
    const semestersData = await semestersRes.json();
    assert(
      "GET /api/semesters returns 200 and semesters array",
      semestersRes.status === 200 && Array.isArray(semestersData.semesters)
    );

    const curSemRes = await fetch(`${baseUrl}/api/semesters?current=true`);
    const curSemData = await curSemRes.json();
    assert(
      "GET /api/semesters?current=true returns 200 and current semester object",
      curSemRes.status === 200 && (curSemData.semester_id !== undefined || curSemRes.status === 404)
    );

    // 10. Semesters API - unauthorized creation
    const unauthCreateSem = await fetch(`${baseUrl}/api/semesters`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        academicYear: "2026-2027",
        semesterName: "1ST SEMESTER",
        startDate: "2026-08-01",
        endDate: "2026-12-15",
      }),
    });
    assert("POST /api/semesters without admin session returns 401", unauthCreateSem.status === 401);

    // 11. Rooms API - public listing
    const roomsRes = await fetch(`${baseUrl}/api/rooms`);
    const roomsData = await roomsRes.json();
    assert("GET /api/rooms returns 200 and an array", roomsRes.status === 200 && Array.isArray(roomsData));

    // 12. Rooms API - unauthorized creation
    const unauthCreateRoom = await fetch(`${baseUrl}/api/rooms`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_name: "Unauthorized Room",
        room_type: "LECTURE",
        capacity: 40,
        location: "Building A",
      }),
    });
    assert("POST /api/rooms without admin session returns 401", unauthCreateRoom.status === 401);

    // 13. Reservations API - public availability check
    const today = new Date().toISOString().slice(0, 10);
    const availRes = await fetch(`${baseUrl}/api/reservations/availability?date=${today}`);
    const availData = await availRes.json();
    assert(
      "GET /api/reservations/availability returns 200 and an array",
      availRes.status === 200 && Array.isArray(availData)
    );

    // 14. Reservations API - unauthorized access
    const unauthReservations = await fetch(`${baseUrl}/api/reservations`);
    assert("GET /api/reservations without session returns 401", unauthReservations.status === 401);

    const unauthCreateRes = await fetch(`${baseUrl}/api/reservations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_id: 1,
        reservation_date: today,
        start_time: "09:00",
        end_time: "10:00",
        purpose: "Unauthorized",
        attendee_count: 5,
      }),
    });
    assert("POST /api/reservations without session returns 401", unauthCreateRes.status === 401);

    const unauthHist = await fetch(`${baseUrl}/api/reservations/1/history`);
    assert("GET /api/reservations/:id/history without session returns 401", unauthHist.status === 401);

    // 15. Institutional Verifications & Documents - unauthorized
    const unauthVerif = await fetch(`${baseUrl}/api/institutional-verifications`);
    assert("GET /api/institutional-verifications without admin session returns 401", unauthVerif.status === 401);

    const unauthDocs = await fetch(`${baseUrl}/api/institutional-verifications/1/documents`);
    assert("GET /api/institutional-verifications/:id/documents without session returns 401", unauthDocs.status === 401);

    // 16. Notifications - unauthorized
    const unauthNotifs = await fetch(`${baseUrl}/api/notifications`);
    assert("GET /api/notifications without session returns 401", unauthNotifs.status === 401);

    const unauthMarkRead = await fetch(`${baseUrl}/api/notifications/read`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    assert("POST /api/notifications/read without session returns 401", unauthMarkRead.status === 401);

    // 17. Reservation Reports / Summary - unauthorized
    const unauthReports = await fetch(`${baseUrl}/api/reservations/reports/summary`);
    assert("GET /api/reservations/reports/summary without admin session returns 401", unauthReports.status === 401);

    // 18. Room Blackouts
    const roomBlackouts = await fetch(`${baseUrl}/api/rooms/1/blackouts`);
    const blackoutsData = await roomBlackouts.json();
    assert(
      "GET /api/rooms/:id/blackouts returns 200 and blackouts array",
      roomBlackouts.status === 200 && Array.isArray(blackoutsData.blackouts)
    );

    const unauthCreateBlackout = await fetch(`${baseUrl}/api/rooms/1/blackouts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        start_date: today,
        end_date: today,
        reason: "Maintenance",
      }),
    });
    assert("POST /api/rooms/:id/blackouts without admin session returns 401", unauthCreateBlackout.status === 401);

    // 19. Document Deletion - unauthorized
    const unauthDelDoc = await fetch(`${baseUrl}/api/institutional-verifications/1/documents/1`, {
      method: "DELETE",
    });
    assert("DELETE /api/institutional-verifications/:id/documents/:docId without session returns 401", unauthDelDoc.status === 401);

    // 20. Semester Archive - unauthorized
    const unauthArchive = await fetch(`${baseUrl}/api/semesters/1/archive`, {
      method: "POST",
    });
    assert("POST /api/semesters/:id/archive without admin session returns 401", unauthArchive.status === 401);

    // 21. Database Tables checks
    const sessCount = await pool.query("SELECT COUNT(*) FROM public.session");
    assert("Persistent PostgreSQL session table is accessible and ready", sessCount.rowCount > 0);

    const auditCount = await pool.query("SELECT COUNT(*) FROM public.reservation_status_history");
    assert("Reservation audit history table is accessible and ready", auditCount.rowCount > 0);

    const adminAuditCount = await pool.query("SELECT COUNT(*) FROM public.admin_audit_logs");
    assert("Admin audit logs table is accessible and ready", adminAuditCount.rowCount > 0);

    const blackoutCount = await pool.query("SELECT COUNT(*) FROM public.room_blackouts");
    assert("Room blackouts table is accessible and ready", blackoutCount.rowCount > 0);

    const semesterArchiveCount = await pool.query("SELECT COUNT(*) FROM public.semester_archives");
    assert("Semester archives table is accessible and ready", semesterArchiveCount.rowCount > 0);

  } catch (error) {
    console.error("Test execution failed with error:", error);
    fails++;
  }

  console.log("\n-------------------------------------------------------");
  console.log(`API TEST SUMMARY: ${passes} Passed | ${fails} Failed`);
  console.log("-------------------------------------------------------\n");

  if (fails > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  runApiTests().then(() => {
    process.exit(0);
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = runApiTests;
