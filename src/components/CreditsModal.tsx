import React from 'react';
import { Award, X } from 'lucide-react';
import { useGame } from '../app/GameContext';

export const CreditsModal: React.FC = () => {
  const { state, dispatch } = useGame();
  if (!state.creditsOpen) return null;

  return (
    <div className="modal-backdrop" onClick={() => dispatch({ type: 'TOGGLE_CREDITS', open: false })}>
      <div className="modal-card modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <Award size={18} color="#fbbf24" />
            <h3>Credits &amp; About</h3>
          </div>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_CREDITS', open: false })}
            aria-label="Close credits"
          >
            <X size={18} />
          </button>
        </div>
        <p className="modal-body-text">
          <strong>Metropolis Tycoon 3D</strong> — An original open-source 3D city-building and management simulator created for modern browsers.
        </p>
        <p className="modal-body-text">
          Built with React 19, TypeScript, Vite, Three.js, React Three Fiber, Drei, Lucide Icons, and procedural Canvas/Web Audio synthesis. Zero paid APIs or proprietary third-party assets.
        </p>
        <div className="modal-actions">
          <button className="btn btn-primary" onClick={() => dispatch({ type: 'TOGGLE_CREDITS', open: false })}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
