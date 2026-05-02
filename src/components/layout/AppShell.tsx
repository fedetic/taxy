// src/components/layout/AppShell.tsx
//
// Main application shell with sidebar navigation.
// Phase 1: one nav item (Instellingen).
// Later phases: add entries to navItems array.
//
// Uses plain HTML + Tailwind (no shadcn/ui — not installed in Phase 1).

import { NavLink, Outlet } from 'react-router-dom'

interface NavItem {
  label: string
  to: string
}

const navItems: NavItem[] = [
  { label: 'Instellingen', to: '/instellingen' },
]

export function AppShell() {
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
