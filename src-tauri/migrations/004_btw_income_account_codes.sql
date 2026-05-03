-- Migration 004: Stel btw_code in op omzetrekeningen zodat splits COALESCE(s.btw_code, a.btw_code)
-- correct werkt voor rubriekaggregatie in Phase 5.
--
-- De CHECK constraint op accounts.btw_code staat alleen toe:
--   'HOOG_INK_21', 'LAAG_INK_9', 'HOOG_VERK_21', 'LAAG_VERK_9' (of NULL)
-- GEEN_VERK_0 is NIET toegestaan op accountniveau; splits voor 0%-omzet
-- moeten expliciet btw_code = 'GEEN_VERK_0' krijgen bij invoer.
--
-- AND btw_code IS NULL maakt de migratie idempotent:
-- al getagde rekeningen worden niet overschreven.

UPDATE accounts SET btw_code = 'HOOG_VERK_21'
  WHERE code IN ('5000', '5100') AND btw_code IS NULL;

UPDATE accounts SET btw_code = 'LAAG_VERK_9'
  WHERE code IN ('5010', '5110') AND btw_code IS NULL;
