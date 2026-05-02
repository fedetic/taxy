// src/App.tsx
// Root component: wizard gate → main app with HashRouter routing.
// Uses HashRouter (no server, Tauri webview) rather than BrowserRouter.
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'

import { useSetupStatus } from './hooks/useSetupStatus'
import { SetupWizard } from './components/wizard/SetupWizard'
import { AppShell } from './components/layout/AppShell'
import { SettingsPage } from './components/settings/SettingsPage'

function SplashScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <span className="text-gray-400 text-sm">Laden...</span>
    </div>
  )
}

export default function App() {
  const { isSetupComplete, setIsSetupComplete } = useSetupStatus()

  // Still reading the DB — show a neutral loading state
  if (isSetupComplete === null) {
    return <SplashScreen />
  }

  // First launch — show the setup wizard
  if (!isSetupComplete) {
    return (
      <SetupWizard onComplete={() => setIsSetupComplete(true)} />
    )
  }

  // Setup already done — show the main app with routing
  return (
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
  )
}

