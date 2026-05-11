// src/components/layout/AppShell.tsx
// Main application shell with sidebar navigation.
// Phase 2: adds Rekeningen + Dagboek nav items and fiscal year selector (D-09).

import { NavLink, Outlet } from 'react-router-dom'
import { useFiscalYear } from '@/contexts/FiscalYearContext'
import { createFiscalYear } from '@/lib/fiscalYears'

interface NavItem {
  label: string
  to: string
}

const navItems: NavItem[] = [
  { label: 'Mutaties',     to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },
  { label: 'BTW Aangifte', to: '/btw-aangifte' },
  { label: 'Afstemming',   to: '/afstemming' },
  { label: 'Instellingen', to: '/instellingen' },
  { label: 'Importeer',    to: '/import' },
]

export function AppShell() {
  const { fiscalYears, activeFiscalYear, setActiveFiscalYear, reloadFiscalYears } = useFiscalYear()

  async function handleAddYear() {
    const nextYear = (activeFiscalYear?.year ?? new Date().getFullYear()) + 1
    const label = `${nextYear}`
    const confirmed = window.confirm(`Boekjaar ${label} aanmaken?`)
    if (!confirmed) return
    try {
      await createFiscalYear(nextYear)
      await reloadFiscalYears()
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Boekjaar aanmaken mislukt.')
    }
  }

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">

      {/* Sidebar */}
      <aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col print:hidden">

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
              const selected = fiscalYears.find(fy => fy.id === Number(e.target.value))
              if (selected) setActiveFiscalYear(selected)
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
  )
}

