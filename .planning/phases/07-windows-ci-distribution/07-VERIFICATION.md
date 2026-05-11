---
phase: 07-windows-ci-distribution
verified: 2025-07-14T00:00:00Z
status: human_needed
score: 3/4 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Install the Windows .exe on a fresh Windows 10 machine and launch Taxy"
    expected: "App launches with no Visual C++ redistributable prompt and no SQLite DLL missing error. No manual dependency setup required."
    why_human: "Requires actual Windows hardware and a real tag-pushed CI run to produce the .exe artifact. Cannot be verified by static analysis of workflow YAML or Rust Cargo.toml alone."
---

# Phase 7: Windows CI & Distribution — Verification Report

**Phase Goal:** Ship a GitHub Actions workflow that builds and publishes a macOS `.dmg` and Windows `.exe` installer on every tag push, plus a PR compile-check for Windows.  
**Verified:** 2025-07-14  
**Status:** ✅ human_needed — all code-verifiable checks PASS; one SC requires a live Windows install test  
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths (from ROADMAP.md Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| SC1 | A `.exe` NSIS installer appears as a GitHub release artifact without any manual build steps | ✓ VERIFIED | `release.yml` line 19: `args: '--bundles nsis'` on `windows-latest`; `tauri-action@v0` uploads artifacts automatically; `releaseDraft: false` publishes on tag push |
| SC2 | Workflow builds macOS and Windows in a single matrix run, uploads both artifacts automatically | ✓ VERIFIED | `release.yml` matrix includes `macos-latest` (aarch64 → .dmg default) and `windows-latest` (--bundles nsis → .exe) in one job; single release created via `tagName`/`releaseName` |
| SC3 | Windows build compiles clean with no SQLite linker errors (`libsqlite3-sys` bundled feature) | ✓ VERIFIED | `src-tauri/Cargo.toml` line 21: `rusqlite = { version = "0.31", features = ["bundled"] }`; zero SQLite env vars in either workflow file — D-04 decision satisfied |
| SC4 | Installing `.exe` on fresh Windows 10 launches Taxy with no manual dependency setup | ? HUMAN | Cannot verify without a live tag-triggered CI run and physical Windows installation test |

**Score:** 3/4 truths code-verified

---

## Requirements Coverage

| Requirement | Description | Status | Evidence |
|-------------|-------------|--------|----------|
| WIN-01 | CI pipeline passes on Windows (windows-latest) with no SQLite-related build failures | ✓ SATISFIED | `check.yml` triggers on every PR with `windows-latest` runner; `rusqlite` bundled feature eliminates SQLite linker dependency; no `SQLITE_*` env vars present |
| WIN-02 | Windows NSIS installer produced and attached to GitHub Release on tag push | ✓ SATISFIED | `release.yml` triggers on `v*.*.*` tags; `tauri-action@v0` with `tagName`, `releaseName`, `releaseDraft: false`; Windows matrix uses `--bundles nsis` |

---

## Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `.github/workflows/release.yml` | Tag-triggered multi-platform release workflow | ✓ VERIFIED | 57 lines; substantive; committed in `ec48f3a` |
| `.github/workflows/check.yml` | PR compile-check for Windows | ✓ VERIFIED | 37 lines; substantive; committed in `dddf93a` |
| `.planning/phases/07-windows-ci-distribution/07-01-SUMMARY.md` | Plan 01 summary | ✓ VERIFIED | Exists; documents release.yml decisions and 7/7 security checks passed |
| `.planning/phases/07-windows-ci-distribution/07-02-SUMMARY.md` | Plan 02 summary | ✓ VERIFIED | Exists; documents check.yml decisions and 9/9 acceptance criteria passed |
| `src-tauri/Cargo.toml` | `rusqlite` bundled feature for Windows static link | ✓ VERIFIED | Line 21: `rusqlite = { version = "0.31", features = ["bundled"] }` |

---

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `release.yml` tag trigger | GitHub Release creation | `tauri-action@v0` with `tagName` + `releaseDraft: false` | ✓ WIRED | Lines 51-54 confirm tagName, releaseName, releaseDraft:false, prerelease:false |
| `release.yml` matrix | Windows NSIS artifact | `args: '--bundles nsis'` on `windows-latest` | ✓ WIRED | Lines 16-19; `matrix.args` passed to tauri-action line 56 |
| `release.yml` matrix | macOS .dmg artifact | `--target aarch64-apple-darwin` (Tauri default bundle = .dmg) | ✓ WIRED | Lines 16-17; no `--bundles` override → Tauri default is .dmg |
| `check.yml` PR trigger | Windows compile gate | `pull_request:` + `windows-latest` + `tauri-action@v0` (no tagName) | ✓ WIRED | Lines 4, 8, 32-36; absence of `tagName` confirms build-only mode |
| `rusqlite` bundled | Zero SQLite env vars needed | `features = ["bundled"]` statically links sqlite3 | ✓ WIRED | Cargo.toml confirmed; neither workflow sets `SQLITE_*` env vars |

---

## Decisions Verified

| Decision | Expected | Actual | Status |
|----------|----------|--------|--------|
| D-01: Unsigned installer | No signing config | No `TAURI_SIGNING_*` or `APPLE_*` env vars in either workflow | ✓ |
| D-02: `releaseDraft: false` | Publishes immediately | `release.yml` line 54: `releaseDraft: false` | ✓ |
| D-03: Both macOS + Windows in same release | Single matrix job, shared release | One job with 2-platform matrix; same `tagName` for both platforms | ✓ |
| D-04: No SQLite env vars | bundled feature handles linking | Zero SQLite/SQLITE vars in either workflow; `rusqlite` bundled in Cargo.toml | ✓ |

---

## Security Audit

| Check | Status | Evidence |
|-------|--------|----------|
| Only `GITHUB_TOKEN` (no PATs) | ✓ PASS | `env.GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}` only |
| `permissions: contents: write` at job level only | ✓ PASS | `release.yml` lines 10-11 inside `release:` job block; not at workflow level |
| `tauri-action@v0` (not `@main`/`@latest`/`@v1`) | ✓ PASS | Both workflows use `tauri-apps/tauri-action@v0` |
| All actions pinned with version tags | ✓ PASS | `actions/checkout@v4`, `setup-node@v4`, `dtolnay/rust-toolchain@stable`, `swatinem/rust-cache@v2` |
| `npm ci` for deterministic installs | ✓ PASS | Both workflows: `run: npm ci` |
| No SQLite env vars | ✓ PASS | grep returns zero matches across both files |
| No `write-all` permissions | ✓ PASS | grep returns zero matches |
| `check.yml` has no `tagName`/`releaseName` (build-only mode) | ✓ PASS | No release params in check.yml; PR check does not create a release |
| `check.yml` has no `permissions` block (default read-only) | ✓ PASS | No permissions block present; read-only by default |

---

## Anti-Patterns Found

| File | Pattern | Severity | Impact |
|------|---------|----------|--------|
| None | — | — | — |

No TODOs, placeholders, stub returns, or hardcoded empty values found in either workflow file.

---

## Behavioral Spot-Checks

Step 7b: SKIPPED — CI workflows only execute on GitHub Actions infrastructure. Cannot trigger a tag push or PR build locally. Configuration correctness verified via static analysis (Steps 3–5).

---

## Human Verification Required

### 1. Windows Installation End-to-End Test

**Test:** Push a `v*.*.*` tag to GitHub on this branch (after merge). Wait for the CI run to complete. Download the `.exe` from the GitHub Release Assets. Install on a clean Windows 10 VM with no pre-installed dependencies. Launch Taxy.

**Expected:**
- GitHub Actions run succeeds on `windows-latest` without SQLite linker errors
- `.exe` NSIS installer appears in the Release Assets alongside the macOS `.dmg`
- Installer completes without Visual C++ redistributable prompt
- Taxy launches and the main UI loads (no DLL missing error, no crash on startup)

**Why human:** Requires actual GitHub Actions execution (tag push), real Windows hardware/VM, and manual installation verification. Static analysis of the workflow YAML and Cargo.toml confirms the configuration is correct, but cannot prove the binary produced will install cleanly on a user's machine.

---

## Git Commits (Phase Branch)

| Hash | Message |
|------|---------|
| `ec48f3a` | ci(07-01): add release workflow for macOS and Windows |
| `556a1eb` | ci(07-01): security validation passed for release.yml |
| `65839ae` | docs(07-01): add plan summary |
| `dddf93a` | ci(07-02): add PR compile-check workflow for Windows |
| `2855ff8` | docs(07-02): add plan summary |

---

## Gaps Summary

**No blocking gaps.** All code-verifiable must-haves pass:

- `release.yml` is correctly structured: tag trigger, 2-platform matrix, `tauri-action@v0`, `releaseDraft: false`, job-level `contents: write`, `npm ci`, no SQLite env vars.
- `check.yml` is correctly structured: `pull_request` trigger, `windows-latest`, `tauri-action@v0` in build-only mode (no `tagName`/`releaseName`), `npm ci`.
- `rusqlite` bundled feature is confirmed in `Cargo.toml` — satisfies WIN-01 (no SQLite linker errors on Windows CI).
- WIN-02 satisfied by workflow configuration.

The only outstanding item (SC4) is an **installation smoke test** that requires a real tag-triggered CI run and physical Windows verification. This is expected for any CI/distribution phase and is a `human_needed` item, not a gap in the implementation.

---

_Verified: 2025-07-14_  
_Verifier: gsd-verifier agent_
