import './index.css'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { runLaunchBackup } from './lib/backup'
import { getSetting } from './lib/settings'
import { ensureCurrentFiscalYear } from './lib/fiscalYears'

// Run a non-fatal backup on launch (only when setup is complete) then mount the app.
async function startApp() {
  try {
    const setupComplete = await getSetting('setup_complete');
    if (setupComplete === '1') {
      await runLaunchBackup();
      // D-09: Seed current calendar year if none exists.
      // Must run after backup so DB is open and migrations have run.
      await ensureCurrentFiscalYear();
    }
  } catch {
    // Startup errors are non-fatal — app still launches.
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}

startApp()
