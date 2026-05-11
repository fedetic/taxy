# Feature Landscape — Taxy v2.0 New Features

**Domain:** Dutch desktop bookkeeping (eenmanszaak) — Tauri 2.x + React + SQLite
**Researched:** 2026-05-07
**Scope:** Bank reconciliation · Windows packaging · BTW validation · Digipoort submission
**Prior research (v1.0 original features):** Preserved below the v2.0 section.

---

## ⚠️ Critical Pre-Research Finding: Digipoort Is NOT REST

The PROJECT.md states "new REST API as of late 2025." This is **incorrect** based on official
Logius sources verified 2026-05-07:

- The "new Digipoort" (live since 1 November 2025) is a **platform/infrastructure migration** —
  new hosting at `procesinfrastructuur.nl`, same protocol
- The protocol remains **WUS** (Web Services Users) — SOAP/XML over HTTPS with mutual TLS
  using PKIoverheid (PKIO) certificates
- The old WUS endpoint was permanently shut down **1 April 2026**
- There is **no publicly documented REST API** for BTW (OB) aangifte via Digipoort
- Sources: logius.nl/domeinen/gegevensuitwisseling/digipoort (verified 2026-05-07),
  logius.nl/actueel/stap-nu-over-op-de-nieuwe-digipoort-van-logius

This finding radically changes the complexity estimate for DIG-01.

---

## Feature 1: Bank Balance Reconciliation (RECON-01)

### What This Means in Bookkeeping

Bank reconciliation is the process of verifying that the **book balance** (sum of journal entries
for account 1010) matches the **actual bank statement balance**. In Dutch: "bankrekening
afstemmen" or "rekeningafschrift vergelijken."

For an eenmanszaak, this is done periodically (monthly or per bank statement) by:
1. Looking at the closing book balance for account 1010 on a given date
2. Looking at the closing balance on the physical/online bank statement for the same date
3. Explaining any difference (timing differences, not-yet-booked entries, errors)

### What Already Exists in Taxy

- `getGrootboekEntries(accountId, from, to)` returns all splits for any account with a
  running balance computed via SQL window function (`SUM OVER ROWS UNBOUNDED PRECEDING`)
- `GrootboekPage` already renders a ledger view with running balance (saldo) per entry
- Account 1010 "Bank betaalrekening" is seeded as an ASSET account with `is_system = 1`
- The existing view is generic (all accounts); reconciliation needs a purpose-built view
  that emphasises the "compare to bank statement" workflow

### Table Stakes

Features that users expect from any reconciliation view:

| Feature | Why Expected | Complexity | Depends On |
|---------|--------------|------------|------------|
| Opening balance for the period | Essential reference point | Low | Existing grootboek SQL |
| Transaction list with running balance | Core of reconciliation | Low | getGrootboekEntries() |
| Closing book balance (eindstand) | What we compare against bank | Low | Running total from SQL |
| "Actual bank balance" input field | Manual entry; no live bank feed | Low | New UI field |
| Difference display (verschil) | Book − actual = reconciling diff | Low | Simple subtraction |
| Date range selector (all-time or custom) | Compare to any statement date | Low | Existing datePresets |
| Clear zero/non-zero difference indicator | Green = reconciled, Red = gap | Low | Simple conditional style |

### Differentiators

| Feature | Value | Complexity | Notes |
|---------|-------|------------|-------|
| Opening balance from "before period" splits | More accurate multi-year use | Medium | Needs unbounded prior-period sum |
| Print-friendly view | Handy for accountant hand-off | Low | Print CSS, already have precedent |
| Show only account 1010 or any bank account | Flexibility | Low | Account picker filter |

### Anti-Features

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| Automated bank import (MT940/CAMT.053) | Out of scope in v2, complex format | Manual entry only; note "v3 candidate" |
| "Mark as reconciled" per-transaction checkboxes | Overengineers small-business use case | Single diff display is enough |
| Live bank feed integration | Requires bank API, out of scope | Not applicable for local app |

### Dutch-Specific Notes

- Amounts use decimal comma (€ 1.234,56) — already handled by `formatCents()`
- Dutch bank statements list transactions in reverse-chronological order; ledger view should
  be chronological for running balance correctness
- "Saldo" = balance; "Eindstand" = closing balance; "Beginsaldo" = opening balance
- Dutch banks: ABN AMRO, ING, Rabobank statements all use the same IBAN-based format
- IBAN is the account identifier (NL29 ABNA 0123 4567 89) — display only, no validation needed

### Complexity: **LOW**

- All SQL infrastructure exists (`getGrootboekEntries` + running balance)
- Main work: dedicated React page/component with "actual balance" input
- New SQL needed: unbounded prior-period opening balance query (one extra SQL call)
- No new Rust code required

### Dependencies on Existing Features

- `getGrootboekEntries()` in `src/lib/grootboek.ts` — reuse directly
- Account 1010 identity — query by code, not hardcoded ID
- `formatCents()` in `src/lib/format.ts` — reuse for display
- Routing: add `/reconciliatie` route in AppShell

---

## Feature 2: Windows 10+ Support (WIN-01)

### What This Means

Tauri 2.x natively supports Windows. The work is CI/CD pipeline setup, installer
configuration, and validating that the app runs correctly on Windows.

### What Already Exists in Taxy

- `tauri.conf.json` has `"targets": "all"` — already includes Windows targets
- Icons include `icons/icon.ico` — Windows icon already present
- Identifier `nl.taxy.app` is properly namespaced
- SQLite via `tauri-plugin-sql` works on Windows (bundled SQLite)
- The Tauri `bundle.active = true` will produce Windows installers when built on Windows

### Table Stakes

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| NSIS installer (.exe) | Standard Windows install experience | Low | Auto-produced by `tauri build` |
| MSI installer (.msi) | Corporate/IT deployment standard | Low | Also auto-produced, via WiX |
| WebView2 handling | Win 10 may not have WebView2 pre-installed | Medium | Configure `webviewInstallMode` |
| Windows data path (`%APPDATA%`) | App data must go to standard Windows location | Low | Tauri handles automatically |
| Backup path UX on Windows | Users need Windows-native folder picker | Low | tauri-plugin-dialog works on Windows |
| Functioning SQLite on Windows | Core data layer | Low | bundled SQLite, confirmed working |

### Differentiators

| Feature | Value | Complexity | Notes |
|---------|-------|------------|-------|
| Code-signed installer | Eliminates SmartScreen "unknown publisher" warning | High | Needs EV certificate (~€150-300/year) or self-signed with user instruction |
| Auto-update support | Users get new versions automatically | Medium | `tauri-plugin-updater`; deferred to v3 |

### Anti-Features

| Anti-Feature | Why Avoid | Instead |
|--------------|-----------|---------|
| Code signing for v2 | Expensive; overkill for small user base | Document "SmartScreen warning is expected; click More Info → Run Anyway" |
| ARM64 Windows | Very small user base | x86_64 only for now |
| Windows 7/8 support | Tauri 2.x requires Win10+ / WebView2 | State Win10+ as minimum requirement |

### WebView2 Strategy

WebView2 is pre-installed on Windows 11 and most Windows 10 systems (auto-updated via
Windows Update since 2021). However, for safety:

```json
"windows": {
  "webviewInstallMode": {
    "type": "downloadBootstrapper",
    "silent": true
  }
}
```

`downloadBootstrapper` silently downloads and installs WebView2 if absent during install.
This adds ~1.5 MB to installer but avoids a "missing WebView2" error at launch.
(Source: v2.tauri.app/distribute/windows-installer — HIGH confidence)

### Build Strategy

**Option A (Recommended): GitHub Actions with `windows-latest` runner**
- Pros: Free for public repos; produces genuine Windows binaries and MSI/NSIS
- Cons: Adds CI/CD complexity
- Command: `npm run tauri build` on Windows runner

**Option B: Cross-compile from macOS using cargo-xwin**
- Pros: No need for Windows machine
- Cons: Only NSIS (not MSI); slower; `cargo-xwin` downloads Windows SDK (~1 GB)
- Command: `npm run tauri build -- --runner cargo-xwin --target x86_64-pc-windows-msvc`
- Output: `target/x86_64-pc-windows-msvc/release/bundle/nsis/`

**Recommendation:** Use GitHub Actions `windows-latest` runner for v2.0 release
builds to get both NSIS and MSI. Cross-compile for quick iteration.

### Complexity: **MEDIUM**

- Tauri build itself: LOW (already configured)
- GitHub Actions pipeline: MEDIUM (new workflow file, secrets for signing if needed)
- Windows-specific path/UX validation: LOW-MEDIUM
- WebView2 configuration: LOW

### Dependencies on Existing Features

- `tauri.conf.json` — update `bundle.windows` section
- Backup path logic in `src/hooks/useSettings.ts` — verify works with Windows path separators
- All Rust code: verify no macOS-specific `#[cfg(target_os = "macos")]` blocks are missed

---

## Feature 3: BTW Aangifte Validation (BTW-06)

### What This Means

A dedicated validation pass shown before locking/submitting a BTW period. Currently the BTW
page shows the rubrieken form and a deadline countdown, but there's no structured checklist
of "is this ready to file?"

### What Already Exists in Taxy

- `getBtwDeadline(year, quarter)` — exact deadline date object ✓
- `getDaysUntilDeadline(year, quarter)` — days until/overdue ✓
- `calcRubriekenLive()` / frozen values for final periods ✓
- `getKorStatus()` — KOR threshold check ✓
- `BtwPeriodRow.status` — draft/final/submitted states ✓
- Deadline countdown already displayed in `BtwPage.tsx`
- `settings.btw_nummer` stored in the settings table

### Table Stakes

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Filing deadline — exact date + countdown | Core compliance info | Low | `getBtwDeadline()` exists |
| Deadline urgency states (ok / urgent / overdue) | Visual priority signal | Low | `getDaysUntilDeadline()` exists |
| Period totals summary (omzet, BTW, voorbelasting) | Review before filing | Low | Rubrieken already computed |
| Net amount to pay or receive (te betalen/ontvangen) | Most important number | Low | `r5c_subtotaal` already in state |
| "Period appears empty" warning | Catch unmade entries | Low | Check if all rubrieken are zero |
| BTW number present check | Required field for filing | Low | Check `settings.btw_nummer` |
| Period must be locked before submission | Filing lock requirement | Low | Status guard already in flow |

### Differentiators

| Feature | Value | Complexity | Notes |
|---------|-------|------------|-------|
| Reasonableness check on BTW% | Catches fat-finger errors | Medium | If omzet > 0, check r1a_btw / r1a_omzet ≈ 0.21 ±5% |
| BTW number format validation | Catches NL123456789B01 format errors | Low | Regex: `/^NL\d{9}B\d{2}$/` |
| Payment reminder note | Reminds user filing ≠ payment | Low | Static info text below net amount |
| Prior period submitted? | Flags filing-order issue | Medium | Query btw_periods for prior quarter status |
| Show tax year context | Multi-year clarity | Low | Already in period selector |

### Anti-Features

| Anti-Feature | Why Avoid | Instead |
|--------------|-----------|---------|
| Automatic correction / "fix my BTW" | Out of scope; correctieberichten are complex | Direct user to Belastingdienst portal for corrections |
| Validate against external Belastingdienst API | No such API exists for validation | Local validation only |
| Pre-fill payment reference | Belastingdienst assigns this | Note: use BTW nummer as payment kenmerk |

### Dutch Compliance Notes

- **Deadlines (quarterly filer):**
  - Q1 (Jan–Mar): aangifte + betaling uiterlijk **30 april**
  - Q2 (Apr–Jun): aangifte + betaling uiterlijk **31 juli**
  - Q3 (Jul–Sep): aangifte + betaling uiterlijk **31 oktober**
  - Q4 (Okt–Dec): aangifte + betaling uiterlijk **31 januari** (volgend jaar)
  - Note: `getBtwDeadline()` already implements these correctly (verified against code)
- **Payment is separate from filing:** Filing via Digipoort/portal does NOT transfer payment.
  The user must separately initiate a payment (iDEAL/overboeking) by the deadline.
- **OB-aangifte rubriek mapping:**
  - 1a: Leveringen/diensten belast naar hoog tarief (21%)
  - 1b: Leveringen/diensten belast naar laag tarief (9%)
  - 1e: Leveringen/diensten belast naar 0% of naar buiten NL
  - 5a: Subtotaal verschuldigde BTW (1a+1b)
  - 5b: Voorbelasting (inkoop BTW)
  - 5c: Te betalen (positief) / Te ontvangen (negatief)
- **BTW nummer format:** `NLxxxxxxxxx B01` (RSIN/OB-nummer) — exactly this format is required
  for Digipoort submission; the settings already store `btw_nummer`
- **KOR (Kleine Ondernemersregeling):** Already tracked; threshold €20.000/year omzet

### Complexity: **LOW**

- All data is already computed; validation is logic over existing state
- Main work: new `BtwValidationPanel` component, structured checklist UI
- No new SQL queries needed beyond what BtwPage already loads
- BTW number regex is trivial
- Reasonableness check is a simple arithmetic comparison

### Dependencies on Existing Features

- `BtwPage.tsx` — embed validation panel within existing page flow
- `btw.ts` — all helper functions exist; add one or two pure validation functions
- `settings.ts` — read `btw_nummer` and `bedrijfsnaam` from settings store
- Validation logically precedes lock action (show panel before `handleLock()`)

---

## Feature 4: Digipoort Submission (DIG-01)

### ⚠️ Protocol Correction

**The PROJECT.md assumption of a "new REST API" is wrong.** See the critical finding at the top
of this document. The actual protocol is **WUS (SOAP/XML over HTTPS with mutual TLS)**,
unchanged despite the platform migration in November 2025.

This makes DIG-01 the most complex feature in v2.0 by a significant margin.

### What Digipoort Submission Actually Involves

#### 1. Certificate and Registration Prerequisites

Before writing a single line of code, the following must be in place:

| Prerequisite | How to Obtain | Effort |
|---|---|---|
| **OIN** (Organisatie Identificatienummer) | Assigned by Logius based on KVK/RSIN number. Eenmanszaken need their RSIN (tax number without NL prefix). | Low — lookup at Logius OIN register |
| **PKIoverheid (PKIO) certificate** | Purchase from approved CA: QuoVadis (Digidentity), Sectigo. ~€50-200/year. Requires identity verification. For eenmanszaak: BSN-based personal cert or RSIN-based org cert. | Medium — ordering + verification takes days |
| **Logius Digipoort account** | Register at `aansluiten.procesinfrastructuur.nl`. Requires OIN. | Low — self-service registration |
| **Preproductie (test) access** | Via Aansluit Suite after registration | Low |

**Note for private-circle app:** A single PKIO certificate issued to the developer/operator
would need to cover all end-users' filings, OR each user needs their own certificate. For a
personal-use tool, the developer's own certificate (using their RSIN) files only their own
OB-aangifte. This is the practical path for the target user base.

#### 2. Message Format — XBRL OB-aangifte

The BTW filing payload is an XBRL instance document conforming to the **Omzetbelasting**
taxonomy in the **Nederlandse Taxonomie (NT)**, currently NT20 (2025/2026) and soon NT21.

The taxonomy entry point is `omzetbelasting-aangifte-20XX.xsd` from the BD (Belastingdienst)
subset of the NT. Key XBRL elements map to Taxy's existing rubrieken:

| Taxy field | XBRL element (BD NT taxonomy) | Notes |
|---|---|---|
| `r1a_omzet` | `bd-ob:TaxableSalesHighRate` | Omzet 21% |
| `r1a_btw` | `bd-ob:TaxHighRate` | BTW 21% |
| `r1b_omzet` | `bd-ob:TaxableSalesLowRate` | Omzet 9% |
| `r1b_btw` | `bd-ob:TaxLowRate` | BTW 9% |
| `r1e_omzet` | `bd-ob:TaxableSalesZeroRated` | 0% omzet |
| `r5b_voorbelasting` | `bd-ob:InputTax` | Voorbelasting |
| `r5c_subtotaal` | `bd-ob:TaxPayable` | Te betalen (positief = betalen) |

The XBRL instance document must also include:
- Period context (quarter start/end dates)
- Reporting entity (OIN, BTW number)
- Taxonomy namespace declarations
- Decimal precision attributes

**Confidence: MEDIUM** — XBRL taxonomy element names are based on typical Dutch BD taxonomy
structure; exact element names require verified access to the NT taxonomy files from sbr-nl.nl
(Omzetbelasting 2026 taxonomy package).

#### 3. WUS SOAP Envelope

The XBRL payload is wrapped in a WUS SOAP envelope per the Digipoort koppelvlak specification:

```xml
<SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/"
                   xmlns:aanlever="http://logius.nl/digipoort/koppelvlak/1.2/">
  <SOAP-ENV:Header>
    <aanlever:aanleverRequest>
      <aanlever:berichtsoort>Omzetbelasting</aanlever:berichtsoort>
      <aanlever:aanleverkenmerk>[UUID v4]</aanlever:aanleverkenmerk>
      <aanlever:identiteitBelanghebbende>
        <aanlever:nummer>[RSIN nummer — 9 digits, no NL prefix]</aanlever:nummer>
        <aanlever:type>BTW</aanlever:type>
      </aanlever:identiteitBelanghebbende>
      <aanlever:rolBelanghebbende>Bedrijf</aanlever:rolBelanghebbende>
      <aanlever:berichtInhoud>
        <aanlever:mimeType>application/xml</aanlever:mimeType>
        <aanlever:bestandsnaam>ob-aangifte.xbrl</aanlever:bestandsnaam>
        <aanlever:inhoud>[Base64 encoded XBRL payload]</aanlever:inhoud>
      </aanlever:berichtInhoud>
    </aanlever:aanleverRequest>
  </SOAP-ENV:Header>
  <SOAP-ENV:Body/>
</SOAP-ENV:Envelope>
```

**Confidence: MEDIUM** — Based on published WUS koppelvlak specification structure; exact
namespace URLs require verified Logius documentation (some behind Aansluit Suite login).

#### 4. Authentication — Mutual TLS

Digipoort authenticates via **mutual TLS (mTLS)** using the PKIoverheid certificate.
There is no username/password or OAuth token — the certificate IS the credential.

In Rust (Tauri backend):
```rust
// Using reqwest with native-tls (supports PKCS12 on all platforms)
let identity = reqwest::Identity::from_pkcs12_der(&pkcs12_bytes, &cert_password)?;
let client = reqwest::Client::builder()
    .identity(identity)
    .build()?;
let response = client
    .post("https://[digipoort-endpoint]/aanleverservice")
    .header("Content-Type", "text/xml; charset=utf-8")
    .header("SOAPAction", "\"\"")
    .body(soap_envelope_xml)
    .send()
    .await?;
```

The certificate file (.p12 or .pfx) + password must be provided by the user and stored
securely (or entered each time). **Never persist the private key without encryption.**

#### 5. Response Handling

Digipoort's WUS response is synchronous for delivery acknowledgment:
- **Synchronous acknowledgment:** SOAP response with `aanleverResponse` containing a
  kenmerk (reference number) — store in `btw_periods.digipoort_ref`
- **Error codes:** SOAP fault or numeric error codes
  - Type 1100: message format error
  - Type 1405: field length violation (e.g., `nl-cd:StreetNameNL` > 24 chars per NT20 reporting rules)
- **Asynchronous confirmation:** Belastingdienst may send a `servicebericht Aanslag OB` via
  Digipoort as a separate response; most small tools do not implement the polling flow

#### 6. Test Environment

Logius provides a preproductie environment at a separate endpoint:
- Registration required via `aansluiten.procesinfrastructuur.nl`
- Test certificates are separate from production PKI certificates
- Must test with realistic XBRL payloads before production use

### Table Stakes

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Certificate file (PKCS12/PFX) import | Required for mTLS auth | Medium | File picker + password input |
| Certificate validation on import | Fail fast, not at submission | Medium | Parse PKCS12, check expiry, verify OIN |
| XBRL OB-aangifte message generation | Core payload | High | Requires NT taxonomy structure |
| SOAP envelope construction | WUS protocol wrapper | High | Manual XML construction in Rust |
| mTLS POST to Digipoort endpoint | Actual submission | High | reqwest + PKCS12 identity |
| Store digipoort_ref in btw_periods | Audit trail | Low | Column already exists in schema |
| Mark period as submitted on success | Status update | Low | `submitBtwPeriod()` exists |
| Error display (SOAP faults + error codes) | User feedback | Medium | Parse SOAP fault element |
| Preproductie / productie endpoint toggle | Safe testing | Low | Config flag in settings |

### Differentiators

| Feature | Value | Complexity | Notes |
|---------|-------|------------|-------|
| Certificate expiry warning | Prevents surprise failures | Low | Check cert NotAfter on import |
| Human-readable error explanations | BD error codes are cryptic | Medium | Map known codes to NL explanations |
| Submission confirmation receipt | Audit evidence | High | Requires Digipoort bevestiging polling |

### Anti-Features

| Anti-Feature | Why Avoid | Instead |
|--------------|-----------|---------|
| Keychain/OS keystore for cert | Over-engineered; security benefit limited vs complexity | Store cert path in settings; user enters password each submission |
| Proxy/intermediary submission service | Defeats "local-only" value proposition | Direct Digipoort connection or skip entirely |
| Automatic error correction and resubmit | Too dangerous for tax filings | Show error, require user to review and re-trigger |

### Dutch Compliance Notes

- **Filing ≠ payment:** Submission via Digipoort creates the filing record. Payment is
  separate — user must transfer the `r5c_subtotaal` amount via bank transfer.
- **Correction (correctiebericht):** If a submitted aangifte needs correction, a
  `correctieaangifte` must be filed — different message type, different flow. **Out of scope.**
- **Period sequence:** Best practice is to file in order (Q1 before Q2, etc.)
- **RSIN vs BTW-nummer:** Eenmanszaak uses RSIN (from KVK) as the identifier.
  The BTW-nummer is `NL[RSIN]B01`. In the XBRL payload, use the 9-digit RSIN without the NL prefix.
- **OIN format:** Typically `00000003[KVK 8-digit number]` — derived from KVK number
- **Submission window:** Aangifte can be submitted from the 1st day of the new quarter
  through the deadline date (e.g., Q1: 1 April – 30 April)
- **Street name length:** BD taxonomy validation rejects `nl-cd:StreetNameNL` > 24 characters
  (confirmed from SBR Reporting Rules NT20_BD_20251210, published 2 March 2026)

### Complexity: **VERY HIGH**

| Sub-task | Complexity | Risk |
|---|---|---|
| PKI certificate management in Rust (reqwest + PKCS12) | High | Platform differences; password handling |
| XBRL OB-aangifte message construction | Very High | Taxonomy files behind Aansluit Suite login |
| SOAP/WUS envelope + HTTP POST | High | No Rust SOAP library; manual XML construction |
| Test environment registration with Logius | High | Process takes days; requires OIN |
| Certificate procurement (PKIoverheid) | High | Requires business identity verification; days-weeks |
| Error code mapping | Medium | Partially documented codes |

**Total estimated implementation: 4-6 weeks including research, Logius registration,
certificate procurement, test environment validation, and documentation.**

### Dependencies on Existing Features

- `lockBtwPeriod()` must be called first (period must be `final` status)
- BTW-06 validation should pass before DIG-01 submission is permitted (gate check)
- `btw_periods.digipoort_ref` column already in schema (migration 001)
- `submitBtwPeriod()` already sets `status = 'submitted'` — call after successful POST
- `settings.btw_nummer` — used as identifier in XBRL payload

---

## Feature Dependencies (v2.0)

```
RECON-01 (bank reconciliation)
  └── No blocking dependencies on other v2 features

WIN-01 (Windows packaging)
  └── No blocking dependencies on other v2 features
      (parallel track; set up CI/CD first)

BTW-06 (validation)
  └── Existing: BTW period data, rubrieken, deadline functions
  └── Blocks: DIG-01 (must validate before submitting)

DIG-01 (Digipoort)
  └── BTW-06 must pass (validation gate)
  └── Period must be status='final' (lockBtwPeriod called)
  └── External: PKIoverheid cert + OIN + Logius registration
      (prerequisites take days-weeks; must start early)
```

## MVP Recommendation

**Build in this order:**

1. **WIN-01** — Run in parallel with all feature development. Set up GitHub Actions pipeline
   early so Windows builds are available for testing throughout v2.

2. **BTW-06** — Low complexity, high value. Completes the BTW aangifte flow and makes the
   existing form more trustworthy. Natural prerequisite gate for DIG-01.

3. **RECON-01** — Low complexity, self-contained. Addresses a genuine daily-use need.
   All infrastructure (SQL, components) already exists.

4. **DIG-01** — Very high complexity. Consider phasing:
   - **Phase A:** Certificate management UI + XBRL generation preview (no live submission)
   - **Phase B:** Live submission to preproductie after Logius registration
   - **Phase C:** Production submission after test validation
   - **Pragmatic alternative:** Defer DIG-01 to v2.1 after WIN-01, BTW-06, RECON-01 are
     stable. The "correct BTW aangifte" value proposition is complete without Digipoort;
     users can manually submit via the Belastingdienst web portal using the computed rubrieken.

---

## Confidence Assessment (v2.0)

| Area | Confidence | Basis |
|------|------------|-------|
| RECON-01 complexity + design | HIGH | Direct code reading; SQL/UI patterns clear |
| WIN-01 Tauri packaging | HIGH | Official Tauri docs (Context7 + v2.tauri.app) |
| BTW-06 validation rules | HIGH | Belastingdienst deadline rules in btw.ts verified + NL tax law |
| Digipoort protocol (WUS, not REST) | HIGH | Official logius.nl sources verified 2026-05-07 |
| Digipoort XBRL payload format | MEDIUM | NT taxonomy structure known; exact element names need NT taxonomy download |
| Digipoort SOAP envelope format | MEDIUM | WUS koppelvlak structure known; some detail behind Aansluit Suite login |
| PKI cert logistics for eenmanszaak | MEDIUM | General PKIoverheid knowledge; specific CA procedure requires CA docs |

---

## Sources (v2.0)

- **Logius Digipoort main page:** https://logius.nl/domeinen/gegevensuitwisseling/digipoort (verified 2026-05-07)
- **New Digipoort announcement:** https://logius.nl/actueel/stap-nu-over-op-de-nieuwe-digipoort-van-logius (verified 2026-05-07)
- **Digipoort migration page:** https://logius.nl/onze-dienstverlening/gegevensuitwisseling/digipoort/diensten/digipoort/migratie-naar-nieuwe-digipoort-0 (verified 2026-05-07)
- **Aansluit Suite Digipoort:** https://aansluiten.procesinfrastructuur.nl/ (verified 2026-05-07)
- **Digipoort koppelvlakken:** WUS voor bedrijven, FTP, ebMS — https://logius.nl/domeinen/gegevensuitwisseling/digipoort/documentatie
- **SBR Reporting Rules NT20_BD:** https://www.sbr-nl.nl/reporting-rules-nt20bd20251210-en-nt20bd20260218 (2 March 2026)
- **SBR-NL NT taxonomy docs:** https://www.sbr-nl.nl/werken-met-sbr/taxonomie/documentatie-nederlandse-taxonomie (Omzetbelasting 2017-2026)
- **Tauri Windows installer docs:** https://v2.tauri.app/distribute/windows-installer (HIGH confidence, Context7)
- **Tauri code signing:** https://v2.tauri.app/distribute/sign/windows
- **Existing codebase (direct inspection):** src/lib/btw.ts, src/lib/grootboek.ts, src-tauri/migrations/001_initial_schema.sql, src-tauri/tauri.conf.json

---
---
# Original v1.0 Feature Research (Preserved)
---
---

**Domain:** Desktop bookkeeping application — Dutch sole proprietors (eenmanszaken/ZZP)
**Researched:** 2026-05-02
**Confidence:** MEDIUM–HIGH (e-boekhouden verified via API docs; BTW rubrics from statutory knowledge + Belastingdienst site; Digipoort verified via Logius)

---

## Table Stakes

Features users expect without asking. Missing = product feels incomplete or untrustworthy.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Double-entry journal entries (debet/credit) | Correct bookkeeping foundation; required for accurate BTW | Medium | Every mutation must balance; grootboekrekening per row |
| Grootboekrekeningen (chart of accounts) | Core of any bookkeeping tool | Low | Standard Dutch schema expected out of the box |
| P&L report (Winst- en verliesrekening) | Primary view of business health; accountants ask for this | Medium | Derived from expense/revenue ledgers |
| Balance sheet (Balans) | Statutory requirement; needed annually for IB aangifte | Medium | Assets/liabilities/equity at a point in time |
| BTW calculation per period | Core Dutch compliance task — quarterly for most | Medium | Separate 21%, 9%, 0%/exempt; in/excluding BTW |
| BTW aangifte overzicht (filled-in form) | Users need to copy to Mijn Belastingdienst or auto-submit | Medium | Rubrics 1a–5e; see Dutch-Specific section |
| Debiteuren/crediteuren tracking | Know who owes what; outstanding invoices | Low–Medium | Log only (no invoice creation needed) |
| Fiscal year management | Users close a year and start a new one | Medium | Opening balances carry forward |
| Search and filter on mutations | Find a booking from 3 months ago quickly | Low | Filter by date range, rekening, bedrag, omschrijving |
| Data backup / export | Local app means user owns the backup; they'll ask | Low | JSON or CSV export of all data is sufficient |
| Audit trail / journal view | Accountant or user wants to see all bookings chronologically | Low | Read-only dagboek view |

---

## Differentiators

Features that set Taxy apart. Not universally expected, but genuinely valued by the target user.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Runs fully locally — no subscription** | Zero monthly cost forever; no cloud dependency; data stays local | Low (architecture) | Core differentiator vs e-boekhouden (€16–€30/mo) |
| **No login / no account required** | Opens and works immediately; no password resets | Very Low | Pure desktop app — no auth needed |
| **Digipoort BTW submission** | Submit BTW aangifte directly from the app; no manual copy-paste | High | PKI certificate required; new Digipoort (REST API, post March 2026) |
| **e-boekhouden import (CSV/Excel)** | Zero-friction migration path for the primary target audience | Medium | Parse e-boekhouden export format; map to local schema |
| **Pre-filled BTW aangifte PDF/form view** | See exactly what to fill into Mijn Belastingdienst | Medium | Shows rubrics 1a–5e with calculated amounts |
| **KOR indicator** | Warn user if they're approaching €20K/year threshold | Low | KOR = BTW vrijstelling below €20K; show running total |
| **Correct opening balance import** | e-boekhouden recommends setting a beginbalans; Taxy should support this cleanly | Medium | One-time balance entry to avoid importing full history |
| **Transparant dubbel boekhouden** | Show debet/credit explicitly — don't hide the accounting | Medium | Power users from e-boekhouden understand grootboek |
| **Cost center tracking (kostenplaatsen)** | Split costs by project/activity | Low | Optional field per row; used in e-boekhouden too |
| **BTW suppletie overzicht** | Show corrections needed if previous period had errors | Medium | Suppletieformulier workflow |

---

## Anti-Features

Features to **explicitly not build** — each represents scope creep with high cost and low value for the target user.

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| **Invoice creation / sending** | Requires template engine, PDF generation, email sending, UBL; users already have tools (Word, Moneybird free tier, etc.) | Log invoice metadata (number, date, amount, relation, BTW code) only |
| **Bank import (MT940/CAMT.053)** | File format parsing, bank-specific quirks, reconciliation UI; full feature on its own | Manual entry; v2 might add this |
| **OCR / scan & herken** | Requires ML model or cloud API; out of scope for local app | Users enter receipts manually |
| **Automatic bank linking (PSD2/Open Banking)** | OAuth flows, bank API credentials, data residency issues | Explicitly local-only |
| **Offertes / quotation module** | Entirely separate product domain | Ignore |
| **Urenregistratie (time tracking)** | Separate domain; many dedicated tools exist | Ignore |
| **Ledenadministratie (member registry)** | Only relevant for associations (verenigingen); not eenmanszaak | Ignore |
| **Product catalogue / voorraad** | Inventory management is a different product | Ignore |
| **Multi-user / accountant access** | Requires auth, permissions, audit; cloud dependency | Single-user desktop; share via file export |
| **Mobile app** | Different platform, different UX; adds huge scope | Desktop only |
| **CRM / relatiebeheer beyond basic** | Beyond storing name/IBAN for BTW, this is another product | Store just enough relation info for invoices (naam, adres, BTW-nummer) |
| **EU VAT / OSS / ICP** | Multi-country VAT is a different compliance domain | Dutch BTW only; if user needs EU, use an accountant |
| **XBRL / SBR reporting** | Required for annual accounts submitted to KvK for BV/NV; NOT for eenmanszaak | Eenmanszaken don't file with KvK |
| **Payroll (salarisadministratie)** | Entirely separate compliance domain (loonheffing, etc.) | Ignore |
| **Multi-administration per install** | Adds routing/isolation complexity; target user has one bedrijf | One install = one administratie |
| **Webshop integrations** | Niche; complex; out of scope | Ignore |

---

## Dutch-Specific Requirements

### BTW Aangifte — Rubrics (Omzetbelasting Formulier OB)

The standard Dutch BTW return has these rubrics. Taxy must calculate and display each:

| Rubriek | Description | Typical Eenmanszaak Use |
|---------|-------------|------------------------|
| **1a** | Leveringen/diensten belast met hoog tarief (21%) — omzet excl. BTW | ✅ Primary — services revenue |
| **1b** | Leveringen/diensten belast met laag tarief (9%) — omzet excl. BTW | Conditional — food/books/medicines sellers |
| **1c** | Leveringen/diensten met overige tarieven, niet 0% | Rare — special rates |
| **1d** | Privégebruik (BTW correction for private use of business assets) | Common for car/phone/home office |
| **1e** | Leveringen/diensten belast met 0% of niet bij u belast | Zero-rated / exempt sales |
| **2a** | Leveringen naar landen buiten EU (export) | Rare for typical ZZP |
| **2b** | Leveringen naar landen binnen EU (ICP — intracommunautaire prestaties) | Some freelancers (B2B EU) |
| **3a** | Verlegde BTW (verwervingen met heffing verlegd naar u) | EU B2B purchases |
| **3b** | Verwervingen goederen uit EU-landen | Rare for service ZZP |
| **3c** | Invoer/diensten uit landen buiten EU | Rare |
| **4a** | Leveringen waarbij BTW verlegd (u bent afnemer) | Subcontracting / bouw |
| **4b** | Leveringen goederen vanuit andere EU-lidstaat | Rare |
| **5a** | Verschuldigde BTW (sum of tax from 1–4) | Calculated |
| **5b** | Voorbelasting — aftrekbare BTW op inkopen/kosten | ✅ Primary — input tax reclaim |
| **5c** | Subtotaal (5a − 5b) | Calculated |
| **5d** | Vermindering KOR (if applicable) | Only if KOR opted in |
| **5e** | Te betalen / terug te vragen | ✅ Final result |

**MVP focus:** Rubrics 1a, 1b, 1e, 5a, 5b, 5c, 5e cover 95%+ of eenmanszaak use cases.
**Phase 2:** Add 1d (privégebruik correction wizard), 2b (EU ICP), 3a (verlegging).

### BTW Periodes (Filing Frequency)

| Regime | Trigger | Deadline |
|--------|---------|----------|
| **Kwartaal** (default) | Most eenmanszaken | Last day of month after quarter end (Q1 → 30 April, Q2 → 31 July, Q3 → 31 Oct, Q4 → 31 Jan) |
| **Maand** | High-volume or at BD request | Last day of following month |
| **Jaar** | Very low turnover, approved by BD | 31 March following year |
| **KOR** | Opted in, turnover < €20K/year | No BTW aangifte required (vrijstelling) |

Taxy must support quarterly periods as the primary flow, with month and year as configuration options.

### BTW Tarieven (Current NL Rates)

| Code | Rate | Category |
|------|------|----------|
| Hoog tarief | **21%** | Standard — most goods and services |
| Laag tarief | **9%** | Reduced — food, non-alcoholic drinks, medicines, books, art |
| Nultarief | **0%** | Export, intra-EU B2B, certain specific goods |
| Vrijgesteld | **exempt** | Healthcare, education, financial services (no BTW at all; no input tax deduction) |

**Note:** KOR users (omzet < €20K/year) are exempt from BTW entirely but lose the right to deduct input tax. Taxy should show a KOR warning when approaching the threshold.

### Standard Rekeningschema (Chart of Accounts)

Dutch bookkeeping uses a conventional account numbering. Taxy should ship a sensible default:

| Range | Category | Examples |
|-------|----------|---------|
| 0xxx | Vaste activa | Inventaris, auto, goodwill, afschrijvingen |
| 1xxx | Vlottende activa | Bank, kas, debiteuren, vooruitbetaald |
| 2xxx | Eigen vermogen | Kapitaal, privéopnames, winst vorig jaar |
| 3xxx | Lang vreemd vermogen | Hypotheek, leningen lang |
| 4xxx | Kort vreemd vermogen | Crediteuren, BTW te betalen, te betalen lonen |
| 7xxx | Omzet / opbrengsten | Omzet 21%, omzet 9%, overige opbrengsten |
| 8xxx | Inkoopkosten / directe kosten | Inkoopprijs verkochte diensten |
| 9xxx | Bedrijfskosten | Huur, energie, kantoorkosten, autokosten, reclame |

**Note on RGS:** The Referentie GrootboekSchema (RGS) is the official Dutch standard chart of accounts supported by accountancy software. RGS uses a hierarchical code structure (e.g., BBalVas = Balans, Vaste Activa). Taxy does NOT need to implement full RGS compliance — this is for SBR/XBRL reporting which eenmanszaken don't need. A simpler conventional numbering scheme suffices. Allow user customization on top of defaults.

### Digipoort — CRITICAL UPDATE

Digipoort is the Belastingdienst's machine-to-machine submission gateway (via Logius).

**⚠️ Breaking change in progress:**
- Old Digipoort (WUS/SOAP interface): **shut down 31 March 2026**
- New Digipoort: launched November 2025, REST/JSON based, PKI certificates still required
- All software connecting to Digipoort must migrate to the new interface

**Implications for Taxy:**
- Do NOT implement the old WUS/SOAP Digipoort — it's dead
- Target the **new Digipoort API** (REST, announced Dec 2025)
- PKI certificate (PKIoverheid) required — user must obtain their own cert
- Certificate handling is the main complexity (DER/PEM, mutual TLS)
- BTW aangifte submission format: XML payload in SBR/XBRL-like wrapper

**Confidence:** HIGH (verified at logius.nl, Feb 2026 announcement)

### Statutory Recordkeeping (Bewaarplicht)

| Requirement | Detail |
|-------------|--------|
| Retention period | 7 years for all fiscal records (Art. 52 AWR) |
| Records required | All invoices (received and sent), bank statements, contracts, journals |
| Annual IB aangifte | Inkomstenbelasting (income tax) — filed by eenmanszaak owners; Taxy does NOT need to generate this (accountant or MijnBelastingdienst handles it) |
| KvK filing | Eenmanszaken do NOT need to file annual accounts with KvK (unlike BV/NV) |
| BTW number | BTW-id (NL123456789B01 format) required on invoices; stored in app settings |

---

## e-boekhouden Feature Comparison

### e-boekhouden Feature Set (verified via API + website)

e-boekhouden has these modules (source: e-boekhouden.nl/functies + API):

| Module | e-boekhouden | Taxy | Decision |
|--------|-------------|------|----------|
| Boekhouden (mutations/journal) | ✅ | ✅ Keep | Core |
| Grootboekrekeningen (chart of accounts) | ✅ | ✅ Keep | Core |
| BTW aangifte | ✅ | ✅ Keep | Core |
| Digipoort submission | ✅ | ✅ Keep (optional) | Differentiator |
| Kostenplaatsen (cost centers) | ✅ | ✅ Keep | Low complexity, high value |
| Relatiebeheer (basic) | ✅ | ✅ Keep (minimal) | Name/BTW-nr/IBAN only |
| Import (CSV/XLS mutations, ledgers) | ✅ | ✅ Keep | Migration path |
| Export (data download) | ✅ | ✅ Keep | User data portability |
| Facturatie (invoice creation + sending) | ✅ | ❌ Drop | Out of scope |
| Bankkoppeling (automated bank import) | ✅ | ❌ Drop | Out of scope for v1 |
| Scan & Mail & Herken (OCR) | ✅ | ❌ Drop | Cloud dependency, complex |
| Offertes module | ✅ | ❌ Drop | Different product domain |
| Urenregistratie | ✅ | ❌ Drop | Different product domain |
| Ledenadministratie | ✅ | ❌ Drop | Associations only, not ZZP |
| Productbeheer / voorraad | ✅ | ❌ Drop | Inventory management |
| Mobiele app | ✅ | ❌ Drop | Desktop only |
| Multi-administrations | ✅ | ❌ Drop | One install = one bedrijf |
| Multi-user / accountant access | ✅ | ❌ Drop | Local single-user |
| Webshop koppelingen | ✅ | ❌ Drop | Niche integrations |
| Email templates | ✅ | ❌ Drop | No email needed |
| Cloud storage / sync | ✅ (SaaS) | ❌ Drop | Core differentiator |

### e-boekhouden Export Format (for import mapping)

e-boekhouden supports exporting:
- Mutaties (mutations) — CSV/XLS with columns: datum, rekening, tegenrekening, omschrijving, debet, credit, BTW-code, factuurnummer
- Relaties (relations) — CSV with name, address, BTW-nr
- Grootboekrekeningen — CSV with code, omschrijving, categorie

Taxy's import must handle these formats. The mutation export is the most critical — it allows historical data migration.

---

## Feature Dependencies

```
Double-entry journal entries
  → requires: Grootboekrekeningen (chart of accounts)
  → requires: Fiscal year / period definition
  → enables:  BTW calculation
  → enables:  P&L report
  → enables:  Balance sheet

BTW aangifte form view
  → requires: Double-entry journal with BTW codes per row
  → requires: Period selection (kwartaal/maand/jaar)
  → enables:  Digipoort submission

Digipoort submission
  → requires: BTW aangifte calculation
  → requires: PKI certificate (user-provided)
  → requires: New Digipoort REST API integration

e-boekhouden import
  → requires: Grootboekrekeningen schema in place
  → requires: Opening balance support
  → enables:  Historical data migration
```

---

## MVP Recommendation

**Prioritize (must ship together — they're interdependent):**
1. Grootboekrekeningen with standard Dutch schema + customization
2. Double-entry journal entry (mutation) with BTW code per row
3. Period management (kwartaal/maand/jaar; fiscal year open/close)
4. BTW aangifte calculation + prefilled form view (rubrics 1a, 1b, 1e, 5a, 5b, 5c, 5e)
5. P&L and balance sheet reports
6. e-boekhouden CSV/XLS import (mutations + opening balance)
7. Basic relation storage (debiteuren/crediteuren name + BTW-nr)
8. Invoice log (date, number, amount, BTW, relation, paid/unpaid)

**Defer to v2:**
- Digipoort submission — complex PKI + new API; prefilled form + manual entry in Mijn Belastingdienst is acceptable for v1
- Bank import — manual entry sufficient for < 20 invoices/month
- Cost centers — nice to have; don't block v1
- 1d privégebruik correction wizard — add when accounting accuracy demands it
- 2b/3a EU VAT rubrics — add only if users request it

---

## Sources

- e-boekhouden API docs (verified via Context7): `https://api.e-boekhouden.nl/swagger/v1/swagger`
- e-boekhouden feature pages: `https://www.e-boekhouden.nl/functies`, `https://www.e-boekhouden.nl/functies/importfuncties`
- Logius Digipoort migration (HIGH confidence, verified Feb 2026): `https://www.logius.nl/onze-dienstverlening/gegevensuitwisseling/digipoort`
- Belastingdienst BTW aangifte overview: `https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/btw_aangifte_doen_en_betalen/`
- BTW rubrics (MEDIUM confidence — standard Dutch statutory knowledge; not directly scraped from a single source; consistent with AWR and OB form OB-0Z3Z7OLMN6)
- KOR threshold (MEDIUM confidence — €20K since 2020 reform; statutory): `https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/tarieven_en_vrijstellingen/vrijstellingen/kleineondernemersregeling/`
