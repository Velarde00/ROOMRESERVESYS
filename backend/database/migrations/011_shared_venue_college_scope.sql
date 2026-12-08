-- Migration 011: Support Shared University Venues located in specific colleges (e.g. CLA general classrooms)
-- When is_shared = TRUE and college_id IS NOT NULL:
--   - Bookable by ALL students & faculty across every college
--   - Managed & approved by that college's College Admin
-- When is_shared = TRUE and college_id IS NULL:
--   - General / University-Wide venue (e.g. Gym, Main Auditorium)
--   - Bookable by ALL students & faculty across every college
--   - Managed & approved by University Super Admin

ALTER TABLE public.room_details
  ADD COLUMN IF NOT EXISTS is_shared BOOLEAN NOT NULL DEFAULT FALSE;

-- Backfill existing university-wide shared venues (college_id IS NULL)
UPDATE public.room_details
SET is_shared = TRUE
WHERE college_id IS NULL AND is_shared = FALSE;

CREATE INDEX IF NOT EXISTS idx_room_details_is_shared
  ON public.room_details (is_shared);
