# 07-01 SUMMARY: Release Workflow

## Outcome
**COMPLETED** — `.github/workflows/release.yml` created and validated.

## What Was Built
A two-platform GitHub Actions release workflow triggered on `v*.*.*` tag push.

| Platform | Target | Artifact |
|---|---|---|
| `macos-latest` | `aarch64-apple-darwin` | `.dmg` |
| `windows-latest` | NSIS (--bundles nsis) | `.exe` installer |

## Key Decisions Applied
- **D-01:** Unsigned installer — no signing configuration, SmartScreen warning accepted
- **D-02:** `releaseDraft: false` — GitHub Release published immediately on tag push
- **D-03:** Both macOS and Windows artifacts published in same release
- **D-04:** No SQLite env vars — `rusqlite bundled` feature merges via Cargo automatically

## Security Validation Results
All 7 checks passed:
1. ✅ GITHUB_TOKEN only (no PATs)
2. ✅ `contents: write` at job level only (not workflow, not `write-all`)
3. ✅ `tauri-apps/tauri-action@v0` (not `@main`/`@latest`/`@v1`)
4. ✅ All actions pinned with version tags
5. ✅ `npm ci` for deterministic dependency installs
6. ✅ No SQLite env vars
7. ✅ No `write-all` permissions

## Commits
- `ec48f3a` — ci(07-01): add release workflow for macOS and Windows
- `556a1eb` — ci(07-01): security validation passed for release.yml
