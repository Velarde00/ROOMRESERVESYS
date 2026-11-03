-- Reservation lifecycle migration.
-- Run as the PostgreSQL owner/administrator for the RoomReserve database.

ALTER TABLE rooms
    ADD COLUMN room_type VARCHAR(50) NOT NULL DEFAULT 'GENERAL';

ALTER TABLE rooms
    ADD CONSTRAINT chk_room_type
    CHECK (LENGTH(TRIM(room_type)) > 0);

ALTER TABLE reservations
    DROP CONSTRAINT chk_reservation_status;

ALTER TABLE reservations
    ADD CONSTRAINT chk_reservation_status
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'DONE'));

ALTER TABLE reservations
    DROP CONSTRAINT chk_reservation_review_consistency;

ALTER TABLE reservations
    ADD CONSTRAINT chk_reservation_review_consistency
    CHECK (
        (
            status = 'PENDING'
            AND approved_by IS NULL AND approved_at IS NULL
            AND rejected_by IS NULL AND rejected_at IS NULL
            AND cancelled_by IS NULL AND cancelled_at IS NULL
            AND rejection_reason IS NULL AND cancellation_reason IS NULL
        )
        OR (
            status IN ('APPROVED', 'DONE')
            AND approved_by IS NOT NULL AND approved_at IS NOT NULL
            AND rejected_by IS NULL AND rejected_at IS NULL
            AND cancelled_by IS NULL AND cancelled_at IS NULL
            AND rejection_reason IS NULL AND cancellation_reason IS NULL
        )
        OR (
            status = 'REJECTED'
            AND approved_by IS NULL AND approved_at IS NULL
            AND rejected_by IS NOT NULL AND rejected_at IS NOT NULL
            AND cancelled_by IS NULL AND cancelled_at IS NULL
            AND rejection_reason IS NOT NULL
            AND LENGTH(TRIM(rejection_reason)) > 0
            AND cancellation_reason IS NULL
        )
        OR (
            status = 'CANCELLED'
            AND cancelled_by IS NOT NULL AND cancelled_at IS NOT NULL
            AND rejection_reason IS NULL
            AND cancellation_reason IS NOT NULL
            AND LENGTH(TRIM(cancellation_reason)) > 0
            AND (
                (approved_by IS NULL AND approved_at IS NULL)
                OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)
            )
            AND rejected_by IS NULL AND rejected_at IS NULL
        )
    );

CREATE INDEX reservations_status_date_idx
    ON reservations (status, reservation_date, end_time);

CREATE TABLE reservation_suggestions (
    suggestion_id SERIAL PRIMARY KEY,
    reservation_id INTEGER NOT NULL
        REFERENCES reservations (reservation_id) ON DELETE CASCADE,
    room_id INTEGER NOT NULL
        REFERENCES rooms (room_id) ON DELETE RESTRICT,
    suggested_date DATE NOT NULL,
    suggested_start_time TIME NOT NULL,
    suggested_end_time TIME NOT NULL,
    message TEXT,
    created_by INTEGER NOT NULL
        REFERENCES users (user_id) ON DELETE RESTRICT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    used_at TIMESTAMP,
    used_by INTEGER
        REFERENCES users (user_id) ON DELETE RESTRICT,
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

    SELECT semester_id INTO v_current_semester_id
    FROM semesters
    WHERE is_current = TRUE
      AND NEW.reservation_date >= start_date
      AND NEW.reservation_date < end_date;
    IF v_current_semester_id IS NULL THEN
        RAISE EXCEPTION 'Reservation date must be within the current semester.' USING ERRCODE = '23514';
    END IF;

    IF NEW.attendee_count > v_capacity THEN
        RAISE EXCEPTION 'Attendee count exceeds room capacity.' USING ERRCODE = '23514';
    END IF;

    IF v_role_name IN ('STUDENT', 'FACULTY') THEN
        IF NOT EXISTS (
            SELECT 1 FROM email_verifications ev
            WHERE ev.user_id = NEW.user_id AND ev.verified_at IS NOT NULL
        ) THEN
            RAISE EXCEPTION 'Email address has not been verified.' USING ERRCODE = '23514';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM institutional_verifications iv
            WHERE iv.user_id = NEW.user_id
              AND iv.verification_type = v_role_name
              AND iv.status = 'APPROVED'
              AND iv.semester_id = v_current_semester_id
        ) THEN
            RAISE EXCEPTION 'Account is not approved for institutional reservations.' USING ERRCODE = '23514';
        END IF;
    ELSIF v_role_name <> 'ADMIN' THEN
        RAISE EXCEPTION 'This account role cannot make reservations.' USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
