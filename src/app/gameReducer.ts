import { BUILDING_CATALOG } from '../data/buildings';
import { getBuildingFootprint } from '../data/buildingFootprints';
import {
  DEBT_LIMIT,
  DEFAULT_REFUND_RATE,
  DISTRICT_COLORS,
  MAX_HISTORY_POINTS,
  SECTOR_NAMES,
  SECTOR_PRICES,
  ZONE_COST,
} from '../data/constants';
import { MISSIONS } from '../data/missions';
import { RESEARCH_NODES } from '../data/research';
import { getRoadProfile } from '../data/roadProfiles';
import { getStageDefinition } from '../data/stages';
import {
  addRoadSegmentToNetwork,
  findClosestRoadSegment,
  findSnapPoint,
  removeRoadSegmentFromNetwork,
  updateRoadSegmentInNetwork,
  validateProposedRoad,
} from '../construction/roadNetwork';
import { findNearestRoadForBuilding, validateBuildingFootprint } from '../construction/footprintValidation';
import { generateUrbanPlots } from '../construction/plotGenerator';
import {
  buildingsToSyntheticEntities,
  calculateFreeformCityMetrics,
  runFreeformZoneGrowthTick,
} from '../construction/metricsAdapter';
import { normalizeAngle, pointInsideOBB } from '../construction/geometryMath';
import {
  checkNextStageUnlock,
  evaluateMissions,
  evaluateScenarioVictory,
} from '../systems/progression';
import { getStageUnlockMessage } from '../systems/simulation';
import { getCalendarDate, pickNextWeather } from '../systems/weather';
import {
  ConstructionToolOptions,
  PlacedBuilding,
  RoadNetwork,
  UrbanPlot,
  Vec2,
} from '../types/construction';
import {
  TerrainBrushOptions,
  TerrainEditOp,
  WorldGenConfig,
} from '../types/terrain';
import { stepEnvironmentPhysics } from '../terrain/environmentSim';
import { getActiveTerrainField, setActiveWaterLevel } from '../terrain/heightfield';
import {
  BuildingTypeId,
  CameraPreset,
  CityMetrics,
  DistrictPolicies,
  GameMode,
  GameSettings,
  GameState,
  ManagementTab,
  MapId,
  NotificationItem,
  OverlayMode,
  SandboxOptions,
  SaveDataV4,
  ServiceBudgets,
  SimulationSpeed,
  TaxRates,
  ToolMode,
  TrafficMetrics,
  ZoneType,
} from '../types/game';
import { createInitialGameState, hydrateStateFromSave, makeNotification } from './initialState';

export type GameAction =
  | {
      type: 'START_NEW_GAME';
      config?: {
        mode?: GameMode;
        mapId?: MapId;
        scenarioId?: string | null;
        cityName?: string;
        sandboxOptions?: SandboxOptions;
        worldConfig?: WorldGenConfig;
        activeSlot?: number;
      };
    }
  | { type: 'LOAD_SAVE'; save: SaveDataV4; slot: number; migrated?: boolean; fromVersion?: number }
  | { type: 'SET_TERRAIN_BRUSH'; patch: Partial<TerrainBrushOptions> }
  | { type: 'BUMP_TERRAIN_VERSION'; op?: TerrainEditOp; synced?: { roadNetwork: RoadNetwork; buildings: PlacedBuilding[]; plots: UrbanPlot[]; warnings: number } }
  | { type: 'TERRAIN_UNDO_RECORDED'; op: TerrainEditOp; synced: { roadNetwork: RoadNetwork; buildings: PlacedBuilding[]; plots: UrbanPlot[] } }
  | { type: 'TERRAIN_REDO_RECORDED'; op: TerrainEditOp; synced: { roadNetwork: RoadNetwork; buildings: PlacedBuilding[]; plots: UrbanPlot[] } }
  | { type: 'RETURN_TO_MENU' }
  | { type: 'SET_TOOL_MODE'; mode: ToolMode }
  | { type: 'SELECT_BUILD_TYPE'; buildType: BuildingTypeId | null }
  | { type: 'SELECT_ZONE_TYPE'; zoneType: ZoneType }
  | { type: 'ROTATE_BUILD'; deltaRad?: number }
  | { type: 'SET_BUILDING_ANGLE'; angle: number }
  | { type: 'SET_CONSTRUCTION_OPTIONS'; patch: Partial<ConstructionToolOptions> }
  | { type: 'SET_HOVERED_WORLD'; point: Vec2 | null }
  | { type: 'SET_HOVERED_PLOT'; plotId: string | null }
  | { type: 'SET_ROAD_DRAW'; start: Vec2 | null; control: Vec2 | null }
  | { type: 'SELECT_ENTITY'; entityId: string | null }
  | { type: 'SELECT_ROAD_SEGMENT'; segmentId: string | null }
  | { type: 'ADD_FREEFORM_ROAD'; start: Vec2; end: Vec2; controlPoint: Vec2 | null }
  | {
      type: 'UPDATE_FREEFORM_ROAD';
      segmentId: string;
      patch: { type?: BuildingTypeId; widthScale?: number; laneCount?: number };
    }
  | { type: 'DELETE_FREEFORM_ROAD'; segmentId: string }
  | { type: 'PLACE_FREEFORM_BUILDING'; point: Vec2 }
  | { type: 'UPGRADE_ENTITY'; entityId: string }
  | { type: 'DEMOLISH_FREEFORM_AT'; point: Vec2 }
  | { type: 'DEMOLISH_ENTITY'; entityId: string }
  | { type: 'SET_PLOT_ZONE'; plotId: string }
  | { type: 'PURCHASE_SECTOR'; sectorIndex: number }
  | { type: 'CREATE_DISTRICT'; name: string }
  | { type: 'DELETE_DISTRICT'; districtId: string }
  | { type: 'SET_ACTIVE_DISTRICT'; districtId: string | null }
  | { type: 'PAINT_DISTRICT_CELLS'; districtId: string; cellKeys: string[] }
  | { type: 'UPDATE_DISTRICT_POLICY'; districtId: string; patch: Partial<DistrictPolicies> }
  | { type: 'SET_TAX_RATE'; key: keyof TaxRates; value: number }
  | { type: 'SET_BUDGET'; key: keyof ServiceBudgets; value: number }
  | { type: 'TAKE_LOAN'; amount: number; label: string; interestRate: number; days: number }
  | { type: 'REPAY_LOAN'; loanId: string }
  | { type: 'UNLOCK_RESEARCH'; researchId: string }
  | { type: 'CLAIM_MISSION'; missionId: string }
  | { type: 'DISMISS_TUTORIAL' }
  | { type: 'SIMULATION_TICK' }
  | { type: 'SET_SPEED'; speed: SimulationSpeed }
  | {
      type: 'UPDATE_LIVE_TRAFFIC';
      traffic: Pick<TrafficMetrics, 'avgFlow' | 'congestedRoads' | 'activeVehicles' | 'roadCongestion'>;
    }
  | { type: 'SET_OVERLAY'; overlay: OverlayMode }
  | { type: 'SET_CAMERA_PRESET'; preset: CameraPreset; followVehicleId?: number | null }
  | { type: 'SET_TIME_OF_DAY'; timeOfDay: number }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<GameSettings> }
  | { type: 'RESET_CAMERA' }
  | { type: 'TOGGLE_PAUSE_MENU'; open?: boolean }
  | { type: 'TOGGLE_SETTINGS'; open?: boolean }
  | { type: 'TOGGLE_HELP'; open?: boolean }
  | { type: 'TOGGLE_CREDITS'; open?: boolean }
  | { type: 'TOGGLE_NEW_GAME_MODAL'; open?: boolean }
  | { type: 'TOGGLE_MANAGEMENT'; open?: boolean; tab?: ManagementTab }
  | { type: 'TOGGLE_MILESTONES'; open?: boolean }
  | { type: 'ADD_NOTIFICATION'; notification: NotificationItem }
  | { type: 'DISMISS_NOTIFICATION'; id: string }
  | { type: 'SET_SAVE_RESULT'; ok: boolean; savedAt: number; silent?: boolean; error?: string; slot?: number }
  | { type: 'SET_HAS_SAVE'; hasSave: boolean };

function pushNotification(state: GameState, n: NotificationItem): NotificationItem[] {
  return [n, ...state.notifications].slice(0, 5);
}

function isUnlimited(state: GameState): boolean {
  return state.mode === 'sandbox' && state.sandboxOptions.unlimitedMoney;
}

function preserveLiveTraffic(metrics: CityMetrics, traffic: TrafficMetrics): CityMetrics {
  return {
    ...metrics,
    traffic: {
      ...metrics.traffic,
      avgFlow: traffic.avgFlow,
      congestedRoads: traffic.congestedRoads,
      activeVehicles: traffic.activeVehicles,
      roadCongestion: traffic.roadCongestion,
    },
  };
}

function recalcFreeform(
  state: GameState,
  roadNetwork: RoadNetwork,
  buildings: PlacedBuilding[],
  advancePopulation = false,
  overrides?: Partial<GameState>
) {
  const metrics = calculateFreeformCityMetrics({
    roadNetwork,
    buildings,
    districts: overrides?.districts ?? state.districts,
    currentPopulation: overrides?.population ?? state.population,
    currentStage: overrides?.currentStage ?? state.currentStage,
    mapId: state.mapId,
    taxes: overrides?.taxes ?? state.taxes,
    budgets: overrides?.budgets ?? state.budgets,
    loans: overrides?.loans ?? state.loans,
    weather: overrides?.settings?.weather ?? state.settings.weather,
    unlockedResearch: overrides?.unlockedResearch ?? state.unlockedResearch,
    advancePopulation,
    environment: overrides?.environment ?? state.environment,
  });
  return preserveLiveTraffic(metrics, state.metrics.traffic);
}

function syncPlotBuildingLinks(plots: UrbanPlot[], buildings: PlacedBuilding[]): UrbanPlot[] {
  const validIds = new Set(buildings.map((b) => b.id));
  return plots.map((p) => {
    if (p.buildingId && !validIds.has(p.buildingId)) {
      return { ...p, buildingId: null };
    }
    return p;
  });
}

function reconnectBuildingsToRoads(buildings: PlacedBuilding[], network: RoadNetwork): PlacedBuilding[] {
  return buildings.map((building) => {
    if (building.connectedRoadId && network.segments[building.connectedRoadId]) return building;
    const connectedRoadId = findNearestRoadForBuilding(building.x, building.z, network)?.segmentId ?? null;
    return (building.connectedRoadId ?? null) === connectedRoadId ? building : { ...building, connectedRoadId };
  });
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START_NEW_GAME': {
      const next = createInitialGameState(
        { ...action.config, screen: 'playing' },
        state.settings
      );
      return {
        ...next,
        hasSave: state.hasSave,
        notifications: [
          makeNotification(
            'milestone',
            `Welcome to ${next.cityName}!`,
            next.mode === 'sandbox'
              ? 'Sandbox active — draw curved roads freely & place individual building footprints!'
              : next.mode === 'scenario'
                ? 'Scenario started. Open Missions & Goals to track your victory objectives.'
                : 'Click two points to draw your first road (or try Curve mode), then zone street plots!'
          ),
        ],
      };
    }

    case 'LOAD_SAVE':
      return hydrateStateFromSave(action.save, action.slot, Boolean(action.migrated), action.fromVersion);

    case 'SET_TERRAIN_BRUSH':
      return { ...state, terrainBrush: { ...state.terrainBrush, ...action.patch } };

    case 'BUMP_TERRAIN_VERSION': {
      const nextUndo = action.op
        ? [...state.terrainUndoStack.slice(-39), action.op]
        : state.terrainUndoStack;
      const nextRedo = action.op ? [] : state.terrainRedoStack;
      let nextNotifications = state.notifications;
      if (action.synced && action.synced.warnings > 0) {
        nextNotifications = pushNotification(
          state,
          makeNotification(
            'warning',
            'Flood Risk Warning',
            `${action.synced.warnings} building foundation(s) touched water — raise terrain or relocate.`
          )
        );
      }
      return {
        ...state,
        terrainVersion: state.terrainVersion + 1,
        terrainUndoStack: nextUndo,
        terrainRedoStack: nextRedo,
        roadNetwork: action.synced ? action.synced.roadNetwork : state.roadNetwork,
        buildings: action.synced ? action.synced.buildings : state.buildings,
        entities: action.synced ? buildingsToSyntheticEntities(action.synced.buildings) : state.entities,
        plots: action.synced ? action.synced.plots : state.plots,
        notifications: nextNotifications,
      };
    }

    case 'TERRAIN_UNDO_RECORDED':
      return {
        ...state,
        terrainVersion: state.terrainVersion + 1,
        terrainUndoStack: state.terrainUndoStack.slice(0, -1),
        terrainRedoStack: [...state.terrainRedoStack.slice(-39), action.op],
        roadNetwork: action.synced.roadNetwork,
        buildings: action.synced.buildings,
        entities: buildingsToSyntheticEntities(action.synced.buildings),
        plots: action.synced.plots,
      };

    case 'TERRAIN_REDO_RECORDED':
      return {
        ...state,
        terrainVersion: state.terrainVersion + 1,
        terrainUndoStack: [...state.terrainUndoStack.slice(-39), action.op],
        terrainRedoStack: state.terrainRedoStack.slice(0, -1),
        roadNetwork: action.synced.roadNetwork,
        buildings: action.synced.buildings,
        entities: buildingsToSyntheticEntities(action.synced.buildings),
        plots: action.synced.plots,
      };

    case 'RETURN_TO_MENU':
      return {
        ...state,
        screen: 'menu',
        pausedMenuOpen: false,
        settingsOpen: false,
        helpOpen: false,
        creditsOpen: false,
        newGameModalOpen: false,
        managementOpen: false,
        milestonesOpen: false,
        hoveredCell: null,
        dragStartCell: null,
        roadDrawStart: null,
        roadDrawControl: null,
        hoveredWorldPoint: null,
        hoveredPlotId: null,
        selectedEntityId: null,
        selectedRoadSegmentId: null,
        followVehicleId: null,
      };

    case 'SET_TOOL_MODE':
      return {
        ...state,
        toolMode: action.mode,
        dragStartCell: null,
        roadDrawStart: null,
        roadDrawControl: null,
        hoveredPlotId: null,
        selectedBuildType:
          action.mode === 'build' || action.mode === 'road_drag'
            ? state.selectedBuildType ?? 'road_straight'
            : null,
        selectedEntityId: action.mode === 'select' ? state.selectedEntityId : null,
        selectedRoadSegmentId: action.mode === 'select' ? state.selectedRoadSegmentId : null,
      };

    case 'SELECT_BUILD_TYPE': {
      if (!action.buildType) {
        return {
          ...state,
          toolMode: 'select',
          selectedBuildType: null,
          roadDrawStart: null,
          roadDrawControl: null,
        };
      }
      const def = BUILDING_CATALOG[action.buildType];
      const unlocked =
        (state.mode === 'sandbox' && state.sandboxOptions.unlockAllBuildings) ||
        state.unlockedStages.includes(def.unlockStage);
      if (!unlocked) {
        const st = getStageDefinition(def.unlockStage);
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('warning', 'Building Locked', `${def.name} unlocks at Stage ${def.unlockStage}: ${st.name}.`)
          ),
        };
      }
      const supportsVerticalConstruction =
        (def.isRoad || def.isRail) &&
        Boolean(getRoadProfile(def.id).supportsElevation || getRoadProfile(def.id).supportsTunnel);
      return {
        ...state,
        toolMode: def.isRoad || def.isRail ? 'road_drag' : 'build',
        selectedBuildType: action.buildType,
        selectedEntityId: null,
        selectedRoadSegmentId: null,
        roadDrawStart: null,
        roadDrawControl: null,
        constructionOptions: def.isRoad || def.isRail
          ? {
              ...state.constructionOptions,
              roadLaneOverride: null,
              roadElevation: supportsVerticalConstruction ? state.constructionOptions.roadElevation : 0,
            }
          : state.constructionOptions,
      };
    }

    case 'SELECT_ZONE_TYPE':
      return {
        ...state,
        toolMode: 'zone',
        selectedZoneType: action.zoneType,
        selectedBuildType: null,
        selectedEntityId: null,
        selectedRoadSegmentId: null,
        roadDrawStart: null,
        roadDrawControl: null,
      };

    case 'ROTATE_BUILD': {
      const step = action.deltaRad ?? Math.PI / 4;
      const nextAngle = normalizeAngle(state.buildingAngle + step);
      const nextRot = ((((Math.round(nextAngle / (Math.PI / 2)) % 4) + 4) % 4) as 0 | 1 | 2 | 3);
      return { ...state, buildingAngle: nextAngle, buildRotation: nextRot };
    }

    case 'SET_BUILDING_ANGLE': {
      const nextAngle = normalizeAngle(action.angle);
      const nextRot = ((((Math.round(nextAngle / (Math.PI / 2)) % 4) + 4) % 4) as 0 | 1 | 2 | 3);
      return { ...state, buildingAngle: nextAngle, buildRotation: nextRot };
    }

    case 'SET_CONSTRUCTION_OPTIONS':
      return {
        ...state,
        constructionOptions: { ...state.constructionOptions, ...action.patch },
        roadDrawStart: action.patch.roadDrawMode ? null : state.roadDrawStart,
        roadDrawControl: action.patch.roadDrawMode ? null : state.roadDrawControl,
      };

    case 'SET_HOVERED_WORLD':
      return { ...state, hoveredWorldPoint: action.point };

    case 'SET_HOVERED_PLOT':
      if (state.hoveredPlotId === action.plotId) return state;
      return { ...state, hoveredPlotId: action.plotId };

    case 'SET_ROAD_DRAW':
      return { ...state, roadDrawStart: action.start, roadDrawControl: action.control };

    case 'SELECT_ENTITY':
      return { ...state, selectedEntityId: action.entityId, selectedRoadSegmentId: null };

    case 'SELECT_ROAD_SEGMENT':
      return { ...state, selectedRoadSegmentId: action.segmentId, selectedEntityId: null };

    case 'ADD_FREEFORM_ROAD': {
      if (!state.selectedBuildType) return { ...state, roadDrawStart: null, roadDrawControl: null };
      const def = BUILDING_CATALOG[state.selectedBuildType];
      if (!def.isRoad && !def.isRail) return { ...state, roadDrawStart: null, roadDrawControl: null };

      const opts = state.constructionOptions;
      const snapStart = findSnapPoint(action.start, state.roadNetwork, {
        snapToAngles: false,
        snapToGrid: opts.snapToGrid,
      });
      const snapEnd = findSnapPoint(action.end, state.roadNetwork, {
        startPoint: snapStart.point,
        snapToAngles: opts.snapToAngles || opts.roadDrawMode === 'angle',
        snapToGrid: opts.snapToGrid,
      });

      const validation = validateProposedRoad(
        snapStart.point,
        snapEnd.point,
        action.controlPoint,
        def.id,
        opts.roadWidthScale,
        opts.roadLaneOverride,
        state.roadNetwork,
        state.mapId,
        state.unlockedSectors,
        state.money,
        isUnlimited(state),
        opts.roadElevation
      );

      if (!validation.valid) {
        return {
          ...state,
          roadDrawStart: null,
          roadDrawControl: null,
          notifications: pushNotification(
            state,
            makeNotification('error', 'Cannot Build Road', validation.reason ?? 'Invalid road alignment.')
          ),
        };
      }

      const { network: nextNet, addedSegmentId } = addRoadSegmentToNetwork(
        state.roadNetwork,
        snapStart.point,
        snapEnd.point,
        action.controlPoint,
        def.id,
        opts.roadWidthScale,
        opts.roadLaneOverride,
        state.mapId,
        state.day,
        opts.roadElevation
      );

      if (!addedSegmentId) {
        return { ...state, roadDrawStart: null, roadDrawControl: null };
      }

      const nextBuildings = reconnectBuildingsToRoads(state.buildings, nextNet);
      // Regenerate street-aligned UrbanPlots along updated spline roads while keeping prior zones
      const nextPlots = generateUrbanPlots(
        nextNet,
        state.plots,
        nextBuildings,
        state.mapId,
        state.unlockedSectors
      );

      const nextMetrics = recalcFreeform(state, nextNet, nextBuildings, false);
      const nextMoney = state.money - validation.cost;
      const noteMsg = opts.roadElevation < 0
        ? `Built ${validation.length.toFixed(1)}u tunnel (-$${validation.cost.toLocaleString()}).`
        : opts.roadElevation > 0
          ? `Built ${validation.length.toFixed(1)}u elevated road (-$${validation.cost.toLocaleString()}).`
          : validation.isBridge
        ? `Built ${validation.length.toFixed(1)}u bridge deck (-$${validation.cost.toLocaleString()}).`
        : validation.splitSegmentIds.length > 0
          ? `Connected ${validation.length.toFixed(1)}u ${def.shortName} & formed junction (-$${validation.cost.toLocaleString()}).`
          : `Built ${validation.length.toFixed(1)}u ${def.shortName} (-$${validation.cost.toLocaleString()}).`;

      return {
        ...state,
        roadNetwork: nextNet,
        buildings: nextBuildings,
        entities: buildingsToSyntheticEntities(nextBuildings),
        plots: nextPlots,
        money: nextMoney,
        totalExpenses: state.totalExpenses + validation.cost,
        metrics: nextMetrics,
        roadDrawStart: null,
        roadDrawControl: null,
        tutorialStep: state.tutorialStep === 0 ? 1 : state.tutorialStep,
        notifications: pushNotification(
          state,
          makeNotification(
            'success',
            opts.roadElevation < 0 ? 'Tunnel Constructed' : opts.roadElevation > 0 ? 'Elevated Road Constructed' : validation.isBridge ? 'Bridge Constructed' : 'Road Constructed',
            noteMsg
          )
        ),
      };
    }

    case 'UPDATE_FREEFORM_ROAD': {
      const existing = state.roadNetwork.segments[action.segmentId];
      if (!existing) return state;
      const nextNet = updateRoadSegmentInNetwork(state.roadNetwork, action.segmentId, action.patch, state.mapId);
      const nextPlots = generateUrbanPlots(
        nextNet,
        state.plots,
        state.buildings,
        state.mapId,
        state.unlockedSectors
      );
      const nextMetrics = recalcFreeform(state, nextNet, state.buildings, false);
      return {
        ...state,
        roadNetwork: nextNet,
        plots: nextPlots,
        metrics: nextMetrics,
      };
    }

    case 'DELETE_FREEFORM_ROAD': {
      const seg = state.roadNetwork.segments[action.segmentId];
      if (!seg) return state;
      const profile = getRoadProfile(seg.type);
      const refund = Math.round(seg.length * profile.costPerUnit * 0.5);
      const nextNet = removeRoadSegmentFromNetwork(state.roadNetwork, action.segmentId);
      const nextBuildings = reconnectBuildingsToRoads(state.buildings, nextNet);
      const nextPlots = generateUrbanPlots(
        nextNet,
        state.plots,
        nextBuildings,
        state.mapId,
        state.unlockedSectors
      );
      const nextMetrics = recalcFreeform(state, nextNet, nextBuildings, false);
      const nextMoney = state.money + refund;
      return {
        ...state,
        roadNetwork: nextNet,
        buildings: nextBuildings,
        entities: buildingsToSyntheticEntities(nextBuildings),
        plots: nextPlots,
        money: nextMoney,
        peakMoney: Math.max(state.peakMoney, nextMoney),
        metrics: nextMetrics,
        selectedRoadSegmentId:
          state.selectedRoadSegmentId === action.segmentId ? null : state.selectedRoadSegmentId,
        notifications: pushNotification(
          state,
          makeNotification('info', 'Road Removed', `Demolished ${seg.length.toFixed(1)}u segment (+$${refund.toLocaleString()}).`)
        ),
      };
    }

    case 'PLACE_FREEFORM_BUILDING': {
      if (!state.selectedBuildType) return state;
      const def = BUILDING_CATALOG[state.selectedBuildType];
      if (def.isRoad || def.isRail) return state;

      const unlocked =
        (state.mode === 'sandbox' && state.sandboxOptions.unlockAllBuildings) ||
        state.unlockedStages.includes(def.unlockStage);
      if (!unlocked) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('warning', 'Locked', `${def.name} requires Stage ${def.unlockStage}.`)
          ),
        };
      }

      // First check with user angle; if frontage snap is enabled and near a street, snap nicely
      const initialCheck = validateBuildingFootprint(
        def.id,
        action.point.x,
        action.point.z,
        state.buildingAngle,
        state.buildings,
        state.roadNetwork,
        state.mapId,
        state.unlockedSectors,
        state.money,
        isUnlimited(state)
      );

      const finalAngle =
        state.constructionOptions.snapToRoadFrontage && initialCheck.connectedRoadId
          ? initialCheck.suggestedAngle
          : state.buildingAngle;

      const check =
        finalAngle !== state.buildingAngle
          ? validateBuildingFootprint(
              def.id,
              action.point.x,
              action.point.z,
              finalAngle,
              state.buildings,
              state.roadNetwork,
              state.mapId,
              state.unlockedSectors,
              state.money,
              isUnlimited(state)
            )
          : initialCheck;

      if (!check.valid) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('error', 'Invalid Placement', check.reason ?? 'Cannot place footprint here.')
          ),
        };
      }

      const fp = getBuildingFootprint(def.id);
      const newBuilding: PlacedBuilding = {
        id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: def.id,
        x: action.point.x,
        z: action.point.z,
        y: check.foundationY,
        angle: finalAngle,
        width: fp.width,
        depth: fp.depth,
        footprintShape: fp.shape,
        variant: (state.buildings.length * 3 + Math.abs(Math.round(action.point.x))) % 4,
        level: 1,
        builtDay: state.day,
        builtAt: Date.now(),
        connectedRoadId: check.connectedRoadId,
      };

      const nextBuildings = [...state.buildings, newBuilding];
      const nextPlots = generateUrbanPlots(
        state.roadNetwork,
        state.plots,
        nextBuildings,
        state.mapId,
        state.unlockedSectors
      );
      const cost = isUnlimited(state) ? 0 : def.cost;
      const nextMetrics = recalcFreeform(state, state.roadNetwork, nextBuildings, false);

      return {
        ...state,
        buildings: nextBuildings,
        entities: buildingsToSyntheticEntities(nextBuildings),
        plots: nextPlots,
        money: state.money - cost,
        totalExpenses: state.totalExpenses + cost,
        population: nextMetrics.population,
        metrics: nextMetrics,
        tutorialStep: def.housing > 0 && state.tutorialStep === 1 ? 2 : state.tutorialStep,
      };
    }

    case 'SET_PLOT_ZONE': {
      const idx = state.plots.findIndex((p) => p.id === action.plotId);
      if (idx === -1) return state;
      const plot = state.plots[idx];
      if (plot.zone === state.selectedZoneType) return state;

      const unitCost = ZONE_COST[state.selectedZoneType] ?? 80;
      const cost = state.selectedZoneType === 'none' || isUnlimited(state) ? 0 : unitCost;
      if (cost > 0 && state.money < cost) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('warning', 'Insufficient Funds', `Zoning this plot costs $${cost.toLocaleString()}.`)
          ),
        };
      }

      const nextPlots = [...state.plots];
      nextPlots[idx] = { ...plot, zone: state.selectedZoneType };
      return {
        ...state,
        plots: nextPlots,
        money: state.money - cost,
        totalExpenses: state.totalExpenses + cost,
        tutorialStep: state.selectedZoneType !== 'none' && state.tutorialStep === 1 ? 2 : state.tutorialStep,
      };
    }

    case 'UPGRADE_ENTITY': {
      const target = state.buildings.find((b) => b.id === action.entityId);
      if (!target) return state;
      const def = BUILDING_CATALOG[target.type];
      const maxLvl = def.maxLevel ?? 3;
      if (!def.isZoneGrowable || target.level >= maxLvl) return state;
      const upgradeCost = Math.round(def.cost * 0.75 * target.level);
      if (!isUnlimited(state) && state.money < upgradeCost) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('warning', 'Insufficient Funds', `Upgrade requires $${upgradeCost.toLocaleString()}.`)
          ),
        };
      }
      const nextBuildings = state.buildings.map((b) =>
        b.id === target.id ? { ...b, level: (b.level + 1) as 1 | 2 | 3, builtAt: Date.now() } : b
      );
      const cost = isUnlimited(state) ? 0 : upgradeCost;
      const nextMetrics = recalcFreeform(state, state.roadNetwork, nextBuildings, false);
      return {
        ...state,
        buildings: nextBuildings,
        entities: buildingsToSyntheticEntities(nextBuildings),
        money: state.money - cost,
        totalExpenses: state.totalExpenses + cost,
        population: nextMetrics.population,
        metrics: nextMetrics,
        notifications: pushNotification(
          state,
          makeNotification('success', 'Building Upgraded!', `${def.name} upgraded to Level ${target.level + 1}.`)
        ),
      };
    }

    case 'DEMOLISH_FREEFORM_AT': {
      // 1. OBB building check
      const hitBuilding = state.buildings.find((b) =>
        pointInsideOBB(action.point, {
          cx: b.x,
          cz: b.z,
          halfW: b.width * 0.5 + 0.14,
          halfD: b.depth * 0.5 + 0.14,
          angle: b.angle,
        })
      );
      if (hitBuilding) {
        return gameReducer(state, { type: 'DEMOLISH_ENTITY', entityId: hitBuilding.id });
      }
      // 2. Road segment check
      const hitRoad = findClosestRoadSegment(action.point, state.roadNetwork, 2.2);
      if (hitRoad) {
        return gameReducer(state, { type: 'DELETE_FREEFORM_ROAD', segmentId: hitRoad.segment.id });
      }
      // 3. De-zone plot check
      const hitPlot = state.plots.find(
        (p) =>
          p.zone !== 'none' &&
          pointInsideOBB(action.point, {
            cx: p.x,
            cz: p.z,
            halfW: p.width * 0.5,
            halfD: p.depth * 0.5,
            angle: p.angle,
          })
      );
      if (hitPlot) {
        return {
          ...state,
          plots: state.plots.map((p) => (p.id === hitPlot.id ? { ...p, zone: 'none' } : p)),
        };
      }
      return state;
    }

    case 'DEMOLISH_ENTITY': {
      const target = state.buildings.find((b) => b.id === action.entityId);
      if (!target) return state;
      const def = BUILDING_CATALOG[target.type];
      const refund = Math.round(def.cost * (def.refundRate ?? DEFAULT_REFUND_RATE));
      const nextBuildings = state.buildings.filter((b) => b.id !== action.entityId);
      const nextPlots = syncPlotBuildingLinks(state.plots, nextBuildings);
      const nextMoney = state.money + refund;
      const nextMetrics = recalcFreeform(state, state.roadNetwork, nextBuildings, false);
      return {
        ...state,
        buildings: nextBuildings,
        entities: buildingsToSyntheticEntities(nextBuildings),
        plots: nextPlots,
        money: nextMoney,
        peakMoney: Math.max(state.peakMoney, nextMoney),
        population: nextMetrics.population,
        metrics: nextMetrics,
        selectedEntityId: state.selectedEntityId === action.entityId ? null : state.selectedEntityId,
        notifications: pushNotification(
          state,
          makeNotification('info', 'Demolished', `Removed ${def.name} (+$${refund.toLocaleString()}).`)
        ),
      };
    }

    case 'PURCHASE_SECTOR': {
      if (state.unlockedSectors.includes(action.sectorIndex)) return state;
      const price = SECTOR_PRICES[action.sectorIndex] ?? 40000;
      if (!isUnlimited(state) && state.money < price) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('warning', 'Insufficient Funds', `Buying ${SECTOR_NAMES[action.sectorIndex]} costs $${price.toLocaleString()}.`)
          ),
        };
      }
      const cost = isUnlimited(state) ? 0 : price;
      const nextSectors = [...state.unlockedSectors, action.sectorIndex].sort();
      const nextPlots = generateUrbanPlots(
        state.roadNetwork,
        state.plots,
        state.buildings,
        state.mapId,
        nextSectors
      );
      return {
        ...state,
        unlockedSectors: nextSectors,
        plots: nextPlots,
        money: state.money - cost,
        totalExpenses: state.totalExpenses + cost,
        notifications: pushNotification(
          state,
          makeNotification('milestone', 'Territory Expanded!', `Unlocked ${SECTOR_NAMES[action.sectorIndex]} for city development!`)
        ),
      };
    }

    case 'CREATE_DISTRICT': {
      const name = action.name.trim() || `District ${state.districts.length + 1}`;
      const id = `d_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const color = DISTRICT_COLORS[state.districts.length % DISTRICT_COLORS.length];
      return {
        ...state,
        districts: [
          ...state.districts,
          {
            id,
            name,
            color,
            cells: [],
            policies: {
              taxDelta: 0,
              ecoFriendly: false,
              freeTransit: false,
              highDensityAllowed: true,
              tourismFocus: false,
            },
          },
        ],
        activeDistrictId: id,
        notifications: pushNotification(
          state,
          makeNotification('success', 'District Created', `Manage policies for ${name} in the Districts tab.`)
        ),
      };
    }

    case 'DELETE_DISTRICT': {
      const next = state.districts.filter((d) => d.id !== action.districtId);
      const nextMetrics = recalcFreeform(state, state.roadNetwork, state.buildings, false, { districts: next });
      return {
        ...state,
        districts: next,
        metrics: nextMetrics,
        activeDistrictId: state.activeDistrictId === action.districtId ? (next[0]?.id ?? null) : state.activeDistrictId,
      };
    }

    case 'SET_ACTIVE_DISTRICT':
      return { ...state, activeDistrictId: action.districtId };

    case 'PAINT_DISTRICT_CELLS': {
      const paintedCells = new Set(action.cellKeys);
      if (!paintedCells.size || !state.districts.some((district) => district.id === action.districtId)) {
        return state;
      }

      const nextDistricts = state.districts.map((district) => {
        const cells = district.cells.filter((cell) => !paintedCells.has(cell));
        if (district.id !== action.districtId) {
          return cells.length === district.cells.length ? district : { ...district, cells };
        }

        const assignedCells = new Set(cells);
        paintedCells.forEach((cell) => assignedCells.add(cell));
        return { ...district, cells: [...assignedCells] };
      });
      const nextMetrics = recalcFreeform(state, state.roadNetwork, state.buildings, false, { districts: nextDistricts });
      return { ...state, districts: nextDistricts, metrics: nextMetrics };
    }

    case 'UPDATE_DISTRICT_POLICY': {
      const nextDistricts = state.districts.map((d) =>
        d.id === action.districtId ? { ...d, policies: { ...d.policies, ...action.patch } } : d
      );
      const nextMetrics = recalcFreeform(state, state.roadNetwork, state.buildings, false, { districts: nextDistricts });
      return { ...state, districts: nextDistricts, metrics: nextMetrics };
    }

    case 'SET_TAX_RATE': {
      const nextTaxes = { ...state.taxes, [action.key]: Math.max(5, Math.min(20, action.value)) };
      const nextMetrics = recalcFreeform(state, state.roadNetwork, state.buildings, false, { taxes: nextTaxes });
      return { ...state, taxes: nextTaxes, metrics: nextMetrics };
    }

    case 'SET_BUDGET': {
      const nextBudgets = { ...state.budgets, [action.key]: Math.max(50, Math.min(150, action.value)) };
      const nextMetrics = recalcFreeform(state, state.roadNetwork, state.buildings, false, { budgets: nextBudgets });
      return { ...state, budgets: nextBudgets, metrics: nextMetrics };
    }

    case 'TAKE_LOAN': {
      if (state.loans.length >= 3) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('warning', 'Loan Limit Reached', 'Repay an existing municipal bond before taking another.')
          ),
        };
      }
      const totalDue = Math.round(action.amount * (1 + action.interestRate / 100));
      const dailyPayment = Math.ceil(totalDue / action.days);
      const loan = {
        id: `loan_${Date.now()}`,
        label: action.label,
        principal: action.amount,
        remaining: totalDue,
        dailyPayment,
        interestRate: action.interestRate,
        daysLeft: action.days,
      };
      const nextLoans = [...state.loans, loan];
      const nextMoney = state.money + action.amount;
      const nextMetrics = recalcFreeform(state, state.roadNetwork, state.buildings, false, { loans: nextLoans });
      return {
        ...state,
        loans: nextLoans,
        money: nextMoney,
        peakMoney: Math.max(state.peakMoney, nextMoney),
        metrics: nextMetrics,
        notifications: pushNotification(
          state,
          makeNotification('info', 'Bond Issued', `Received $${action.amount.toLocaleString()} (-$${dailyPayment}/day).`)
        ),
      };
    }

    case 'REPAY_LOAN': {
      const target = state.loans.find((l) => l.id === action.loanId);
      if (!target) return state;
      if (!isUnlimited(state) && state.money < target.remaining) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('warning', 'Insufficient Funds', `Full payoff requires $${target.remaining.toLocaleString()}.`)
          ),
        };
      }
      const nextLoans = state.loans.filter((l) => l.id !== action.loanId);
      const nextMoney = state.money - (isUnlimited(state) ? 0 : target.remaining);
      const nextMetrics = recalcFreeform(state, state.roadNetwork, state.buildings, false, { loans: nextLoans });
      return {
        ...state,
        loans: nextLoans,
        money: nextMoney,
        metrics: nextMetrics,
        notifications: pushNotification(
          state,
          makeNotification('success', 'Bond Paid Off', `Settled ${target.label}!`)
        ),
      };
    }

    case 'UNLOCK_RESEARCH': {
      if (state.unlockedResearch.includes(action.researchId)) return state;
      const node = RESEARCH_NODES.find((r) => r.id === action.researchId);
      if (!node) return state;
      if (node.requires && !state.unlockedResearch.includes(node.requires)) return state;
      if (state.currentStage < node.minStage) return state;
      if (!isUnlimited(state) && state.money < node.cost) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('warning', 'Insufficient Funds', `${node.name} costs $${node.cost.toLocaleString()}.`)
          ),
        };
      }
      const nextResearch = [...state.unlockedResearch, node.id];
      const cost = isUnlimited(state) ? 0 : node.cost;
      const nextMetrics = recalcFreeform(state, state.roadNetwork, state.buildings, false, { unlockedResearch: nextResearch });
      return {
        ...state,
        unlockedResearch: nextResearch,
        money: state.money - cost,
        totalExpenses: state.totalExpenses + cost,
        metrics: nextMetrics,
        notifications: pushNotification(
          state,
          makeNotification('milestone', `Research Complete: ${node.name}`, node.effectLabel)
        ),
      };
    }

    case 'CLAIM_MISSION': {
      if (state.completedMissions.includes(action.missionId)) return state;
      const def = MISSIONS.find((m) => m.id === action.missionId);
      if (!def) return state;
      const nextMoney = state.money + def.rewardCash;
      return {
        ...state,
        completedMissions: [...state.completedMissions, def.id],
        money: nextMoney,
        peakMoney: Math.max(state.peakMoney, nextMoney),
        notifications: pushNotification(
          state,
          makeNotification('milestone', `Mission Complete: ${def.title}`, `Reward: +$${def.rewardCash.toLocaleString()}!`)
        ),
      };
    }

    case 'DISMISS_TUTORIAL':
      return { ...state, tutorialDismissed: true };

    case 'SIMULATION_TICK': {
      if (state.screen !== 'playing' || state.speed === 0 || state.pausedMenuOpen) {
        return state;
      }

      const nextDay = state.day + 1;
      const cal = getCalendarDate(nextDay);
      const nextWeather =
        state.settings.autoWeather && nextDay % 7 === 0
          ? pickNextWeather(state.settings.weather, cal.season, nextDay)
          : state.settings.weather;

      // Stage 2: Step deterministic weather, temperature, wind, runoff, flood & snow physics
      const activeField = getActiveTerrainField();
      const nextEnvironment = stepEnvironmentPhysics({
        prev: state.environment,
        day: nextDay,
        timeOfDay: state.settings.timeOfDay,
        season: cal.season,
        weather: nextWeather,
        autoEvents: state.settings.autoEvents !== false,
        field: activeField,
      });
      if (activeField) {
        setActiveWaterLevel(activeField.baseWaterLevel + nextEnvironment.waterSurgeOffset);
      }

      // Step 1: Grow street-aligned zoned UrbanPlots & upgrade mature buildings
      const dev = runFreeformZoneGrowthTick({
        plots: state.plots,
        buildings: state.buildings,
        roadNetwork: state.roadNetwork,
        demand: state.metrics.demand,
        utilities: state.metrics.utilities,
        stage: state.currentStage,
        day: nextDay,
        happiness: state.metrics.happiness,
        mapId: state.mapId,
        unlockedResearch: state.unlockedResearch,
      });

      // Step 2: Advance loans
      const nextLoans = state.loans
        .map((l) => ({
          ...l,
          remaining: Math.max(0, l.remaining - l.dailyPayment),
          daysLeft: l.daysLeft - 1,
        }))
        .filter((l) => l.remaining > 0 && l.daysLeft > 0);

      // Step 3: Recalculate complete interconnected metrics
      const nextSettings = {
        ...state.settings,
        season: cal.season,
        weather: nextWeather,
      };
      const nextMetrics = preserveLiveTraffic(calculateFreeformCityMetrics({
        roadNetwork: state.roadNetwork,
        buildings: dev.buildings,
        districts: state.districts,
        currentPopulation: state.population,
        currentStage: state.currentStage,
        mapId: state.mapId,
        taxes: state.taxes,
        budgets: state.budgets,
        loans: nextLoans,
        weather: nextWeather,
        unlockedResearch: state.unlockedResearch,
        advancePopulation: true,
        environment: nextEnvironment,
      }), state.metrics.traffic);

      const { totalIncome, maintenanceCost, netIncome } = nextMetrics.economy;
      let nextMoney = isUnlimited(state)
        ? 9999999
        : Math.max(DEBT_LIMIT, state.money + netIncome);
      const nextRevenue = state.totalRevenue + totalIncome;
      const nextExpenses = state.totalExpenses + maintenanceCost;
      const nextDebtDays = nextMoney < 0 ? state.debtDays + 1 : 0;

      let nextNotifications = state.notifications;
      if (nextEnvironment.activeEvent !== 'none' && nextEnvironment.activeEvent !== state.environment.activeEvent) {
        nextNotifications = pushNotification(
          { ...state, notifications: nextNotifications },
          makeNotification(
            'warning',
            `Weather Event: ${nextEnvironment.eventLabel}`,
            `Expected for ${nextEnvironment.eventDaysLeft} day(s). Water level ${nextEnvironment.waterSurgeOffset >= 0 ? '+' : ''}${nextEnvironment.waterSurgeOffset.toFixed(2)}m • ${nextEnvironment.temperatureC}°C.`
          )
        );
      }
      if (!isUnlimited(state) && nextMoney < 0 && state.money >= 0) {
        nextNotifications = pushNotification(
          { ...state, notifications: nextNotifications },
          makeNotification('error', 'City in Deficit!', 'Expenses exceed revenue. Raise taxes, trim budgets, or expand commerce.')
        );
      }

      if (nextMetrics.utilities.blackout && !state.metrics.utilities.blackout) {
        nextNotifications = pushNotification(
          { ...state, notifications: nextNotifications },
          makeNotification('warning', 'Power Shortage!', 'Electricity demand exceeds supply. Build Wind, Solar, or Power Plants.')
        );
      }
      if (nextMetrics.utilities.waterShortage && !state.metrics.utilities.waterShortage) {
        nextNotifications = pushNotification(
          { ...state, notifications: nextNotifications },
          makeNotification('warning', 'Water Shortage!', 'Add Water Towers or Treatment Plants to keep citizens supplied.')
        );
      }

      // Auto-check stage unlock
      let nextStage = state.currentStage;
      let nextUnlockedStages = state.unlockedStages;
      const unlocked = checkNextStageUnlock(nextStage, nextMetrics, nextRevenue, nextMoney);
      if (unlocked !== null) {
        const stDef = getStageDefinition(unlocked);
        nextStage = unlocked;
        nextUnlockedStages = Array.from(new Set([...state.unlockedStages, unlocked])).sort();
        if (!isUnlimited(state)) nextMoney += stDef.bonusGrant;
        nextNotifications = pushNotification(
          { ...state, notifications: nextNotifications },
          makeNotification('milestone', `Stage ${unlocked}: ${stDef.name}!`, getStageUnlockMessage(unlocked))
        );
      }

      const synthEntities = buildingsToSyntheticEntities(dev.buildings);

      // Auto-reward newly finished missions
      let nextCompleted = state.completedMissions;
      const missionStatuses = evaluateMissions(nextMetrics, synthEntities, state.districts, nextCompleted);
      for (const ms of missionStatuses) {
        if (ms.completed && !ms.claimed) {
          const def = MISSIONS.find((m) => m.id === ms.id)!;
          nextCompleted = [...nextCompleted, ms.id];
          if (!isUnlimited(state)) nextMoney += def.rewardCash;
          nextNotifications = pushNotification(
            { ...state, notifications: nextNotifications },
            makeNotification('milestone', `Mission Complete: ${def.title}`, `Bonus +$${def.rewardCash.toLocaleString()}!`)
          );
        }
      }

      // Check scenario victory
      let scenarioCompleted = state.scenarioCompleted;
      if (state.mode === 'scenario' && state.scenarioId && !scenarioCompleted) {
        const check = evaluateScenarioVictory(state.scenarioId, nextMetrics, nextMoney);
        if (check.completed) {
          scenarioCompleted = true;
          nextNotifications = pushNotification(
            { ...state, notifications: nextNotifications },
            makeNotification('milestone', 'Scenario Victory!', 'All scenario objectives completed! Keep growing your city freely.')
          );
        }
      }

      const nextHistory = [
        ...state.history,
        {
          day: nextDay,
          money: nextMoney,
          population: nextMetrics.population,
          happiness: nextMetrics.happiness,
          netIncome,
          trafficFlow: nextMetrics.traffic.avgFlow,
          landValue: nextMetrics.avgLandValue,
        },
      ].slice(-MAX_HISTORY_POINTS);

      return {
        ...state,
        day: nextDay,
        month: cal.month,
        year: cal.year,
        buildings: dev.buildings,
        entities: synthEntities,
        plots: dev.plots,
        loans: nextLoans,
        money: nextMoney,
        peakMoney: Math.max(state.peakMoney, nextMoney),
        totalRevenue: nextRevenue,
        totalExpenses: nextExpenses,
        population: nextMetrics.population,
        currentStage: nextStage,
        unlockedStages: nextUnlockedStages,
        completedMissions: nextCompleted,
        scenarioCompleted,
        metrics: nextMetrics,
        history: nextHistory,
        settings: nextSettings,
        environment: nextEnvironment,
        debtDays: nextDebtDays,
        notifications: nextNotifications,
      };
    }

    case 'SET_SPEED':
      return { ...state, speed: action.speed };

    case 'UPDATE_LIVE_TRAFFIC':
      return {
        ...state,
        metrics: {
          ...state.metrics,
          traffic: { ...state.metrics.traffic, ...action.traffic },
        },
      };

    case 'SET_OVERLAY':
      return { ...state, overlayMode: action.overlay };

    case 'SET_CAMERA_PRESET':
      return {
        ...state,
        cameraPreset: action.preset,
        followVehicleId: action.followVehicleId ?? state.followVehicleId,
        cameraPresetTrigger: state.cameraPresetTrigger + 1,
      };

    case 'SET_TIME_OF_DAY':
      return { ...state, settings: { ...state.settings, timeOfDay: ((action.timeOfDay % 24) + 24) % 24 } };

    case 'UPDATE_SETTINGS': {
      const nextSettings = { ...state.settings, ...action.patch };
      const nextMetrics =
        action.patch.weather !== undefined
          ? recalcFreeform(state, state.roadNetwork, state.buildings, false, { settings: nextSettings })
          : state.metrics;
      return { ...state, settings: nextSettings, metrics: nextMetrics };
    }

    case 'RESET_CAMERA':
      return {
        ...state,
        cameraPreset: 'aerial',
        followVehicleId: null,
        cameraResetTrigger: state.cameraResetTrigger + 1,
      };

    case 'TOGGLE_PAUSE_MENU':
      return {
        ...state,
        pausedMenuOpen: action.open ?? !state.pausedMenuOpen,
        settingsOpen: false,
        helpOpen: false,
        creditsOpen: false,
        managementOpen: false,
        milestonesOpen: false,
      };

    case 'TOGGLE_SETTINGS':
      return { ...state, settingsOpen: action.open ?? !state.settingsOpen };

    case 'TOGGLE_HELP':
      return { ...state, helpOpen: action.open ?? !state.helpOpen };

    case 'TOGGLE_CREDITS':
      return { ...state, creditsOpen: action.open ?? !state.creditsOpen };

    case 'TOGGLE_NEW_GAME_MODAL':
      return { ...state, newGameModalOpen: action.open ?? !state.newGameModalOpen };

    case 'TOGGLE_MANAGEMENT':
      return {
        ...state,
        managementOpen: action.open ?? !state.managementOpen,
        managementTab: action.tab ?? state.managementTab,
        milestonesOpen: false,
      };

    case 'TOGGLE_MILESTONES':
      return {
        ...state,
        managementOpen: action.open ?? !state.managementOpen,
        managementTab: 'missions',
      };

    case 'ADD_NOTIFICATION':
      return { ...state, notifications: pushNotification(state, action.notification) };

    case 'DISMISS_NOTIFICATION':
      return { ...state, notifications: state.notifications.filter((n) => n.id !== action.id) };

    case 'SET_SAVE_RESULT':
      return {
        ...state,
        activeSlot: action.slot ?? state.activeSlot,
        saveStatus: action.ok ? 'saved' : 'error',
        lastSavedAt: action.ok ? action.savedAt : state.lastSavedAt,
        hasSave: action.ok ? true : state.hasSave,
        notifications: action.silent
          ? state.notifications
          : pushNotification(
              state,
              action.ok
                ? makeNotification('success', `Saved (Slot ${(action.slot ?? state.activeSlot) + 1})`, 'City saved locally in your browser.')
                : makeNotification('error', 'Save Failed', action.error ?? 'Could not save game.')
            ),
      };

    case 'SET_HAS_SAVE':
      return { ...state, hasSave: action.hasSave };

    default:
      return state;
  }
}
