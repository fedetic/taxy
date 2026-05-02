-- Migration 002: Ledger Core schema additions
-- Adds btw_code to accounts and fiscal_year_id to transactions.
-- ALTER TABLE in SQLite cannot add a column with a non-constant DEFAULT,
-- so fiscal_year_id is nullable (FK enforcement still applies to non-NULL values).

ALTER TABLE accounts ADD COLUMN btw_code TEXT
    CHECK (btw_code IN ('HOOG_INK_21','LAAG_INK_9','HOOG_VERK_21','LAAG_VERK_9') OR btw_code IS NULL);

ALTER TABLE transactions ADD COLUMN fiscal_year_id INTEGER REFERENCES fiscal_years(id);

CREATE INDEX IF NOT EXISTS idx_transactions_fiscal_year ON transactions(fiscal_year_id);
