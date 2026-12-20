import { BUILDING_CATALOG } from '../data/buildings';
import { DEBT_LIMIT, DEFAULT_REFUND_RATE, MAX_HISTORY_POINTS } from '../data/constants';
import { getStageDefinition } from '../data/stages';
import { canPlaceAt } from '../systems/grid';
import { calculateCityMetrics } from '../systems/population';
import { checkNextStageUnlock } from '../systems/progression';
import { getStageUnlockMessage } from '../systems/simulation';
import {
  BuildingTypeId,
  GameSettings,
  GameState,
  NotificationItem,
  PlacedEntity,
  SaveDataV1,
  SimulationSpeed,
  ToolMode,
} from '../types/game';
import { createInitialGameState, hydrateStateFromSave, makeNotification } from './initialState';

export type GameAction =
  | { type: 'START_NEW_GAME' }
  | { type: 'LOAD_SAVE'; save: SaveDataV1 }
  | { type: 'RETURN_TO_MENU' }
  | { type: 'SET_TOOL_MODE'; mode: ToolMode }
  | { type: 'SELECT_BUILD_TYPE'; buildType: BuildingTypeId | null }
  | { type: 'ROTATE_BUILD' }
  | { type: 'SET_HOVERED_CELL'; cell: { gx: number; gz: number } | null }
  | { type: 'SELECT_ENTITY'; entityId: string | null }
  | { type: 'PLACE_ENTITY'; gx: number; gz: number }
  | { type: 'DEMOLISH_AT'; gx: number; gz: number }
  | { type: 'DEMOLISH_ENTITY'; entityId: string }
  | { type: 'SIMULATION_TICK' }
  | { type: 'SET_SPEED'; speed: SimulationSpeed }
  | { type: 'SET_TIME_OF_DAY'; timeOfDay: number }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<GameSettings> }
  | { type: 'RESET_CAMERA' }
  | { type: 'TOGGLE_PAUSE_MENU'; open?: boolean }
  | { type: 'TOGGLE_SETTINGS'; open?: boolean }
  | { type: 'TOGGLE_HELP'; open?: boolean }
  | { type: 'TOGGLE_MILESTONES'; open?: boolean }
  | { type: 'ADD_NOTIFICATION'; notification: NotificationItem }
  | { type: 'DISMISS_NOTIFICATION'; id: string }
  | { type: 'SET_SAVE_RESULT'; ok: boolean; savedAt: number; silent?: boolean; error?: string }
  | { type: 'SET_HAS_SAVE'; hasSave: boolean };

function pushNotification(state: GameState, n: NotificationItem): NotificationItem[] {
  return [n, ...state.notifications].slice(0, 5);
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START_NEW_GAME': {
      return createInitialGameState(
        {
          screen: 'playing',
          toolMode: 'build',
          selectedBuildType: 'road_straight',
          notifications: [
            makeNotification(
              'info',
              'Welcome, Mayor!',
              'You have $50,000. Lay roads first, then place houses, shops, a factory, and a park.'
            ),
          ],
          hasSave: state.hasSave,
        },
        state.settings
      );
    }

    case 'LOAD_SAVE': {
      return hydrateStateFromSave(action.save);
    }

    case 'RETURN_TO_MENU': {
      return {
        ...state,
        screen: 'menu',
        pausedMenuOpen: false,
        settingsOpen: false,
        helpOpen: false,
        milestonesOpen: false,
        hoveredCell: null,
        selectedEntityId: null,
      };
    }

    case 'SET_TOOL_MODE': {
      return {
        ...state,
        toolMode: action.mode,
        selectedBuildType: action.mode === 'build' ? state.selectedBuildType ?? 'road_straight' : null,
        selectedEntityId: action.mode === 'select' ? state.selectedEntityId : null,
      };
    }

    case 'SELECT_BUILD_TYPE': {
      if (!action.buildType) {
        return { ...state, toolMode: 'select', selectedBuildType: null };
      }
      const def = BUILDING_CATALOG[action.buildType];
      if (!state.unlockedStages.includes(def.unlockStage)) {
        const stageDef = getStageDefinition(def.unlockStage);
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification(
              'warning',
              'Building Locked',
              `${def.name} unlocks at Stage ${def.unlockStage}: ${stageDef.name}.`
            )
          ),
        };
      }
      return {
        ...state,
        toolMode: 'build',
        selectedBuildType: action.buildType,
        selectedEntityId: null,
      };
    }

    case 'ROTATE_BUILD': {
      return {
        ...state,
        buildRotation: (((state.buildRotation + 1) % 4) as 0 | 1 | 2 | 3),
      };
    }

    case 'SET_HOVERED_CELL': {
      if (
        state.hoveredCell?.gx === action.cell?.gx &&
        state.hoveredCell?.gz === action.cell?.gz
      ) {
        return state;
      }
      return { ...state, hoveredCell: action.cell };
    }

    case 'SELECT_ENTITY': {
      return { ...state, selectedEntityId: action.entityId };
    }

    case 'PLACE_ENTITY': {
      if (!state.selectedBuildType) return state;
      const def = BUILDING_CATALOG[state.selectedBuildType];

      if (!state.unlockedStages.includes(def.unlockStage)) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('warning', 'Locked', `${def.name} requires Stage ${def.unlockStage}.`)
          ),
        };
      }

      const check = canPlaceAt(action.gx, action.gz, state.entities);
      if (!check.valid) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification('error', 'Invalid Placement', check.reason ?? 'Cannot build here.')
          ),
        };
      }

      if (state.money < def.cost) {
        return {
          ...state,
          notifications: pushNotification(
            state,
            makeNotification(
              'warning',
              'Insufficient Funds',
              `${def.name} costs $${def.cost.toLocaleString()}, but you have $${state.money.toLocaleString()}.`
            )
          ),
        };
      }

      const entity: PlacedEntity = {
        id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: def.id,
        gx: action.gx,
        gz: action.gz,
        rotation: state.buildRotation,
        variant: (action.gx * 7 + action.gz * 13 + state.entities.length) % 4,
        builtDay: state.day,
        builtAt: Date.now(),
      };

      const nextEntities = [...state.entities, entity];
      const nextMoney = state.money - def.cost;
      const nextExpenses = state.totalExpenses + def.cost;
      const nextMetrics = calculateCityMetrics(nextEntities, state.population, state.currentStage, false);

      let notifications = state.notifications;
      // Gently warn if player placed a building needing road access without one nearby
      if (def.requiresRoad) {
        const hasRoad = nextEntities.some(
          (e) =>
            BUILDING_CATALOG[e.type].isRoad &&
            Math.abs(e.gx - entity.gx) + Math.abs(e.gz - entity.gz) === 1
        );
        if (!hasRoad) {
          notifications = pushNotification(
            state,
            makeNotification(
              'info',
              'Road Access Needed',
              `Connect ${def.shortName} to a road for full population and revenue.`
            )
          );
        }
      }

      return {
        ...state,
        entities: nextEntities,
        money: nextMoney,
        totalExpenses: nextExpenses,
        population: nextMetrics.population,
        metrics: nextMetrics,
        notifications,
      };
    }

    case 'DEMOLISH_AT': {
      const target = state.entities.find((e) => e.gx === action.gx && e.gz === action.gz);
      if (!target) return state;
      return gameReducer(state, { type: 'DEMOLISH_ENTITY', entityId: target.id });
    }

    case 'DEMOLISH_ENTITY': {
      const target = state.entities.find((e) => e.id === action.entityId);
      if (!target) return state;
      const def = BUILDING_CATALOG[target.type];
      const refund = Math.round(def.cost * (def.refundRate ?? DEFAULT_REFUND_RATE));
      const nextEntities = state.entities.filter((e) => e.id !== action.entityId);
      const nextMoney = state.money + refund;
      const nextMetrics = calculateCityMetrics(nextEntities, state.population, state.currentStage, false);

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
          makeNotification('info', 'Demolished', `Removed ${def.name} (+$${refund.toLocaleString()} refund).`)
        ),
      };
    }

    case 'SIMULATION_TICK': {
      if (state.screen !== 'playing' || state.speed === 0 || state.pausedMenuOpen) {
        return state;
      }

      const nextDay = state.day + 1;
      const nextMetrics = calculateCityMetrics(state.entities, state.population, state.currentStage, true);
      const { totalIncome, maintenanceCost, netIncome } = nextMetrics.economy;

      let nextMoney = Math.max(DEBT_LIMIT, state.money + netIncome);
      const nextRevenue = state.totalRevenue + totalIncome;
      const nextExpenses = state.totalExpenses + maintenanceCost;
      let nextDebtDays = nextMoney < 0 ? state.debtDays + 1 : 0;
      let nextNotifications = state.notifications;

      if (nextMoney < 0 && state.money >= 0) {
        nextNotifications = pushNotification(
          { ...state, notifications: nextNotifications },
          makeNotification(
            'error',
            'City in Debt!',
            'Operating costs exceed income. Add shops/factories or remove unused services to recover.'
          )
        );
      } else if (nextMoney <= DEBT_LIMIT) {
        nextNotifications = pushNotification(
          { ...state, notifications: nextNotifications },
          makeNotification(
            'error',
            'Credit Limit Reached',
            'Emergency halt at -$5,000. Demolish costly buildings or wait for tax revenue.'
          )
        );
      }

      let nextStage = state.currentStage;
      let nextUnlockedStages = state.unlockedStages;

      const unlocked = checkNextStageUnlock(nextStage, nextMetrics, nextRevenue, nextMoney);
      if (unlocked !== null) {
        const stageDef = getStageDefinition(unlocked);
        nextStage = unlocked;
        nextUnlockedStages = Array.from(new Set([...state.unlockedStages, unlocked])).sort();
        nextMoney += stageDef.bonusGrant;
        nextNotifications = pushNotification(
          { ...state, notifications: nextNotifications },
          makeNotification('milestone', `Stage ${unlocked}: ${stageDef.name}!`, getStageUnlockMessage(unlocked))
        );
      }

      const nextHistory = [
        ...state.history,
        {
          day: nextDay,
          money: nextMoney,
          population: nextMetrics.population,
          happiness: nextMetrics.happiness,
          netIncome,
        },
      ].slice(-MAX_HISTORY_POINTS);

      return {
        ...state,
        day: nextDay,
        money: nextMoney,
        peakMoney: Math.max(state.peakMoney, nextMoney),
        totalRevenue: nextRevenue,
        totalExpenses: nextExpenses,
        population: nextMetrics.population,
        currentStage: nextStage,
        unlockedStages: nextUnlockedStages,
        metrics: nextMetrics,
        history: nextHistory,
        debtDays: nextDebtDays,
        notifications: nextNotifications,
      };
    }

    case 'SET_SPEED':
      return { ...state, speed: action.speed };

    case 'SET_TIME_OF_DAY':
      return {
        ...state,
        settings: { ...state.settings, timeOfDay: ((action.timeOfDay % 24) + 24) % 24 },
      };

    case 'UPDATE_SETTINGS':
      return {
        ...state,
        settings: { ...state.settings, ...action.patch },
      };

    case 'RESET_CAMERA':
      return { ...state, cameraResetTrigger: state.cameraResetTrigger + 1 };

    case 'TOGGLE_PAUSE_MENU':
      return {
        ...state,
        pausedMenuOpen: action.open ?? !state.pausedMenuOpen,
        settingsOpen: false,
        helpOpen: false,
        milestonesOpen: false,
      };

    case 'TOGGLE_SETTINGS':
      return {
        ...state,
        settingsOpen: action.open ?? !state.settingsOpen,
      };

    case 'TOGGLE_HELP':
      return {
        ...state,
        helpOpen: action.open ?? !state.helpOpen,
      };

    case 'TOGGLE_MILESTONES':
      return {
        ...state,
        milestonesOpen: action.open ?? !state.milestonesOpen,
      };

    case 'ADD_NOTIFICATION':
      return { ...state, notifications: pushNotification(state, action.notification) };

    case 'DISMISS_NOTIFICATION':
      return { ...state, notifications: state.notifications.filter((n) => n.id !== action.id) };

    case 'SET_SAVE_RESULT': {
      let notifications = state.notifications;
      if (!action.silent) {
        notifications = pushNotification(
          state,
          action.ok
            ? makeNotification('success', 'Game Saved', 'Your city progress is saved locally.')
            : makeNotification('error', 'Save Failed', action.error ?? 'Could not save to LocalStorage.')
        );
      }
      return {
        ...state,
        saveStatus: action.ok ? 'saved' : 'error',
        lastSavedAt: action.ok ? action.savedAt : state.lastSavedAt,
        hasSave: action.ok ? true : state.hasSave,
        notifications,
      };
    }

    case 'SET_HAS_SAVE':
      return { ...state, hasSave: action.hasSave };

    default:
      return state;
  }
}
