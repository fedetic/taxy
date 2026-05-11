# Phase 7: Windows CI & Distribution - Context

**Gathered:** 2026-05-10
**Status:** Ready for planning

<domain>
## Phase Boundary

Automated GitHub Actions release pipeline that builds Taxy for both macOS and Windows in a single matrix run and attaches the artifacts (macOS .dmg + Windows NSIS .exe installer) to the GitHub Release on every version tag push. Zero application code changes — pure CI infrastructure.

</domain>

<decisions>
## Implementation Decisions

### Code Signing
- **D-01:** Unsigned Windows installer — accepted. Users can click through the Microsoft SmartScreen "Unknown publisher" warning. No code-signing certificate required for this phase.

### Release Trigger
- **D-02:** Tag push trigger (pattern `v*.*.*`) — CI kicks off on every version tag push. This is the "every release" requirement from the success criteria. No manual dispatch fallback needed.

### Artifact Scope
- **D-03:** Both macOS (.dmg) and Windows (.exe NSIS) artifacts uploaded to the same GitHub Release automatically. This is locked by SC-2: "macOS and Windows in a single matrix run, uploads both artifacts automatically."

### SQLite Linker
- **D-04:** `rusqlite` already has `features = ["bundled"]` in `src-tauri/Cargo.toml`. Researcher must verify whether `tauri-plugin-sql`'s `sqlite` feature also needs `LIBSQLITE3_SYS_USE_PKG_CONFIG=0` (or equivalent env var) on the Windows CI runner to avoid the libsqlite3-sys linker error described in SC-3.

### the agent's Discretion
- PR/push compile check strategy (whether to add a separate `check` job on PRs) — standard best practice is yes; planner decides.
- Exact `tauri-action` version and matrix runner OS labels (`windows-latest`, `macos-latest`) — planner decides.
- Whether to cache Rust/npm dependencies in the workflow for faster CI — planner decides.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Tauri Configuration
- `src-tauri/tauri.conf.json` — bundle config (`targets: "all"`, `.ico` already present)
- `src-tauri/Cargo.toml` — dependencies; `rusqlite` with `bundled` feature; `tauri-plugin-sql` with `sqlite` feature

### Requirements
- `.planning/REQUIREMENTS.md` §Windows Distribution (WIN-01, WIN-02)
- `.planning/ROADMAP.md` §Phase 7 — success criteria (SC-1 through SC-4) are prescriptive

### Tauri
- No project-local Tauri docs — researcher should consult official Tauri 2.x GitHub Actions documentation (`tauri-action`) for the correct workflow template

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src-tauri/icons/icon.ico` — Windows icon already present; no new icon work needed
- `src-tauri/tauri.conf.json` `bundle.targets: "all"` — already configured to produce all bundle types including NSIS

### Established Patterns
- No existing CI workflows — building from scratch; no patterns to inherit or conflict with
- Version pinned at `0.1.0` in `src-tauri/Cargo.toml` and `tauri.conf.json` — release tagging strategy should align with this

### Integration Points
- GitHub Releases — CI must create or update a release on tag push and attach both artifacts
- `src-tauri/Cargo.toml` — any SQLite linker env vars needed on Windows runner are set in the workflow, not in Cargo.toml

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard `tauri-action`-based approach.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 7-Windows CI & Distribution*
*Context gathered: 2026-05-10*
