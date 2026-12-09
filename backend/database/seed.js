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
         VALUES ('2026-2027', '1ST SEMESTER', '2026-08-04', '2026-12-15', TRUE, FALSE)
         RETURNING semester_id, academic_year, semester_name`
      );
      console.log("Created current semester:", semRes.rows[0].academic_year, semRes.rows[0].semester_name);
    } else {
      console.log("Using existing current semester:", semRes.rows[0].academic_year, semRes.rows[0].semester_name);
    }
    const semesterId = semRes.rows[0].semester_id;

    // 3. Colleges & Academic Programs
    await client.query(
      `UPDATE public.colleges
       SET college_name = 'College of Computing Studies'
       WHERE college_code = 'CCS' AND college_name = 'College of Computer Studies'`
    );

    const collegesToSeed = [
      {
        code: "CCS",
        name: "College of Computing Studies",
        description: "Computing, Information Technology, and Computer Science programs",
        programs: [
          { code: "BSIT", name: "Bachelor of Science in Information Technology" },
          { code: "BSCS", name: "Bachelor of Science in Computer Science" },
        ],
      },
      {
        code: "COE",
        name: "College of Engineering",
        description: "Civil, Electrical, Mechanical, and Computer Engineering programs",
        programs: [
          { code: "BSCE", name: "Bachelor of Science in Civil Engineering" },
          { code: "BSCpE", name: "Bachelor of Science in Computer Engineering" },
        ],
      },
      {
        code: "CAS",
        name: "College of Arts and Sciences",
        description: "Natural Sciences, Mathematics, and Humanities",
        programs: [
          { code: "BSBIO", name: "Bachelor of Science in Biology" },
          { code: "BSMATH", name: "Bachelor of Science in Mathematics" },
        ],
      },
      {
        code: "CBA",
        name: "College of Business Administration",
        description: "Accountancy, Management, and Business programs",
        programs: [
          { code: "BSA", name: "Bachelor of Science in Accountancy" },
          { code: "BSBA", name: "Bachelor of Science in Business Administration" },
        ],
      },
      {
        code: "CLA",
        name: "College of Liberal Arts",
        description: "Communication, Political Science, History, and General Education",
        programs: [
          { code: "BAPOLSCI", name: "Bachelor of Arts in Political Science" },
          { code: "BACOMM", name: "Bachelor of Arts in Communication" },
        ],
      },
      {
        code: "CA",
        name: "College of Architecture",
        description: "Architectural Design, Urban Planning, and Environmental Design",
        programs: [
          { code: "BSARCH", name: "Bachelor of Science in Architecture" },
        ],
      },
      {
        code: "CPAD",
        name: "College of Public Administration",
        description: "Public Governance, Policy Studies, and Development Management",
        programs: [
          { code: "BPA", name: "Bachelor of Public Administration" },
        ],
      },
      {
        code: "CN",
        name: "College of Nursing",
        description: "Nursing Science and Clinical Healthcare Education",
        programs: [
          { code: "BSN", name: "Bachelor of Science in Nursing" },
        ],
      },
      {
        code: "CM",
        name: "College of Medicine",
        description: "Medical Education and Clinical Research",
        programs: [
          { code: "MD", name: "Doctor of Medicine" },
        ],
      },
      {
        code: "CL",
        name: "College of Law",
        description: "Legal Studies and Jurisprudence",
        programs: [
          { code: "JD", name: "Juris Doctor" },
        ],
      },
    ];

    const collegeIdByCode = {};
    const firstDeptByCode = {};

    for (const col of collegesToSeed) {
      let cRes = await client.query(
        "SELECT college_id FROM public.colleges WHERE college_code = $1 LIMIT 1",
        [col.code]
      );
      let collegeId;
      if (cRes.rowCount > 0) {
        collegeId = cRes.rows[0].college_id;
        await client.query(
          "UPDATE public.colleges SET college_name = $1, is_active = TRUE WHERE college_id = $2",
          [col.name, collegeId]
        );
      } else {
        const ins = await client.query(
          `INSERT INTO public.colleges (college_name, college_code, description, is_active)
           VALUES ($1, $2, $3, TRUE)
           RETURNING college_id`,
          [col.name, col.code, col.description]
        );
        collegeId = ins.rows[0].college_id;
        console.log(`Seeded college: ${col.code} — ${col.name}`);
      }
      collegeIdByCode[col.code] = collegeId;

      for (const prog of col.programs) {
        let dRes = await client.query(
          "SELECT department_id FROM public.departments WHERE college_id = $1 AND (program_code = $2 OR department_name = $3) LIMIT 1",
          [collegeId, prog.code, prog.name]
        );
        let deptId;
        if (dRes.rowCount > 0) {
          deptId = dRes.rows[0].department_id;
        } else {
          const insD = await client.query(
            `INSERT INTO public.departments (college_id, department_name, program_code, is_active)
             VALUES ($1, $2, $3, TRUE)
             RETURNING department_id`,
            [collegeId, prog.name, prog.code]
          );
          deptId = insD.rows[0].department_id;
        }
        if (!firstDeptByCode[col.code]) {
          firstDeptByCode[col.code] = deptId;
        }
      }
    }

    const ccsCollegeId = collegeIdByCode.CCS;
    const ccsDeptId = firstDeptByCode.CCS;

    // 4. Core Accounts
    const accounts = [
      {
        email: "super.admin@roomreserve.edu",
        legacyEmail: "demo.superadmin@roomreserve.edu",
        password: "SuperAdmin#2026",
        firstName: "Super",
        lastName: "Admin",
        schoolId: "SA-2026-001",
        roleName: "ADMIN",
        isSuperAdmin: true,
        collegeId: null,
        departmentId: null,
        verificationType: null,
      },
      {
        email: "ccs.admin@roomreserve.edu",
        legacyEmail: "demo.admin@roomreserve.edu",
        password: "Admin#2026",
        firstName: "CCS",
        lastName: "Admin",
        schoolId: "ADM-CCS-001",
        roleName: "ADMIN",
        isCollegeAdmin: true,
        collegeId: ccsCollegeId,
        departmentId: null,
        verificationType: null,
      },
      {
        email: "nash.arciaga@roomreserve.edu",
        legacyEmail: "demo.faculty@roomreserve.edu",
        password: "Faculty#2026",
        firstName: "Nash",
        lastName: "Arciaga",
        schoolId: "FAC-2026-001",
        roleName: "FACULTY",
        collegeId: ccsCollegeId,
        departmentId: ccsDeptId,
        verificationType: "FACULTY",
      },
      {
        email: "sherwin.lim@roomreserve.edu",
        legacyEmail: "demo.student@roomreserve.edu",
        password: "Student#2026",
        firstName: "Sherwin",
        lastName: "Lim",
        schoolId: "2026-00101",
        roleName: "STUDENT",
        collegeId: ccsCollegeId,
        departmentId: ccsDeptId,
        verificationType: "STUDENT",
      },
    ];

    const createdUsers = {};
    for (const acc of accounts) {
      const hash = await bcrypt.hash(acc.password, 10);
      const existing = await client.query(
        "SELECT user_id FROM public.users WHERE email = $1 OR email = $2 ORDER BY (email = $1) DESC LIMIT 1",
        [acc.email, acc.legacyEmail]
      );
      let userId;

      if (existing.rowCount > 0) {
        userId = existing.rows[0].user_id;
        await client.query(
          `UPDATE public.users
           SET first_name = $1, last_name = $2, email = $3, school_id = $4, password_hash = $5, role_id = $6, account_status = 'ACTIVE'
           WHERE user_id = $7`,
          [acc.firstName, acc.lastName, acc.email, acc.schoolId, hash, roleMap[acc.roleName], userId]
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
          [acc.collegeId, userId, createdUsers["super.admin@roomreserve.edu"] || userId]
        );
      }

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

        const reviewerId = createdUsers["ccs.admin@roomreserve.edu"] || createdUsers["super.admin@roomreserve.edu"];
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
      console.log(`Seeded account: ${acc.firstName} ${acc.lastName} <${acc.email}> (user_id=${userId})`);
    }

    // 5. Rooms for every College + General Shared University Venues
    const sampleRooms = [
      // CCS
      {
        room_name: "CCS Computer Lab 101",
        room_type: "LABORATORY",
        capacity: 40,
        location: "CCS Building, 1st Floor",
        college_code: "CCS",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "COMPUTERS", "WIFI"],
      },
      {
        room_name: "CCS Lecture Room 202",
        room_type: "CLASSROOM",
        capacity: 50,
        location: "CCS Building, 2nd Floor",
        college_code: "CCS",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "WHITEBOARD"],
      },
      {
        room_name: "CCS Software Engineering Lab 301",
        room_type: "LABORATORY",
        capacity: 35,
        location: "CCS Building, 3rd Floor",
        college_code: "CCS",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "COMPUTERS", "WIFI"],
      },
      // COE
      {
        room_name: "COE Drafting Studio 101",
        room_type: "LABORATORY",
        capacity: 40,
        location: "Engineering Building, 1st Floor",
        college_code: "COE",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "WHITEBOARD", "POWER_OUTLET"],
      },
      {
        room_name: "COE Civil Engineering Lab 201",
        room_type: "LABORATORY",
        capacity: 35,
        location: "Engineering Building, 2nd Floor",
        college_code: "COE",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "WHITEBOARD"],
      },
      // CAS
      {
        room_name: "CAS Science Lecture Hall 101",
        room_type: "LECTURE",
        capacity: 60,
        location: "CAS Building, 1st Floor",
        college_code: "CAS",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "SOUND_SYSTEM"],
      },
      {
        room_name: "CAS General Classroom 201",
        room_type: "CLASSROOM",
        capacity: 45,
        location: "CAS Building, 2nd Floor",
        college_code: "CAS",
        is_shared: true,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "WHITEBOARD"],
      },
      // CBA
      {
        room_name: "CBA Business Seminar Room 101",
        room_type: "SEMINAR",
        capacity: 45,
        location: "CBA Building, 1st Floor",
        college_code: "CBA",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "WIFI"],
      },
      {
        room_name: "CBA Accounting Lab 202",
        room_type: "LABORATORY",
        capacity: 40,
        location: "CBA Building, 2nd Floor",
        college_code: "CBA",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "COMPUTERS", "WHITEBOARD"],
      },
      // CLA
      {
        room_name: "CLA Humanities Room 101",
        room_type: "CLASSROOM",
        capacity: 45,
        location: "Liberal Arts Building, 1st Floor",
        college_code: "CLA",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "WHITEBOARD"],
      },
      {
        room_name: "CLA General Education Room 102",
        room_type: "GENERAL",
        capacity: 50,
        location: "Liberal Arts Building, 1st Floor",
        college_code: "CLA",
        is_shared: true,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "WHITEBOARD"],
      },
      // CA
      {
        room_name: "CA Architectural Design Studio 101",
        room_type: "LABORATORY",
        capacity: 35,
        location: "Architecture Building, 1st Floor",
        college_code: "CA",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "WHITEBOARD", "POWER_OUTLET"],
      },
      {
        room_name: "CA Model Making Workshop 102",
        room_type: "LABORATORY",
        capacity: 30,
        location: "Architecture Building, 1st Floor",
        college_code: "CA",
        is_shared: false,
        amenities: ["POWER_OUTLET", "WHITEBOARD"],
      },
      // CPAD
      {
        room_name: "CPAD Governance Lecture Room 101",
        room_type: "LECTURE",
        capacity: 45,
        location: "Public Administration Hall, 1st Floor",
        college_code: "CPAD",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "WIFI"],
      },
      {
        room_name: "CPAD Policy Seminar Room 102",
        room_type: "SEMINAR",
        capacity: 30,
        location: "Public Administration Hall, 2nd Floor",
        college_code: "CPAD",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "WHITEBOARD"],
      },
      // CN
      {
        room_name: "CN Nursing Skills Lab 101",
        room_type: "LABORATORY",
        capacity: 30,
        location: "Nursing Building, 1st Floor",
        college_code: "CN",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "WHITEBOARD"],
      },
      {
        room_name: "CN Clinical Simulation Room 102",
        room_type: "LABORATORY",
        capacity: 25,
        location: "Nursing Building, 2nd Floor",
        college_code: "CN",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "MICROPHONE", "TV"],
      },
      // CM
      {
        room_name: "CM Anatomy Lecture Hall 101",
        room_type: "LECTURE",
        capacity: 80,
        location: "Medicine Building, 1st Floor",
        college_code: "CM",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "SOUND_SYSTEM", "MICROPHONE"],
      },
      {
        room_name: "CM Medical Amphitheater 201",
        room_type: "AUDITORIUM",
        capacity: 120,
        location: "Medicine Building, 2nd Floor",
        college_code: "CM",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "SOUND_SYSTEM", "MICROPHONE"],
      },
      // CL
      {
        room_name: "CL Moot Court Room 101",
        room_type: "CONFERENCE",
        capacity: 60,
        location: "College of Law Building, 1st Floor",
        college_code: "CL",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "SOUND_SYSTEM", "MICROPHONE"],
      },
      {
        room_name: "CL Legal Research Room 102",
        room_type: "SEMINAR",
        capacity: 30,
        location: "College of Law Building, 2nd Floor",
        college_code: "CL",
        is_shared: false,
        amenities: ["AIR_CONDITIONED", "WIFI", "WHITEBOARD"],
      },
      // General / University-Wide Shared Venues (Managed by Super Admin)
      {
        room_name: "University Main Auditorium",
        room_type: "AUDITORIUM",
        capacity: 200,
        location: "Main Building, Ground Floor",
        college_code: null,
        is_shared: true,
        amenities: ["AIR_CONDITIONED", "PROJECTOR", "SOUND_SYSTEM", "MICROPHONE"],
      },
      {
        room_name: "University Gymnasium",
        room_type: "GENERAL",
        capacity: 500,
        location: "Sports Complex, Main Campus",
        college_code: null,
        is_shared: true,
        amenities: ["SOUND_SYSTEM", "MICROPHONE", "WHEELCHAIR_ACCESS"],
      },
      {
        room_name: "Collaboration Room A",
        room_type: "CONFERENCE",
        capacity: 16,
        location: "Library Annex, 2nd Floor",
        college_code: null,
        is_shared: true,
        amenities: ["AIR_CONDITIONED", "WIFI", "WHITEBOARD"],
      },
    ];

    for (const room of sampleRooms) {
      const collegeId = room.college_code ? collegeIdByCode[room.college_code] || null : null;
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
        `INSERT INTO public.room_details (room_id, college_id, amenities, is_deleted, occupancy_status, is_shared)
         VALUES ($1, $2, $3::jsonb, FALSE, 'AVAILABLE', $4)
         ON CONFLICT (room_id) DO UPDATE
         SET college_id = EXCLUDED.college_id,
             amenities = EXCLUDED.amenities,
             is_deleted = FALSE,
             is_shared = EXCLUDED.is_shared`,
        [roomId, collegeId, JSON.stringify(room.amenities), Boolean(room.is_shared)]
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
