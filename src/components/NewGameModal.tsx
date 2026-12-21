import React, { useState } from 'react';
import { Compass, Map as MapIcon, Play, Sparkles, Wrench, X } from 'lucide-react';
import { useGame } from '../app/GameContext';
import { MAPS } from '../data/maps';
import { SCENARIOS } from '../data/scenarios';
import { GameMode, MapId } from '../types/game';

export const NewGameModal: React.FC = () => {
  const { state, dispatch, startNewGame } = useGame();
  const [mode, setMode] = useState<GameMode>('career');
  const [mapId, setMapId] = useState<MapId>('harbor_bay');
  const [scenarioId, setScenarioId] = useState<string>(SCENARIOS[0].id);
  const [cityName, setCityName] = useState('Harborview');
  const [startingMoney, setStartingMoney] = useState(250000);
  const [unlimitedMoney, setUnlimitedMoney] = useState(false);
  const [unlockAllBuildings, setUnlockAllBuildings] = useState(true);
  const [unlockAllSectors, setUnlockAllSectors] = useState(true);

  if (!state.newGameModalOpen) return null;

  const handleLaunch = () => {
    startNewGame({
      mode,
      mapId,
      scenarioId: mode === 'scenario' ? scenarioId : null,
      cityName: cityName.trim() || 'New Metropolis',
      sandboxOptions: {
        startingMoney,
        unlimitedMoney,
        unlockAllBuildings,
        unlockAllSectors,
      },
      activeSlot: state.activeSlot,
    });
  };

  return (
    <div
      className="modal-backdrop"
      onClick={() => dispatch({ type: 'TOGGLE_NEW_GAME_MODAL', open: false })}
    >
      <div className="modal-card modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <MapIcon size={20} color="#38bdf8" />
            <h3>Create New City</h3>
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

        {/* City Name */}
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

        {/* Scenario Mode Cards */}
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
            <div className="field-label">Select Starting Map</div>
            <div className="selection-grid cols-3">
              {MAPS.map((m) => (
                <button
                  key={m.id}
                  className={`choice-card ${mapId === m.id ? 'selected' : ''}`}
                  onClick={() => setMapId(m.id)}
                >
                  <div className="choice-top">
                    <span className="map-dot" style={{ background: m.accentColor }} />
                    <strong>{m.name}</strong>
                  </div>
                  <p>{m.subtitle}</p>
                  <div className="choice-meta">
                    <span>{m.difficulty}</span>
                    <span>Water: {m.waterCoverage}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {/* Sandbox options */}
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
                <span>Unlock All 9 Land Sectors</span>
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
            Start {mode === 'career' ? 'Career' : mode === 'sandbox' ? 'Sandbox' : 'Scenario'}
          </button>
        </div>
      </div>
    </div>
  );
};
