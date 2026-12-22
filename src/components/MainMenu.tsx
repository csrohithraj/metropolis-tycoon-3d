import React from 'react';
import {
  Award,
  Building2,
  Compass,
  HelpCircle,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useGame } from '../app/GameContext';
import { gameAudio } from '../systems/audio';

export const MainMenu: React.FC = () => {
  const { state, dispatch, continueGame, startNewGame } = useGame();

  return (
    <div className="menu-overlay">
      <div className="menu-vignette" />
      <div className="menu-panel">
        <div className="menu-badge">
          <Building2 size={14} />
          <span>Modern 3D City Simulator</span>
        </div>

        <h1 className="menu-title">
          METROPOLIS
          <span className="menu-title-accent">TYCOON 3D</span>
        </h1>

        <p className="menu-subtitle">
          Shape a living coastal metropolis across an open 96×96 world — draw freeform straight &amp;
          curved roads, place individual building footprints, zone street-aligned plots, manage
          real traffic &amp; utilities, and grow from settlement to megalopolis.
        </p>

        <div className="menu-buttons">
          <button
            className="btn btn-primary btn-lg"
            onClick={() => {
              gameAudio.playClick();
              dispatch({ type: 'TOGGLE_NEW_GAME_MODAL', open: true });
            }}
          >
            <Play size={18} />
            New City
          </button>

          <button
            className={`btn btn-lg ${state.hasSave ? 'btn-secondary' : 'btn-disabled'}`}
            disabled={!state.hasSave}
            onClick={() => continueGame()}
          >
            <RotateCcw size={18} />
            {state.hasSave ? 'Continue City' : 'Continue (No Save Yet)'}
          </button>

          <div className="menu-mode-grid">
            <button
              className="btn btn-glass btn-sm"
              onClick={() => startNewGame({ mode: 'career', mapId: 'harbor_bay', cityName: 'Harborview' })}
            >
              <Compass size={15} />
              Career
            </button>
            <button
              className="btn btn-glass btn-sm"
              onClick={() =>
                startNewGame({
                  mode: 'sandbox',
                  mapId: 'harbor_bay',
                  cityName: 'Creative Bay',
                  sandboxOptions: {
                    startingMoney: 500000,
                    unlimitedMoney: true,
                    unlockAllBuildings: true,
                    unlockAllSectors: true,
                  },
                })
              }
            >
              <Wrench size={15} />
              Sandbox
            </button>
            <button
              className="btn btn-glass btn-sm"
              onClick={() => {
                gameAudio.playClick();
                dispatch({ type: 'TOGGLE_NEW_GAME_MODAL', open: true });
              }}
            >
              <Sparkles size={15} />
              Scenarios
            </button>
          </div>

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

          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              gameAudio.playClick();
              dispatch({ type: 'TOGGLE_CREDITS', open: true });
            }}
          >
            <Award size={14} />
            Credits &amp; About
          </button>
        </div>

        <div className="menu-footer">
          <span>3 Maps</span>
          <span>•</span>
          <span>48×48 World</span>
          <span>•</span>
          <span>50+ Buildings</span>
          <span>•</span>
          <span>Dynamic Weather</span>
        </div>
      </div>
    </div>
  );
};
