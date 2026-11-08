\set ON_ERROR_STOP on

BEGIN;

-- =========================================================
-- ROOMRESERVE DATABASE TEST SUITE
-- 25 TESTS
-- All test data is rolled back at the end.
-- Run ONLY against roomreserve_schema_test.
-- =========================================================

CREATE TEMP TABLE test_results (
    test_name TEXT NOT NULL,
    result TEXT NOT NULL,
    details TEXT
);

CREATE OR REPLACE FUNCTION pg_temp.record_test(
    p_name TEXT,
    p_pass BOOLEAN,
    p_details TEXT
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO test_results
    VALUES (
        p_name,
        CASE WHEN p_pass THEN 'PASS' ELSE 'FAIL' END,
        p_details
    );
END;
$$;

-- =========================================================
-- BASELINE TEST DATA
-- =========================================================

DO $$
DECLARE
    v_admin INTEGER;
    v_student INTEGER;
    v_faculty INTEGER;
    v_semester INTEGER;
BEGIN
    -- Transactional fixture isolation: safely clear pre-existing rows inside the transaction.
    -- All changes are completely reverted upon final ROLLBACK.
    DELETE FROM verification_documents;
    DELETE FROM institutional_verifications;
    DELETE FROM semesters;

    INSERT INTO users (
        first_name, last_name, email, password_hash, role_id
    )
    VALUES
        ('Test', 'Admin', 'test-admin@roomreserve.local', 'hash', 1),
        ('Test', 'Student', 'test-student@roomreserve.local', 'hash', 3),
        ('Test', 'Faculty', 'test-faculty@roomreserve.local', 'hash', 2);

    SELECT user_id INTO v_admin
    FROM users WHERE email = 'test-admin@roomreserve.local';

    SELECT user_id INTO v_student
    FROM users WHERE email = 'test-student@roomreserve.local';

    SELECT user_id INTO v_faculty
    FROM users WHERE email = 'test-faculty@roomreserve.local';

    INSERT INTO rooms (room_name, capacity, location)
    VALUES ('TEST ROOM', 30, 'TEST BUILDING');

    INSERT INTO rooms (room_name, capacity, location, status)
    VALUES ('MAINTENANCE ROOM', 30, 'TEST BUILDING', 'MAINTENANCE');

    INSERT INTO semesters (
        academic_year, semester_name, start_date, end_date, is_current
    )
    VALUES (
        'TEST-CURRENT', '1ST SEMESTER',
        CURRENT_DATE - 30, CURRENT_DATE + 60, TRUE
    )
    RETURNING semester_id INTO v_semester;

    INSERT INTO email_verifications (
        user_id, verification_code, expires_at, verified_at
    )
    VALUES
        (v_student, 'test-student-verified',
         CURRENT_TIMESTAMP + INTERVAL '1 day', CURRENT_TIMESTAMP),
        (v_faculty, 'test-faculty-verified',
         CURRENT_TIMESTAMP + INTERVAL '1 day', CURRENT_TIMESTAMP);

    INSERT INTO institutional_verifications (
        user_id, semester_id, verification_type,
        status, reviewed_by, reviewed_at
    )
    VALUES
        (v_student, v_semester, 'STUDENT',
         'APPROVED', v_admin, CURRENT_TIMESTAMP),
        (v_faculty, v_semester, 'FACULTY',
         'APPROVED', v_admin, CURRENT_TIMESTAMP);
END;
$$;

-- =========================================================
-- TEST 1: CASE-INSENSITIVE EMAIL UNIQUENESS
-- =========================================================

DO $$
BEGIN
    BEGIN
        INSERT INTO users (
            first_name, last_name, email, password_hash, role_id
        )
        VALUES (
            'Duplicate', 'Email',
            'TEST-ADMIN@ROOMRESERVE.LOCAL', 'hash', 3
        );

        PERFORM pg_temp.record_test(
            'Case-insensitive email uniqueness',
            FALSE,
            'Duplicate email was accepted.'
        );

    EXCEPTION WHEN unique_violation THEN
        PERFORM pg_temp.record_test(
            'Case-insensitive email uniqueness',
            TRUE,
            'Duplicate email was rejected.'
        );
    END;
END;
$$;

-- =========================================================
-- TESTS 2-3: RESERVATION ELIGIBILITY
-- =========================================================

DO $$
DECLARE
    v_student INTEGER;
    v_room INTEGER;
BEGIN
    SELECT user_id INTO v_student
    FROM users WHERE email = 'test-student@roomreserve.local';

    SELECT room_id INTO v_room
    FROM rooms WHERE room_name = 'TEST ROOM';

    -- Test 2: Eligible student can reserve.
    BEGIN
        INSERT INTO reservations (
            user_id, room_id, reservation_date,
            start_time, end_time, purpose, attendee_count
        )
        VALUES (
            v_student, v_room,
            CURRENT_DATE + 10, '08:00', '09:00',
            'Valid student reservation', 10
        );

        PERFORM pg_temp.record_test(
            'Eligible student can reserve',
            TRUE,
            'Verified and institutionally approved student reservation was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Eligible student can reserve',
            FALSE,
            SQLERRM
        );
    END;

    -- Test 3: Unverified student cannot reserve.
    BEGIN
        INSERT INTO users (
            first_name, last_name, email, password_hash, role_id
        )
        VALUES (
            'Unverified', 'Student',
            'unverified-student@roomreserve.local',
            'hash', 3
        );

        INSERT INTO reservations (
            user_id, room_id, reservation_date,
            start_time, end_time, purpose
        )
        VALUES (
            (SELECT user_id FROM users
             WHERE email = 'unverified-student@roomreserve.local'),
            v_room, CURRENT_DATE + 11,
            '08:00', '09:00', 'Should be rejected'
        );

        PERFORM pg_temp.record_test(
            'Unverified student cannot reserve',
            FALSE,
            'Unverified student reservation was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Unverified student cannot reserve',
            TRUE,
            'Unverified student was rejected.'
        );
    END;
END;
$$;

-- =========================================================
-- TESTS 4-8: RESERVATION OVERLAP RULES
-- =========================================================

DO $$
DECLARE
    v_student INTEGER;
    v_admin INTEGER;
    v_room INTEGER;
    v_first INTEGER;
    v_second INTEGER;
BEGIN
    SELECT user_id INTO v_student
    FROM users WHERE email = 'test-student@roomreserve.local';

    SELECT user_id INTO v_admin
    FROM users WHERE email = 'test-admin@roomreserve.local';

    SELECT room_id INTO v_room
    FROM rooms WHERE room_name = 'TEST ROOM';

    -- Create two overlapping PENDING reservations.
    INSERT INTO reservations (
        user_id, room_id, reservation_date,
        start_time, end_time, purpose
    )
    VALUES (
        v_student, v_room, CURRENT_DATE + 12,
        '10:00', '12:00', 'Pending request one'
    )
    RETURNING reservation_id INTO v_first;

    INSERT INTO reservations (
        user_id, room_id, reservation_date,
        start_time, end_time, purpose
    )
    VALUES (
        v_student, v_room, CURRENT_DATE + 12,
        '11:00', '13:00', 'Pending request two'
    )
    RETURNING reservation_id INTO v_second;

    -- Test 4: Multiple pending requests are allowed.
    PERFORM pg_temp.record_test(
        'Multiple overlapping pending requests allowed',
        TRUE,
        'Both overlapping PENDING requests were accepted.'
    );

    -- Test 5: First pending request can be approved.
    BEGIN
        UPDATE reservations
        SET status = 'APPROVED',
            approved_by = v_admin,
            approved_at = CURRENT_TIMESTAMP
        WHERE reservation_id = v_first;

        PERFORM pg_temp.record_test(
            'First overlapping request can be approved',
            TRUE,
            'First request secured the slot.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'First overlapping request can be approved',
            FALSE,
            SQLERRM
        );
    END;

    -- Test 6: Second overlapping request cannot be approved.
    BEGIN
        UPDATE reservations
        SET status = 'APPROVED',
            approved_by = v_admin,
            approved_at = CURRENT_TIMESTAMP
        WHERE reservation_id = v_second;

        PERFORM pg_temp.record_test(
            'Conflicting pending request cannot be approved',
            FALSE,
            'Second overlapping request was approved.'
        );

    EXCEPTION WHEN exclusion_violation THEN
        PERFORM pg_temp.record_test(
            'Conflicting pending request cannot be approved',
            TRUE,
            'Second approval was blocked by the approved reservation.'
        );
    END;

  -- Test 7: New PENDING request can overlap an APPROVED reservation.
BEGIN
    INSERT INTO reservations (
        user_id, room_id, reservation_date,
        start_time, end_time, purpose
    )
    VALUES (
        v_student, v_room, CURRENT_DATE + 12,
        '10:30', '11:30', 'Pending despite approved overlap'
    );

    PERFORM pg_temp.record_test(
        'New pending request can overlap approved reservation',
        TRUE,
        'PENDING request was accepted; approval will be checked separately.'
    );

EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.record_test(
        'New pending request can overlap approved reservation',
        FALSE,
        SQLERRM
    );
END;

    -- Test 8: Back-to-back reservations are allowed.
    BEGIN
        INSERT INTO reservations (
            user_id, room_id, reservation_date,
            start_time, end_time, purpose
        )
        VALUES (
            v_student, v_room, CURRENT_DATE + 12,
            '12:00', '13:00', 'Back-to-back test'
        );

        PERFORM pg_temp.record_test(
            'Back-to-back reservations allowed',
            TRUE,
            'Adjacent reservation was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Back-to-back reservations allowed',
            FALSE,
            SQLERRM
        );
    END;
END;
$$;

-- =========================================================
-- TESTS 9-11: RESERVATION APPROVAL AND REJECTION
-- =========================================================

DO $$
DECLARE
    v_admin INTEGER;
    v_student INTEGER;
    v_room INTEGER;
    v_reservation INTEGER;
BEGIN
    SELECT user_id INTO v_admin
    FROM users WHERE email = 'test-admin@roomreserve.local';

    SELECT user_id INTO v_student
    FROM users WHERE email = 'test-student@roomreserve.local';

    SELECT room_id INTO v_room
    FROM rooms WHERE room_name = 'TEST ROOM';

    INSERT INTO reservations (
        user_id, room_id, reservation_date,
        start_time, end_time, purpose
    )
    VALUES (
        v_student, v_room, CURRENT_DATE + 13,
        '08:00', '09:00', 'Review test'
    )
    RETURNING reservation_id INTO v_reservation;

    -- Test 9: Valid approval.
    BEGIN
        UPDATE reservations
        SET status = 'APPROVED',
            approved_by = v_admin,
            approved_at = CURRENT_TIMESTAMP
        WHERE reservation_id = v_reservation;

        PERFORM pg_temp.record_test(
            'Valid approval accepted',
            TRUE,
            'Admin approval was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Valid approval accepted',
            FALSE,
            SQLERRM
        );
    END;

    -- Test 10: Rejection requires a reason.
    BEGIN
        UPDATE reservations
        SET status = 'REJECTED',
            approved_by = NULL,
            approved_at = NULL,
            rejected_by = v_admin,
            rejected_at = CURRENT_TIMESTAMP,
            rejection_reason = NULL
        WHERE reservation_id = v_reservation;

        PERFORM pg_temp.record_test(
            'Rejection requires reason',
            FALSE,
            'Rejection without reason was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Rejection requires reason',
            TRUE,
            'Rejection without reason was rejected.'
        );
    END;

    -- Test 11: Valid rejection.
    BEGIN
        UPDATE reservations
        SET status = 'REJECTED',
            approved_by = NULL,
            approved_at = NULL,
            rejected_by = v_admin,
            rejected_at = CURRENT_TIMESTAMP,
            rejection_reason = 'Test rejection'
        WHERE reservation_id = v_reservation;

        PERFORM pg_temp.record_test(
            'Valid rejection accepted',
            TRUE,
            'Rejection with reason was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Valid rejection accepted',
            FALSE,
            SQLERRM
        );
    END;
END;
$$;

-- =========================================================
-- TESTS 12-13: CANCELLATION
-- =========================================================

DO $$
DECLARE
    v_student INTEGER;
    v_room INTEGER;
    v_reservation INTEGER;
BEGIN
    SELECT user_id INTO v_student
    FROM users WHERE email = 'test-student@roomreserve.local';

    SELECT room_id INTO v_room
    FROM rooms WHERE room_name = 'TEST ROOM';

    INSERT INTO reservations (
        user_id, room_id, reservation_date,
        start_time, end_time, purpose
    )
    VALUES (
        v_student, v_room, CURRENT_DATE + 14,
        '08:00', '09:00', 'Cancellation test'
    )
    RETURNING reservation_id INTO v_reservation;

    -- Test 12: Cancellation requires a reason.
    BEGIN
        UPDATE reservations
        SET status = 'CANCELLED',
            cancelled_by = v_student,
            cancelled_at = CURRENT_TIMESTAMP,
            cancellation_reason = NULL
        WHERE reservation_id = v_reservation;

        PERFORM pg_temp.record_test(
            'Cancellation requires reason',
            FALSE,
            'Cancellation without reason was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Cancellation requires reason',
            TRUE,
            'Cancellation without reason was rejected.'
        );
    END;

    -- Test 13: Valid cancellation.
    BEGIN
        UPDATE reservations
        SET status = 'CANCELLED',
            cancelled_by = v_student,
            cancelled_at = CURRENT_TIMESTAMP,
            cancellation_reason = 'Test cancellation'
        WHERE reservation_id = v_reservation;

        PERFORM pg_temp.record_test(
            'Valid cancellation accepted',
            TRUE,
            'Cancellation with reason was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Valid cancellation accepted',
            FALSE,
            SQLERRM
        );
    END;
END;
$$;

-- =========================================================
-- TEST 14: ROOM CAPACITY PROTECTION
-- =========================================================

DO $$
DECLARE
    v_student INTEGER;
    v_room INTEGER;
BEGIN
    SELECT user_id INTO v_student
    FROM users WHERE email = 'test-student@roomreserve.local';

    SELECT room_id INTO v_room
    FROM rooms WHERE room_name = 'TEST ROOM';

    INSERT INTO reservations (
        user_id, room_id, reservation_date,
        start_time, end_time, purpose, attendee_count
    )
    VALUES (
        v_student, v_room, CURRENT_DATE + 15,
        '08:00', '09:00', 'Capacity test', 20
    );

    BEGIN
        UPDATE rooms
        SET capacity = 10
        WHERE room_id = v_room;

        PERFORM pg_temp.record_test(
            'Room capacity protection',
            FALSE,
            'Capacity was reduced below reserved attendees.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Room capacity protection',
            TRUE,
            'Capacity reduction was rejected.'
        );
    END;
END;
$$;

-- =========================================================
-- TESTS 15-16: DUPLICATE INSTITUTIONAL VERIFICATIONS
-- =========================================================

DO $$
DECLARE
    v_student INTEGER;
    v_admin INTEGER;
    v_semester INTEGER;
BEGIN
    SELECT user_id INTO v_student
    FROM users WHERE email = 'test-student@roomreserve.local';

    SELECT user_id INTO v_admin
    FROM users WHERE email = 'test-admin@roomreserve.local';

    SELECT semester_id INTO v_semester
    FROM semesters WHERE is_current = TRUE;

    -- Test 15: Duplicate pending verification rejected.
    BEGIN
        INSERT INTO institutional_verifications (
            user_id, semester_id, verification_type
        )
        VALUES (v_student, v_semester, 'STUDENT');

        PERFORM pg_temp.record_test(
            'Duplicate pending verification rejected',
            FALSE,
            'Duplicate pending request was accepted.'
        );

    EXCEPTION WHEN unique_violation THEN
        PERFORM pg_temp.record_test(
            'Duplicate pending verification rejected',
            TRUE,
            'Duplicate pending request was rejected.'
        );
    END;

    -- Test 16: Duplicate approved verification rejected.
    BEGIN
        INSERT INTO institutional_verifications (
            user_id, semester_id, verification_type,
            status, reviewed_by, reviewed_at
        )
        VALUES (
            v_student, v_semester, 'STUDENT',
            'APPROVED', v_admin, CURRENT_TIMESTAMP
        );

        PERFORM pg_temp.record_test(
            'Duplicate approved verification rejected',
            FALSE,
            'Duplicate approved request was accepted.'
        );

    EXCEPTION WHEN unique_violation THEN
        PERFORM pg_temp.record_test(
            'Duplicate approved verification rejected',
            TRUE,
            'Duplicate approved request was rejected.'
        );
    END;
END;
$$;

-- =========================================================
-- TESTS 17-18: SEMESTER CONSTRAINTS
-- =========================================================

DO $$
BEGIN
    -- Test 17: Overlapping semesters rejected.
    BEGIN
        INSERT INTO semesters (
            academic_year, semester_name,
            start_date, end_date, is_current
        )
        VALUES (
            'OVERLAP-TEST', '2ND SEMESTER',
            CURRENT_DATE + 20,
            CURRENT_DATE + 40,
            FALSE
        );

        PERFORM pg_temp.record_test(
            'Overlapping semesters rejected',
            FALSE,
            'Overlapping semester was accepted.'
        );

    EXCEPTION WHEN exclusion_violation THEN
        PERFORM pg_temp.record_test(
            'Overlapping semesters rejected',
            TRUE,
            'Overlapping semester was rejected.'
        );
    END;

    -- Test 18: Only one current semester.
    BEGIN
        INSERT INTO semesters (
            academic_year, semester_name,
            start_date, end_date, is_current
        )
        VALUES (
            'CURRENT-TEST', 'SUMMER',
            CURRENT_DATE + 400,
            CURRENT_DATE + 500,
            TRUE
        );

        PERFORM pg_temp.record_test(
            'Only one current semester',
            FALSE,
            'Second current semester was accepted.'
        );

    EXCEPTION WHEN unique_violation THEN
        PERFORM pg_temp.record_test(
            'Only one current semester',
            TRUE,
            'Second current semester was rejected.'
        );
    END;
END;
$$;

-- =========================================================
-- TEST 19: VERIFICATION ALLOWED IN A NEW SEMESTER
-- =========================================================

DO $$
DECLARE
    v_student INTEGER;
    v_admin INTEGER;
    v_next_semester INTEGER;
BEGIN
    SELECT user_id INTO v_student
    FROM users WHERE email = 'test-student@roomreserve.local';

    SELECT user_id INTO v_admin
    FROM users WHERE email = 'test-admin@roomreserve.local';

    INSERT INTO semesters (
        academic_year, semester_name,
        start_date, end_date, is_current
    )
    VALUES (
        'TEST-NEXT', '1ST SEMESTER',
        CURRENT_DATE + 400, CURRENT_DATE + 500, FALSE
    )
    RETURNING semester_id INTO v_next_semester;

    BEGIN
        INSERT INTO institutional_verifications (
            user_id, semester_id, verification_type,
            status, reviewed_by, reviewed_at
        )
        VALUES (
            v_student, v_next_semester, 'STUDENT',
            'APPROVED', v_admin, CURRENT_TIMESTAMP
        );

        PERFORM pg_temp.record_test(
            'Verification allowed in a new semester',
            TRUE,
            'New semester verification was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Verification allowed in a new semester',
            FALSE,
            SQLERRM
        );
    END;
END;
$$;

-- =========================================================
-- TEST 20: REJECTED VERIFICATION CAN BE RESUBMITTED
-- =========================================================

DO $$
DECLARE
    v_user INTEGER;
    v_admin INTEGER;
    v_semester INTEGER;
BEGIN
    SELECT user_id INTO v_admin
    FROM users WHERE email = 'test-admin@roomreserve.local';

    SELECT semester_id INTO v_semester
    FROM semesters WHERE is_current = TRUE;

    INSERT INTO users (
        first_name, last_name, email, password_hash, role_id
    )
    VALUES (
        'Rejected', 'Student',
        'rejected-student@roomreserve.local', 'hash', 3
    )
    RETURNING user_id INTO v_user;

    INSERT INTO institutional_verifications (
        user_id, semester_id, verification_type,
        status, reviewed_by, reviewed_at
    )
    VALUES (
        v_user, v_semester, 'STUDENT',
        'REJECTED', v_admin, CURRENT_TIMESTAMP
    );

    BEGIN
        INSERT INTO institutional_verifications (
            user_id, semester_id, verification_type
        )
        VALUES (v_user, v_semester, 'STUDENT');

        PERFORM pg_temp.record_test(
            'Rejected verification can be resubmitted',
            TRUE,
            'Rejected request was resubmitted in the same semester.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Rejected verification can be resubmitted',
            FALSE,
            SQLERRM
        );
    END;
END;
$$;

-- =========================================================
-- TEST 21: VERIFICATION UNIQUENESS IS SEMESTER-SPECIFIC
-- =========================================================

DO $$
DECLARE
    v_user INTEGER;
    v_semester INTEGER;
BEGIN
    SELECT user_id INTO v_user
    FROM users WHERE email = 'test-student@roomreserve.local';

    INSERT INTO semesters (
        academic_year, semester_name,
        start_date, end_date, is_current
    )
    VALUES (
        'TEST-OTHER', '1ST SEMESTER',
        CURRENT_DATE + 600, CURRENT_DATE + 700, FALSE
    )
    RETURNING semester_id INTO v_semester;

    BEGIN
        INSERT INTO institutional_verifications (
            user_id, semester_id, verification_type
        )
        VALUES (v_user, v_semester, 'STUDENT');

        PERFORM pg_temp.record_test(
            'Verification uniqueness is semester-specific',
            TRUE,
            'Verification in another semester was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Verification uniqueness is semester-specific',
            FALSE,
            SQLERRM
        );
    END;
END;
$$;

-- =========================================================
-- TEST 22: FACULTY VERIFICATION MATCHES FACULTY ROLE
-- =========================================================

DO $$
DECLARE
    v_faculty INTEGER;
    v_semester INTEGER;
BEGIN
    SELECT semester_id INTO v_semester
    FROM semesters WHERE is_current = TRUE;

    INSERT INTO users (
        first_name, last_name, email, password_hash, role_id
    )
    VALUES (
        'New', 'Faculty',
        'new-faculty@roomreserve.local', 'hash', 2
    )
    RETURNING user_id INTO v_faculty;

    BEGIN
        INSERT INTO institutional_verifications (
            user_id, semester_id, verification_type
        )
        VALUES (v_faculty, v_semester, 'FACULTY');

        PERFORM pg_temp.record_test(
            'Faculty verification matches faculty role',
            TRUE,
            'Faculty verification was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Faculty verification matches faculty role',
            FALSE,
            SQLERRM
        );
    END;
END;
$$;

-- =========================================================
-- TEST 23: STUDENT CANNOT SUBMIT FACULTY VERIFICATION
-- =========================================================

DO $$
DECLARE
    v_student INTEGER;
    v_semester INTEGER;
BEGIN
    SELECT user_id INTO v_student
    FROM users WHERE email = 'test-student@roomreserve.local';

    SELECT semester_id INTO v_semester
    FROM semesters WHERE is_current = TRUE;

    BEGIN
        INSERT INTO institutional_verifications (
            user_id, semester_id, verification_type
        )
        VALUES (v_student, v_semester, 'FACULTY');

        PERFORM pg_temp.record_test(
            'Student cannot submit faculty verification',
            FALSE,
            'Role mismatch was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Student cannot submit faculty verification',
            TRUE,
            'Role mismatch was rejected.'
        );
    END;
END;
$$;

-- =========================================================
-- TEST 24: NON-ADMIN CANNOT REVIEW INSTITUTIONAL VERIFICATION
-- =========================================================

DO $$
DECLARE
    v_student INTEGER;
    v_semester INTEGER;
    v_target INTEGER;
BEGIN
    SELECT user_id INTO v_student
    FROM users WHERE email = 'test-student@roomreserve.local';

    SELECT semester_id INTO v_semester
    FROM semesters WHERE is_current = TRUE;

    INSERT INTO users (
        first_name, last_name, email, password_hash, role_id
    )
    VALUES (
        'Review', 'Target',
        'review-target@roomreserve.local', 'hash', 3
    )
    RETURNING user_id INTO v_target;

    BEGIN
        INSERT INTO institutional_verifications (
            user_id, semester_id, verification_type,
            status, reviewed_by, reviewed_at
        )
        VALUES (
            v_target, v_semester, 'STUDENT',
            'APPROVED', v_student, CURRENT_TIMESTAMP
        );

        PERFORM pg_temp.record_test(
            'Non-admin cannot review institutional verification',
            FALSE,
            'Student reviewer was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Non-admin cannot review institutional verification',
            TRUE,
            'Non-admin reviewer was rejected.'
        );
    END;
END;
$$;

-- =========================================================
-- TEST 25: INACTIVE USER CANNOT RESERVE
-- =========================================================

DO $$
DECLARE
    v_user INTEGER;
    v_room INTEGER;
BEGIN
    SELECT room_id INTO v_room
    FROM rooms WHERE room_name = 'TEST ROOM';

    INSERT INTO users (
        first_name, last_name, email,
        password_hash, role_id, account_status
    )
    VALUES (
        'Inactive', 'Student',
        'inactive-student@roomreserve.local',
        'hash', 3, 'SUSPENDED'
    )
    RETURNING user_id INTO v_user;

    BEGIN
        INSERT INTO reservations (
            user_id, room_id, reservation_date,
            start_time, end_time, purpose
        )
        VALUES (
            v_user, v_room, CURRENT_DATE + 20,
            '08:00', '09:00', 'Inactive user test'
        );

        PERFORM pg_temp.record_test(
            'Inactive user cannot reserve',
            FALSE,
            'Suspended user was accepted.'
        );

    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.record_test(
            'Inactive user cannot reserve',
            TRUE,
            'Suspended user was rejected.'
        );
    END;
END;
$$;

-- =========================================================
-- FINAL RESULTS
-- =========================================================

SELECT
    test_name,
    result,
    details
FROM test_results
ORDER BY test_name;

SELECT
    COUNT(*) AS total_tests,
    COUNT(*) FILTER (WHERE result = 'PASS') AS passed,
    COUNT(*) FILTER (WHERE result = 'FAIL') AS failed
FROM test_results;

ROLLBACK;
