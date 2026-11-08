-- ============================================================================
-- Migration 001: Initial Core Schema
-- Roles, Users, Rooms, Email Verifications, Notifications, Reservations
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Roles
CREATE TABLE IF NOT EXISTS public.roles (
    role_id SERIAL PRIMARY KEY,
    role_name VARCHAR(50) NOT NULL UNIQUE
);

INSERT INTO public.roles (role_name)
VALUES
    ('ADMIN'),
    ('FACULTY'),
    ('STUDENT')
ON CONFLICT (role_name) DO NOTHING;

-- 2. Users
CREATE TABLE IF NOT EXISTS public.users (
    user_id SERIAL PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    middle_name VARCHAR(100),
    email VARCHAR(255) NOT NULL,
    school_id VARCHAR(50),
    phone_number VARCHAR(20),
    password_hash TEXT NOT NULL,
    role_id INTEGER NOT NULL REFERENCES public.roles (role_id),
    account_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    CONSTRAINT chk_account_status CHECK (account_status IN ('ACTIVE', 'SUSPENDED'))
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON public.users (LOWER(email));
CREATE UNIQUE INDEX IF NOT EXISTS users_school_id_unique_idx ON public.users (school_id) WHERE school_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_role_idx ON public.users (role_id);

-- 3. Rooms
CREATE TABLE IF NOT EXISTS public.rooms (
    room_id SERIAL PRIMARY KEY,
    room_name VARCHAR(100) NOT NULL,
    capacity INTEGER NOT NULL,
    location VARCHAR(100) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    CONSTRAINT chk_room_capacity CHECK (capacity > 0),
    CONSTRAINT chk_room_status CHECK (status IN ('ACTIVE', 'MAINTENANCE', 'INACTIVE'))
);

-- 4. Email Verifications
CREATE TABLE IF NOT EXISTS public.email_verifications (
    verification_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users (user_id) ON DELETE CASCADE,
    verification_code VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    verified_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS email_verifications_user_idx ON public.email_verifications (user_id, created_at DESC);

-- 5. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
    notification_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users (user_id) ON DELETE CASCADE,
    title VARCHAR(120) NOT NULL,
    message TEXT NOT NULL,
    link VARCHAR(255) NOT NULL DEFAULT '/my-reservations',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON public.notifications (user_id, created_at DESC);

-- 6. Reservations (Base Table)
CREATE TABLE IF NOT EXISTS public.reservations (
    reservation_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users (user_id) ON DELETE RESTRICT,
    room_id INTEGER NOT NULL REFERENCES public.rooms (room_id) ON DELETE RESTRICT,
    reservation_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    purpose TEXT NOT NULL,
    attendee_count INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    approved_by INTEGER REFERENCES public.users (user_id) ON DELETE RESTRICT,
    approved_at TIMESTAMP,
    cancelled_by INTEGER REFERENCES public.users (user_id) ON DELETE RESTRICT,
    cancelled_at TIMESTAMP,
    cancellation_reason TEXT,
    CONSTRAINT chk_reservation_time CHECK (end_time > start_time),
    CONSTRAINT chk_reservation_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
    CONSTRAINT chk_attendee_count CHECK (attendee_count > 0)
);

CREATE INDEX IF NOT EXISTS reservations_user_idx ON public.reservations (user_id);
CREATE INDEX IF NOT EXISTS reservations_room_idx ON public.reservations (room_id);
