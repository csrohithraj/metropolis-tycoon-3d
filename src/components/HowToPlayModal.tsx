import React from 'react';
import { HelpCircle, Keyboard, Mouse, Sparkles, X } from 'lucide-react';
import { useGame } from '../app/GameContext';

export const HowToPlayModal: React.FC = () => {
  const { state, dispatch } = useGame();
  if (!state.helpOpen) return null;

  return (
    <div className="modal-backdrop" onClick={() => dispatch({ type: 'TOGGLE_HELP', open: false })}>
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
            <h4><Mouse size={15} /> Construction &amp; Camera</h4>
            <ul>
              <li><strong>Click &amp; Drag (Roads / Rail):</strong> Draws crisp L-shaped roads and automatically forms bridges over water!</li>
              <li><strong>Click &amp; Drag (Zoning / Districts):</strong> Paints rectangular zones or district boundaries.</li>
              <li><strong>Right-Drag (Build Mode) / Left-Drag (Select Mode):</strong> Smoothly orbit the 3D camera.</li>
              <li><strong>Middle-Drag / WASD / Arrow Keys:</strong> Pan across the 48×48 world.</li>
              <li><strong>Scroll Wheel:</strong> Zoom from aerial overview down to street level.</li>
            </ul>
          </div>

          <div className="help-block">
            <h4><Keyboard size={15} /> Keyboard Shortcuts</h4>
            <div className="shortcut-grid">
              <span><kbd>R</kbd> Rotate</span>
              <span><kbd>V</kbd> Select</span>
              <span><kbd>B</kbd> Bulldoze</span>
              <span><kbd>M</kbd> Management</span>
              <span><kbd>T</kbd> Traffic Map</span>
              <span><kbd>G</kbd> Grid</span>
              <span><kbd>Space</kbd> Pause</span>
              <span><kbd>1/2/3</kbd> Speed 1x/2x/4x</span>
              <span><kbd>C</kbd> Reset Cam</span>
              <span><kbd>Ctrl+S</kbd> Save</span>
              <span><kbd>Esc</kbd> Cancel/Menu</span>
            </div>
          </div>

          <div className="help-block">
            <h4><Sparkles size={15} /> City Growth Tips</h4>
            <ul>
              <li>Connect <strong>Power</strong> (Wind/Solar/Plant) and <strong>Water</strong> early so zoned buildings grow smoothly.</li>
              <li>Watch the <strong>R / C / I / O demand bars</strong> in the top HUD to balance housing and jobs.</li>
              <li>Keep <strong>heavy industry</strong> downwind and plant forests/parks near homes to lift land value.</li>
              <li>Upgrade roads to avenues/boulevards and add <strong>Bus, Metro &amp; Rail</strong> to stop congestion.</li>
              <li>Unlock additional land sectors in <strong>Management → Districts</strong> as your skyline expands!</li>
            </ul>
          </div>
        </div>

        <div className="modal-actions">
          <button className="btn btn-primary" onClick={() => dispatch({ type: 'TOGGLE_HELP', open: false })}>
            Let&apos;s Build
          </button>
        </div>
      </div>
    </div>
  );
};
