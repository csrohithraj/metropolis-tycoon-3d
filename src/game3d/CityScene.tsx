import React, { useCallback, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useGame } from '../app/GameContext';
import { createShowcaseCityEntities } from '../systems/simulation';
import { computeNightFactor } from './textures';
import { SkyAndLighting } from './SkyAndLighting';
import { Terrain } from './Terrain';
import { CameraRig } from './CameraRig';
import { GridOverlay } from './GridOverlay';
import { CityObjects } from './CityObjects';
import { PlacementPreview } from './PlacementPreview';
import { AnimatedLife } from './AnimatedLife';

export const CityScene: React.FC = () => {
  const { state, dispatch, placeAt, demolishAt } = useGame();
  const [contextLost, setContextLost] = useState(false);

  const showcaseEntities = useMemo(() => createShowcaseCityEntities(), []);
  const activeEntities = state.screen === 'menu' ? showcaseEntities : state.entities;
  const activeTimeOfDay = state.screen === 'menu' ? 16.9 : state.settings.timeOfDay; // Warm golden showcase hour!
  const nightFactor = computeNightFactor(activeTimeOfDay);

  const handleHoverCell = useCallback(
    (cell: { gx: number; gz: number } | null) => {
      dispatch({ type: 'SET_HOVERED_CELL', cell });
    },
    [dispatch]
  );

  const handleCellClick = useCallback(
    (gx: number, gz: number) => {
      if (state.screen !== 'playing' || state.pausedMenuOpen) return;
      if (state.toolMode === 'build') {
        placeAt(gx, gz);
      } else if (state.toolMode === 'bulldoze') {
        demolishAt(gx, gz);
      } else {
        const hit = state.entities.find((e) => e.gx === gx && e.gz === gz);
        dispatch({ type: 'SELECT_ENTITY', entityId: hit ? hit.id : null });
      }
    },
    [state.screen, state.pausedMenuOpen, state.toolMode, state.entities, placeAt, demolishAt, dispatch]
  );

  if (contextLost) {
    return (
      <div className="webgl-fallback">
        <h2>3D Display Interrupted</h2>
        <p>Your browser paused the WebGL graphics context. Click below to restore the city view.</p>
        <button className="btn btn-primary" onClick={() => setContextLost(false)}>
          Restore 3D Scene
        </button>
      </div>
    );
  }

  const dpr: [number, number] =
    state.settings.quality === 'high'
      ? [1, 2]
      : state.settings.quality === 'medium'
        ? [1, 1.5]
        : [0.85, 1];

  return (
    <div
      className={`scene-container ${
        state.screen === 'playing' && state.toolMode === 'bulldoze'
          ? 'cursor-bulldoze'
          : state.screen === 'playing' && state.toolMode === 'build'
            ? 'cursor-build'
            : ''
      }`}
    >
      <Canvas
        shadows={state.settings.quality !== 'low'}
        dpr={dpr}
        camera={{ fov: 44, near: 0.5, far: 300, position: [24, 24, 28] }}
        gl={{ antialias: state.settings.quality !== 'low', powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
        }}
      >
        <SkyAndLighting timeOfDay={activeTimeOfDay} quality={state.settings.quality} />
        <Terrain timeOfDay={activeTimeOfDay} />
        <CityObjects
          entities={activeEntities}
          nightFactor={nightFactor}
          selectedEntityId={state.screen === 'playing' ? state.selectedEntityId : null}
        />
        <AnimatedLife
          entities={activeEntities}
          nightFactor={nightFactor}
          paused={state.screen === 'playing' && (state.speed === 0 || state.pausedMenuOpen)}
        />
        <GridOverlay
          visible={state.screen === 'playing' && state.settings.showGrid}
          enabled={state.screen === 'playing' && !state.pausedMenuOpen}
          toolMode={state.toolMode}
          onHoverCell={handleHoverCell}
          onCellClick={handleCellClick}
        />
        {state.screen === 'playing' && !state.pausedMenuOpen && (
          <PlacementPreview
            hoveredCell={state.hoveredCell}
            toolMode={state.toolMode}
            selectedBuildType={state.selectedBuildType}
            rotation={state.buildRotation}
            entities={state.entities}
            money={state.money}
            unlockedStages={state.unlockedStages}
          />
        )}
        <CameraRig
          screen={state.screen}
          toolMode={state.toolMode}
          resetTrigger={state.cameraResetTrigger}
        />
      </Canvas>
    </div>
  );
};
