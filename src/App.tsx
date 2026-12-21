import React, { useState } from 'react';
import { GameProvider, useGame } from './app/GameContext';
import { ErrorBoundary } from './components/ErrorBoundary';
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

const GameShell: React.FC = () => {
  const { state, startNewGame } = useGame();
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);

  return (
    <div className="app-root">
      <CityScene />

      {state.screen === 'menu' && <MainMenu />}

      {state.screen === 'playing' && (
        <>
          <TopHud />
          <TutorialOverlay />
          <BuildingInspector />
          <BuildPalette />
        </>
      )}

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
