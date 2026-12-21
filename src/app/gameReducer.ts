import { BUILDING_CATALOG } from '../data/buildings';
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
import { getStageDefinition } from '../data/stages';
import {
  buildRectCells,
  buildRoadDragPath,
  canPlaceAt,
  cellKey,
  hasAdjacentRoad,
} from '../systems/grid';
import { calculateCityMetrics } from '../systems/population';
import {
  checkNextStageUnlock,
  evaluateMissions,
  evaluateScenarioVictory,
} from '../systems/progression';
import { getStageUnlockMessage } from '../systems/simulation';
import { getCalendarDate, pickNextWeather } from '../systems/weather';
import { runZoneDevelopmentTick } from '../systems/zoning';
import {
  BuildingTypeId,
  CameraPreset,
  DistrictPolicies,
  GameMode,
  GameSettings,
  GameState,
  ManagementTab,
  MapId,
  NotificationItem,
  OverlayMode,
  PlacedEntity,
  SandboxOptions,
  SaveDataV2,
  ServiceBudgets,
  SimulationSpeed,
  TaxRates,
  ToolMode,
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
        activeSlot?: number;
      };
    }
  | { type: 'LOAD_SAVE'; save: SaveDataV2; slot: number; migrated?: boolean }
  | { type: 'RETURN_TO_MENU' }
  | { type: 'SET_TOOL_MODE'; mode: ToolMode }
  | { type: 'SELECT_BUILD_TYPE'; buildType: BuildingTypeId | null }
  | { type: 'SELECT_ZONE_TYPE'; zoneType: ZoneType }
  | { type: 'ROTATE_BUILD' }
  | { type: 'SET_HOVERED_CELL'; cell: { gx: number; gz: number } | null }
  | { type: 'SET_DRAG_START'; cell: { gx: number; gz: number } | null }
  | { type: 'SELECT_ENTITY'; entityId: string | null }
  | { type: 'PLACE_ENTITY'; gx: number; gz: number }
  | { type: 'PLACE_ROAD_DRAG'; start: { gx: number; gz: number }; end: { gx: number; gz: number } }
  | { type: 'PAINT_ZONE_RECT'; start: { gx: number; gz: number }; end: { gx: number; gz: number } }
  | { type: 'PAINT_DISTRICT_RECT'; start: { gx: number; gz: number }; end: { gx: number; gz: number } }
  | { type: 'UPGRADE_ENTITY'; entityId: string }
  | { type: 'DEMOLISH_AT'; gx: number; gz: number }
  | { type: 'DEMOLISH_ENTITY'; entityId: string }
  | { type: 'PURCHASE_SECTOR'; sectorIndex: number }
  | { type: 'CREATE_DISTRICT'; name: string }
  | { type: 'DELETE_DISTRICT'; districtId: string }
  | { type: 'SET_ACTIVE_DISTRICT'; districtId: string | null }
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

function recalc(state: GameState, entities: PlacedEntity[], advancePopulation = false, overrides?: Partial<GameState>) {
  return calculateCityMetrics({
    entities,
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
  });
}

function isUnlimited(state: GameState): boolean {
  return state.mode === 'sandbox' && state.sandboxOptions.unlimitedMoney;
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
              ? 'Sandbox mode active — build freely across the expanded 48×48 world!'
              : next.mode === 'scenario'
                ? 'Scenario started. Open Missions & Goals to track your victory objectives.'
                : 'Start by dragging your first road, then zone homes, shops, wind power & water.'
          ),
        ],
      };
    }

    case 'LOAD_SAVE':
      return hydrateStateFromSave(action.save, action.slot, Boolean(action.migrated));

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
        selectedEntityId: null,
        followVehicleId: null,
      };

    case 'SET_TOOL_MODE':
      return {
        ...state,
        toolMode: action.mode,
        dragStartCell: null,
        selectedBuildType:
          action.mode === 'build' || action.mode === 'road_drag'
            ? state.selectedBuildType ?? 'road_straight'
            : null,
        selectedEntityId: action.mode === 'select' ? state.selectedEntityId : null,
      };

    case 'SELECT_BUILD_TYPE': {
      if (!action.buildType) {
        return { ...state, toolMode: 'select', selectedBuildType: null, dragStartCell: null };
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
      return {
        ...state,
        toolMode: def.isRoad || def.isRail ? 'road_drag' : 'build',
        selectedBuildType: action.buildType,
        selectedEntityId: null,
        dragStartCell: null,
      };
    }

    case 'SELECT_ZONE_TYPE':
      return {
        ...state,
        toolMode: 'zone',
        selectedZoneType: action.zoneType,
        selectedBuildType: null,
        selectedEntityId: null,
        dragStartCell: null,
      };

    case 'ROTATE_BUILD':
      return { ...state, buildRotation: (((state.buildRotation + 1) % 4) as 0 | 1 | 2 | 3) };

    case 'SET_HOVERED_CELL':
      if (state.hoveredCell?.gx === action.cell?.gx && state.hoveredCell?.gz === action.cell?.gz) {
        return state;
      }
      return { ...state, hoveredCell: action.cell };

    case 'SET_DRAG_START':
      return { ...state, dragStartCell: action.cell };

    case 'SELECT_ENTITY':
      return { ...state, selectedEntityId: action.entityId };

    case 'PLACE_ENTITY': {
      if (!state.selectedBuildType) return state;
      const def = BUILDING_CATALOG[state.selectedBuildType];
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

      const check = canPlaceAt(
        action.gx,
        action.gz,
        state.entities,
        state.mapId,
        state.unlockedSectors,
        Boolean(def.isBridgeCapable),
        Boolean(def.isRoad),
        def.id
      );
      if (!check.valid) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('error', 'Invalid Placement', check.reason ?? 'Cannot place here.')
          ),
        };
      }

      if (!isUnlimited(state) && state.money < def.cost) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('warning', 'Insufficient Funds', `${def.name} costs $${def.cost.toLocaleString()}.`)
          ),
        };
      }

      let nextEntities: PlacedEntity[];
      if (check.isUpgrade) {
        nextEntities = state.entities.map((e) =>
          e.gx === action.gx && e.gz === action.gz
            ? { ...e, type: def.id, rotation: state.buildRotation, builtAt: Date.now() }
            : e
        );
      } else {
        const entity: PlacedEntity = {
          id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: def.id,
          gx: action.gx,
          gz: action.gz,
          rotation: state.buildRotation,
          variant: (action.gx * 7 + action.gz * 13 + state.entities.length) % 4,
          level: 1,
          builtDay: state.day,
          builtAt: Date.now(),
          isBridge: check.isBridge,
        };
        nextEntities = [...state.entities, entity];
      }

      const cost = isUnlimited(state) ? 0 : def.cost;
      const nextMoney = state.money - cost;
      const nextMetrics = recalc(state, nextEntities, false);

      return {
        ...state,
        entities: nextEntities,
        money: nextMoney,
        totalExpenses: state.totalExpenses + cost,
        population: nextMetrics.population,
        metrics: nextMetrics,
        tutorialStep: def.isRoad && state.tutorialStep === 0 ? 1 : state.tutorialStep,
      };
    }

    case 'PLACE_ROAD_DRAG': {
      if (!state.selectedBuildType) return { ...state, dragStartCell: null };
      const def = BUILDING_CATALOG[state.selectedBuildType];
      if (!def.isRoad && !def.isRail) return { ...state, dragStartCell: null };

      const path = buildRoadDragPath(action.start, action.end);
      let nextEntities = [...state.entities];
      let totalCost = 0;
      let placedCount = 0;

      for (const cell of path) {
        const check = canPlaceAt(
          cell.gx,
          cell.gz,
          nextEntities,
          state.mapId,
          state.unlockedSectors,
          Boolean(def.isBridgeCapable),
          Boolean(def.isRoad),
          def.id
        );
        if (!check.valid) continue;
        if (!isUnlimited(state) && state.money - totalCost < def.cost) break;

        if (check.isUpgrade) {
          nextEntities = nextEntities.map((e) =>
            e.gx === cell.gx && e.gz === cell.gz
              ? { ...e, type: def.id, rotation: state.buildRotation, builtAt: Date.now() }
              : e
          );
        } else {
          nextEntities.push({
            id: `r_${Date.now()}_${cell.gx}_${cell.gz}_${placedCount}`,
            type: def.id,
            gx: cell.gx,
            gz: cell.gz,
            rotation: state.buildRotation,
            variant: (cell.gx + cell.gz) % 4,
            level: 1,
            builtDay: state.day,
            builtAt: Date.now(),
            isBridge: check.isBridge,
          });
        }
        totalCost += isUnlimited(state) ? 0 : def.cost;
        placedCount += 1;
      }

      if (placedCount === 0) {
        return { ...state, dragStartCell: null };
      }

      const nextMetrics = recalc(state, nextEntities, false);
      return {
        ...state,
        entities: nextEntities,
        money: state.money - totalCost,
        totalExpenses: state.totalExpenses + totalCost,
        population: nextMetrics.population,
        metrics: nextMetrics,
        dragStartCell: null,
        tutorialStep: state.tutorialStep === 0 ? 1 : state.tutorialStep,
        notifications:
          placedCount > 1
            ? pushNotification(
                state,
                makeNotification(
                  'success',
                  `${def.shortName} Built`,
                  `Laid ${placedCount} segments (-$${totalCost.toLocaleString()}).`
                )
              )
            : state.notifications,
      };
    }

    case 'PAINT_ZONE_RECT': {
      const cells = buildRectCells(action.start, action.end, 12);
      const nextZones = { ...state.zones };
      const unitCost = ZONE_COST[state.selectedZoneType] ?? 80;
      let totalCost = 0;
      let count = 0;

      for (const c of cells) {
        const k = cellKey(c.gx, c.gz);
        const canZone = canPlaceAt(c.gx, c.gz, state.entities, state.mapId, state.unlockedSectors, false, false);
        if (state.selectedZoneType === 'none') {
          if (nextZones[k]) {
            delete nextZones[k];
            count += 1;
          }
          continue;
        }
        if (!canZone.valid) continue;
        if (nextZones[k] === state.selectedZoneType) continue;
        if (!isUnlimited(state) && state.money - totalCost < unitCost) break;
        nextZones[k] = state.selectedZoneType;
        totalCost += isUnlimited(state) ? 0 : unitCost;
        count += 1;
      }

      return {
        ...state,
        zones: nextZones,
        money: state.money - totalCost,
        totalExpenses: state.totalExpenses + totalCost,
        dragStartCell: null,
        tutorialStep: count > 0 && state.tutorialStep === 1 ? 2 : state.tutorialStep,
      };
    }

    case 'PAINT_DISTRICT_RECT': {
      if (!state.activeDistrictId) {
        return {
          ...state,
          dragStartCell: null,
          notifications: pushNotification(
            state,
            makeNotification('warning', 'No Active District', 'Create or select a district in the Districts tab first.')
          ),
        };
      }
      const cells = buildRectCells(action.start, action.end, 14).map((c) => cellKey(c.gx, c.gz));
      const nextDistricts = state.districts.map((d) => {
        if (d.id === state.activeDistrictId) {
          return { ...d, cells: Array.from(new Set([...d.cells, ...cells])) };
        }
        // Remove newly painted cells from other districts
        return { ...d, cells: d.cells.filter((k) => !cells.includes(k)) };
      });
      return { ...state, districts: nextDistricts, dragStartCell: null };
    }

    case 'UPGRADE_ENTITY': {
      const target = state.entities.find((e) => e.id === action.entityId);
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
      const nextEntities = state.entities.map((e) =>
        e.id === target.id ? { ...e, level: (e.level + 1) as 1 | 2 | 3, builtAt: Date.now() } : e
      );
      const cost = isUnlimited(state) ? 0 : upgradeCost;
      const nextMetrics = recalc(state, nextEntities, false);
      return {
        ...state,
        entities: nextEntities,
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

    case 'DEMOLISH_AT': {
      const target = state.entities.find((e) => e.gx === action.gx && e.gz === action.gz);
      if (target) {
        return gameReducer(state, { type: 'DEMOLISH_ENTITY', entityId: target.id });
      }
      // Also allow clearing a zone tile
      const k = cellKey(action.gx, action.gz);
      if (state.zones[k]) {
        const nextZones = { ...state.zones };
        delete nextZones[k];
        return { ...state, zones: nextZones };
      }
      return state;
    }

    case 'DEMOLISH_ENTITY': {
      const target = state.entities.find((e) => e.id === action.entityId);
      if (!target) return state;
      const def = BUILDING_CATALOG[target.type];
      const refund = Math.round(def.cost * (def.refundRate ?? DEFAULT_REFUND_RATE));
      const nextEntities = state.entities.filter((e) => e.id !== action.entityId);
      const nextMoney = state.money + refund;
      const nextMetrics = recalc(state, nextEntities, false);
      return {
        ...state,
        entities: nextEntities,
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
      return {
        ...state,
        unlockedSectors: [...state.unlockedSectors, action.sectorIndex].sort(),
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
        toolMode: 'district',
        notifications: pushNotification(
          state,
          makeNotification('success', 'District Created', `Paint tiles on the map to expand ${name}.`)
        ),
      };
    }

    case 'DELETE_DISTRICT': {
      const next = state.districts.filter((d) => d.id !== action.districtId);
      return {
        ...state,
        districts: next,
        activeDistrictId: state.activeDistrictId === action.districtId ? (next[0]?.id ?? null) : state.activeDistrictId,
      };
    }

    case 'SET_ACTIVE_DISTRICT':
      return { ...state, activeDistrictId: action.districtId };

    case 'UPDATE_DISTRICT_POLICY': {
      const nextDistricts = state.districts.map((d) =>
        d.id === action.districtId ? { ...d, policies: { ...d.policies, ...action.patch } } : d
      );
      const nextMetrics = recalc(state, state.entities, false, { districts: nextDistricts });
      return { ...state, districts: nextDistricts, metrics: nextMetrics };
    }

    case 'SET_TAX_RATE': {
      const nextTaxes = { ...state.taxes, [action.key]: Math.max(5, Math.min(20, action.value)) };
      const nextMetrics = recalc(state, state.entities, false, { taxes: nextTaxes });
      return { ...state, taxes: nextTaxes, metrics: nextMetrics };
    }

    case 'SET_BUDGET': {
      const nextBudgets = { ...state.budgets, [action.key]: Math.max(50, Math.min(150, action.value)) };
      const nextMetrics = recalc(state, state.entities, false, { budgets: nextBudgets });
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
      const nextMetrics = recalc(state, state.entities, false, { loans: nextLoans });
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
      const nextMetrics = recalc(state, state.entities, false, { loans: nextLoans });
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
      const nextMetrics = recalc(state, state.entities, false, { unlockedResearch: nextResearch });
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
      const nextWeather = state.settings.autoWeather && nextDay % 7 === 0
        ? pickNextWeather(state.settings.weather, cal.season, nextDay)
        : state.settings.weather;

      // Step 1: Grow zoned lots & upgrade mature buildings
      const dev = runZoneDevelopmentTick({
        entities: state.entities,
        zones: state.zones,
        districts: state.districts,
        demand: state.metrics.demand,
        utilities: state.metrics.utilities,
        stage: state.currentStage,
        day: nextDay,
        happiness: state.metrics.happiness,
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
      const nextMetrics = calculateCityMetrics({
        entities: dev.entities,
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
      });

      const { totalIncome, maintenanceCost, netIncome } = nextMetrics.economy;
      let nextMoney = isUnlimited(state)
        ? 9999999
        : Math.max(DEBT_LIMIT, state.money + netIncome);
      const nextRevenue = state.totalRevenue + totalIncome;
      const nextExpenses = state.totalExpenses + maintenanceCost;
      const nextDebtDays = nextMoney < 0 ? state.debtDays + 1 : 0;

      let nextNotifications = state.notifications;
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

      // Auto-reward newly finished missions
      let nextCompleted = state.completedMissions;
      const missionStatuses = evaluateMissions(nextMetrics, dev.entities, state.districts, nextCompleted);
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
        entities: dev.entities,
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
        debtDays: nextDebtDays,
        notifications: nextNotifications,
      };
    }

    case 'SET_SPEED':
      return { ...state, speed: action.speed };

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
          ? recalc(state, state.entities, false, { settings: nextSettings })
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

void hasAdjacentRoad;
