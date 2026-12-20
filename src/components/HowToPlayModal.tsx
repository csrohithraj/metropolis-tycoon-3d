import React from 'react';
import { HelpCircle, Keyboard, Mouse, Sparkles, X } from 'lucide-react';
import { useGame } from '../app/GameContext';

export const HowToPlayModal: React.FC = () => {
  const { state, dispatch } = useGame();
  if (!state.helpOpen) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={() => dispatch({ type: 'TOGGLE_HELP', open: false })}
    >
      <div className="modal-card modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <HelpCircle size={20} color="#38bdf8" />
            <h3>How to Play</h3>
          </div>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_HELP', open: false })}
            aria-label="Close help"
          >
            <X size={18} />
          </button>
        </div>

        <div className="help-sections">
          <div className="help-block">
            <h4>
              <Mouse size={15} /> Mouse & Camera Controls
            </h4>
            <ul>
              <li>
                <strong>Left-Click (Build Mode):</strong> Place selected road or building on a green tile.
              </li>
              <li>
                <strong>Left-Click (Select Mode):</strong> Inspect a placed building or drag to orbit camera.
              </li>
              <li>
                <strong>Right-Drag:</strong> Orbit camera in Build Mode (or pan in Select Mode).
              </li>
              <li>
                <strong>Middle-Drag / WASD / Arrow Keys:</strong> Pan across the city island.
              </li>
              <li>
                <strong>Scroll Wheel:</strong> Zoom in and out smoothly.
              </li>
            </ul>
          </div>

          <div className="help-block">
            <h4>
              <Keyboard size={15} /> Keyboard Shortcuts
            </h4>
            <div className="shortcut-grid">
              <span><kbd>R</kbd> Rotate building</span>
              <span><kbd>B</kbd> Bulldoze tool</span>
              <span><kbd>V</kbd> Select / Inspect</span>
              <span><kbd>G</kbd> Toggle grid</span>
              <span><kbd>Space</kbd> Pause / Resume</span>
              <span><kbd>1 / 2 / 3</kbd> Speed 1x / 2x / 4x</span>
              <span><kbd>C</kbd> Reset camera</span>
              <span><kbd>Ctrl+S</kbd> Save city</span>
              <span><kbd>Esc</kbd> Cancel / Menu</span>
            </div>
          </div>

          <div className="help-block">
            <h4>
              <Sparkles size={15} /> Mayor&apos;s Strategy Tips
            </h4>
            <ul>
              <li>Start with a road spine. Buildings next to roads operate at <strong>100% efficiency</strong>.</li>
              <li>Keep <strong>industrial buildings</strong> slightly away from homes to limit pollution.</li>
              <li>Place <strong>parks, plazas, clinics, and fire stations</strong> near homes to boost happiness and taxes.</li>
              <li>Each <strong>day ticks every 5 seconds</strong> at 1x speed. Balance upkeep costs with steady revenue.</li>
              <li>Hit milestones to unlock <strong>5 city stages</strong> and earn bonus treasury grants!</li>
            </ul>
          </div>
        </div>

        <div className="modal-actions">
          <button
            className="btn btn-primary"
            onClick={() => dispatch({ type: 'TOGGLE_HELP', open: false })}
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
