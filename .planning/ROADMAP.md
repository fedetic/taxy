# Roadmap: Taxy

## Milestones

- ✅ **v1.0 Foundation** — Phases 1–6 (shipped 2026-05-04)

## Phases

<details>
<summary>✅ v1.0 Foundation (Phases 1–6) — SHIPPED 2026-05-04</summary>

- [x] Phase 1: Foundation — 4/4 plans complete — Tauri scaffold, SQLite schema, backup, settings
- [x] Phase 2: Ledger Core — 4/4 plans complete — Dutch rekeningschema, account CRUD, double-entry journal, fiscal year management
- [x] Phase 3: UI & Invoice Tracking — 3/3 plans complete — Grootboek view, invoice log (sent/received), journal linking
- [x] Phase 4: Reports — 3/3 plans complete — W&V, Balans, Proefbalans with FY scoping and print support
- [x] Phase 5: BTW Engine — 4/4 plans complete — Rubriek aggregation, period management, OB-aangifte form, KOR indicator, deadline countdown
- [x] Phase 6: Import — 4/4 plans complete — e-boekhouden CSV import, preview, duplicate detection, opening balance routing

Full archive: [.planning/milestones/v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md)

</details>

### v2.0 Verification, Windows & Digipoort

- [ ] **Phase 7: Windows CI & Distribution** — GitHub Actions release workflow + bundled SQLite fix; produces downloadable Windows installer on every release
- [ ] **Phase 8: Bank Balance Reconciliation** — Full cumulative running balance for account 1010 from inception; user enters actual bank balance and sees difference
- [x] **Phase 9: BTW Aangifte Validation** — Validation panel in the BTW tab: corrected filing deadline, net amount to pay/receive, completeness indicators
- [ ] **Phase 10: Digipoort Spike** — Research gate: PKI cert eligibility, Logius docs, WUS/SOAP payload validation — GO/NO-GO before any Digipoort code
- [ ] **Phase 11: Digipoort Submission** *(conditional on Phase 10 GO)* — WUS/SOAP Rust implementation, PKIoverheid mTLS, submission status per period

---

## Phase Details

### Phase 7: Windows CI & Distribution
**Goal**: Taxy is downloadable as a Windows installer produced automatically by CI on every release  
**Depends on**: Nothing (infrastructure only; zero application code risk)  
**Requirements**: WIN-01, WIN-02  
**Success Criteria** (what must be TRUE):
  1. A `.exe` NSIS installer for Windows 10+ appears as a GitHub release artifact without any manual build steps
  2. The GitHub Actions release workflow builds macOS and Windows in a single matrix run and uploads both artifacts automatically
  3. The Windows build compiles clean with no SQLite linker errors (`libsqlite3-sys` bundled feature resolves the static-link blocker)
  4. Installing the `.exe` on a fresh Windows 10 machine launches Taxy with no manual dependency setup (no Visual C++ redistributable prompt, no SQLite DLL missing)
**Plans**: 2 plans
- [ ] 07-01-PLAN.md — Create release.yml workflow (macOS + Windows matrix, tag-triggered, NSIS .exe)
- [ ] 07-02-PLAN.md — Create check.yml PR workflow (Windows compile gate)

### Phase 8: Bank Balance Reconciliation
**Goal**: User can verify their book balance against their actual bank statement for account 1010 (betaalrekening)  
**Depends on**: Phase 7  
**Requirements**: RECON-01, RECON-02  
**Success Criteria** (what must be TRUE):
  1. A dedicated reconciliation view shows the full cumulative running balance for account 1010 from the first recorded transaction to today (not scoped to a single period)
  2. The opening balance from periods before the current view correctly seeds the running total — balance does not restart from zero at each period boundary
  3. User can type the actual bank statement balance into an input field and immediately sees the difference (book − actual) displayed inline
  4. A zero difference is visually distinguished from a non-zero difference (e.g., green vs. amber/red)
**Plans**: 1 plan
Plans:
- [ ] 08-01-PLAN.md — Unit tests, DB query, AfstemmingPage component, nav + route wiring
**UI hint**: yes

### Phase 9: BTW Aangifte Validation
**Goal**: User can run a validation pass on a BTW period before filing, seeing deadline, net amount, and completeness status  
**Depends on**: Phase 8  
**Requirements**: BTW-06, BTW-07, BTW-08  
**Success Criteria** (what must be TRUE):
  1. The BTW tab shows the correct filing deadline for the selected period, adjusted for weekends and Dutch public holidays (e.g., a Sunday deadline shifts to Monday)
  2. The validation panel displays the net amount to pay to or receive from the Belastingdienst (rubrieken 1–4 minus rubriek 5), in euros
  3. Validation indicators (pass/fail/warning) confirm whether the period has entries, whether totals are internally consistent, and whether the period is ready to file
  4. All validation derives from data already loaded in `BtwPage.tsx` — no new Tauri commands or DB queries are required
**Plans**: 3 plans
Plans:
- [ ] 09-01-PLAN.md — TDD: getBtwDeadline() weekend shift (BTW-06)
- [ ] 09-02-PLAN.md — TDD: computeValidationResult() pure function (BTW-08)
- [ ] 09-03-PLAN.md — ValidationPanel component + BtwPage integration (BTW-07, BTW-08)
**UI hint**: yes

### Phase 10: Digipoort Spike
**Goal**: A documented go/no-go decision on whether Digipoort submission is feasible for eenmanszaak in v2.0  
**Depends on**: Phase 9  
**Requirements**: DIG-00  
**Success Criteria** (what must be TRUE):
  1. PKI certificate eligibility for eenmanszaak is confirmed or ruled out (approved CA list checked; OIN availability for natural persons verified)
  2. The Logius Aansluit Suite documentation (WUS endpoint URL, SOAP envelope schema, XBRL NT taxonomy version) is obtained and summarised in a spike report
  3. A sample SOAP/XBRL OB-aangifte payload is drafted and reviewed for structural correctness against the taxonomy
  4. A written GO or NO-GO conclusion is recorded — if NO-GO (cert unavailable, endpoint undocumented, or taxonomy access blocked), Phase 11 is formally deferred to v2.1 and the milestone closes after Phase 10
**Plans**: TBD

### Phase 11: Digipoort Submission
**Goal**: User can submit a locked BTW period directly to Belastingdienst via Digipoort and see submission status per period  
**Depends on**: Phase 10 (GO result required — if Phase 10 concludes NO-GO, this phase is deferred to v2.1)  
**Requirements**: DIG-01, DIG-02  
**Success Criteria** (what must be TRUE):
  1. User can import a PKIoverheid PKCS#12 (`.p12`/`.pfx`) certificate file in Settings; the app validates it at import time and stores the path
  2. User can click "Indienen via Digipoort" on a locked BTW period; the app constructs a WUS SOAP envelope with the correct XBRL OB-aangifte payload and posts it via mTLS to the Digipoort endpoint
  3. The `btw_periods` row for the submitted period is updated with `digipoort_ref` and `submitted_at` immediately after a successful HTTP response
  4. The BTW aangifte tab shows submission status (Ingediend / Afgewezen / In behandeling) per period, sourced from the stored `digipoort_ref` and `submitted_at` columns
  5. The Digipoort endpoint is configurable (preprod/production); the default is preprod until the user explicitly opts in to production
**Plans**: TBD
**UI hint**: yes

---

## Coverage Map (v2.0)

| Requirement | Phase | Category |
|-------------|-------|----------|
| WIN-01 | Phase 7 | Windows Distribution |
| WIN-02 | Phase 7 | Windows Distribution |
| RECON-01 | Phase 8 | Bank Reconciliation |
| RECON-02 | Phase 8 | Bank Reconciliation |
| BTW-06 | Phase 9 | BTW Validation |
| BTW-07 | Phase 9 | BTW Validation |
| BTW-08 | Phase 9 | BTW Validation |
| DIG-00 | Phase 10 | Digipoort Spike |
| DIG-01 | Phase 11 | Digipoort Submission |
| DIG-02 | Phase 11 | Digipoort Submission |

**v2.0 mapped: 10/10 ✓ — No orphaned requirements**

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Foundation | v1.0 | 4/4 | ✅ Complete | 2026-05-02 |
| 2. Ledger Core | v1.0 | 4/4 | ✅ Complete | 2026-05-02 |
| 3. UI & Invoice Tracking | v1.0 | 3/3 | ✅ Complete | 2026-05-03 |
| 4. Reports | v1.0 | 3/3 | ✅ Complete | 2026-05-03 |
| 5. BTW Engine | v1.0 | 4/4 | ✅ Complete | 2026-05-03 |
| 6. Import | v1.0 | 4/4 | ✅ Complete | 2026-05-04 |
| 7. Windows CI & Distribution | v2.0 | 0/2 | Ready | — |
| 8. Bank Balance Reconciliation | v2.0 | 0/? | Not started | — |
| 9. BTW Aangifte Validation | v2.0 | 3/3 | ✅ Complete | 2026-05-11 |
| 10. Digipoort Spike | v2.0 | 0/? | Not started | — |
| 11. Digipoort Submission | v2.0 | 0/? | Not started | — |
