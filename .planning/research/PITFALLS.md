# Domain Pitfalls — v2.0 Feature Additions

**Domain:** Adding Digipoort REST API, Windows packaging, BTW validation, and bank reconciliation to existing Tauri 2.x + React + SQLite desktop app
**Researched:** 2026-05-04
**Confidence:** HIGH for Windows/Tauri (Context7 + official Tauri docs verified); MEDIUM for Digipoort REST API (new API launched Nov 2025, sparse public docs — inferred from Logius site + Digikoppeling standards); HIGH for BTW date math (existing codebase reviewed + Belastingdienst rules applied); HIGH for SQLite window functions (Cargo.lock versions confirmed)

> **Scope note:** This file covers pitfalls *specific to the v2.0 additions* to the existing app. v1.0 pitfalls (floating-point money, double-entry imbalance, etc.) are already solved — see codebase comments prefixed `D-xx`.

---

## Quick Reference: Pitfall Table

| Pitfall | Area | Likelihood | Impact | Phase |
|---------|------|-----------|--------|-------|
| reqwest rustls cannot load PKCS#12 certificates | Digipoort | HIGH | BLOCKER | Digipoort phase |
| Certificate storage is plain filesystem (no keychain) | Digipoort | HIGH | HIGH | Digipoort phase |
| OIN ≠ BTW nummer — wrong field sent to Digipoort | Digipoort | HIGH | BLOCKER | Digipoort phase |
| Test endpoint accepts real credentials; submits silently | Digipoort | MEDIUM | HIGH | Digipoort phase |
| Eenmanszaak may not qualify for OIN/PKI cert | Digipoort | HIGH | BLOCKER | Digipoort phase |
| New REST API docs behind Logius login — sparse public docs | Digipoort | HIGH | HIGH | Digipoort phase |
| SmartScreen warning on unsigned/OV-signed installer | Windows | HIGH | HIGH | Windows phase |
| WebView2 absent on Windows 10 pre-May 2020 | Windows | MEDIUM | HIGH | Windows phase |
| Cross-compile from macOS produces NSIS only, needs LLVM | Windows | HIGH | MEDIUM | Windows phase |
| sqlx (tauri-plugin-sql) uses system SQLite on Windows → no bundled → link failure | Windows | HIGH | BLOCKER | Windows phase |
| Windows path separators break hardcoded Rust paths | Windows | MEDIUM | MEDIUM | Windows phase |
| BTW deadline shifts to next business day on weekends/holidays | BTW validation | MEDIUM | MEDIUM | BTW validation phase |
| r5c_subtotaal sign confusion: positive = pay, negative = receive | BTW validation | HIGH | MEDIUM | BTW validation phase |
| KOR active → no quarterly aangifte required (but code still shows form) | BTW validation | MEDIUM | MEDIUM | BTW validation phase |
| BTW nummer format NLxxxxxxxxxB01 not validated before Digipoort call | BTW validation | MEDIUM | HIGH | BTW + Digipoort phase |
| Period-filtered running balance starts at 0 instead of carry-forward | Bank reconciliation | HIGH | HIGH | Reconciliation phase |
| Same-date transaction order differs from bank statement | Bank reconciliation | HIGH | MEDIUM | Reconciliation phase |
| Opening balance transaction must be included in balance sum | Bank reconciliation | MEDIUM | HIGH | Reconciliation phase |
| Window function SQL syntax rejected if wrong SQLite version | Bank reconciliation | LOW | BLOCKER | Reconciliation phase |

---

## 1. Digipoort REST API Pitfalls

---

### CRITICAL — Eenmanszaak May Not Be Eligible for PKIoverheid Organisatiecertificaat

**What goes wrong:** You build the entire Digipoort integration assuming the user can get a PKIoverheid certificate, then discover that eenmanszaken (natural persons) cannot get an organisatiecertificaat. The PKIoverheid organisatiecertificaat requires a KVK-registered organization with an RSIN. An eenmanszaak IS registered with KVK but for tax purposes is a natural person using BSN, not RSIN.

**Why it happens:** The Digipoort documentation assumes an organization (bedrijf met rechtspersoonlijkheid or at minimum an inschrijving in the handelsregister). The distinction between KVK inschrijving (which an eenmanszaak has) and a legal entity with RSIN is subtle. Some certificate authorities issue certificates to eenmanszaken using the KVK nummer; others require RSIN.

**Consequences:** If the user cannot obtain the required certificate, the entire Digipoort feature is blocked — they can fill in the aangifte form in the app but cannot submit it. The feature delivers no value to most target users.

**Prevention:**
- Do a pre-launch spike: contact at minimum two PKIoverheid-trusted CAs (QuoVadis, DigiCert, KPN PKIoverheid) and confirm whether eenmanszaken with a KVK nummer (no separate RSIN) can obtain an organisatiecertificaat.
- Design the feature as **optional from day 1**: always allow manual submission (the existing "markeer als ingediend" flow). Digipoort is an enhancement, not a prerequisite.
- If certificate is obtainable: document the exact step-by-step in the app's help section, because the process takes 1–2 weeks.
- Consider: most eenmanszaken use accountant software that handles Digipoort on their behalf via that software's aggregated certificate. Direct filing by the ondernemer themselves is rare.

**Detection:** Before building: get one user to try acquiring a PKIoverheid certificate. Test the flow manually.

**Phase:** Must be confirmed BEFORE starting the Digipoort implementation phase. If blocked, de-scope to manual-only.

---

### CRITICAL — reqwest Default Backend (rustls) Cannot Load PKCS#12 Certificates

**What goes wrong:** PKIoverheid certificates are delivered as PKCS#12 (.p12 / .pfx) files containing the private key, certificate, and CA chain. The default reqwest TLS backend in Rust is `rustls`, which **does not support PKCS#12 format natively**. Calling `reqwest::Identity::from_pkcs12_der()` will fail at runtime or not compile without the `native-tls` feature.

**Why it happens:** rustls works exclusively with PEM-encoded certificates and keys. PKCS#12 is an OpenSSL/Windows-native format. reqwest's `native-tls` feature delegates to the OS TLS stack (Schannel on Windows, Security.framework on macOS, OpenSSL on Linux) which all support PKCS#12.

**Consequences:** The mTLS handshake fails silently or the app panics when loading the certificate. Digipoort returns an authentication error (or connection is refused) with no useful error message from the Rust side.

**Prevention:**
```toml
# Cargo.toml — add native-tls feature to reqwest
reqwest = { version = "0.12", features = ["native-tls", "multipart"] }
# NOT: default-features = true (which includes rustls-tls)
```
- Use `reqwest::Identity::from_pkcs12_der(bytes, password)` with `native-tls` feature.
- On macOS: Security.framework is used; on Windows: Schannel; both handle PKCS#12.
- **Cross-compilation caveat:** `native-tls` requires OpenSSL on Linux and native SDK on macOS/Windows. This complicates cross-compilation from macOS to Windows (see Windows pitfalls).
- Alternative: extract PEM from P12 (using `openssl pkcs12`) and use rustls — but then the user must do the extraction, adding friction.

**Detection:** Write an integration test that loads a real (test) PKIoverheid P12 file and performs the TLS handshake against the pre-production Digipoort endpoint. Run this before writing any business logic.

**Phase:** Digipoort phase, day 1 spike.

---

### CRITICAL — OIN Is Not the BTW Nummer

**What goes wrong:** The Digipoort REST API authenticates the sender by their OIN (Organisatie Identificatie Nummer), which is embedded in the PKIoverheid certificate. The app currently stores the `btw_nummer` (e.g., `NL123456789B01`) in settings. These are **different identifiers** and cannot be used interchangeably in the API call.

**Why it happens:** The BTW nummer is issued by Belastingdienst and encodes the BSN or RSIN. The OIN is issued by Logius and follows its own scheme:
- KVK-based OIN: `00000004` + 8-digit KVK number (left-padded) = 20 digits total
- The OIN must **match** what is in the PKIoverheid certificate's Subject field
- Sending the BTW nummer where an OIN is expected causes an authentication or authorization rejection

**Consequences:** The API call is rejected. The error message from Digipoort ("onbekende aansluiter" or similar) gives no hint that the wrong identifier was used.

**Prevention:**
- Add a separate `oin` field to the settings table (migration).
- Validate OIN format: 20 digits, starts with `00000004` for KVK-based entities.
- In the settings UI, show both BTW nummer and OIN as separate fields with a tooltip explaining the difference.
- When the user loads their P12 certificate, extract the OIN from the certificate Subject automatically and pre-fill the OIN field (the OIN is in the certificate's serial or organizationIdentifier field).

**Detection:** Add a unit test that asserts `settings.oin !== settings.btw_nummer` and that the OIN passes a regex `/^\d{20}$/`.

**Phase:** Digipoort phase — schema migration + settings UI must be done before any API call.

---

### CRITICAL — Certificate Private Key Stored Without OS Keychain Protection

**What goes wrong:** The .p12 certificate file is stored in the app's data directory (e.g., `%APPDATA%\taxy\`) as a plain file. The password protecting the private key must also be stored somewhere. If stored in the SQLite `settings` table, the password is effectively plaintext (SQLite file is readable by anyone with filesystem access as the same user). A compromised machine = compromised tax filing capability.

**Why it happens:** Tauri has no built-in OS keychain integration. The standard solution is `tauri-plugin-store` (JSON) or the SQLite settings table — neither encrypts at rest.

**Consequences:** Any malware running as the same Windows user can read the P12 file and its password, and could submit fraudulent BTW aangiftes on the user's behalf. This is a significant abuse vector for tax fraud.

**Prevention:**
- Use `tauri-plugin-stronghold` for storing the certificate password — it provides OS-backed encryption using the Stronghold memory security framework.
- Alternatively, on Windows: use the Windows Data Protection API (DPAPI) via `wincred` crate to encrypt the password before writing to SQLite.
- Store the P12 file in the app data dir (user-owned), but encrypt the password separately.
- Minimum acceptable: require the user to re-enter the certificate password each session (session-only in-memory storage). This is friction but avoids persistent secret storage.
- Document clearly in the UI: "Uw certificaat wordt beveiligd opgeslagen. Deel uw certificaatbestand niet met anderen."

**Detection:** Manual test: read `%APPDATA%\taxy\settings.db` after storing a certificate password. If the password is visible in any form, storage is insecure.

**Phase:** Digipoort phase, before certificate loading UI is built. Decide storage strategy upfront; retrofitting is hard.

---

### HIGH — Pre-Production Endpoint Uses Different Certificate Chain

**What goes wrong:** The Digipoort pre-production environment (`https://preprod.digipoort.nl/`) uses a different PKIoverheid certificate chain than production. If you build and test against pre-production (correct), then switch to production without updating the CA bundle, TLS verification fails.

**Why it happens:** Pre-production Digipoort uses a "test" PKIoverheid hierarchy (separate root CA), not the production PKIoverheid root. reqwest's default behavior uses OS root store (with `native-tls`) or Mozilla's bundle (with rustls). Neither automatically trusts the test CA.

**Consequences:** All production submissions fail with TLS errors until the correct CA bundle is configured. Worse: if you add `danger_accept_invalid_certs(true)` as a workaround during development, you might ship with it enabled.

**Prevention:**
- **Never use `danger_accept_invalid_certs(true)` in any non-test code path.** Enforce this with a Clippy lint or CI check.
- Maintain two configurations: `preprod` (with pre-production CA bundle) and `production` (with standard PKIoverheid chain).
- Bundle the Logius Private Root CA G1 certificate chain (downloadable from Logius) as an embedded resource.
- Use a compile-time feature flag (`#[cfg(feature = "digipoort-preprod")]`) or a runtime setting (`settings.digipoort_env: 'preprod' | 'production'`).

**Detection:** Integration test: connect to the production endpoint with the pre-production CA — verify you get a TLS error, not a successful connection.

**Phase:** Digipoort phase. Build the env-switch before writing any submission code.

---

### HIGH — New REST API Has Sparse Public Documentation

**What goes wrong:** The new Digipoort REST API launched in November 2025 (the old WUS/SOAP interface was shut down March 31, 2026). The official technical documentation ("Aansluit Suite Digipoort") is behind a Logius portal login intended for software vendors, not available on logius.nl public pages.

**Why it happens:** Logius gates detailed API specs behind an intermediary registration process. The public logius.nl/domeinen/gegevensuitwisseling/digipoort/documentatie page still shows the old WUS documentation.

**Consequences:** You may build against stale WUS documentation, not the new REST API. The WUS SOAP envelope format is completely different from REST JSON. A single wrong assumption about endpoint URL, authentication header, or body format = non-functional integration.

**Prevention:**
- Contact Logius via `aansluitenopdigipoort@logius.nl` (the registration contact) to obtain the Aansluit Suite documentation package BEFORE starting implementation.
- Look for reference implementations from Dutch accounting software vendors who have already migrated (e.g., Exact, AFAS, Snelstart have public SDK documentation for their Digipoort integration).
- Check the GitHub org `Logius-standaarden` for any public specs (found: Digikoppeling REST API profile at `github.com/Logius-standaarden/Digikoppeling-Koppelvlakstandaard-REST-API` — this is the transport standard, not the BTW-specific spec).
- The `digipoort_ref` column already exists in `btw_periods` table — use this to store the submission reference ID from the new REST API response.

**Detection:** Before writing a line of Digipoort code, have a working test call (curl or Postman) to the pre-production endpoint using a test certificate. Only then write Rust code.

**Phase:** Pre-implementation spike must precede the Digipoort phase. If documentation cannot be obtained, defer the feature.

---

### MEDIUM — OB-aangifte XML Payload Format Must Match Current Tax Year Taxonomy

**What goes wrong:** BTW aangifte for Digipoort is not just a REST call with JSON numbers — the payload is an XBRL instance document (or structured XML) that must conform to the `bd-rpt-ob-aangifte` taxonomy for the relevant tax year. Taxonomy namespaces and field names changed between 2021 (nt15) and later years.

**Why it happens:** The Nederlandse Taxonomie (NT) is updated annually. An XBRL instance with the wrong taxonomy year or namespace URI is rejected by Digipoort's validation layer, even if all the numbers are correct.

**Consequences:** Silent rejection or cryptic "schema validation failed" error from Digipoort. Extremely hard to debug without access to the current taxonomy files.

**Prevention:**
- Obtain the current NT taxonomy (at `nltaxonomie.nl` or from the Logius Aansluit Suite package).
- Hardcode only the taxonomy namespace for the current year; make the year configurable for future updates.
- Test the XBRL instance against the taxonomy validator before submitting to pre-production.
- Store the submitted XML payload alongside the `digipoort_ref` in the database for audit purposes.

**Phase:** Digipoort phase. Requires a separate spike for XBRL payload construction.

---

## 2. Windows Packaging Pitfalls

---

### CRITICAL — sqlx (tauri-plugin-sql) Links System SQLite — Absent on Windows

**What goes wrong:** `tauri-plugin-sql` uses `sqlx` with the SQLite backend. The `sqlx` crate uses `libsqlite3-sys` **without** the `bundled` feature in the plugin's own `Cargo.toml`. On Windows, there is no system SQLite shared library. The build fails with a linker error about missing `sqlite3.lib` or similar, or at runtime fails because the DLL is not found.

**Confirmed by:** Cargo.lock in `tauri-apps/plugins-workspace` shows `libsqlite3-sys 0.30.1` without `bundled` in its dependency list. The app's own `rusqlite = { version = "0.31", features = ["bundled"] }` bundles SQLite 3.53.0 for Rust-side queries, but `tauri-plugin-sql`'s sqlx does NOT inherit this.

**Why it happens:** Cargo resolves features per crate, not globally. `rusqlite`'s bundled SQLite does not propagate to `sqlx`'s `libsqlite3-sys`. They are different crate instances with different SQLite builds.

**Consequences:** Windows build or runtime failure even though the macOS build works fine. This is a CI surprise — macOS works, `windows-latest` runner fails.

**Prevention:**
```toml
# Add to src-tauri/Cargo.toml to force bundled SQLite for ALL consumers
libsqlite3-sys = { version = "*", features = ["bundled"] }
```
This forces Cargo to unify `libsqlite3-sys` with the `bundled` feature, meaning sqlx also uses bundled SQLite (≥ 3.25.0, supporting window functions).

**Detection:** Add a `windows-latest` build to CI immediately (before any feature work). The failure will be obvious on first run.

**Phase:** Windows phase, day 1. Fix the Cargo.toml before any code is written for Windows.

---

### HIGH — Unsigned NSIS Installer Triggers Windows SmartScreen / Windows Defender

**What goes wrong:** The Tauri NSIS installer (`.exe`) built without a code signing certificate triggers "Windows protected your PC" SmartScreen dialog on first launch on any machine that downloaded it via browser. Windows Defender may also flag it as suspicious (heuristic — "new, rare, unknown binary").

**Why it happens:** Microsoft SmartScreen uses a reputation system based on code signing certificate history. A new binary from an unknown publisher (unsigned) or with a new OV certificate that has no download history shows the warning. OV certificates start with zero reputation — the warning disappears only after thousands of downloads from users who clicked "Run anyway."

**Confirmed by:** Tauri official docs state: "Code signing is required on Windows to allow your application to be listed in the Microsoft Store and to prevent a SmartScreen warning... it is not required to execute your application on Windows, as long as your end user is okay with ignoring the SmartScreen warning."

**Consequences:** Target users (Dutch eenmanszaak, non-technical) will see a red "Windows protected your PC" screen, panic, and either not install or report a "virus found" to the developer. High abandonment rate at first install.

**Prevention (in priority order):**
1. **EV (Extended Validation) certificate** → Immediate SmartScreen trust, no reputation build-up needed. Requires a hardware USB token (cannot be automated in standard CI). Cost: ~€350/year. Best option for a serious product.
2. **Azure Trusted Signing** (~€10/month) → OV-level certificate, issued by Microsoft. Builds reputation faster than third-party OV certs because Microsoft signs. Can be automated in GitHub Actions. Good option for a small project.
3. **Standard OV certificate** → SmartScreen warning persists until reputation builds (~hundreds of downloads). Not suitable for small user base.
4. **No signing** → Only viable if distributing to known/trusted users directly (e.g., directly share `.exe` without browser download). Not suitable for public distribution.

For initial Taxy v2.0 target audience (developer + circle of friends), option 4 is acceptable with explicit instructions ("click 'More info' → 'Run anyway'"). For broader distribution, plan for Azure Trusted Signing.

**Configure in tauri.conf.json:**
```json
{
  "bundle": {
    "windows": {
      "signCommand": "trusted-signing-cli -e https://wus2.codesigning.azure.net -a MyAccount -c MyProfile -d Taxy %1"
    }
  }
}
```

**Detection:** Test by downloading the installer via browser on a fresh Windows 10 VM. Do not test from a mapped drive or direct file copy — SmartScreen only triggers on downloads with Zone.Identifier mark.

**Phase:** Windows phase. Decide signing strategy before releasing any binary.

---

### HIGH — WebView2 Absent on Windows 10 Installs Before May 2020

**What goes wrong:** Tauri on Windows requires the Microsoft Edge WebView2 Runtime. The default installer mode (`downloadBootstrapper`) downloads WebView2 at install time. But if:
- The machine has no internet connection at install time, OR
- The corporate firewall blocks the Microsoft download CDN, OR  
- WebView2 bootstrapper install silently fails

…then the app opens to a blank white window or crashes immediately with no error message visible to the user.

**Why it happens:** Windows 10 21H1 (May 2021) and later ship with WebView2 pre-installed as part of the OS. Earlier Windows 10 versions (1809, 1903, 1909, 2004, 20H2) require WebView2 to be installed separately. The bootstrapper download approach assumes internet availability.

**Target users:** Dutch eenmanszaak may be running older hardware and older Windows 10 versions — this is a real risk, not an edge case.

**Prevention options (by installer size tradeoff):**

| Mode | Size overhead | Internet needed | Recommendation |
|------|--------------|----------------|---------------|
| `downloadBootstrapper` | +0 MB | YES at install | Default — avoid for target users |
| `embedBootstrapper` | +1.8 MB | YES at install | Minor improvement |
| `offlineInstaller` | +127 MB | NO | Recommended for target audience |
| `fixedRuntime` | +127 MB | NO | Advanced — pins WebView2 version |

```json
{
  "bundle": {
    "windows": {
      "webviewInstallMode": { "type": "offlineInstaller" }
    }
  }
}
```

**Detection:** Test on a VM with Windows 10 1909 with no internet. Verify the app installs and opens.

**Phase:** Windows phase. Set `offlineInstaller` as the default before first Windows release.

---

### HIGH — Cross-Compilation from macOS to Windows Requires Special Setup

**What goes wrong:** Running `cargo tauri build --target x86_64-pc-windows-msvc` from macOS fails because the MSVC toolchain is Windows-only. The macOS cross-compilation path for NSIS requires LLVM + LLD + xwin, and is marked "not tested as much" in official Tauri docs. WiX bundler is Windows-only and cannot cross-compile at all.

**Confirmed by:** Tauri docs state: "Cross compiling Windows apps on Linux and macOS hosts is possible with caveats when using NSIS. It is not as straight forward as compiling on Windows directly and is not tested as much. Therefore it should only be used as a last resort."

**Consequences:** Significant CI setup time. Subtle compile errors appear only for Windows-target code (e.g., `native-tls` with Schannel). Development cycle is slower because you cannot test Windows behavior on macOS.

**Prevention:**
- **Use GitHub Actions `windows-latest` runner** for Windows builds. This is the standard Tauri recommendation and eliminates all cross-compilation issues.
- On macOS: develop + test with macOS build; only trigger Windows builds in CI on push to `main`.
- If `native-tls` is used for Digipoort: test both macOS (Security.framework) and Windows (Schannel) TLS paths — they behave differently for PKCS#12 loading and certificate chain validation.

**Recommended CI matrix:**
```yaml
strategy:
  matrix:
    include:
      - platform: macos-latest
        args: '--target aarch64-apple-darwin'
      - platform: windows-latest
        args: '--target x86_64-pc-windows-msvc'
```

**Detection:** If cross-compilation is attempted: `brew install llvm && export PATH="/opt/homebrew/opt/llvm/bin:$PATH"` then `cargo tauri build --target x86_64-pc-windows-gnu`. Any error about missing Windows SDK headers = use the CI approach instead.

**Phase:** Windows phase. Set up CI pipeline before attempting any native Windows code.

---

### MEDIUM — Windows Path Separators Break Custom Rust File Operations

**What goes wrong:** The existing Rust backup code in `backup.rs` constructs paths. If any path is constructed using string concatenation with `/` instead of `std::path::Path::join()` or `PathBuf`, it fails silently on Windows (returns a path that doesn't exist).

**Why it happens:** macOS and Linux use `/` as separator; Windows uses `\`. `std::path` handles this, but string concatenation like `format!("{}/{}.db", dir, name)` produces the wrong separator.

**Prevention:**
- Audit all path construction in `backup.rs` and any new Windows-specific code.
- Use `PathBuf::push()` and `Path::join()` exclusively; never `format!()` for paths.
- Tauri's `appDataDir()` API returns OS-correct paths; use it as the starting point.
- Test on Windows: create a backup, verify the file exists at the expected Windows path.

**Detection:** `cargo clippy -- -W clippy::join_absolute_path` catches some path issues. Also: `grep -r "format!.*/"` in `src-tauri/src/` to find literal slash path construction.

**Phase:** Windows phase. Quick audit during initial Windows setup.

---

### LOW — NSIS Per-User Install Blocked by Some Enterprise Windows Policies

**What goes wrong:** Some Windows 10 machines (corporate environments, school PCs) have Group Policy that blocks per-user application installs. The Tauri NSIS installer defaults to per-user install (no UAC prompt). On these machines, the installer fails or the app cannot write to its data directory.

**Prevention:**
- For target users (eenmanszaak on personal machines), this is unlikely to be an issue.
- If enterprise support is needed later: configure Tauri for a per-machine NSIS installer (requires `requestedExecutionLevel: "requireAdministrator"` in tauri.conf.json).
- Document clearly: "Taxy is designed for personal installation. Administrator rights are not required."

**Phase:** Windows phase. Note for documentation, not a code change.

---

## 3. BTW Aangifte Validation Pitfalls

---

### HIGH — r5c_subtotaal Sign Convention Not Explained in UI

**What goes wrong:** The existing `BtwRubrieken.r5c_subtotaal` field is positive when the user **owes** money to Belastingdienst (te betalen) and negative when Belastingdienst **owes** the user a refund (terug te ontvangen). The current `AangifteForm.tsx` checks `r5cPositief` but the label must explicitly say "te betalen" vs "terug te ontvangen" — a missed label or inverted sign = user underpays or over-claims.

**Why it happens:** Sign conventions in double-entry bookkeeping are non-intuitive. The code already has `const r5cPositief = rubrieken.r5c_subtotaal >= 0` — the display is correct in v1.0, but the new validation feature must redundantly confirm the sign is correct in its output and not create a second (possibly inconsistent) computation path.

**Consequences:** User files an aangifte for €500 "te ontvangen" when they actually owe €500. Belastingdienst sends a naheffing with interest.

**Prevention for validation feature:**
- Do NOT re-derive te betalen/te ontvangen in the validation module — import directly from the existing `calcRubriekenLive()` / frozen `btw_periods` values.
- The validation output must use explicit Dutch phrases: `"Te betalen: €xxx"` (if positive) or `"Te ontvangen: €xxx"` (if negative, show absolute value).
- Add a unit test: `r5c_subtotaal = r5a - r5b`. When `r5b > r5a`, result must be negative; the display must say "terug te ontvangen."

**Detection:** Unit test with a scenario where voorbelasting (r5b) exceeds verschuldigde BTW (r5a) — common for a business that bought expensive equipment this quarter.

**Phase:** BTW validation phase. This is a display requirement, not a calculation change.

---

### MEDIUM — BTW Deadline Shifts to Next Business Day on Weekends/Holidays

**What goes wrong:** The existing `getBtwDeadline()` returns the last calendar day of the month following the quarter (April 30, July 31, October 31, January 31). Dutch tax law states that when this date falls on a **zaterdag, zondag, or recognized public holiday** (Koningsdag, Christmas, etc.), the deadline shifts to the **next business day** (eerstvolgende werkdag).

**Verified:** Running `getBtwDeadline()` against recent years:
- Q1 2023: returns 2023-04-30 (Sunday) → **actual legal deadline: 2023-05-01 (Monday)**
- Q4 2025: returns 2026-01-31 (Saturday) → **actual legal deadline: 2026-02-02 (Monday)**

So when the validation feature displays the deadline, it may show the wrong date in roughly 20% of cases (approximately 2 out of 10 deadlines fall on weekends).

**Consequences:** A user sees "deadline: 30 april" (Sunday) and files on May 1, thinking they are late. In reality May 1 IS the legal deadline. Conversely, a user who sees "deadline: 31 januari" but it's actually February 2 might rush unnecessarily.

**Prevention:**
```typescript
export function getBtwDeadlineAdjusted(year: number, quarter: 1 | 2 | 3 | 4): Date {
  const deadline = getBtwDeadline(year, quarter)
  // Shift to Monday if weekend
  const day = deadline.getDay() // 0=Sun, 6=Sat
  if (day === 0) deadline.setDate(deadline.getDate() + 1)  // Sunday → Monday
  if (day === 6) deadline.setDate(deadline.getDate() + 2)  // Saturday → Monday
  // NOTE: Public holidays (Koningsdag, 1e/2e Kerstdag) are not handled here
  // For the validation feature, showing a note "indien werkdag" is sufficient
  return deadline
}
```
- For public holidays: add a lookup table for NL public holidays for the next 3 years. Koningsdag (April 27, or April 26 if the 27th is Sunday) is the only one likely to affect Q1 deadlines.

**Detection:** Unit test: compute deadline for Q1 2023 → assert result is 2023-05-01, not 2023-04-30.

**Phase:** BTW validation phase. Update `getBtwDeadline` (or add `getBtwDeadlineAdjusted`) as first task.

---

### MEDIUM — KOR Registration Means No Quarterly Aangifte

**What goes wrong:** If the user is registered for KOR (Kleine Ondernemersregeling), they are exempt from quarterly BTW aangifte during the KOR registration period. The current `BtwPage` shows the KOR indicator warning but still shows the aangifte form and "Vergrendelen" / "Markeer als Ingediend" buttons. The new validation feature must handle the case where the period is exempt.

**Why it happens:** KOR logic is already implemented (`getKorStatus`, `kor_enabled` setting), but the existing BTW page was designed before the "no aangifte needed" edge case was explicitly required.

**Consequences:** A KOR-registered user "validates" a period and sees a "€0 te betalen" aangifte — they might think they need to submit €0, when in fact they should submit nothing at all (or a nil return, depending on their specific KOR arrangement).

**Prevention:**
- In the validation pass: check `kor_enabled` AND the annual omzet threshold.
- If KOR is active for the entire quarter: show a banner "KOR actief — geen aangifte vereist voor dit kwartaal" and disable the "Indienen via Digipoort" button.
- If KOR was registered mid-quarter: the first and last partial quarters require a pro-rata aangifte for the non-KOR portion. This is a complex edge case — document it as unsupported and instruct the user to consult their accountant.

**Detection:** Test: enable `kor_enabled = true` in settings → open BTW page for current quarter → validation must show KOR exemption banner, not a €0 aangifte form.

**Phase:** BTW validation phase.

---

### MEDIUM — BTW Nummer Format Not Validated Before Digipoort Call

**What goes wrong:** The `btw_nummer` stored in settings (e.g., from first-launch wizard) may be in various formats:
- `NL123456789B01` (correct full format)
- `123456789B01` (missing country prefix)
- `NL123456789B012` (extra digit — common typo)
- `NL 123456789 B01` (spaces inserted)

When this is sent to Digipoort's BTW aangifte endpoint, a wrong format causes a rejection with a generic "invalid taxpayer identifier" error.

**Prevention:**
- Validate BTW nummer on save in settings: regex `/^NL\d{9}B\d{2}$/`
- Add a migration check at startup: if `btw_nummer` in settings doesn't match the regex, show a settings error badge.
- Normalize on input: strip spaces, uppercase the `NL` prefix.
- Before any Digipoort call: assert the format is valid; return a user-readable error if not.

**Detection:** Unit test: feed `"NL 123456789 B01"` through validation → assert normalized to `"NL123456789B01"`.

**Phase:** Settings validation can be done independently (no Digipoort needed); do it during the BTW validation phase.

---

### LOW — Fiscal Year vs. Calendar Year Mismatch in BTW Periods

**What goes wrong:** The app supports custom fiscal years (not necessarily January–December), but BTW aangifte always uses **calendar quarters** (Q1 = Jan–Mar, Q2 = Apr–Jun, etc.), regardless of when the fiscal year starts. The existing code already has the comment `// Geen useFiscalYear — BTW gebruikt kalenderjaar, niet boekjaar`. If any new validation code accidentally inherits the fiscal year scope, BTW amounts will be incorrect.

**Prevention:**
- Any function in the validation module that calls the database must use `getQuarterDateRange(year, quarter)` for date bounds, never the `fiscal_years` table.
- Add a code review checklist item: "Does this query use `fiscal_year_id`? If so, why?"

**Phase:** BTW validation phase. Quick code review, no complex fix needed.

---

## 4. Bank Reconciliation Pitfalls

---

### CRITICAL — Period-Filtered Running Balance Starts From Zero (Wrong)

**What goes wrong:** A query that computes running balance for account 1010 (betaalrekening) filtered to a specific date range (e.g., Q2 2025: April 1 – June 30) will start the cumulative SUM at zero at April 1, ignoring all prior transactions. The first row's "running balance" will show only the Q2 opening transaction, not the actual bank balance at the start of Q2.

**Why it happens:** A naive window function:
```sql
SELECT t.date, s.amount_cents,
  SUM(s.amount_cents) OVER (ORDER BY t.date, t.id) AS running_balance
FROM splits s JOIN transactions t ON s.transaction_id = t.id
WHERE s.account_id = ? AND t.date BETWEEN ? AND ?
AND t.is_deleted = 0
```
…`WHERE t.date BETWEEN` clips the dataset, so `SUM() OVER` only sees Q2 data. The "balance" is the Q2-only running total.

**Consequences:** The running balance column is useless for reconciliation. Every period shows a balance starting near zero, never matching the bank statement.

**Prevention — Two-query approach:**
```sql
-- Query 1: balance at start of period (all splits before period start)
SELECT COALESCE(SUM(s.amount_cents), 0) AS opening_balance
FROM splits s
JOIN transactions t ON s.transaction_id = t.id
WHERE s.account_id = ?
  AND t.date < ?          -- before period start date
  AND t.is_deleted = 0;

-- Query 2: period transactions with running balance starting from opening_balance
SELECT t.date, t.description, s.amount_cents,
  ? + SUM(s.amount_cents) OVER (  -- ? = opening_balance from Query 1
    ORDER BY t.date, t.id
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS running_balance
FROM splits s
JOIN transactions t ON s.transaction_id = t.id
WHERE s.account_id = ?
  AND t.date BETWEEN ? AND ?
  AND t.is_deleted = 0
ORDER BY t.date, t.id;
```
- The opening balance is passed as a parameter (`?`) into the window function expression.
- The UI should display the opening balance as the first row (labeled "Beginsaldo") before the period transactions.

**Detection:** Unit test: create 3 transactions in Q1 totaling €100, then 2 in Q2. Filter to Q2. Assert that the first Q2 running balance = €100 + Q2-first-transaction amount (not just Q2-first-transaction amount).

**Phase:** Reconciliation phase. This is the core architectural decision for the feature.

---

### HIGH — Same-Date Transaction Order Differs From Bank Statement

**What goes wrong:** Multiple transactions on the same calendar date are ordered by `transaction.id` (insertion order) in the SQL query. But the bank statement orders same-date transactions by time-of-day, transaction type, or amount. The running balance within a day will differ between the app and the bank statement, even if the end-of-day balance is identical.

**Consequences:** Users cannot reconcile individual transactions mid-day. They see a different "running balance" on line 3 than on their bank statement, causing confusion ("is something wrong?").

**Prevention:**
- Acknowledge the limitation explicitly in the UI: "Lopend saldo per dag klopt; volgorde binnen één dag kan afwijken van uw bankafschrift."
- Add an optional `value_date` or `booking_time` field to transactions for future bank import (MT940/CAMT) support, even if it's NULL for manual entries.
- For the reconciliation view, show end-of-day balance as the primary check, not intra-day running balance.

**Detection:** Manual test: enter 3 transactions on the same date in non-chronological amount order; compare with a bank statement that has the same transactions.

**Phase:** Reconciliation phase. Document the limitation before release, add intra-day ordering note to UI.

---

### HIGH — Opening Balance Transaction Must Be Included in Running Balance

**What goes wrong:** The existing `isOpeningBalance()` function identifies opening balance transactions. The reconciliation query may exclude them (e.g., by filtering on `t.description != 'Openingsbalans'` or `t.source_ref IS NULL`) in a misguided attempt to "not double-count" them.

**Why it happens:** Opening balance transactions are real double-entry entries — they credit the bank account (1010) just like any other deposit. They MUST be included in the cumulative sum. The only special handling is their date (they are dated the first day of the fiscal year and typically precede any normal transactions).

**Consequences:** The running balance in the app does not match the bank balance even before any transactions, because the opening balance is excluded. Every subsequent row is wrong by the opening balance amount.

**Prevention:**
- The reconciliation query must NOT filter out opening balance transactions. Apply NO special handling — treat them as normal splits.
- If the opening balance query from Query 1 (above) uses `t.date < period_start`, and the opening balance transaction is dated January 1 (or the fiscal year start), it will be correctly included in `opening_balance` for any period starting after January 1.
- Add an `EXPLAIN QUERY PLAN` check to ensure the query is not accidentally filtered.

**Detection:** Test: set opening balance for account 1010 to €5,000 on Jan 1. Add one €100 debit transaction on Jan 15. Reconciliation for January should show opening balance €5,000 and running balance €5,100 after the transaction.

**Phase:** Reconciliation phase. Add to acceptance criteria for RECON-01.

---

### LOW — SQLite Window Functions Require Version ≥ 3.25.0 (But Bundled Version Is Safe)

**What goes wrong:** SQLite window functions (`SUM() OVER`, `ROW_NUMBER() OVER`) were added in SQLite 3.25.0 (September 2018). If the wrong SQLite version is used, the query fails with `near "OVER": syntax error`.

**Status:** This is LOW risk for the existing app because:
- The app's `rusqlite` dependency uses `features = ["bundled"]` → SQLite 3.53.0 (confirmed from Cargo.lock)
- If the `libsqlite3-sys` bundled fix (Windows pitfall above) is applied, sqlx also uses bundled SQLite
- macOS system SQLite (Monterey+) is ≥ 3.36.0

**Residual risk:** If the Windows build is done WITHOUT the `libsqlite3-sys = { features = ["bundled"] }` fix, and Windows somehow provides an old SQLite via vcpkg or system, window functions may fail.

**Prevention:**
- Apply the `libsqlite3-sys` bundled fix (see Windows pitfalls section) which eliminates this risk entirely.
- As a safety net: add a startup assertion: run `SELECT sqlite_version()` via `tauri-plugin-sql` and compare against `'3.25.0'`.

**Detection:** In CI: run the window function SQL against the actual compiled binary on Windows and assert no syntax error.

**Phase:** Reconciliation phase + Windows phase (prerequisite).

---

## Phase-Specific Warnings Summary

| Phase | Most Likely Pitfall | Mitigation | Severity |
|-------|---------------------|-----------|----------|
| Windows setup | sqlx linker fails — no system SQLite on Windows | Add `libsqlite3-sys = { features=["bundled"] }` to Cargo.toml | BLOCKER |
| Windows setup | SmartScreen blocks unsigned installer | Decide signing strategy before first release | HIGH |
| Windows setup | WebView2 missing on older Windows 10 | Use `offlineInstaller` mode in tauri.conf.json | HIGH |
| Windows CI | Cross-compilation from macOS fails for MSVC targets | Use `windows-latest` GitHub Actions runner | MEDIUM |
| Digipoort spike | API documentation not publicly available | Contact Logius before starting implementation | HIGH |
| Digipoort spike | Eenmanszaak cannot get PKIoverheid cert | Test with real CA before building UI | BLOCKER |
| Digipoort day 1 | PKCS#12 fails with rustls backend | Switch reqwest to `native-tls` feature | BLOCKER |
| Digipoort auth | OIN field missing from settings | Add `oin` to settings table as migration | BLOCKER |
| Digipoort security | Certificate password stored plaintext | Integrate `tauri-plugin-stronghold` or DPAPI | HIGH |
| Digipoort env | Pre-prod CA chain different from production | Maintain separate CA bundles per environment | HIGH |
| BTW validation | Deadline shows wrong date on weekend | Add business-day adjustment to `getBtwDeadline` | MEDIUM |
| BTW validation | Sign confusion: pay vs receive | Use explicit "te betalen"/"terug te ontvangen" labels | HIGH |
| BTW validation | KOR-exempt period still shows aangifte form | Check `kor_enabled` and omzet in validation | MEDIUM |
| Reconciliation | Period balance starts from zero | Two-query pattern: opening_balance + window function | CRITICAL |
| Reconciliation | Opening balance excluded from sum | No special-case filtering — include all splits | HIGH |
| Reconciliation | Same-day order differs from bank | Document limitation; show day-end balance | MEDIUM |

---

## Sources

- **Tauri Windows signing docs:** `github.com/tauri-apps/tauri-docs/blob/v2/src/content/docs/distribute/Sign/windows.mdx` — verified OV vs EV SmartScreen behavior (HIGH confidence)
- **Tauri Windows installer docs:** `github.com/tauri-apps/tauri-docs/blob/v2/src/content/docs/distribute/windows-installer.mdx` — verified WebView2 install modes and cross-compilation caveats (HIGH confidence)
- **tauri-plugin-sql Cargo.toml:** `github.com/tauri-apps/plugins-workspace/refs/heads/v2/plugins/sql/Cargo.toml` — confirmed sqlx without bundled SQLite feature (HIGH confidence, direct source inspection)
- **sqlx-sqlite Cargo.toml:** `github.com/launchbadge/sqlx/main/sqlx-sqlite/Cargo.toml` — confirmed `bundled` is an optional feature, not enabled by default (HIGH confidence)
- **reqwest TLS docs:** Context7 `/seanmonstar/reqwest` — confirmed `native-tls` required for PKCS#12 Identity (HIGH confidence)
- **Logius Digipoort main page:** `logius.nl/domeinen/gegevensuitwisseling/digipoort` — confirmed new REST API launched November 2025; WUS shutdown March 31, 2026 (HIGH confidence)
- **Logius Digipoort documentation page:** `logius.nl/onze-dienstverlening/gegevensuitwisseling/digipoort/documentatie` — confirmed only old WUS docs publicly listed; Aansluit Suite gated (MEDIUM confidence — page accessed directly)
- **Logius OIN page:** `logius.nl/domeinen/toegang/organisatie-identificatienummer` — confirmed OIN structure and purpose (HIGH confidence)
- **Logius-standaarden GitHub:** `github.com/Logius-standaarden` — found Digikoppeling REST API profile standard, OIN Stelsel documentation (MEDIUM confidence for new REST API specifics)
- **SQLite window functions:** Context7 `/websites/devdocs_io_sqlite` — confirmed window functions added in SQLite 3.25.0 (HIGH confidence)
- **SQLite bundled version:** `github.com/rusqlite/rusqlite/master/libsqlite3-sys/sqlite3/sqlite3.h` — confirmed SQLite 3.53.0 bundled (HIGH confidence)
- **BTW deadline math:** Verified against existing `btw.ts` `getBtwDeadline()` implementation; weekend shift rule from Dutch AWR art. 1 lid 3 (MEDIUM confidence — law reference, well-established rule)
- **Existing codebase:** `src/lib/btw.ts`, `src-tauri/Cargo.toml`, `src-tauri/migrations/` — reviewed directly (HIGH confidence)

