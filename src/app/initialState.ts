import { STARTING_BALANCE } from '../data/constants';
import { DEFAULT_SETTINGS, hasSavedGame } from '../storage/saveManager';
import { calculateCityMetrics } from '../systems/population';
import { GameSettings, GameState, NotificationItem, SaveDataV1 } from '../types/game';

export function makeNotification(
  type: NotificationItem['type'],
  title: string,
  message: string
): NotificationItem {
  return {
    id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    title,
    message,
    createdAt: Date.now(),
  };
}

export function createInitialGameState(
  overrides?: Partial<GameState>,
  settings?: GameSettings
): GameState {
  const initialMetrics = calculateCityMetrics([], 0, 1, false);
  return {
    screen: 'menu',
    day: 1,
    tickProgress: 0,
    money: STARTING_BALANCE,
    peakMoney: STARTING_BALANCE,
    totalRevenue: 0,
    totalExpenses: 0,
    population: 0,
    currentStage: 1,
    unlockedStages: [1],
    entities: [],
    metrics: initialMetrics,
    history: [
      {
        day: 1,
        money: STARTING_BALANCE,
        population: 0,
        happiness: initialMetrics.happiness,
        netIncome: 0,
      },
    ],
    toolMode: 'build',
    selectedBuildType: 'road_straight',
    buildRotation: 0,
    selectedEntityId: null,
    hoveredCell: null,
    speed: 1,
    lastSavedAt: null,
    saveStatus: 'idle',
    cameraResetTrigger: 0,
    pausedMenuOpen: false,
    settingsOpen: false,
    helpOpen: false,
    milestonesOpen: false,
    settings: settings ? { ...settings } : { ...DEFAULT_SETTINGS },
    notifications: [],
    debtDays: 0,
    hasSave: typeof window !== 'undefined' ? hasSavedGame() : false,
    cityName: 'New Harbor',
    ...overrides,
  };
}

export function hydrateStateFromSave(save: SaveDataV1): GameState {
  const metrics = calculateCityMetrics(save.entities, save.population, save.currentStage, false);
  return createInitialGameState(
    {
      screen: 'playing',
      day: save.day,
      money: save.money,
      peakMoney: save.peakMoney,
      totalRevenue: save.totalRevenue,
      totalExpenses: save.totalExpenses,
      population: metrics.population,
      currentStage: save.currentStage,
      unlockedStages: save.unlockedStages,
      debtDays: save.debtDays,
      entities: save.entities,
      metrics,
      history:
        save.history.length > 0
          ? save.history
          : [
              {
                day: save.day,
                money: save.money,
                population: metrics.population,
                happiness: metrics.happiness,
                netIncome: metrics.economy.netIncome,
              },
            ],
      toolMode: 'select',
      selectedBuildType: null,
      lastSavedAt: save.savedAt,
      saveStatus: 'saved',
      hasSave: true,
      cityName: save.cityName,
      notifications: [
        makeNotification('success', 'City Loaded', `Welcome back to ${save.cityName} (Day ${save.day}).`),
      ],
    },
    save.settings
  );
}
