---
phase: 8
slug: bank-balance-reconciliation
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-11
---

# Phase 8 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.5 |
| **Config file** | `vitest.config.ts` (exists) |
| **Quick run command** | `npx vitest run src/lib/format.test.ts` |
| **Full suite command** | `npx vitest run` |
| **Estimated runtime** | ~5 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run src/lib/format.test.ts`
- **After every plan wave:** Run `npx vitest run`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** ~5 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| Wave 0 | 01 | 0 | RECON-01, RECON-02 | — | N/A | unit | `npx vitest run src/lib/format.test.ts` | ❌ W0 | ⬜ pending |
| DB function | 01 | 1 | RECON-01 | — | SQL uses `a.code = '1010'`, not literal id | manual | — | ❌ manual | ⬜ pending |
| AfstemmingPage | 01 | 2 | RECON-01, RECON-02 | — | N/A | visual/manual | — | ❌ manual | ⬜ pending |
| Nav + route | 01 | 3 | RECON-01 | — | N/A | manual | — | ❌ manual | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/lib/format.test.ts` — covers `parseDutchAmountToCents` (Dutch notation "4.500,00" → 450000, empty throws, negative throws) and `formatCents` (zero, positive, negative inputs)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| `getAccount1010Balance()` returns null for empty account | RECON-01 | Requires live Tauri SQLite runtime — not mockable in Vitest | Open app with fresh DB (no transactions); navigate to Afstemming; confirm "Geen boekingen gevonden voor rekening 1010." appears |
| Book balance displays correctly | RECON-01 | Requires live Tauri runtime + real data | Add a few journal entries to 1010; navigate to Afstemming; verify Boeksaldo matches expected sum |
| Difference zero → green | RECON-02 | Visual color check | Type the exact book balance into Banksaldo input; confirm Verschil row shows `text-green-600` |
| Difference non-zero → amber | RECON-02 | Visual color check | Type a different amount; confirm Verschil row shows `text-amber-600` |
| Negative difference label | RECON-02 | Formatting verification | Type an amount > book balance; confirm label is `−€ X,XX` not `€ -X,XX` |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
