-- Migration 009: University Multi-College System, Super Admin, Amenities, and Universal Change History

BEGIN;

-- 1. Roles: Expand public.roles to include SUPER_ADMIN
INSERT INTO public.roles (role_name)
VALUES ('SUPER_ADMIN')
ON CONFLICT (role_name) DO NOTHING;

-- 2. Colleges Table
CREATE TABLE IF NOT EXISTS public.colleges (
    college_id SERIAL PRIMARY KEY,
    college_name VARCHAR(150) NOT NULL UNIQUE,
    college_code VARCHAR(20) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Departments Table (Academic Programs under Colleges)
CREATE TABLE IF NOT EXISTS public.departments (
    department_id SERIAL PRIMARY KEY,
    college_id INTEGER NOT NULL REFERENCES public.colleges(college_id) ON DELETE CASCADE,
    department_name VARCHAR(150) NOT NULL,
    program_code VARCHAR(20) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_college_program UNIQUE (college_id, program_code)
);

CREATE INDEX IF NOT EXISTS idx_departments_college_id ON public.departments (college_id);

-- 4. Super Admins Table
CREATE TABLE IF NOT EXISTS public.super_admins (
    user_id INTEGER PRIMARY KEY REFERENCES public.users(user_id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER REFERENCES public.users(user_id) ON DELETE SET NULL
);

-- 5. College Admins Table (Enforces 1 Admin per College)
CREATE TABLE IF NOT EXISTS public.college_admins (
    college_id INTEGER PRIMARY KEY REFERENCES public.colleges(college_id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL UNIQUE REFERENCES public.users(user_id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    assigned_by INTEGER REFERENCES public.users(user_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_college_admins_user ON public.college_admins (user_id);

-- 6. User College Affiliations (User extensions: college, department, soft delete)
CREATE TABLE IF NOT EXISTS public.user_colleges (
    user_id INTEGER PRIMARY KEY REFERENCES public.users(user_id) ON DELETE CASCADE,
    college_id INTEGER REFERENCES public.colleges(college_id) ON DELETE SET NULL,
    department_id INTEGER REFERENCES public.departments(department_id) ON DELETE SET NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_colleges_college ON public.user_colleges (college_id);
CREATE INDEX IF NOT EXISTS idx_user_colleges_dept ON public.user_colleges (department_id);

-- 7. Room Details (Room extensions: college, amenities, soft delete)
-- college_id IS NULL represents Shared University Venues (Auditorium, Gymnasium, Central Library AVR)
CREATE TABLE IF NOT EXISTS public.room_details (
    room_id INTEGER PRIMARY KEY REFERENCES public.rooms(room_id) ON DELETE CASCADE,
    college_id INTEGER REFERENCES public.colleges(college_id) ON DELETE SET NULL,
    amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_room_details_college ON public.room_details (college_id);
CREATE INDEX IF NOT EXISTS idx_room_details_amenities ON public.room_details USING gin (amenities);

-- 8. Institutional Verification Colleges
CREATE TABLE IF NOT EXISTS public.institutional_verification_colleges (
    verification_id INTEGER PRIMARY KEY REFERENCES public.institutional_verifications(verification_id) ON DELETE CASCADE,
    college_id INTEGER REFERENCES public.colleges(college_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_iv_colleges_college ON public.institutional_verification_colleges (college_id);

-- 9. Universal Point-in-Time Audit & Change History
CREATE TABLE IF NOT EXISTS public.entity_change_logs (
    log_id BIGSERIAL PRIMARY KEY,
    table_name VARCHAR(50) NOT NULL,
    record_id VARCHAR(50) NOT NULL,
    action VARCHAR(20) NOT NULL,
    changed_by INTEGER REFERENCES public.users(user_id) ON DELETE SET NULL,
    old_data JSONB,
    new_data JSONB,
    ip_address VARCHAR(45),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_change_logs_table_record ON public.entity_change_logs (table_name, record_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_change_logs_actor ON public.entity_change_logs (changed_by, changed_at DESC);

-- 10. Direct Column Alterations (Attempted for table-owner migrations; fallback to dedicated extension tables)
DO $$
BEGIN
    BEGIN
        ALTER TABLE public.users
            ADD COLUMN IF NOT EXISTS college_id INTEGER REFERENCES public.colleges(college_id) ON DELETE SET NULL,
            ADD COLUMN IF NOT EXISTS department_id INTEGER REFERENCES public.departments(department_id) ON DELETE SET NULL,
            ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
            ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Skipping direct ALTER TABLE users (not table owner). Dedicated table user_colleges will be used.';
    END;

    BEGIN
        ALTER TABLE public.rooms
            ADD COLUMN IF NOT EXISTS college_id INTEGER REFERENCES public.colleges(college_id) ON DELETE SET NULL,
            ADD COLUMN IF NOT EXISTS amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
            ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Skipping direct ALTER TABLE rooms (not table owner). Dedicated table room_details will be used.';
    END;

    BEGIN
        ALTER TABLE public.institutional_verifications
            ADD COLUMN IF NOT EXISTS college_id INTEGER REFERENCES public.colleges(college_id) ON DELETE SET NULL;
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Skipping direct ALTER TABLE institutional_verifications (not table owner). Dedicated table institutional_verification_colleges will be used.';
    END;
END $$;

-- 11. Seed Baseline Colleges and Academic Programs
INSERT INTO public.colleges (college_name, college_code, description)
VALUES
    ('College of Computer Studies', 'CCS', 'College of Computing and Information Technology'),
    ('College of Engineering', 'COE', 'College of Engineering and Architecture'),
    ('College of Arts and Sciences', 'CAS', 'College of Liberal Arts, Social Sciences, and Natural Sciences'),
    ('College of Business Administration', 'CBA', 'College of Accountancy, Management, and Business Administration')
ON CONFLICT (college_code) DO NOTHING;

INSERT INTO public.departments (college_id, department_name, program_code)
SELECT c.college_id, d.department_name, d.program_code
FROM (
    VALUES
        ('CCS', 'Bachelor of Science in Computer Science', 'BSCS'),
        ('CCS', 'Bachelor of Science in Information Technology', 'BSIT'),
        ('COE', 'Bachelor of Science in Civil Engineering', 'BSCE'),
        ('COE', 'Bachelor of Science in Electrical Engineering', 'BSEE'),
        ('CAS', 'Bachelor of Arts in Communication', 'BACOMM'),
        ('CAS', 'Bachelor of Science in Psychology', 'BAPSYCH'),
        ('CBA', 'Bachelor of Science in Business Administration', 'BSBA'),
        ('CBA', 'Bachelor of Science in Accountancy', 'BSA')
) AS d(college_code, department_name, program_code)
JOIN public.colleges c ON c.college_code = d.college_code
ON CONFLICT (college_id, program_code) DO NOTHING;

-- 12. Seed default Super Admin account (superadmin@roomreserve.edu)
DO $$
DECLARE
    v_admin_role_id INTEGER;
    v_super_admin_id INTEGER;
    v_hash TEXT := '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW'; -- Hash for Password123!
BEGIN
    SELECT role_id INTO v_admin_role_id FROM public.roles WHERE role_name = 'ADMIN' LIMIT 1;

    SELECT user_id INTO v_super_admin_id FROM public.users WHERE LOWER(email) = 'superadmin@roomreserve.edu';

    IF v_super_admin_id IS NULL THEN
        INSERT INTO public.users (first_name, last_name, email, school_id, password_hash, role_id, account_status)
        VALUES ('Super', 'Admin', 'superadmin@roomreserve.edu', 'SA-00001', v_hash, v_admin_role_id, 'ACTIVE')
        RETURNING user_id INTO v_super_admin_id;
    END IF;

    INSERT INTO public.super_admins (user_id)
    VALUES (v_super_admin_id)
    ON CONFLICT (user_id) DO NOTHING;
END $$;

COMMIT;
