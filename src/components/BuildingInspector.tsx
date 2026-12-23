import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Briefcase,
  Camera,
  CheckCircle2,
  DollarSign,
  Home,
  Route,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { useGame } from '../app/GameContext';
import { BUILDING_CATALOG } from '../data/buildings';
import { DEFAULT_REFUND_RATE } from '../data/constants';
import { getRoadProfile } from '../data/roadProfiles';
import { getFreeformBuildingLocalStats } from '../construction/metricsAdapter';
import { BuildingTypeId } from '../types/game';

const UPGRADEABLE_ROAD_TYPES: Array<{ id: BuildingTypeId; label: string }> = [
  { id: 'road_small', label: 'Residential Street' },
  { id: 'road_straight', label: 'Two-Lane Road' },
  { id: 'road_oneway', label: 'One-Way Street' },
  { id: 'road_avenue', label: 'Four-Lane Avenue' },
  { id: 'road_boulevard', label: 'Six-Lane Boulevard' },
  { id: 'road_highway', label: 'Express Highway' },
  { id: 'road_pedestrian', label: 'Pedestrian Promenade' },
];

export const BuildingInspector: React.FC = () => {
  const {
    state,
    dispatch,
    demolishEntity,
    upgradeEntity,
    updateFreeformRoad,
    deleteFreeformRoad,
  } = useGame();

  const building = useMemo(
    () => state.buildings.find((b) => b.id === state.selectedEntityId) ?? null,
    [state.buildings, state.selectedEntityId]
  );

  const roadSeg = useMemo(
    () => (state.selectedRoadSegmentId ? state.roadNetwork.segments[state.selectedRoadSegmentId] ?? null : null),
    [state.roadNetwork.segments, state.selectedRoadSegmentId]
  );

  // === ROAD SEGMENT INSPECTOR ===
  if (roadSeg) {
    const profile = getRoadProfile(roadSeg.type);
    const refund = Math.round(roadSeg.length * profile.costPerUnit * 0.5);
    const upkeep = Math.round(roadSeg.length * profile.upkeepPerUnit * (roadSeg.isBridge ? 1.35 : 1));
    const cong = Math.round((state.metrics.traffic.roadCongestion[roadSeg.id] ?? 0) * 100);
    const laneChoices: number[] = [];
    for (let l = profile.minLanes; l <= profile.maxLanes; l++) {
      if (l === 1 || l % 2 === 0) laneChoices.push(l);
    }

    return (
      <aside className="inspector-card">
        <div className="inspector-header">
          <div className="inspector-title-wrap">
            <span className="inspector-swatch" style={{ background: '#38bdf8' }} />
            <div>
              <h3>
                {profile.name}
                {roadSeg.isBridge && <span className="lvl-badge">Bridge</span>}
              </h3>
              <span className="inspector-cat">
                {roadSeg.controlPoint ? 'Curved spline' : 'Straight segment'} • Day {roadSeg.builtDay}
              </span>
            </div>
          </div>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'SELECT_ROAD_SEGMENT', segmentId: null })}
            aria-label="Close road inspector"
          >
            <X size={15} />
          </button>
        </div>

        <div className="inspector-grid">
          <div className="insp-metric">
            <Route size={13} className="pop" />
            <div>
              <span className="label">Length</span>
              <strong>{roadSeg.length.toFixed(1)} u</strong>
            </div>
          </div>
          <div className="insp-metric">
            <Route size={13} className="jobs" />
            <div>
              <span className="label">Total Width</span>
              <strong>{roadSeg.totalWidth.toFixed(2)} u</strong>
            </div>
          </div>
          <div className="insp-metric">
            <DollarSign size={13} className="neg" />
            <div>
              <span className="label">Upkeep / Day</span>
              <strong>-${upkeep}</strong>
            </div>
          </div>
          <div className="insp-metric">
            <Smile size={13} className={cong > 65 ? 'neg' : 'hap-good'} />
            <div>
              <span className="label">Congestion</span>
              <strong>{cong}%</strong>
            </div>
          </div>
        </div>

        {roadSeg.type !== 'rail_track' && (
          <div className="inspector-edit-box">
            <div className="inspector-edit-row">
              <span>Road Type</span>
              <select
                className="hud-select"
                value={roadSeg.type}
                onChange={(e) =>
                  updateFreeformRoad(roadSeg.id, { type: e.target.value as BuildingTypeId })
                }
              >
                {!UPGRADEABLE_ROAD_TYPES.some((roadType) => roadType.id === roadSeg.type) && (
                  <option value={roadSeg.type}>{profile.name}</option>
                )}
                {UPGRADEABLE_ROAD_TYPES.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="inspector-edit-row">
              <span>Width ({Math.round(roadSeg.widthScale * 100)}%)</span>
              <input
                type="range"
                min={0.75}
                max={1.5}
                step={0.05}
                value={roadSeg.widthScale}
                onChange={(e) =>
                  updateFreeformRoad(roadSeg.id, { widthScale: parseFloat(e.target.value) })
                }
              />
            </div>
            {laneChoices.length > 1 && (
              <div className="inspector-edit-row">
                <span>Lanes</span>
                <div className="road-opt-group">
                  {laneChoices.map((l) => (
                    <button
                      key={l}
                      className={`road-opt-chip mini ${roadSeg.laneCount === l ? 'active' : ''}`}
                      onClick={() => updateFreeformRoad(roadSeg.id, { laneCount: l })}
                    >
                      {l}L
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="inspector-footer">
          <button
            className="btn btn-danger btn-sm btn-full"
            onClick={() => deleteFreeformRoad(roadSeg.id)}
          >
            <Trash2 size={13} /> Demolish Segment (+${refund.toLocaleString()})
          </button>
        </div>
      </aside>
    );
  }

  if (!building) return null;

  const def = BUILDING_CATALOG[building.type];
  const local = getFreeformBuildingLocalStats(building, state.buildings, state.roadNetwork);
  const refund = Math.round(def.cost * (def.refundRate ?? DEFAULT_REFUND_RATE));
  const maxLvl = def.maxLevel ?? 3;
  const canUpgrade = Boolean(def.isZoneGrowable && building.level < maxLvl);
  const upgradeCost = Math.round(def.cost * 0.75 * building.level);
  const deg = Math.round(((building.angle * 180) / Math.PI + 360) % 360);

  return (
    <aside className="inspector-card">
      <div className="inspector-header">
        <div className="inspector-title-wrap">
          <span className="inspector-swatch" style={{ background: def.color }} />
          <div>
            <h3>
              {def.name} {def.isZoneGrowable && <span className="lvl-badge">Lv {building.level}</span>}
            </h3>
            <span className="inspector-cat">
              {def.category} • {building.width}×{building.depth}u • {deg}° • Day {building.builtDay}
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

      <div className="inspector-modifiers">
        <span className="mod-chip pos">Shape: {building.footprintShape.replace('_', ' ')}</span>
        <span className="mod-chip pos">Elev: {building.y.toFixed(2)}m</span>
      </div>

      {def.requiresRoad && (
        <div className={`road-pill ${local.roadConnected ? 'ok' : 'warn'}`}>
          {local.roadConnected ? (
            <>
              <CheckCircle2 size={13} /> Connected to street
            </>
          ) : (
            <>
              <AlertTriangle size={13} /> Needs nearby road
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
            <button className="btn btn-primary btn-sm" onClick={() => upgradeEntity(building.id)}>
              <ArrowUpCircle size={13} /> Upgrade (${upgradeCost.toLocaleString()})
            </button>
          )}
        </div>
        <button className="btn btn-danger btn-sm btn-full" onClick={() => demolishEntity(building.id)}>
          <Trash2 size={13} /> Demolish (+${refund.toLocaleString()})
        </button>
      </div>
    </aside>
  );
};
