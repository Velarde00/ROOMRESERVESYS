-- ============================================================================
-- Migration 003: Reservation Lifecycle, Suggestions & Constraint Guarantees
-- Adds DONE status, rejected_by/at, suggestions, exclusion constraint, triggers
-- ============================================================================

-- 0. Safely rename legacy faculty_requests table if migrating from older dump
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'faculty_requests'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'faculty_requests_legacy'
    ) THEN
        ALTER TABLE public.faculty_requests RENAME TO faculty_requests_legacy;
    END IF;
END $$;

-- 1. Room Type Column & Constraint
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'rooms' AND column_name = 'room_type'
    ) THEN
        ALTER TABLE public.rooms
            ADD COLUMN room_type VARCHAR(50) NOT NULL DEFAULT 'GENERAL';
    END IF;
END $$;

ALTER TABLE public.rooms
    DROP CONSTRAINT IF EXISTS chk_room_type;

ALTER TABLE public.rooms
    ADD CONSTRAINT chk_room_type
    CHECK (LENGTH(TRIM(room_type)) > 0);

-- 2. Reservation Lifecycle Columns
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'reservations' AND column_name = 'rejected_by'
    ) THEN
        ALTER TABLE public.reservations
            ADD COLUMN rejected_by INTEGER REFERENCES public.users (user_id) ON DELETE RESTRICT;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'reservations' AND column_name = 'rejected_at'
    ) THEN
        ALTER TABLE public.reservations
            ADD COLUMN rejected_at TIMESTAMP;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'reservations' AND column_name = 'rejection_reason'
    ) THEN
        ALTER TABLE public.reservations
            ADD COLUMN rejection_reason TEXT;
    END IF;
END $$;

-- 2b. Defensive data cleanup for legacy databases before applying constraints
UPDATE public.reservations
SET status = 'CANCELLED'
WHERE status NOT IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'DONE');

UPDATE public.reservations
SET attendee_count = 1
WHERE attendee_count IS NULL OR attendee_count <= 0;

-- Clean rejected reservations missing metadata
UPDATE public.reservations
SET rejection_reason = 'Administrative rejection (legacy migration default)',
    rejected_at = COALESCE(rejected_at, updated_at, created_at),
    rejected_by = COALESCE(rejected_by, (SELECT user_id FROM public.users WHERE role_id = (SELECT role_id FROM public.roles WHERE role_name = 'ADMIN' LIMIT 1) LIMIT 1))
WHERE status = 'REJECTED' AND (rejection_reason IS NULL OR LENGTH(TRIM(rejection_reason)) = 0 OR rejected_by IS NULL OR rejected_at IS NULL);

-- Clean cancelled reservations missing metadata
UPDATE public.reservations
SET cancellation_reason = 'Cancelled by user or administrator (legacy migration default)',
    cancelled_at = COALESCE(cancelled_at, updated_at, created_at),
    cancelled_by = COALESCE(cancelled_by, user_id)
WHERE status = 'CANCELLED' AND (cancellation_reason IS NULL OR LENGTH(TRIM(cancellation_reason)) = 0 OR cancelled_by IS NULL OR cancelled_at IS NULL);

-- Clean approved reservations missing approved_by/at
UPDATE public.reservations
SET approved_by = COALESCE(approved_by, (SELECT user_id FROM public.users WHERE role_id = (SELECT role_id FROM public.roles WHERE role_name = 'ADMIN' LIMIT 1) LIMIT 1)),
    approved_at = COALESCE(approved_at, created_at)
WHERE status IN ('APPROVED', 'DONE') AND (approved_by IS NULL OR approved_at IS NULL);

-- 3. Update chk_reservation_status to include DONE
ALTER TABLE public.reservations
    DROP CONSTRAINT IF EXISTS chk_reservation_status;

ALTER TABLE public.reservations
    ADD CONSTRAINT chk_reservation_status
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'DONE'));

-- 4. Update chk_reservation_review_consistency
ALTER TABLE public.reservations
    DROP CONSTRAINT IF EXISTS chk_reservation_review_consistency;

ALTER TABLE public.reservations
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

-- 5. Approved Reservation Overlap Exclusion Constraint
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'no_overlapping_reservations'
          AND connamespace = 'public'::regnamespace
    ) THEN
        ALTER TABLE public.reservations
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
    END IF;
END $$;

-- 6. Reservation Indexes
CREATE INDEX IF NOT EXISTS reservations_approved_by_idx ON public.reservations (approved_by);
CREATE INDEX IF NOT EXISTS reservations_rejected_by_idx ON public.reservations (rejected_by);
CREATE INDEX IF NOT EXISTS reservations_cancelled_by_idx ON public.reservations (cancelled_by);
CREATE INDEX IF NOT EXISTS reservations_status_date_idx
    ON public.reservations (status, reservation_date, end_time);

-- 7. Reservation Suggestions Table
CREATE TABLE IF NOT EXISTS public.reservation_suggestions (
    suggestion_id SERIAL PRIMARY KEY,
    reservation_id INTEGER NOT NULL
        REFERENCES public.reservations (reservation_id) ON DELETE CASCADE,
    room_id INTEGER NOT NULL
        REFERENCES public.rooms (room_id) ON DELETE RESTRICT,
    suggested_date DATE NOT NULL,
    suggested_start_time TIME NOT NULL,
    suggested_end_time TIME NOT NULL,
    message TEXT,
    created_by INTEGER NOT NULL
        REFERENCES public.users (user_id) ON DELETE RESTRICT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    used_at TIMESTAMP,
    used_by INTEGER
        REFERENCES public.users (user_id) ON DELETE RESTRICT,
    CONSTRAINT chk_suggestion_time
        CHECK (suggested_end_time > suggested_start_time)
);

CREATE INDEX IF NOT EXISTS reservation_suggestions_reservation_idx
    ON public.reservation_suggestions (reservation_id, created_at DESC);

-- 8. Trigger: Automatically update updated_at on reservations
CREATE OR REPLACE FUNCTION public.update_reservation_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_reservation_timestamp ON public.reservations;
CREATE TRIGGER trg_update_reservation_timestamp
BEFORE UPDATE ON public.reservations
FOR EACH ROW EXECUTE FUNCTION public.update_reservation_timestamp();

-- 9. Trigger: Check reservation eligibility before insert or update
CREATE OR REPLACE FUNCTION public.check_reservation_eligibility()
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
    FROM public.rooms WHERE room_id = NEW.room_id FOR SHARE;
    IF NOT FOUND OR v_room_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Room is not available for reservations.' USING ERRCODE = '23514';
    END IF;

    SELECT u.account_status, r.role_name INTO v_user_status, v_role_name
    FROM public.users u JOIN public.roles r ON r.role_id = u.role_id
    WHERE u.user_id = NEW.user_id FOR SHARE OF u;
    IF NOT FOUND OR v_user_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'User account is not active.' USING ERRCODE = '23514';
    END IF;

    IF NEW.reservation_date < CURRENT_DATE
       OR (NEW.reservation_date = CURRENT_DATE AND NEW.start_time <= LOCALTIME) THEN
        RAISE EXCEPTION 'Reservations cannot be made for a start time in the past.' USING ERRCODE = '23514';
    END IF;

    SELECT semester_id INTO v_current_semester_id
    FROM public.semesters
    WHERE is_current = TRUE
      AND NEW.reservation_date >= start_date
      AND NEW.reservation_date < end_date;
    IF v_current_semester_id IS NULL THEN
        RAISE EXCEPTION 'Reservation date must be within the current semester.' USING ERRCODE = '23514';
    END IF;

    IF NEW.attendee_count > v_capacity THEN
        RAISE EXCEPTION 'Attendee count (%) exceeds room capacity (%).', NEW.attendee_count, v_capacity
            USING ERRCODE = '23514';
    END IF;

    IF v_role_name IN ('STUDENT', 'FACULTY') THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.email_verifications ev
            WHERE ev.user_id = NEW.user_id AND ev.verified_at IS NOT NULL
        ) THEN
            RAISE EXCEPTION 'Email address has not been verified.' USING ERRCODE = '23514';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM public.institutional_verifications iv
            WHERE iv.user_id = NEW.user_id
              AND iv.verification_type = v_role_name
              AND iv.status = 'APPROVED'
              AND iv.semester_id = v_current_semester_id
        ) THEN
            RAISE EXCEPTION 'Account is not approved for institutional reservations in the current semester.' USING ERRCODE = '23514';
        END IF;
    ELSIF v_role_name <> 'ADMIN' THEN
        RAISE EXCEPTION 'This account role cannot make reservations.' USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_reservation_eligibility ON public.reservations;
CREATE TRIGGER trg_check_reservation_eligibility
BEFORE INSERT OR UPDATE ON public.reservations
FOR EACH ROW EXECUTE FUNCTION public.check_reservation_eligibility();

-- 10. Trigger: Check administrator authorization on reservation actions
CREATE OR REPLACE FUNCTION public.check_reservation_admin_actions()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.approved_by IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.users u JOIN public.roles r ON r.role_id = u.role_id
        WHERE u.user_id = NEW.approved_by AND r.role_name = 'ADMIN'
    ) THEN
        RAISE EXCEPTION 'Only administrators can approve reservations.' USING ERRCODE = '23514';
    END IF;

    IF NEW.rejected_by IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.users u JOIN public.roles r ON r.role_id = u.role_id
        WHERE u.user_id = NEW.rejected_by AND r.role_name = 'ADMIN'
    ) THEN
        RAISE EXCEPTION 'Only administrators can reject reservations.' USING ERRCODE = '23514';
    END IF;

    IF NEW.cancelled_by IS NOT NULL AND NEW.cancelled_by <> NEW.user_id AND NOT EXISTS (
        SELECT 1 FROM public.users u JOIN public.roles r ON r.role_id = u.role_id
        WHERE u.user_id = NEW.cancelled_by AND r.role_name = 'ADMIN'
    ) THEN
        RAISE EXCEPTION 'Only the reservation owner or an administrator can cancel.' USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_reservation_admin_actions ON public.reservations;
CREATE TRIGGER trg_check_reservation_admin_actions
BEFORE INSERT OR UPDATE ON public.reservations
FOR EACH ROW EXECUTE FUNCTION public.check_reservation_admin_actions();

-- 11. Trigger: Prevent room capacity reduction below existing pending/approved bookings
CREATE OR REPLACE FUNCTION public.prevent_invalid_room_capacity_update()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.capacity < OLD.capacity AND EXISTS (
        SELECT 1 FROM public.reservations
        WHERE room_id = OLD.room_id AND status IN ('PENDING', 'APPROVED')
          AND attendee_count > NEW.capacity
    ) THEN
        RAISE EXCEPTION 'Cannot reduce room capacity below an existing pending or approved reservation attendee count.'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_invalid_room_capacity_update ON public.rooms;
CREATE TRIGGER trg_prevent_invalid_room_capacity_update
BEFORE UPDATE OF capacity ON public.rooms
FOR EACH ROW EXECUTE FUNCTION public.prevent_invalid_room_capacity_update();
