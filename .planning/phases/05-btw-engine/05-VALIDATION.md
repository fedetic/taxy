---
phase: 5
slug: btw-engine
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-02
---

# Phase 5 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (not yet installed — Wave 0 installs) |
| **Config file** | none — Wave 0 installs vitest.config.ts |
| **Quick run command** | `npx vitest run src/lib/btw.test.ts --reporter=dot` |
| **Full suite command** | `npx vitest run` |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run src/lib/btw.test.ts --reporter=dot`
- **After every plan wave:** Run `npx vitest run`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 05-W0-01 | W0 | 0 | BTW-01 | — | N/A | infra | `npx vitest run` | ❌ W0 | ⬜ pending |
| 05-01-01 | P1 | 1 | BTW-01 | — | N/A | unit | `npx vitest run src/lib/btw.test.ts` | ❌ W0 | ⬜ pending |
| 05-01-02 | P1 | 1 | BTW-01 | — | N/A | unit | `npx vitest run src/lib/btw.test.ts` | ❌ W0 | ⬜ pending |
| 05-01-03 | P1 | 1 | BTW-05 | — | N/A | unit | `npx vitest run src/lib/btw.test.ts` | ❌ W0 | ⬜ pending |
| 05-01-04 | P1 | 1 | BTW-04 | — | N/A | unit | `npx vitest run src/lib/btw.test.ts` | ❌ W0 | ⬜ pending |
| 05-02-01 | P2 | 2 | BTW-02 | — | N/A | build | `npm run build 2>&1 \| tail -5` | ✅ | ⬜ pending |
| 05-02-02 | P2 | 2 | BTW-03 | — | N/A | build | `npm run build 2>&1 \| tail -5` | ✅ | ⬜ pending |
| 05-02-03 | P2 | 2 | BTW-04 | — | N/A | unit | `npx vitest run src/components/btw/KorIndicator.test.tsx` | ❌ W0 | ⬜ pending |
| 05-03-01 | P3 | 3 | BTW-02 | — | N/A | build | `npm run build 2>&1 \| tail -5` | ✅ | ⬜ pending |
| 05-03-02 | P3 | 3 | BTW-05 | — | N/A | build | `npm run build 2>&1 \| tail -5` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/lib/btw.test.ts` — stubs for BTW-01 (rubriek calc, sign handling, derived values, deadline, KOR thresholds)
- [ ] `src/components/btw/KorIndicator.test.tsx` — stubs for BTW-04 threshold behavior
- [ ] `npm install -D vitest @vitest/ui` — Vitest installation
- [ ] `vitest.config.ts` — minimal Vitest config for the Vite project

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| DB round-trip: lock freezes values into btw_periods | BTW-02 | Tauri runtime only — cannot mock plugin-sql in unit tests | Run app, create Q, add splits tagged HOOG_VERK_21, navigate to BTW Aangifte, verify live calc, click Vergrendelen, verify frozen values appear for that period |
| Live OB-aangifte form layout matches official form | BTW-03 | Visual inspection | Navigate to BTW Aangifte, compare on-screen rubrieken 1a/1b/1e/5a/5b/5c against Belastingdienst OB-aangifte form screenshot |
| KOR banner appears correctly in running app | BTW-04 | Tauri runtime — KOR omzet reads from btw_periods rows | Set up btw_periods rows totaling >€18K omzet and verify orange banner; >€20K for red |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
