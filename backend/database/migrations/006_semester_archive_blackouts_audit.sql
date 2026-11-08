-- ============================================================================
-- Migration 006: Semester Archive, Room Blackouts, Admin Audit & History Triggers
-- ============================================================================

-- 1. Semester Archiving: Dedicated Table + Resilient Semesters Column
CREATE TABLE IF NOT EXISTS public.semester_archives (
    semester_id INTEGER PRIMARY KEY REFERENCES public.semesters (semester_id) ON DELETE CASCADE,
    is_archived BOOLEAN NOT NULL DEFAULT TRUE,
    archived_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_by INTEGER REFERENCES public.users (user_id) ON DELETE SET NULL
);

DO $$
BEGIN
    BEGIN
        ALTER TABLE public.semesters
            ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
            ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ DEFAULT NULL;

        ALTER TABLE public.semesters
            DROP CONSTRAINT IF EXISTS chk_semester_archive_not_current;

        ALTER TABLE public.semesters
            ADD CONSTRAINT chk_semester_archive_not_current
            CHECK (NOT (is_current = TRUE AND is_archived = TRUE));
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Skipping direct ALTER TABLE semesters (not table owner). Table semester_archives will be used.';
    END;
END $$;

-- 2. Admin Audit Logs Table
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
    log_id BIGSERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES public.users (user_id) ON DELETE SET NULL,
    action_type VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id VARCHAR(100),
    details JSONB DEFAULT '{}'::jsonb,
    ip_address VARCHAR(50),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_action
    ON public.admin_audit_logs (action_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_entity
    ON public.admin_audit_logs (entity_type, entity_id);

-- 3. Room Blackouts (Maintenance Schedules, Closures, Blackouts)
CREATE TABLE IF NOT EXISTS public.room_blackouts (
    blackout_id SERIAL PRIMARY KEY,
    room_id INTEGER NOT NULL REFERENCES public.rooms (room_id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    start_time TIME DEFAULT '00:00:00',
    end_time TIME DEFAULT '23:59:59',
    reason TEXT NOT NULL,
    created_by INTEGER REFERENCES public.users (user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_blackout_dates CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_room_blackouts_dates
    ON public.room_blackouts (room_id, start_date, end_date);

-- 4. Reservation Status History Extra Columns
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'reservation_status_history' AND column_name = 'actor_role'
    ) THEN
        ALTER TABLE public.reservation_status_history
            ADD COLUMN actor_role VARCHAR(50) DEFAULT 'UNKNOWN';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'reservation_status_history' AND column_name = 'metadata'
    ) THEN
        ALTER TABLE public.reservation_status_history
            ADD COLUMN metadata JSONB DEFAULT '{}'::jsonb;
    END IF;
END $$;

-- 5. Automated Database Trigger for Reservation Status Changes
CREATE OR REPLACE FUNCTION public.fn_trg_log_reservation_status_change()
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
            FROM public.users u
            JOIN public.roles r ON r.role_id = u.role_id
            WHERE u.user_id = v_changed_by;
        ELSE
            v_role := 'SYSTEM';
        END IF;

        INSERT INTO public.reservation_status_history (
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

DO $$
BEGIN
    BEGIN
        DROP TRIGGER IF EXISTS trg_reservation_status_audit_log ON public.reservations;
        CREATE TRIGGER trg_reservation_status_audit_log
            AFTER INSERT OR UPDATE OF status ON public.reservations
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_trg_log_reservation_status_change();
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Skipping direct trigger on reservations (not table owner). Application-level logging will be used.';
    END;
END $$;
