import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  DollarSign,
  Home,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { useGame } from '../app/GameContext';
import { BUILDING_CATALOG } from '../data/buildings';
import { DEFAULT_REFUND_RATE } from '../data/constants';
import { buildEntityMap } from '../systems/grid';
import { getEntityLocalStats } from '../systems/population';

export const BuildingInspector: React.FC = () => {
  const { state, dispatch, demolishEntity } = useGame();

  const entity = useMemo(
    () => state.entities.find((e) => e.id === state.selectedEntityId) ?? null,
    [state.entities, state.selectedEntityId]
  );

  const entityMap = useMemo(() => buildEntityMap(state.entities), [state.entities]);

  if (!entity) return null;

  const def = BUILDING_CATALOG[entity.type];
  const local = getEntityLocalStats(entity, state.entities, entityMap);
  const refund = Math.round(def.cost * (def.refundRate ?? DEFAULT_REFUND_RATE));

  return (
    <aside className="inspector-card">
      <div className="inspector-header">
        <div className="inspector-title-wrap">
          <span className="inspector-swatch" style={{ background: def.color }} />
          <div>
            <h3>{def.name}</h3>
            <span className="inspector-cat">
              {def.category} • Tile ({entity.gx + 1}, {entity.gz + 1}) • Built Day {entity.builtDay}
            </span>
          </div>
        </div>
        <button
          className="icon-btn"
          onClick={() => dispatch({ type: 'SELECT_ENTITY', entityId: null })}
          aria-label="Close inspector"
        >
          <X size={16} />
        </button>
      </div>

      <p className="inspector-desc">{def.description}</p>

      {def.requiresRoad && (
        <div className={`road-pill ${local.roadConnected ? 'ok' : 'warn'}`}>
          {local.roadConnected ? (
            <>
              <CheckCircle2 size={14} /> Connected to road (100% efficiency)
            </>
          ) : (
            <>
              <AlertTriangle size={14} /> No adjacent road (reduced efficiency)
            </>
          )}
        </div>
      )}

      <div className="inspector-grid">
        <div className="insp-metric">
          <DollarSign size={14} className="money" />
          <div>
            <span className="label">Build Cost</span>
            <strong>${def.cost.toLocaleString()}</strong>
          </div>
        </div>
        <div className="insp-metric">
          <DollarSign size={14} className="neg" />
          <div>
            <span className="label">Upkeep / Day</span>
            <strong>-${def.upkeep.toLocaleString()}</strong>
          </div>
        </div>
        {def.housing > 0 && (
          <div className="insp-metric">
            <Home size={14} className="pop" />
            <div>
              <span className="label">Housing Cap</span>
              <strong>{def.housing} residents</strong>
            </div>
          </div>
        )}
        {def.jobs > 0 && (
          <div className="insp-metric">
            <Briefcase size={14} className="jobs" />
            <div>
              <span className="label">Jobs Provided</span>
              <strong>{def.jobs} workers</strong>
            </div>
          </div>
        )}
        {local.effectiveRevenue > 0 && (
          <div className="insp-metric">
            <DollarSign size={14} className="pos" />
            <div>
              <span className="label">Est. Income / Day</span>
              <strong>+${local.effectiveRevenue.toLocaleString()}</strong>
            </div>
          </div>
        )}
        {def.happinessBonus !== 0 && (
          <div className="insp-metric">
            <Smile size={14} className={def.happinessBonus > 0 ? 'hap-good' : 'hap-bad'} />
            <div>
              <span className="label">Happiness Effect</span>
              <strong>
                {def.happinessBonus > 0 ? `+${def.happinessBonus}` : def.happinessBonus} (r={def.effectRadius})
              </strong>
            </div>
          </div>
        )}
      </div>

      {(local.localHappinessBonus > 0 || local.localPollutionPenalty > 0) && (
        <div className="inspector-modifiers">
          {local.localHappinessBonus > 0 && (
            <span className="mod-chip pos">Nearby services +{local.localHappinessBonus}</span>
          )}
          {local.localPollutionPenalty > 0 && (
            <span className="mod-chip neg">Industrial pollution -{local.localPollutionPenalty}</span>
          )}
        </div>
      )}

      <div className="inspector-footer">
        <button className="btn btn-danger btn-sm btn-full" onClick={() => demolishEntity(entity.id)}>
          <Trash2 size={14} />
          Demolish (+${refund.toLocaleString()} refund)
        </button>
      </div>
    </aside>
  );
};
