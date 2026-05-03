-- Migration 005: contacts table
-- Stores unique counterparty names for autocomplete in invoice forms.
-- Names are auto-upserted when an invoice is saved.

CREATE TABLE IF NOT EXISTS contacts (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT    NOT NULL UNIQUE COLLATE NOCASE
);
