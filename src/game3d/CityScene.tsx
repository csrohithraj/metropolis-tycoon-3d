import React, { useCallback, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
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
import { TrafficAndCitizens } from './TrafficAndCitizens';

export const CityScene: React.FC = () => {
  const {
    state,
    dispatch,
    placeAt,
    placeRoadDrag,
    paintZoneRect,
    paintDistrictRect,
    demolishAt,
  } = useGame();
  const [contextLost, setContextLost] = useState(false);
  const followPoseRef = useRef<{ pos: THREE.Vector3; dir: THREE.Vector3 } | null>(null);

  const showcaseEntities = useMemo(() => createShowcaseCityEntities(), []);
  const isMenu = state.screen === 'menu';
  const activeEntities = isMenu ? showcaseEntities : state.entities;
  const activeMapId = isMenu ? 'harbor_bay' : state.mapId;
  const activeTime = isMenu ? 17.1 : state.settings.timeOfDay; // Warm cinematic golden hour!
  const activeWeather = isMenu ? 'clear' : state.settings.weather;
  const activeSeason = isMenu ? 'summer' : state.settings.season;
  const nightFactor = computeNightFactor(activeTime);

  const selectedEntity = useMemo(
    () => state.entities.find((e) => e.id === state.selectedEntityId) ?? null,
    [state.entities, state.selectedEntityId]
  );

  const handleHoverCell = useCallback(
    (cell: { gx: number; gz: number } | null) => {
      dispatch({ type: 'SET_HOVERED_CELL', cell });
    },
    [dispatch]
  );

  const handleCellDown = useCallback(
    (gx: number, gz: number) => {
      if (state.screen !== 'playing' || state.pausedMenuOpen) return;
      dispatch({ type: 'SET_DRAG_START', cell: { gx, gz } });
    },
    [state.screen, state.pausedMenuOpen, dispatch]
  );

  const handleCellUp = useCallback(
    (gx: number, gz: number) => {
      if (state.screen !== 'playing' || state.pausedMenuOpen) return;
      const start = state.dragStartCell ?? { gx, gz };
      if (state.toolMode === 'road_drag') {
        placeRoadDrag(start, { gx, gz });
      } else if (state.toolMode === 'zone') {
        paintZoneRect(start, { gx, gz });
      } else if (state.toolMode === 'district') {
        paintDistrictRect(start, { gx, gz });
      }
      dispatch({ type: 'SET_DRAG_START', cell: null });
    },
    [
      state.screen,
      state.pausedMenuOpen,
      state.dragStartCell,
      state.toolMode,
      placeRoadDrag,
      paintZoneRect,
      paintDistrictRect,
      dispatch,
    ]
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

  const handleFollowPose = useCallback((pos: THREE.Vector3, dir: THREE.Vector3) => {
    if (!followPoseRef.current) {
      followPoseRef.current = { pos: pos.clone(), dir: dir.clone() };
    } else {
      followPoseRef.current.pos.copy(pos);
      followPoseRef.current.dir.copy(dir);
    }
  }, []);

  if (contextLost) {
    return (
      <div className="webgl-fallback">
        <h2>3D Display Interrupted</h2>
        <p>Your browser paused WebGL rendering. Click below to restore the city view.</p>
        <button className="btn btn-primary" onClick={() => setContextLost(false)}>
          Restore 3D Scene
        </button>
      </div>
    );
  }

  const dpr: [number, number] =
    state.settings.quality === 'ultra'
      ? [1, 2]
      : state.settings.quality === 'high'
        ? [1, 1.75]
        : state.settings.quality === 'medium'
          ? [1, 1.25]
          : [0.8, 1];

  return (
    <div
      className={`scene-container ${
        state.screen === 'playing' && state.toolMode === 'bulldoze'
          ? 'cursor-bulldoze'
          : state.screen === 'playing' &&
              (state.toolMode === 'build' || state.toolMode === 'road_drag' || state.toolMode === 'zone' || state.toolMode === 'district')
            ? 'cursor-build'
            : ''
      }`}
    >
      <Canvas
        shadows={state.settings.quality !== 'low'}
        dpr={dpr}
        camera={{ fov: 44, near: 0.4, far: 420, position: [28, 30, 34] }}
        gl={{
          antialias: state.settings.quality !== 'low',
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
        }}
      >
        <SkyAndLighting timeOfDay={activeTime} quality={state.settings.quality} weather={activeWeather} />
        <Terrain mapId={activeMapId} timeOfDay={activeTime} season={activeSeason} quality={state.settings.quality} />
        <CityObjects
          entities={activeEntities}
          zones={isMenu ? {} : state.zones}
          districts={isMenu ? [] : state.districts}
          mapId={activeMapId}
          nightFactor={nightFactor}
          selectedEntityId={isMenu ? null : state.selectedEntityId}
          overlayMode={isMenu ? 'none' : state.overlayMode}
          roadCongestion={isMenu ? {} : state.metrics.traffic.roadCongestion}
        />
        <TrafficAndCitizens
          entities={activeEntities}
          mapId={activeMapId}
          nightFactor={nightFactor}
          weather={activeWeather}
          roadCongestion={isMenu ? {} : state.metrics.traffic.roadCongestion}
          paused={!isMenu && (state.speed === 0 || state.pausedMenuOpen)}
          followVehicleId={isMenu ? null : state.followVehicleId}
          onFollowPose={handleFollowPose}
        />
        <GridOverlay
          visible={!isMenu && state.settings.showGrid}
          enabled={!isMenu && !state.pausedMenuOpen}
          mapId={activeMapId}
          toolMode={state.toolMode}
          unlockedSectors={state.unlockedSectors}
          onHoverCell={handleHoverCell}
          onCellDown={handleCellDown}
          onCellUp={handleCellUp}
          onCellClick={handleCellClick}
        />
        {!isMenu && !state.pausedMenuOpen && (
          <PlacementPreview
            hoveredCell={state.hoveredCell}
            dragStartCell={state.dragStartCell}
            toolMode={state.toolMode}
            selectedBuildType={state.selectedBuildType}
            selectedZoneType={state.selectedZoneType}
            rotation={state.buildRotation}
            entities={state.entities}
            mapId={activeMapId}
            money={state.money}
            unlimitedMoney={state.mode === 'sandbox' && state.sandboxOptions.unlimitedMoney}
            unlockedStages={state.unlockedStages}
            unlockAllBuildings={state.mode === 'sandbox' && state.sandboxOptions.unlockAllBuildings}
            unlockedSectors={state.unlockedSectors}
          />
        )}
        <CameraRig
          screen={state.screen}
          toolMode={state.toolMode}
          cameraPreset={state.cameraPreset}
          presetTrigger={state.cameraPresetTrigger}
          resetTrigger={state.cameraResetTrigger}
          selectedEntity={selectedEntity}
          followPoseRef={followPoseRef}
        />
      </Canvas>
    </div>
  );
};
