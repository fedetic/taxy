// src/App.tsx
// Root component: wizard gate → main app with HashRouter routing.
// Uses HashRouter (no server, Tauri webview) rather than BrowserRouter.
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'

import { useSetupStatus } from './hooks/useSetupStatus'
import { SetupWizard } from './components/wizard/SetupWizard'
import { AppShell } from './components/layout/AppShell'
import { SettingsPage } from './components/settings/SettingsPage'
import { AccountsPage } from './components/accounts/AccountsPage'
import { JournalPage } from './components/journal/JournalPage'
import { GrootboekPage } from './components/grootboek/GrootboekPage'
import { FacturenPage } from './components/facturen/FacturenPage'
import { RapportenPage } from './components/rapporten/RapportenPage'
import { BtwPage } from './components/btw/BtwPage'
import { ImportPage } from './components/import/ImportPage'
import { AfstemmingPage } from './components/afstemming/AfstemmingPage'
import { FiscalYearProvider } from './contexts/FiscalYearContext'
import { ensureCurrentFiscalYear } from './lib/fiscalYears'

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
      <SetupWizard onComplete={async () => {
        // D-09/Warning 3: seed fiscal year after first-run wizard completes
        await ensureCurrentFiscalYear();
        setIsSetupComplete(true);
      }} />
    )
  }

  // Setup already done — show the main app with routing
  return (
    <FiscalYearProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<AppShell />}>
            <Route index element={<Navigate to="/journal" replace />} />
            <Route path="journal"                element={<JournalPage />} />
            <Route path="accounts"               element={<AccountsPage />} />
            <Route path="grootboek/:accountId"   element={<GrootboekPage />} />
            <Route path="facturen"               element={<FacturenPage />} />
            <Route path="rapporten"              element={<RapportenPage />} />
            <Route path="btw-aangifte"           element={<BtwPage />} />
            <Route path="afstemming"             element={<AfstemmingPage />} />
            <Route path="instellingen"           element={<SettingsPage />} />
            <Route path="import"                 element={<ImportPage />} />
          </Route>
        </Routes>
      </HashRouter>
    </FiscalYearProvider>
  )
}

