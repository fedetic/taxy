# Domain Pitfalls

**Domain:** Dutch desktop bookkeeping application (eenmanszaak, BTW, Digipoort)
**Researched:** 2026-05-02
**Confidence:** HIGH (Digipoort/XBRL verified from live repos + official Logius docs; BTW logic from Belastingdienst + e-boekhouden API source; SQLite from official docs)

---

## 1. Accounting Logic Pitfalls

---

### CRITICAL — Floating-Point Money Storage

**What goes wrong:** Using SQLite `REAL` or JavaScript `number` to store euro amounts. `47.49` stored as a float becomes `47.49000000000000198951966...` — rounding errors accumulate across transactions and BTW calculations diverge from expected values.

**Why it happens:** SQLite's `REAL` affinity stores IEEE 754 doubles. JavaScript `number` is also IEEE 754. Amounts like `€3150.00 × 0.21 = €661.5000000000001` in floating point.

**Consequences:** Balance sheet doesn't balance. BTW totals are off by cents. Users trust the number on screen and submit a wrong aangifte to Belastingdienst.

**Prevention:**
- Store all amounts as **INTEGER cents** (e.g., `€12.50 → 1250`). Never store fractions of cents.
- All arithmetic happens in integers; divide by 100 only for display.
- For SQLite, declare columns `INTEGER NOT NULL` — not NUMERIC, not REAL, not DECIMAL (SQLite ignores declared types due to type affinity; INTEGER is the only type that truly enforces integer storage).
- Use SQLite's `decimal_sum()` extension if you ever need to aggregate text-decimal values.

**Detection:** Unit tests: `12345 + 6789 ≠ 12344.99999...`. If any amount in the DB has a fractional cent, the schema is wrong.

**Phase:** Address in Phase 1 (schema design) — impossible to fix retroactively without migration.

---

### CRITICAL — Double-Entry Imbalance Goes Undetected

**What goes wrong:** Storing debets and credits as separate rows with no database-level check that each journal entry sums to zero. A bug in entry creation leaves the grootboek in an inconsistent state silently.

**Why it happens:** It's tempting to enforce balance only in the UI layer. But if a crash, import error, or bug occurs mid-save, partial entries persist.

**Consequences:** P&L and Balance Sheet produce wrong totals. The imbalance compounds over time and becomes very hard to trace.

**Prevention:**
- Enforce in the database via a transaction + application-level assertion: `SUM(debet) = SUM(credit)` per `journal_entry_id` before committing.
- Add a SQLite `CHECK` constraint or trigger that rejects journal entries where the grouped sum isn't zero (SQLite supports per-row checks; use a trigger for cross-row invariants).
- Never commit partial journal entries — always wrap the complete set of lines in a single SQLite transaction.
- Create a `verify_balance()` function runnable on startup to detect corruption.

**Detection:** On app start, run `SELECT journal_entry_id FROM journal_lines GROUP BY journal_entry_id HAVING SUM(debet_cents) != SUM(credit_cents)` — result should always be empty.

**Phase:** Phase 1 (schema + core engine).

---

### CRITICAL — Opening Balances Are Themselves a Journal Entry

**What goes wrong:** Implementing opening balances as special one-sided records instead of a proper balanced journal entry. "Assets come in debet, but where does the credit go?"

**Why it happens:** Beginners assume opening balances are just data-load, not actual bookkeeping entries. The balancing side is **Eigen Vermogen** (equity): `Debet: all assets, Credit: all liabilities + equity`. If equity is calculated from assets minus liabilities, an imbalanced opening is silently accepted.

**Consequences:** Balance Sheet is wrong from day 1. Historical imports (e-boekhouden migration) produce an unbalanced grootboek.

**Prevention:**
- Treat opening balances as a standard journal entry dated the first day of the fiscal year with a dedicated "Opening Balance" category.
- The contra-account is always **Eigen Vermogen** (RGS: `BEivVka` or similar).
- Validate that the opening balance entry itself is balanced before allowing any other entries.
- When importing from e-boekhouden, create the opening balance first, then import mutations chronologically.

**Detection:** `SUM(debet_cents) = SUM(credit_cents)` on all journal lines where `date = openingsdatum`.

**Phase:** Phase 2 (opening balance import / data import).

---

### MODERATE — Period Closing Done Wrong (Hard Lock)

**What goes wrong:** Implementing period closing as a hard lock that prevents editing any entry in a closed period. Users then discover errors in Q1 after submitting the BTW aangifte and can't fix them.

**Why it happens:** Accounting software traditionally locks periods. But for a small eenmanszaak, errors need to be correctable (the Belastingdienst allows corrections via a supplementary aangifte — *suppletie*).

**Consequences:** User frustration. Users work around it by creating "correcting entries in Q2 that relate to Q1" — making the history unreadable.

**Prevention:**
- Use a **soft close**: mark a period as "aangifte ingediend" but still allow edits with a warning ("This period has been filed. Editing will require a correction aangifte.").
- Track which entries were in-scope at filing time vs. added later.
- Never hard-delete; corrections should be new entries referencing the original.

**Detection:** Test flow: close Q1, edit a Q1 entry, verify the app warns but doesn't block.

**Phase:** Phase 3 (BTW aangifte workflow).

---

### MODERATE — Resultaat vs. Balans Account Mixing

**What goes wrong:** Allowing users to post revenue entries to a balance sheet account (balansrekening) or post opening balances to a profit/loss account (resultatenrekening), making the P&L meaningless.

**Why it happens:** The distinction between balance sheet accounts (persist across fiscal years) and P&L accounts (reset to zero at year-end) is not enforced.

**Prevention:**
- Tag every account in the rekeningschema as `type: 'balans' | 'resultaat'`.
- Enforce in journal entry validation: opening balance entries can only post to `balans` accounts.
- Year-end closing entry must zero out all `resultaat` accounts to Eigen Vermogen.

**Phase:** Phase 1 (rekeningschema + account model).

---

## 2. BTW / Tax Pitfalls

---

### CRITICAL — Factuurstelsel vs. Kasstelsel Confusion

**What goes wrong:** Using the payment date (when money was received) instead of the invoice date to determine which BTW period a transaction belongs to.

**Why it happens:** It feels intuitive to put BTW in the period when money arrived. But Dutch law (Art. 13 Wet OB) requires **factuurstelsel** (invoice method) for most businesses: BTW is due in the period the invoice is *dated*, regardless of payment.

**Consequences:** BTW amounts are reported in the wrong period. The Belastingdienst can impose a naheffing (back-payment demand) with interest and fines.

**Prevention:**
- Use `invoice_date` (factuurdatum), not `payment_date`, as the authoritative date for BTW period assignment.
- Make this explicit in the UI: "BTW periode gebaseerd op factuurdatum".
- The only exception is kasstelsel (cash method), which is granted on request — not the default and not needed for an MVP.

**Detection:** Test case: invoice dated 31-12-Q4, payment received 05-01-Q1+1. BTW must appear in Q4, not Q1.

**Phase:** Phase 1 (journal entry model), Phase 3 (BTW aangifte).

---

### CRITICAL — BTW Rounding Per Invoice, Not Per Line

**What goes wrong:** Rounding BTW per journal line instead of per invoice. If an invoice has multiple lines, each line's BTW is rounded separately, producing a different total than rounding the entire invoice's BTW at once.

**Why it happens:** Line-by-line iteration is the obvious implementation.

**Consequences:** BTW totals deviate from invoices. Reconciliation against actual invoices fails.

**Prevention:**
- Round BTW at the invoice level: `floor(excl_btw_total_cents × rate_pct) / 100` in integer arithmetic.
- Per-line BTW is an intermediate value; only the invoice-level total is authoritative.
- For 21%: `btw_cents = (excl_cents * 21 + 50) / 100` (integer division with 0.5-round-up).

**Detection:** Multi-line invoice test: lines €10.00 + €10.00 + €10.01 @ 21% → BTW = €6.30, not €6.29 or €6.31.

**Phase:** Phase 1 (BTW calculation engine).

---

### CRITICAL — Historical BTW Rate Codes in e-boekhouden Import

**What goes wrong:** Treating all `LAAG_VERK` codes as the current 9% rate during import. The reduced rate was 6% before 2019 — `LAAG_VERK` (pre-2019) is 6%, `LAAG_VERK_9` is 9%.

**Why it happens:** The e-boekhouden BTW code list has both legacy (19%, 6%) and current (21%, 9%) codes. A naive import uses the percentage embedded in the code name.

**Consequences:** Historical P&L and BTW totals are wrong. A 2018 entry with LAAG_VERK that was 6% gets re-calculated at 9%.

**Prevention:**
- Map e-boekhouden BTW codes to actual percentages using the code-to-rate table, not the rate field in the XML (it's sometimes wrong in exports).
- `HOOG_VERK` = 19% (pre-2012: 17.5%, which is even older — likely safe to ignore for eenmanszaken with recent data).
- `LAAG_VERK` = 6%, `LAAG_VERK_9` = 9%.
- Store the rate at time of transaction, not a derived rate.

**Detection:** Import a 2018 e-boekhouden export and verify 6% rates survive correctly.

**Phase:** Phase 2 (data import).

---

### CRITICAL — BTW Aangifte Rubriek Mapping

**What goes wrong:** Mapping BTW-coded transactions to the wrong rubrieken (fields) in the BTW aangifte form (fields 1a, 1b, 1c, 1d, 2a, 4a, 5b, etc.). The XBRL taxonomy element names confirm this structure.

**Why it happens:** There are 13+ rubrieken in the OB-aangifte. The mapping from account/BTW code to rubriek is non-obvious (e.g., reversed-charge VAT goes to rubriek 2a not 1a, EU acquisitions go to rubriek 4a).

**Consequences:** Incorrect aangifte submitted. Belastingdienst may catch the discrepancy via automated checks and issue a naheffing.

**Prevention:**
- Build a lookup table: `btw_code → aangifte_rubriek` that matches the official OB-aangifte form (available from Belastingdienst).
- Rubrieken from the XBRL OB-aangifte 2021+ taxonomy (nt15):
  - 1a: `TaxedTurnoverSuppliesServicesGeneralTariff` + `ValueAddedTaxSuppliesServicesGeneralTariff`
  - 1b: `...ReducedTariff` + `ValueAddedTaxSuppliesServicesReducedTariff`
  - 1c: `TaxedTurnoverPrivateUse` + `ValueAddedTaxPrivateUse`
  - 1d: `TaxedTurnoverSuppliesServicesOtherRates`
  - 4a/4b: EU acquisitions
  - 5b: `ValueAddedTaxOnInput` (aftrekbare voorbelasting)
- Write unit tests for the mapping with known-good aangifte examples.

**Detection:** Cross-check the generated aangifte XML against a manually filled form from the Belastingdienst portal for the same transactions.

**Phase:** Phase 3 (BTW aangifte generation).

---

### MODERATE — KOR (Kleineondernemersregeling) Not Handled

**What goes wrong:** App assumes all users are BTW-plichtig. Users who have opted into KOR (turnover < €20,000/year, BTW-exempt) will generate incorrect BTW calculations.

**Why it happens:** KOR is common for small eenmanszaken — exactly the target user.

**Prevention:**
- Add a KOR flag in the bedrijfsinstellingen.
- When KOR is active: show a warning that BTW aangifte submission is not required, disable BTW calculation on invoices.
- KOR users don't file quarterly OB-aangifte — surfacing the BTW aangifte form to them is actively harmful.

**Phase:** Phase 1 (bedrijfsinstellingen), Phase 3 (BTW aangifte).

---

### MODERATE — BTW Aangifte Deadline Is One Month After Period End

**What goes wrong:** Not surfacing the deadline to users or computing it incorrectly.

**Dutch deadlines:**
- Q1 (Jan–Mar): due by April 30
- Q2 (Apr–Jun): due by July 31
- Q3 (Jul–Sep): due by October 31
- Q4 (Oct–Dec): due by January 31 of next year

**Prevention:**
- Compute `deadline = last_day_of_month(period_end_month + 1)`.
- Show a dashboard countdown: "Q3 aangifte: 18 dagen resterend".
- A missed deadline triggers a verzuimboete (fine) even for zero-BTW periods.

**Phase:** Phase 3 (BTW aangifte dashboard).

---

## 3. Digipoort Integration Pitfalls

---

### CRITICAL — Digipoort Is SOAP/WUS 2.0, Not REST

**What goes wrong:** Assuming Digipoort has a modern REST API and starting to build an HTTP client. Digipoort uses **WUS 2.0** (SOAP + WS-Addressing + WS-Security + XML Digital Signatures). There is no REST endpoint.

**Why it happens:** "Government API" now implies REST to most developers.

**Consequences:** Weeks of wasted development. The WS-* stack requires custom XML signing of SOAP envelope elements (Body, Timestamp, Action, MessageID, ReplyTo, To).

**What's actually required:**
- SOAP envelope construction
- WS-Addressing headers
- WS-Security with X.509 token
- XML Digital Signature (xmldsig) over specific headers — using the private key from the PKIo certificate
- Custom HTTP client with mutual TLS

**TypeScript libraries needed:** `xml-crypto` (xmldsig), `xmldom` / `@xmldom/xmldom` (DOM), `xmlbuilder2` (SOAP construction), `uuid` (MessageID), `node-forge` or native Node.js `crypto` for PKCS#12 handling.

**Prevention:**
- Study the `wus-js` reference implementation (github.com/pkortekaas/wus-js) before writing a line of code.
- Allocate a dedicated Digipoort research spike in the roadmap — estimate 2–3x longer than a REST integration.
- Test against the **conformance environment** (separate URL from production) before touching production.

**Phase:** Digipoort integration should be its own isolated phase, not bolted onto BTW generation.

---

### CRITICAL — PKIo Certificate Is Not a Regular TLS Certificate

**What goes wrong:** Thinking a Let's Encrypt certificate or self-signed cert works for Digipoort. It requires a **PKIoverheid (PKIo) certificate** issued by an approved Trust Service Provider (TSP) — e.g., KPN, Digicert NL, QuoVadis.

**Why it happens:** Certificates are certificates, right?

**Consequences:** Every Digipoort request fails with authentication error 200 code. Users cannot submit.

**What's actually required:**
- A PKIoverheid OV (Organisation Validation) certificate from an approved TSP
- For a desktop app where the user provides the cert: PKIo certificates come as `.p12` / `.pfx` (PKCS#12) files with a passphrase
- The certificate contains an OIN (Organisatie-identificatienummer) for identifying the submitter
- Intermediate CA certificates must be installed in the trust chain (differs per OS)
- **G4 migration**: PKIoverheid is introducing G4 certificates (stronger key requirements). Digipoort does not yet support G4 (as of 2026). Migration deadline is November 2028 — plan for this.

**Prevention:**
- In the UI: provide a certificate import wizard that accepts `.p12` files and validates the chain.
- Store the certificate path + passphrase securely (OS keychain via Tauri's secure storage, not plaintext in SQLite).
- Test with PKIo **test certificates** from the Logius test environment — do not use production certs in dev.
- Document the G4 migration roadmap for users.

**Phase:** Digipoort integration phase; security storage in Phase 1 (settings schema).

---

### CRITICAL — XBRL Taxonomy Version Must Match

**What goes wrong:** Using an outdated XBRL taxonomy namespace/version in the BTW aangifte instance. The Belastingdienst validates the `schemaRef` in the XBRL file against current allowed versions.

**Example (current):**
```xml
<link:schemaRef xlink:href="http://www.nltaxonomie.nl/nt15/bd/20201209/entrypoints/bd-rpt-ob-aangifte-2021.xsd"/>
```

**Why it happens:** Taxonomy versions are updated annually (nt14, nt15, nt16...). A hardcoded namespace from documentation or an old example breaks silently — the Digipoort validation step returns error code 301 failed.

**Consequences:** Submission fails with XSD validation error. The status poll returns error, not success.

**Prevention:**
- Make the taxonomy namespace a versioned constant, not hardcoded inline.
- Check SBR/NT release calendar (sbr-nl.nl → Releasekalender) at the start of each tax year.
- Subscribe to SBR-NL release announcements.
- Test with the Aansluit Suite Digipoort (aansluiten.procesinfrastructuur.nl) validator before production submissions.

**Phase:** Digipoort integration phase — add a "taxonomy version check" pre-flight step.

---

### CRITICAL — Digipoort Delivery Is Asynchronous

**What goes wrong:** Treating the Digipoort `Deliver` call as synchronous. The `DeliverAanleverRequest` returns immediately with an `Aanleverkenmerk`. You must then **poll** `NewStatusProcess` until you get a terminal status (400 = success, 500 = processed by tax authority).

**Status code sequence (happy path):**
```
105 → 100 → 110 → 200 → 301 → 301 → 405 → 400 → 500
```

**Consequences:** App shows "success" based on the initial 200 HTTP response. Actual submission may have failed validation (status 301 fail) or been rejected. User thinks they've filed; they haven't.

**Prevention:**
- Implement a status polling loop with exponential backoff.
- Store the `Aanleverkenmerk` in the database immediately after delivery.
- Show a "submission pending" status in the UI until terminal status 400/500 is received.
- Handle network timeouts: if polling fails, show "unknown" not "failed" — the submission may have succeeded.

**Phase:** Digipoort integration phase.

---

### MODERATE — Software Vendor Account Number (SWO) Required

**What goes wrong:** Not registering as a software vendor with Logius before making Digipoort submissions. The XBRL instance requires a `SoftwareVendorAccountNumber` (`SWO12345` format).

**Consequences:** Digipoort rejects the submission with an authentication error.

**Prevention:**
- Register as software package supplier with Logius via aansluiten.procesinfrastructuur.nl.
- Include `SoftwarePackageName`, `SoftwarePackageVersion`, and `SoftwareVendorAccountNumber` in every XBRL instance.
- This is a **pre-production blocker** — budget time for the registration process (can take days to weeks).

**Phase:** Before Digipoort integration phase begins; register SWO as part of infrastructure setup.

---

### MODERATE — Certificate Chain Validation Differs Per OS

**What goes wrong:** Digipoort submission works on macOS but fails on Windows (or vice versa) due to differences in how intermediate CA certificates are located.

**Why it happens:** The PKIo CA chain includes intermediate certificates that are not in all OS trust stores by default. Node.js/Rust TLS implementations use the OS trust store differently.

**Prevention:**
- Bundle the required Logius intermediate CA certificates with the app (or provide a "trust certificate" installer step).
- Test on all target platforms (macOS, Windows, Linux) during Digipoort integration.
- Refer to the `WusHttpClient.ts` remarks in wus-js: "make sure all required intermediate CA certificates are installed."

**Phase:** Digipoort integration phase — cross-platform testing.

---

### MODERATE — 2026 Digipoort Migration

**What goes wrong:** Building against the current WUS 2.0 API without awareness that Logius is migrating Digipoort infrastructure (the `DigipoortWus2026` repo exists with updated examples).

**Prevention:**
- Follow Logius release communications for the 2026 migration timeline.
- Abstract the Digipoort client behind an interface so the underlying implementation can be swapped.
- Do not hard-code thumbprints or endpoint URLs — make them configurable.

**Phase:** Digipoort integration phase — design for replaceability.

---

## 4. Data Import (e-boekhouden) Pitfalls

---

### CRITICAL — e-boekhouden API Is SOAP, Not CSV

**What goes wrong:** Assuming e-boekhouden exports a simple CSV file and building a CSV parser. The primary export format is via **SOAP API** (with mutations as `GetMutaties` responses), not a file download.

**Why it happens:** The "export" feature in e-boekhouden UI does produce Excel/CSV, but the format is inconsistent and changes with UI updates. The SOAP API is more reliable but requires credentials.

**Consequences:** The CSV parser breaks when e-boekhouden updates their UI. Or the importer can't handle the SOAP structure.

**What to do:**
- Support **both** paths: (1) file import for users who exported via the UI, (2) optional direct API import.
- For file import, treat the CSV/Excel format as brittle — validate headers strictly and give clear errors.
- For the CSV: Dutch locale uses `,` for decimal separator and `.` for thousands separator. `1.234,56` = 1234.56. Dates are `DD-MM-YYYY`.
- Column headers in e-boekhouden CSV exports are in Dutch and may include special characters.

**Prevention:**
- Parse dates with explicit `DD-MM-YYYY` format — never rely on JavaScript `new Date()` parsing Dutch dates.
- Parse amounts by: removing `.` as thousands separator, replacing `,` with `.`, then `parseFloat()`.
- Add a preview step showing the first 5 rows before committing the import.

**Phase:** Phase 2 (data import).

---

### CRITICAL — Mutation Types Don't Map 1:1 to Double-Entry

**What goes wrong:** Trying to convert e-boekhouden mutation types (`FactuurOntvangen`, `FactuurVerstuurd`, `GeldOntvangen`, `GeldUitgegeven`, `Memoriaal`) directly to debet/credit journal entries without understanding their implied account structure.

**Example:**
- `FactuurVerstuurd` (invoice sent): Debet → Debiteuren (trade receivables), Credit → Revenue + BTW af te dragen
- `FactuurbetalingOntvangen` (payment received): Debet → Bank, Credit → Debiteuren

The mutation record contains only the amount and a `TegenrekeningCode` — the implied "main" account must be inferred from the mutation type.

**Consequences:** Imported entries are not proper double-entry — the grootboek is structurally wrong.

**Prevention:**
- Map each e-boekhouden `MutatieSoort` to a journal entry template that specifies both sides.
- `TegenrekeningCode` in e-boekhouden maps to the user's grootboekrekening code — this code may differ from RGS codes; create a mapping table.
- `Memoriaal` entries are general journal entries and usually handle opening balances and corrections — import them specially.

**Phase:** Phase 2 (data import).

---

### MODERATE — Opening Balance Embedded in Import

**What goes wrong:** e-boekhouden exports include all mutations from the start of the user's history. The first "Memoriaal" entries are often the opening balance from the previous accounting system. Treating them like regular transactions creates a double-counted opening balance.

**Prevention:**
- Allow the user to designate the "import start date" — entries before this date become the opening balance.
- Alternatively: detect Memoriaal entries with no invoice reference and date = first day of fiscal year as opening balance candidates.
- Always verify: does the imported grootboek balance after import?

**Phase:** Phase 2 (data import).

---

### MINOR — Duplicate Import Detection

**What goes wrong:** Running the import twice (user re-imports because they thought it failed) creates duplicate entries.

**Prevention:**
- Track imported mutation IDs from e-boekhouden in a separate table.
- On re-import: detect duplicates by mutation ID (or a combination of date + amount + tegenrekening) and skip or warn.

**Phase:** Phase 2 (data import).

---

## 5. UX Pitfalls

---

### CRITICAL — Debet/Credit Polarity Is Counterintuitive

**What goes wrong:** Users look at their bank statement and see "debet €500" and think they need to post debet €500 in the app. But a bank statement debet means the bank's debit — which is **your credit** (your bank account has been reduced; the bank owes you less).

**Why it happens:** The word "debet" means opposite things in bank statements vs. accounting books. A bookkeeping app that doesn't explain this loses users immediately.

**Prevention:**
- Add tooltip / help text on the journal entry form explaining the polarity.
- Consider a simplified entry mode: "I paid €500 from my bank to [account]" that auto-generates the debet/credit pair.
- Never show raw debet/credit without a clear label.
- Test with a non-accountant user before shipping the entry form.

**Phase:** Phase 1 (journal entry UX).

---

### CRITICAL — No Undo for Destructive Actions

**What goes wrong:** User accidentally deletes a journal entry or imports the same file twice without confirmation. There is no undo. The local SQLite database is the only copy.

**Prevention:**
- Use **soft delete** for all journal entries — never `DELETE` from the DB in normal operation.
- Add "Are you sure?" confirmation dialogs for period close, bulk delete, and import.
- Expose an export/backup button prominently — especially before import.
- Log all mutations in an audit table with `created_at` timestamps.

**Phase:** Phase 1 (database design).

---

### MODERATE — Balance Sheet Jargon Without Guidance

**What goes wrong:** The app shows a balance sheet with "Activa / Passiva" and "Eigen Vermogen" but gives no guidance. A sole proprietor who isn't an accountant has no idea what these mean or whether the numbers look right.

**Prevention:**
- Add Dutch-language labels with parenthetical explanations: "Debiteuren (nog te ontvangen facturen)".
- Add a "klopt dit?" health check: "Activa = €X, Passiva + EV = €X ✓" with a green check.
- Use progressive disclosure — show a simple summary first, detailed breakdown on click.

**Phase:** Phase 3 (reporting).

---

### MODERATE — Date Entry in Dutch Locale

**What goes wrong:** Date inputs that expect `YYYY-MM-DD` when Dutch users type `31-12-2024`. Or date pickers that default to US locale with Sunday as first day of week.

**Prevention:**
- Use a date picker with `nl-NL` locale (Monday first, DD-MM-YYYY format).
- Accept both `31-12-2024` and `31/12/2024` in manual text input.
- Display all dates as `DD-MM-YYYY` in the UI.

**Phase:** Phase 1 (UI component selection).

---

### MINOR — Missing "This Quarter" Context in BTW Aangifte

**What goes wrong:** The BTW aangifte screen doesn't clearly show which period it's for, what's included, and what the deadline is. Users accidentally submit the wrong period.

**Prevention:**
- Always show: "BTW Aangifte Q2 2024 (1 april – 30 juni 2024) | Deadline: 31 juli 2024"
- Show count of transactions included.
- Show total BTW to pay / to receive prominently.

**Phase:** Phase 3 (BTW aangifte UI).

---

## 6. Desktop App / SQLite Pitfalls

---

### CRITICAL — Foreign Keys Disabled by Default in SQLite

**What goes wrong:** Journal line entries can reference non-existent account IDs or journal entry IDs. SQLite does not enforce foreign keys unless you explicitly enable them — and this must be done on **every connection**, not once in schema creation.

**Prevention:**
```sql
PRAGMA foreign_keys = ON;  -- Must run on every connection open
```
- Wrap this in a connection initialization function that runs before any query.
- Verify in tests: try inserting a journal line with a non-existent `journal_entry_id` — it must fail.

**Phase:** Phase 1 (database initialization).

---

### CRITICAL — SQLite Type Affinity Does Not Enforce Types

**What goes wrong:** Declaring a column as `DECIMAL(10,2)` and storing a string. SQLite accepts it silently — type names in `CREATE TABLE` are suggestions, not enforcement (except for INTEGER PRIMARY KEY).

**Prevention:**
- Use `CHECK` constraints for critical columns: `CHECK(amount_cents >= 0)`, `CHECK(typeof(amount_cents) = 'integer')`.
- Write schema tests that attempt to insert invalid types and verify they are rejected.
- Stick to INTEGER for amounts — it's the only type SQLite truly enforces.

**Phase:** Phase 1 (schema design + tests).

---

### CRITICAL — No Automatic Backup for Local-Only Data

**What goes wrong:** The SQLite database is the only copy of the user's financial records. Disk failure, accidental delete, or file corruption means total data loss — with real legal consequences (Dutch law requires retaining bookkeeping records for 7 years: **art. 52 AWR**).

**Prevention:**
- Implement automatic rolling backup: on every app launch, copy the DB to `~/.taxy/backups/taxy-YYYY-MM-DD.db` (keep last 10).
- Provide a prominent "Exporteer backup" button that saves to a user-chosen location.
- Show a warning if no backup has been made in more than 30 days.
- Use SQLite's `VACUUM INTO 'backup.db'` for atomic backup.

**Detection:** Test: corrupt the main DB file, verify the app detects it and offers restore from backup.

**Phase:** Phase 1 (data safety — do not ship without this).

---

### MODERATE — WAL Mode Not Enabled

**What goes wrong:** Using default SQLite journal mode. In rollback mode, a crash mid-write can corrupt the database or leave it locked. WAL mode is safer for desktop apps that may be force-quit.

**Prevention:**
```sql
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;  -- Good balance of safety vs. speed
```
- Enable WAL in connection initialization, alongside `foreign_keys = ON`.

**Phase:** Phase 1 (database initialization).

---

### MODERATE — Schema Migrations Without Version Tracking

**What goes wrong:** Shipping v1 with a schema, then v2 adds a column. On upgrade, the app crashes because it runs `ALTER TABLE` on an already-migrated DB, or skips the migration on a fresh install.

**Prevention:**
- Use SQLite's `PRAGMA user_version` to track schema version.
- Run all migrations on startup in a transaction: check `user_version`, apply pending migrations, bump the version.
- Use a migration library (e.g., `better-sqlite3-migrations` for Node.js) or implement a simple ordered-migration runner.
- Test: install v1, create data, "upgrade" to v2, verify data and new column exist.

**Phase:** Phase 1 (database initialization) — set this up before the first migration ever exists.

---

### MODERATE — Concurrent Process Access

**What goes wrong:** User opens the Tauri app twice (or the Tauri process spawns multiple windows with separate DB connections) and both write simultaneously, causing journal corruption.

**Prevention:**
- Use a file lock on the database path at startup. If locked, show "Taxy is already running" and refuse to open.
- In Tauri: single-instance enforcement via `tauri-plugin-single-instance`.
- WAL mode helps but does not fully prevent logical corruption from concurrent double-entry writes.

**Phase:** Phase 1 (app initialization).

---

### MINOR — SQLite File Path on Different OS Conventions

**What goes wrong:** Hardcoding the database path to `./taxy.db` (relative) or `~/Documents/taxy.db` (macOS-only). On Windows, `~` is not expanded by default; on Linux, `Documents` may not exist.

**Prevention:**
- Use Tauri's `app_data_dir()` API to get the correct OS-specific app data directory:
  - macOS: `~/Library/Application Support/taxy/`
  - Windows: `%APPDATA%\taxy\`
  - Linux: `~/.local/share/taxy/`
- Never construct paths with string concatenation — use the OS path APIs.

**Phase:** Phase 1 (app initialization).

---

## Phase-Specific Warnings Summary

| Phase Topic | Most Likely Pitfall | Mitigation |
|-------------|--------------------|-|
| Phase 1: Schema design | Float money, no FK enforcement, no type checks | INTEGER cents + PRAGMA FK + CHECK constraints |
| Phase 1: App init | No WAL mode, no single-instance lock, wrong DB path | Connection init checklist |
| Phase 1: Account model | Balans vs. resultaat not tagged | Add `account_type` enum field |
| Phase 1: Entry UX | Debet/credit polarity confusion | UX copy + simplified entry mode |
| Phase 2: Data import | Dutch locale parsing, SOAP vs CSV, mutatietype mapping | Explicit parsers + mapping table + preview step |
| Phase 2: Opening balances | Unbalanced import, double-counted opening entries | Validate sum=0 post-import |
| Phase 3: BTW aangifte | Wrong rubriek mapping, factuurstelsel vs kasstelsel | Unit tests for every rubriek + invoice-date-based filtering |
| Phase 3: Period closing | Hard lock prevents corrections | Soft-close with audit trail |
| Digipoort phase: Integration | SOAP not REST, WS-Security complexity | Dedicated spike + wus-js study |
| Digipoort phase: Certificates | PKIo not Let's Encrypt, chain validation per OS | P12 import wizard + bundle CA chain |
| Digipoort phase: Async | Treating Deliver as sync | Poll loop + store Aanleverkenmerk |

---

## Sources

- **Digipoort WUS 2.0 (TypeScript):** github.com/pkortekaas/wus-js — verified implementation with full SOAP/WS-Security stack
- **Digipoort WUS 2.0 (.NET Core):** github.com/pkortekaas/wus.core — confirms cross-platform certificate chain issues
- **XBRL BTW aangifte instance:** `wus-js/xbrl/VB-01_bd-rpt-ob-aangifte-2021.xbrl` — verified rubriek field names and nt15 taxonomy namespace
- **PKIoverheid G4 migration:** logius.nl/onze-dienstverlening/toegang/pkioverheid — confirmed "Digipoort does not yet support G4 certificates, deadline November 2028"
- **e-boekhouden BTW codes:** github.com/dennisbakhuis/eboekhouden-python — verified historical rate codes (HOOG_VERK=19%, LAAG_VERK=6%)
- **e-boekhouden mutation types:** `eboekhouden_python/constants/mutatie_soort.py` — verified 7 mutation types and SOAP structure
- **SQLite type affinity:** devdocs.io/sqlite — confirmed NUMERIC/REAL affinity behaviour and decimal() pitfall
- **SQLite foreign keys:** devdocs.io/sqlite — confirmed `PRAGMA foreign_keys` disabled by default
- **SQLite WAL mode:** devdocs.io/sqlite — confirmed safer for concurrent/crash scenarios
- **Dutch BTW law (factuurstelsel):** Belastingdienst.nl — confirmed invoice-date-based period assignment
- **Art. 52 AWR:** Dutch administrative law — 7-year bookkeeping retention requirement (HIGH confidence, well-established)
- **BTW aangifte deadlines:** belastingdienst.nl — quarterly deadlines confirmed
