import React, { useState } from 'react';
import { Compass, Dices, Map as MapIcon, Play, Sparkles, Wrench, X } from 'lucide-react';
import { useGame } from '../app/GameContext';
import { WORLD_LAYOUT_META } from '../terrain/heightfield';
import { SCENARIOS } from '../data/scenarios';
import { GameMode, MapId } from '../types/game';
import { WorldGenConfig, WorldLayoutType } from '../types/terrain';

const LAYOUT_ORDER: WorldLayoutType[] = [
  'large_mainland',
  'coastal_mainland',
  'island_chain',
  'central_island',
  'archipelago',
];

function layoutToLegacyMapId(layout: WorldLayoutType): MapId {
  if (layout === 'large_mainland') return 'twin_rivers';
  if (layout === 'central_island') return 'highland_mesa';
  return 'harbor_bay';
}

export const NewGameModal: React.FC = () => {
  const { state, dispatch, startNewGame } = useGame();
  const [mode, setMode] = useState<GameMode>('career');
  const [scenarioId, setScenarioId] = useState<string>(SCENARIOS[0].id);
  const [cityName, setCityName] = useState('Harborview');

  // Stage 2 World Generation Parameters
  const [layout, setLayout] = useState<WorldLayoutType>('coastal_mainland');
  const [worldSize, setWorldSize] = useState<96 | 128 | 160>(128);
  const [seed, setSeed] = useState<number>(1042);
  const [terrainVariation, setTerrainVariation] = useState<number>(0.9);
  const [islandCount, setIslandCount] = useState<number>(4);
  const [waterCoverage, setWaterCoverage] = useState<number>(0.36);
  const [elevationScale, setElevationScale] = useState<number>(1.0);

  const [startingMoney, setStartingMoney] = useState(250000);
  const [unlimitedMoney, setUnlimitedMoney] = useState(false);
  const [unlockAllBuildings, setUnlockAllBuildings] = useState(true);
  const [unlockAllSectors, setUnlockAllSectors] = useState(true);

  if (!state.newGameModalOpen) return null;

  const handleLayoutPick = (next: WorldLayoutType) => {
    setLayout(next);
    const meta = WORLD_LAYOUT_META[next];
    setWaterCoverage(meta.defaultWater);
    setIslandCount(meta.defaultIslands);
  };

  const handleLaunch = () => {
    const worldConfig: WorldGenConfig = {
      layout,
      worldSize,
      seed: Number.isFinite(seed) ? Math.floor(seed) : 1042,
      terrainVariation,
      islandCount,
      waterCoverage,
      elevationScale,
      legacyMapId: layoutToLegacyMapId(layout),
    };
    startNewGame({
      mode,
      mapId: layoutToLegacyMapId(layout),
      scenarioId: mode === 'scenario' ? scenarioId : null,
      cityName: cityName.trim() || 'New Metropolis',
      worldConfig,
      sandboxOptions: {
        startingMoney,
        unlimitedMoney,
        unlockAllBuildings,
        unlockAllSectors,
      },
      activeSlot: state.activeSlot,
    });
  };

  const showIslandsSlider = layout === 'island_chain' || layout === 'archipelago';

  return (
    <div
      className="modal-backdrop"
      onClick={() => dispatch({ type: 'TOGGLE_NEW_GAME_MODAL', open: false })}
    >
      <div className="modal-card modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <MapIcon size={20} color="#38bdf8" />
            <h3>Create New World &amp; City</h3>
          </div>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_NEW_GAME_MODAL', open: false })}
            aria-label="Close new city modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Selector */}
        <div className="segmented-control seg-3">
          <button className={mode === 'career' ? 'active' : ''} onClick={() => setMode('career')}>
            <Compass size={14} /> Career
          </button>
          <button className={mode === 'sandbox' ? 'active' : ''} onClick={() => setMode('sandbox')}>
            <Wrench size={14} /> Sandbox
          </button>
          <button className={mode === 'scenario' ? 'active' : ''} onClick={() => setMode('scenario')}>
            <Sparkles size={14} /> Scenarios
          </button>
        </div>

        <label className="field-group">
          <span className="field-label">City Name</span>
          <input
            type="text"
            className="text-input"
            maxLength={28}
            value={cityName}
            onChange={(e) => setCityName(e.target.value)}
            placeholder="Enter city name..."
          />
        </label>

        {mode === 'scenario' ? (
          <div className="selection-grid">
            {SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                className={`choice-card ${scenarioId === sc.id ? 'selected' : ''}`}
                onClick={() => {
                  setScenarioId(sc.id);
                  setCityName(sc.name);
                }}
              >
                <div className="choice-top">
                  <strong>{sc.name}</strong>
                  <span className={`diff-pill diff-${sc.difficulty.toLowerCase()}`}>
                    {sc.difficulty}
                  </span>
                </div>
                <p>{sc.description}</p>
                <div className="choice-meta">
                  <span>Start: ${sc.startingMoney.toLocaleString()}</span>
                  <span>Stage {sc.startingStage}</span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="field-label">World Layout (Real Playable Terrain &amp; Islands)</div>
            <div className="selection-grid cols-3">
              {LAYOUT_ORDER.map((id) => {
                const m = WORLD_LAYOUT_META[id];
                return (
                  <button
                    key={id}
                    className={`choice-card ${layout === id ? 'selected' : ''}`}
                    onClick={() => handleLayoutPick(id)}
                  >
                    <div className="choice-top">
                      <span className="map-dot" style={{ background: m.accent }} />
                      <strong>{m.name}</strong>
                    </div>
                    <p>{m.subtitle}</p>
                    <div className="choice-meta">
                      <span>Water: {Math.round(m.defaultWater * 100)}%</span>
                      <span>{id === 'island_chain' || id === 'archipelago' ? `${m.defaultIslands} Isles` : 'Connected'}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="sandbox-box">
              <div className="worldgen-row">
                <div className="field-group">
                  <span className="field-label">World Size</span>
                  <div className="segmented-control seg-3">
                    {([96, 128, 160] as Array<96 | 128 | 160>).map((sz) => (
                      <button
                        key={sz}
                        className={worldSize === sz ? 'active' : ''}
                        onClick={() => setWorldSize(sz)}
                      >
                        {sz}×{sz}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field-group">
                  <span className="field-label">Deterministic Seed</span>
                  <div className="seed-input-row">
                    <input
                      type="number"
                      className="text-input"
                      value={seed}
                      onChange={(e) => setSeed(Number(e.target.value) || 0)}
                    />
                    <button
                      className="btn btn-glass btn-sm"
                      onClick={() => setSeed(Math.floor(Math.random() * 99999))}
                      title="Randomize seed"
                    >
                      <Dices size={14} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="worldgen-sliders">
                <div className="setting-col">
                  <div className="setting-label-row">
                    <span>Terrain Variation</span>
                    <strong>{Math.round(terrainVariation * 100)}%</strong>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.6}
                    step={0.05}
                    value={terrainVariation}
                    onChange={(e) => setTerrainVariation(parseFloat(e.target.value))}
                  />
                </div>
                <div className="setting-col">
                  <div className="setting-label-row">
                    <span>Water Coverage</span>
                    <strong>{Math.round(waterCoverage * 100)}%</strong>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={0.78}
                    step={0.02}
                    value={waterCoverage}
                    onChange={(e) => setWaterCoverage(parseFloat(e.target.value))}
                  />
                </div>
                <div className="setting-col">
                  <div className="setting-label-row">
                    <span>Elevation Scale</span>
                    <strong>{Math.round(elevationScale * 100)}%</strong>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    value={elevationScale}
                    onChange={(e) => setElevationScale(parseFloat(e.target.value))}
                  />
                </div>
                {showIslandsSlider && (
                  <div className="setting-col">
                    <div className="setting-label-row">
                      <span>Target Island Count</span>
                      <strong>{islandCount}</strong>
                    </div>
                    <input
                      type="range"
                      min={layout === 'archipelago' ? 4 : 2}
                      max={layout === 'archipelago' ? 9 : 6}
                      step={1}
                      value={islandCount}
                      onChange={(e) => setIslandCount(Number(e.target.value))}
                    />
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {mode === 'sandbox' && (
          <div className="sandbox-box">
            <div className="setting-col">
              <div className="setting-label-row">
                <span>Starting Treasury</span>
                <strong>{unlimitedMoney ? 'Unlimited' : `$${startingMoney.toLocaleString()}`}</strong>
              </div>
              <input
                type="range"
                min={50000}
                max={1000000}
                step={25000}
                disabled={unlimitedMoney}
                value={startingMoney}
                onChange={(e) => setStartingMoney(Number(e.target.value))}
              />
            </div>
            <div className="sandbox-toggles">
              <label className="setting-row">
                <span>Unlimited Money</span>
                <input
                  type="checkbox"
                  checked={unlimitedMoney}
                  onChange={(e) => setUnlimitedMoney(e.target.checked)}
                />
              </label>
              <label className="setting-row">
                <span>Unlock All Buildings</span>
                <input
                  type="checkbox"
                  checked={unlockAllBuildings}
                  onChange={(e) => setUnlockAllBuildings(e.target.checked)}
                />
              </label>
              <label className="setting-row">
                <span>Unlock All Sectors</span>
                <input
                  type="checkbox"
                  checked={unlockAllSectors}
                  onChange={(e) => setUnlockAllSectors(e.target.checked)}
                />
              </label>
            </div>
          </div>
        )}

        <div className="modal-actions">
          <button
            className="btn btn-ghost"
            onClick={() => dispatch({ type: 'TOGGLE_NEW_GAME_MODAL', open: false })}
          >
            Cancel
          </button>
          <button className="btn btn-primary" onClick={handleLaunch}>
            <Play size={16} />
            Generate &amp; Start
          </button>
        </div>
      </div>
    </div>
  );
};
