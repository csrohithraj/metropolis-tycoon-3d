import React, { useState } from 'react';
import {
  Building,
  Bus,
  Factory,
  Hammer,
  Home,
  LayoutGrid,
  Lock,
  MapPin,
  MousePointer2,
  RotateCw,
  Route,
  ShieldPlus,
  Store,
  Trees,
  X,
  Zap,
} from 'lucide-react';
import { useGame } from '../app/GameContext';
import { BUILDINGS_BY_CATEGORY, BUILDING_CATALOG, CATEGORY_ORDER } from '../data/buildings';
import { CATEGORY_LABELS, ZONE_COST, ZONE_META } from '../data/constants';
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
  if (def.isRoad) return `Cap ${def.roadCapacity ?? 18}`;
  if (def.isRail) return 'Rail Line';
  if (def.transitBonus) return `Transit +${def.transitBonus}`;
  if (def.healthcareBoost) return `Health +${def.healthcareBoost}`;
  if (def.educationBoost) return `Edu +${def.educationBoost}`;
  if (def.safetyBoost) return `Safety +${def.safetyBoost}`;
  if (def.happinessBonus > 0) return `Hap +${def.happinessBonus}`;
  return `-$${def.upkeep}/d`;
}

export const BuildPalette: React.FC = () => {
  const { state, dispatch, selectBuildType, selectZoneType, setToolMode, rotateBuild } = useGame();
  const [activeCategory, setActiveCategory] = useState<BuildingCategory>('roads');

  const items = BUILDINGS_BY_CATEGORY[activeCategory];
  const activeBuild = state.selectedBuildType ? BUILDING_CATALOG[state.selectedBuildType] : null;
  const unlockAll = state.mode === 'sandbox' && state.sandboxOptions.unlockAllBuildings;
  const unlimited = state.mode === 'sandbox' && state.sandboxOptions.unlimitedMoney;

  return (
    <div className="build-dock-wrapper">
      {/* Contextual helper pill */}
      {(state.toolMode === 'build' || state.toolMode === 'road_drag') && activeBuild && (
        <div className="context-hint">
          <span className="hint-dot" style={{ background: activeBuild.color }} />
          <strong>{activeBuild.name}</strong>
          <span className="hint-cost">{unlimited ? 'Free' : `$${activeBuild.cost.toLocaleString()}`}</span>
          <span className="hint-sep">•</span>
          <span>
            {state.toolMode === 'road_drag'
              ? 'Click & drag to build straight/L-shaped segments (bridges over water!) • Right-drag orbit'
              : `Click tile to place • R rotate (${state.buildRotation * 90}°) • Right-drag orbit`}
          </span>
          <button className="hint-close" onClick={() => setToolMode('select')} title="Cancel (Esc)">
            <X size={13} />
          </button>
        </div>
      )}
      {state.toolMode === 'zone' && (
        <div className="context-hint">
          <span className="hint-dot" style={{ background: ZONE_META[state.selectedZoneType].color }} />
          <strong>Zone: {ZONE_META[state.selectedZoneType].label}</strong>
          <span className="hint-cost">${ZONE_COST[state.selectedZoneType]}/tile</span>
          <span className="hint-sep">•</span>
          <span>Click &amp; drag rectangle near roads to zone land</span>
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
            onClick={rotateBuild}
            disabled={state.toolMode !== 'build' && state.toolMode !== 'road_drag'}
            title="Rotate (R)"
          >
            <RotateCw size={14} />
            <span>{state.buildRotation * 90}°</span>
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
                          {unlocked ? (unlimited ? 'Free' : `$${def.cost.toLocaleString()}`) : `Stage ${def.unlockStage}`}
                        </div>
                        <div className="card-stat">{unlocked ? quickStat(def) : 'Locked'}</div>
                      </div>
                    </button>
                  );
                })}
          </div>
        </div>
      </div>
    </div>
  );
};
