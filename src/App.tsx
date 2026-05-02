// src/App.tsx
// Root component: gates the main layout behind the first-launch setup wizard.
import { SetupWizard } from './components/wizard/SetupWizard';
import { useSetupStatus } from './hooks/useSetupStatus';

function MainLayout() {
  return (
    <div className="p-8">
      <h1 className="text-2xl font-semibold">Taxy</h1>
      <p className="text-gray-500 mt-2">Boekhouding — Fase 2 volgt.</p>
    </div>
  );
}

export default function App() {
  const { isSetupComplete, setIsSetupComplete } = useSetupStatus();

  // Still reading the DB — show a neutral loading state
  if (isSetupComplete === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <span className="text-gray-400 text-sm">Laden...</span>
      </div>
    );
  }

  // First launch — show the setup wizard
  if (!isSetupComplete) {
    return (
      <SetupWizard onComplete={() => setIsSetupComplete(true)} />
    );
  }

  // Setup already done — show the main app
  return <MainLayout />;
}
