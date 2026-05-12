-- Migration 008: store the revenue/expense account used when creating an invoice.
-- Enables edit-mode display of the linked grootboekrekening (read-only).
ALTER TABLE invoices ADD COLUMN grootboekrekening_id INTEGER REFERENCES accounts(id);
