---
phase: 9
slug: btw-aangifte-validation
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-11
---

# Phase 9 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (already configured in vitest.config.ts) |
| **Config file** | `vitest.config.ts` |
| **Quick run command** | `npm run test -- --run` |
| **Full suite command** | `npm run test -- --run` |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npm run test -- --run`
- **After every plan wave:** Run `npm run test -- --run`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** ~10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 9-01-01 | 01 | 0 | BTW-06 | — | N/A | unit | `npm run test -- --run src/lib/btw.test.ts` | ❌ W0 | ⬜ pending |
| 9-01-02 | 01 | 1 | BTW-06 | — | N/A | unit | `npm run test -- --run src/lib/btw.test.ts` | ✅ | ⬜ pending |
| 9-01-03 | 01 | 2 | BTW-07, BTW-08 | — | N/A | component | `npm run test -- --run` | ❌ W0 | ⬜ pending |
| 9-01-04 | 01 | 3 | BTW-08 | — | N/A | integration | `npm run test -- --run` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/lib/btw.test.ts` — update existing Q4 2025 test (getBtwDeadline(2025,4) → Saturday, must change to 2024 which is Friday)
- [ ] Add 5 new weekend-shift test cases: Q1-2023 (Sunday→Monday), Q1-2022 (Saturday→Monday), Q4-2024 (Friday unchanged), Q3-2021 (Sunday→Monday), Q1-2025 (Wednesday unchanged)

*Existing test infrastructure (vitest) already covers all phase requirements — no new framework installs needed.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Visual color check for ValidationPanel states | BTW-08 | Vitest runs in node env — no DOM rendering | Launch app, navigate to BTW tab. Check green/amber color for PASS/WARN states. |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
