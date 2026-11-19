-- Migration 010: QR Check-in/Check-out, Room Key Lifecycle, and Independent Status Tracking

BEGIN;

-- 1. Attempt direct column and constraint additions if permissions permit (failsafe exception block)
DO $$
BEGIN
    BEGIN
        ALTER TABLE public.reservations
            ADD COLUMN IF NOT EXISTS actual_checkin_time TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS actual_checkout_time TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS qr_token VARCHAR(64);
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Skipping direct ALTER TABLE reservations (not table owner). Extension table reservation_lifecycle will be used.';
    END;

    BEGIN
        ALTER TABLE public.room_details
            ADD COLUMN IF NOT EXISTS occupancy_status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE'
                CHECK (occupancy_status IN ('AVAILABLE', 'IN_USE', 'MAINTENANCE', 'INACTIVE'));
    EXCEPTION WHEN duplicate_column THEN
        NULL;
    END;
END $$;

-- 2. Reservation Lifecycle Extension Table
-- Maintains separate status tracking: APPROVED, CHECKED_IN, CHECKED_OUT, NO_SHOW, CANCELLED, DONE
CREATE TABLE IF NOT EXISTS public.reservation_lifecycle (
    reservation_id INTEGER PRIMARY KEY REFERENCES public.reservations(reservation_id) ON DELETE CASCADE,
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

CREATE INDEX IF NOT EXISTS idx_res_lifecycle_status ON public.reservation_lifecycle (reservation_status);
CREATE INDEX IF NOT EXISTS idx_res_lifecycle_qr_token ON public.reservation_lifecycle (qr_token);

-- 3. Room Keys Table
-- Maintains key tracking: AVAILABLE, RELEASED, RETURNED, OVERDUE
CREATE TABLE IF NOT EXISTS public.room_keys (
    key_id SERIAL PRIMARY KEY,
    room_id INTEGER NOT NULL REFERENCES public.rooms(room_id) ON DELETE CASCADE,
    key_code VARCHAR(100) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE'
        CHECK (status IN ('AVAILABLE', 'RELEASED', 'RETURNED', 'OVERDUE')),
    current_reservation_id INTEGER REFERENCES public.reservations(reservation_id) ON DELETE SET NULL,
    released_to INTEGER REFERENCES public.users(user_id) ON DELETE SET NULL,
    released_at TIMESTAMPTZ,
    returned_at TIMESTAMPTZ,
    is_late_return BOOLEAN NOT NULL DEFAULT FALSE,
    late_minutes INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_room_keys_room_id ON public.room_keys (room_id);
CREATE INDEX IF NOT EXISTS idx_room_keys_status ON public.room_keys (status);
CREATE INDEX IF NOT EXISTS idx_room_keys_current_res ON public.room_keys (current_reservation_id);

-- 4. QR Scan Logs Table (Audit trail of every QR check-in and check-out attempt)
CREATE TABLE IF NOT EXISTS public.qr_scan_logs (
    scan_id BIGSERIAL PRIMARY KEY,
    reservation_id INTEGER NOT NULL REFERENCES public.reservations(reservation_id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    scan_type VARCHAR(20) NOT NULL CHECK (scan_type IN ('CHECK_IN', 'CHECK_OUT')),
    qr_token VARCHAR(64) NOT NULL,
    scanned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ip_address VARCHAR(45),
    user_agent TEXT,
    is_successful BOOLEAN NOT NULL DEFAULT TRUE,
    failure_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_qr_scan_logs_reservation ON public.qr_scan_logs (reservation_id, scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_qr_scan_logs_user ON public.qr_scan_logs (user_id, scanned_at DESC);

-- 5. Seed default keys for any room that doesn't have one
INSERT INTO public.room_keys (room_id, key_code, status)
SELECT
    r.room_id,
    'KEY-' || r.room_id || '-' || UPPER(REGEXP_REPLACE(r.room_name, '[^a-zA-Z0-9]', '', 'g')),
    CASE
        WHEN r.status = 'ACTIVE' THEN 'AVAILABLE'
        WHEN r.status = 'MAINTENANCE' THEN 'AVAILABLE'
        ELSE 'AVAILABLE'
    END
FROM public.rooms r
WHERE NOT EXISTS (
    SELECT 1 FROM public.room_keys rk WHERE rk.room_id = r.room_id
)
ON CONFLICT (key_code) DO NOTHING;

-- 6. Ensure room_details has occupancy_status initialized for all rooms
UPDATE public.room_details rd
SET occupancy_status = CASE
    WHEN r.status = 'ACTIVE' THEN 'AVAILABLE'
    WHEN r.status = 'MAINTENANCE' THEN 'MAINTENANCE'
    WHEN r.status = 'INACTIVE' THEN 'INACTIVE'
    ELSE 'AVAILABLE'
END
FROM public.rooms r
WHERE rd.room_id = r.room_id
  AND (rd.occupancy_status IS NULL OR rd.occupancy_status = 'AVAILABLE');

COMMIT;
