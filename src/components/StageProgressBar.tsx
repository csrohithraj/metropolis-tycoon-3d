import React from 'react';
import { CheckCircle2, Lock, Trophy, X } from 'lucide-react';
import { useGame } from '../app/GameContext';
import { STAGES } from '../data/stages';
import { evaluateStageProgress } from '../systems/progression';

export const StageProgressModal: React.FC = () => {
  const { state, dispatch } = useGame();
  if (!state.milestonesOpen) return null;

  const progress = evaluateStageProgress(
    state.currentStage,
    state.metrics,
    state.totalRevenue,
    state.money
  );

  const fmt = (val: number, format?: string) => {
    if (format === 'currency') return `$${val.toLocaleString()}`;
    if (format === 'percent') return `${val}%`;
    return val.toLocaleString();
  };

  return (
    <div
      className="modal-backdrop"
      onClick={() => dispatch({ type: 'TOGGLE_MILESTONES', open: false })}
    >
      <div className="modal-card modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <Trophy size={20} color="#fbbf24" />
            <h3>City Progression & Milestones</h3>
          </div>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_MILESTONES', open: false })}
            aria-label="Close milestones"
          >
            <X size={18} />
          </button>
        </div>

        {/* Next stage checklist */}
        {!progress.isMaxStage && progress.nextStage ? (
          <div className="milestone-next-box">
            <div className="next-head">
              <div>
                <span className="eyebrow">Next Milestone</span>
                <h4>
                  Stage {progress.nextStage.stage}: {progress.nextStage.name}
                </h4>
              </div>
              <span className="grant-badge">
                +${progress.nextStage.bonusGrant.toLocaleString()} Grant
              </span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress.progressPercent}%` }} />
            </div>
            <div className="req-list">
              {progress.requirements.map((r) => (
                <div key={r.id} className={`req-row ${r.met ? 'met' : ''}`}>
                  <span>{r.label}</span>
                  <span>
                    {fmt(r.current, r.format)} / {fmt(r.target, r.format)}{' '}
                    {r.met && <CheckCircle2 size={13} color="#22c55e" />}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="milestone-next-box maxed">
            <Trophy size={24} color="#fbbf24" />
            <div>
              <h4>Master Mayor — Metropolis Achieved!</h4>
              <p>You have unlocked all five city stages and the Metropolis Spire landmark.</p>
            </div>
          </div>
        )}

        {/* Economy quick summary */}
        <div className="budget-mini">
          <div>
            <span>Residential Tax</span>
            <strong className="pos">+${state.metrics.economy.residentialTax}</strong>
          </div>
          <div>
            <span>Commercial</span>
            <strong className="pos">+${state.metrics.economy.commercialIncome}</strong>
          </div>
          <div>
            <span>Industrial</span>
            <strong className="pos">+${state.metrics.economy.industrialIncome}</strong>
          </div>
          <div>
            <span>Upkeep</span>
            <strong className="neg">-${state.metrics.economy.maintenanceCost}</strong>
          </div>
        </div>

        {/* All 5 stages */}
        <div className="stages-timeline">
          {STAGES.map((st) => {
            const unlocked = state.unlockedStages.includes(st.stage);
            const isCurrent = state.currentStage === st.stage;
            return (
              <div
                key={st.stage}
                className={`stage-item ${unlocked ? 'unlocked' : ''} ${isCurrent ? 'current' : ''}`}
              >
                <div className="stage-num">
                  {unlocked ? st.stage : <Lock size={13} />}
                </div>
                <div className="stage-item-body">
                  <div className="stage-item-head">
                    <strong>{st.name}</strong>
                    {isCurrent && <span className="pill-current">Current</span>}
                    {!unlocked && <span className="pill-locked">Locked</span>}
                  </div>
                  <p>{st.unlockSummary}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
