import React, { useState } from 'react';
import {
  Building,
  Bus,
  ChevronDown,
  ChevronUp,
  Factory,
  Hammer,
  Home,
  LayoutGrid,
  Lock,
  MapPin,
  MousePointer2,
  Mountain,
  Redo2,
  RotateCw,
  Route,
  ShieldPlus,
  Store,
  Trees,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import { useGame } from '../app/GameContext';
import { BUILDINGS_BY_CATEGORY, BUILDING_CATALOG, CATEGORY_ORDER } from '../data/buildings';
import { CATEGORY_LABELS, ZONE_COST, ZONE_META } from '../data/constants';
import { getRoadProfile } from '../data/roadProfiles';
import { getBuildingFootprint } from '../data/buildingFootprints';
import { findSnapPoint, validateProposedRoad } from '../construction/roadNetwork';
import { validateBuildingFootprint } from '../construction/footprintValidation';
import { checkConstructionInBrush } from '../terrain/sculpting';
import { RoadDrawMode } from '../types/construction';
import { TerrainBrushMode } from '../types/terrain';
import { BuildingCategory, BuildingDefinition, ZoneType } from '../types/game';

const CATEGORY_ICONS: Record<BuildingCategory, React.ReactNode> = {
  roads: <Route size={14} />,
  zoning: <LayoutGrid size={14} />,
  residential: <Home size={14} />,
  commercial: <Store size={14} />,
  industrial: <Factory size={14} />,
  services: <ShieldPlus size={14} />,
  utilities: <Zap size={14} />,
  transport: <Bus size={14} />,
  landscaping: <Trees size={14} />,
};

const ZONE_ORDER: ZoneType[] = [
  'res_low',
  'res_med',
  'res_high',
  'com_low',
  'com_high',
  'office',
  'mixed_use',
  'ind_light',
  'ind_heavy',
  'ind_logistics',
  'none',
];

function quickStat(def: BuildingDefinition): string {
  if (def.powerProduction) return `+${def.powerProduction} MW`;
  if (def.waterProduction) return `+${def.waterProduction} m³`;
  if (def.wasteCapacity) return `${def.wasteCapacity}t waste`;
  if (def.housing > 0) return `+${def.housing} pop`;
  if (def.category === 'commercial') return `+${def.jobs}j • $${def.taxIncome}`;
  if (def.category === 'industrial') return `+${def.jobs}j • $${def.taxIncome}`;
  if (def.isRoad) {
    const p = getRoadProfile(def.id);
    return `${p.defaultLanes}L • Cap ${p.baseCapacity}`;
  }
  if (def.isRail) return 'Rail Line';
  if (def.transitBonus) return `Transit +${def.transitBonus}`;
  if (def.healthcareBoost) return `Health +${def.healthcareBoost}`;
  if (def.educationBoost) return `Edu +${def.educationBoost}`;
  if (def.safetyBoost) return `Safety +${def.safetyBoost}`;
  if (def.happinessBonus > 0) return `Hap +${def.happinessBonus}`;
  return `-$${def.upkeep}/d`;
}

export const BuildPalette: React.FC = () => {
  const {
    state,
    terrainField,
    dispatch,
    selectBuildType,
    selectZoneType,
    setToolMode,
    setConstructionOptions,
    setTerrainBrush,
    undoTerrain,
    redoTerrain,
    rotateBuild,
  } = useGame();
  const [activeCategory, setActiveCategory] = useState<BuildingCategory>('roads');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const items = BUILDINGS_BY_CATEGORY[activeCategory];
  const activeBuild = state.selectedBuildType ? BUILDING_CATALOG[state.selectedBuildType] : null;
  const activeRoadProfile = activeBuild && (activeBuild.isRoad || activeBuild.isRail)
    ? getRoadProfile(activeBuild.id)
    : null;
  const activeFootprint = activeBuild && !(activeBuild.isRoad || activeBuild.isRail)
    ? getBuildingFootprint(activeBuild.id)
    : null;
  const unlockAll = state.mode === 'sandbox' && state.sandboxOptions.unlockAllBuildings;
  const unlimited = state.mode === 'sandbox' && state.sandboxOptions.unlimitedMoney;
  const opts = state.constructionOptions;
  const deg = Math.round(((state.buildingAngle * 180) / Math.PI + 360) % 360);

  // Live road cost / length / warning readout while drawing a road segment
  const liveRoadHint = (() => {
    if (state.toolMode !== 'road_drag' || !state.selectedBuildType || !state.roadDrawStart || !state.hoveredWorldPoint) {
      return null;
    }
    const snapEnd = findSnapPoint(state.hoveredWorldPoint, state.roadNetwork, {
      startPoint: state.roadDrawStart,
      snapToAngles: opts.snapToAngles || opts.roadDrawMode === 'angle',
      snapToGrid: opts.snapToGrid,
    });
    return validateProposedRoad(
      state.roadDrawStart,
      snapEnd.point,
      state.roadDrawControl,
      state.selectedBuildType,
      opts.roadWidthScale,
      opts.roadLaneOverride,
      state.roadNetwork,
      state.mapId,
      state.unlockedSectors,
      state.money,
      unlimited,
      opts.roadElevation
    );
  })();

  // Live building validity / slope / road access readout while hovering
  const liveBuildingHint = (() => {
    if (state.toolMode !== 'build' || !state.selectedBuildType || !state.hoveredWorldPoint) return null;
    return validateBuildingFootprint(
      state.selectedBuildType,
      state.hoveredWorldPoint.x,
      state.hoveredWorldPoint.z,
      state.buildingAngle,
      state.buildings,
      state.roadNetwork,
      state.mapId,
      state.unlockedSectors,
      state.money,
      unlimited
    );
  })();

  const laneChoices: number[] = [];
  if (activeRoadProfile) {
    for (let l = activeRoadProfile.minLanes; l <= activeRoadProfile.maxLanes; l++) {
      if (l === 1 || l % 2 === 0) laneChoices.push(l);
    }
  }

  const brushWarning = (() => {
    if (state.toolMode !== 'terrain' || !state.hoveredWorldPoint) return null;
    return checkConstructionInBrush(
      state.hoveredWorldPoint.x,
      state.hoveredWorldPoint.z,
      state.terrainBrush.radius,
      state.roadNetwork,
      state.buildings,
      terrainField.baseWaterLevel + state.environment.waterSurgeOffset
    );
  })();

  return (
    <div className="build-dock-wrapper" id="construction-dock-wrapper">
      {/* Stage 2 Terrain Sculpting Toolbar */}
      {state.toolMode === 'terrain' && (
        <div className="road-options-bar">
          <div className="road-opt-group">
            {(
              [
                ['raise', 'Raise'],
                ['lower', 'Lower'],
                ['smooth', 'Smooth'],
                ['flatten', 'Flatten'],
                ['level', 'Level'],
              ] as Array<[TerrainBrushMode, string]>
            ).map(([m, label]) => (
              <button
                key={m}
                className={`road-opt-chip ${state.terrainBrush.mode === m ? 'active' : ''}`}
                onClick={() => setTerrainBrush({ mode: m })}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="road-opt-slider">
            <span>Size {state.terrainBrush.radius}u</span>
            <input
              type="range"
              min={3}
              max={22}
              step={1}
              value={state.terrainBrush.radius}
              onChange={(e) => setTerrainBrush({ radius: Number(e.target.value) })}
            />
          </div>
          <div className="road-opt-slider">
            <span>Strength {Math.round(state.terrainBrush.strength * 100)}%</span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={state.terrainBrush.strength}
              onChange={(e) => setTerrainBrush({ strength: parseFloat(e.target.value) })}
            />
          </div>
          {state.terrainBrush.mode === 'level' && (
            <div className="road-opt-slider">
              <span>Elev {state.terrainBrush.targetHeight.toFixed(1)}m</span>
              <input
                type="range"
                min={-2.5}
                max={8.0}
                step={0.2}
                value={state.terrainBrush.targetHeight}
                onChange={(e) => setTerrainBrush({ targetHeight: parseFloat(e.target.value) })}
              />
            </div>
          )}
          <div className="road-opt-group">
            <button
              className="road-opt-chip"
              disabled={state.terrainUndoStack.length === 0}
              onClick={undoTerrain}
              title="Undo Terrain Edit (Ctrl+Z)"
            >
              <Undo2 size={12} /> {state.terrainUndoStack.length}
            </button>
            <button
              className="road-opt-chip"
              disabled={state.terrainRedoStack.length === 0}
              onClick={redoTerrain}
              title="Redo Terrain Edit (Ctrl+Y)"
            >
              <Redo2 size={12} /> {state.terrainRedoStack.length}
            </button>
          </div>
        </div>
      )}

      {/* Contextual Stage 1 Road Drawing Controls */}
      {state.toolMode === 'road_drag' && activeRoadProfile && (
        <div className="road-options-bar">
          <div className="road-opt-group">
            {(['straight', 'curve', 'angle'] as RoadDrawMode[]).map((m) => (
              <button
                key={m}
                className={`road-opt-chip ${opts.roadDrawMode === m ? 'active' : ''}`}
                onClick={() => setConstructionOptions({ roadDrawMode: m })}
                title={
                  m === 'straight'
                    ? '2-click straight road'
                    : m === 'curve'
                      ? '3-click smooth curved Bézier road'
                      : '2-click 15° angle-snapped road'
                }
              >
                {m === 'straight' ? 'Straight' : m === 'curve' ? 'Curve' : 'Angle 15°'}
              </button>
            ))}
          </div>
          <div className="road-opt-slider">
            <span>Width {Math.round(opts.roadWidthScale * 100)}%</span>
            <input
              type="range"
              min={0.75}
              max={1.5}
              step={0.05}
              value={opts.roadWidthScale}
              onChange={(e) => setConstructionOptions({ roadWidthScale: parseFloat(e.target.value) })}
            />
          </div>
          {laneChoices.length > 1 && (
            <div className="road-opt-group">
              <span className="road-opt-label">Lanes:</span>
              {laneChoices.map((l) => {
                const current = opts.roadLaneOverride ?? activeRoadProfile.defaultLanes;
                return (
                  <button
                    key={l}
                    className={`road-opt-chip ${current === l ? 'active' : ''}`}
                    onClick={() => setConstructionOptions({ roadLaneOverride: l })}
                  >
                    {l}
                  </button>
                );
              })}
            </div>
          )}
          {(activeRoadProfile.supportsElevation || activeRoadProfile.supportsTunnel) && (
            <div className="road-opt-slider">
              <span>
                {opts.roadElevation > 0
                  ? `Elevated +${opts.roadElevation.toFixed(1)}`
                  : opts.roadElevation < 0
                    ? `Tunnel ${opts.roadElevation.toFixed(1)}`
                    : 'At grade'}
              </span>
              <input
                aria-label="Road elevation"
                type="range"
                min={-6}
                max={6}
                step={0.5}
                value={opts.roadElevation}
                onChange={(e) => setConstructionOptions({ roadElevation: Number(e.target.value) })}
              />
            </div>
          )}
          <div className="road-opt-group">
            <button
              className={`road-opt-chip ${opts.snapToAngles ? 'active' : ''}`}
              onClick={() => setConstructionOptions({ snapToAngles: !opts.snapToAngles })}
            >
              Snap 15°
            </button>
            <button
              className={`road-opt-chip ${opts.showPlots ? 'active' : ''}`}
              onClick={() => setConstructionOptions({ showPlots: !opts.showPlots })}
            >
              Plots
            </button>
          </div>
        </div>
      )}

      {/* Contextual helper pill */}
      {(state.toolMode === 'build' || state.toolMode === 'road_drag') && activeBuild && (
        <div className={`context-hint ${(liveRoadHint && !liveRoadHint.valid) || (liveBuildingHint && !liveBuildingHint.valid) ? 'danger' : ''}`}>
          <span className="hint-dot" style={{ background: activeBuild.color }} />
          <strong>{activeBuild.name}</strong>
          <span className="hint-cost">
            {unlimited
              ? 'Free'
              : activeRoadProfile
                ? liveRoadHint
                  ? `${liveRoadHint.length.toFixed(1)}u • $${liveRoadHint.cost.toLocaleString()}`
                  : `$${activeRoadProfile.costPerUnit}/u`
                : `$${activeBuild.cost.toLocaleString()}`}
          </span>
          <span className="hint-sep">•</span>
          <span>
            {state.toolMode === 'road_drag'
              ? liveRoadHint && !liveRoadHint.valid
                ? liveRoadHint.reason
                : liveRoadHint?.warning
                  ? liveRoadHint.warning
                  : state.roadDrawStart
                    ? activeRoadProfile?.highwayRampDirection
                      ? activeRoadProfile.highwayRampDirection === 'merge'
                        ? 'One-way merge: finish on an existing highway • Esc cancels'
                        : 'One-way exit: start on an existing highway • Esc cancels'
                      : opts.roadDrawMode === 'curve' && !state.roadDrawControl
                        ? 'Click curve bend point • Right-click / Esc cancel'
                        : 'Click end point (cyan node / amber T-junction snap) • Esc cancel'
                    : activeRoadProfile?.highwayRampDirection
                      ? activeRoadProfile.highwayRampDirection === 'merge'
                        ? 'Click city-side start → highway end to build a one-way on-ramp'
                        : 'Click highway start → city-side end to build a one-way off-ramp'
                      : opts.roadDrawMode === 'curve'
                        ? 'Click start → bend → end to draw curved road • Right-drag orbit'
                        : 'Click start → end to draw road (bridges water automatically!) • Right-drag orbit'
              : liveBuildingHint && !liveBuildingHint.valid
                ? liveBuildingHint.reason
                : liveBuildingHint?.warning
                  ? liveBuildingHint.warning
                  : `${activeFootprint ? `${activeFootprint.width}×${activeFootprint.depth} • ` : ''}Click to place • R 45° / Q-E 15° (${deg}°) • Auto-face street: ${opts.snapToRoadFrontage ? 'ON' : 'OFF'}`}
          </span>
          {state.toolMode === 'build' && (
            <button
              className={`road-opt-chip mini ${opts.snapToRoadFrontage ? 'active' : ''}`}
              onClick={() => setConstructionOptions({ snapToRoadFrontage: !opts.snapToRoadFrontage })}
              title="Automatically face building front door toward nearest street"
            >
              Snap Street
            </button>
          )}
          <button className="hint-close" onClick={() => setToolMode('select')} title="Cancel (Esc)">
            <X size={13} />
          </button>
        </div>
      )}
      {state.toolMode === 'zone' && (
        <div className="context-hint">
          <span className="hint-dot" style={{ background: ZONE_META[state.selectedZoneType].color }} />
          <strong>Zone: {ZONE_META[state.selectedZoneType].label}</strong>
          <span className="hint-cost">${ZONE_COST[state.selectedZoneType]}/plot</span>
          <span className="hint-sep">•</span>
          <span>Click or drag along street-aligned plots to zone • {state.plots.length} plots available</span>
          <button className="hint-close" onClick={() => setToolMode('select')}>
            <X size={13} />
          </button>
        </div>
      )}
      {state.toolMode === 'district' && (
        <div className="context-hint">
          <MapPin size={13} color="#a78bfa" />
          <strong>District Paint Mode</strong>
          <span className="hint-sep">•</span>
          <span>Drag rectangle to assign tiles to active district</span>
          <button className="hint-close" onClick={() => setToolMode('select')}>
            <X size={13} />
          </button>
        </div>
      )}
      {state.toolMode === 'terrain' && (
        <div className={`context-hint ${brushWarning?.submergedBuildings ? 'danger' : ''}`}>
          <Mountain size={13} color="#4ade80" />
          <strong>Terrain Sculpt ({state.terrainBrush.mode})</strong>
          <span className="hint-cost">{terrainField.islands.length} landmass{terrainField.islands.length === 1 ? '' : 'es'}</span>
          <span className="hint-sep">•</span>
          <span>
            {brushWarning?.message
              ? brushWarning.message
              : 'Left-click & drag to sculpt with smooth Gaussian falloff • Ctrl+Z undo • Right-drag orbit'}
          </span>
          <button className="hint-close" onClick={() => setToolMode('select')}>
            <X size={13} />
          </button>
        </div>
      )}
      {state.toolMode === 'bulldoze' && (
        <div className="context-hint danger">
          <Hammer size={13} />
          <strong>Bulldoze Mode</strong>
          <span className="hint-sep">•</span>
          <span>Click building, road, or zone tile to remove (50% refund)</span>
          <button className="hint-close" onClick={() => setToolMode('select')}>
            <X size={13} />
          </button>
        </div>
      )}

      {dockCollapsed ? (
        <button
          className="build-dock-restore"
          onClick={() => setDockCollapsed(false)}
          aria-label="Show construction tools"
          aria-expanded="false"
          aria-controls="construction-dock-wrapper"
        >
          <Hammer size={14} />
          <span>Build tools</span>
          <ChevronUp size={14} />
        </button>
      ) : (
      <div className="build-dock">
        {/* Left tool rail */}
        <div className="tool-rail">
          <button
            className={`rail-btn ${state.toolMode === 'select' ? 'active' : ''}`}
            onClick={() => setToolMode('select')}
            title="Select / Inspect (V)"
          >
            <MousePointer2 size={14} />
            <span>Select</span>
          </button>
          <button
            className={`rail-btn rail-danger ${state.toolMode === 'bulldoze' ? 'active' : ''}`}
            onClick={() => setToolMode(state.toolMode === 'bulldoze' ? 'select' : 'bulldoze')}
            title="Demolish (B)"
          >
            <Hammer size={14} />
            <span>Bulldoze</span>
          </button>
          <button
            className="rail-btn"
            onClick={() => rotateBuild(Math.PI / 4)}
            disabled={state.toolMode !== 'build'}
            title="Rotate 45° (R) / 15° (Q, E)"
          >
            <RotateCw size={14} />
            <span>{deg}°</span>
          </button>
          <button
            className={`rail-btn ${state.toolMode === 'terrain' ? 'active' : ''}`}
            onClick={() => setToolMode(state.toolMode === 'terrain' ? 'select' : 'terrain')}
            title="Terrain Sculpting Tools"
          >
            <Mountain size={14} />
            <span>Terrain</span>
          </button>
          <button
            className="rail-btn"
            onClick={() => dispatch({ type: 'TOGGLE_MANAGEMENT', open: true, tab: 'districts' })}
            title="Districts & Expansion"
          >
            <MapPin size={14} />
            <span>Districts</span>
          </button>
        </div>

        <div className="palette-main">
          <div className="category-tabs" role="tablist">
            {CATEGORY_ORDER.map((cat) => (
              <button
                key={cat}
                role="tab"
                aria-selected={activeCategory === cat}
                className={`cat-tab ${activeCategory === cat ? 'active' : ''}`}
                onClick={() => setActiveCategory(cat)}
              >
                {CATEGORY_ICONS[cat]}
                <span>{CATEGORY_LABELS[cat]}</span>
              </button>
            ))}
          </div>

          <div className="building-cards">
            {activeCategory === 'zoning'
              ? ZONE_ORDER.map((z) => {
                  const meta = ZONE_META[z];
                  const selected = state.toolMode === 'zone' && state.selectedZoneType === z;
                  return (
                    <button
                      key={z}
                      className={`build-card ${selected ? 'selected' : ''}`}
                      onClick={() => selectZoneType(z)}
                      title={meta.desc}
                    >
                      <div className="card-swatch" style={{ background: meta.color }}>
                        <LayoutGrid size={14} color="#0f172a" />
                      </div>
                      <div className="card-info">
                        <div className="card-title">{meta.label}</div>
                        <div className="card-cost">
                          {z === 'none' ? 'Free' : `$${ZONE_COST[z]}/tile`}
                        </div>
                        <div className="card-stat">Drag to Paint</div>
                      </div>
                    </button>
                  );
                })
              : items.map((def) => {
                  const unlocked = unlockAll || state.unlockedStages.includes(def.unlockStage);
                  const affordable = unlimited || state.money >= def.cost;
                  const selected =
                    (state.toolMode === 'build' || state.toolMode === 'road_drag') &&
                    state.selectedBuildType === def.id;

                  return (
                    <button
                      key={def.id}
                      className={`build-card ${selected ? 'selected' : ''} ${!unlocked ? 'locked' : ''} ${
                        unlocked && !affordable ? 'unaffordable' : ''
                      }`}
                      onClick={() => selectBuildType(def.id)}
                      title={`${def.name} — ${def.description}`}
                    >
                      <div className="card-swatch" style={{ background: def.color }}>
                        {unlocked ? (
                          <Building size={14} color="#0f172a" />
                        ) : (
                          <Lock size={14} color="#0f172a" />
                        )}
                      </div>
                      <div className="card-info">
                        <div className="card-title">{def.shortName}</div>
                        <div className="card-cost">
                          {unlocked
                            ? unlimited
                              ? 'Free'
                              : def.isRoad || def.isRail
                                ? `$${getRoadProfile(def.id).costPerUnit}/u`
                                : `$${def.cost.toLocaleString()}`
                            : `Stage ${def.unlockStage}`}
                        </div>
                        <div className="card-stat">{unlocked ? quickStat(def) : 'Locked'}</div>
                      </div>
                    </button>
                  );
                })}
          </div>
        </div>
        <button
          className="dock-collapse-btn"
          onClick={() => setDockCollapsed(true)}
          title="Hide construction palette"
          aria-label="Hide construction palette"
          aria-expanded="true"
          aria-controls="construction-dock-wrapper"
        >
          <ChevronDown size={15} />
        </button>
      </div>
      )}
    </div>
  );
};
