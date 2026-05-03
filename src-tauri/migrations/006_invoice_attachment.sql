-- Migration 006: add attachment_path to invoices
-- Stores the absolute file path of an attached PDF or other document.
-- Nullable — most invoices will have no attachment initially.
ALTER TABLE invoices ADD COLUMN attachment_path TEXT;
