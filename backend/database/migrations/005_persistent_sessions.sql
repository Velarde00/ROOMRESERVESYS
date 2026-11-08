-- ============================================================================
-- Migration 005: Persistent Sessions Table for connect-pg-simple
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.session (
    sid VARCHAR NOT NULL COLLATE "default" PRIMARY KEY,
    sess JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL
);

CREATE INDEX IF NOT EXISTS IDX_session_expire ON public.session (expire);
