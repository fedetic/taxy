# Phase 2 — Wave 2 (parallel): Fiscal Year Context + AppShell Updates

## Goal

Provide the global fiscal year selector (React context + sidebar widget), seed the current calendar year on startup, and wire all Phase 2 routes into `App.tsx` so `AccountsPage` (P2) and `JournalPage` (P4) are reachable.

## Dependencies

- **P1** must be complete: `src/lib/fiscalYears.ts` (`FiscalYear` type, `getFiscalYears`, `createFiscalYear`, `ensureCurrentFiscalYear`).
- Runs **parallel with P2** (P2 and P3 touch different files — zero conflict).

## Context

**Decisions in effect:**
- D-09: Global fiscal year selector in sidebar; seeds current calendar year on first launch via `ensureCurrentFiscalYear()`.
- D-10: Selected fiscal year lives in React context (`FiscalYearContext`), NOT in the DB. Default = most recent year.
- D-11: Switching fiscal years does NOT reload the page — only updates context state; child components re-render.
- D-13 (FY-02): `FiscalYearContext` must be accessible from journal entry form (P4) and any future report pages.

**What this plan modifies:**
- Creates `src/contexts/FiscalYearContext.tsx` (new file)
- Modifies `src/main.tsx` — adds `ensureCurrentFiscalYear()` call after backup, before mount
- Modifies `src/components/layout/AppShell.tsx` — adds nav links + FY selector widget in sidebar
- Modifies `src/App.tsx` — wraps routing with `<FiscalYearProvider>`, adds `accounts` and `journal` routes

**Files to read before starting:**
- `src/lib/fiscalYears.ts` — `FiscalYear` interface and `getFiscalYears` / `ensureCurrentFiscalYear` signatures (created in P1)
- `src/main.tsx` — existing startup sequence (backup → mount); insert `ensureCurrentFiscalYear()` in the same pattern
- `src/App.tsx` — current route tree; add routes under the `<Route path="/" element={<AppShell />}>` parent
- `src/components/layout/AppShell.tsx` — sidebar structure; add nav items and FY selector below nav

**Critical constraints:**
- No shadcn/ui — plain HTML + Tailwind
- `FiscalYearProvider` wraps `<HashRouter>` (or wraps `<Routes>`) so all routed pages receive context
- The route paths must be `accounts` and `journal` (no leading slash inside nested `<Route>`) to match `#/accounts` and `#/journal`
- `JournalPage` import is a placeholder import (the file will exist after P4 — write the import + route now, create the file stub if needed to avoid TS error)

---

## Tasks

### Task 1: `FiscalYearContext` and startup seeding

**Create `src/contexts/FiscalYearContext.tsx`:**

```typescript
// src/contexts/FiscalYearContext.tsx
// Global fiscal year state — D-10.
// Active fiscal year is React state only; switching does not reload the page (D-11).
// Default = the most recent year in the DB (highest year value).

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import { getFiscalYears, type FiscalYear } from '@/lib/fiscalYears';

interface FiscalYearContextValue {
  /** All fiscal years available in the DB, sorted year ASC. */
  fiscalYears: FiscalYear[];
  /** Currently active fiscal year (null only during initial load). */
  activeFiscalYear: FiscalYear | null;
  /** Switch the active fiscal year without reloading (D-11). */
  setActiveFiscalYear: (fy: FiscalYear) => void;
  /** Re-fetch the list from DB (call after createFiscalYear). */
  reloadFiscalYears: () => Promise<void>;
}

const FiscalYearContext = createContext<FiscalYearContextValue | null>(null);

export function FiscalYearProvider({ children }: { children: ReactNode }) {
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [activeFiscalYear, setActiveFiscalYear] = useState<FiscalYear | null>(null);

  const reloadFiscalYears = useCallback(async () => {
    const years = await getFiscalYears();   // sorted ASC by year
    setFiscalYears(years);
    // D-10: default to most recent year (last element)
    setActiveFiscalYear(prev => {
      // If the current active year still exists in the refreshed list, keep it.
      if (prev && years.find(y => y.id === prev.id)) return prev;
      // Otherwise default to the most recent year.
      return years.length > 0 ? years[years.length - 1] : null;
    });
  }, []);

  useEffect(() => {
    reloadFiscalYears();
  }, [reloadFiscalYears]);

  return (
    <FiscalYearContext.Provider
      value={{ fiscalYears, activeFiscalYear, setActiveFiscalYear, reloadFiscalYears }}
    >
      {children}
    </FiscalYearContext.Provider>
  );
}

/**
 * Hook to consume fiscal year context.
 * Must be used inside <FiscalYearProvider>.
 */
export function useFiscalYear(): FiscalYearContextValue {
  const ctx = useContext(FiscalYearContext);
  if (!ctx) throw new Error('useFiscalYear must be used inside <FiscalYearProvider>');
  return ctx;
}
```

**Update `src/main.tsx`** — add `ensureCurrentFiscalYear()` call:

Current `startApp()` function:
```typescript
async function startApp() {
  try {
    const setupComplete = await getSetting('setup_complete');
    if (setupComplete === '1') {
      await runLaunchBackup();
    }
  } catch {
    // non-fatal
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(...)
}
```

Replace with (keep all existing imports, add one import):
```typescript
import { ensureCurrentFiscalYear } from './lib/fiscalYears';

async function startApp() {
  try {
    const setupComplete = await getSetting('setup_complete');
    if (setupComplete === '1') {
      await runLaunchBackup();
      // D-09: Seed current calendar year if none exists.
      // Must run after backup so DB is open and migrations have run.
      await ensureCurrentFiscalYear();
    }
  } catch {
    // Startup errors are non-fatal — app still launches.
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
```

---

### Task 2: Update `AppShell.tsx` (nav + FY selector) and `App.tsx` (routes + provider)

**Rewrite `src/components/layout/AppShell.tsx`:**

Replace the entire file. Key changes:
- Import `useFiscalYear` from context
- Add nav items for Rekeningen and Dagboek
- Add fiscal year selector widget in sidebar below nav, above version badge

```typescript
// src/components/layout/AppShell.tsx
// Main application shell with sidebar navigation.
// Phase 2: adds Rekeningen + Dagboek nav items and fiscal year selector (D-09).

import { NavLink, Outlet } from 'react-router-dom';
import { useFiscalYear } from '@/contexts/FiscalYearContext';
import { createFiscalYear } from '@/lib/fiscalYears';

interface NavItem {
  label: string;
  to: string;
}

const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Instellingen', to: '/instellingen' },
];

export function AppShell() {
  const { fiscalYears, activeFiscalYear, setActiveFiscalYear, reloadFiscalYears } = useFiscalYear();

  async function handleAddYear() {
    const nextYear = (activeFiscalYear?.year ?? new Date().getFullYear()) + 1;
    const label = `${nextYear}`;
    const confirmed = window.confirm(`Boekjaar ${label} aanmaken?`);
    if (!confirmed) return;
    try {
      await createFiscalYear(nextYear);
      await reloadFiscalYears();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Boekjaar aanmaken mislukt.');
    }
  }

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">

      {/* Sidebar */}
      <aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col">

        {/* Logo / app name */}
        <div className="px-4 py-5">
          <h1 className="text-lg font-bold tracking-tight text-gray-900">Taxy</h1>
          <p className="text-xs text-gray-400">Boekhouding</p>
        </div>

        <hr className="border-gray-200" />

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 px-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <hr className="border-gray-200" />

        {/* Fiscal year selector (D-09, D-10) */}
        <div className="px-3 py-3 space-y-1">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide px-1">Boekjaar</p>
          <select
            value={activeFiscalYear?.id ?? ''}
            onChange={e => {
              const selected = fiscalYears.find(fy => fy.id === Number(e.target.value));
              if (selected) setActiveFiscalYear(selected);
            }}
            className="w-full text-sm border border-gray-200 rounded px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-700"
            disabled={fiscalYears.length === 0}
          >
            {fiscalYears.length === 0 && (
              <option value="">Geen boekjaar</option>
            )}
            {fiscalYears.map(fy => (
              <option key={fy.id} value={fy.id}>
                {fy.year}{fy.is_closed ? ' (gesloten)' : ''}
              </option>
            ))}
          </select>
          <button
            onClick={handleAddYear}
            className="w-full text-xs text-blue-600 hover:text-blue-800 text-left px-1 py-0.5"
          >
            + Nieuw boekjaar
          </button>
        </div>

        {/* Bottom version badge */}
        <div className="px-4 py-3 border-t border-gray-200">
          <p className="text-xs text-gray-400">v0.1.0</p>
        </div>
      </aside>

      {/* Main content area */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
```

**Rewrite `src/App.tsx`:**

Add `FiscalYearProvider` wrap, import `AccountsPage` and `JournalPage`, add routes.

```typescript
// src/App.tsx
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';

import { useSetupStatus } from './hooks/useSetupStatus';
import { SetupWizard } from './components/wizard/SetupWizard';
import { AppShell } from './components/layout/AppShell';
import { SettingsPage } from './components/settings/SettingsPage';
import { AccountsPage } from './components/accounts/AccountsPage';
import { JournalPage } from './components/journal/JournalPage';
import { FiscalYearProvider } from './contexts/FiscalYearContext';

function SplashScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <span className="text-gray-400 text-sm">Laden...</span>
    </div>
  );
}

export default function App() {
  const { isSetupComplete, setIsSetupComplete } = useSetupStatus();

  if (isSetupComplete === null) return <SplashScreen />;

  if (!isSetupComplete) {
    return <SetupWizard onComplete={async () => {
      await ensureCurrentFiscalYear();
      setIsSetupComplete(true);
    }} />;
  }

  return (
    <FiscalYearProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<AppShell />}>
            <Route index element={<Navigate to="/journal" replace />} />
            <Route path="journal"      element={<JournalPage />} />
            <Route path="accounts"     element={<AccountsPage />} />
            <Route path="instellingen" element={<SettingsPage />} />
          </Route>
        </Routes>
      </HashRouter>
    </FiscalYearProvider>
  );
}
```

**Important:** `JournalPage` does not exist yet (it is created in P4). `AccountsPage` does not exist yet (it is created in P2, which runs in parallel with P3). To prevent TypeScript compilation failure before P4 and P2 run, create minimal stubs:

Create `src/components/journal/JournalPage.tsx`:
```typescript
// src/components/journal/JournalPage.tsx
// Stub — full implementation in Phase 2 P4.
export function JournalPage() {
  return (
    <div className="max-w-5xl mx-auto p-6">
      <p className="text-gray-400 text-sm">Dagboek — wordt geladen…</p>
    </div>
  );
}
```

Create `src/components/accounts/AccountsPage.tsx` (stub — P2 replaces this entirely):
```typescript
// src/components/accounts/AccountsPage.tsx
// Stub — full implementation in Phase 2 P2.
export function AccountsPage() {
  return (
    <div className="max-w-5xl mx-auto p-6">
      <p className="text-gray-400 text-sm">Rekeningen — wordt geladen…</p>
    </div>
  );
}
```

P4 will replace the `JournalPage` stub entirely; P2 will replace the `AccountsPage` stub entirely.

---

## Verification

1. **TypeScript compiles with all imports resolved:**
   ```bash
   npx tsc --noEmit
   ```
   Must exit 0. No "Cannot find module" errors for `@/contexts/FiscalYearContext` or `@/lib/fiscalYears`.

2. **Context file exists:**
   ```bash
   ls src/contexts/FiscalYearContext.tsx
   ```

3. **Nav routes wired:**
   ```bash
   grep -n "journal\|accounts" src/App.tsx
   # Must show two <Route> entries
   grep -n "journal\|accounts\|Rekeningen\|Dagboek" src/components/layout/AppShell.tsx
   # Must show nav items and route paths
   ```

4. **`ensureCurrentFiscalYear` called on startup:**
   ```bash
   grep "ensureCurrentFiscalYear" src/main.tsx
   # Must appear exactly once
   ```

5. **FiscalYearProvider wraps routes:**
   ```bash
   grep "FiscalYearProvider" src/App.tsx
   # Must appear (open and closing tag)
   ```

6. **Manual functional check** (run `npm run tauri dev`):
   - App launches. Sidebar shows "Dagboek", "Rekeningen", "Instellingen" nav items.
   - Sidebar shows "Boekjaar" section with a `<select>` containing the current year.
   - Clicking "Rekeningen" navigates to `#/accounts` and renders the accounts table (from P2).
   - Clicking "Dagboek" navigates to `#/journal` (stub or full page from P4).
   - Clicking "+ Nieuw boekjaar" creates next year and it appears in the selector.
   - Selecting a different year in the `<select>` changes `activeFiscalYear` without page reload — verify by checking that the URL hash does NOT change when switching years.

---

## Threat Model

| Risk | Mitigation |
|------|------------|
| `useFiscalYear()` called outside provider crashes app | Hook throws immediately with clear message: "useFiscalYear must be used inside <FiscalYearProvider>". Provider is placed above `<HashRouter>` so all routes are covered. |
| `ensureCurrentFiscalYear()` throws on first launch and blocks mount | Wrapped in `try/catch` in `startApp()` — errors are non-fatal, app still mounts. |
| User creates duplicate fiscal year (e.g., clicks "+ Nieuw boekjaar" twice) | `createFiscalYear` runs `INSERT INTO fiscal_years` with UNIQUE constraint on `year`. Second call throws; `handleAddYear` shows `window.alert` with the error. |
| Fiscal year context races with DB load (empty list shown momentarily) | `activeFiscalYear` starts as `null` — child components must handle null gracefully (P4 plan accounts for this). |
| `window.confirm` for new year creation blocks the UI thread | Acceptable for a desktop Tauri app (no browser tab locks). Not a production web concern. |
