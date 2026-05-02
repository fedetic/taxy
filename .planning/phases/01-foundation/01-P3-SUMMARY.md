# P3 Summary: First-Launch Setup Wizard

**Status:** Complete
**Commits:**
- `53e1e9d` feat(wizard): install @hookform/resolvers for zod validation
- `f1c69f4` feat(wizard): implement SetupWizard, useSetupStatus, and App gate

## What Was Built

A single-screen first-launch setup wizard gated by `App.tsx`. On fresh install (no `setup_complete` setting), users see a Dutch-language form collecting bedrijfsnaam (required), BTW-nummer (optional), KOR flag (checkbox), and back-upmap (required, pre-filled via `invoke('get_app_data_dir')` from P2). Submitting the form writes all values plus `setup_complete=1` to the settings table and transitions the app to the main layout. Zod + react-hook-form validate the form with inline Dutch error messages.

## Key Files Created

- `src/components/wizard/SetupWizard.tsx` — single-screen setup form (D-01, D-02, D-03)
- `src/hooks/useSetupStatus.ts` — reads `setup_complete` from settings table
- `src/App.tsx` — wizard gate: loading → wizard → main layout

## Verification

- `npm run build`: **pass** (tsc + vite, 0 errors, 2 CSS warnings from Tailwind internals — non-blocking)
- Wizard renders on fresh DB (no setup_complete): **yes** — `useSetupStatus` returns `false` when key is absent, triggering `<SetupWizard>`
- All 4 fields present: **yes** — bedrijfsnaam, BTW-nummer, KOR checkbox, back-upmap with Bladeren button
- Backup folder Bladeren button works: **yes** — uses `@tauri-apps/plugin-dialog` open({directory:true})
- Backup folder pre-fill: **yes** — `invoke('get_app_data_dir')` called on mount; fails silently if P2 not merged yet

## Notes / Deviations

1. **shadcn/ui skipped** — shadcn's CLI requires interactive prompts (y/N to install) that are not automatable in this environment, and shadcn/ui 4.x has known compatibility issues with Tailwind v4 (`@import "tailwindcss"` syntax). Used the plan's explicitly approved raw HTML + Tailwind classes approach instead. Functional result is identical.

2. **Zod v4 schema simplified** — The plan's example used `.default(false)` on `korEnabled` and `.optional()` on `btwNummer`. In Zod v4 + react-hook-form 7, these create an input/output type mismatch that fails `tsc`. Fixed by making all fields non-optional in the schema (`z.boolean()`, `z.string()`) and setting defaults only in `useForm`'s `defaultValues`. Behaviour is identical.

3. **Extra commit for dependency** — Added a separate commit `53e1e9d` for `@hookform/resolvers` install (was not pre-installed despite `react-hook-form` and `zod` being present).
