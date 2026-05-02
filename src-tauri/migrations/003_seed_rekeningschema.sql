-- Migration 003: Seed the Dutch rekeningschema (51 accounts).
-- INSERT OR IGNORE is idempotent — safe to run on an existing DB.
-- 11 accounts are is_system=1 (cannot be deleted, only renamed).
-- 4 BTW accounts have btw_code pre-linked per D-02.

INSERT OR IGNORE INTO accounts (code, name, type, is_system, btw_code) VALUES
  -- ── Immateriële en materiële vaste activa (0xxx) ──────────────────────────
  ('0100', 'Immateriële vaste activa',       'ASSET',     0, NULL),
  ('0200', 'Materiële vaste activa',          'ASSET',     0, NULL),
  ('0210', 'Inventaris',                      'ASSET',     0, NULL),
  ('0220', 'Computers en apparatuur',         'ASSET',     0, NULL),
  ('0230', 'Auto van de zaak',                'ASSET',     0, NULL),
  -- ── Vlottende activa (1xxx) ────────────────────────────────────────────────
  ('1000', 'Kas',                             'ASSET',     1, NULL),
  ('1010', 'Bank betaalrekening',             'ASSET',     1, NULL),
  ('1100', 'Debiteuren',                      'ASSET',     1, NULL),
  ('1200', 'Overige vorderingen',             'ASSET',     0, NULL),
  ('1510', 'BTW vordering hoog 21%',          'ASSET',     1, 'HOOG_INK_21'),
  ('1515', 'BTW vordering laag 9%',           'ASSET',     1, 'LAAG_INK_9'),
  ('1600', 'Vooruitbetaalde kosten',          'ASSET',     0, NULL),
  ('1800', 'Voorraad',                        'ASSET',     0, NULL),
  -- ── Langlopende verplichtingen (2xxx) ────────────────────────────────────
  ('2000', 'Langlopende leningen',            'LIABILITY', 0, NULL),
  ('2100', 'Hypotheek',                       'LIABILITY', 0, NULL),
  -- ── Kortlopende verplichtingen (3xxx and BTW 1520/1525) ──────────────────
  ('1520', 'BTW schuld hoog 21%',             'LIABILITY', 1, 'HOOG_VERK_21'),
  ('1525', 'BTW schuld laag 9%',              'LIABILITY', 1, 'LAAG_VERK_9'),
  ('3000', 'Crediteuren',                     'LIABILITY', 1, NULL),
  ('3100', 'Nog te betalen kosten',           'LIABILITY', 0, NULL),
  ('3200', 'Te betalen belastingen',          'LIABILITY', 1, NULL),
  ('3300', 'Vooruitontvangen bedragen',       'LIABILITY', 0, NULL),
  -- ── Eigen vermogen (4xxx) ─────────────────────────────────────────────────
  ('4000', 'Eigen vermogen',                  'EQUITY',    1, NULL),
  ('4100', 'Privé-onttrekkingen',             'EQUITY',    0, NULL),
  ('4200', 'Privé-stortingen',                'EQUITY',    0, NULL),
  ('4900', 'Tussenrekening privé',            'EQUITY',    1, NULL),
  -- ── Omzet (5xxx) ──────────────────────────────────────────────────────────
  ('5000', 'Omzet dienstverlening 21%',       'INCOME',    0, NULL),
  ('5010', 'Omzet dienstverlening 9%',        'INCOME',    0, NULL),
  ('5020', 'Omzet dienstverlening 0%',        'INCOME',    0, NULL),
  ('5100', 'Omzet goederenverkoop 21%',       'INCOME',    0, NULL),
  ('5110', 'Omzet goederenverkoop 9%',        'INCOME',    0, NULL),
  ('5800', 'Interestbaten',                   'INCOME',    0, NULL),
  ('5900', 'Overige baten',                   'INCOME',    0, NULL),
  -- ── Inkoopkosten (6xxx) ───────────────────────────────────────────────────
  ('6000', 'Inkoopkosten / kostprijs',        'EXPENSE',   0, NULL),
  ('6100', 'Directe materiaalkosten',         'EXPENSE',   0, NULL),
  -- ── Bedrijfskosten (7xxx–8xxx) ────────────────────────────────────────────
  ('7000', 'Lonen en salarissen',             'EXPENSE',   0, NULL),
  ('7100', 'Huurkosten',                      'EXPENSE',   0, NULL),
  ('7200', 'Energiekosten',                   'EXPENSE',   0, NULL),
  ('7300', 'Kantoorbenodigdheden',            'EXPENSE',   0, NULL),
  ('7310', 'Porto en verzending',             'EXPENSE',   0, NULL),
  ('7400', 'Reclame en marketing',            'EXPENSE',   0, NULL),
  ('7410', 'Websitekosten',                   'EXPENSE',   0, NULL),
  ('7500', 'Reiskosten openbaar vervoer',     'EXPENSE',   0, NULL),
  ('7510', 'Reiskosten auto (€0,23/km)',      'EXPENSE',   0, NULL),
  ('7600', 'Representatiekosten',             'EXPENSE',   0, NULL),
  ('7700', 'Afschrijvingen',                  'EXPENSE',   0, NULL),
  ('7800', 'Bankkosten',                      'EXPENSE',   0, NULL),
  ('7900', 'Verzekeringen',                   'EXPENSE',   0, NULL),
  ('8000', 'Abonnementen en software',        'EXPENSE',   0, NULL),
  ('8100', 'Telefoon en internet',            'EXPENSE',   0, NULL),
  ('8200', 'Boekhoudkosten',                  'EXPENSE',   0, NULL),
  ('8900', 'Rentelasten',                     'EXPENSE',   0, NULL);
