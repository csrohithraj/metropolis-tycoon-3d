import React, { useState } from 'react';
import { GameProvider, useGame } from './app/GameContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CityScene } from './game3d/CityScene';
import { MainMenu } from './components/MainMenu';
import { TopHud } from './components/TopHud';
import { BuildPalette } from './components/BuildPalette';
import { BuildingInspector } from './components/BuildingInspector';
import { StageProgressModal } from './components/StageProgressBar';
import { PauseMenu } from './components/PauseMenu';
import { SettingsModal } from './components/SettingsModal';
import { HowToPlayModal } from './components/HowToPlayModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Notifications } from './components/Notifications';

const GameShell: React.FC = () => {
  const { state, startNewGame, resetAndDeleteSave } = useGame();
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);

  const handleRequestNewGame = () => {
    if (state.hasSave) {
      setConfirmNewOpen(true);
    } else {
      startNewGame();
    }
  };

  return (
    <div className="app-root">
      <CityScene />

      {state.screen === 'menu' && <MainMenu onRequestNewGame={handleRequestNewGame} />}

      {state.screen === 'playing' && (
        <>
          <TopHud />
          <BuildingInspector />
          <BuildPalette />
        </>
      )}

      <Notifications />
      <StageProgressModal />
      <PauseMenu onRequestRestart={() => setConfirmRestartOpen(true)} />
      <SettingsModal />
      <HowToPlayModal />

      <ConfirmDialog
        open={confirmNewOpen}
        title="Start New City?"
        message="Starting a new city will reset your current session and replace your existing saved game once saved. Do you want to continue?"
        confirmLabel="Start New Game"
        danger
        onConfirm={() => {
          setConfirmNewOpen(false);
          resetAndDeleteSave();
        }}
        onCancel={() => setConfirmNewOpen(false)}
      />

      <ConfirmDialog
        open={confirmRestartOpen}
        title="Restart City?"
        message="All placed buildings and progress in this city will be cleared and you will restart with $50,000. Are you sure?"
        confirmLabel="Restart City"
        danger
        onConfirm={() => {
          setConfirmRestartOpen(false);
          startNewGame();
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
