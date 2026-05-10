# Requirements — Taxy v2.0: Verification, Windows & Digipoort

## Milestone Goal

Extend Taxy with bank balance reconciliation, cross-platform Windows packaging, BTW aangifte validation, and Digipoort submission.

---

## v2.0 Requirements

### Windows Distribution

- [ ] **WIN-01**: User can download a Windows installer (.exe, NSIS) that installs Taxy on Windows 10+ without any manual dependency setup
- [ ] **WIN-02**: GitHub Actions automatically produces a Windows build artifact on each release (no manual steps required)

### Bank Balance Reconciliation

- [ ] **RECON-01**: User can see the full cumulative book balance of account 1010 (betaalrekening) from inception to today in a dedicated view
- [ ] **RECON-02**: User can enter the actual bank statement balance and immediately see the difference between the book balance and the actual balance

### BTW Aangifte Validation

- [ ] **BTW-06**: User can see the correct filing deadline for the current BTW period (adjusted for weekends and public holidays per Dutch tax law)
- [ ] **BTW-07**: User can see the net amount to pay to or receive from the Belastingdienst for the selected period
- [ ] **BTW-08**: User sees validation indicators confirming the period data is complete and ready to file before submitting

### Digipoort Submission

- [ ] **DIG-00**: A spike confirms PKI cert eligibility for eenmanszaak, obtains Logius Aansluit Suite documentation, and validates the WUS/SOAP OB-aangifte payload format — go/no-go gate before DIG-01/DIG-02 implementation
- [ ] **DIG-01**: User can submit a locked BTW period directly to the Belastingdienst via Digipoort (WUS/SOAP, mTLS, PKIoverheid certificate)
- [ ] **DIG-02**: User can see submission status (ingediend / afgewezen / pending) for each BTW period in the BTW aangifte tab

---

## Future Requirements (deferred)

- **WIN-03**: Code-signed Windows installer (eliminates SmartScreen warning) — deferred; unsigned acceptable for personal/circle-of-friends use
- **WIN-04**: Auto-update via Tauri updater plugin — deferred to v2.1
- **RECON-03**: Reconciliation for any account (not just 1010) — deferred; only betaalrekening needed in v2.0
- **RECON-04**: Reconciliation history (track past reconciliation points) — deferred
- **BTW-09**: KOR exemption letter pre-fill — deferred; KOR indicator already exists
- **DIG-03**: Digipoort preprod test mode — deferred; initial submission targets production after spike confirms feasibility

---

## Out of Scope

- Bank feed / MT940 / CAMT import — manual entry only; no live bank connection
- Multi-account reconciliation — only betaalrekening (1010) in v2.0
- Invoice creation / sending — out of scope for all milestones
- Cloud sync / multi-device — local only, forever
- Payroll / HR / CRM — outside bookkeeping scope
- Digipoort XBRL preview export (standalone) — Digipoort submission covers the submission flow end-to-end

---

## Traceability

| REQ-ID | Phase | Status |
|--------|-------|--------|
| WIN-01 | Phase 7: Windows CI & Distribution | Pending |
| WIN-02 | Phase 7: Windows CI & Distribution | Pending |
| RECON-01 | Phase 8: Bank Balance Reconciliation | Pending |
| RECON-02 | Phase 8: Bank Balance Reconciliation | Pending |
| BTW-06 | Phase 9: BTW Aangifte Validation | Pending |
| BTW-07 | Phase 9: BTW Aangifte Validation | Pending |
| BTW-08 | Phase 9: BTW Aangifte Validation | Pending |
| DIG-00 | Phase 10: Digipoort Spike | Pending |
| DIG-01 | Phase 11: Digipoort Submission | Pending (conditional on Phase 10 GO) |
| DIG-02 | Phase 11: Digipoort Submission | Pending (conditional on Phase 10 GO) |

---

## v1.0 Validated Requirements (carry forward)

- ✓ [LEDG-01/02] Double-entry journal entries with Σ=0 enforcement, edit, soft delete — v1.0
- ✓ [ACCT-01/02/03] Dutch rekeningschema (51 accounts), account CRUD, BTW code linking — v1.0
- ✓ [INV-01/02/03] Invoice log (sent/received), BTW auto-calc, journal linking — v1.0
- ✓ [RPT-01/02/03] W&V, Balans, Proefbalans with FY scoping and print — v1.0
- ✓ [IMP-01/02/03/04] e-boekhouden CSV import, preview, duplicate detection, opening balance routing — v1.0
- ✓ [BTW-01/02/03/04/05] BTW rubriek aggregation, period management, OB-aangifte form, KOR indicator, deadline countdown — v1.0
- ✓ [FY-01/02] Multiple fiscal years, correct report scoping — v1.0
- ✓ [DATA-01] Local-only, daily backup snapshots (VACUUM INTO, last-10 kept) — v1.0
