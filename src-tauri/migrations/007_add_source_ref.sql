-- Migration 007: add source_ref to transactions for import duplicate detection (IMP-01)
-- source_ref stores the originating system's record identifier (e.g. e-boekhouden Nr).
-- Used by ImportPage to build existingKeys for duplicate detection on re-import.
-- NULL for manually-entered transactions; non-NULL for imported ones.
ALTER TABLE transactions ADD COLUMN source_ref TEXT;
