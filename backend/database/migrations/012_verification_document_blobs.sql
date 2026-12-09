-- Migration 012: Persist uploaded verification document bytes in PostgreSQL
-- Prevents "Document file not found on disk" after ephemeral container restarts/redeploys (e.g. Render Free Tier).

CREATE TABLE IF NOT EXISTS public.verification_document_blobs (
  document_id INTEGER PRIMARY KEY
    REFERENCES public.verification_documents(document_id) ON DELETE CASCADE,
  file_data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
