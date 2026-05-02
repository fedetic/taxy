import './index.css'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { runLaunchBackup } from './lib/backup'
import { getSetting } from './lib/settings'

// Run a non-fatal backup on launch (only when setup is complete) then mount the app.
async function startApp() {
  try {
    const setupComplete = await getSetting('setup_complete');
    if (setupComplete === '1') {
      await runLaunchBackup();
    }
  } catch {
    // Startup backup errors are non-fatal — log already happens inside runLaunchBackup
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}

startApp()
