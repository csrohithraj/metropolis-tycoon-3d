import {
  IslandInfo,
  WaterBody,
  WorldGenConfig,
  WorldLayoutType,
} from '../types/terrain';
import { MapId } from '../types/game';

export const HEIGHT_RES = 128; // 128x128 editable height samples (16,384 floats = 64 KB)
export const TERRAIN_CHUNKS_PER_SIDE = 4; // 16 independent dirty-updated terrain chunks
export const BASE_WATER_LEVEL = -0.35;
export const MIN_TERRAIN_Y = -4.2;
export const MAX_TERRAIN_Y = 14.5;

export interface TerrainField {
  res: number;
  span: number; // Full generated terrain world span (playable + generous outer skirt)
  playableHalf: number; // config.worldSize / 2
  baseWaterLevel: number;
  config: WorldGenConfig;
  heights: Float32Array;
  baseHeights: Float32Array; // Original generated heights for compact sparse save deltas
  waterBodies: WaterBody[];
  islands: IslandInfo[];
  version: number;
  dirtyChunks: Set<number>;
}

export const DEFAULT_WORLD_GEN: WorldGenConfig = {
  layout: 'coastal_mainland',
  worldSize: 96,
  seed: 1042,
  terrainVariation: 0.9,
  islandCount: 4,
  waterCoverage: 0.35,
  elevationScale: 1.0,
  legacyMapId: 'harbor_bay',
};

export const WORLD_LAYOUT_META: Record<
  WorldLayoutType,
  { name: string; subtitle: string; defaultWater: number; defaultIslands: number; accent: string }
> = {
  large_mainland: {
    name: 'Large Mainland',
    subtitle: 'Broad plains, rolling foothills & carved river valley',
    defaultWater: 0.22,
    defaultIslands: 1,
    accent: '#4ade80',
  },
  coastal_mainland: {
    name: 'Coastal Mainland',
    subtitle: 'Sweeping bay shoreline, inland lake & mountain ridge',
    defaultWater: 0.36,
    defaultIslands: 1,
    accent: '#38bdf8',
  },
  island_chain: {
    name: 'Island Chain',
    subtitle: 'Multiple playable islands separated by open sea channels',
    defaultWater: 0.56,
    defaultIslands: 4,
    accent: '#2dd4bf',
  },
  central_island: {
    name: 'Central Island',
    subtitle: 'Grand multi-biome island ringed by sandy coves & islets',
    defaultWater: 0.52,
    defaultIslands: 1,
    accent: '#fbbf24',
  },
  archipelago: {
    name: 'Archipelago',
    subtitle: 'Scattered varied islands for creative maritime cities',
    defaultWater: 0.64,
    defaultIslands: 7,
    accent: '#a78bfa',
  },
};

export function mapIdToDefaultConfig(mapId: MapId): WorldGenConfig {
  if (mapId === 'twin_rivers') {
    return {
      layout: 'large_mainland',
      worldSize: 96,
      seed: 2077,
      terrainVariation: 0.95,
      islandCount: 1,
      waterCoverage: 0.28,
      elevationScale: 1.0,
      legacyMapId: 'twin_rivers',
    };
  }
  if (mapId === 'highland_mesa') {
    return {
      layout: 'central_island',
      worldSize: 96,
      seed: 3191,
      terrainVariation: 1.25,
      islandCount: 1,
      waterCoverage: 0.38,
      elevationScale: 1.25,
      legacyMapId: 'highland_mesa',
    };
  }
  return { ...DEFAULT_WORLD_GEN };
}

function hash2(x: number, z: number, seed: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, seed: number): number {
  return (
    valueNoise(x, z, seed) * 0.54 +
    valueNoise(x * 2.04, z * 2.04, seed + 17) * 0.28 +
    valueNoise(x * 4.12, z * 4.12, seed + 41) * 0.12 +
    valueNoise(x * 8.2, z * 8.2, seed + 79) * 0.06
  );
}

function ridgeNoise(x: number, z: number, seed: number): number {
  const n = valueNoise(x, z, seed);
  return 1 - Math.abs(n * 2 - 1);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

interface IslandSeedBlob {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  rot: number;
  peak: number;
  flatness: number;
}

function buildIslandBlobs(config: WorldGenConfig): IslandSeedBlob[] {
  const { layout, islandCount, seed } = config;
  const count =
    layout === 'island_chain'
      ? Math.max(2, Math.min(6, islandCount))
      : layout === 'archipelago'
        ? Math.max(4, Math.min(9, islandCount))
        : 1;
  const blobs: IslandSeedBlob[] = [];

  if (layout === 'island_chain') {
    const spanX = count <= 2 ? 0.92 : count <= 4 ? 1.36 : 1.56;
    const baseSize = count <= 2 ? 0.29 : count <= 3 ? 0.25 : count <= 4 ? 0.22 : 0.19;
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0 : i / (count - 1) - 0.5;
      const altSide = i % 2 === 0 ? -1 : 1;
      const jitterX = (hash2(i, 3, seed) - 0.5) * 0.05;
      const jitterZ = (hash2(i, 7, seed) - 0.5) * 0.08;
      const cx = frac * spanX + jitterX;
      // Stagger alternating islands along Z so adjacent islands always have clean water channels
      const cz = altSide * (count >= 3 ? 0.28 : 0.16) + Math.sin(frac * 2.2 + seed * 0.1) * 0.12 + jitterZ;
      const size = i === Math.floor(count / 2) ? baseSize * 1.12 : baseSize * (0.9 + hash2(i, 11, seed) * 0.18);
      blobs.push({
        cx,
        cz,
        rx: size * (0.92 + hash2(i, 13, seed) * 0.16),
        rz: size * (0.88 + hash2(i, 17, seed) * 0.18),
        rot: hash2(i, 19, seed) * Math.PI,
        peak: 1.5 + hash2(i, 23, seed) * 2.0,
        flatness: 0.45,
      });
    }
  } else if (layout === 'archipelago') {
    // One solid central anchor island + well-separated outer satellite islands
    blobs.push({ cx: 0, cz: 0, rx: 0.27, rz: 0.25, rot: hash2(0, 1, seed) * Math.PI, peak: 2.2, flatness: 0.48 });
    const satCount = Math.max(3, count - 1);
    const satScale = satCount >= 7 ? 0.17 : satCount >= 5 ? 0.19 : 0.21;
    for (let i = 1; i < count; i++) {
      const angle = ((i - 1) / satCount) * Math.PI * 2 + (hash2(i, 2, seed) - 0.5) * 0.22;
      const dist = 0.72 + hash2(i, 5, seed) * 0.14;
      const sz = satScale * (0.92 + hash2(i, 9, seed) * 0.2);
      blobs.push({
        cx: Math.cos(angle) * dist,
        cz: Math.sin(angle) * dist,
        rx: sz * (0.92 + hash2(i, 15, seed) * 0.18),
        rz: sz * (0.88 + hash2(i, 21, seed) * 0.18),
        rot: hash2(i, 29, seed) * Math.PI,
        peak: 1.25 + hash2(i, 31, seed) * 2.4,
        flatness: 0.4,
      });
    }
  }

  return blobs;
}

/**
 * Generates a realistic, continuous, multi-biome heightfield in world coordinates.
 * Guarantees enough flat/gentle playable terrain on every layout & island while forming
 * genuine cliffs, valleys, beaches, lakes, carved rivers, and snow-capped ridges.
 */
function sampleGeneratedHeight(
  wx: number,
  wz: number,
  config: WorldGenConfig,
  blobs: IslandSeedBlob[]
): number {
  const half = config.worldSize * 0.5;
  const nx = wx / half; // -1..1 inside playable area
  const nz = wz / half;
  const dist = Math.hypot(nx, nz);
  const seed = config.seed;
  const varAmt = Math.max(0.2, Math.min(1.6, config.terrainVariation));
  const elev = Math.max(0.5, Math.min(1.8, config.elevationScale));
  const waterBias = (config.waterCoverage - 0.35) * 2.8;

  const nLow = fbm(nx * 1.4 + 3.1, nz * 1.4 + 5.7, seed);
  const nMid = fbm(nx * 3.1 + 9.2, nz * 3.1 + 2.4, seed + 37);
  const nRidge = ridgeNoise(nx * 1.85 + 4.0, nz * 1.85 + 6.5, seed + 83);
  const coastWarp = (nMid - 0.5) * 0.24 * varAmt;

  let h = 0.25;

  if (config.layout === 'large_mainland') {
    // Broad buildable valley plains + gentle river + mountain ridges along outer rims
    const riverX = -0.18 + Math.sin(nz * 2.4 + seed * 0.2) * 0.22;
    const dRiver = Math.abs(nx - riverX + (nMid - 0.5) * 0.08);
    const riverCarve = Math.exp(-Math.pow(dRiver / 0.095, 2)) * (1.75 + Math.max(0, waterBias * 0.6));
    const centerKeepDry = Math.exp(-Math.pow(dist / 0.34, 2));
    const foothills = smoothstep(0.58, 1.38, dist) * (1.6 + nRidge * 5.2 * elev);
    const gentleRolls = (nLow - 0.45) * 2.2 * varAmt;
    h = 0.65 + gentleRolls + foothills - riverCarve * (1 - centerKeepDry * 0.62) - waterBias * 0.55;
    if (dist < 0.44) {
      h = h * 0.3 + 0.32;
    }
  } else if (config.layout === 'coastal_mainland') {
    // Sweeping bay coastline East/SE + inland lake NW + rolling forested mountain ridge North
    const bayDist = Math.hypot(nx - 1.08 + coastWarp * 0.5, nz - 0.46 + coastWarp * 0.5);
    const eastBay = Math.max(0, 0.92 - bayDist) * 4.4;
    const seaShelf = smoothstep(0.95, 1.48, nx * 0.55 + nz * 0.85 + coastWarp * 0.35) * 5.2;
    const northRidge = Math.max(0, -nz - 0.42) * (1.6 + nRidge * 4.8 * elev);
    const lakeDist = Math.hypot(nx + 0.48, nz + 0.08);
    const inlandLake = Math.exp(-Math.pow(lakeDist / 0.16, 2)) * 2.05;
    const plains = (nLow - 0.46) * 1.9 * varAmt;
    const hwyDry = Math.exp(-Math.pow(wx / 8, 2)) * (nz > 0.12 ? 1 : 0);

    h = 0.48 + plains + northRidge - eastBay - seaShelf - inlandLake - waterBias * 0.65;
    h = h * (1 - hwyDry * 0.72) + 0.16 * (hwyDry * 0.72);
    if (dist < 0.46) {
      h = Math.max(0.14, h * 0.28 + 0.16);
    }
  } else if (config.layout === 'central_island') {
    // Large playable multi-biome island with natural coves, flat coastal shelf & scenic interior crest
    const warpedDist = dist + coastWarp * 0.7;
    const islandMask = 1 - smoothstep(0.58, 1.12, warpedDist);
    const seaFloor = -2.4 - (1 - islandMask) * 1.1;
    const flatShelf = smoothstep(0.18, 0.45, islandMask) * 1.15;
    const interiorPeak = Math.exp(-Math.pow(Math.hypot(nx + 0.16, nz + 0.18) / 0.34, 2)) * 4.4 * elev;
    const lagoon = Math.exp(-Math.pow(Math.hypot(nx - 0.38, nz - 0.22) / 0.16, 2)) * 2.1;
    const details = (nLow - 0.42) * 2.0 * varAmt + (nMid - 0.5) * 0.45;
    h = seaFloor + islandMask * (2.6 + flatShelf + details + interiorPeak - lagoon) - waterBias * 0.45;
    // Gently flatten starter basin on the south-west terrace
    const starterDist = Math.hypot(nx - 0.08, nz - 0.22);
    if (starterDist < 0.28) {
      h = Math.max(0.28, h * 0.35 + 0.3);
    }
  } else {
    // island_chain or archipelago — genuine separate water-surrounded playable islands
    let maxIsland = -3.0;
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      const dx = nx - b.cx;
      const dz = nz - b.cz;
      const c = Math.cos(b.rot);
      const s = Math.sin(b.rot);
      const lx = (dx * c + dz * s) / b.rx;
      const lz = (-dx * s + dz * c) / b.rz;
      const d = Math.hypot(lx, lz) + coastWarp * 0.42;
      if (d < 1.25) {
        // Sharp coastal drop outside d=0.88 guarantees clean water channels between islands
        const mask = 1 - smoothstep(0.46, 0.9, d);
        const plateau = Math.min(1, mask * 1.48) * 3.15;
        const crest = Math.pow(mask, 2.2) * b.peak * elev * (0.45 + 0.55 * nRidge);
        const ih = -2.45 + plateau + crest + (nLow - 0.45) * 0.9 * varAmt - waterBias * 0.5;
        if (ih > maxIsland) maxIsland = ih;
      }
    }
    h = Math.max(-2.95, maxIsland);
  }

  return Math.max(MIN_TERRAIN_Y, Math.min(MAX_TERRAIN_Y, h));
}

export function gridIndexToWorld(ix: number, iz: number, field: TerrainField): { x: number; z: number } {
  const halfSpan = field.span * 0.5;
  return {
    x: -halfSpan + (ix / (field.res - 1)) * field.span,
    z: -halfSpan + (iz / (field.res - 1)) * field.span,
  };
}

export function worldToGridFloat(wx: number, wz: number, field: TerrainField): { fx: number; fz: number } {
  const halfSpan = field.span * 0.5;
  return {
    fx: Math.max(0, Math.min(field.res - 1, ((wx + halfSpan) / field.span) * (field.res - 1))),
    fz: Math.max(0, Math.min(field.res - 1, ((wz + halfSpan) / field.span) * (field.res - 1))),
  };
}

/**
 * Fast bilinear height sampling from the live Float32Array heightfield.
 */
export function sampleFieldHeight(wx: number, wz: number, field: TerrainField): number {
  const { fx, fz } = worldToGridFloat(wx, wz, field);
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = Math.min(field.res - 1, x0 + 1);
  const z1 = Math.min(field.res - 1, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;
  const r = field.res;

  const h00 = field.heights[z0 * r + x0];
  const h10 = field.heights[z0 * r + x1];
  const h01 = field.heights[z1 * r + x0];
  const h11 = field.heights[z1 * r + x1];

  const top = h00 + (h10 - h00) * tx;
  const bot = h01 + (h11 - h01) * tx;
  return top + (bot - top) * tz;
}

/**
 * Compute world-space slope magnitude (rise/run) for rock/cliff shading and placement checks.
 */
export function sampleFieldSlope(wx: number, wz: number, field: TerrainField): number {
  const eps = field.span / (field.res - 1);
  const hL = sampleFieldHeight(wx - eps, wz, field);
  const hR = sampleFieldHeight(wx + eps, wz, field);
  const hD = sampleFieldHeight(wx, wz - eps, field);
  const hU = sampleFieldHeight(wx, wz + eps, field);
  const dx = (hR - hL) / (2 * eps);
  const dz = (hU - hD) / (2 * eps);
  return Math.hypot(dx, dz);
}

export function getTerrainChunkIndex(ix: number, iz: number, res = HEIGHT_RES): number {
  const cx = Math.min(TERRAIN_CHUNKS_PER_SIDE - 1, Math.floor((ix / res) * TERRAIN_CHUNKS_PER_SIDE));
  const cz = Math.min(TERRAIN_CHUNKS_PER_SIDE - 1, Math.floor((iz / res) * TERRAIN_CHUNKS_PER_SIDE));
  return cz * TERRAIN_CHUNKS_PER_SIDE + cx;
}

const ISLAND_NAMES = [
  'Harbor Isle',
  'Cedar Cay',
  'Beacon Island',
  'Solstice Atoll',
  'Westwind Key',
  'Coral Reach',
  'Crescent Isle',
  'Mariner Point',
  'Northstar Cay',
];

/**
 * Flood-fills connected dry landmasses above waterLevel to identify actual playable
 * islands, inland lakes, and river flow directions.
 */
export function analyzeTerrainBodies(field: TerrainField, waterLevel = field.baseWaterLevel): {
  islands: IslandInfo[];
  waterBodies: WaterBody[];
} {
  const step = 2; // Sample 64x64 grid for instant <2ms analysis
  const size = Math.floor(field.res / step);
  const visited = new Uint8Array(size * size);
  const cellArea = Math.pow((field.span / (field.res - 1)) * step, 2);
  const islands: IslandInfo[] = [];

  for (let gz = 0; gz < size; gz++) {
    for (let gx = 0; gx < size; gx++) {
      const k = gz * size + gx;
      if (visited[k]) continue;
      const ix = gx * step;
      const iz = gz * step;
      const h = field.heights[iz * field.res + ix];
      if (h <= waterLevel) {
        visited[k] = 1;
        continue;
      }

      // BFS connected landmass
      const queue = [k];
      visited[k] = 1;
      let count = 0;
      let sumX = 0;
      let sumZ = 0;
      let maxY = -Infinity;
      let buildable = 0;

      while (queue.length > 0) {
        const cur = queue.pop()!;
        const cz = Math.floor(cur / size);
        const cx = cur - cz * size;
        const wpt = gridIndexToWorld(cx * step, cz * step, field);
        const ch = field.heights[cz * step * field.res + cx * step];
        count += 1;
        sumX += wpt.x;
        sumZ += wpt.z;
        if (ch > maxY) maxY = ch;
        const slope = sampleFieldSlope(wpt.x, wpt.z, field);
        if (slope < 0.35 && ch > waterLevel + 0.14) buildable += 1;

        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
          const nk = nz * size + nx;
          if (visited[nk]) continue;
          const nh = field.heights[nz * step * field.res + nx * step];
          if (nh > waterLevel) {
            visited[nk] = 1;
            queue.push(nk);
          }
        }
      }

      const areaUnits = Math.round(count * cellArea);
      if (areaUnits >= 90) {
        islands.push({
          id: `isl_${islands.length}`,
          name: ISLAND_NAMES[islands.length % ISLAND_NAMES.length],
          centerX: Math.round((sumX / count) * 10) / 10,
          centerZ: Math.round((sumZ / count) * 10) / 10,
          areaUnits,
          maxElevation: Math.round(maxY * 10) / 10,
          buildableRatio: Math.round((buildable / count) * 100) / 100,
        });
      }
    }
  }

  islands.sort((a, b) => b.areaUnits - a.areaUnits);

  const waterBodies: WaterBody[] = [
    {
      id: 'wb_ocean',
      kind: 'ocean',
      name: 'Coastal Sea',
      waterLevel,
      centerX: 0,
      centerZ: 0,
      radius: field.span * 0.85,
      flowDirX: 0.72,
      flowDirZ: 0.45,
    },
  ];

  if (field.config.layout === 'large_mainland') {
    waterBodies.push({
      id: 'wb_river_main',
      kind: 'river',
      name: 'Valley River',
      waterLevel,
      centerX: -field.playableHalf * 0.18,
      centerZ: 0,
      radius: 10,
      flowDirX: 0.08,
      flowDirZ: 0.99,
    });
  } else if (field.config.layout === 'coastal_mainland') {
    waterBodies.push({
      id: 'wb_lake_west',
      kind: 'lake',
      name: 'Mirror Lake',
      waterLevel,
      centerX: -field.playableHalf * 0.48,
      centerZ: -field.playableHalf * 0.08,
      radius: field.playableHalf * 0.18,
      flowDirX: 0.45,
      flowDirZ: 0.25,
    });
  } else if (field.config.layout === 'central_island') {
    waterBodies.push({
      id: 'wb_lagoon',
      kind: 'lake',
      name: 'Emerald Lagoon',
      waterLevel,
      centerX: field.playableHalf * 0.38,
      centerZ: field.playableHalf * 0.22,
      radius: field.playableHalf * 0.16,
      flowDirX: 0.65,
      flowDirZ: 0.2,
    });
  }

  return { islands, waterBodies };
}

export function createTerrainField(
  config: WorldGenConfig = DEFAULT_WORLD_GEN,
  deltas?: Array<[number, number]>
): TerrainField {
  const res = HEIGHT_RES;
  // Generous continuous outer margin so horizon never cuts off sharply
  const span = Math.max(240, config.worldSize + 150);
  const heights = new Float32Array(res * res);
  const baseHeights = new Float32Array(res * res);
  const blobs = buildIslandBlobs(config);

  const halfSpan = span * 0.5;
  for (let iz = 0; iz < res; iz++) {
    const wz = -halfSpan + (iz / (res - 1)) * span;
    for (let ix = 0; ix < res; ix++) {
      const wx = -halfSpan + (ix / (res - 1)) * span;
      const h = sampleGeneratedHeight(wx, wz, config, blobs);
      const idx = iz * res + ix;
      baseHeights[idx] = h;
      heights[idx] = h;
    }
  }

  if (deltas && deltas.length > 0) {
    for (const [idx, h] of deltas) {
      if (idx >= 0 && idx < heights.length && Number.isFinite(h)) {
        heights[idx] = Math.max(MIN_TERRAIN_Y, Math.min(MAX_TERRAIN_Y, h));
      }
    }
  }

  const allChunks = new Set<number>();
  for (let i = 0; i < TERRAIN_CHUNKS_PER_SIDE * TERRAIN_CHUNKS_PER_SIDE; i++) {
    allChunks.add(i);
  }

  const field: TerrainField = {
    res,
    span,
    playableHalf: config.worldSize * 0.5,
    baseWaterLevel: BASE_WATER_LEVEL,
    config: { ...config },
    heights,
    baseHeights,
    waterBodies: [],
    islands: [],
    version: 1,
    dirtyChunks: allChunks,
  };

  const analysis = analyzeTerrainBodies(field);
  field.islands = analysis.islands;
  field.waterBodies = analysis.waterBodies;
  return field;
}

export function extractSparseTerrainDeltas(field: TerrainField): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < field.heights.length; i++) {
    if (Math.abs(field.heights[i] - field.baseHeights[i]) > 0.008) {
      out.push([i, Number(field.heights[i].toFixed(3))]);
    }
  }
  return out;
}

// Active singleton reference so pure TS road/building/plot validators always read
// the live sculpted terrain heightfield seamlessly without threading state everywhere.
let activeTerrainField: TerrainField | null = null;
let activeWaterLevelOverride: number | null = null;

export function setActiveTerrainField(field: TerrainField | null): void {
  activeTerrainField = field;
}

export function getActiveTerrainField(): TerrainField | null {
  return activeTerrainField;
}

export function setActiveWaterLevel(level: number | null): void {
  activeWaterLevelOverride = level;
}

export function getActiveWaterLevel(): number {
  return activeWaterLevelOverride ?? activeTerrainField?.baseWaterLevel ?? BASE_WATER_LEVEL;
}

export function cloneTerrainFieldMeta(field: TerrainField): TerrainField {
  return {
    ...field,
    heights: new Float32Array(field.heights),
    baseHeights: field.baseHeights,
    dirtyChunks: new Set(field.dirtyChunks),
    version: field.version + 1,
  };
}
