-- ============================================================================
-- Migration 004: Password Resets & Reservation Status Audit History
-- ============================================================================

-- 1. Password Resets
CREATE TABLE IF NOT EXISTS public.password_resets (
    reset_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users (user_id) ON DELETE CASCADE,
    reset_token VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS password_resets_user_idx
    ON public.password_resets (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS password_resets_token_idx
    ON public.password_resets (reset_token);

-- 2. Reservation Status History (Audit Trail)
CREATE TABLE IF NOT EXISTS public.reservation_status_history (
    history_id SERIAL PRIMARY KEY,
    reservation_id INTEGER NOT NULL REFERENCES public.reservations (reservation_id) ON DELETE CASCADE,
    old_status VARCHAR(20),
    new_status VARCHAR(20) NOT NULL,
    changed_by INTEGER REFERENCES public.users (user_id) ON DELETE SET NULL,
    reason TEXT,
    changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS reservation_status_history_res_idx
    ON public.reservation_status_history (reservation_id, changed_at DESC);
