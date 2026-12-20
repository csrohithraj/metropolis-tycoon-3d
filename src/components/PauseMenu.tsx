import React from 'react';
import { FolderOpen, HelpCircle, Home, Play, RotateCcw, Save, Settings, X } from 'lucide-react';
import { useGame } from '../app/GameContext';

interface PauseMenuProps {
  onRequestRestart: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({ onRequestRestart }) => {
  const { state, dispatch, saveGame, loadGame } = useGame();
  if (!state.pausedMenuOpen) return null;

  const savedLabel = state.lastSavedAt
    ? `Last saved: ${new Date(state.lastSavedAt).toLocaleTimeString()}`
    : 'Not saved yet';

  return (
    <div
      className="modal-backdrop"
      onClick={() => dispatch({ type: 'TOGGLE_PAUSE_MENU', open: false })}
    >
      <div className="modal-card modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Game Menu</h3>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_PAUSE_MENU', open: false })}
            aria-label="Resume game"
          >
            <X size={18} />
          </button>
        </div>

        <p className="save-status-line">{savedLabel}</p>

        <div className="pause-stack">
          <button
            className="btn btn-primary"
            onClick={() => dispatch({ type: 'TOGGLE_PAUSE_MENU', open: false })}
          >
            <Play size={16} /> Resume Game
          </button>
          <button className="btn btn-secondary" onClick={() => saveGame(false)}>
            <Save size={16} /> Save City
          </button>
          <button
            className="btn btn-secondary"
            disabled={!state.hasSave}
            onClick={() => loadGame()}
          >
            <FolderOpen size={16} /> Load Saved City
          </button>
          <button
            className="btn btn-glass"
            onClick={() => dispatch({ type: 'TOGGLE_SETTINGS', open: true })}
          >
            <Settings size={16} /> Settings
          </button>
          <button
            className="btn btn-glass"
            onClick={() => dispatch({ type: 'TOGGLE_HELP', open: true })}
          >
            <HelpCircle size={16} /> How to Play
          </button>
          <button className="btn btn-danger" onClick={onRequestRestart}>
            <RotateCcw size={16} /> Restart City
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => dispatch({ type: 'RETURN_TO_MENU' })}
          >
            <Home size={16} /> Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
