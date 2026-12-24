import React, { useEffect, useState } from 'react';
import { GameProvider, useGame } from './app/GameContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { getInterfaceVisibility, shouldToggleInterface } from './app/interfaceVisibility';
import { CityScene } from './game3d/CityScene';
import { MainMenu } from './components/MainMenu';
import { NewGameModal } from './components/NewGameModal';
import { TopHud } from './components/TopHud';
import { BuildPalette } from './components/BuildPalette';
import { BuildingInspector } from './components/BuildingInspector';
import { ManagementDashboard } from './components/ManagementDashboard';
import { TutorialOverlay } from './components/TutorialOverlay';
import { PauseMenu } from './components/PauseMenu';
import { SettingsModal } from './components/SettingsModal';
import { HowToPlayModal } from './components/HowToPlayModal';
import { CreditsModal } from './components/CreditsModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Notifications } from './components/Notifications';
import { Minimize2 } from 'lucide-react';

const GameShell: React.FC = () => {
  const { state, startNewGame } = useGame();
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const interfaceVisibility = getInterfaceVisibility(state.screen, uiHidden);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (!shouldToggleInterface(state.screen, event.key, event.repeat, target)) return;
      setUiHidden((hidden) => !hidden);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.screen]);

  return (
    <div className={`app-root${uiHidden ? ' ui-hidden' : ''}`}>
      <CityScene />

      {state.screen === 'menu' && <MainMenu />}

      {interfaceVisibility.showGameControls && (
        <>
          <TopHud onToggleImmersive={() => setUiHidden(true)} />
          <TutorialOverlay />
          <BuildingInspector />
          <BuildPalette />
        </>
      )}

      {interfaceVisibility.showGlobalOverlays && (
        <>
          <Notifications />
          <NewGameModal />
          <ManagementDashboard />
          <PauseMenu onRequestRestart={() => setConfirmRestartOpen(true)} />
          <SettingsModal />
          <HowToPlayModal />
          <CreditsModal />
          <ConfirmDialog
            open={confirmRestartOpen}
            title="Restart City?"
            message="All placed buildings, zones, and progress in this session will reset. Are you sure you want to restart?"
            confirmLabel="Restart City"
            danger
            onConfirm={() => {
              setConfirmRestartOpen(false);
              startNewGame({ mode: state.mode, mapId: state.mapId, scenarioId: state.scenarioId, cityName: state.cityName });
            }}
            onCancel={() => setConfirmRestartOpen(false)}
          />
        </>
      )}

      {interfaceVisibility.showRestoreButton && (
        <button
          className="immersive-restore"
          onClick={() => setUiHidden(false)}
          title="Show interface (U)"
          aria-label="Show interface"
          aria-keyshortcuts="U"
        >
          <Minimize2 size={16} />
          <span>Show UI</span>
        </button>
      )}
    </div>
  );
};

export function App() {
  return (
    <ErrorBoundary>
      <GameProvider>
        <GameShell />
      </GameProvider>
    </ErrorBoundary>
  );
}

export default App;
