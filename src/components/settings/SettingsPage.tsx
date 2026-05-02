// src/components/settings/SettingsPage.tsx
//
// D-09: Settings screen with bedrijfsnaam, BTW-nummer, KOR flag, backup folder,
//        "Nu backup maken" button, and version footer.
// D-10: Reads/writes the SQLite settings table via useSettings hook.
//
// Uses plain HTML + Tailwind (no shadcn/ui — not installed in Phase 1).
// Toast feedback via inline state (no sonner dependency).

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { open } from '@tauri-apps/plugin-dialog'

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
    .refine(
      (val) => !val || /^NL[0-9]{9}B[0-9]{2}$/.test(val),
      'Ongeldig BTW-nummer. Verwacht formaat: NL123456789B01'
    ),

  korEnabled: z.boolean(),

  backupFolder: z.string().min(1, 'Kies een back-upmap'),
})

type SettingsFormValues = z.infer<typeof settingsSchema>

// ─── Simple inline toast (no sonner / shadcn needed) ─────────────────────────

interface ToastState {
  message: string
  type: 'success' | 'error'
}

// ─── Component ────────────────────────────────────────────────────────────────

export function SettingsPage() {
  const { settings, isLoading, save } = useSettings()
  const [isBackingUp, setIsBackingUp] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)

  function showToast(message: string, type: 'success' | 'error') {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3000)
  }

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
      showToast('Instellingen opgeslagen', 'success')
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Opslaan mislukt. Probeer opnieuw.',
        'error'
      )
    }
  }

  async function handleBackupNow() {
    setIsBackingUp(true)
    try {
      // Save dirty form state first so backup uses the latest backup folder
      if (form.formState.isDirty) {
        const values = form.getValues()
        const valid = await form.trigger()
        if (valid) {
          await save(values as SettingsValues)
        }
      }

      const backupFolder = form.getValues('backupFolder')
      if (!backupFolder) {
        showToast('Kies eerst een back-upmap voordat u een back-up maakt.', 'error')
        return
      }

      await runManualBackup(backupFolder)
      showToast('Back-up aangemaakt in ' + backupFolder, 'success')
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Back-up mislukt. Probeer opnieuw.',
        'error'
      )
    } finally {
      setIsBackingUp(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-gray-500 text-sm">Instellingen laden…</p>
      </div>
    )
  }

  const { formState: { errors } } = form

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">

      {/* Inline toast notification */}
      {toast && (
        <div
          className={`fixed bottom-4 right-4 px-4 py-2 rounded shadow text-white text-sm z-50 ${
            toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Instellingen</h1>
        <p className="text-gray-500 text-sm mt-1">
          Beheer uw bedrijfsgegevens en back-upinstellingen.
        </p>
      </div>

      <hr className="border-gray-200" />

      {/* Settings form */}
      <div className="bg-white border border-gray-200 rounded-lg shadow-sm">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-base font-semibold">Bedrijfsgegevens</h2>
          <p className="text-gray-500 text-sm mt-0.5">Uw bedrijfsnaam en fiscale gegevens.</p>
        </div>

        <div className="px-6 py-5">
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

            {/* Bedrijfsnaam */}
            <div className="space-y-1">
              <label htmlFor="bedrijfsnaam" className="block text-sm font-medium text-gray-700">
                Bedrijfsnaam <span className="text-red-500">*</span>
              </label>
              <input
                id="bedrijfsnaam"
                type="text"
                {...form.register('bedrijfsnaam')}
                className="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              {errors.bedrijfsnaam && (
                <p className="text-red-500 text-xs mt-1">{errors.bedrijfsnaam.message}</p>
              )}
            </div>

            {/* BTW-nummer */}
            <div className="space-y-1">
              <label htmlFor="btwNummer" className="block text-sm font-medium text-gray-700">
                BTW-nummer
              </label>
              <input
                id="btwNummer"
                type="text"
                placeholder="NL123456789B01"
                {...form.register('btwNummer')}
                className="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <p className="text-gray-500 text-xs">Optioneel. Formaat: NL + 9 cijfers + B + 2 cijfers.</p>
              {errors.btwNummer && (
                <p className="text-red-500 text-xs">{errors.btwNummer.message}</p>
              )}
            </div>

            {/* KOR */}
            <div className="flex items-start space-x-3 rounded-md border border-gray-200 p-4">
              <input
                id="korEnabled"
                type="checkbox"
                {...form.register('korEnabled')}
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <div className="space-y-1">
                <label htmlFor="korEnabled" className="block text-sm font-medium text-gray-700">
                  KOR (Kleineondernemersregeling)
                </label>
                <p className="text-gray-500 text-xs">
                  Vink aan als u gebruik maakt van de KOR (omzet &lt; €20.000/jaar).
                </p>
              </div>
            </div>

            <hr className="border-gray-200" />

            {/* Back-up sectie */}
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-medium text-gray-700">Back-upinstellingen</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Automatische back-ups worden aangemaakt bij elke start van Taxy. De laatste 10 worden bewaard.
                </p>
              </div>

              {/* Back-upmap */}
              <div className="space-y-1">
                <label htmlFor="backupFolder" className="block text-sm font-medium text-gray-700">
                  Back-upmap <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="backupFolder"
                    type="text"
                    readOnly
                    {...form.register('backupFolder')}
                    className="block flex-1 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm shadow-sm cursor-default"
                  />
                  <button
                    type="button"
                    onClick={handlePickFolder}
                    className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    Bladeren…
                  </button>
                </div>
                {errors.backupFolder && (
                  <p className="text-red-500 text-xs mt-1">{errors.backupFolder.message}</p>
                )}
              </div>

              {/* Nu backup maken */}
              <button
                type="button"
                onClick={handleBackupNow}
                disabled={isBackingUp}
                className="w-full rounded-md border border-gray-300 bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {isBackingUp ? 'Back-up maken…' : 'Nu backup maken'}
              </button>
            </div>

            {/* Opslaan */}
            <button
              type="submit"
              className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              Opslaan
            </button>

          </form>
        </div>
      </div>

      {/* Version footer */}
      <p className="text-center text-xs text-gray-400 pb-4">
        Taxy v0.1.0
      </p>

    </div>
  )
}
