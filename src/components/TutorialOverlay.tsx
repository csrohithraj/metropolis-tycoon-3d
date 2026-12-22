import React from 'react';
import { CheckCircle2, Compass, X } from 'lucide-react';
import { useGame } from '../app/GameContext';

export const TutorialOverlay: React.FC = () => {
  const { state, dispatch } = useGame();
  if (state.screen !== 'playing' || state.mode !== 'career' || state.tutorialDismissed) {
    return null;
  }

  const steps = [
    {
      done: state.metrics.totalRoads >= 4,
      text: 'Drag a road in the Roads tab to start your street grid.',
    },
    {
      done: state.plots.some((p) => p.zone !== 'none') || state.metrics.housingCapacity > 0,
      text: 'Zone street-aligned plots or place individual houses & shops.',
    },
    {
      done: state.metrics.utilities.powerProduced > 0 && state.metrics.utilities.waterProduced > 0,
      text: 'Add a Wind Turbine and Water Tower in the Utilities tab.',
    },
  ];

  const allDone = steps.every((s) => s.done);
  if (allDone) return null;

  return (
    <div className="tutorial-card">
      <div className="tutorial-head">
        <span className="tutorial-title">
          <Compass size={14} color="#38bdf8" /> Mayor&apos;s Quick Start
        </span>
        <button
          className="toast-close"
          onClick={() => dispatch({ type: 'DISMISS_TUTORIAL' })}
          title="Skip tutorial"
        >
          <X size={14} />
        </button>
      </div>
      <div className="tutorial-steps">
        {steps.map((s, i) => (
          <div key={i} className={`tut-row ${s.done ? 'done' : ''}`}>
            <CheckCircle2 size={13} color={s.done ? '#22c55e' : '#64748b'} />
            <span>{s.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
