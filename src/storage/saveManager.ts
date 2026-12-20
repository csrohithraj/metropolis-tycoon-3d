import { BUILDING_CATALOG } from '../data/buildings';
import { GRID_SIZE, SAVE_STORAGE_KEY, SAVE_VERSION } from '../data/constants';
import { BuildingTypeId, GameSettings, GameState, PlacedEntity, SaveDataV1 } from '../types/game';

export const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  soundVolume: 0.45,
  autoDayNight: true,
  timeOfDay: 10.5, // Crisp late-morning sunlight
  showGrid: true,
  quality: 'high',
  autoSave: true,
};

function isValidEntity(raw: unknown): raw is PlacedEntity {
  if (!raw || typeof raw !== 'object') return false;
  const e = raw as Record<string, unknown>;
  if (typeof e.id !== 'string' || !e.id) return false;
  if (typeof e.type !== 'string' || !(e.type in BUILDING_CATALOG)) return false;
  if (typeof e.gx !== 'number' || !Number.isInteger(e.gx) || e.gx < 0 || e.gx >= GRID_SIZE) return false;
  if (typeof e.gz !== 'number' || !Number.isInteger(e.gz) || e.gz < 0 || e.gz >= GRID_SIZE) return false;
  return true;
}

function sanitizeSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const s = raw as Record<string, unknown>;
  const quality = s.quality === 'low' || s.quality === 'medium' || s.quality === 'high' ? s.quality : 'high';
  return {
    soundEnabled: typeof s.soundEnabled === 'boolean' ? s.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    soundVolume:
      typeof s.soundVolume === 'number' && Number.isFinite(s.soundVolume)
        ? Math.max(0, Math.min(1, s.soundVolume))
        : DEFAULT_SETTINGS.soundVolume,
    autoDayNight: typeof s.autoDayNight === 'boolean' ? s.autoDayNight : DEFAULT_SETTINGS.autoDayNight,
    timeOfDay:
      typeof s.timeOfDay === 'number' && Number.isFinite(s.timeOfDay)
        ? ((s.timeOfDay % 24) + 24) % 24
        : DEFAULT_SETTINGS.timeOfDay,
    showGrid: typeof s.showGrid === 'boolean' ? s.showGrid : DEFAULT_SETTINGS.showGrid,
    quality,
    autoSave: typeof s.autoSave === 'boolean' ? s.autoSave : DEFAULT_SETTINGS.autoSave,
  };
}

export function hasSavedGame(): boolean {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as unknown;
    return Boolean(parsed && typeof parsed === 'object' && (parsed as { version?: number }).version === SAVE_VERSION);
  } catch {
    return false;
  }
}

export function saveGameToStorage(state: GameState): { ok: boolean; savedAt: number; error?: string } {
  try {
    const savedAt = Date.now();
    const payload: SaveDataV1 = {
      version: SAVE_VERSION,
      savedAt,
      cityName: state.cityName,
      day: state.day,
      money: state.money,
      peakMoney: state.peakMoney,
      totalRevenue: state.totalRevenue,
      totalExpenses: state.totalExpenses,
      population: state.population,
      currentStage: state.currentStage,
      unlockedStages: state.unlockedStages,
      debtDays: state.debtDays,
      entities: state.entities,
      history: state.history,
      settings: state.settings,
    };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, savedAt };
  } catch (err) {
    return {
      ok: false,
      savedAt: 0,
      error: err instanceof Error ? err.message : 'Unable to write to browser storage.',
    };
  }
}

export function loadGameFromStorage(): { data: SaveDataV1 | null; corrupted: boolean } {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return { data: null, corrupted: false };

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== SAVE_VERSION) {
      return { data: null, corrupted: true };
    }

    const rawEntities = Array.isArray(parsed.entities) ? parsed.entities : [];
    const seen = new Set<string>();
    const entities: PlacedEntity[] = [];
    for (const item of rawEntities) {
      if (!isValidEntity(item)) continue;
      const key = `${item.gx},${item.gz}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const rot = item.rotation === 1 || item.rotation === 2 || item.rotation === 3 ? item.rotation : 0;
      entities.push({
        id: item.id,
        type: item.type as BuildingTypeId,
        gx: item.gx,
        gz: item.gz,
        rotation: rot,
        variant: typeof item.variant === 'number' ? Math.abs(Math.floor(item.variant)) % 4 : 0,
        builtDay: typeof item.builtDay === 'number' && Number.isFinite(item.builtDay) ? item.builtDay : 1,
        builtAt: 0,
      });
    }

    const day =
      typeof parsed.day === 'number' && Number.isFinite(parsed.day) && parsed.day >= 1
        ? Math.floor(parsed.day)
        : 1;
    const money =
      typeof parsed.money === 'number' && Number.isFinite(parsed.money) ? Math.round(parsed.money) : 50000;
    const currentStage =
      typeof parsed.currentStage === 'number' && parsed.currentStage >= 1 && parsed.currentStage <= 5
        ? Math.floor(parsed.currentStage)
        : 1;
    const unlockedStages = Array.isArray(parsed.unlockedStages)
      ? Array.from(
          new Set(
            parsed.unlockedStages.filter(
              (s): s is number => typeof s === 'number' && s >= 1 && s <= 5
            )
          )
        )
      : [1];
    if (!unlockedStages.includes(1)) unlockedStages.unshift(1);

    const history = Array.isArray(parsed.history)
      ? parsed.history
          .filter(
            (h): h is SaveDataV1['history'][number] =>
              Boolean(
                h &&
                  typeof h === 'object' &&
                  typeof h.day === 'number' &&
                  typeof h.money === 'number' &&
                  typeof h.population === 'number' &&
                  typeof h.happiness === 'number'
              )
          )
          .slice(-30)
      : [];

    const data: SaveDataV1 = {
      version: SAVE_VERSION,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      cityName: typeof parsed.cityName === 'string' && parsed.cityName.trim() ? parsed.cityName : 'New Harbor',
      day,
      money,
      peakMoney:
        typeof parsed.peakMoney === 'number' && Number.isFinite(parsed.peakMoney)
          ? Math.max(money, Math.round(parsed.peakMoney))
          : money,
      totalRevenue:
        typeof parsed.totalRevenue === 'number' && Number.isFinite(parsed.totalRevenue)
          ? Math.max(0, Math.round(parsed.totalRevenue))
          : 0,
      totalExpenses:
        typeof parsed.totalExpenses === 'number' && Number.isFinite(parsed.totalExpenses)
          ? Math.max(0, Math.round(parsed.totalExpenses))
          : 0,
      population:
        typeof parsed.population === 'number' && Number.isFinite(parsed.population)
          ? Math.max(0, Math.round(parsed.population))
          : 0,
      currentStage,
      unlockedStages,
      debtDays: typeof parsed.debtDays === 'number' && parsed.debtDays >= 0 ? Math.floor(parsed.debtDays) : 0,
      entities,
      history,
      settings: sanitizeSettings(parsed.settings),
    };

    return { data, corrupted: false };
  } catch {
    return { data: null, corrupted: true };
  }
}

export function deleteSavedGame(): void {
  try {
    window.localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}
