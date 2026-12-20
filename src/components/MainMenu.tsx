import React from 'react';
import { Building2, HelpCircle, Play, RotateCcw, Settings } from 'lucide-react';
import { useGame } from '../app/GameContext';
import { gameAudio } from '../systems/audio';

interface MainMenuProps {
  onRequestNewGame: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({ onRequestNewGame }) => {
  const { state, dispatch, continueGame } = useGame();

  return (
    <div className="menu-overlay">
      <div className="menu-vignette" />
      <div className="menu-panel">
        <div className="menu-badge">
          <Building2 size={14} />
          <span>3D City-Building Simulation</span>
        </div>

        <h1 className="menu-title">
          METROPOLIS
          <span className="menu-title-accent">TYCOON 3D</span>
        </h1>

        <p className="menu-subtitle">
          Design roads, zone thriving neighborhoods, balance your budget, and grow a peaceful island
          settlement into a glittering skyline.
        </p>

        <div className="menu-buttons">
          <button className="btn btn-primary btn-lg" onClick={onRequestNewGame}>
            <Play size={18} />
            New Game
          </button>

          <button
            className={`btn btn-lg ${state.hasSave ? 'btn-secondary' : 'btn-disabled'}`}
            disabled={!state.hasSave}
            onClick={() => continueGame()}
          >
            <RotateCcw size={18} />
            {state.hasSave ? 'Continue City' : 'Continue (No Save)'}
          </button>

          <div className="menu-row-buttons">
            <button
              className="btn btn-glass"
              onClick={() => {
                gameAudio.playClick();
                dispatch({ type: 'TOGGLE_SETTINGS', open: true });
              }}
            >
              <Settings size={16} />
              Settings
            </button>
            <button
              className="btn btn-glass"
              onClick={() => {
                gameAudio.playClick();
                dispatch({ type: 'TOGGLE_HELP', open: true });
              }}
            >
              <HelpCircle size={16} />
              How to Play
            </button>
          </div>
        </div>

        <div className="menu-footer">
          <span>Starting Treasury: $50,000</span>
          <span>•</span>
          <span>5 City Stages</span>
          <span>•</span>
          <span>Local Auto-Save</span>
        </div>
      </div>
    </div>
  );
};
