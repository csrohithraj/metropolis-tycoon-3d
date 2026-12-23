import { BUILDING_CATALOG } from '../data/buildings';
import { getBuildingFootprint } from '../data/buildingFootprints';
import {
  GRID_SIZE,
  NUM_SAVE_SLOTS,
  SAVE_STORAGE_KEY_PREFIX,
  SAVE_STORAGE_KEY_PREFIX_V2,
  SAVE_STORAGE_KEY_PREFIX_V3,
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
  SaveDataV3,
  SaveDataV4,
  SaveSlotSummary,
  ServiceBudgets,
  TaxRates,
  ZoneType,
} from '../types/game';
import { PlacedBuilding, RoadNetwork, RoadNode, RoadSegment, UrbanPlot } from '../types/construction';
import { migrateLegacyEntitiesToFreeform } from '../construction/migration';
import { createEmptyRoadNetwork, recomputeRoadNetworkGeometry } from '../construction/roadNetwork';
import {
  extractSparseTerrainDeltas,
  getActiveTerrainField,
  mapIdToDefaultConfig,
} from '../terrain/heightfield';
import { createInitialEnvironmentState } from '../terrain/environmentSim';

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

function safeSlot(slot: number): number {
  return Math.max(0, Math.min(NUM_SAVE_SLOTS - 1, Math.floor(slot)));
}

function slotKeyV4(slot: number): string {
  return `${SAVE_STORAGE_KEY_PREFIX}${safeSlot(slot)}`;
}

function slotKeyV3(slot: number): string {
  return `${SAVE_STORAGE_KEY_PREFIX_V3}${safeSlot(slot)}`;
}

function slotKeyV2(slot: number): string {
  return `${SAVE_STORAGE_KEY_PREFIX_V2}${safeSlot(slot)}`;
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
    autoEvents: typeof s.autoEvents === 'boolean' ? s.autoEvents : true,
    weather,
    season,
    showGrid: typeof s.showGrid === 'boolean' ? s.showGrid : DEFAULT_SETTINGS.showGrid,
    quality,
    autoSave: typeof s.autoSave === 'boolean' ? s.autoSave : DEFAULT_SETTINGS.autoSave,
  };
}

function sanitizeTaxes(raw: unknown): TaxRates {
  const t = (raw ?? {}) as Partial<TaxRates>;
  return {
    residential: Math.max(5, Math.min(20, Number(t.residential ?? 9))),
    commercial: Math.max(5, Math.min(20, Number(t.commercial ?? 9))),
    industrial: Math.max(5, Math.min(20, Number(t.industrial ?? 9))),
    office: Math.max(5, Math.min(20, Number(t.office ?? 9))),
  };
}

function sanitizeBudgets(raw: unknown): ServiceBudgets {
  const b = (raw ?? {}) as Partial<ServiceBudgets>;
  return {
    utilities: Math.max(50, Math.min(150, Number(b.utilities ?? 100))),
    healthcare: Math.max(50, Math.min(150, Number(b.healthcare ?? 100))),
    education: Math.max(50, Math.min(150, Number(b.education ?? 100))),
    safety: Math.max(50, Math.min(150, Number(b.safety ?? 100))),
    transport: Math.max(50, Math.min(150, Number(b.transport ?? 100))),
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

function sanitizeBuildings(rawList: unknown[]): PlacedBuilding[] {
  const out: PlacedBuilding[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Record<string, unknown>;
    if (typeof b.id !== 'string' || !b.id) continue;
    if (typeof b.type !== 'string' || !(b.type in BUILDING_CATALOG)) continue;
    if (typeof b.x !== 'number' || typeof b.z !== 'number') continue;
    if (!Number.isFinite(b.x) || !Number.isFinite(b.z)) continue;
    const type = b.type as BuildingTypeId;
    const fp = getBuildingFootprint(type);
    const lvl = b.level === 2 || b.level === 3 ? b.level : 1;
    out.push({
      id: b.id,
      type,
      x: b.x,
      z: b.z,
      y: typeof b.y === 'number' && Number.isFinite(b.y) ? b.y : 0.05,
      angle: typeof b.angle === 'number' && Number.isFinite(b.angle) ? b.angle : 0,
      width: typeof b.width === 'number' && b.width > 0.3 ? b.width : fp.width,
      depth: typeof b.depth === 'number' && b.depth > 0.3 ? b.depth : fp.depth,
      footprintShape: fp.shape,
      variant: typeof b.variant === 'number' ? Math.abs(Math.floor(b.variant)) % 4 : 0,
      level: lvl,
      builtDay: typeof b.builtDay === 'number' ? b.builtDay : 1,
      builtAt: 0,
      zonedOrigin: typeof b.zonedOrigin === 'string' ? (b.zonedOrigin as ZoneType) : undefined,
      connectedRoadId: typeof b.connectedRoadId === 'string' ? b.connectedRoadId : null,
      plotId: typeof b.plotId === 'string' ? b.plotId : null,
      isBridge: Boolean(b.isBridge),
      legacyGx: typeof b.legacyGx === 'number' ? b.legacyGx : undefined,
      legacyGz: typeof b.legacyGz === 'number' ? b.legacyGz : undefined,
    });
  }
  return out;
}

function sanitizeRoadNetwork(raw: unknown, mapId: MapId): RoadNetwork {
  if (!raw || typeof raw !== 'object') return createEmptyRoadNetwork();
  const r = raw as Record<string, unknown>;
  const rawNodes = (r.nodes && typeof r.nodes === 'object' ? r.nodes : {}) as Record<string, unknown>;
  const rawSegs = (r.segments && typeof r.segments === 'object' ? r.segments : {}) as Record<string, unknown>;

  const nodes: Record<string, RoadNode> = {};
  for (const [id, val] of Object.entries(rawNodes)) {
    if (!val || typeof val !== 'object') continue;
    const n = val as Record<string, unknown>;
    if (typeof n.x !== 'number' || typeof n.z !== 'number') continue;
    nodes[id] = {
      id,
      x: n.x,
      z: n.z,
      y: typeof n.y === 'number' ? n.y : 0.05,
      elevationOffset: typeof n.elevationOffset === 'number' ? n.elevationOffset : 0,
      segmentIds: [],
      isIntersection: false,
      hasTrafficSignal: false,
    };
  }

  const segments: Record<string, RoadSegment> = {};
  for (const [id, val] of Object.entries(rawSegs)) {
    if (!val || typeof val !== 'object') continue;
    const s = val as Record<string, unknown>;
    if (typeof s.nodeA !== 'string' || typeof s.nodeB !== 'string') continue;
    if (!nodes[s.nodeA] || !nodes[s.nodeB]) continue;
    const type = typeof s.type === 'string' && s.type in BUILDING_CATALOG ? (s.type as BuildingTypeId) : 'road_straight';
    const cpRaw = s.controlPoint as { x?: number; z?: number } | null | undefined;
    const controlPoint =
      cpRaw && typeof cpRaw.x === 'number' && typeof cpRaw.z === 'number'
        ? { x: cpRaw.x, z: cpRaw.z }
        : null;
    segments[id] = {
      id,
      type,
      nodeA: s.nodeA,
      nodeB: s.nodeB,
      controlPoint,
      laneCount: typeof s.laneCount === 'number' ? s.laneCount : 2,
      widthScale: typeof s.widthScale === 'number' ? Math.max(0.75, Math.min(1.5, s.widthScale)) : 1,
      totalWidth: typeof s.totalWidth === 'number' ? s.totalWidth : 2.3,
      carriagewayWidth: typeof s.carriagewayWidth === 'number' ? s.carriagewayWidth : 1.48,
      medianWidth: typeof s.medianWidth === 'number' ? s.medianWidth : 0,
      sidewalkWidth: typeof s.sidewalkWidth === 'number' ? s.sidewalkWidth : 0.41,
      length: typeof s.length === 'number' ? s.length : 1,
      samples: [],
      tangents: [],
      arcLengths: [],
      isBridge: Boolean(s.isBridge),
      elevationHeight:
        typeof s.elevationHeight === 'number' && Number.isFinite(s.elevationHeight)
          ? Math.max(-6, Math.min(6, s.elevationHeight))
          : 0,
      terrainHeights: [],
      elevationStart: typeof s.elevationStart === 'number' ? s.elevationStart : 0,
      elevationEnd: typeof s.elevationEnd === 'number' ? s.elevationEnd : 0,
      builtDay: typeof s.builtDay === 'number' ? s.builtDay : 1,
      builtAt: 0,
    };
  }

  return recomputeRoadNetworkGeometry({ nodes, segments }, mapId);
}

/**
 * Strip heavy derived polyline caches before writing JSON to localStorage.
 * They are rebuilt deterministically on load.
 */
function compactRoadNetworkForSave(network: RoadNetwork): RoadNetwork {
  const segments: Record<string, RoadSegment> = {};
  for (const [id, s] of Object.entries(network.segments)) {
    segments[id] = { ...s, samples: [], tangents: [], arcLengths: [], terrainHeights: [] };
  }
  return { nodes: network.nodes, segments };
}

function migrateV3ToV4(v3: SaveDataV3): SaveDataV4 {
  const cfg = mapIdToDefaultConfig(v3.mapId);
  return {
    ...v3,
    version: SAVE_VERSION,
    terrain: {
      config: cfg,
      baseWaterLevel: -0.35,
      deltas: [],
    },
    environment: createInitialEnvironmentState(),
  };
}

function migrateV2ToV3(v2: SaveDataV2): SaveDataV3 {
  const mapId: MapId =
    v2.mapId === 'twin_rivers' || v2.mapId === 'highland_mesa' ? v2.mapId : 'harbor_bay';
  const sectors =
    Array.isArray(v2.unlockedSectors) && v2.unlockedSectors.length > 0 ? v2.unlockedSectors : [4, 7];
  const entities = sanitizeEntities(Array.isArray(v2.entities) ? v2.entities : [], 0);
  const zones = v2.zones && typeof v2.zones === 'object' ? v2.zones : {};
  const bundle = migrateLegacyEntitiesToFreeform(entities, zones, mapId, sectors);

  return {
    version: 3,
    savedAt: v2.savedAt || Date.now(),
    mode: v2.mode === 'sandbox' || v2.mode === 'scenario' ? v2.mode : 'career',
    mapId,
    scenarioId: v2.scenarioId ?? null,
    scenarioCompleted: Boolean(v2.scenarioCompleted),
    sandboxOptions: v2.sandboxOptions ?? {
      startingMoney: 65000,
      unlimitedMoney: false,
      unlockAllBuildings: false,
      unlockAllSectors: false,
    },
    cityName: v2.cityName || 'New Harbor',
    day: typeof v2.day === 'number' && v2.day >= 1 ? Math.floor(v2.day) : 1,
    month: typeof v2.month === 'number' && v2.month >= 1 ? Math.floor(v2.month) : 1,
    year: typeof v2.year === 'number' && v2.year >= 2026 ? Math.floor(v2.year) : 2026,
    money: typeof v2.money === 'number' && Number.isFinite(v2.money) ? Math.round(v2.money) : 65000,
    peakMoney: typeof v2.peakMoney === 'number' ? Math.round(v2.peakMoney) : 65000,
    totalRevenue: typeof v2.totalRevenue === 'number' ? Math.max(0, Math.round(v2.totalRevenue)) : 0,
    totalExpenses: typeof v2.totalExpenses === 'number' ? Math.max(0, Math.round(v2.totalExpenses)) : 0,
    population: typeof v2.population === 'number' ? Math.max(0, Math.round(v2.population)) : 0,
    currentStage: Math.max(1, Math.min(6, v2.currentStage || 1)),
    unlockedStages: Array.isArray(v2.unlockedStages) && v2.unlockedStages.length > 0 ? v2.unlockedStages : [1],
    unlockedSectors: sectors,
    debtDays: typeof v2.debtDays === 'number' ? Math.max(0, Math.floor(v2.debtDays)) : 0,
    roadNetwork: bundle.roadNetwork,
    buildings: bundle.buildings,
    plots: bundle.plots,
    districts: Array.isArray(v2.districts) ? v2.districts : [],
    loans: Array.isArray(v2.loans) ? v2.loans : [],
    taxes: sanitizeTaxes(v2.taxes),
    budgets: sanitizeBudgets(v2.budgets),
    unlockedResearch: Array.isArray(v2.unlockedResearch) ? v2.unlockedResearch : [],
    completedMissions: Array.isArray(v2.completedMissions) ? v2.completedMissions : [],
    tutorialDismissed: Boolean(v2.tutorialDismissed),
    tutorialStep: typeof v2.tutorialStep === 'number' ? v2.tutorialStep : 0,
    history: Array.isArray(v2.history) ? v2.history.slice(-48) : [],
    settings: sanitizeSettings(v2.settings),
  };
}

function migrateV1ToV3(v1: SaveDataV1): SaveDataV3 {
  const entities = sanitizeEntities(Array.isArray(v1.entities) ? v1.entities : [], 12);
  const day = typeof v1.day === 'number' && v1.day >= 1 ? Math.floor(v1.day) : 1;
  const v2: SaveDataV2 = {
    version: 2,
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
  return migrateV2ToV3(v2);
}

export function listSaveSlots(): SaveSlotSummary[] {
  const summaries: SaveSlotSummary[] = [];
  for (let i = 0; i < NUM_SAVE_SLOTS; i++) {
    try {
      const rawV4 = window.localStorage.getItem(slotKeyV4(i));
      if (rawV4) {
        const p = JSON.parse(rawV4) as Partial<SaveDataV4>;
        if (p && p.version === SAVE_VERSION) {
          summaries.push({
            slot: i,
            exists: true,
            cityName: p.cityName || 'New Harbor',
            day: p.day,
            population: p.population,
            money: p.money,
            stage: p.currentStage,
            mode: p.mode || 'career',
            mapId: p.mapId || 'harbor_bay',
            savedAt: p.savedAt,
            version: 4,
          });
          continue;
        }
      }

      const rawV3 = window.localStorage.getItem(slotKeyV3(i));
      if (rawV3) {
        const p = JSON.parse(rawV3) as Partial<SaveDataV3>;
        if (p && p.version === 3) {
          summaries.push({
            slot: i,
            exists: true,
            cityName: p.cityName || 'New Harbor',
            day: p.day,
            population: p.population,
            money: p.money,
            stage: p.currentStage,
            mode: p.mode || 'career',
            mapId: p.mapId || 'harbor_bay',
            savedAt: p.savedAt,
            version: 3,
          });
          continue;
        }
      }

      const rawV2 = window.localStorage.getItem(slotKeyV2(i));
      if (rawV2) {
        const p = JSON.parse(rawV2) as Partial<SaveDataV2>;
        if (p && p.version === 2) {
          summaries.push({
            slot: i,
            exists: true,
            cityName: p.cityName || 'New Harbor',
            day: p.day,
            population: p.population,
            money: p.money,
            stage: p.currentStage,
            mode: p.mode || 'career',
            mapId: p.mapId || 'harbor_bay',
            savedAt: p.savedAt,
            version: 2,
          });
          continue;
        }
      }

      if (i === 0) {
        const legacy = window.localStorage.getItem(SAVE_STORAGE_KEY_V1);
        if (legacy) {
          const p = JSON.parse(legacy) as SaveDataV1;
          if (p && p.version === 1) {
            summaries.push({
              slot: 0,
              exists: true,
              cityName: p.cityName || 'New Harbor',
              day: p.day,
              population: p.population,
              money: p.money,
              stage: p.currentStage,
              mode: 'career',
              mapId: 'harbor_bay',
              savedAt: p.savedAt,
              version: 1,
            });
            continue;
          }
        }
      }

      summaries.push({ slot: i, exists: false });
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
    const field = getActiveTerrainField();
    const deltas = field ? extractSparseTerrainDeltas(field) : [];
    const payload: SaveDataV4 = {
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
      roadNetwork: compactRoadNetworkForSave(state.roadNetwork),
      buildings: state.buildings,
      plots: state.plots,
      terrain: {
        config: state.worldConfig,
        baseWaterLevel: field?.baseWaterLevel ?? -0.35,
        deltas,
      },
      environment: state.environment,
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
    window.localStorage.setItem(slotKeyV4(slot), JSON.stringify(payload));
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
): { data: SaveDataV4 | null; corrupted: boolean; migrated: boolean; slot: number; fromVersion?: number } {
  const targetSlot = slot ?? getMostRecentSaveSlot();
  try {
    const rawV4 = window.localStorage.getItem(slotKeyV4(targetSlot));
    if (rawV4) {
      const parsed = JSON.parse(rawV4) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || parsed.version !== SAVE_VERSION) {
        return { data: null, corrupted: true, migrated: false, slot: targetSlot };
      }

      const mode: GameMode =
        parsed.mode === 'sandbox' || parsed.mode === 'scenario' ? parsed.mode : 'career';
      const mapId: MapId =
        parsed.mapId === 'twin_rivers' || parsed.mapId === 'highland_mesa' ? parsed.mapId : 'harbor_bay';

      const roadNetwork = sanitizeRoadNetwork(parsed.roadNetwork, mapId);
      const buildings = sanitizeBuildings(Array.isArray(parsed.buildings) ? parsed.buildings : []);
      const plots = Array.isArray(parsed.plots) ? (parsed.plots as UrbanPlot[]) : [];
      const rawTerrain = parsed.terrain as SaveDataV4['terrain'] | undefined;
      const terrain: SaveDataV4['terrain'] =
        rawTerrain && rawTerrain.config
          ? {
              config: rawTerrain.config,
              baseWaterLevel: typeof rawTerrain.baseWaterLevel === 'number' ? rawTerrain.baseWaterLevel : -0.35,
              deltas: Array.isArray(rawTerrain.deltas) ? rawTerrain.deltas : [],
            }
          : { config: mapIdToDefaultConfig(mapId), baseWaterLevel: -0.35, deltas: [] };

      const data: SaveDataV4 = {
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
        roadNetwork,
        buildings,
        plots,
        terrain,
        environment:
          parsed.environment && typeof parsed.environment === 'object'
            ? { ...createInitialEnvironmentState(), ...(parsed.environment as Partial<SaveDataV4['environment']>) }
            : createInitialEnvironmentState(),
        districts: Array.isArray(parsed.districts) ? (parsed.districts as District[]) : [],
        loans: Array.isArray(parsed.loans) ? (parsed.loans as Loan[]) : [],
        taxes: sanitizeTaxes(parsed.taxes),
        budgets: sanitizeBudgets(parsed.budgets),
        unlockedResearch: Array.isArray(parsed.unlockedResearch)
          ? parsed.unlockedResearch.filter((id): id is string => typeof id === 'string')
          : [],
        completedMissions: Array.isArray(parsed.completedMissions)
          ? parsed.completedMissions.filter((id): id is string => typeof id === 'string')
          : [],
        tutorialDismissed: Boolean(parsed.tutorialDismissed),
        tutorialStep: typeof parsed.tutorialStep === 'number' ? parsed.tutorialStep : 0,
        history: Array.isArray(parsed.history) ? (parsed.history as SaveDataV4['history']).slice(-48) : [],
        settings: sanitizeSettings(parsed.settings),
      };

      return { data, corrupted: false, migrated: false, slot: targetSlot };
    }

    // Seamless migration from Stage 1 v3 save in the same slot
    const rawV3 = window.localStorage.getItem(slotKeyV3(targetSlot));
    if (rawV3) {
      const v3 = JSON.parse(rawV3) as SaveDataV3;
      if (v3 && v3.version === 3) {
        return { data: migrateV3ToV4(v3), corrupted: false, migrated: true, slot: targetSlot, fromVersion: 3 };
      }
    }

    // Seamless migration from v2 save in the same slot
    const rawV2 = window.localStorage.getItem(slotKeyV2(targetSlot));
    if (rawV2) {
      const v2 = JSON.parse(rawV2) as SaveDataV2;
      if (v2 && v2.version === 2) {
        return { data: migrateV3ToV4(migrateV2ToV3(v2)), corrupted: false, migrated: true, slot: targetSlot, fromVersion: 2 };
      }
    }

    // Seamless migration from v1 save in slot 0
    if (targetSlot === 0) {
      const legacyRaw = window.localStorage.getItem(SAVE_STORAGE_KEY_V1);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw) as SaveDataV1;
        if (legacy && legacy.version === 1) {
          return { data: migrateV3ToV4(migrateV1ToV3(legacy)), corrupted: false, migrated: true, slot: 0, fromVersion: 1 };
        }
      }
    }

    return { data: null, corrupted: false, migrated: false, slot: targetSlot };
  } catch {
    return { data: null, corrupted: true, migrated: false, slot: targetSlot };
  }
}

export function deleteSavedGame(slot = 0): void {
  try {
    window.localStorage.removeItem(slotKeyV4(slot));
    window.localStorage.removeItem(slotKeyV3(slot));
    window.localStorage.removeItem(slotKeyV2(slot));
  } catch {
    // ignore
  }
}
