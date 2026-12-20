import React, { useState } from 'react';
import {
  Building,
  Factory,
  Hammer,
  Home,
  Lock,
  MousePointer2,
  RotateCw,
  Route,
  Store,
  Trees,
  X,
} from 'lucide-react';
import { useGame } from '../app/GameContext';
import { BUILDINGS_BY_CATEGORY, BUILDING_CATALOG, CATEGORY_ORDER } from '../data/buildings';
import { CATEGORY_LABELS } from '../data/constants';
import { BuildingCategory, BuildingDefinition } from '../types/game';

const CATEGORY_ICONS: Record<BuildingCategory, React.ReactNode> = {
  roads: <Route size={15} />,
  residential: <Home size={15} />,
  commercial: <Store size={15} />,
  industrial: <Factory size={15} />,
  infrastructure: <Trees size={15} />,
};

function quickStat(def: BuildingDefinition): string {
  if (def.housing > 0) return `+${def.housing} pop`;
  if (def.category === 'commercial') return `+${def.jobs} jobs • $${def.taxIncome}`;
  if (def.category === 'industrial') return `+${def.jobs} jobs • $${def.taxIncome}`;
  if (def.serviceType === 'landmark') return `+$${def.taxIncome} • +${def.happinessBonus} hap`;
  if (def.happinessBonus > 0) return `+${def.happinessBonus} hap`;
  if (def.isRoad) return 'Roadway';
  return `-$${def.upkeep}/day`;
}

export const BuildPalette: React.FC = () => {
  const { state, selectBuildType, setToolMode, rotateBuild } = useGame();
  const [activeCategory, setActiveCategory] = useState<BuildingCategory>('roads');

  const items = BUILDINGS_BY_CATEGORY[activeCategory];
  const activeBuild = state.selectedBuildType ? BUILDING_CATALOG[state.selectedBuildType] : null;

  return (
    <div className="build-dock-wrapper">
      {/* Contextual helper pill */}
      {state.toolMode === 'build' && activeBuild && (
        <div className="context-hint">
          <span className="hint-dot" style={{ background: activeBuild.color }} />
          <strong>{activeBuild.name}</strong>
          <span className="hint-cost">${activeBuild.cost.toLocaleString()}</span>
          <span className="hint-sep">•</span>
          <span>Click grid to place • R rotate ({state.buildRotation * 90}°) • Right-drag orbit • Esc cancel</span>
          <button className="hint-close" onClick={() => setToolMode('select')} title="Cancel placement (Esc)">
            <X size={13} />
          </button>
        </div>
      )}
      {state.toolMode === 'bulldoze' && (
        <div className="context-hint danger">
          <Hammer size={13} />
          <strong>Bulldoze Mode</strong>
          <span className="hint-sep">•</span>
          <span>Click any building or road to demolish (50% refund) • Esc cancel</span>
          <button className="hint-close" onClick={() => setToolMode('select')} title="Cancel bulldoze (Esc)">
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
            title="Inspect / Select Building (V)"
          >
            <MousePointer2 size={16} />
            <span>Select</span>
          </button>
          <button
            className={`rail-btn rail-danger ${state.toolMode === 'bulldoze' ? 'active' : ''}`}
            onClick={() => setToolMode(state.toolMode === 'bulldoze' ? 'select' : 'bulldoze')}
            title="Demolish (B)"
          >
            <Hammer size={16} />
            <span>Demolish</span>
          </button>
          <button
            className="rail-btn"
            onClick={rotateBuild}
            disabled={state.toolMode !== 'build'}
            title="Rotate Preview (R)"
          >
            <RotateCw size={16} />
            <span>{state.buildRotation * 90}°</span>
          </button>
        </div>

        {/* Main category & building cards */}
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
            {items.map((def) => {
              const unlocked = state.unlockedStages.includes(def.unlockStage);
              const affordable = state.money >= def.cost;
              const selected = state.toolMode === 'build' && state.selectedBuildType === def.id;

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
                    {unlocked ? <Building size={14} color="#0f172a" /> : <Lock size={14} color="#0f172a" />}
                  </div>
                  <div className="card-info">
                    <div className="card-title">{def.shortName}</div>
                    <div className="card-cost">
                      {unlocked ? `$${def.cost.toLocaleString()}` : `Stage ${def.unlockStage}`}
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
