---
phase: 6
slug: import
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2025-06-20
---

# Phase 6 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.5 |
| **Config file** | `vitest.config.ts` (node env, @ alias) |
| **Quick run command** | `npx vitest run src/lib/import.test.ts` |
| **Full suite command** | `npx vitest run` |
| **Estimated runtime** | ~5 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run src/lib/import.test.ts`
- **After every plan wave:** Run `npx vitest run && npm run build`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | Status |
|---------|------|------|-------------|-----------|-------------------|--------|
| P0-01 | P0 | 0 | IMP-01 | manual | validate real CSV export file; document columns in RESEARCH.md | ⬜ pending |
| P0-02 | P0 | 0 | IMP-01 | unit-stub | `npx vitest run src/lib/import.test.ts` | ⬜ pending |
| P1-01 | P1 | 1 | IMP-01 | unit | `npx vitest run src/lib/import.test.ts` (parseCsv tests GREEN) | ⬜ pending |
| P1-02 | P1 | 1 | IMP-02 | unit | `npx vitest run src/lib/import.test.ts` (mapBtwCode tests GREEN) | ⬜ pending |
| P1-03 | P1 | 1 | IMP-01 | unit | `npx vitest run src/lib/import.test.ts` (mapMutatieSoort tests GREEN) | ⬜ pending |
| P1-04 | P1 | 1 | IMP-01,IMP-03 | unit | `npx vitest run src/lib/import.test.ts` (detectDuplicate tests GREEN) | ⬜ pending |
| P1-05 | P1 | 1 | IMP-04 | unit | `npx vitest run src/lib/import.test.ts` (detectOpeningBalance tests GREEN) | ⬜ pending |
| P2-01 | P2 | 2 | IMP-03 | build | `npm run build` (ImportPreview renders, no TS errors) | ⬜ pending |
| P2-02 | P2 | 2 | IMP-01,IMP-03 | build | `npm run build` (ImportPage renders, no TS errors) | ⬜ pending |
| P3-01 | P3 | 3 | IMP-01–04 | build+route | `npm run build` + route /import accessible | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/lib/import.test.ts` — RED stubs for: parseCsv, mapBtwCode, mapMutatieSoort, detectDuplicate, detectOpeningBalance
- [ ] `package.json` — add papaparse + @types/papaparse (npm install)
- [ ] Manual: inspect a real e-boekhouden CSV export; update column assumptions in RESEARCH.md (A1–A8)

*Note: Vitest config already exists from Phase 5. No new test infrastructure needed.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Real CSV parse + import preview renders | IMP-01, IMP-03 | Requires real e-boekhouden export file + Tauri runtime | Load app, navigate to /import, select CSV, verify preview table rows match source |
| Cancel writes nothing to DB | IMP-03 | Requires Tauri runtime + DB | Import preview → Annuleren → check transactions table is empty |
| Duplicate rows skipped on re-import | IMP-03 | Requires Tauri runtime + existing data | Import same CSV twice → second import shows N skipped |
| Opening balance entries balanced | IMP-04 | Requires Tauri runtime + known test data | Import CSV with beginsaldo → verify journal entry Σsplits = 0 with contra = account 4000 |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
