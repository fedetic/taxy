---
phase: 06-import
plan: P3
type: execute
wave: 3
depends_on:
  - 06-P2
files_modified:
  - src/App.tsx
  - src/components/layout/AppShell.tsx
autonomous: true
requirements:
  - IMP-01
  - IMP-02
  - IMP-03
  - IMP-04

must_haves:
  truths:
    - "Navigating to /import in the app renders ImportPage"
    - "AppShell sidebar shows 'Importeer' nav item below Instellingen (D-09)"
    - "Active /import route highlights the Importeer nav item"
    - "All Vitest tests remain GREEN after wiring"
    - "npm run build passes with zero TypeScript errors or warnings"
  artifacts:
    - path: "src/App.tsx"
      provides: "/import route wired to ImportPage"
      contains: "path=\"import\""
    - path: "src/components/layout/AppShell.tsx"
      provides: "Importeer nav item in navItems array"
      contains: "to: '/import'"
  key_links:
    - from: "src/App.tsx"
      to: "src/components/import/ImportPage.tsx"
      via: "named import + Route element"
      pattern: "import { ImportPage }"
    - from: "src/components/layout/AppShell.tsx"
      to: "/import"
      via: "navItems array entry"
      pattern: "to: '/import'"
---

<objective>
Wire the import feature into the running application: add the `/import` route in App.tsx and the "Importeer" nav item in AppShell.tsx. Confirm the full build passes and all tests remain GREEN.

Purpose: IMP-01 through IMP-04 are all complete in the data and UI layers (P1, P2). This plan makes them reachable by the user through normal app navigation.

Output: Two small modifications to existing files. The complete feature is live and navigable.
</objective>

<execution_context>
@.github/get-shit-done/workflows/execute-plan.md
@.github/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/ROADMAP.md
@.planning/phases/06-import/06-P2-SUMMARY.md

<interfaces>
<!-- Current state of files being modified — extracted from codebase. -->

From src/App.tsx (current routes block, lines 49–62):
```tsx
<HashRouter>
  <Routes>
    <Route path="/" element={<AppShell />}>
      <Route index element={<Navigate to="/journal" replace />} />
      <Route path="journal"                element={<JournalPage />} />
      <Route path="accounts"               element={<AccountsPage />} />
      <Route path="grootboek/:accountId"   element={<GrootboekPage />} />
      <Route path="facturen"               element={<FacturenPage />} />
      <Route path="rapporten"              element={<RapportenPage />} />
      <Route path="btw-aangifte"           element={<BtwPage />} />
      <Route path="instellingen"           element={<SettingsPage />} />
      {/* ADD: <Route path="import" element={<ImportPage />} /> */}
    </Route>
  </Routes>
</HashRouter>
```

From src/components/layout/AppShell.tsx (current navItems, lines 14–21):
```tsx
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },
  { label: 'BTW Aangifte', to: '/btw-aangifte' },
  { label: 'Instellingen', to: '/instellingen' },
  // ADD: { label: 'Importeer', to: '/import' }
]
```
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Wire /import route and Importeer nav item; verify full build</name>
  <files>src/App.tsx, src/components/layout/AppShell.tsx</files>
  <action>
Make two targeted edits — no other lines should change.

**Edit 1: src/App.tsx**

Add the ImportPage import at the top with the other page imports:
```tsx
import { ImportPage } from './components/import/ImportPage'
```

Add the route inside `<Route path="/" element={<AppShell />}>`, after the `instellingen` route:
```tsx
<Route path="import" element={<ImportPage />} />
```

The final routes block (no path= values changed, only one line added):
```tsx
<Route path="/" element={<AppShell />}>
  <Route index element={<Navigate to="/journal" replace />} />
  <Route path="journal"                element={<JournalPage />} />
  <Route path="accounts"               element={<AccountsPage />} />
  <Route path="grootboek/:accountId"   element={<GrootboekPage />} />
  <Route path="facturen"               element={<FacturenPage />} />
  <Route path="rapporten"              element={<RapportenPage />} />
  <Route path="btw-aangifte"           element={<BtwPage />} />
  <Route path="instellingen"           element={<SettingsPage />} />
  <Route path="import"                 element={<ImportPage />} />
</Route>
```

**Edit 2: src/components/layout/AppShell.tsx**

Add one entry to the navItems array after Instellingen (per D-09: between Instellingen and bottom):
```tsx
{ label: 'Importeer', to: '/import' },
```

The navItems array after edit:
```tsx
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },
  { label: 'BTW Aangifte', to: '/btw-aangifte' },
  { label: 'Instellingen', to: '/instellingen' },
  { label: 'Importeer',    to: '/import' },
]
```

No other changes to AppShell.tsx — the NavLink rendering loop at lines 55–69 handles new entries automatically.

After both edits, run the full verification suite:
```bash
npx vitest run && npm run build
```

Both must succeed. If either fails, fix before marking done.
  </action>
  <verify>
    <automated>npx vitest run && npm run build 2>&1 | tail -5</automated>
  </verify>
  <done>
    - src/App.tsx has `import { ImportPage }` and `<Route path="import" element={<ImportPage />} />`
    - src/components/layout/AppShell.tsx navItems includes `{ label: 'Importeer', to: '/import' }`
    - `npx vitest run` → all tests GREEN
    - `npm run build` → exits 0 with no TypeScript errors
  </done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| browser router → ImportPage | HashRouter route resolves /import to ImportPage component; no server-side routing |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-06-P3-01 | Elevation of Privilege | /import route accessible without auth | accept | Taxy is a local desktop app with no authentication model; all routes are equally accessible to the local user |
| T-06-P3-02 | Denial of Service | Nav item misconfiguration causing blank page | mitigate | Verified by npm run build (TypeScript catches import errors) + manual smoke test in Tauri app |
</threat_model>

<verification>
```bash
# All tests GREEN
npx vitest run

# Full build (TypeScript + Vite bundle)
npm run build

# Route wired
grep -n "import.*ImportPage\|path.*import" src/App.tsx

# Nav item present
grep -n "Importeer\|/import" src/components/layout/AppShell.tsx
```
</verification>

<success_criteria>
- `npx vitest run` → all Vitest tests GREEN (import.test.ts + any prior tests)
- `npm run build` → exits 0 with zero TypeScript errors
- `grep "path=\"import\"" src/App.tsx` returns exactly one match
- `grep "Importeer" src/components/layout/AppShell.tsx` returns exactly one match
- Tauri app launched → AppShell shows "Importeer" nav item → clicking it loads ImportPage with file picker button
</success_criteria>

<output>
After completion, create `.planning/phases/06-import/06-P3-SUMMARY.md`
</output>
