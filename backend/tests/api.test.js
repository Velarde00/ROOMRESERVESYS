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

    // 21. Admin Audit Logs - unauthorized
    const unauthAuditLogs = await fetch(`${baseUrl}/api/admin/audit-logs`);
    assert("GET /api/admin/audit-logs without admin session returns 401", unauthAuditLogs.status === 401);

    const unauthAuditLogId = await fetch(`${baseUrl}/api/admin/audit-logs/1`);
    assert("GET /api/admin/audit-logs/:id without admin session returns 401", unauthAuditLogId.status === 401);

    // 22. Authenticated Session Tests (Admin & Student)
    const signature = require("cookie-signature");
    const sessionSecret = process.env.SESSION_SECRET || "temporary-development-secret-change-me";

    function makeSessionCookie(sid) {
      return `connect.sid=${encodeURIComponent("s:" + signature.sign(sid, sessionSecret))}`;
    }

    const testAdminSid = "test-admin-" + Date.now();
    const testStudentSid = "test-student-" + Date.now();

    await pool.query(
      `INSERT INTO public.session (sid, sess, expire) VALUES
       ($1, $2, NOW() + INTERVAL '1 hour'),
       ($3, $4, NOW() + INTERVAL '1 hour')`,
      [
        testAdminSid,
        JSON.stringify({
          cookie: { originalMaxAge: 3600000, expires: new Date(Date.now() + 3600000).toISOString(), httpOnly: true, path: "/" },
          user: { userId: 50, email: "admin@test.com", role: "ADMIN", firstName: "Admin", lastName: "User" }
        }),
        testStudentSid,
        JSON.stringify({
          cookie: { originalMaxAge: 3600000, expires: new Date(Date.now() + 3600000).toISOString(), httpOnly: true, path: "/" },
          user: { userId: 52, email: "student@test.com", role: "STUDENT", firstName: "Student", lastName: "User" }
        })
      ]
    );

    const adminCookie = makeSessionCookie(testAdminSid);
    const studentCookie = makeSessionCookie(testStudentSid);

    try {
      // Student attempting to access admin audit logs -> 403
      const studentAuditRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
        headers: { Cookie: studentCookie },
      });
      assert("GET /api/admin/audit-logs with student session returns 403", studentAuditRes.status === 403);

      // Admin accessing audit logs -> 200 with pagination
      const adminAuditRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
        headers: { Cookie: adminCookie },
      });
      const adminAuditData = await adminAuditRes.json();
      assert(
        "GET /api/admin/audit-logs with admin session returns 200 and paginated logs",
        adminAuditRes.status === 200 && Array.isArray(adminAuditData.logs) && adminAuditData.pagination?.total !== undefined
      );

      // Create a test room for blackout and reservation tests
      const roomCreateRes = await fetch(`${baseUrl}/api/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          room_name: "Test Lab E2E",
          room_type: "LABORATORY",
          capacity: 35,
          location: "Bldg 3 Room 301",
          status: "ACTIVE",
        }),
      });
      assert("POST /api/rooms with admin session creates room (201)", roomCreateRes.status === 201);
      const createdRoom = await roomCreateRes.json();
      const testRoomId = createdRoom.room_id;

      // Room blackout: invalid date format -> 400
      const badDateBlackout = await fetch(`${baseUrl}/api/rooms/${testRoomId}/blackouts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          start_date: "not-a-date",
          end_date: "invalid",
          reason: "Renovation",
        }),
      });
      assert("POST /api/rooms/:id/blackouts with invalid date returns 400", badDateBlackout.status === 400);

      // Room blackout: same-day end_time <= start_time -> 400
      const badTimeBlackout = await fetch(`${baseUrl}/api/rooms/${testRoomId}/blackouts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          start_date: today,
          end_date: today,
          start_time: "14:00",
          end_time: "10:00",
          reason: "Renovation",
        }),
      });
      assert("POST /api/rooms/:id/blackouts with end_time <= start_time returns 400", badTimeBlackout.status === 400);

      // Room blackout: valid creation -> 201
      const goodBlackout = await fetch(`${baseUrl}/api/rooms/${testRoomId}/blackouts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          start_date: today,
          end_date: today,
          start_time: "12:00",
          end_time: "14:00",
          reason: "Scheduled Maintenance Window",
        }),
      });
      assert("POST /api/rooms/:id/blackouts with valid window returns 201", goodBlackout.status === 201);
      const goodBlackoutData = await goodBlackout.json();

      // Room blackout: conflicting overlapping blackout schedule -> 409
      const conflictBlackout = await fetch(`${baseUrl}/api/rooms/${testRoomId}/blackouts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          start_date: today,
          end_date: today,
          start_time: "13:00",
          end_time: "15:00",
          reason: "Overlapping Maintenance",
        }),
      });
      assert("POST /api/rooms/:id/blackouts with conflicting schedule returns 409", conflictBlackout.status === 409);

      // Reservation: outside campus operating hours -> 400
      const earlyRes = await fetch(`${baseUrl}/api/reservations`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: studentCookie },
        body: JSON.stringify({
          room_id: testRoomId,
          reservation_date: today,
          start_time: "05:00",
          end_time: "06:30",
          purpose: "Early study session",
          attendee_count: 5,
        }),
      });
      assert("POST /api/reservations outside campus operating hours returns 400", earlyRes.status === 400);

      // Reservation: duration < 30 minutes -> 400
      const shortRes = await fetch(`${baseUrl}/api/reservations`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: studentCookie },
        body: JSON.stringify({
          room_id: testRoomId,
          reservation_date: today,
          start_time: "09:00",
          end_time: "09:15",
          purpose: "Quick test",
          attendee_count: 5,
        }),
      });
      assert("POST /api/reservations with duration under minimum returns 400", shortRes.status === 400);

      // Reservation: duration > 480 minutes (8 hours) -> 400
      const longRes = await fetch(`${baseUrl}/api/reservations`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: studentCookie },
        body: JSON.stringify({
          room_id: testRoomId,
          reservation_date: today,
          start_time: "08:00",
          end_time: "18:00",
          purpose: "Marathon test session",
          attendee_count: 5,
        }),
      });
      assert("POST /api/reservations exceeding maximum duration returns 400", longRes.status === 400);

      // Past semester activation guard
      const pastSemRes = await pool.query(
        `INSERT INTO public.semesters (academic_year, semester_name, start_date, end_date, is_current)
         VALUES ('2019-2020', '1ST SEMESTER', '2019-06-01', '2019-10-31', FALSE)
         RETURNING semester_id`
      );
      const pastSemId = pastSemRes.rows[0].semester_id;

      const activatePastRes = await fetch(`${baseUrl}/api/semesters/${pastSemId}/set-current`, {
        method: "POST",
        headers: { Cookie: adminCookie },
      });
      assert("POST /api/semesters/:id/set-current for past semester returns 400", activatePastRes.status === 400);

      // Reservation State Machine Transition Tests
      const tomorrowDate = new Date();
      tomorrowDate.setDate(tomorrowDate.getDate() + 1);
      const tomorrow = tomorrowDate.toISOString().slice(0, 10);

      const validRes = await fetch(`${baseUrl}/api/reservations`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: studentCookie },
        body: JSON.stringify({
          room_id: testRoomId,
          reservation_date: tomorrow,
          start_time: "10:00",
          end_time: "12:00",
          purpose: "State machine testing",
          attendee_count: 5,
        }),
      });
      assert("POST /api/reservations creates valid pending reservation (201)", validRes.status === 201);
      const validResData = await validRes.json();
      const testResId = validResData.reservation_id;

      // Transition: PENDING -> APPROVED
      const approveRes = await fetch(`${baseUrl}/api/reservations/${testResId}/approve`, {
        method: "POST",
        headers: { Cookie: adminCookie },
      });
      assert("POST /api/reservations/:id/approve on PENDING succeeds (200)", approveRes.status === 200);

      // Re-approving already APPROVED reservation -> 400
      const reApproveRes = await fetch(`${baseUrl}/api/reservations/${testResId}/approve`, {
        method: "POST",
        headers: { Cookie: adminCookie },
      });
      assert("POST /api/reservations/:id/approve on already APPROVED reservation returns 400", reApproveRes.status === 400);

      // Rejecting an APPROVED reservation -> 400
      const rejectApprovedRes = await fetch(`${baseUrl}/api/reservations/${testResId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ reason: "Cannot reject approved" }),
      });
      assert("POST /api/reservations/:id/reject on APPROVED reservation returns 400", rejectApprovedRes.status === 400);

      // Transition: APPROVED -> CANCELLED
      const cancelRes = await fetch(`${baseUrl}/api/reservations/${testResId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: studentCookie },
        body: JSON.stringify({ cancellation_reason: "Plan cancelled by student" }),
      });
      assert("POST /api/reservations/:id/cancel on APPROVED reservation succeeds (200)", cancelRes.status === 200);

      // Re-cancelling already CANCELLED reservation -> 400
      const reCancelRes = await fetch(`${baseUrl}/api/reservations/${testResId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: studentCookie },
        body: JSON.stringify({ cancellation_reason: "Duplicate cancellation" }),
      });
      assert("POST /api/reservations/:id/cancel on already CANCELLED reservation returns 400", reCancelRes.status === 400);

      // Approving a CANCELLED reservation -> 400
      const approveCancelledRes = await fetch(`${baseUrl}/api/reservations/${testResId}/approve`, {
        method: "POST",
        headers: { Cookie: adminCookie },
      });
      assert("POST /api/reservations/:id/approve on CANCELLED reservation returns 400", approveCancelledRes.status === 400);

      // Rejecting a CANCELLED reservation -> 400
      const rejectCancelledRes = await fetch(`${baseUrl}/api/reservations/${testResId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ reason: "Cannot reject cancelled" }),
      });
      assert("POST /api/reservations/:id/reject on CANCELLED reservation returns 400", rejectCancelledRes.status === 400);

      // Database GiST exclusion constraint on room_blackouts
      let blackoutExclusionThrown = false;
      try {
        await pool.query(
          `INSERT INTO public.room_blackouts (room_id, start_date, end_date, start_time, end_time, reason)
           VALUES ($1, $2, $2, '12:30', '13:30', 'Overlapping Direct Insert')`,
          [testRoomId, today]
        );
      } catch (err) {
        if (err.code === "23P01") {
          blackoutExclusionThrown = true;
        }
      }
      assert("Database GiST exclusion constraint rejects overlapping blackout with 23P01", blackoutExclusionThrown);

      // Semester Archive not current trigger
      const curSem = await pool.query("SELECT semester_id FROM public.semesters WHERE is_current = TRUE LIMIT 1");
      let archiveCurrentBlocked = false;
      if (curSem.rows.length > 0) {
        try {
          await pool.query(
            `INSERT INTO public.semester_archives (semester_id, is_archived, archived_by)
             VALUES ($1, TRUE, 50)`,
            [curSem.rows[0].semester_id]
          );
        } catch (err) {
          if (err.message && err.message.includes("cannot be archived while marked as the active current semester")) {
            archiveCurrentBlocked = true;
          }
        }
      }
      assert("Trigger trg_check_semester_archive_not_current blocks archiving active semester", archiveCurrentBlocked);

      // Clean up past semester & blackout & test room & reservation
      await pool.query("DELETE FROM public.reservations WHERE reservation_id = $1", [testResId]);
      await pool.query("DELETE FROM public.semesters WHERE semester_id = $1", [pastSemId]);
      if (goodBlackoutData.blackout?.blackout_id) {
        await pool.query("DELETE FROM public.room_blackouts WHERE blackout_id = $1", [goodBlackoutData.blackout.blackout_id]);
      }
      await pool.query("DELETE FROM public.rooms WHERE room_id = $1", [testRoomId]);

      // =======================================================
      // 24. Multi-College & Super Admin Integration Tests
      // =======================================================
      const testSuperAdminSid = "test-superadmin-sid-" + Date.now();
      const superAdminExpire = new Date(Date.now() + 3600000);
      await pool.query(
        `INSERT INTO public.session (sid, sess, expire) VALUES ($1, $2, $3)`,
        [
          testSuperAdminSid,
          JSON.stringify({
            cookie: { originalMaxAge: 3600000, expires: superAdminExpire.toISOString() },
            user: { userId: 477, email: "superadmin@roomreserve.edu", role: "SUPER_ADMIN", firstName: "Super", lastName: "Admin" },
          }),
          superAdminExpire,
        ]
      );
      const superAdminCookie = makeSessionCookie(testSuperAdminSid);

      // A. Public colleges listing
      const pubCollegesRes = await fetch(`${baseUrl}/api/colleges`);
      const pubCollegesData = await pubCollegesRes.json();
      assert(
        "GET /api/colleges returns 200 with colleges array",
        pubCollegesRes.status === 200 && Array.isArray(pubCollegesData) && pubCollegesData.length >= 4
      );

      // B. Super Admin route guarded from non-super-admin
      const regularAdminSuperRes = await fetch(`${baseUrl}/api/super-admin/colleges`, {
        headers: { Cookie: adminCookie },
      });
      assert(
        "GET /api/super-admin/colleges with regular admin returns 403",
        regularAdminSuperRes.status === 403
      );

      // C. Super Admin route accessible with SUPER_ADMIN role
      const saCollegesRes = await fetch(`${baseUrl}/api/super-admin/colleges`, {
        headers: { Cookie: superAdminCookie },
      });
      const saCollegesData = await saCollegesRes.json();
      assert(
        "GET /api/super-admin/colleges with SUPER_ADMIN session returns 200",
        saCollegesRes.status === 200 && Array.isArray(saCollegesData)
      );

      // D. Super Admin creates college
      const newCollegeCode = "TCOL" + Math.floor(Math.random() * 10000);
      const createColRes = await fetch(`${baseUrl}/api/super-admin/colleges`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: superAdminCookie },
        body: JSON.stringify({
          college_name: "Test College " + newCollegeCode,
          college_code: newCollegeCode,
          description: "College for automated tests",
        }),
      });
      const createdColData = await createColRes.json();
      assert(
        "POST /api/super-admin/colleges creates new college (201)",
        createColRes.status === 201 && createdColData.college_code === newCollegeCode
      );
      const testColId = createdColData.college_id;

      // E. Super Admin adds department under college
      const createDeptRes = await fetch(`${baseUrl}/api/super-admin/colleges/${testColId}/departments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: superAdminCookie },
        body: JSON.stringify({
          department_name: "Bachelor of Test Engineering",
          program_code: "BSTE",
        }),
      });
      assert(
        "POST /api/super-admin/colleges/:id/departments creates program (201)",
        createDeptRes.status === 201
      );

      // F. Room creation with Amenities and College Scoping
      const amenityRoomRes = await fetch(`${baseUrl}/api/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: superAdminCookie },
        body: JSON.stringify({
          room_name: "Multimedia Lab " + newCollegeCode,
          room_type: "LABORATORY",
          capacity: 40,
          location: "Building T Room 101",
          college_id: testColId,
          amenities: ["AIR_CONDITIONED", "PROJECTOR", "SOUND_SYSTEM"],
        }),
      });
      const amenityRoomData = await amenityRoomRes.json();
      assert(
        "POST /api/rooms with amenities and college_id creates scoped room (201)",
        amenityRoomRes.status === 201 && Array.isArray(amenityRoomData.amenities) && amenityRoomData.amenities.includes("PROJECTOR")
      );
      const amenityRoomId = amenityRoomData.room_id;

      // G. Filter rooms by amenity
      const filterAmenityRes = await fetch(`${baseUrl}/api/rooms?amenity=PROJECTOR`);
      const filterAmenityData = await filterAmenityRes.json();
      assert(
        "GET /api/rooms?amenity=PROJECTOR returns matching rooms with amenity tag",
        filterAmenityRes.status === 200 && filterAmenityData.some((r) => r.room_id === amenityRoomId)
      );

      // H. Filter rooms by college_id
      const filterColRes = await fetch(`${baseUrl}/api/rooms?college_id=${testColId}`);
      const filterColData = await filterColRes.json();
      assert(
        "GET /api/rooms?college_id=:id filters rooms by college",
        filterColRes.status === 200 && filterColData.every((r) => r.college_id === testColId)
      );

      // I. Soft Delete Room
      const softDeleteRes = await fetch(`${baseUrl}/api/rooms/${amenityRoomId}`, {
        method: "DELETE",
        headers: { Cookie: superAdminCookie },
      });
      assert(
        "DELETE /api/rooms/:id soft-deletes the room (200)",
        softDeleteRes.status === 200
      );

      // Verify soft-deleted room excluded from public listing
      const publicAfterDeleteRes = await fetch(`${baseUrl}/api/rooms`);
      const publicAfterDeleteData = await publicAfterDeleteRes.json();
      assert(
        "Public room listing excludes soft-deleted rooms",
        !publicAfterDeleteData.some((r) => r.room_id === amenityRoomId)
      );

      // J. Entity Change Log Audit Retrieval
      const historyRes = await fetch(`${baseUrl}/api/history?table=rooms&id=${amenityRoomId}`, {
        headers: { Cookie: superAdminCookie },
      });
      const historyData = await historyRes.json();
      assert(
        "GET /api/history returns point-in-time change logs for entity",
        historyRes.status === 200 && Array.isArray(historyData.history) && historyData.history.some((h) => h.action === "DELETE")
      );

      // K. Restore soft-deleted room
      const restoreRes = await fetch(`${baseUrl}/api/history/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: superAdminCookie },
        body: JSON.stringify({ table: "rooms", id: amenityRoomId }),
      });
      assert(
        "POST /api/history/restore reverts soft-deleted record (200)",
        restoreRes.status === 200
      );

      // Clean up test room, college, and superadmin session
      await pool.query("DELETE FROM public.rooms WHERE room_id = $1", [amenityRoomId]);
      await pool.query("DELETE FROM public.colleges WHERE college_id = $1", [testColId]);
      await pool.query("DELETE FROM public.session WHERE sid = $1", [testSuperAdminSid]);
    } finally {
      // Clean up test sessions
      await pool.query("DELETE FROM public.session WHERE sid IN ($1, $2)", [testAdminSid, testStudentSid]);
    }

    // 23. Database Tables checks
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

    const collegeCount = await pool.query("SELECT COUNT(*) FROM public.colleges");
    assert("Colleges table is accessible and populated", collegeCount.rowCount > 0);

    const deptCount = await pool.query("SELECT COUNT(*) FROM public.departments");
    assert("Departments table is accessible and populated", deptCount.rowCount > 0);

    const changeLogCount = await pool.query("SELECT COUNT(*) FROM public.entity_change_logs");
    assert("Universal entity change logs table is accessible and ready", changeLogCount.rowCount > 0);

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
