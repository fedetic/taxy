// src/hooks/useSetupStatus.ts
// Reads the `setup_complete` setting from the settings table (D-10).
// Returns null while loading, false if not set up, true if setup is done.
import { useState, useEffect } from 'react';
import { getSetting } from '../lib/settings';

export function useSetupStatus() {
  const [isSetupComplete, setIsSetupComplete] = useState<boolean | null>(null);

  useEffect(() => {
    getSetting('setup_complete')
      .then(val => setIsSetupComplete(val === '1'))
      .catch(() => setIsSetupComplete(false));
  }, []);

  return { isSetupComplete, setIsSetupComplete };
}
