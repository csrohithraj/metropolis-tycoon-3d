import React from 'react';
import { FolderOpen, HelpCircle, Home, Play, RotateCcw, Save, Settings, Trash2, X } from 'lucide-react';
import { useGame } from '../app/GameContext';

interface PauseMenuProps {
  onRequestRestart: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({ onRequestRestart }) => {
  const { state, dispatch, saveGame, loadGame, getSaveSlots, deleteSlot } = useGame();
  if (!state.pausedMenuOpen) return null;

  const slots = getSaveSlots();

  return (
    <div className="modal-backdrop" onClick={() => dispatch({ type: 'TOGGLE_PAUSE_MENU', open: false })}>
      <div className="modal-card modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Game Menu — {state.cityName}</h3>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_PAUSE_MENU', open: false })}
            aria-label="Resume game"
          >
            <X size={18} />
          </button>
        </div>

        <div className="slots-list">
          {slots.map((s) => (
            <div key={s.slot} className={`slot-row ${state.activeSlot === s.slot ? 'active' : ''}`}>
              <div className="slot-info">
                <strong>Slot {s.slot + 1} {s.exists ? `— ${s.cityName}` : '— Empty'}</strong>
                {s.exists && (
                  <span>
                    Day {s.day} • Pop {s.population} • Lv{s.stage} • ${s.money?.toLocaleString()}
                  </span>
                )}
              </div>
              <div className="slot-btns">
                <button className="btn btn-primary btn-sm" onClick={() => saveGame(false, s.slot)}>
                  <Save size={13} /> Save
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={!s.exists}
                  onClick={() => loadGame(s.slot)}
                >
                  <FolderOpen size={13} /> Load
                </button>
                {s.exists && (
                  <button className="icon-btn" onClick={() => deleteSlot(s.slot)} title="Delete slot">
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="pause-grid">
          <button
            className="btn btn-primary"
            onClick={() => dispatch({ type: 'TOGGLE_PAUSE_MENU', open: false })}
          >
            <Play size={16} /> Resume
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
