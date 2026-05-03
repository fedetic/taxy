// src/components/wizard/SetupWizard.tsx
// Single-screen first-launch setup form (D-01, D-02, D-03).
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { setSettings } from '../../lib/settings';

const schema = z.object({
  bedrijfsnaam: z.string().min(1, 'Bedrijfsnaam is verplicht'),
  btwNummer: z.string(),
  korEnabled: z.boolean(),
  backupFolder: z.string().min(1, 'Kies een back-upmap'),
});

type FormValues = z.infer<typeof schema>;

interface SetupWizardProps {
  onComplete: () => void;
}

export function SetupWizard({ onComplete }: SetupWizardProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      bedrijfsnaam: '',
      btwNummer: '',
      korEnabled: false,
      backupFolder: '',
    },
  });

  // D-03: Pre-fill backup folder with AppData path on mount.
  // get_app_data_dir is provided by P2 (backup plugin); falls back gracefully if absent.
  useEffect(() => {
    invoke<string>('get_app_data_dir')
      .then(dir => form.setValue('backupFolder', dir))
      .catch(() => {}); // non-fatal — user can type the path manually
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps

  async function handleBrowse() {
    try {
      const selected = await open({ directory: true, multiple: false });
      if (typeof selected === 'string') {
        form.setValue('backupFolder', selected, { shouldValidate: true });
      }
    } catch {
      // user cancelled or permission denied — no-op
    }
  }

  async function onSubmit(values: FormValues) {
    setIsSubmitting(true);
    try {
      await setSettings([
        ['bedrijfsnaam', values.bedrijfsnaam],
        ['btw_nummer', values.btwNummer],
        ['kor_enabled', values.korEnabled ? '1' : '0'],
        ['backup_folder', values.backupFolder],
        ['setup_complete', '1'],
      ]);
      await onComplete();
    } catch (err) {
      console.error('Setup failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      form.setError('root', { message: `Fout: ${msg}` });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white rounded-lg shadow-md p-8 w-full max-w-md">
        <h1 className="text-2xl font-semibold mb-2">Welkom bij Taxy</h1>
        <p className="text-gray-500 mb-6 text-sm">
          Stel je bedrijfsgegevens in om te beginnen.
        </p>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {/* Bedrijfsnaam */}
          <div>
            <label className="block text-sm font-medium mb-1">
              Bedrijfsnaam <span className="text-red-500">*</span>
            </label>
            <input
              {...form.register('bedrijfsnaam')}
              className="w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Jouw Bedrijf"
            />
            {form.formState.errors.bedrijfsnaam && (
              <p className="text-red-500 text-xs mt-1">
                {form.formState.errors.bedrijfsnaam.message}
              </p>
            )}
          </div>

          {/* BTW-nummer */}
          <div>
            <label className="block text-sm font-medium mb-1">BTW-nummer</label>
            <input
              {...form.register('btwNummer')}
              className="w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="NL000000000B01"
            />
          </div>

          {/* KOR-regeling */}
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="korEnabled"
              {...form.register('korEnabled')}
              className="h-4 w-4"
            />
            <label htmlFor="korEnabled" className="text-sm">
              KOR-regeling actief (omzet onder €20.000/jaar)
            </label>
          </div>

          {/* Back-upmap */}
          <div>
            <label className="block text-sm font-medium mb-1">
              Back-upmap <span className="text-red-500">*</span>
            </label>
            <div className="flex gap-2">
              <input
                {...form.register('backupFolder')}
                className="flex-1 border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Kies een map..."
              />
              <button
                type="button"
                onClick={handleBrowse}
                className="px-3 py-2 text-sm border rounded hover:bg-gray-50"
              >
                Bladeren
              </button>
            </div>
            {form.formState.errors.backupFolder && (
              <p className="text-red-500 text-xs mt-1">
                {form.formState.errors.backupFolder.message}
              </p>
            )}
          </div>

          {form.formState.errors.root && (
            <p className="text-red-500 text-sm text-center">
              {form.formState.errors.root.message}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-blue-600 text-white rounded py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50 mt-2"
          >
            {isSubmitting ? 'Opslaan...' : 'Beginnen'}
          </button>
        </form>
      </div>
    </div>
  );
}
