-- Migration 008: Prevent archived semesters from becoming current

BEGIN;

CREATE OR REPLACE FUNCTION public.fn_trg_check_semester_archive_not_current()
RETURNS TRIGGER AS $$
DECLARE
    v_is_current BOOLEAN;
BEGIN
    IF TG_TABLE_NAME = 'semester_archives' THEN
        IF NEW.is_archived = TRUE THEN
            SELECT is_current
            INTO v_is_current
            FROM public.semesters
            WHERE semester_id = NEW.semester_id;

            IF v_is_current = TRUE THEN
                RAISE EXCEPTION
                    'A semester cannot be archived while marked as the active current semester.';
            END IF;
        END IF;
    ELSIF TG_TABLE_NAME = 'semesters' AND NEW.is_current = TRUE THEN
        IF EXISTS (
            SELECT 1
            FROM public.semester_archives
            WHERE semester_id = NEW.semester_id
              AND is_archived = TRUE
        ) THEN
            RAISE EXCEPTION
                'An archived semester cannot be marked as the active current semester.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_semester_archive_not_current
    ON public.semester_archives;
CREATE TRIGGER trg_check_semester_archive_not_current
    BEFORE INSERT OR UPDATE ON public.semester_archives
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_trg_check_semester_archive_not_current();

DROP TRIGGER IF EXISTS trg_check_current_semester_not_archived
    ON public.semesters;
CREATE TRIGGER trg_check_current_semester_not_archived
    BEFORE INSERT OR UPDATE OF is_current ON public.semesters
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_trg_check_semester_archive_not_current();

COMMIT;
