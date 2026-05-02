# Plan: First-Launch Setup Wizard

**Phase:** 1 — Foundation  
**Plan ID:** P3  
**Wave:** 2  
**Depends on:** P1

---

## Goal

Implement the first-launch setup wizard — a single-page form that collects `bedrijfsnaam`, `BTW-nummer`, `KOR flag`, and `backup folder` — and wire `App.tsx` to gate the main layout behind wizard completion so that first-time users always see the wizard and returning users never see it again.

## Context

The wizard is the user's first experience with Taxy. It must show on first launch and never show again once completed. Completion is detected by reading the `setup_complete` key from the `settings` table. All four fields are on one page (D-02 — no multi-step flow). The backup folder is pre-filled with the platform AppData path (D-03) by calling the `get_app_data_dir` Rust command. On submit, all settings plus `setup_complete = '1'` are written to the `settings` table (D-10). The wizard uses shadcn/ui components with `react-hook-form` + `zod` validation.

**P2 and P3 run in parallel (Wave 2).** P3 does not depend on P2's backup.ts — the wizard only writes settings; backup is triggered separately in main.tsx.

## Prerequisites

- [ ] P1 is complete: `src/lib/db.ts` and `src/lib/settings.ts` exist
- [ ] `npm`, `node` are available in the shell

---

## Tasks

### Task 1: Install shadcn/ui and Add Required Components

**Files:**
- `components.json` (created by shadcn init)
- `src/components/ui/` (populated by shadcn add)
- `tsconfig.json` / `tsconfig.app.json` (path alias update)

**Action:**

**Step 1a — Initialise shadcn/ui:**

```bash
npx shadcn@latest init
```

When prompted, choose:
- Style: **Default**
- Base color: **Neutral** (good for a professional accounting app)
- CSS variables: **Yes**

This creates `components.json` and updates `src/index.css` with CSS variable definitions. It also adds the `cn` utility to `src/lib/utils.ts`.

**Step 1b — Add the components used in the wizard and settings:**

```bash
npx shadcn@latest add form input label checkbox button card separator sonner
```

- `form` — `react-hook-form` integration wrapper (includes FormField, FormItem, FormLabel, FormMessage)
- `input` — Text input
- `label` — Standalone label
- `checkbox` — Boolean toggle for KOR flag
- `button` — Submit and action buttons
- `card` — Wizard container
- `separator` — Visual grouping dividers
- `sonner` — Toast notifications (for settings save feedback in P4)

**Step 1c — Ensure path alias is configured:**

`shadcn init` should have added `@` alias. Verify `tsconfig.app.json` contains:

```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"]
    }
  }
}
```

And `vite.config.ts` resolve alias (already set in P1):

```typescript
resolve: {
  alias: {
    '@': path.resolve(__dirname, './src'),
  },
},
```

**Verify:** `npm run build` exits 0. `src/components/ui/button.tsx` exists.

---

### Task 2: Implement the Setup Wizard Component and App Gate

**Files:**
- `src/hooks/useSetupStatus.ts`
- `src/components/wizard/SetupWizard.tsx`
- `src/App.tsx`

**Action:**

**Step 2a — Create `src/hooks/useSetupStatus.ts`:**

This hook checks whether the setup wizard has been completed by reading `setup_complete` from the settings table.

```typescript
// src/hooks/useSetupStatus.ts
//
// Returns:
//   status === 'loading'   — DB query in progress; show splash
//   status === 'required'  — setup_complete != '1'; show wizard
//   status === 'complete'  — setup_complete === '1'; show main app

import { useState, useEffect } from 'react';
import { getSetting } from '@/lib/settings';

export type SetupStatus = 'loading' | 'required' | 'complete';

export function useSetupStatus() {
  const [status, setStatus] = useState<SetupStatus>('loading');

  useEffect(() => {
    getSetting('setup_complete')
      .then((value) => {
        setStatus(value === '1' ? 'complete' : 'required');
      })
      .catch((err) => {
        console.error('[Taxy] Failed to read setup_complete:', err);
        // On error, default to showing the wizard (safe fallback)
        setStatus('required');
      });
  }, []);

  const markComplete = () => setStatus('complete');

  return { status, markComplete };
}
```

**Step 2b — Create `src/components/wizard/SetupWizard.tsx`:**

All four fields on one page (D-01, D-02). Backup folder pre-filled from `get_app_data_dir` (D-03). On submit, writes all settings to DB and sets `setup_complete = '1'` (D-10).

```tsx
// src/components/wizard/SetupWizard.tsx

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { open } from '@tauri-apps/plugin-dialog'
import { invoke } from '@tauri-apps/api/core'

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
import { setSettings } from '@/lib/settings'

// ─── Validation schema ────────────────────────────────────────────────────────

const wizardSchema = z.object({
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

  backupFolder: z
    .string()
    .min(1, 'Kies een back-upmap'),
})

type WizardFormValues = z.infer<typeof wizardSchema>

// ─── Component ────────────────────────────────────────────────────────────────

interface SetupWizardProps {
  /** Called after the wizard saves successfully — triggers transition to main app */
  onComplete: () => void
}

export function SetupWizard({ onComplete }: SetupWizardProps) {
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const form = useForm<WizardFormValues>({
    resolver: zodResolver(wizardSchema),
    defaultValues: {
      bedrijfsnaam: '',
      btwNummer: '',
      korEnabled: false,
      backupFolder: '',
    },
  })

  // D-03: Pre-fill backup folder with platform AppData/AppSupport path
  useEffect(() => {
    invoke<string>('get_app_data_dir')
      .then((path) => {
        form.setValue('backupFolder', path)
      })
      .catch((err) => {
        console.error('[Taxy] Could not get default backup folder:', err)
        // Leave field empty — user must pick manually
      })
  }, [form])

  // Native folder picker for backup folder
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

  async function onSubmit(values: WizardFormValues) {
    setIsSaving(true)
    setSaveError(null)

    try {
      // D-10: Store all settings in the SQLite settings table
      // setup_complete is written LAST so a mid-save crash leaves the wizard visible
      await setSettings([
        ['bedrijfsnaam', values.bedrijfsnaam],
        ['btw_nummer', values.btwNummer ?? ''],
        ['kor_enabled', values.korEnabled ? '1' : '0'],
        ['backup_folder', values.backupFolder],
        ['schema_version', '1'],
        ['setup_complete', '1'],
      ])

      onComplete()
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Opslaan mislukt. Probeer het opnieuw.'
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle className="text-2xl">Welkom bij Taxy</CardTitle>
          <CardDescription>
            Vul uw bedrijfsgegevens in om te beginnen. U kunt alles later
            wijzigen via Instellingen.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

              {/* Bedrijfsnaam */}
              <FormField
                control={form.control}
                name="bedrijfsnaam"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bedrijfsnaam *</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Uw bedrijfsnaam"
                        autoFocus
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* BTW-nummer */}
              <FormField
                control={form.control}
                name="btwNummer"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>BTW-nummer</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="NL123456789B01"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      Optioneel. Formaat: NL + 9 cijfers + B + 2 cijfers.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* KOR flag */}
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

              {/* Backup folder */}
              <FormField
                control={form.control}
                name="backupFolder"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Back-upmap *</FormLabel>
                    <div className="flex gap-2">
                      <FormControl>
                        <Input
                          placeholder="Pad naar back-upmap"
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
                    <FormDescription>
                      Automatische back-ups worden hier opgeslagen. Standaard: AppData-map.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Save error */}
              {saveError && (
                <p className="text-sm text-destructive">{saveError}</p>
              )}

              {/* Submit */}
              <Button
                type="submit"
                className="w-full"
                disabled={isSaving}
              >
                {isSaving ? 'Bezig met opslaan…' : 'Starten met Taxy'}
              </Button>

            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  )
}
```

> **`@hookform/resolvers` dependency:** `react-hook-form` requires `@hookform/resolvers` for zod integration. Install it if shadcn/ui didn't pull it in:
> ```bash
> npm install @hookform/resolvers
> ```

**Step 2c — Create/replace `src/App.tsx`:**

```tsx
// src/App.tsx
//
// Root component. Gates main layout behind wizard completion.
// Uses useSetupStatus to decide which screen to render.

import { useSetupStatus } from '@/hooks/useSetupStatus'
import { SetupWizard } from '@/components/wizard/SetupWizard'

function SplashScreen() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <p className="text-muted-foreground text-sm">Laden…</p>
    </div>
  )
}

// Placeholder: replaced with the real layout in P4 once navigation is wired
function MainLayout() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <p className="text-foreground">Taxy is klaar. Instellingen volgen in P4.</p>
    </div>
  )
}

export default function App() {
  const { status, markComplete } = useSetupStatus()

  if (status === 'loading') return <SplashScreen />
  if (status === 'required') return <SetupWizard onComplete={markComplete} />
  return <MainLayout />
}
```

**Verify:**
- `npm run build` exits 0 (no TypeScript errors)
- `src/hooks/useSetupStatus.ts` exports `useSetupStatus`
- `src/components/wizard/SetupWizard.tsx` exports `SetupWizard`
- `src/App.tsx` imports and renders all three states correctly

---

## Verification

### Build checks
```bash
npm run build
# Exit 0 required
```

### Manual QA (run the app with `npm run tauri dev`)

1. **First launch:** Wizard appears on a clean install (no `setup_complete` key in DB)
2. **Bedrijfsnaam required:** Submitting with empty bedrijfsnaam shows a validation message, does not save
3. **BTW-nummer validation:** `NL123456789B01` → valid; `123456789` → invalid with message
4. **KOR checkbox:** Toggles without errors
5. **Backup folder pre-fill:** Field is pre-filled with the platform AppData path on mount
6. **Bladeren button:** Native OS folder picker opens; selecting a folder updates the field
7. **Successful submit:** Saves settings, transitions to `MainLayout` placeholder without reloading the page
8. **Re-launch after save:** Wizard does NOT appear; `MainLayout` is shown directly
9. **Quit mid-wizard (before submit):** Re-launch shows wizard again (setup_complete not set)

## Notes

- **`zod` v4 import:** `zod` v4 changed some API. Use `import { z } from 'zod'` — the schema API (`z.object`, `z.string`, `z.boolean`) is unchanged. `zodResolver` from `@hookform/resolvers/zod` works with both v3 and v4.
- **Folder picker return type:** `open({ directory: true, multiple: false })` returns `string | null` in plugin-dialog v2 (not an array). The cast `selected as string | null` handles this. If it returns `null` (user cancelled), no update is made.
- **`setup_complete` written last (D-10 atomic save):** If the app crashes after saving `bedrijfsnaam` but before `setup_complete`, the wizard re-shows on next launch and the user re-enters their data. This is correct — partial saves are not committed.
- **No multi-step flow (D-02):** All four fields are on one `<Card>` with one submit button. Do not split into tabs, steps, or pages.
- **P4 replaces `MainLayout`:** The placeholder `MainLayout` in `App.tsx` will be replaced in P4 with the real navigation layout. No routing is set up yet in P3.
