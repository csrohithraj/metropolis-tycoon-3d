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
              <li><strong>Roads:</strong> Click a start point, then an end point. Choose Curve for a third bend-point click; right-click or Esc cancels a pending road.</li>
              <li><strong>Zoning:</strong> Click or drag across roadside plots. Choose the zone type first; use De-zone to remove a zone.</li>
              <li><strong>Districts:</strong> Drag a rectangle to assign cells to the selected district.</li>
              <li><strong>Orbit:</strong> Right-drag while using construction tools; left-drag in Select mode. Middle-drag pans in either mode.</li>
              <li><strong>Explore:</strong> Scroll to zoom; use WASD or arrow keys to pan. Click empty ground in Select mode to clear selection.</li>
              <li><strong>Placement:</strong> Follow the colored preview and cost/validity hint before placing; red previews explain why placement is blocked.</li>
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
            <h4><Sparkles size={15} /> Your first neighborhood</h4>
            <ul>
              <li>Draw a short street, then zone a few roadside plots as <strong>Residential</strong>.</li>
              <li>Add a <strong>Wind Turbine</strong> and <strong>Water Tower</strong> or pump; homes need both utilities to develop.</li>
              <li>Keep the simulation running. Residents arrive when housing, jobs, road access, and services support growth.</li>
              <li>Watch the <strong>R / C / I / O demand bars</strong> in the top HUD to balance housing and jobs.</li>
              <li>Check <strong>Management → Economy</strong> before expanding; roads and services have ongoing costs.</li>
              <li>Keep industry away from homes, and add parks or services as your neighborhoods grow.</li>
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
