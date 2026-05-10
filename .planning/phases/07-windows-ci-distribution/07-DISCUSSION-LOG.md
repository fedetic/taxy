# Phase 7: Windows CI & Distribution - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-10
**Phase:** 7-Windows CI & Distribution
**Areas discussed:** Code Signing

---

## Gray Area Selection

User indicated to only present areas that are genuinely uncertain from the codebase/success criteria. Most Phase 7 decisions are locked by the prescriptive success criteria in ROADMAP.md (matrix build, both artifacts, NSIS, bundled SQLite). Only code signing required user input.

---

## Code Signing

| Option | Description | Selected |
|--------|-------------|----------|
| Unsigned is fine | Users click through SmartScreen warning | ✓ |
| Skip for now, revisit later | Defer signing to a later phase | |

**User's choice:** Unsigned — users can click through the SmartScreen "Unknown publisher" warning.
**Notes:** Small circle of friends/clients; SmartScreen friction is acceptable for this distribution scale.

---

## the agent's Discretion

- PR/push compile check on every PR (whether to add a separate `check` job)
- Exact `tauri-action` version and matrix runner OS labels
- Rust/npm dependency caching strategy in the workflow

## Deferred Ideas

None.
