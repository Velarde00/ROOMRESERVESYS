/**
 * RoomReserve Clean Database Seed Script (Idempotent)
 *
 * Usage:
 *   Local DB:  npm run seed
 *   Render DB: DATABASE_URL="<External Database URL>" node database/seed.js
 */

const bcrypt = require("bcrypt");
const pool = require("../db");

async function seed() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Roles
    const rolesRes = await client.query("SELECT role_id, role_name FROM public.roles");
    const roleMap = Object.fromEntries(rolesRes.rows.map((r) => [r.role_name, r.role_id]));

    // 2. Current Semester
    let semRes = await client.query(
      "SELECT semester_id, academic_year, semester_name FROM public.semesters WHERE is_current = TRUE LIMIT 1"
    );
    if (semRes.rowCount === 0) {
      semRes = await client.query(
        `INSERT INTO public.semesters (academic_year, semester_name, start_date, end_date, is_current, is_archived)
         VALUES ('2026-2027', '1ST SEMESTER', '2026-08-01', '2026-12-31', TRUE, FALSE)
         RETURNING semester_id, academic_year, semester_name`
      );
      console.log("Created current semester:", semRes.rows[0].academic_year, semRes.rows[0].semester_name);
    } else {
      console.log("Using existing current semester:", semRes.rows[0].academic_year, semRes.rows[0].semester_name);
    }
    const semesterId = semRes.rows[0].semester_id;

    // 3. Default College (CCS) & Department (BSIT)
    await client.query(
      `UPDATE public.colleges
       SET college_name = 'College of Computing Studies'
       WHERE college_code = 'CCS' AND college_name = 'College of Computer Studies'`
    );
    let colRes = await client.query(
      "SELECT college_id, college_code FROM public.colleges WHERE college_code = 'CCS' LIMIT 1"
    );
    if (colRes.rowCount === 0) {
      colRes = await client.query(
        "SELECT college_id, college_code FROM public.colleges WHERE is_active = TRUE ORDER BY college_id ASC LIMIT 1"
      );
    }
    const ccsCollegeId = colRes.rows[0]?.college_id || null;

    let deptId = null;
    if (ccsCollegeId) {
      let deptRes = await client.query(
        "SELECT department_id FROM public.departments WHERE college_id = $1 ORDER BY department_id ASC LIMIT 1",
        [ccsCollegeId]
      );
      if (deptRes.rowCount === 0) {
        deptRes = await client.query(
          `INSERT INTO public.departments (college_id, department_name, program_code, is_active)
           VALUES ($1, 'Bachelor of Science in Information Technology', 'BSIT', TRUE)
           RETURNING department_id`,
          [ccsCollegeId]
        );
      }
      deptId = deptRes.rows[0].department_id;
    }

    // 4. Demo Accounts
    const accounts = [
      {
        email: "demo.superadmin@roomreserve.edu",
        password: "SuperAdmin#2026",
        firstName: "University",
        lastName: "Super Admin",
        schoolId: "SA-DEMO-001",
        roleName: "ADMIN",
        isSuperAdmin: true,
        collegeId: null,
        departmentId: null,
        verificationType: null,
      },
      {
        email: "demo.admin@roomreserve.edu",
        password: "Admin#2026",
        firstName: "Demo",
        lastName: "Admin",
        schoolId: "ADM-DEMO-001",
        roleName: "ADMIN",
        isCollegeAdmin: true,
        collegeId: ccsCollegeId,
        departmentId: null,
        verificationType: null,
      },
      {
        email: "demo.faculty@roomreserve.edu",
        password: "Faculty#2026",
        firstName: "Demo",
        lastName: "Faculty",
        schoolId: "FAC-DEMO-001",
        roleName: "FACULTY",
        collegeId: ccsCollegeId,
        departmentId: deptId,
        verificationType: "FACULTY",
      },
      {
        email: "demo.student@roomreserve.edu",
        password: "Student#2026",
        firstName: "Demo",
        lastName: "Student",
        schoolId: "STU-DEMO-001",
        roleName: "STUDENT",
        collegeId: ccsCollegeId,
        departmentId: deptId,
        verificationType: "STUDENT",
      },
    ];

    const createdUsers = {};
    for (const acc of accounts) {
      const hash = await bcrypt.hash(acc.password, 10);
      const existing = await client.query("SELECT user_id FROM public.users WHERE email = $1", [acc.email]);
      let userId;

      if (existing.rowCount > 0) {
        userId = existing.rows[0].user_id;
        await client.query(
          `UPDATE public.users
           SET first_name = $1, last_name = $2, school_id = $3, password_hash = $4, role_id = $5, account_status = 'ACTIVE'
           WHERE user_id = $6`,
          [acc.firstName, acc.lastName, acc.schoolId, hash, roleMap[acc.roleName], userId]
        );
      } else {
        const ins = await client.query(
          `INSERT INTO public.users (first_name, last_name, email, school_id, password_hash, role_id, account_status)
           VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE')
           RETURNING user_id`,
          [acc.firstName, acc.lastName, acc.email, acc.schoolId, hash, roleMap[acc.roleName]]
        );
        userId = ins.rows[0].user_id;
      }

      if (acc.isSuperAdmin) {
        await client.query(
          "INSERT INTO public.super_admins (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING",
          [userId]
        );
      }

      if (acc.collegeId) {
        await client.query(
          `INSERT INTO public.user_colleges (user_id, college_id, department_id, is_deleted)
           VALUES ($1, $2, $3, FALSE)
           ON CONFLICT (user_id) DO UPDATE
           SET college_id = $2, department_id = $3, is_deleted = FALSE`,
          [userId, acc.collegeId, acc.departmentId]
        );
      }

      if (acc.isCollegeAdmin && acc.collegeId) {
        await client.query("DELETE FROM public.college_admins WHERE college_id = $1 OR user_id = $2", [
          acc.collegeId,
          userId,
        ]);
        await client.query(
          "INSERT INTO public.college_admins (college_id, user_id, assigned_by) VALUES ($1, $2, $3)",
          [acc.collegeId, userId, createdUsers["demo.superadmin@roomreserve.edu"] || userId]
        );
      }

      // Mark email verified for Student & Faculty
      if (acc.verificationType) {
        const ev = await client.query(
          "SELECT verification_id FROM public.email_verifications WHERE user_id = $1 AND verified_at IS NOT NULL LIMIT 1",
          [userId]
        );
        if (ev.rowCount === 0) {
          await client.query(
            `INSERT INTO public.email_verifications (user_id, verification_code, expires_at, verified_at)
             VALUES ($1, $2, CURRENT_TIMESTAMP + INTERVAL '1 year', CURRENT_TIMESTAMP)`,
            [userId, `seed-verified-${userId}-${Date.now()}`]
          );
        }

        const reviewerId = createdUsers["demo.admin@roomreserve.edu"] || createdUsers["demo.superadmin@roomreserve.edu"];
        const iv = await client.query(
          "SELECT verification_id FROM public.institutional_verifications WHERE user_id = $1 AND semester_id = $2 LIMIT 1",
          [userId, semesterId]
        );
        if (iv.rowCount > 0) {
          await client.query(
            `UPDATE public.institutional_verifications
             SET status = 'APPROVED', reviewed_by = $1, reviewed_at = CURRENT_TIMESTAMP
             WHERE verification_id = $2`,
            [reviewerId, iv.rows[0].verification_id]
          );
        } else {
          await client.query(
            `INSERT INTO public.institutional_verifications
               (user_id, semester_id, verification_type, status, reviewed_by, reviewed_at)
             VALUES ($1, $2, $3, 'APPROVED', $4, CURRENT_TIMESTAMP)`,
            [userId, semesterId, acc.verificationType, reviewerId]
          );
        }
      }

      createdUsers[acc.email] = userId;
      console.log(`Seeded account: ${acc.email} (user_id=${userId})`);
    }

    // 5. Sample Rooms + Room Details + Room Keys
    const sampleRooms = [
      {
        room_name: "CCS Computer Lab 101",
        room_type: "LABORATORY",
        capacity: 40,
        location: "CCS Building, 1st Floor",
        college_id: ccsCollegeId,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "COMPUTERS", "WIFI"],
      },
      {
        room_name: "CCS Lecture Room 202",
        room_type: "CLASSROOM",
        capacity: 50,
        location: "CCS Building, 2nd Floor",
        college_id: ccsCollegeId,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "WHITEBOARD"],
      },
      {
        room_name: "University Main Auditorium",
        room_type: "AUDITORIUM",
        capacity: 200,
        location: "Main Building, Ground Floor",
        college_id: null,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "SOUND_SYSTEM", "MICROPHONE"],
      },
      {
        room_name: "Collaboration Room A",
        room_type: "CONFERENCE",
        capacity: 16,
        location: "Library Annex, 2nd Floor",
        college_id: null,
        amenities: ["AIR_CONDITIONED", "WIFI", "WHITEBOARD"],
      },
    ];

    for (const room of sampleRooms) {
      let rRes = await client.query(
        "SELECT room_id FROM public.rooms WHERE room_name = $1 LIMIT 1",
        [room.room_name]
      );
      let roomId;
      if (rRes.rowCount > 0) {
        roomId = rRes.rows[0].room_id;
      } else {
        const ins = await client.query(
          `INSERT INTO public.rooms (room_name, room_type, capacity, location, status)
           VALUES ($1, $2, $3, $4, 'ACTIVE')
           RETURNING room_id`,
          [room.room_name, room.room_type, room.capacity, room.location]
        );
        roomId = ins.rows[0].room_id;
        console.log(`Seeded room: ${room.room_name} (room_id=${roomId})`);
      }

      await client.query(
        `INSERT INTO public.room_details (room_id, college_id, amenities, is_deleted, occupancy_status)
         VALUES ($1, $2, $3::jsonb, FALSE, 'AVAILABLE')
         ON CONFLICT (room_id) DO UPDATE
         SET college_id = EXCLUDED.college_id,
             amenities = EXCLUDED.amenities,
             is_deleted = FALSE`,
        [roomId, room.college_id, JSON.stringify(room.amenities)]
      );

      const keyCode = `KEY-${roomId}-${room.room_name.replace(/[^A-Za-z0-9]/g, "").slice(0, 10).toUpperCase()}`;
      await client.query(
        `INSERT INTO public.room_keys (room_id, key_code, status)
         VALUES ($1, $2, 'AVAILABLE')
         ON CONFLICT (key_code) DO NOTHING`,
        [roomId, keyCode]
      );
    }

    await client.query("COMMIT");
    console.log("\nClean seed completed successfully!");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Seed failed:", err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
