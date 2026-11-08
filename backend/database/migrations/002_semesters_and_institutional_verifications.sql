-- ============================================================================
-- Migration 002: Semesters, Institutional Verifications & Documents
-- ============================================================================

-- 1. Semesters
CREATE TABLE IF NOT EXISTS public.semesters (
    semester_id SERIAL PRIMARY KEY,
    academic_year VARCHAR(20) NOT NULL,
    semester_name VARCHAR(30) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_semester_name CHECK (
        semester_name IN ('1ST SEMESTER', '2ND SEMESTER', 'SUMMER')
    ),
    CONSTRAINT chk_semester_dates CHECK (end_date > start_date),
    CONSTRAINT uq_academic_semester UNIQUE (academic_year, semester_name)
);

CREATE UNIQUE INDEX IF NOT EXISTS semesters_one_current_idx
    ON public.semesters (is_current)
    WHERE is_current = TRUE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'no_overlapping_semesters'
          AND connamespace = 'public'::regnamespace
    ) THEN
        ALTER TABLE public.semesters
            ADD CONSTRAINT no_overlapping_semesters
            EXCLUDE USING gist (daterange(start_date, end_date, '[)') WITH &&);
    END IF;
END $$;

-- 2. Institutional Verifications
CREATE TABLE IF NOT EXISTS public.institutional_verifications (
    verification_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users (user_id) ON DELETE RESTRICT,
    semester_id INTEGER NOT NULL REFERENCES public.semesters (semester_id) ON DELETE RESTRICT,
    verification_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by INTEGER REFERENCES public.users (user_id) ON DELETE RESTRICT,
    reviewed_at TIMESTAMP,
    remarks TEXT,
    CONSTRAINT chk_verification_type CHECK (
        verification_type IN ('STUDENT', 'FACULTY')
    ),
    CONSTRAINT chk_institutional_verification_status CHECK (
        status IN ('PENDING', 'APPROVED', 'REJECTED')
    ),
    CONSTRAINT chk_verification_review_consistency CHECK (
        (status = 'PENDING' AND reviewed_by IS NULL AND reviewed_at IS NULL)
        OR (status IN ('APPROVED', 'REJECTED') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS institutional_verifications_one_active_idx
    ON public.institutional_verifications (user_id, verification_type, semester_id)
    WHERE status IN ('PENDING', 'APPROVED');

CREATE INDEX IF NOT EXISTS institutional_verifications_user_idx
    ON public.institutional_verifications (user_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS institutional_verifications_review_idx
    ON public.institutional_verifications (status, submitted_at ASC);

CREATE INDEX IF NOT EXISTS institutional_verifications_semester_idx
    ON public.institutional_verifications (semester_id);

CREATE INDEX IF NOT EXISTS institutional_verifications_reviewer_idx
    ON public.institutional_verifications (reviewed_by);

-- 3. Verification Documents
CREATE TABLE IF NOT EXISTS public.verification_documents (
    document_id SERIAL PRIMARY KEY,
    verification_id INTEGER NOT NULL
        REFERENCES public.institutional_verifications (verification_id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS verification_documents_verification_idx
    ON public.verification_documents (verification_id);

-- 4. Reviewer Trigger
CREATE OR REPLACE FUNCTION public.check_institutional_verification_reviewer()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.users u
        JOIN public.roles r ON r.role_id = u.role_id
        WHERE u.user_id = NEW.user_id
          AND r.role_name = NEW.verification_type
    ) THEN
        RAISE EXCEPTION 'Verification type must match the user account role.'
            USING ERRCODE = '23514';
    END IF;

    IF NEW.reviewed_by IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.users u
            JOIN public.roles r ON r.role_id = u.role_id
            WHERE u.user_id = NEW.reviewed_by
              AND r.role_name = 'ADMIN'
        ) THEN
            RAISE EXCEPTION 'Only ADMIN accounts can review institutional verifications.'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_institutional_verification_reviewer
    ON public.institutional_verifications;

CREATE TRIGGER trg_check_institutional_verification_reviewer
BEFORE INSERT OR UPDATE
ON public.institutional_verifications
FOR EACH ROW
EXECUTE FUNCTION public.check_institutional_verification_reviewer();
