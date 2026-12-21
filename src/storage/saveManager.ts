import { BUILDING_CATALOG } from '../data/buildings';
import {
  GRID_SIZE,
  NUM_SAVE_SLOTS,
  SAVE_STORAGE_KEY_PREFIX,
  SAVE_STORAGE_KEY_V1,
  SAVE_VERSION,
} from '../data/constants';
import {
  BuildingTypeId,
  District,
  GameMode,
  GameSettings,
  GameState,
  Loan,
  MapId,
  PlacedEntity,
  SaveDataV1,
  SaveDataV2,
  SaveSlotSummary,
  ServiceBudgets,
  TaxRates,
  ZoneType,
} from '../types/game';

export const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  soundVolume: 0.45,
  sfxVolume: 0.72,
  ambientVolume: 0.45,
  autoDayNight: true,
  timeOfDay: 10.5,
  autoWeather: true,
  weather: 'clear',
  season: 'spring',
  showGrid: true,
  quality: 'high',
  autoSave: true,
};

export const DEFAULT_TAXES: TaxRates = {
  residential: 9,
  commercial: 9,
  industrial: 9,
  office: 9,
};

export const DEFAULT_BUDGETS: ServiceBudgets = {
  utilities: 100,
  healthcare: 100,
  education: 100,
  safety: 100,
  transport: 100,
};

function slotKey(slot: number): string {
  const safe = Math.max(0, Math.min(NUM_SAVE_SLOTS - 1, Math.floor(slot)));
  return `${SAVE_STORAGE_KEY_PREFIX}${safe}`;
}

function sanitizeSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const s = raw as Record<string, unknown>;
  const quality =
    s.quality === 'low' || s.quality === 'medium' || s.quality === 'high' || s.quality === 'ultra'
      ? s.quality
      : 'high';
  const weather =
    s.weather === 'clear' || s.weather === 'cloudy' || s.weather === 'rain' || s.weather === 'storm' || s.weather === 'fog'
      ? s.weather
      : 'clear';
  const season =
    s.season === 'spring' || s.season === 'summer' || s.season === 'autumn' || s.season === 'winter'
      ? s.season
      : 'spring';

  return {
    soundEnabled: typeof s.soundEnabled === 'boolean' ? s.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    soundVolume: typeof s.soundVolume === 'number' ? Math.max(0, Math.min(1, s.soundVolume)) : DEFAULT_SETTINGS.soundVolume,
    sfxVolume: typeof s.sfxVolume === 'number' ? Math.max(0, Math.min(1, s.sfxVolume)) : DEFAULT_SETTINGS.sfxVolume,
    ambientVolume:
      typeof s.ambientVolume === 'number' ? Math.max(0, Math.min(1, s.ambientVolume)) : DEFAULT_SETTINGS.ambientVolume,
    autoDayNight: typeof s.autoDayNight === 'boolean' ? s.autoDayNight : DEFAULT_SETTINGS.autoDayNight,
    timeOfDay:
      typeof s.timeOfDay === 'number' && Number.isFinite(s.timeOfDay)
        ? ((s.timeOfDay % 24) + 24) % 24
        : DEFAULT_SETTINGS.timeOfDay,
    autoWeather: typeof s.autoWeather === 'boolean' ? s.autoWeather : DEFAULT_SETTINGS.autoWeather,
    weather,
    season,
    showGrid: typeof s.showGrid === 'boolean' ? s.showGrid : DEFAULT_SETTINGS.showGrid,
    quality,
    autoSave: typeof s.autoSave === 'boolean' ? s.autoSave : DEFAULT_SETTINGS.autoSave,
  };
}

function sanitizeEntities(rawList: unknown[], offset = 0): PlacedEntity[] {
  const seen = new Set<string>();
  const out: PlacedEntity[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    if (typeof e.id !== 'string' || !e.id) continue;
    if (typeof e.type !== 'string' || !(e.type in BUILDING_CATALOG)) continue;
    if (typeof e.gx !== 'number' || typeof e.gz !== 'number') continue;
    const gx = Math.floor(e.gx) + offset;
    const gz = Math.floor(e.gz) + offset;
    if (gx < 0 || gx >= GRID_SIZE || gz < 0 || gz >= GRID_SIZE) continue;
    const k = `${gx},${gz}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const rot = e.rotation === 1 || e.rotation === 2 || e.rotation === 3 ? e.rotation : 0;
    const lvl = e.level === 2 || e.level === 3 ? e.level : 1;
    out.push({
      id: e.id,
      type: e.type as BuildingTypeId,
      gx,
      gz,
      rotation: rot,
      variant: typeof e.variant === 'number' ? Math.abs(Math.floor(e.variant)) % 4 : 0,
      level: lvl,
      builtDay: typeof e.builtDay === 'number' ? e.builtDay : 1,
      builtAt: 0,
      zonedOrigin: typeof e.zonedOrigin === 'string' ? (e.zonedOrigin as ZoneType) : undefined,
      isBridge: Boolean(e.isBridge),
    });
  }
  return out;
}

/**
 * Automatically migrates an existing v1 (24x24) save into the new v2 (48x48)
 * centered in sector 4 (offset +12,+12), preserving every building and stat.
 */
function migrateV1ToV2(v1: SaveDataV1): SaveDataV2 {
  const entities = sanitizeEntities(Array.isArray(v1.entities) ? v1.entities : [], 12);
  const day = typeof v1.day === 'number' && v1.day >= 1 ? Math.floor(v1.day) : 1;
  return {
    version: SAVE_VERSION,
    savedAt: v1.savedAt || Date.now(),
    mode: 'career',
    mapId: 'harbor_bay',
    scenarioId: null,
    scenarioCompleted: false,
    sandboxOptions: {
      startingMoney: 65000,
      unlimitedMoney: false,
      unlockAllBuildings: false,
      unlockAllSectors: false,
    },
    cityName: v1.cityName || 'New Harbor',
    day,
    month: ((Math.floor((day - 1) / 30)) % 12) + 1,
    year: 2026 + Math.floor((day - 1) / 360),
    money: typeof v1.money === 'number' ? Math.round(v1.money) : 65000,
    peakMoney: typeof v1.peakMoney === 'number' ? Math.round(v1.peakMoney) : 65000,
    totalRevenue: typeof v1.totalRevenue === 'number' ? Math.round(v1.totalRevenue) : 0,
    totalExpenses: typeof v1.totalExpenses === 'number' ? Math.round(v1.totalExpenses) : 0,
    population: typeof v1.population === 'number' ? Math.round(v1.population) : 0,
    currentStage: Math.max(1, Math.min(6, v1.currentStage || 1)),
    unlockedStages: Array.isArray(v1.unlockedStages) && v1.unlockedStages.length > 0 ? v1.unlockedStages : [1],
    unlockedSectors: [4, 7],
    debtDays: v1.debtDays || 0,
    entities,
    zones: {},
    districts: [],
    loans: [],
    taxes: { ...DEFAULT_TAXES },
    budgets: { ...DEFAULT_BUDGETS },
    unlockedResearch: [],
    completedMissions: [],
    tutorialDismissed: true,
    tutorialStep: 99,
    history: (Array.isArray(v1.history) ? v1.history : []).slice(-48).map((h) => ({
      ...h,
      trafficFlow: 95,
      landValue: 50,
    })),
    settings: sanitizeSettings(v1.settings),
  };
}

export function listSaveSlots(): SaveSlotSummary[] {
  const summaries: SaveSlotSummary[] = [];
  for (let i = 0; i < NUM_SAVE_SLOTS; i++) {
    try {
      const raw = window.localStorage.getItem(slotKey(i));
      if (!raw && i === 0) {
        const legacy = window.localStorage.getItem(SAVE_STORAGE_KEY_V1);
        if (legacy) {
          const parsed = JSON.parse(legacy) as SaveDataV1;
          if (parsed && parsed.version === 1) {
            summaries.push({
              slot: 0,
              exists: true,
              cityName: parsed.cityName || 'New Harbor',
              day: parsed.day,
              population: parsed.population,
              money: parsed.money,
              stage: parsed.currentStage,
              mode: 'career',
              mapId: 'harbor_bay',
              savedAt: parsed.savedAt,
              version: 1,
            });
            continue;
          }
        }
      }
      if (!raw) {
        summaries.push({ slot: i, exists: false });
        continue;
      }
      const parsed = JSON.parse(raw) as Partial<SaveDataV2>;
      if (parsed && parsed.version === SAVE_VERSION) {
        summaries.push({
          slot: i,
          exists: true,
          cityName: parsed.cityName || 'New Harbor',
          day: parsed.day,
          population: parsed.population,
          money: parsed.money,
          stage: parsed.currentStage,
          mode: parsed.mode || 'career',
          mapId: parsed.mapId || 'harbor_bay',
          savedAt: parsed.savedAt,
          version: 2,
        });
      } else {
        summaries.push({ slot: i, exists: false });
      }
    } catch {
      summaries.push({ slot: i, exists: false });
    }
  }
  return summaries;
}

export function hasSavedGame(): boolean {
  return listSaveSlots().some((s) => s.exists);
}

export function getMostRecentSaveSlot(): number {
  const existing = listSaveSlots().filter((s) => s.exists);
  if (existing.length === 0) return 0;
  existing.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
  return existing[0].slot;
}

export function saveGameToStorage(
  state: GameState,
  slot = state.activeSlot
): { ok: boolean; savedAt: number; error?: string } {
  try {
    const savedAt = Date.now();
    const payload: SaveDataV2 = {
      version: SAVE_VERSION,
      savedAt,
      mode: state.mode,
      mapId: state.mapId,
      scenarioId: state.scenarioId,
      scenarioCompleted: state.scenarioCompleted,
      sandboxOptions: state.sandboxOptions,
      cityName: state.cityName,
      day: state.day,
      month: state.month,
      year: state.year,
      money: state.money,
      peakMoney: state.peakMoney,
      totalRevenue: state.totalRevenue,
      totalExpenses: state.totalExpenses,
      population: state.population,
      currentStage: state.currentStage,
      unlockedStages: state.unlockedStages,
      unlockedSectors: state.unlockedSectors,
      debtDays: state.debtDays,
      entities: state.entities,
      zones: state.zones,
      districts: state.districts,
      loans: state.loans,
      taxes: state.taxes,
      budgets: state.budgets,
      unlockedResearch: state.unlockedResearch,
      completedMissions: state.completedMissions,
      tutorialDismissed: state.tutorialDismissed,
      tutorialStep: state.tutorialStep,
      history: state.history,
      settings: state.settings,
    };
    window.localStorage.setItem(slotKey(slot), JSON.stringify(payload));
    return { ok: true, savedAt };
  } catch (err) {
    return {
      ok: false,
      savedAt: 0,
      error: err instanceof Error ? err.message : 'Unable to write to browser storage.',
    };
  }
}

export function loadGameFromStorage(
  slot?: number
): { data: SaveDataV2 | null; corrupted: boolean; migrated: boolean; slot: number } {
  const targetSlot = slot ?? getMostRecentSaveSlot();
  try {
    const raw = window.localStorage.getItem(slotKey(targetSlot));
    if (!raw) {
      if (targetSlot === 0) {
        const legacyRaw = window.localStorage.getItem(SAVE_STORAGE_KEY_V1);
        if (legacyRaw) {
          const legacy = JSON.parse(legacyRaw) as SaveDataV1;
          if (legacy && legacy.version === 1) {
            return { data: migrateV1ToV2(legacy), corrupted: false, migrated: true, slot: 0 };
          }
        }
      }
      return { data: null, corrupted: false, migrated: false, slot: targetSlot };
    }

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== SAVE_VERSION) {
      return { data: null, corrupted: true, migrated: false, slot: targetSlot };
    }

    const mode: GameMode =
      parsed.mode === 'sandbox' || parsed.mode === 'scenario' ? parsed.mode : 'career';
    const mapId: MapId =
      parsed.mapId === 'twin_rivers' || parsed.mapId === 'highland_mesa' ? parsed.mapId : 'harbor_bay';

    const rawTaxes = (parsed.taxes ?? {}) as Partial<TaxRates>;
    const taxes: TaxRates = {
      residential: Math.max(5, Math.min(20, Number(rawTaxes.residential ?? 9))),
      commercial: Math.max(5, Math.min(20, Number(rawTaxes.commercial ?? 9))),
      industrial: Math.max(5, Math.min(20, Number(rawTaxes.industrial ?? 9))),
      office: Math.max(5, Math.min(20, Number(rawTaxes.office ?? 9))),
    };

    const rawBudgets = (parsed.budgets ?? {}) as Partial<ServiceBudgets>;
    const budgets: ServiceBudgets = {
      utilities: Math.max(50, Math.min(150, Number(rawBudgets.utilities ?? 100))),
      healthcare: Math.max(50, Math.min(150, Number(rawBudgets.healthcare ?? 100))),
      education: Math.max(50, Math.min(150, Number(rawBudgets.education ?? 100))),
      safety: Math.max(50, Math.min(150, Number(rawBudgets.safety ?? 100))),
      transport: Math.max(50, Math.min(150, Number(rawBudgets.transport ?? 100))),
    };

    const data: SaveDataV2 = {
      version: SAVE_VERSION,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      mode,
      mapId,
      scenarioId: typeof parsed.scenarioId === 'string' ? parsed.scenarioId : null,
      scenarioCompleted: Boolean(parsed.scenarioCompleted),
      sandboxOptions: {
        startingMoney: Number((parsed.sandboxOptions as Record<string, unknown> | undefined)?.startingMoney ?? 65000),
        unlimitedMoney: Boolean((parsed.sandboxOptions as Record<string, unknown> | undefined)?.unlimitedMoney),
        unlockAllBuildings: Boolean((parsed.sandboxOptions as Record<string, unknown> | undefined)?.unlockAllBuildings),
        unlockAllSectors: Boolean((parsed.sandboxOptions as Record<string, unknown> | undefined)?.unlockAllSectors),
      },
      cityName: typeof parsed.cityName === 'string' && parsed.cityName.trim() ? parsed.cityName : 'New Harbor',
      day: typeof parsed.day === 'number' && parsed.day >= 1 ? Math.floor(parsed.day) : 1,
      month: typeof parsed.month === 'number' && parsed.month >= 1 ? Math.floor(parsed.month) : 1,
      year: typeof parsed.year === 'number' && parsed.year >= 2026 ? Math.floor(parsed.year) : 2026,
      money: typeof parsed.money === 'number' && Number.isFinite(parsed.money) ? Math.round(parsed.money) : 65000,
      peakMoney: typeof parsed.peakMoney === 'number' ? Math.round(parsed.peakMoney) : 65000,
      totalRevenue: typeof parsed.totalRevenue === 'number' ? Math.max(0, Math.round(parsed.totalRevenue)) : 0,
      totalExpenses: typeof parsed.totalExpenses === 'number' ? Math.max(0, Math.round(parsed.totalExpenses)) : 0,
      population: typeof parsed.population === 'number' ? Math.max(0, Math.round(parsed.population)) : 0,
      currentStage:
        typeof parsed.currentStage === 'number' && parsed.currentStage >= 1 && parsed.currentStage <= 6
          ? Math.floor(parsed.currentStage)
          : 1,
      unlockedStages:
        Array.isArray(parsed.unlockedStages) && parsed.unlockedStages.length > 0
          ? Array.from(new Set(parsed.unlockedStages.filter((n): n is number => typeof n === 'number')))
          : [1],
      unlockedSectors:
        Array.isArray(parsed.unlockedSectors) && parsed.unlockedSectors.length > 0
          ? Array.from(new Set(parsed.unlockedSectors.filter((n): n is number => typeof n === 'number' && n >= 0 && n <= 8)))
          : [4],
      debtDays: typeof parsed.debtDays === 'number' ? Math.max(0, Math.floor(parsed.debtDays)) : 0,
      entities: sanitizeEntities(Array.isArray(parsed.entities) ? parsed.entities : [], 0),
      zones: parsed.zones && typeof parsed.zones === 'object' ? (parsed.zones as Record<string, ZoneType>) : {},
      districts: Array.isArray(parsed.districts) ? (parsed.districts as District[]) : [],
      loans: Array.isArray(parsed.loans) ? (parsed.loans as Loan[]) : [],
      taxes,
      budgets,
      unlockedResearch: Array.isArray(parsed.unlockedResearch)
        ? parsed.unlockedResearch.filter((id): id is string => typeof id === 'string')
        : [],
      completedMissions: Array.isArray(parsed.completedMissions)
        ? parsed.completedMissions.filter((id): id is string => typeof id === 'string')
        : [],
      tutorialDismissed: Boolean(parsed.tutorialDismissed),
      tutorialStep: typeof parsed.tutorialStep === 'number' ? parsed.tutorialStep : 0,
      history: Array.isArray(parsed.history) ? (parsed.history as SaveDataV2['history']).slice(-48) : [],
      settings: sanitizeSettings(parsed.settings),
    };

    return { data, corrupted: false, migrated: false, slot: targetSlot };
  } catch {
    return { data: null, corrupted: true, migrated: false, slot: targetSlot };
  }
}

export function deleteSavedGame(slot = 0): void {
  try {
    window.localStorage.removeItem(slotKey(slot));
  } catch {
    // ignore
  }
}
