\set ON_ERROR_STOP on

BEGIN;

CREATE TEMP TABLE behavioral_results (
    test_name TEXT,
    expected_state TEXT,
    actual_state TEXT,
    passed BOOLEAN,
    details TEXT
) ON COMMIT DROP;

DO $$
DECLARE
    v_admin_id INTEGER;
    v_student_id INTEGER;
    v_other_student_id INTEGER;
    v_unverified_student_id INTEGER;

    v_admin_role_id INTEGER;
    v_student_role_id INTEGER;

    v_room_id INTEGER;
    v_inactive_room_id INTEGER;

    v_semester_id INTEGER;
    v_overlap_semester_id INTEGER;

    v_pending_one INTEGER;
    v_pending_two INTEGER;

    v_approval_test_id INTEGER;
    v_cancellation_test_id INTEGER;

    v_state TEXT;
BEGIN
    -- Transactional fixture isolation: safely clear pre-existing rows inside the transaction.
    -- All changes are completely reverted upon final ROLLBACK.
    DELETE FROM verification_documents;
    DELETE FROM institutional_verifications;
    DELETE FROM semesters;

    ----------------------------------------------------------------
    -- FIXTURES: ROLES
    ----------------------------------------------------------------

    SELECT role_id INTO v_admin_role_id
    FROM roles
    WHERE role_name = 'ADMIN';

    SELECT role_id INTO v_student_role_id
    FROM roles
    WHERE role_name = 'STUDENT';

    IF v_admin_role_id IS NULL OR v_student_role_id IS NULL THEN
        RAISE EXCEPTION 'Required ADMIN or STUDENT role is missing';
    END IF;

    ----------------------------------------------------------------
    -- FIXTURES: USERS
    ----------------------------------------------------------------

    INSERT INTO users (
        first_name, last_name, email, school_id,
        password_hash, role_id, account_status
    )
    VALUES (
        'Integrity', 'Admin',
        'integrity-admin@test.local',
        'INT-ADMIN-001', 'test-hash',
        v_admin_role_id, 'ACTIVE'
    )
    RETURNING user_id INTO v_admin_id;

    INSERT INTO users (
        first_name, last_name, email, school_id,
        password_hash, role_id, account_status
    )
    VALUES (
        'Integrity', 'Student',
        'integrity-student@test.local',
        'INT-STUDENT-001', 'test-hash',
        v_student_role_id, 'ACTIVE'
    )
    RETURNING user_id INTO v_student_id;

    INSERT INTO users (
        first_name, last_name, email, school_id,
        password_hash, role_id, account_status
    )
    VALUES (
        'Integrity', 'Other',
        'integrity-other@test.local',
        'INT-STUDENT-002', 'test-hash',
        v_student_role_id, 'ACTIVE'
    )
    RETURNING user_id INTO v_other_student_id;

    INSERT INTO users (
        first_name, last_name, email, school_id,
        password_hash, role_id, account_status
    )
    VALUES (
        'Integrity', 'Unverified',
        'integrity-unverified@test.local',
        'INT-STUDENT-003', 'test-hash',
        v_student_role_id, 'ACTIVE'
    )
    RETURNING user_id INTO v_unverified_student_id;

    ----------------------------------------------------------------
    -- FIXTURES: ROOMS
    ----------------------------------------------------------------

    INSERT INTO rooms (
        room_name, capacity, location, status
    )
    VALUES (
        'Integrity Test Room', 10,
        'Test Location', 'ACTIVE'
    )
    RETURNING room_id INTO v_room_id;

    INSERT INTO rooms (
        room_name, capacity, location, status
    )
    VALUES (
        'Integrity Inactive Room', 10,
        'Test Location', 'INACTIVE'
    )
    RETURNING room_id INTO v_inactive_room_id;

    ----------------------------------------------------------------
    -- FIXTURES: TEMPORARY CURRENT SEMESTER
    ----------------------------------------------------------------

    INSERT INTO semesters (
        academic_year, semester_name,
        start_date, end_date, is_current
    )
    VALUES (
        '2099-2100', '1ST SEMESTER',
        CURRENT_DATE - 1,
        CURRENT_DATE + 180,
        TRUE
    )
    RETURNING semester_id INTO v_semester_id;

    ----------------------------------------------------------------
    -- FIXTURES: VERIFIED EMAILS
    ----------------------------------------------------------------

    INSERT INTO email_verifications (
        user_id, verification_code,
        expires_at, verified_at
    )
    VALUES
    (
        v_student_id,
        'INTEGRITY-STUDENT-EMAIL-001',
        CURRENT_TIMESTAMP + INTERVAL '1 day',
        CURRENT_TIMESTAMP
    ),
    (
        v_other_student_id,
        'INTEGRITY-OTHER-EMAIL-001',
        CURRENT_TIMESTAMP + INTERVAL '1 day',
        CURRENT_TIMESTAMP
    );

    ----------------------------------------------------------------
    -- FIXTURES: APPROVED INSTITUTIONAL VERIFICATIONS
    ----------------------------------------------------------------

    INSERT INTO institutional_verifications (
        user_id, semester_id, verification_type,
        status, reviewed_by, reviewed_at
    )
    VALUES
    (
        v_student_id, v_semester_id, 'STUDENT',
        'APPROVED', v_admin_id, CURRENT_TIMESTAMP
    ),
    (
        v_other_student_id, v_semester_id, 'STUDENT',
        'APPROVED', v_admin_id, CURRENT_TIMESTAMP
    );

    ----------------------------------------------------------------
    -- 1. DUPLICATE EMAIL (CASE-INSENSITIVE)
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO users (
            first_name, last_name, email,
            password_hash, role_id, account_status
        )
        VALUES (
            'Duplicate', 'Email',
            'INTEGRITY-ADMIN@TEST.LOCAL',
            'test-hash', v_student_role_id, 'ACTIVE'
        );

        INSERT INTO behavioral_results
        VALUES (
            'Duplicate email rejected',
            '23505', '00000', FALSE,
            'Duplicate email was accepted'
        );

    EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Duplicate email rejected',
            '23505', v_state, TRUE,
            'Case-insensitive unique index worked'
        );
    END;

    ----------------------------------------------------------------
    -- 2. DUPLICATE SCHOOL ID
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO users (
            first_name, last_name, email, school_id,
            password_hash, role_id, account_status
        )
        VALUES (
            'Duplicate', 'School',
            'integrity-duplicate@test.local',
            'INT-STUDENT-001',
            'test-hash', v_student_role_id, 'ACTIVE'
        );

        INSERT INTO behavioral_results
        VALUES (
            'Duplicate school ID rejected',
            '23505', '00000', FALSE,
            'Duplicate school ID was accepted'
        );

    EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Duplicate school ID rejected',
            '23505', v_state, TRUE,
            'Unique school ID index worked'
        );
    END;

    ----------------------------------------------------------------
    -- 3. INVALID ROOM CAPACITY
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO rooms (
            room_name, capacity, location, status
        )
        VALUES (
            'Invalid Capacity', 0,
            'Test Location', 'ACTIVE'
        );

        INSERT INTO behavioral_results
        VALUES (
            'Room capacity must be positive',
            '23514', '00000', FALSE,
            'Zero capacity was accepted'
        );

    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Room capacity must be positive',
            '23514', v_state, TRUE,
            'CHECK constraint worked'
        );
    END;

    ----------------------------------------------------------------
    -- 4. INVALID ROOM STATUS
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO rooms (
            room_name, capacity, location, status
        )
        VALUES (
            'Invalid Status', 10,
            'Test Location', 'BROKEN'
        );

        INSERT INTO behavioral_results
        VALUES (
            'Invalid room status rejected',
            '23514', '00000', FALSE,
            'Invalid status was accepted'
        );

    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Invalid room status rejected',
            '23514', v_state, TRUE,
            'CHECK constraint worked'
        );
    END;

    ----------------------------------------------------------------
    -- 5. INVALID SEMESTER DATE RANGE
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO semesters (
            academic_year, semester_name,
            start_date, end_date, is_current
        )
        VALUES (
            '2098-2099', '1ST SEMESTER',
            DATE '2098-08-01',
            DATE '2098-08-01', FALSE
        );

        INSERT INTO behavioral_results
        VALUES (
            'Invalid semester date range rejected',
            '23514', '00000', FALSE,
            'Invalid dates were accepted'
        );

    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Invalid semester date range rejected',
            '23514', v_state, TRUE,
            'CHECK constraint worked'
        );
    END;

    ----------------------------------------------------------------
    -- 6. INVALID SEMESTER NAME
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO semesters (
            academic_year, semester_name,
            start_date, end_date, is_current
        )
        VALUES (
            '2097-2098', 'FOURTH SEMESTER',
            DATE '2097-08-01',
            DATE '2097-12-01', FALSE
        );

        INSERT INTO behavioral_results
        VALUES (
            'Invalid semester name rejected',
            '23514', '00000', FALSE,
            'Invalid name was accepted'
        );

    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Invalid semester name rejected',
            '23514', v_state, TRUE,
            'CHECK constraint worked'
        );
    END;

    ----------------------------------------------------------------
    -- 7. OVERLAPPING SEMESTERS
    ----------------------------------------------------------------

    INSERT INTO semesters (
        academic_year, semester_name,
        start_date, end_date, is_current
    )
    VALUES (
        '2095-2096', '1ST SEMESTER',
        DATE '2095-08-01',
        DATE '2095-12-01', FALSE
    )
    RETURNING semester_id INTO v_overlap_semester_id;

    BEGIN
        INSERT INTO semesters (
            academic_year, semester_name,
            start_date, end_date, is_current
        )
        VALUES (
            '2096-2097', '2ND SEMESTER',
            DATE '2095-11-01',
            DATE '2096-03-01', FALSE
        );

        INSERT INTO behavioral_results
        VALUES (
            'Overlapping semesters rejected',
            '23P01', '00000', FALSE,
            'Overlapping dates were accepted'
        );

    EXCEPTION WHEN exclusion_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Overlapping semesters rejected',
            '23P01', v_state, TRUE,
            'Exclusion constraint worked'
        );
    END;

    ----------------------------------------------------------------
    -- 8. INVALID RESERVATION ATTENDEE COUNT
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO reservations (
            user_id, room_id, reservation_date,
            start_time, end_time, purpose,
            attendee_count, status
        )
        VALUES (
            v_admin_id, v_room_id,
            CURRENT_DATE + 30,
            TIME '09:00', TIME '10:00',
            'Integrity test', 0, 'PENDING'
        );

        INSERT INTO behavioral_results
        VALUES (
            'Reservation attendee count must be positive',
            '23514', '00000', FALSE,
            'Zero attendees were accepted'
        );

    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Reservation attendee count must be positive',
            '23514', v_state, TRUE,
            'CHECK constraint worked'
        );
    END;

    ----------------------------------------------------------------
    -- 9. INVALID RESERVATION TIME
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO reservations (
            user_id, room_id, reservation_date,
            start_time, end_time, purpose,
            attendee_count, status
        )
        VALUES (
            v_admin_id, v_room_id,
            CURRENT_DATE + 30,
            TIME '11:00', TIME '10:00',
            'Integrity test', 2, 'PENDING'
        );

        INSERT INTO behavioral_results
        VALUES (
            'Reservation end time must follow start time',
            '23514', '00000', FALSE,
            'Invalid time range was accepted'
        );

    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Reservation end time must follow start time',
            '23514', v_state, TRUE,
            'CHECK constraint worked'
        );
    END;

    ----------------------------------------------------------------
    -- 10. INVALID RESERVATION STATUS
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO reservations (
            user_id, room_id, reservation_date,
            start_time, end_time, purpose,
            attendee_count, status
        )
        VALUES (
            v_admin_id, v_room_id,
            CURRENT_DATE + 30,
            TIME '12:00', TIME '13:00',
            'Integrity test', 2, 'BOOKED'
        );

        INSERT INTO behavioral_results
        VALUES (
            'Invalid reservation status rejected',
            '23514', '00000', FALSE,
            'Invalid status was accepted'
        );

    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Invalid reservation status rejected',
            '23514', v_state, TRUE,
            'CHECK constraint worked'
        );
    END;

    ----------------------------------------------------------------
    -- 11. OVERLAPPING PENDING REQUESTS ARE ALLOWED
    ----------------------------------------------------------------

    INSERT INTO reservations (
        user_id, room_id, reservation_date,
        start_time, end_time, purpose,
        attendee_count, status
    )
    VALUES (
        v_student_id, v_room_id,
        CURRENT_DATE + 35,
        TIME '09:00', TIME '10:00',
        'Pending request one', 2, 'PENDING'
    )
    RETURNING reservation_id INTO v_pending_one;

    BEGIN
        INSERT INTO reservations (
            user_id, room_id, reservation_date,
            start_time, end_time, purpose,
            attendee_count, status
        )
        VALUES (
            v_other_student_id, v_room_id,
            CURRENT_DATE + 35,
            TIME '09:30', TIME '10:30',
            'Pending request two', 3, 'PENDING'
        )
        RETURNING reservation_id INTO v_pending_two;

        INSERT INTO behavioral_results
        VALUES (
            'Overlapping PENDING requests are allowed',
            '00000', '00000', TRUE,
            'Both users successfully submitted pending requests'
        );

    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Overlapping PENDING requests are allowed',
            '00000', v_state, FALSE,
            'Second pending request was unexpectedly rejected'
        );
    END;

    ----------------------------------------------------------------
    -- 12. FIRST PENDING REQUEST CAN BE APPROVED
    ----------------------------------------------------------------

    UPDATE reservations
    SET status = 'APPROVED',
        approved_by = v_admin_id,
        approved_at = CURRENT_TIMESTAMP
    WHERE reservation_id = v_pending_one;

    INSERT INTO behavioral_results
    VALUES (
        'First pending request can be approved',
        '00000', '00000', TRUE,
        'Administrator approved first request'
    );

    ----------------------------------------------------------------
    -- 13. SECOND OVERLAPPING REQUEST CANNOT BE APPROVED
    ----------------------------------------------------------------

    BEGIN
        UPDATE reservations
        SET status = 'APPROVED',
            approved_by = v_admin_id,
            approved_at = CURRENT_TIMESTAMP
        WHERE reservation_id = v_pending_two;

        INSERT INTO behavioral_results
        VALUES (
            'Second overlapping request cannot be approved',
            '23P01', '00000', FALSE,
            'Overlapping approval was unexpectedly accepted'
        );

    EXCEPTION WHEN exclusion_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Second overlapping request cannot be approved',
            '23P01', v_state, TRUE,
            'Approved reservation blocks overlapping approval'
        );
    END;

    ----------------------------------------------------------------
    -- 14. CANCELLATION RELEASES THE TIME SLOT
    ----------------------------------------------------------------

    UPDATE reservations
    SET status = 'CANCELLED',
        cancelled_by = v_admin_id,
        cancelled_at = CURRENT_TIMESTAMP,
        cancellation_reason = 'Integrity test cancellation'
    WHERE reservation_id = v_pending_one;

    BEGIN
        UPDATE reservations
        SET status = 'APPROVED',
            approved_by = v_admin_id,
            approved_at = CURRENT_TIMESTAMP
        WHERE reservation_id = v_pending_two;

        INSERT INTO behavioral_results
        VALUES (
            'Cancelled reservation releases time slot',
            '00000', '00000', TRUE,
            'Second request was approved after cancellation'
        );

    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Cancelled reservation releases time slot',
            '00000', v_state, FALSE,
            'Second request could not be approved after cancellation'
        );
    END;

    ----------------------------------------------------------------
    -- 15. INACTIVE ROOM CANNOT RECEIVE A RESERVATION
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO reservations (
            user_id, room_id, reservation_date,
            start_time, end_time, purpose,
            attendee_count, status
        )
        VALUES (
            v_admin_id, v_inactive_room_id,
            CURRENT_DATE + 40,
            TIME '09:00', TIME '10:00',
            'Inactive room test', 2, 'PENDING'
        );

        INSERT INTO behavioral_results
        VALUES (
            'Inactive room reservation rejected',
            '23514', '00000', FALSE,
            'Inactive room was accepted'
        );

    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Inactive room reservation rejected',
            '23514', v_state, v_state = '23514',
            'Inactive room trigger checked'
        );
    END;

    ----------------------------------------------------------------
    -- 16. ROOM CAPACITY CANNOT UNDERCUT RESERVED ATTENDEES
    ----------------------------------------------------------------

    BEGIN
        UPDATE rooms
        SET capacity = 1
        WHERE room_id = v_room_id;

        INSERT INTO behavioral_results
        VALUES (
            'Capacity reduction below reservation count rejected',
            '23514', '00000', FALSE,
            'Invalid reduction was accepted'
        );

    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Capacity reduction below reservation count rejected',
            '23514', v_state, TRUE,
            'Capacity trigger worked'
        );
    END;

    ----------------------------------------------------------------
    -- 17. UNVERIFIED STUDENT CANNOT RESERVE
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO reservations (
            user_id, room_id, reservation_date,
            start_time, end_time, purpose,
            attendee_count, status
        )
        VALUES (
            v_unverified_student_id, v_room_id,
            CURRENT_DATE + 45,
            TIME '09:00', TIME '10:00',
            'Unverified student test', 2, 'PENDING'
        );

        INSERT INTO behavioral_results
        VALUES (
            'Unverified student reservation rejected',
            '23514', '00000', FALSE,
            'Unverified student was accepted'
        );

    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Unverified student reservation rejected',
            '23514', v_state, v_state = '23514',
            'Reservation eligibility trigger checked'
        );
    END;

    ----------------------------------------------------------------
    -- 18. NON-ADMIN CANNOT APPROVE RESERVATIONS
    ----------------------------------------------------------------

    INSERT INTO reservations (
        user_id, room_id, reservation_date,
        start_time, end_time, purpose,
        attendee_count, status
    )
    VALUES (
        v_admin_id, v_room_id,
        CURRENT_DATE + 50,
        TIME '09:00', TIME '10:00',
        'Authorization approval test', 2, 'PENDING'
    )
    RETURNING reservation_id INTO v_approval_test_id;

    BEGIN
        UPDATE reservations
        SET status = 'APPROVED',
            approved_by = v_student_id,
            approved_at = CURRENT_TIMESTAMP
        WHERE reservation_id = v_approval_test_id;

        INSERT INTO behavioral_results
        VALUES (
            'Non-admin approval rejected',
            '23514', '00000', FALSE,
            'Non-admin approval was accepted'
        );

    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Non-admin approval rejected',
            '23514', v_state, TRUE,
            'Approval trigger checked'
        );
    END;

    ----------------------------------------------------------------
    -- 19. NON-OWNER CANNOT CANCEL ANOTHER USER'S RESERVATION
    ----------------------------------------------------------------

    INSERT INTO reservations (
        user_id, room_id, reservation_date,
        start_time, end_time, purpose,
        attendee_count, status
    )
    VALUES (
        v_student_id, v_room_id,
        CURRENT_DATE + 51,
        TIME '09:00', TIME '10:00',
        'Authorization cancellation test', 2, 'PENDING'
    )
    RETURNING reservation_id INTO v_cancellation_test_id;

    BEGIN
        UPDATE reservations
        SET status = 'CANCELLED',
            cancelled_by = v_other_student_id,
            cancelled_at = CURRENT_TIMESTAMP,
            cancellation_reason = 'Unauthorized cancellation'
        WHERE reservation_id = v_cancellation_test_id;

        INSERT INTO behavioral_results
        VALUES (
            'Non-owner cancellation rejected',
            '23514', '00000', FALSE,
            'Unauthorized cancellation accepted'
        );

    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Non-owner cancellation rejected',
            '23514', v_state, TRUE,
            'Cancellation trigger checked'
        );
    END;

    ----------------------------------------------------------------
    -- 20. STUDENT CANNOT SUBMIT FACULTY VERIFICATION
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO institutional_verifications (
            user_id, semester_id,
            verification_type, status
        )
        VALUES (
            v_student_id, v_semester_id,
            'FACULTY', 'PENDING'
        );

        INSERT INTO behavioral_results
        VALUES (
            'Student cannot submit faculty verification',
            'P0001', '00000', FALSE,
            'Mismatched type was accepted'
        );

    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Student cannot submit faculty verification',
            'P0001', v_state, v_state = 'P0001',
            'Verification trigger checked'
        );
    END;

    ----------------------------------------------------------------
    -- 21. NON-ADMIN CANNOT REVIEW INSTITUTIONAL VERIFICATION
    ----------------------------------------------------------------

    BEGIN
        INSERT INTO institutional_verifications (
            user_id, semester_id, verification_type,
            status, reviewed_by, reviewed_at, remarks
        )
        VALUES (
            v_student_id, v_semester_id, 'STUDENT',
            'APPROVED', v_student_id,
            CURRENT_TIMESTAMP, 'Unauthorized review'
        );

        INSERT INTO behavioral_results
        VALUES (
            'Non-admin institutional reviewer rejected',
            'P0001', '00000', FALSE,
            'Non-admin review was accepted'
        );

    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;

        INSERT INTO behavioral_results
        VALUES (
            'Non-admin institutional reviewer rejected',
            'P0001', v_state, v_state = 'P0001',
            'Verification reviewer trigger checked'
        );
    END;

END $$;

--------------------------------------------------------------------
-- RESULTS
--------------------------------------------------------------------

SELECT
    CASE WHEN passed THEN 'PASS' ELSE 'FAIL' END AS result,
    test_name,
    expected_state,
    actual_state,
    details
FROM behavioral_results
ORDER BY passed, test_name;

SELECT
    COUNT(*) FILTER (WHERE passed) AS passed,
    COUNT(*) FILTER (WHERE NOT passed) AS failed,
    COUNT(*) AS total
FROM behavioral_results;

ROLLBACK;
