# Plan: Settings Screen

**Phase:** 1 — Foundation  
**Plan ID:** P4  
**Wave:** 3  
**Depends on:** P2, P3

---

## Goal

Build the `SettingsPage` component (bedrijfsnaam, BTW-nummer, KOR flag, backup folder, "Nu backup maken" button, version footer) and wire it into the app with a minimal sidebar navigation — replacing the `MainLayout` placeholder from P3 with a real, navigable shell.

## Context

The settings screen mirrors the wizard fields but pre-fills them from the database (D-09). Saving updates the `settings` table via `setSettings` (D-10). The "Nu backup maken" button calls `runManualBackup()` from `src/lib/backup.ts` (implemented in P2). Toast feedback uses shadcn/ui `sonner` (already installed in P3). The app shell uses `react-router-dom` for navigation between the main content area and settings. Phase 1 has only one real page (Settings), so routing is minimal — set it up correctly for future phases to add routes.

## Prerequisites

- [ ] P2 is complete: `src/lib/backup.ts` exports `runManualBackup`
- [ ] P3 is complete: `src/App.tsx` renders `<MainLayout />` when `status === 'complete'`; shadcn/ui components are installed; `@hookform/resolvers` is installed
- [ ] `react-router-dom` is installed (installed in P1)

---

## Tasks

### Task 1: Settings Hook and Settings Page Component

**Files:**
- `src/hooks/useSettings.ts`
- `src/components/settings/SettingsPage.tsx`

**Action:**

**Step 1a — Create `src/hooks/useSettings.ts`:**

```typescript
// src/hooks/useSettings.ts
//
// Loads all four user-editable settings from the DB on mount.
// Provides a saveSettings function that persists changes.
//
// Pattern: useState + direct DB calls (no React Query — settings are read once,
// written on form submit, no cache invalidation needed for Phase 1).

import { useState, useEffect, useCallback } from 'react'
import { getAllSettings, setSettings } from '@/lib/settings'

export interface SettingsValues {
  bedrijfsnaam: string
  btwNummer: string
  korEnabled: boolean
  backupFolder: string
}

interface UseSettingsReturn {
  settings: SettingsValues | null  // null = still loading
  isLoading: boolean
  save: (values: SettingsValues) => Promise<void>
  reload: () => void
}

export function useSettings(): UseSettingsReturn {
  const [settings, setSettingsState] = useState<SettingsValues | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    setIsLoading(true)
    getAllSettings()
      .then((map) => {
        setSettingsState({
          bedrijfsnaam: map['bedrijfsnaam'] ?? '',
          btwNummer:    map['btw_nummer'] ?? '',
          korEnabled:   map['kor_enabled'] === '1',
          backupFolder: map['backup_folder'] ?? '',
        })
      })
      .catch((err) => {
        console.error('[Taxy] Failed to load settings:', err)
      })
      .finally(() => {
        setIsLoading(false)
      })
  }, [reloadTick])

  const save = useCallback(async (values: SettingsValues) => {
    await setSettings([
      ['bedrijfsnaam', values.bedrijfsnaam],
      ['btw_nummer',   values.btwNummer],
      ['kor_enabled',  values.korEnabled ? '1' : '0'],
      ['backup_folder', values.backupFolder],
    ])
    // Update local state immediately (optimistic update)
    setSettingsState(values)
  }, [])

  const reload = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  return { settings, isLoading, save, reload }
}
```

**Step 1b — Create `src/components/settings/SettingsPage.tsx`:**

```tsx
// src/components/settings/SettingsPage.tsx
//
// D-09: Settings screen with bedrijfsnaam, BTW-nummer, KOR flag, backup folder,
//        "Nu backup maken" button, and version footer.
// D-10: Reads/writes the SQLite settings table via useSettings hook.

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { open } from '@tauri-apps/plugin-dialog'
import { toast } from 'sonner'

import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'

import { useSettings, type SettingsValues } from '@/hooks/useSettings'
import { runManualBackup } from '@/lib/backup'

// ─── Validation schema (same rules as the wizard) ────────────────────────────

const settingsSchema = z.object({
  bedrijfsnaam: z
    .string()
    .min(1, 'Bedrijfsnaam is verplicht')
    .max(200, 'Bedrijfsnaam mag maximaal 200 tekens bevatten'),

  btwNummer: z
    .string()
    .optional()
    .refine(
      (val) => !val || /^NL[0-9]{9}B[0-9]{2}$/.test(val),
      'Ongeldig BTW-nummer. Verwacht formaat: NL123456789B01'
    ),

  korEnabled: z.boolean().default(false),

  backupFolder: z.string().min(1, 'Kies een back-upmap'),
})

type SettingsFormValues = z.infer<typeof settingsSchema>

// ─── Component ────────────────────────────────────────────────────────────────

export function SettingsPage() {
  const { settings, isLoading, save } = useSettings()
  const [isBackingUp, setIsBackingUp] = useState(false)

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      bedrijfsnaam: '',
      btwNummer: '',
      korEnabled: false,
      backupFolder: '',
    },
  })

  // Pre-fill form when settings load from DB
  useEffect(() => {
    if (settings) {
      form.reset({
        bedrijfsnaam: settings.bedrijfsnaam,
        btwNummer:    settings.btwNummer,
        korEnabled:   settings.korEnabled,
        backupFolder: settings.backupFolder,
      })
    }
  }, [settings, form])

  async function handlePickFolder() {
    const currentPath = form.getValues('backupFolder')
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        defaultPath: currentPath || undefined,
        title: 'Kies back-upmap',
      })
      if (typeof selected === 'string' && selected.length > 0) {
        form.setValue('backupFolder', selected, { shouldValidate: true })
      }
    } catch (err) {
      console.error('[Taxy] Folder picker error:', err)
    }
  }

  async function onSubmit(values: SettingsFormValues) {
    try {
      await save(values as SettingsValues)
      toast.success('Instellingen opgeslagen')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Opslaan mislukt. Probeer opnieuw.'
      )
    }
  }

  async function handleBackupNow() {
    setIsBackingUp(true)
    try {
      // Save the current form state first so backup uses the latest backup folder
      if (form.formState.isDirty) {
        const values = form.getValues()
        const valid = await form.trigger()
        if (valid) {
          await save(values as SettingsValues)
        }
      }

      const backupPath = await runManualBackup()
      toast.success(`Back-up aangemaakt: ${backupPath}`)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Back-up mislukt. Probeer opnieuw.'
      )
    } finally {
      setIsBackingUp(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground text-sm">Instellingen laden…</p>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">

      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Instellingen</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Beheer uw bedrijfsgegevens en back-upinstellingen.
        </p>
      </div>

      <Separator />

      {/* Bedrijfsgegevens */}
      <Card>
        <CardHeader>
          <CardTitle>Bedrijfsgegevens</CardTitle>
          <CardDescription>
            Uw bedrijfsnaam en fiscale gegevens.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

              <FormField
                control={form.control}
                name="bedrijfsnaam"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bedrijfsnaam *</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="btwNummer"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>BTW-nummer</FormLabel>
                    <FormControl>
                      <Input placeholder="NL123456789B01" {...field} />
                    </FormControl>
                    <FormDescription>
                      Optioneel. Formaat: NL + 9 cijfers + B + 2 cijfers.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="korEnabled"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>KOR (Kleineondernemersregeling)</FormLabel>
                      <FormDescription>
                        Vink aan als u gebruik maakt van de KOR (omzet &lt; €20.000/jaar).
                      </FormDescription>
                    </div>
                  </FormItem>
                )}
              />

              <Separator />

              {/* Back-up sectie */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-medium">Back-upinstellingen</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Automatische back-ups worden aangemaakt bij elke start van Taxy. De laatste 10 worden bewaard.
                  </p>
                </div>

                <FormField
                  control={form.control}
                  name="backupFolder"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Back-upmap *</FormLabel>
                      <div className="flex gap-2">
                        <FormControl>
                          <Input
                            {...field}
                            readOnly
                            className="flex-1 bg-muted cursor-default"
                          />
                        </FormControl>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handlePickFolder}
                        >
                          Bladeren…
                        </Button>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleBackupNow}
                  disabled={isBackingUp}
                  className="w-full"
                >
                  {isBackingUp ? 'Back-up maken…' : 'Nu backup maken'}
                </Button>
              </div>

              <Button type="submit" className="w-full">
                Opslaan
              </Button>

            </form>
          </Form>
        </CardContent>
      </Card>

      {/* Version footer */}
      <p className="text-center text-xs text-muted-foreground pb-4">
        Taxy v0.1.0
      </p>

    </div>
  )
}
```

**Verify:** `npm run build` exits 0.

---

### Task 2: App Shell with Navigation and Sonner Toaster

**Files:**
- `src/components/layout/AppShell.tsx`
- `src/App.tsx` (updated — replaces `MainLayout` placeholder)

**Action:**

**Step 2a — Create `src/components/layout/AppShell.tsx`:**

A minimal shell with a left sidebar. Phase 1 has one nav item (Instellingen). Later phases add more items to the `navItems` array without changing the shell.

```tsx
// src/components/layout/AppShell.tsx
//
// Main application shell with sidebar navigation.
// Phase 1: one nav item (Instellingen).
// Later phases: add entries to navItems array.

import { NavLink, Outlet } from 'react-router-dom'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'

interface NavItem {
  label: string
  to: string
}

const navItems: NavItem[] = [
  { label: 'Instellingen', to: '/instellingen' },
]

export function AppShell() {
  return (
    <div className="flex h-screen bg-background overflow-hidden">

      {/* Sidebar */}
      <aside className="w-52 flex-shrink-0 border-r bg-muted/30 flex flex-col">

        {/* Logo / app name */}
        <div className="px-4 py-5">
          <h1 className="text-lg font-bold tracking-tight">Taxy</h1>
          <p className="text-xs text-muted-foreground">Boekhouding</p>
        </div>

        <Separator />

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 px-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Bottom version badge */}
        <div className="px-4 py-3 border-t">
          <p className="text-xs text-muted-foreground">v0.1.0</p>
        </div>
      </aside>

      {/* Main content area */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  )
}
```

**Step 2b — Replace `src/App.tsx` with the routed version:**

This replaces the App.tsx from P3. The wizard gate logic (`useSetupStatus`) is preserved; when setup is complete, the app renders inside `react-router-dom`'s `HashRouter` with proper routes.

```tsx
// src/App.tsx
//
// Root: wizard gate → main app with routing.
// Uses HashRouter (no server, Tauri webview) rather than BrowserRouter.

import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'

import { useSetupStatus } from '@/hooks/useSetupStatus'
import { SetupWizard } from '@/components/wizard/SetupWizard'
import { AppShell } from '@/components/layout/AppShell'
import { SettingsPage } from '@/components/settings/SettingsPage'

function SplashScreen() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <p className="text-muted-foreground text-sm">Laden…</p>
    </div>
  )
}

function MainApp() {
  return (
    <>
      <HashRouter>
        <Routes>
          <Route path="/" element={<AppShell />}>
            {/* Default route redirects to settings in Phase 1 */}
            <Route index element={<Navigate to="/instellingen" replace />} />
            <Route path="instellingen" element={<SettingsPage />} />
            {/* Future phases add routes here:
                <Route path="dagboek" element={<JournalPage />} />
                <Route path="grootboek" element={<LedgerPage />} />
            */}
          </Route>
        </Routes>
      </HashRouter>

      {/* Toaster must be outside HashRouter but inside the component tree */}
      <Toaster richColors position="bottom-right" />
    </>
  )
}

export default function App() {
  const { status, markComplete } = useSetupStatus()

  if (status === 'loading') return <SplashScreen />
  if (status === 'required') return <SetupWizard onComplete={markComplete} />
  return <MainApp />
}
```

> **Why `HashRouter`:** Tauri serves the webview from a `tauri://localhost` origin. `BrowserRouter` relies on HTML5 History API push-state which requires server-side route handling — not available in a file-served Tauri webview. `HashRouter` uses the URL fragment (`#/instellingen`) which works correctly without a server.

> **`<Toaster />`:** The sonner `<Toaster>` component must be rendered once, outside any page components, so toasts from any page are displayed. It's placed in `App.tsx` so it's always mounted.

**Verify:**
- `npm run build` exits 0 (TypeScript clean)
- `npm run tauri dev`: navigate to `/#/instellingen` and see the SettingsPage
- Sidebar shows "Instellingen" link, clicking it navigates correctly

---

## Verification

### Build check
```bash
npm run build
# Exit 0 required — zero TypeScript errors
```

### Manual QA (run `npm run tauri dev` after completing P1–P4)

Run the full Phase 1 manual QA checklist:

1. **Fresh DB (delete `taxy.db` from AppData if exists):** Wizard appears on launch
2. **Fill and submit wizard:** `bedrijfsnaam` + BTW-nummer + KOR checkbox + backup folder → "Starten met Taxy"
3. **Main app appears:** Sidebar with "Instellingen", main area shows SettingsPage
4. **Settings pre-filled:** All four wizard values appear pre-filled in the Settings form
5. **Edit and save:** Change `bedrijfsnaam`, click "Opslaan" → toast "Instellingen opgeslagen"
6. **Restart:** Re-launch app → wizard does NOT appear → SettingsPage shows updated bedrijfsnaam
7. **DB pragmas (open DB Browser for SQLite):**
   - `PRAGMA foreign_keys;` → `1`
   - `PRAGMA journal_mode;` → `wal`
8. **Backup on launch:** After setup, a `taxy-backup-YYYYMMDD_HHMMSS.db` file exists in the configured backup folder
9. **"Nu backup maken":** Clicking the button creates a new backup file, shows success toast with path
10. **Backup folder picker:** "Bladeren…" opens native OS folder dialog
11. **11th launch (10-backup rotation):** Only 10 backup files are retained; oldest is gone
12. **KOR flag persists:** Enable KOR, save, restart → KOR checkbox is still checked
13. **BTW-nummer validation:** Enter `12345` → validation error; enter `NL123456789B01` → valid

### Schema lint
```bash
grep -E "REAL|FLOAT|NUMERIC" src-tauri/migrations/001_initial_schema.sql
# Expected: no output
```

### Rust backup tests
```bash
cd src-tauri && cargo test -- test_rotate && cd ..
# Expected: 3 tests pass
```

## Notes

- **`HashRouter` vs `BrowserRouter`:** Always use `HashRouter` in Tauri apps. `BrowserRouter` will 404 on direct URL navigation because Tauri's asset server doesn't know how to handle deep routes.
- **`<Toaster>` placement:** It must be a sibling of `<HashRouter>`, not a child. Placing it inside a route would cause it to unmount on navigation, losing queued toasts.
- **Sonner import path:** The shadcn/ui `sonner` component wraps the `sonner` library. Import `toast` from `'sonner'` (the library) not from `'@/components/ui/sonner'` (the wrapper). The wrapper only exports `<Toaster>`.
- **"Nu backup maken" saves first:** The handler saves unsaved form changes before triggering the backup so the backup always reflects the latest `backup_folder` setting. This prevents the case where the user changes the backup folder but hasn't saved yet.
- **Future navigation:** To add a new page in Phase 2+, add an entry to `navItems` in `AppShell.tsx` and a `<Route>` in `App.tsx`. No other files need to change.
- **`react-router-dom` version:** v7 uses the same JSX API as v6 (`<Routes>`, `<Route>`, `<NavLink>`). The `<Outlet>` pattern for nested layouts is unchanged.
