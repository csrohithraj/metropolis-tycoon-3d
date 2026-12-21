import { STARTING_BALANCE } from '../data/constants';
import { getScenarioDefinition } from '../data/scenarios';
import { DEFAULT_BUDGETS, DEFAULT_SETTINGS, DEFAULT_TAXES, hasSavedGame } from '../storage/saveManager';
import { calculateCityMetrics } from '../systems/population';
import { createScenarioStarterCity } from '../systems/simulation';
import {
  GameMode,
  GameSettings,
  GameState,
  MapId,
  NotificationItem,
  SandboxOptions,
  SaveDataV2,
} from '../types/game';

export const DEFAULT_SANDBOX: SandboxOptions = {
  startingMoney: 250000,
  unlimitedMoney: false,
  unlockAllBuildings: true,
  unlockAllSectors: true,
};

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
  config?: {
    mode?: GameMode;
    mapId?: MapId;
    scenarioId?: string | null;
    cityName?: string;
    sandboxOptions?: SandboxOptions;
    screen?: 'menu' | 'playing';
    activeSlot?: number;
  },
  settings?: GameSettings
): GameState {
  const mode = config?.mode ?? 'career';
  const scenario = mode === 'scenario' ? getScenarioDefinition(config?.scenarioId ?? null) : null;
  const mapId = scenario ? scenario.mapId : (config?.mapId ?? 'harbor_bay');
  const sandboxOptions = config?.sandboxOptions ?? { ...DEFAULT_SANDBOX };
  const s = settings ? { ...settings } : { ...DEFAULT_SETTINGS };

  const startingStage = scenario
    ? scenario.startingStage
    : mode === 'sandbox' && sandboxOptions.unlockAllBuildings
      ? 6
      : 1;
  const unlockedStages = Array.from({ length: startingStage }, (_, i) => i + 1);
  const unlockedSectors =
    mode === 'sandbox' && sandboxOptions.unlockAllSectors
      ? [0, 1, 2, 3, 4, 5, 6, 7, 8]
      : scenario
        ? [3, 4, 5, 7]
        : [4, 7];

  const money = scenario
    ? scenario.startingMoney
    : mode === 'sandbox'
      ? sandboxOptions.unlimitedMoney
        ? 9999999
        : sandboxOptions.startingMoney
      : STARTING_BALANCE;

  const entities = scenario ? createScenarioStarterCity(scenario.id, mapId) : [];
  const cityName = config?.cityName?.trim() || (scenario ? scenario.name : 'Harborview');

  const initialMetrics = calculateCityMetrics({
    entities,
    districts: [],
    currentPopulation: scenario ? 40 : 0,
    currentStage: startingStage,
    mapId,
    taxes: { ...DEFAULT_TAXES },
    budgets: { ...DEFAULT_BUDGETS },
    loans: [],
    weather: s.weather,
    unlockedResearch: [],
    advancePopulation: false,
  });

  return {
    screen: config?.screen ?? 'menu',
    mode,
    mapId,
    scenarioId: scenario?.id ?? null,
    scenarioCompleted: false,
    sandboxOptions,
    cityName,
    day: 1,
    month: 1,
    year: 2026,
    tickProgress: 0,
    money,
    peakMoney: money,
    totalRevenue: 0,
    totalExpenses: 0,
    population: initialMetrics.population,
    currentStage: startingStage,
    unlockedStages,
    unlockedSectors,
    entities,
    zones: {},
    districts: [],
    activeDistrictId: null,
    loans: [],
    taxes: { ...DEFAULT_TAXES },
    budgets: { ...DEFAULT_BUDGETS },
    unlockedResearch: [],
    completedMissions: [],
    tutorialDismissed: mode !== 'career',
    tutorialStep: 0,
    metrics: initialMetrics,
    history: [
      {
        day: 1,
        money,
        population: initialMetrics.population,
        happiness: initialMetrics.happiness,
        netIncome: initialMetrics.economy.netIncome,
        trafficFlow: initialMetrics.traffic.avgFlow,
        landValue: initialMetrics.avgLandValue,
      },
    ],
    toolMode: 'build',
    selectedBuildType: 'road_straight',
    selectedZoneType: 'res_low',
    buildRotation: 0,
    selectedEntityId: null,
    hoveredCell: null,
    dragStartCell: null,
    overlayMode: 'none',
    cameraPreset: 'aerial',
    cameraPresetTrigger: 0,
    followVehicleId: null,
    speed: 1,
    lastSavedAt: null,
    saveStatus: 'idle',
    activeSlot: config?.activeSlot ?? 0,
    cameraResetTrigger: 0,
    pausedMenuOpen: false,
    settingsOpen: false,
    helpOpen: false,
    creditsOpen: false,
    newGameModalOpen: false,
    managementOpen: false,
    managementTab: 'economy',
    milestonesOpen: false,
    settings: s,
    notifications: [],
    debtDays: 0,
    hasSave: typeof window !== 'undefined' ? hasSavedGame() : false,
  };
}

export function hydrateStateFromSave(save: SaveDataV2, slot: number, migrated = false): GameState {
  const metrics = calculateCityMetrics({
    entities: save.entities,
    districts: save.districts,
    currentPopulation: save.population,
    currentStage: save.currentStage,
    mapId: save.mapId,
    taxes: save.taxes,
    budgets: save.budgets,
    loans: save.loans,
    weather: save.settings.weather,
    unlockedResearch: save.unlockedResearch,
    advancePopulation: false,
  });

  const base = createInitialGameState(
    {
      mode: save.mode,
      mapId: save.mapId,
      scenarioId: save.scenarioId,
      cityName: save.cityName,
      sandboxOptions: save.sandboxOptions,
      screen: 'playing',
      activeSlot: slot,
    },
    save.settings
  );

  return {
    ...base,
    scenarioCompleted: save.scenarioCompleted,
    day: save.day,
    month: save.month,
    year: save.year,
    money: save.money,
    peakMoney: save.peakMoney,
    totalRevenue: save.totalRevenue,
    totalExpenses: save.totalExpenses,
    population: metrics.population,
    currentStage: save.currentStage,
    unlockedStages: save.unlockedStages,
    unlockedSectors: save.unlockedSectors,
    entities: save.entities,
    zones: save.zones,
    districts: save.districts,
    loans: save.loans,
    taxes: save.taxes,
    budgets: save.budgets,
    unlockedResearch: save.unlockedResearch,
    completedMissions: save.completedMissions,
    tutorialDismissed: save.tutorialDismissed,
    tutorialStep: save.tutorialStep,
    debtDays: save.debtDays,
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
              trafficFlow: metrics.traffic.avgFlow,
              landValue: metrics.avgLandValue,
            },
          ],
    toolMode: 'select',
    selectedBuildType: null,
    lastSavedAt: save.savedAt,
    saveStatus: 'saved',
    hasSave: true,
    notifications: [
      makeNotification(
        'success',
        migrated ? 'Legacy Save Migrated!' : 'City Loaded',
        migrated
          ? `Migrated ${save.cityName} into the expanded 48×48 world (Day ${save.day}).`
          : `Welcome back to ${save.cityName} (Day ${save.day}).`
      ),
    ],
  };
}
