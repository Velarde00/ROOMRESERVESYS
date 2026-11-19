
-- =====================================================
-- ROOMRESERVE DATABASE SCHEMA (CONSOLIDATED TARGET)
-- PostgreSQL
-- =====================================================

-- Required for GiST equality comparisons on integer room_id.
CREATE EXTENSION IF NOT EXISTS btree_gist;


-- =====================================================
-- 1. ROLES
-- =====================================================

CREATE TABLE roles (
    role_id SERIAL PRIMARY KEY,
    role_name VARCHAR(50) NOT NULL UNIQUE
);

INSERT INTO roles (role_name)
VALUES
    ('ADMIN'),
    ('FACULTY'),
    ('STUDENT');


-- =====================================================
-- 2. USERS
-- =====================================================

CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    middle_name VARCHAR(100),
    email VARCHAR(255) NOT NULL,
    school_id VARCHAR(50),
    phone_number VARCHAR(20),
    password_hash TEXT NOT NULL,
    role_id INTEGER NOT NULL,
    account_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT fk_users_role
        FOREIGN KEY (role_id)
        REFERENCES roles (role_id),

    CONSTRAINT chk_account_status
        CHECK (account_status IN ('ACTIVE', 'SUSPENDED'))
);

CREATE UNIQUE INDEX users_email_lower_idx ON users (LOWER(email));

CREATE UNIQUE INDEX users_school_id_unique_idx
    ON users (school_id)
    WHERE school_id IS NOT NULL;


-- =====================================================
-- 3. ROOMS
-- =====================================================

CREATE TABLE rooms (
    room_id SERIAL PRIMARY KEY,
    room_name VARCHAR(100) NOT NULL,
    room_type VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
    capacity INTEGER NOT NULL,
    location VARCHAR(100) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT chk_room_capacity
        CHECK (capacity > 0),

    CONSTRAINT chk_room_status
        CHECK (
            status IN ('ACTIVE', 'MAINTENANCE', 'INACTIVE')
        ),

    CONSTRAINT chk_room_type
        CHECK (LENGTH(TRIM(room_type)) > 0)
);


-- =====================================================
-- 4. RESERVATIONS
-- =====================================================

CREATE TABLE reservations (
    reservation_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    room_id INTEGER NOT NULL,
    reservation_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    purpose TEXT NOT NULL,
    attendee_count INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    approved_by INTEGER,
    approved_at TIMESTAMP,
    rejected_by INTEGER,
    rejected_at TIMESTAMP,
    cancelled_by INTEGER,
    cancelled_at TIMESTAMP,
    cancellation_reason TEXT,
    rejection_reason TEXT,

    CONSTRAINT fk_reservation_user
        FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_reservation_room
        FOREIGN KEY (room_id)
        REFERENCES rooms (room_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_reservation_approved_by
        FOREIGN KEY (approved_by)
        REFERENCES users (user_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_reservation_rejected_by
        FOREIGN KEY (rejected_by)
        REFERENCES users (user_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_reservation_cancelled_by
        FOREIGN KEY (cancelled_by)
        REFERENCES users (user_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_reservation_time
        CHECK (end_time > start_time),

    CONSTRAINT chk_reservation_status
        CHECK (
            status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'DONE')
        ),

    CONSTRAINT chk_attendee_count
        CHECK (attendee_count > 0),

   CONSTRAINT chk_reservation_review_consistency
CHECK (
    (
        status = 'PENDING'
        AND approved_by IS NULL
        AND approved_at IS NULL
        AND rejected_by IS NULL
        AND rejected_at IS NULL
        AND cancelled_by IS NULL
        AND cancelled_at IS NULL
        AND rejection_reason IS NULL
        AND cancellation_reason IS NULL
    )
    OR
    (
        status = 'APPROVED'
        AND approved_by IS NOT NULL
        AND approved_at IS NOT NULL
        AND rejected_by IS NULL
        AND rejected_at IS NULL
        AND cancelled_by IS NULL
        AND cancelled_at IS NULL
        AND rejection_reason IS NULL
        AND cancellation_reason IS NULL
    )
    OR
    (
        status = 'REJECTED'
        AND approved_by IS NULL
        AND approved_at IS NULL
        AND rejected_by IS NOT NULL
        AND rejected_at IS NOT NULL
        AND cancelled_by IS NULL
        AND cancelled_at IS NULL
        AND rejection_reason IS NOT NULL
        AND LENGTH(TRIM(rejection_reason)) > 0
        AND cancellation_reason IS NULL
    )
    OR
    (
        status = 'CANCELLED'
        AND cancelled_by IS NOT NULL
        AND cancelled_at IS NOT NULL
        AND rejection_reason IS NULL
        AND cancellation_reason IS NOT NULL
        AND LENGTH(TRIM(cancellation_reason)) > 0
        AND (
            (approved_by IS NULL AND approved_at IS NULL)
            OR
            (approved_by IS NOT NULL AND approved_at IS NOT NULL)
        )
        AND rejected_by IS NULL
        AND rejected_at IS NULL
    )
    OR
    (
        status = 'DONE'
        AND approved_by IS NOT NULL
        AND approved_at IS NOT NULL
        AND rejected_by IS NULL
        AND rejected_at IS NULL
        AND cancelled_by IS NULL
        AND cancelled_at IS NULL
        AND rejection_reason IS NULL
        AND cancellation_reason IS NULL
    )
)
);
-- Only APPROVED reservations block a room/time slot.
-- PENDING reservations may overlap until one is approved.
-- REJECTED and CANCELLED reservations release the slot.
-- The '[)' range allows back-to-back reservations.

ALTER TABLE reservations
ADD CONSTRAINT no_overlapping_reservations
EXCLUDE USING gist (
    room_id WITH =,
    tsrange(
        reservation_date + start_time,
        reservation_date + end_time,
        '[)'
    ) WITH &&
)
WHERE (status = 'APPROVED');

-- =====================================================
-- 5. EMAIL VERIFICATIONS
-- =====================================================

CREATE TABLE email_verifications (
    verification_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    verification_code VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    verified_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_email_verification_user
        FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE
);

CREATE INDEX email_verifications_user_idx
    ON email_verifications (user_id, created_at DESC);


-- =====================================================
-- 6. SEMESTERS
-- =====================================================

CREATE TABLE semesters (
    semester_id SERIAL PRIMARY KEY,
    academic_year VARCHAR(20) NOT NULL,
    semester_name VARCHAR(30) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_semester_name
        CHECK (
            semester_name IN (
                '1ST SEMESTER',
                '2ND SEMESTER',
                'SUMMER'
            )
        ),

    CONSTRAINT chk_semester_dates
        CHECK (end_date > start_date),

    CONSTRAINT uq_academic_semester
        UNIQUE (academic_year, semester_name)
);

-- Only one semester can be current at a time.
CREATE UNIQUE INDEX semesters_one_current_idx
    ON semesters (is_current)
    WHERE is_current = TRUE;

ALTER TABLE semesters
ADD CONSTRAINT no_overlapping_semesters
EXCLUDE USING gist (daterange(start_date, end_date, '[)') WITH &&);

CREATE TABLE semester_archives (
    semester_id INTEGER PRIMARY KEY REFERENCES semesters (semester_id) ON DELETE CASCADE,
    is_archived BOOLEAN NOT NULL DEFAULT TRUE,
    archived_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_by INTEGER REFERENCES users (user_id) ON DELETE SET NULL
);

-- Trigger: Prevent a semester from being active current and archived simultaneously
CREATE OR REPLACE FUNCTION fn_trg_check_semester_archive_not_current()
RETURNS TRIGGER AS $$
DECLARE
    v_is_current BOOLEAN;
BEGIN
    IF TG_TABLE_NAME = 'semester_archives' THEN
        IF NEW.is_archived = TRUE THEN
            SELECT is_current INTO v_is_current FROM semesters WHERE semester_id = NEW.semester_id;
            IF v_is_current = TRUE THEN
                RAISE EXCEPTION 'A semester cannot be archived while marked as the active current semester.';
            END IF;
        END IF;
    ELSIF TG_TABLE_NAME = 'semesters' AND NEW.is_current = TRUE THEN
        IF EXISTS (
            SELECT 1
            FROM semester_archives
            WHERE semester_id = NEW.semester_id
              AND is_archived = TRUE
        ) THEN
            RAISE EXCEPTION 'An archived semester cannot be marked as the active current semester.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_semester_archive_not_current ON semester_archives;
CREATE TRIGGER trg_check_semester_archive_not_current
    BEFORE INSERT OR UPDATE ON semester_archives
    FOR EACH ROW
    EXECUTE FUNCTION fn_trg_check_semester_archive_not_current();

DROP TRIGGER IF EXISTS trg_check_current_semester_not_archived ON semesters;
CREATE TRIGGER trg_check_current_semester_not_archived
    BEFORE INSERT OR UPDATE OF is_current ON semesters
    FOR EACH ROW
    EXECUTE FUNCTION fn_trg_check_semester_archive_not_current();


-- =====================================================
-- 7. INSTITUTIONAL VERIFICATIONS
-- =====================================================

CREATE TABLE institutional_verifications (
    verification_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    semester_id INTEGER NOT NULL,
    verification_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by INTEGER,
    reviewed_at TIMESTAMP,
    remarks TEXT,

    CONSTRAINT fk_institutional_verification_user
        FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_institutional_verification_semester
        FOREIGN KEY (semester_id)
        REFERENCES semesters (semester_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_institutional_verification_reviewer
        FOREIGN KEY (reviewed_by)
        REFERENCES users (user_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_verification_type
        CHECK (
            verification_type IN ('STUDENT', 'FACULTY')
        ),

    CONSTRAINT chk_institutional_verification_status
        CHECK (
            status IN ('PENDING', 'APPROVED', 'REJECTED')
        ),

    -- Pending requests must not have review information.
    -- Approved/rejected requests must have both reviewer and timestamp.
    CONSTRAINT chk_verification_review_consistency
        CHECK (
            (
                status = 'PENDING'
                AND reviewed_by IS NULL
                AND reviewed_at IS NULL
            )
            OR
            (
                status IN ('APPROVED', 'REJECTED')
                AND reviewed_by IS NOT NULL
                AND reviewed_at IS NOT NULL
            )
        )
);

-- Prevent multiple active verification submissions
-- for the same user, verification type, and semester.
-- Rejected requests can be resubmitted.

CREATE UNIQUE INDEX institutional_verifications_one_active_idx
    ON institutional_verifications (
        user_id,
        verification_type,
        semester_id
    )
    WHERE status IN ('PENDING', 'APPROVED');

CREATE INDEX institutional_verifications_user_idx
    ON institutional_verifications (user_id, submitted_at DESC);

CREATE INDEX institutional_verifications_review_idx
    ON institutional_verifications (status, submitted_at ASC);

CREATE INDEX institutional_verifications_semester_idx
    ON institutional_verifications (semester_id);

CREATE INDEX institutional_verifications_reviewer_idx
    ON institutional_verifications (reviewed_by);



-- =====================================================
-- 8. VERIFICATION DOCUMENTS
-- =====================================================

CREATE TABLE verification_documents (
    document_id SERIAL PRIMARY KEY,
    verification_id INTEGER NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_verification_document
        FOREIGN KEY (verification_id)
        REFERENCES institutional_verifications (verification_id)
        ON DELETE CASCADE
);

CREATE INDEX verification_documents_verification_idx
    ON verification_documents (verification_id);


-- =====================================================
-- 9. NOTIFICATIONS
-- =====================================================

CREATE TABLE notifications (
    notification_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    title VARCHAR(120) NOT NULL,
    message TEXT NOT NULL,
    link VARCHAR(255) NOT NULL DEFAULT '/my-reservations',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP,

    CONSTRAINT fk_notifications_user
        FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE
);

CREATE INDEX notifications_user_created_idx
    ON notifications (user_id, created_at DESC);


-- =====================================================
-- 10. TRIGGER: VERIFY REVIEWER IS AN ADMIN
-- =====================================================

CREATE OR REPLACE FUNCTION check_institutional_verification_reviewer()
RETURNS TRIGGER AS $$
BEGIN
    -- Ensure the submitted verification type matches the user's role.
    IF NOT EXISTS (
        SELECT 1
        FROM users u
        JOIN roles r ON r.role_id = u.role_id
        WHERE u.user_id = NEW.user_id
          AND r.role_name = NEW.verification_type
    ) THEN
        RAISE EXCEPTION
            'Verification type must match the user account role.';
    END IF;

    -- Only an ADMIN may review institutional verifications.
    IF NEW.reviewed_by IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1
            FROM users u
            JOIN roles r ON r.role_id = u.role_id
            WHERE u.user_id = NEW.reviewed_by
              AND r.role_name = 'ADMIN'
        ) THEN
            RAISE EXCEPTION
                'Only ADMIN accounts can review institutional verifications.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_check_institutional_verification_reviewer
BEFORE INSERT OR UPDATE
ON institutional_verifications
FOR EACH ROW
EXECUTE FUNCTION check_institutional_verification_reviewer();


-- =====================================================
-- 12. TRIGGER: AUTOMATICALLY UPDATE updated_at
-- =====================================================

CREATE OR REPLACE FUNCTION update_reservation_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_reservation_timestamp
BEFORE UPDATE
ON reservations
FOR EACH ROW
EXECUTE FUNCTION update_reservation_timestamp();


-- =====================================================
-- 13. TRIGGERS: RESERVATION ELIGIBILITY AND ADMIN ACTIONS
-- =====================================================

CREATE INDEX reservations_user_idx ON reservations (user_id);
CREATE INDEX reservations_room_idx ON reservations (room_id);
CREATE INDEX reservations_approved_by_idx ON reservations (approved_by);
CREATE INDEX reservations_rejected_by_idx ON reservations (rejected_by);
CREATE INDEX reservations_cancelled_by_idx ON reservations (cancelled_by);
CREATE INDEX reservations_status_date_idx ON reservations (status, reservation_date, end_time);
CREATE INDEX users_role_idx ON users (role_id);

CREATE TABLE reservation_suggestions (
    suggestion_id SERIAL PRIMARY KEY,
    reservation_id INTEGER NOT NULL,
    room_id INTEGER NOT NULL,
    suggested_date DATE NOT NULL,
    suggested_start_time TIME NOT NULL,
    suggested_end_time TIME NOT NULL,
    message TEXT,
    created_by INTEGER NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    used_at TIMESTAMP,
    used_by INTEGER,

    CONSTRAINT fk_suggestion_reservation
        FOREIGN KEY (reservation_id)
        REFERENCES reservations (reservation_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_suggestion_room
        FOREIGN KEY (room_id)
        REFERENCES rooms (room_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_suggestion_creator
        FOREIGN KEY (created_by)
        REFERENCES users (user_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_suggestion_user
        FOREIGN KEY (used_by)
        REFERENCES users (user_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_suggestion_time
        CHECK (suggested_end_time > suggested_start_time)
);

CREATE INDEX reservation_suggestions_reservation_idx
    ON reservation_suggestions (reservation_id, created_at DESC);

CREATE OR REPLACE FUNCTION check_reservation_eligibility()
RETURNS TRIGGER AS $$
DECLARE
    v_capacity INTEGER;
    v_room_status VARCHAR(20);
    v_user_status VARCHAR(20);
    v_role_name VARCHAR(50);
    v_current_semester_id INTEGER;
BEGIN
    IF NEW.status NOT IN ('PENDING', 'APPROVED') THEN
        RETURN NEW;
    END IF;

    SELECT capacity, status INTO v_capacity, v_room_status
    FROM rooms WHERE room_id = NEW.room_id FOR SHARE;
    IF NOT FOUND OR v_room_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Room is not available for reservations.' USING ERRCODE = '23514';
    END IF;

    SELECT u.account_status, r.role_name INTO v_user_status, v_role_name
    FROM users u JOIN roles r ON r.role_id = u.role_id
    WHERE u.user_id = NEW.user_id FOR SHARE OF u;
    IF NOT FOUND OR v_user_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'User account is not active.' USING ERRCODE = '23514';
    END IF;

    IF NEW.reservation_date < CURRENT_DATE
       OR (NEW.reservation_date = CURRENT_DATE AND NEW.start_time <= LOCALTIME) THEN
        RAISE EXCEPTION 'Reservations cannot be made for a start time in the past.' USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
        SELECT 1
        FROM semesters
        WHERE is_current = TRUE
          AND NEW.reservation_date >= start_date
          AND NEW.reservation_date < end_date
    ) THEN
        RAISE EXCEPTION 'Reservation date must be within the current semester.' USING ERRCODE = '23514';
    END IF;
    IF NEW.attendee_count > v_capacity THEN
        RAISE EXCEPTION 'Attendee count (%) exceeds room capacity (%).', NEW.attendee_count, v_capacity
            USING ERRCODE = '23514';
    END IF;

   IF v_role_name IN ('STUDENT', 'FACULTY') THEN

    -- Require verified email.
    IF NOT EXISTS (
        SELECT 1
        FROM email_verifications ev
        WHERE ev.user_id = NEW.user_id
          AND ev.verified_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Email address has not been verified.'
            USING ERRCODE = '23514';
    END IF;

    -- Require current semester.
    SELECT semester_id INTO v_current_semester_id
    FROM semesters
    WHERE is_current = TRUE;
        IF v_current_semester_id IS NULL OR NOT EXISTS (
            SELECT 1 FROM institutional_verifications iv
            WHERE iv.user_id = NEW.user_id AND iv.verification_type = v_role_name
              AND iv.status = 'APPROVED' AND iv.semester_id = v_current_semester_id
        ) THEN
            RAISE EXCEPTION 'Account is not approved for institutional reservations in the current semester.'
                USING ERRCODE = '23514';
        END IF;
    ELSIF v_role_name <> 'ADMIN' THEN
        RAISE EXCEPTION 'This account role cannot make reservations.' USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_reservation_eligibility ON reservations;
CREATE TRIGGER trg_check_reservation_eligibility
BEFORE INSERT OR UPDATE ON reservations
FOR EACH ROW EXECUTE FUNCTION check_reservation_eligibility();

CREATE OR REPLACE FUNCTION check_reservation_admin_actions()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.approved_by IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM users u JOIN roles r ON r.role_id = u.role_id
        WHERE u.user_id = NEW.approved_by AND r.role_name = 'ADMIN'
    ) THEN
        RAISE EXCEPTION 'Only administrators can approve reservations.' USING ERRCODE = '23514';
    END IF;
    IF NEW.rejected_by IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM users u JOIN roles r ON r.role_id = u.role_id
        WHERE u.user_id = NEW.rejected_by AND r.role_name = 'ADMIN'
    ) THEN
        RAISE EXCEPTION 'Only administrators can reject reservations.' USING ERRCODE = '23514';
    END IF;
    IF NEW.cancelled_by IS NOT NULL AND NEW.cancelled_by <> NEW.user_id AND NOT EXISTS (
        SELECT 1 FROM users u JOIN roles r ON r.role_id = u.role_id
        WHERE u.user_id = NEW.cancelled_by AND r.role_name = 'ADMIN'
    ) THEN
        RAISE EXCEPTION 'Only the reservation owner or an administrator can cancel.' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_check_reservation_admin_actions
BEFORE INSERT OR UPDATE ON reservations
FOR EACH ROW EXECUTE FUNCTION check_reservation_admin_actions();

CREATE OR REPLACE FUNCTION prevent_invalid_room_capacity_update()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.capacity < OLD.capacity AND EXISTS (
        SELECT 1 FROM reservations
        WHERE room_id = OLD.room_id AND status IN ('PENDING', 'APPROVED')
          AND attendee_count > NEW.capacity
    ) THEN
        RAISE EXCEPTION 'Cannot reduce room capacity below an existing pending or approved reservation attendee count.'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_prevent_invalid_room_capacity_update
BEFORE UPDATE OF capacity ON rooms
FOR EACH ROW EXECUTE FUNCTION prevent_invalid_room_capacity_update();


-- =====================================================
-- 14. PASSWORD RESETS
-- =====================================================

CREATE TABLE password_resets (
    reset_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    reset_token VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX password_resets_user_idx ON password_resets (user_id, created_at DESC);
CREATE INDEX password_resets_token_idx ON password_resets (reset_token);


-- =====================================================
-- 15. RESERVATION STATUS AUDIT HISTORY
-- =====================================================

CREATE TABLE reservation_status_history (
    history_id SERIAL PRIMARY KEY,
    reservation_id INTEGER NOT NULL REFERENCES reservations (reservation_id) ON DELETE CASCADE,
    old_status VARCHAR(20),
    new_status VARCHAR(20) NOT NULL,
    changed_by INTEGER REFERENCES users (user_id) ON DELETE SET NULL,
    reason TEXT,
    actor_role VARCHAR(50) DEFAULT 'UNKNOWN',
    metadata JSONB DEFAULT '{}'::jsonb,
    changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX reservation_status_history_res_idx ON reservation_status_history (reservation_id, changed_at DESC);


-- =====================================================
-- 16. PERSISTENT SESSIONS
-- =====================================================

CREATE TABLE session (
    sid VARCHAR NOT NULL COLLATE "default" PRIMARY KEY,
    sess JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL
);

CREATE INDEX IDX_session_expire ON session (expire);

-- =====================================================
-- 17. ADMIN AUDIT LOGS
-- =====================================================

CREATE TABLE admin_audit_logs (
    log_id BIGSERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users (user_id) ON DELETE SET NULL,
    action_type VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id VARCHAR(100),
    details JSONB DEFAULT '{}'::jsonb,
    ip_address VARCHAR(50),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_admin_audit_action ON admin_audit_logs (action_type, created_at DESC);
CREATE INDEX idx_admin_audit_entity ON admin_audit_logs (entity_type, entity_id);

-- =====================================================
-- 18. ROOM BLACKOUTS
-- =====================================================

CREATE TABLE room_blackouts (
    blackout_id SERIAL PRIMARY KEY,
    room_id INTEGER NOT NULL REFERENCES rooms (room_id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    start_time TIME DEFAULT '00:00:00',
    end_time TIME DEFAULT '23:59:59',
    reason TEXT NOT NULL,
    created_by INTEGER REFERENCES users (user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_blackout_dates CHECK (end_date >= start_date),
    CONSTRAINT chk_blackout_chronology CHECK (start_date + start_time < end_date + end_time),
    CONSTRAINT no_overlapping_room_blackouts EXCLUDE USING gist (
        room_id WITH =,
        tsrange(start_date + start_time, end_date + end_time) WITH &&
    )
);

CREATE INDEX idx_room_blackouts_dates ON room_blackouts (room_id, start_date, end_date);

-- =====================================================
-- 19. AUTOMATED RESERVATION AUDIT TRIGGER
-- =====================================================

CREATE OR REPLACE FUNCTION fn_trg_log_reservation_status_change()
RETURNS TRIGGER AS $$
DECLARE
    v_changed_by INT;
    v_reason TEXT;
    v_role VARCHAR(50);
BEGIN
    IF (TG_OP = 'INSERT') OR (OLD.status IS DISTINCT FROM NEW.status) THEN
        IF NEW.status = 'APPROVED' THEN
            v_changed_by := NEW.approved_by;
            v_reason := 'Reservation approved';
        ELSIF NEW.status = 'REJECTED' THEN
            v_changed_by := NEW.rejected_by;
            v_reason := NEW.rejection_reason;
        ELSIF NEW.status = 'CANCELLED' THEN
            v_changed_by := COALESCE(NEW.cancelled_by, NEW.user_id);
            v_reason := NEW.cancellation_reason;
        ELSIF NEW.status = 'DONE' THEN
            v_changed_by := NULL;
            v_reason := 'Reservation completed';
        ELSE
            v_changed_by := NEW.user_id;
            v_reason := 'Initial reservation request';
        END IF;

        IF v_changed_by IS NOT NULL THEN
            SELECT r.role_name INTO v_role
            FROM users u
            JOIN roles r ON r.role_id = u.role_id
            WHERE u.user_id = v_changed_by;
        ELSE
            v_role := 'SYSTEM';
        END IF;

        INSERT INTO reservation_status_history (
            reservation_id,
            old_status,
            new_status,
            changed_by,
            reason,
            actor_role,
            metadata
        ) VALUES (
            NEW.reservation_id,
            CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.status END,
            NEW.status,
            v_changed_by,
            v_reason,
            COALESCE(v_role, 'UNKNOWN'),
            jsonb_build_object(
                'room_id', NEW.room_id,
                'reservation_date', NEW.reservation_date,
                'start_time', NEW.start_time,
                'end_time', NEW.end_time,
                'attendee_count', NEW.attendee_count,
                'trigger_op', TG_OP
            )
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_reservation_status_audit_log ON reservations;
CREATE TRIGGER trg_reservation_status_audit_log
    AFTER INSERT OR UPDATE OF status ON reservations
    FOR EACH ROW
    EXECUTE FUNCTION fn_trg_log_reservation_status_change();

-- End of consolidated RoomReserve schema.

-- =====================================================
-- 21. MULTI-COLLEGE SYSTEM & SUPER ADMIN
-- =====================================================

INSERT INTO roles (role_name) VALUES ('SUPER_ADMIN') ON CONFLICT (role_name) DO NOTHING;

CREATE TABLE IF NOT EXISTS colleges (
    college_id SERIAL PRIMARY KEY,
    college_name VARCHAR(150) NOT NULL UNIQUE,
    college_code VARCHAR(20) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS departments (
    department_id SERIAL PRIMARY KEY,
    college_id INTEGER NOT NULL REFERENCES colleges(college_id) ON DELETE CASCADE,
    department_name VARCHAR(150) NOT NULL,
    program_code VARCHAR(20) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_college_program UNIQUE (college_id, program_code)
);

CREATE INDEX IF NOT EXISTS idx_departments_college_id ON departments (college_id);

CREATE TABLE IF NOT EXISTS super_admins (
    user_id INTEGER PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS college_admins (
    college_id INTEGER PRIMARY KEY REFERENCES colleges(college_id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    assigned_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS user_colleges (
    user_id INTEGER PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    college_id INTEGER REFERENCES colleges(college_id) ON DELETE SET NULL,
    department_id INTEGER REFERENCES departments(department_id) ON DELETE SET NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_colleges_college ON user_colleges (college_id);
CREATE INDEX IF NOT EXISTS idx_user_colleges_dept ON user_colleges (department_id);

CREATE TABLE IF NOT EXISTS room_details (
    room_id INTEGER PRIMARY KEY REFERENCES rooms(room_id) ON DELETE CASCADE,
    college_id INTEGER REFERENCES colleges(college_id) ON DELETE SET NULL,
    amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_room_details_college ON room_details (college_id);
CREATE INDEX IF NOT EXISTS idx_room_details_amenities ON room_details USING gin (amenities);

CREATE TABLE IF NOT EXISTS institutional_verification_colleges (
    verification_id INTEGER PRIMARY KEY REFERENCES institutional_verifications(verification_id) ON DELETE CASCADE,
    college_id INTEGER REFERENCES colleges(college_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_iv_colleges_college ON institutional_verification_colleges (college_id);

CREATE TABLE IF NOT EXISTS entity_change_logs (
    log_id BIGSERIAL PRIMARY KEY,
    table_name VARCHAR(50) NOT NULL,
    record_id VARCHAR(50) NOT NULL,
    action VARCHAR(20) NOT NULL,
    changed_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    old_data JSONB,
    new_data JSONB,
    ip_address VARCHAR(45),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_change_logs_table_record ON entity_change_logs (table_name, record_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_change_logs_actor ON entity_change_logs (changed_by, changed_at DESC);

-- =====================================================
-- 22. QR CHECK-IN, ROOM KEYS, AND STATUS TRACKING
-- =====================================================

CREATE TABLE IF NOT EXISTS reservation_lifecycle (
    reservation_id INTEGER PRIMARY KEY REFERENCES reservations(reservation_id) ON DELETE CASCADE,
    reservation_status VARCHAR(20) NOT NULL DEFAULT 'APPROVED'
        CHECK (reservation_status IN ('PENDING', 'APPROVED', 'CHECKED_IN', 'CHECKED_OUT', 'NO_SHOW', 'CANCELLED', 'DONE', 'REJECTED')),
    actual_checkin_time TIMESTAMPTZ,
    actual_checkout_time TIMESTAMPTZ,
    qr_token VARCHAR(64) NOT NULL UNIQUE,
    checkin_grace_minutes INTEGER NOT NULL DEFAULT 15,
    no_show_recorded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_res_lifecycle_status ON reservation_lifecycle (reservation_status);
CREATE INDEX IF NOT EXISTS idx_res_lifecycle_qr_token ON reservation_lifecycle (qr_token);

CREATE TABLE IF NOT EXISTS room_keys (
    key_id SERIAL PRIMARY KEY,
    room_id INTEGER NOT NULL REFERENCES rooms(room_id) ON DELETE CASCADE,
    key_code VARCHAR(100) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE'
        CHECK (status IN ('AVAILABLE', 'RELEASED', 'RETURNED', 'OVERDUE')),
    current_reservation_id INTEGER REFERENCES reservations(reservation_id) ON DELETE SET NULL,
    released_to INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    released_at TIMESTAMPTZ,
    returned_at TIMESTAMPTZ,
    is_late_return BOOLEAN NOT NULL DEFAULT FALSE,
    late_minutes INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_room_keys_room_id ON room_keys (room_id);
CREATE INDEX IF NOT EXISTS idx_room_keys_status ON room_keys (status);
CREATE INDEX IF NOT EXISTS idx_room_keys_current_res ON room_keys (current_reservation_id);

CREATE TABLE IF NOT EXISTS qr_scan_logs (
    scan_id BIGSERIAL PRIMARY KEY,
    reservation_id INTEGER NOT NULL REFERENCES reservations(reservation_id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    scan_type VARCHAR(20) NOT NULL CHECK (scan_type IN ('CHECK_IN', 'CHECK_OUT')),
    qr_token VARCHAR(64) NOT NULL,
    scanned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ip_address VARCHAR(45),
    user_agent TEXT,
    is_successful BOOLEAN NOT NULL DEFAULT TRUE,
    failure_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_qr_scan_logs_reservation ON qr_scan_logs (reservation_id, scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_qr_scan_logs_user ON qr_scan_logs (user_id, scanned_at DESC);


