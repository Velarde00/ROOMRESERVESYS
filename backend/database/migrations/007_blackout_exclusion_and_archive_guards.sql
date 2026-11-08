-- Migration 007: Room Blackout Exclusion Constraint and Semester Archive Guards
-- Enforces:
-- 1. Database-level GiST exclusion constraint on room_blackouts to prevent concurrent overlapping blackouts.
-- 2. Blackout chronology check (start_date + start_time < end_date + end_time).
-- 3. Database trigger preventing a semester from being active current and archived simultaneously.

BEGIN;

-- 1. Blackout chronology check constraint
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_blackout_chronology'
    ) THEN
        ALTER TABLE public.room_blackouts
        ADD CONSTRAINT chk_blackout_chronology
        CHECK (start_date + start_time < end_date + end_time);
    END IF;
END $$;

-- 2. GiST exclusion constraint for blackout overlaps on the same room
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'no_overlapping_room_blackouts'
    ) THEN
        ALTER TABLE public.room_blackouts
        ADD CONSTRAINT no_overlapping_room_blackouts
        EXCLUDE USING gist (
            room_id WITH =,
            tsrange(start_date + start_time, end_date + end_time) WITH &&
        );
    END IF;
END $$;

-- 3. Trigger preventing a semester from being active current and archived simultaneously
CREATE OR REPLACE FUNCTION public.fn_trg_check_semester_archive_not_current()
RETURNS TRIGGER AS $$
DECLARE
    v_is_current BOOLEAN;
BEGIN
    IF TG_TABLE_NAME = 'semester_archives' THEN
        IF NEW.is_archived = TRUE THEN
            SELECT is_current INTO v_is_current FROM public.semesters WHERE semester_id = NEW.semester_id;
            IF v_is_current = TRUE THEN
                RAISE EXCEPTION 'A semester cannot be archived while marked as the active current semester.';
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_semester_archive_not_current ON public.semester_archives;
CREATE TRIGGER trg_check_semester_archive_not_current
    BEFORE INSERT OR UPDATE ON public.semester_archives
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_trg_check_semester_archive_not_current();

COMMIT;
