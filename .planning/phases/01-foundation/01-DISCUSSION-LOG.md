# Phase 1: Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-02
**Phase:** 1-Foundation
**Areas discussed:** First-launch experience

---

## First-launch experience

| Option | Description | Selected |
|--------|-------------|----------|
| Setup wizard | Collect bedrijfsnaam, BTW-nr, KOR flag, and backup folder before showing the app | ✓ |
| Open app directly | Show empty state with a prompt/banner to fill in settings | |
| Wizard only for backup folder | The rest can wait until settings are needed | |

**User's choice:** Setup wizard — all required fields collected upfront before the main app is shown.

---

### Wizard structure

| Option | Description | Selected |
|--------|-------------|----------|
| One screen | All fields on a single page, submit once | ✓ |
| Multi-step wizard | One topic per step (company → BTW → backup) | |

**User's choice:** One screen — single page, no multi-step flow.

---

### Backup folder default

| Option | Description | Selected |
|--------|-------------|----------|
| Default to platform AppData/AppSupport | Wizard just confirms, user can change | ✓ |
| User must explicitly choose | No default | |
| Default to Desktop/Taxy-backups | Easy to find | |

**User's choice:** Platform AppData/AppSupport as default, pre-filled in wizard, user can override.

---

## the agent's Discretion

- Window behavior (single window vs. system tray) — deferred to agent; standard single-window for v1.
- Tauri window metadata (title, icon, app bundle ID) — agent decides.
- Database location — agent follows Tauri's `appDataDir` convention.

## Deferred Ideas

- System tray / minimize-to-tray — noted for future consideration if users request it.
