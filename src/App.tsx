import { AuthGate } from './components/AuthGate.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ParticleBackground } from './components/ParticleBackground.tsx';
import { Shell } from './components/Shell.tsx';
import { PlatformProvider, usePlatform } from './context/PlatformContext.tsx';
import { BotsPage } from './pages/BotsPage.tsx';
import { ChatPage } from './pages/ChatPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { DevCenterPage } from './pages/DevCenterPage.tsx';
import { MemoryPage } from './pages/MemoryPage.tsx';
import { ModelsPage } from './pages/ModelsPage.tsx';
import { ProjectsPage } from './pages/ProjectsPage.tsx';
import { ProspectsPage } from './pages/ProspectsPage.tsx';
import { ServersPage } from './pages/ServersPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { TasksPage } from './pages/TasksPage.tsx';

function PlatformRouter() {
  const { user, authReady, activePage, profile } = usePlatform();

  return (
    <>
      <ParticleBackground
        enabled={profile?.particlesEnabled ?? true}
        glowEnabled={profile?.glowEnabled ?? true}
      />

      {!authReady ? (
        <div className="relative z-10 min-h-dvh flex items-center justify-center text-sm text-slate-400">
          DJALIL AI...
        </div>
      ) : !user ? (
        <AuthGate />
      ) : (
        <Shell>
          {activePage === 'dashboard' && <DashboardPage />}
          {activePage === 'chat' && <ChatPage />}
          {activePage === 'projects' && <ProjectsPage />}
          {activePage === 'prospects' && <ProspectsPage />}
          {activePage === 'bots' && <BotsPage />}
          {activePage === 'models' && <ModelsPage />}
          {activePage === 'tasks' && <TasksPage />}
          {activePage === 'memory' && <MemoryPage />}
          {activePage === 'servers' && <ServersPage />}
          {activePage === 'devcenter' && <DevCenterPage />}
          {activePage === 'settings' && <SettingsPage />}
        </Shell>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PlatformProvider>
        <PlatformRouter />
      </PlatformProvider>
    </ErrorBoundary>
  );
}
