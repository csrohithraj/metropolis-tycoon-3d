import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Briefcase,
  Camera,
  CheckCircle2,
  DollarSign,
  Home,
  MapPin,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { useGame } from '../app/GameContext';
import { BUILDING_CATALOG } from '../data/buildings';
import { DEFAULT_REFUND_RATE } from '../data/constants';
import { getDistrictForCell } from '../systems/districts';
import { buildEntityMap } from '../systems/grid';
import { getEntityLocalStats } from '../systems/population';

export const BuildingInspector: React.FC = () => {
  const { state, dispatch, demolishEntity, upgradeEntity } = useGame();

  const entity = useMemo(
    () => state.entities.find((e) => e.id === state.selectedEntityId) ?? null,
    [state.entities, state.selectedEntityId]
  );
  const entityMap = useMemo(() => buildEntityMap(state.entities), [state.entities]);

  if (!entity) return null;

  const def = BUILDING_CATALOG[entity.type];
  const local = getEntityLocalStats(entity, state.entities, entityMap);
  const district = getDistrictForCell(entity.gx, entity.gz, state.districts);
  const refund = Math.round(def.cost * (def.refundRate ?? DEFAULT_REFUND_RATE));
  const maxLvl = def.maxLevel ?? 3;
  const canUpgrade = Boolean(def.isZoneGrowable && entity.level < maxLvl);
  const upgradeCost = Math.round(def.cost * 0.75 * entity.level);

  return (
    <aside className="inspector-card">
      <div className="inspector-header">
        <div className="inspector-title-wrap">
          <span className="inspector-swatch" style={{ background: def.color }} />
          <div>
            <h3>
              {def.name} {def.isZoneGrowable && <span className="lvl-badge">Lv {entity.level}</span>}
            </h3>
            <span className="inspector-cat">
              {def.category} • ({entity.gx + 1}, {entity.gz + 1}) • Day {entity.builtDay}
            </span>
          </div>
        </div>
        <button
          className="icon-btn"
          onClick={() => dispatch({ type: 'SELECT_ENTITY', entityId: null })}
          aria-label="Close inspector"
        >
          <X size={15} />
        </button>
      </div>

      <p className="inspector-desc">{def.description}</p>

      {district && (
        <div className="district-chip" style={{ borderColor: district.color }}>
          <MapPin size={12} color={district.color} />
          <span>{district.name}</span>
        </div>
      )}

      {def.requiresRoad && (
        <div className={`road-pill ${local.roadConnected ? 'ok' : 'warn'}`}>
          {local.roadConnected ? (
            <>
              <CheckCircle2 size={13} /> Road access 100%
            </>
          ) : (
            <>
              <AlertTriangle size={13} /> Needs adjacent road
            </>
          )}
        </div>
      )}

      <div className="inspector-grid">
        <div className="insp-metric">
          <DollarSign size={13} className="money" />
          <div>
            <span className="label">Cost / Value</span>
            <strong>${def.cost.toLocaleString()}</strong>
          </div>
        </div>
        <div className="insp-metric">
          <DollarSign size={13} className="neg" />
          <div>
            <span className="label">Upkeep / Day</span>
            <strong>-${def.upkeep.toLocaleString()}</strong>
          </div>
        </div>
        {local.effectivePop > 0 && (
          <div className="insp-metric">
            <Home size={13} className="pop" />
            <div>
              <span className="label">Housing</span>
              <strong>{local.effectivePop}</strong>
            </div>
          </div>
        )}
        {local.effectiveJobs > 0 && (
          <div className="insp-metric">
            <Briefcase size={13} className="jobs" />
            <div>
              <span className="label">Jobs</span>
              <strong>{local.effectiveJobs}</strong>
            </div>
          </div>
        )}
        {local.effectiveRevenue > 0 && (
          <div className="insp-metric">
            <DollarSign size={13} className="pos" />
            <div>
              <span className="label">Est. Income</span>
              <strong>+${local.effectiveRevenue.toLocaleString()}</strong>
            </div>
          </div>
        )}
        <div className="insp-metric">
          <Smile size={13} className="hap-good" />
          <div>
            <span className="label">Land Value</span>
            <strong>{local.localLandValue}/100</strong>
          </div>
        </div>
      </div>

      {(local.localHappinessBonus > 0 || local.localPollutionPenalty > 0) && (
        <div className="inspector-modifiers">
          {local.localHappinessBonus > 0 && (
            <span className="mod-chip pos">Services +{local.localHappinessBonus}</span>
          )}
          {local.localPollutionPenalty > 0 && (
            <span className="mod-chip neg">Pollution -{local.localPollutionPenalty}</span>
          )}
        </div>
      )}

      <div className="inspector-footer">
        <div className="inspector-btn-row">
          <button
            className="btn btn-glass btn-sm"
            onClick={() => dispatch({ type: 'SET_CAMERA_PRESET', preset: 'focus' })}
          >
            <Camera size={13} /> Focus
          </button>
          {canUpgrade && (
            <button className="btn btn-primary btn-sm" onClick={() => upgradeEntity(entity.id)}>
              <ArrowUpCircle size={13} /> Upgrade (${upgradeCost.toLocaleString()})
            </button>
          )}
        </div>
        <button className="btn btn-danger btn-sm btn-full" onClick={() => demolishEntity(entity.id)}>
          <Trash2 size={13} /> Demolish (+${refund.toLocaleString()})
        </button>
      </div>
    </aside>
  );
};
