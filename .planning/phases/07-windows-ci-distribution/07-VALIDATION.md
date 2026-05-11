---
phase: 7
slug: windows-ci-distribution
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-10
---

# Phase 7 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 4.1.5 |
| **Config file** | `vitest.config.ts` |
| **Quick run command** | `npx js-yaml .github/workflows/release.yml` |
| **Full suite command** | `npx vitest run --reporter=verbose` |
| **Estimated runtime** | ~5 seconds (YAML lint) |

> **Note:** This phase produces no testable Rust/TypeScript code. The deliverable is YAML workflow files. Validation is: (1) YAML lint, (2) dry-run build on PR, (3) live release smoke test.

---

## Sampling Rate

- **After every task commit:** `npx js-yaml .github/workflows/release.yml` (YAML syntax check)
- **After every plan wave:** Trigger PR workflow on a test PR — confirms Windows toolchain compiles
- **Before `/gsd-verify-work`:** Push `v0.1.0-rc1` pre-release tag; confirm both `.dmg` and `.exe` appear as GitHub Release assets

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 07-01-01 | 01 | 1 | WIN-02 | — | `permissions: contents: write` only | yaml-lint | `npx js-yaml .github/workflows/release.yml` | ❌ W0 | ⬜ pending |
| 07-01-02 | 01 | 1 | WIN-02 | — | windows-latest matrix arm compiles | CI-smoke | `gh run list --workflow=release.yml` | ❌ CI-side | ⬜ pending |
| 07-01-03 | 01 | 2 | WIN-01 | — | NSIS installer launches on fresh Windows | manual | — (install on VM) | ❌ manual-only | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `.github/workflows/release.yml` — main deliverable; covers WIN-02
- [ ] `.github/workflows/check.yml` — PR compile gate (optional but recommended)

*No existing test infrastructure covers CI workflow validation — YAML lint + CI execution is the validation mechanism.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| NSIS .exe installs without dependency prompts on fresh Windows 10 | WIN-01 | Requires fresh Windows VM — cannot automate in unit tests | Download artifact from GitHub Release, install on clean Windows 10, verify app launches with no VC++ or SQLite prompts |
| Both macOS .dmg and Windows .exe appear as release assets | WIN-01, WIN-02 | CI-side validation — push `v0.1.0-rc1` tag, check `gh release view` output | `gh release view v0.1.0-rc1 --json assets \| jq '.assets[].name'` — must show `.dmg` and `.exe` |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s (YAML lint is near-instant)
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
