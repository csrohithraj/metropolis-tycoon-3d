import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { useGame } from '../app/GameContext';
import { createFreeformShowcaseCity } from '../construction/migration';
import { findSnapPoint, isTunnelSegment, validateProposedRoad } from '../construction/roadNetwork';
import { validateBuildingFootprint } from '../construction/footprintValidation';
import { DEFAULT_WORLD_GEN, createTerrainField } from '../terrain/heightfield';
import { createInitialEnvironmentState } from '../terrain/environmentSim';
import { Vec2 } from '../types/construction';
import { computeNightFactor } from './textures';
import { SkyAndLighting } from './SkyAndLighting';
import { Terrain } from './Terrain';
import { TerrainBrushPreview } from './TerrainBrushPreview';
import { CameraRig } from './CameraRig';
import { FreeformRoads } from './FreeformRoads';
import { FreeformBuildings } from './FreeformBuildings';
import { FreeformPlots } from './FreeformPlots';
import { FreeformPreview } from './FreeformPreview';
import { FreeformInteraction } from './FreeformInteraction';
import { TrafficAndCitizens } from './TrafficAndCitizens';

export const CityScene: React.FC = () => {
  const {
    state,
    terrainField,
    dispatch,
    addFreeformRoad,
    placeFreeformBuilding,
    demolishFreeformAt,
    terrainSculptStart,
    terrainSculptMove,
    terrainSculptEnd,
    setPlotZone,
  } = useGame();
  const [contextLost, setContextLost] = useState(false);
  const [undergroundView, setUndergroundView] = useState(false);
  const followPoseRef = useRef<{ pos: THREE.Vector3; dir: THREE.Vector3 } | null>(null);

  const menuTerrainField = useMemo(() => createTerrainField(DEFAULT_WORLD_GEN), []);
  const menuEnv = useMemo(() => createInitialEnvironmentState(), []);
  const showcaseCity = useMemo(() => createFreeformShowcaseCity(), []);
  const isMenu = state.screen === 'menu';
  const undergroundRoadCount = useMemo(
    () => Object.values(state.roadNetwork.segments).filter(isTunnelSegment).length,
    [state.roadNetwork]
  );
  const activeTerrainField = isMenu ? menuTerrainField : terrainField;
  const activeEnvironment = isMenu ? menuEnv : state.environment;
  const activeRoadNetwork = isMenu ? showcaseCity.roadNetwork : state.roadNetwork;
  const activeBuildings = isMenu ? showcaseCity.buildings : state.buildings;
  const activePlots = isMenu ? [] : state.plots;
  const activeMapId = isMenu ? 'harbor_bay' : state.mapId;
  const activeTime = isMenu ? 17.1 : state.settings.timeOfDay; // Warm cinematic golden hour!
  const activeWeather = isMenu ? 'clear' : state.settings.weather;
  const activeSeason = isMenu ? 'summer' : state.settings.season;
  const nightFactor = computeNightFactor(activeTime);
  const unlimitedMoney = state.mode === 'sandbox' && state.sandboxOptions.unlimitedMoney;

  useEffect(() => {
    if (isMenu || undergroundRoadCount === 0) setUndergroundView(false);
  }, [isMenu, undergroundRoadCount]);

  const selectedBuilding = useMemo(
    () => state.buildings.find((b) => b.id === state.selectedEntityId) ?? null,
    [state.buildings, state.selectedEntityId]
  );

  // Live snap result while in road drawing mode
  const snapResult = useMemo(() => {
    if (isMenu || state.toolMode !== 'road_drag' || !state.hoveredWorldPoint) return null;
    return findSnapPoint(state.hoveredWorldPoint, state.roadNetwork, {
      startPoint: state.roadDrawStart,
      snapToAngles: state.constructionOptions.snapToAngles || state.constructionOptions.roadDrawMode === 'angle',
      snapToGrid: state.constructionOptions.snapToGrid,
    });
  }, [
    isMenu,
    state.toolMode,
    state.hoveredWorldPoint,
    state.roadNetwork,
    state.roadDrawStart,
    state.constructionOptions.snapToAngles,
    state.constructionOptions.roadDrawMode,
    state.constructionOptions.snapToGrid,
  ]);

  // Live road validation for preview ribbon color
  const roadValidation = useMemo(() => {
    if (
      isMenu ||
      state.toolMode !== 'road_drag' ||
      !state.selectedBuildType ||
      !state.roadDrawStart ||
      !state.hoveredWorldPoint
    ) {
      return null;
    }
    const targetEnd = snapResult ? snapResult.point : state.hoveredWorldPoint;
    return validateProposedRoad(
      state.roadDrawStart,
      targetEnd,
      state.roadDrawControl,
      state.selectedBuildType,
      state.constructionOptions.roadWidthScale,
      state.constructionOptions.roadLaneOverride,
      state.roadNetwork,
      state.mapId,
      state.unlockedSectors,
      state.money,
      unlimitedMoney,
      state.constructionOptions.roadElevation
    );
  }, [
    isMenu,
    state.toolMode,
    state.selectedBuildType,
    state.roadDrawStart,
    state.roadDrawControl,
    state.hoveredWorldPoint,
    snapResult,
    state.constructionOptions.roadWidthScale,
    state.constructionOptions.roadLaneOverride,
    state.constructionOptions.roadElevation,
    state.roadNetwork,
    state.mapId,
    state.unlockedSectors,
    state.money,
    unlimitedMoney,
  ]);

  // Live building footprint validation & frontage-snapped angle preview
  const buildingPreview = useMemo(() => {
    if (isMenu || state.toolMode !== 'build' || !state.selectedBuildType || !state.hoveredWorldPoint) {
      return { validation: null, angle: state.buildingAngle };
    }
    const raw = validateBuildingFootprint(
      state.selectedBuildType,
      state.hoveredWorldPoint.x,
      state.hoveredWorldPoint.z,
      state.buildingAngle,
      state.buildings,
      state.roadNetwork,
      state.mapId,
      state.unlockedSectors,
      state.money,
      unlimitedMoney
    );
    const angle =
      state.constructionOptions.snapToRoadFrontage && raw.connectedRoadId
        ? raw.suggestedAngle
        : state.buildingAngle;
    const finalVal =
      angle !== state.buildingAngle
        ? validateBuildingFootprint(
            state.selectedBuildType,
            state.hoveredWorldPoint.x,
            state.hoveredWorldPoint.z,
            angle,
            state.buildings,
            state.roadNetwork,
            state.mapId,
            state.unlockedSectors,
            state.money,
            unlimitedMoney
          )
        : raw;
    return { validation: finalVal, angle };
  }, [
    isMenu,
    state.toolMode,
    state.selectedBuildType,
    state.hoveredWorldPoint,
    state.buildingAngle,
    state.buildings,
    state.roadNetwork,
    state.mapId,
    state.unlockedSectors,
    state.money,
    unlimitedMoney,
    state.constructionOptions.snapToRoadFrontage,
  ]);

  const handleHoverWorld = useCallback(
    (point: Vec2 | null) => {
      dispatch({ type: 'SET_HOVERED_WORLD', point });
    },
    [dispatch]
  );

  const handleHoverPlot = useCallback(
    (plotId: string | null) => {
      dispatch({ type: 'SET_HOVERED_PLOT', plotId });
    },
    [dispatch]
  );

  const handleWorldClick = useCallback(
    (pt: Vec2) => {
      if (state.screen !== 'playing' || state.pausedMenuOpen) return;

      if (state.toolMode === 'road_drag') {
        const snapped = findSnapPoint(pt, state.roadNetwork, {
          startPoint: state.roadDrawStart,
          snapToAngles: state.constructionOptions.snapToAngles || state.constructionOptions.roadDrawMode === 'angle',
          snapToGrid: state.constructionOptions.snapToGrid,
        }).point;

        if (!state.roadDrawStart) {
          dispatch({ type: 'SET_ROAD_DRAW', start: snapped, control: null });
          return;
        }
        if (state.constructionOptions.roadDrawMode === 'curve' && !state.roadDrawControl) {
          dispatch({ type: 'SET_ROAD_DRAW', start: state.roadDrawStart, control: snapped });
          return;
        }
        addFreeformRoad(state.roadDrawStart, snapped, state.roadDrawControl);
        return;
      }

      if (state.toolMode === 'build') {
        placeFreeformBuilding(pt);
        return;
      }

      if (state.toolMode === 'bulldoze') {
        demolishFreeformAt(pt);
      }
    },
    [
      state.screen,
      state.pausedMenuOpen,
      state.toolMode,
      state.roadNetwork,
      state.roadDrawStart,
      state.roadDrawControl,
      state.constructionOptions.snapToAngles,
      state.constructionOptions.roadDrawMode,
      state.constructionOptions.snapToGrid,
      dispatch,
      addFreeformRoad,
      placeFreeformBuilding,
      demolishFreeformAt,
    ]
  );

  const handleRightClickCancel = useCallback(() => {
    if (state.roadDrawStart || state.roadDrawControl) {
      dispatch({ type: 'SET_ROAD_DRAW', start: null, control: null });
    }
  }, [state.roadDrawStart, state.roadDrawControl, dispatch]);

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
        state.screen === 'playing' && !undergroundView && state.toolMode === 'bulldoze'
          ? 'cursor-bulldoze'
          : state.screen === 'playing' && !undergroundView &&
              (state.toolMode === 'build' || state.toolMode === 'road_drag' || state.toolMode === 'zone' || state.toolMode === 'district' || state.toolMode === 'terrain')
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
        <SkyAndLighting
          timeOfDay={activeTime}
          quality={state.settings.quality}
          weather={activeWeather}
          environment={activeEnvironment}
        />
        <Terrain
          terrainField={activeTerrainField}
          terrainVersion={isMenu ? 1 : state.terrainVersion}
          mapId={activeMapId}
          timeOfDay={activeTime}
          season={activeSeason}
          quality={state.settings.quality}
          environment={activeEnvironment}
          undergroundView={undergroundView && !isMenu}
        />

        {/* Stage 1 Freeform Continuous Spline Roads + Stage 2 Wet Asphalt Sheen */}
        <FreeformRoads
          network={activeRoadNetwork}
          nightFactor={nightFactor}
          selectedSegmentId={isMenu ? null : state.selectedRoadSegmentId}
          overlayMode={isMenu ? 'none' : state.overlayMode}
          roadCongestion={isMenu ? {} : state.metrics.traffic.roadCongestion}
          wetness={activeEnvironment.wetness}
          undergroundView={undergroundView && !isMenu}
        />

        {/* Stage 1 Individual Footprint Buildings w/ Deep Terrain Foundations */}
        {!undergroundView && (
          <FreeformBuildings
            buildings={activeBuildings}
            nightFactor={nightFactor}
            selectedBuildingId={isMenu ? null : state.selectedEntityId}
            overlayMode={isMenu ? 'none' : state.overlayMode}
          />
        )}

        {/* Stage 1 Street-Aligned Urban Plots */}
        {!isMenu && !undergroundView && (
          <FreeformPlots
            plots={activePlots}
            toolMode={state.toolMode}
            overlayMode={state.overlayMode}
            hoveredPlotId={state.hoveredPlotId}
            showPlots={state.constructionOptions.showPlots}
          />
        )}

        {/* Spline-Following Vehicles & Citizens */}
        <TrafficAndCitizens
          roadNetwork={activeRoadNetwork}
          buildings={activeBuildings}
          nightFactor={nightFactor}
          weather={activeWeather}
          roadCongestion={isMenu ? {} : state.metrics.traffic.roadCongestion}
          paused={!isMenu && (state.speed === 0 || state.pausedMenuOpen)}
          followVehicleId={isMenu ? null : state.followVehicleId}
          onFollowPose={handleFollowPose}
          undergroundView={undergroundView && !isMenu}
          onTrafficUpdate={
            isMenu
              ? undefined
              : (traffic) => dispatch({ type: 'UPDATE_LIVE_TRAFFIC', traffic })
          }
        />

        {/* Continuous Freeform Pointer Interaction */}
        {!undergroundView && (
          <FreeformInteraction
            enabled={!isMenu && !state.pausedMenuOpen}
            showGrid={!isMenu && state.settings.showGrid}
            worldHalf={activeTerrainField.playableHalf}
            toolMode={state.toolMode}
            overlayMode={isMenu ? 'none' : state.overlayMode}
            terrainField={activeTerrainField}
            terrainVersion={isMenu ? 0 : state.terrainVersion}
            unlockedSectors={state.unlockedSectors}
            buildings={state.buildings}
            roadNetwork={state.roadNetwork}
            plots={state.plots}
            districts={isMenu ? [] : state.districts}
            activeDistrictId={isMenu ? null : state.activeDistrictId}
            onHoverWorld={handleHoverWorld}
            onHoverPlot={handleHoverPlot}
            onWorldClick={handleWorldClick}
            onPaintDistrict={(cellKeys) => {
              if (state.activeDistrictId) {
                dispatch({ type: 'PAINT_DISTRICT_CELLS', districtId: state.activeDistrictId, cellKeys });
              }
            }}
            onTerrainSculptStart={terrainSculptStart}
            onTerrainSculptMove={terrainSculptMove}
            onTerrainSculptEnd={terrainSculptEnd}
            onPlotZone={setPlotZone}
            onSelectBuilding={(id) => dispatch({ type: 'SELECT_ENTITY', entityId: id })}
            onSelectRoad={(id) => dispatch({ type: 'SELECT_ROAD_SEGMENT', segmentId: id })}
            onRightClickCancel={handleRightClickCancel}
          />
        )}

        {/* Stage 2 Live Terrain Sculpting Brush Preview */}
        {!isMenu && !undergroundView && !state.pausedMenuOpen && (
          <TerrainBrushPreview
            visible={state.toolMode === 'terrain'}
            point={state.hoveredWorldPoint}
            brush={state.terrainBrush}
            field={activeTerrainField}
          />
        )}

        {/* Live Road Spline & Building Footprint Ghost Previews */}
        {!isMenu && !undergroundView && !state.pausedMenuOpen && (
          <FreeformPreview
            toolMode={state.toolMode}
            selectedBuildType={state.selectedBuildType}
            roadDrawStart={state.roadDrawStart}
            roadDrawControl={state.roadDrawControl}
            hoveredWorldPoint={state.hoveredWorldPoint}
            snapResult={snapResult}
            buildingAngle={buildingPreview.angle}
            constructionOptions={state.constructionOptions}
            roadValidation={roadValidation}
            buildingValidation={buildingPreview.validation}
            network={state.roadNetwork}
            mapId={activeMapId}
          />
        )}

        <CameraRig
          screen={state.screen}
          toolMode={state.toolMode}
          worldHalf={activeTerrainField.playableHalf}
          cameraPreset={state.cameraPreset}
          presetTrigger={state.cameraPresetTrigger}
          resetTrigger={state.cameraResetTrigger}
          selectedBuilding={selectedBuilding}
          followPoseRef={followPoseRef}
        />
      </Canvas>
      {!isMenu && undergroundRoadCount > 0 && (
        <div className="underground-view-control">
          {undergroundView && (
            <span>
              Underground inspection · {undergroundRoadCount} tunnel {undergroundRoadCount === 1 ? 'segment' : 'segments'} · cyan to violet indicates depth
            </span>
          )}
          <button
            className={`btn btn-sm ${undergroundView ? 'btn-primary' : 'btn-glass'}`}
            onClick={() => setUndergroundView((visible) => !visible)}
            aria-pressed={undergroundView}
          >
            {undergroundView ? 'Return to surface' : `View underground (${undergroundRoadCount})`}
          </button>
        </div>
      )}
    </div>
  );
};
