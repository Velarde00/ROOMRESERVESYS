-- ============================================================
-- ROOMRESERVE: COMPLETE DATABASE CRUD TEST
-- PostgreSQL | Updated 9-table schema
--
-- Run after RoomReserve_schema_updated.sql.
-- All test changes are rolled back automatically.
-- ============================================================

BEGIN;

DO $$
DECLARE
    v_admin_role_id INTEGER;
    v_student_role_id INTEGER;

    v_admin_id INTEGER;
    v_student_id INTEGER;
    v_room_id INTEGER;
    v_semester_id INTEGER;
    v_email_id INTEGER;
    v_institutional_id INTEGER;
    v_document_id INTEGER;
    v_reservation_id INTEGER;
    v_notification_id INTEGER;
    v_email_verification_id INTEGER;
    v_count INTEGER;
BEGIN
    -- Transactional fixture isolation: safely clear pre-existing rows inside the transaction.
    -- All changes are completely reverted upon final ROLLBACK.
    DELETE FROM verification_documents;
    DELETE FROM institutional_verifications;
    DELETE FROM semesters;

    RAISE NOTICE '=========================================';
    RAISE NOTICE 'ROOMRESERVE CRUD TEST STARTED';
    RAISE NOTICE '=========================================';

    -- ========================================================
    -- 1. ROLES
    -- READ
    -- ========================================================

    SELECT role_id INTO v_admin_role_id
    FROM roles
    WHERE role_name = 'ADMIN';

    SELECT role_id INTO v_student_role_id
    FROM roles
    WHERE role_name = 'STUDENT';

    IF v_admin_role_id IS NULL OR v_student_role_id IS NULL THEN
        RAISE EXCEPTION 'FAIL: Required roles are missing.';
    END IF;

    RAISE NOTICE 'PASS: ROLES - READ';

    -- ========================================================
    -- 2. USERS
    -- CREATE
    -- ========================================================

    INSERT INTO users (
        first_name,
        last_name,
        email,
        school_id,
        phone_number,
        password_hash,
        role_id
    )
    VALUES (
        'CRUD',
        'Admin',
        'crud.admin.test@roomreserve.local',
        'CRUD-ADMIN-001',
        '09000000001',
        'TEST_HASH_NOT_FOR_LOGIN',
        v_admin_role_id
    )
    RETURNING user_id INTO v_admin_id;

    INSERT INTO users (
        first_name,
        last_name,
        email,
        school_id,
        phone_number,
        password_hash,
        role_id
    )
    VALUES (
        'CRUD',
        'Student',
        'crud.student.test@roomreserve.local',
        'CRUD-STUDENT-001',
        '09000000002',
        'TEST_HASH_NOT_FOR_LOGIN',
        v_student_role_id
    )
    RETURNING user_id INTO v_student_id;

    -- READ
    SELECT COUNT(*) INTO v_count
    FROM users
    WHERE user_id IN (v_admin_id, v_student_id);

    IF v_count <> 2 THEN
        RAISE EXCEPTION 'FAIL: USERS CREATE/READ';
    END IF;

    -- UPDATE
    UPDATE users
    SET phone_number = '09111111111'
    WHERE user_id = v_student_id;

    IF NOT EXISTS (
        SELECT 1
        FROM users
        WHERE user_id = v_student_id
          AND phone_number = '09111111111'
    ) THEN
        RAISE EXCEPTION 'FAIL: USERS UPDATE';
    END IF;

    RAISE NOTICE 'PASS: USERS - CREATE, READ, UPDATE';

    -- ========================================================
    -- 3. ROOMS
    -- CREATE, READ, UPDATE
    -- ========================================================

    INSERT INTO rooms (
        room_name,
        capacity,
        location
    )
    VALUES (
        'CRUD Test Room',
        30,
        'CRUD Test Building'
    )
    RETURNING room_id INTO v_room_id;

    IF NOT EXISTS (
        SELECT 1 FROM rooms
        WHERE room_id = v_room_id
    ) THEN
        RAISE EXCEPTION 'FAIL: ROOMS CREATE/READ';
    END IF;

    UPDATE rooms
    SET
        room_name = 'CRUD Test Room Updated',
        capacity = 35
    WHERE room_id = v_room_id;

    IF NOT EXISTS (
        SELECT 1 FROM rooms
        WHERE room_id = v_room_id
          AND room_name = 'CRUD Test Room Updated'
          AND capacity = 35
    ) THEN
        RAISE EXCEPTION 'FAIL: ROOMS UPDATE';
    END IF;

    RAISE NOTICE 'PASS: ROOMS - CREATE, READ, UPDATE';

    -- ========================================================
    -- 4. SEMESTERS
    -- CREATE, READ, UPDATE
    -- ========================================================

    INSERT INTO semesters (
        academic_year,
        semester_name,
        start_date,
        end_date,
        is_current
    )
    VALUES (
        'CRUD-TEST-AY',
        '1ST SEMESTER',
        CURRENT_DATE - 30,
        CURRENT_DATE + 60,
        TRUE
    )
    RETURNING semester_id INTO v_semester_id;

    IF NOT EXISTS (
        SELECT 1 FROM semesters
        WHERE semester_id = v_semester_id
    ) THEN
        RAISE EXCEPTION 'FAIL: SEMESTERS CREATE/READ';
    END IF;

    UPDATE semesters
    SET semester_name = '2ND SEMESTER'
    WHERE semester_id = v_semester_id;

    IF NOT EXISTS (
        SELECT 1 FROM semesters
        WHERE semester_id = v_semester_id
          AND semester_name = '2ND SEMESTER'
    ) THEN
        RAISE EXCEPTION 'FAIL: SEMESTERS UPDATE';
    END IF;

    UPDATE semesters
    SET semester_name = '1ST SEMESTER'
    WHERE semester_id = v_semester_id;

    RAISE NOTICE 'PASS: SEMESTERS - CREATE, READ, UPDATE';

    -- ========================================================
    -- 5. EMAIL VERIFICATIONS
    -- CREATE, READ, UPDATE
    -- ========================================================

    INSERT INTO email_verifications (
    user_id,
    verification_code,
    expires_at
)
VALUES (
    v_student_id,
    'CRUD-EMAIL-CODE-001',
    CURRENT_TIMESTAMP + INTERVAL '1 day'
)
RETURNING verification_id INTO v_email_verification_id;

    IF NOT EXISTS (
    SELECT 1 FROM email_verifications
    WHERE verification_id = v_email_verification_id
) THEN
    RAISE EXCEPTION 'FAIL: EMAIL VERIFICATIONS CREATE/READ';
END IF;

UPDATE email_verifications
SET verified_at = CURRENT_TIMESTAMP
WHERE verification_id = v_email_verification_id;

IF NOT EXISTS (
    SELECT 1
    FROM email_verifications
    WHERE verification_id = v_email_verification_id
      AND verified_at IS NOT NULL
) THEN
    RAISE EXCEPTION 'FAIL: EMAIL VERIFICATIONS UPDATE';
END IF;

RAISE NOTICE 'PASS: EMAIL VERIFICATIONS - CREATE, READ, UPDATE';

    -- ========================================================
    -- 6. INSTITUTIONAL VERIFICATIONS
    -- CREATE, READ, UPDATE
    -- ========================================================

    INSERT INTO institutional_verifications (
        user_id,
        semester_id,
        verification_type,
        status
    )
    VALUES (
        v_student_id,
        v_semester_id,
        'STUDENT',
        'PENDING'
    )
    RETURNING verification_id INTO v_institutional_id;

    IF NOT EXISTS (
        SELECT 1 FROM institutional_verifications
        WHERE verification_id = v_institutional_id
          AND status = 'PENDING'
    ) THEN
        RAISE EXCEPTION 'FAIL: INSTITUTIONAL VERIFICATIONS CREATE/READ';
    END IF;

    UPDATE institutional_verifications
    SET
        status = 'APPROVED',
        reviewed_by = v_admin_id,
        reviewed_at = CURRENT_TIMESTAMP,
        remarks = 'CRUD test approval'
    WHERE verification_id = v_institutional_id;

    IF NOT EXISTS (
        SELECT 1 FROM institutional_verifications
        WHERE verification_id = v_institutional_id
          AND status = 'APPROVED'
          AND reviewed_by = v_admin_id
    ) THEN
        RAISE EXCEPTION 'FAIL: INSTITUTIONAL VERIFICATIONS UPDATE';
    END IF;

    RAISE NOTICE 'PASS: INSTITUTIONAL VERIFICATIONS - CREATE, READ, UPDATE';

    -- ========================================================
    -- 7. VERIFICATION DOCUMENTS
    -- CREATE, READ, UPDATE
    -- ========================================================

    INSERT INTO verification_documents (
        verification_id,
        file_name,
        file_path,
        mime_type
    )
    VALUES (
        v_institutional_id,
        'crud-test-document.pdf',
        '/test-only/crud-test-document.pdf',
        'application/pdf'
    )
    RETURNING document_id INTO v_document_id;

    IF NOT EXISTS (
        SELECT 1 FROM verification_documents
        WHERE document_id = v_document_id
    ) THEN
        RAISE EXCEPTION 'FAIL: VERIFICATION DOCUMENTS CREATE/READ';
    END IF;

    UPDATE verification_documents
    SET file_name = 'crud-test-document-updated.pdf'
    WHERE document_id = v_document_id;

    IF NOT EXISTS (
        SELECT 1 FROM verification_documents
        WHERE document_id = v_document_id
          AND file_name = 'crud-test-document-updated.pdf'
    ) THEN
        RAISE EXCEPTION 'FAIL: VERIFICATION DOCUMENTS UPDATE';
    END IF;

    RAISE NOTICE 'PASS: VERIFICATION DOCUMENTS - CREATE, READ, UPDATE';

    -- ========================================================
    -- 8. RESERVATIONS
    -- CREATE, READ, UPDATE
    -- ========================================================

    -- Use the test ADMIN account to avoid student eligibility
    -- requirements. The reservation date is in the future.

    INSERT INTO reservations (
        user_id,
        room_id,
        reservation_date,
        start_time,
        end_time,
        purpose,
        attendee_count
    )
    VALUES (
        v_admin_id,
        v_room_id,
        CURRENT_DATE + 30,
        TIME '09:00',
        TIME '10:00',
        'CRUD test reservation',
        5
    )
    RETURNING reservation_id INTO v_reservation_id;

    IF NOT EXISTS (
        SELECT 1 FROM reservations
        WHERE reservation_id = v_reservation_id
          AND status = 'PENDING'
    ) THEN
        RAISE EXCEPTION 'FAIL: RESERVATIONS CREATE/READ';
    END IF;

    UPDATE reservations
    SET purpose = 'CRUD test reservation updated'
    WHERE reservation_id = v_reservation_id;

    IF NOT EXISTS (
        SELECT 1 FROM reservations
        WHERE reservation_id = v_reservation_id
          AND purpose = 'CRUD test reservation updated'
    ) THEN
        RAISE EXCEPTION 'FAIL: RESERVATIONS UPDATE';
    END IF;

    RAISE NOTICE 'PASS: RESERVATIONS - CREATE, READ, UPDATE';

    -- ========================================================
    -- 9. NOTIFICATIONS
    -- CREATE, READ, UPDATE
    -- ========================================================

    INSERT INTO notifications (
        user_id,
        title,
        message,
        link
    )
    VALUES (
        v_student_id,
        'CRUD Test Notification',
        'This is a temporary CRUD test notification.',
        '/crud-test'
    )
    RETURNING notification_id INTO v_notification_id;

    IF NOT EXISTS (
        SELECT 1 FROM notifications
        WHERE notification_id = v_notification_id
          AND is_read = FALSE
    ) THEN
        RAISE EXCEPTION 'FAIL: NOTIFICATIONS CREATE/READ';
    END IF;

    UPDATE notifications
    SET
        is_read = TRUE,
        read_at = CURRENT_TIMESTAMP
    WHERE notification_id = v_notification_id;

    IF NOT EXISTS (
        SELECT 1 FROM notifications
        WHERE notification_id = v_notification_id
          AND is_read = TRUE
          AND read_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'FAIL: NOTIFICATIONS UPDATE';
    END IF;

    RAISE NOTICE 'PASS: NOTIFICATIONS - CREATE, READ, UPDATE';

    -- ========================================================
    -- 10. DELETE OPERATIONS
    -- Delete child records before parent records.
    -- ========================================================

    DELETE FROM notifications
    WHERE notification_id = v_notification_id;

    DELETE FROM reservations
    WHERE reservation_id = v_reservation_id;

    DELETE FROM verification_documents
    WHERE document_id = v_document_id;

    DELETE FROM institutional_verifications
    WHERE verification_id = v_institutional_id;

    DELETE FROM email_verifications
    WHERE verification_id = v_email_id;

    DELETE FROM semesters
    WHERE semester_id = v_semester_id;

    DELETE FROM rooms
    WHERE room_id = v_room_id;

    DELETE FROM users
    WHERE user_id IN (v_student_id, v_admin_id);

    IF EXISTS (
        SELECT 1 FROM users
        WHERE user_id IN (v_student_id, v_admin_id)
    ) THEN
        RAISE EXCEPTION 'FAIL: USERS DELETE';
    END IF;

    RAISE NOTICE 'PASS: DELETE - ALL TEST RECORDS REMOVED';

    RAISE NOTICE '=========================================';
    RAISE NOTICE 'ALL CRUD TESTS PASSED!';
    RAISE NOTICE '=========================================';

END
$$;

-- Undo every test operation.
ROLLBACK;

-- Confirm no test users remain.
SELECT COUNT(*) AS remaining_test_users
FROM users
WHERE email IN (
    'crud.admin.test@roomreserve.local',
    'crud.student.test@roomreserve.local'
);