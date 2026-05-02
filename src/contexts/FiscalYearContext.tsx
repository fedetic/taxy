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
