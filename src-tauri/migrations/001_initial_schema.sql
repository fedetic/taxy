-- ─────────────────────────────────────────────────────────────────────────────
-- Taxy v1 — Initial Schema (Migration 001)
-- Phase 1 creates ALL tables. Later phases only populate them.
-- RULE: Money columns are INTEGER (eurocents) throughout.
--       REAL / FLOAT / NUMERIC affinity is FORBIDDEN.
-- ─────────────────────────────────────────────────────────────────────────────

-- App settings (key-value store; D-10)
-- Keys used in Phase 1:
--   setup_complete  '1' once wizard is finished
--   bedrijfsnaam    company name
--   btw_nummer      OB/RSIN number (format NLxxxxxxxxx B01)
--   kor_enabled     '0' or '1'
--   backup_folder   absolute path to backup directory
--   schema_version  '1'
CREATE TABLE IF NOT EXISTS settings (
    key     TEXT PRIMARY KEY NOT NULL,
    value   TEXT
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Chart of Accounts (Phase 2 seeds default Dutch rekeningschema)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS accounts (
    id          INTEGER PRIMARY KEY,
    code        TEXT    NOT NULL UNIQUE,
    name        TEXT    NOT NULL,
    type        TEXT    NOT NULL
                CHECK (type IN ('ASSET','LIABILITY','EQUITY','INCOME','EXPENSE')),
    parent_id   INTEGER REFERENCES accounts(id),
    is_system   INTEGER NOT NULL DEFAULT 0
                CHECK (is_system IN (0, 1)),
    is_active   INTEGER NOT NULL DEFAULT 1
                CHECK (is_active IN (0, 1)),
    description TEXT
);

CREATE INDEX IF NOT EXISTS idx_accounts_type ON accounts(type);
CREATE INDEX IF NOT EXISTS idx_accounts_code ON accounts(code);

-- ─────────────────────────────────────────────────────────────────────────────
-- Fiscal Years (Phase 2)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fiscal_years (
    id          INTEGER PRIMARY KEY,
    year        INTEGER NOT NULL UNIQUE,
    start_date  TEXT    NOT NULL,   -- ISO-8601 YYYY-MM-DD
    end_date    TEXT    NOT NULL,
    is_closed   INTEGER NOT NULL DEFAULT 0
                CHECK (is_closed IN (0, 1))
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Journal Entries / Dagboek (Phase 2)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS transactions (
    id              INTEGER PRIMARY KEY,
    date            TEXT    NOT NULL,   -- ISO-8601 YYYY-MM-DD
    description     TEXT    NOT NULL,
    reference       TEXT,               -- factuur- of betalingskenmerk
    is_deleted      INTEGER NOT NULL DEFAULT 0
                    CHECK (is_deleted IN (0, 1)),   -- soft delete; never hard delete
    created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_date       ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_is_deleted ON transactions(is_deleted);

-- ─────────────────────────────────────────────────────────────────────────────
-- Splits — double-entry legs (Phase 2)
-- Every transaction MUST have ≥ 2 splits with SUM(amount_cents) = 0.
-- Positive = debit, negative = credit.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS splits (
    id              INTEGER PRIMARY KEY,
    transaction_id  INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    account_id      INTEGER NOT NULL REFERENCES accounts(id),
    amount_cents    INTEGER NOT NULL,
    memo            TEXT,
    btw_code        TEXT
                    CHECK (btw_code IN (
                        'HOOG_VERK_21',
                        'LAAG_VERK_9',
                        'GEEN_VERK_0',
                        'HOOG_INK_21',
                        'LAAG_INK_9',
                        'GEEN',
                        NULL
                    ))
);

CREATE INDEX IF NOT EXISTS idx_splits_transaction ON splits(transaction_id);
CREATE INDEX IF NOT EXISTS idx_splits_account     ON splits(account_id);
CREATE INDEX IF NOT EXISTS idx_splits_btw_code    ON splits(btw_code);

-- ─────────────────────────────────────────────────────────────────────────────
-- Invoices (Phase 3)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS invoices (
    id                  INTEGER PRIMARY KEY,
    direction           TEXT    NOT NULL CHECK (direction IN ('SENT', 'RECEIVED')),
    factuurnummer       TEXT    NOT NULL,
    date                TEXT    NOT NULL,   -- ISO-8601 YYYY-MM-DD
    counterparty        TEXT    NOT NULL,   -- customer (SENT) or supplier (RECEIVED)
    excl_amount_cents   INTEGER NOT NULL,   -- ex-BTW bedrag in eurocents
    btw_amount_cents    INTEGER NOT NULL,   -- BTW bedrag in eurocents
    btw_rate_pct        INTEGER NOT NULL,   -- 0, 9, or 21
    transaction_id      INTEGER REFERENCES transactions(id),
    is_deleted          INTEGER NOT NULL DEFAULT 0
                        CHECK (is_deleted IN (0, 1)),
    created_at          TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_invoices_date      ON invoices(date);
CREATE INDEX IF NOT EXISTS idx_invoices_direction ON invoices(direction);

-- ─────────────────────────────────────────────────────────────────────────────
-- BTW Periods (Phase 5)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS btw_periods (
    id                  INTEGER PRIMARY KEY,
    year                INTEGER NOT NULL,
    quarter             INTEGER NOT NULL CHECK (quarter BETWEEN 1 AND 4),
    -- Rubriek values (eurocents; NULL = not yet calculated)
    r1a_omzet           INTEGER,
    r1a_btw             INTEGER,
    r1b_omzet           INTEGER,
    r1b_btw             INTEGER,
    r1c_omzet           INTEGER,
    r1c_btw             INTEGER,
    r1e_omzet           INTEGER,
    r5b_voorbelasting   INTEGER,
    r5d_kor             INTEGER,
    r5e_schatting       INTEGER,
    r5a_subtotaal       INTEGER,
    r5c_subtotaal       INTEGER,
    r5f_totaal          INTEGER,
    status              TEXT NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'final', 'submitted')),
    locked_at           TEXT,
    submitted_at        TEXT,
    digipoort_ref       TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_btw_periods_year_quarter ON btw_periods(year, quarter);

-- ─────────────────────────────────────────────────────────────────────────────
-- Import Batches — audit log for e-boekhouden imports (Phase 6)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS import_batches (
    id              INTEGER PRIMARY KEY,
    imported_at     TEXT    NOT NULL DEFAULT (datetime('now')),
    source_file     TEXT    NOT NULL,
    row_count       INTEGER NOT NULL CHECK (row_count >= 0),
    transaction_ids TEXT    NOT NULL   -- JSON array of created transaction IDs
);
