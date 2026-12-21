import { GRID_SIZE, SECTOR_GRID_COUNT, SECTOR_SIZE, TILE_SIZE, WORLD_HALF } from '../data/constants';
import { MapId } from '../types/game';

export const WATER_LEVEL = -0.35;

export interface TerrainSample {
  height: number; // world Y elevation at tile center
  isWater: boolean;
  isBeach: boolean;
  isHighland: boolean;
  biome: 'water' | 'beach' | 'grass' | 'forest' | 'hill' | 'rock';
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
    valueNoise(x, z, seed) * 0.56 +
    valueNoise(x * 2.05, z * 2.05, seed + 17) * 0.28 +
    valueNoise(x * 4.1, z * 4.1, seed + 41) * 0.16
  );
}

/**
 * Pure deterministic terrain elevation in world units for any (wx, wz) point.
 * Ensures the playable center remains gently flat/buildable while hills, coves,
 * rivers, and coastlines frame a rich natural landscape.
 */
export function sampleTerrainWorld(wx: number, wz: number, mapId: MapId): TerrainSample {
  const nx = wx / WORLD_HALF; // -1..1 inside buildable grid
  const nz = wz / WORLD_HALF; // -1..1 inside buildable grid
  const distFromCenter = Math.hypot(nx, nz);

  let h = 0.0;

  if (mapId === 'harbor_bay') {
    const n = fbm(nx * 2.1 + 3, nz * 2.1 + 3, 101);
    const nFine = fbm(nx * 4.2 + 8, nz * 4.2 + 8, 131);
    // Gentle flat basin across central playable sector
    const flatMask = Math.min(1, Math.max(0, (distFromCenter - 0.38) / 0.55));
    // Hills north-west & north-east
    const northRidge = Math.max(0, -nz - 0.22) * (1.2 + n * 4.8);
    // Scenic bay along east & south-east coastline (leaving central highway corridor dry!)
    const bayDist = Math.hypot(nx - 0.92, nz - 0.42);
    const eastBay = Math.max(0, 0.72 - bayDist) * 4.2;
    const outerSea = Math.max(0, distFromCenter - 1.08) * 5.2;
    // Keep southern central highway dry
    const highwayCorridor = Math.exp(-Math.pow(wx / 6.5, 2)) * (nz > 0.15 ? 1 : 0);

    h = 0.08 + flatMask * (n - 0.44) * 2.4 + northRidge + (nFine - 0.5) * 0.35 - eastBay - outerSea;
    h = h * (1 - highwayCorridor * 0.72) + 0.05 * (highwayCorridor * 0.72);
    // Guarantee central build zone is smooth & dry
    if (distFromCenter < 0.35) {
      h = Math.max(0.02, Math.min(0.28, h * 0.25 + 0.06));
    }
  } else if (mapId === 'twin_rivers') {
    const n = fbm(nx * 2.2 + 5, nz * 2.2 + 5, 207);
    const river1X = -0.36 + Math.sin(nz * 3.1) * 0.16;
    const river2X = 0.38 + Math.cos(nz * 2.6 + 0.8) * 0.16;
    const d1 = Math.abs(nx - river1X);
    const d2 = Math.abs(nx - river2X);
    const carve1 = Math.exp(-Math.pow(d1 / 0.085, 2)) * 1.95;
    const carve2 = Math.exp(-Math.pow(d2 / 0.075, 2)) * 1.8;
    const outerSea = Math.max(0, distFromCenter - 1.12) * 5.0;
    const sideHills = Math.max(0, Math.abs(nx) - 0.6) * (n * 4.0);
    // Keep dead-center crossing gently dry for easy starter city
    const centerIsland = Math.exp(-Math.pow(distFromCenter / 0.34, 2));
    h = 0.12 + (n - 0.42) * 1.4 + sideHills - Math.max(carve1, carve2) * (1 - centerIsland * 0.72) - outerSea;
  } else {
    // highland_mesa
    const n = fbm(nx * 2.4 + 2, nz * 2.4 + 2, 319);
    const lakeDist = Math.hypot(nx - 0.36, nz + 0.32);
    const lake = Math.max(0, 0.34 - lakeDist) * 5.2;
    const westMesa = Math.max(0, -nx - 0.15) * (0.9 + n * 2.6);
    const terraced = Math.round((westMesa + (n - 0.45) * 1.4) * 1.4) / 1.4;
    const rim = Math.max(0, distFromCenter - 1.05) * 4.2;
    h = 0.15 + terraced * 0.8 - lake - rim;
    if (distFromCenter < 0.3) {
      h = Math.max(0.08, Math.min(0.32, h * 0.3 + 0.12));
    }
  }

  // Clamp reasonable elevations
  h = Math.max(-2.6, Math.min(7.5, h));

  const isWater = h < WATER_LEVEL;
  const isBeach = !isWater && h < WATER_LEVEL + 0.34;
  const isHighland = h > 2.2;

  let biome: TerrainSample['biome'] = 'grass';
  if (isWater) biome = 'water';
  else if (isBeach) biome = 'beach';
  else if (h > 3.6) biome = 'rock';
  else if (h > 1.85) biome = 'hill';
  else if (fbm(nx * 5 + 11, nz * 5 + 11, 77) > 0.56) biome = 'forest';

  return { height: h, isWater, isBeach, isHighland, biome };
}

export function sampleTileTerrain(gx: number, gz: number, mapId: MapId): TerrainSample {
  const wx = gx * TILE_SIZE - WORLD_HALF + TILE_SIZE / 2;
  const wz = gz * TILE_SIZE - WORLD_HALF + TILE_SIZE / 2;
  return sampleTerrainWorld(wx, wz, mapId);
}

/**
 * Returns the surface Y elevation where a placed building or road sits on (gx, gz).
 * Bridges sit neatly above WATER_LEVEL.
 */
export function getBuildSurfaceY(gx: number, gz: number, mapId: MapId, isBridge = false): number {
  const s = sampleTileTerrain(gx, gz, mapId);
  if (isBridge || s.isWater) return WATER_LEVEL + 0.42;
  return Math.max(0.02, s.height);
}

export function getSectorIndex(gx: number, gz: number): number {
  const sx = Math.max(0, Math.min(SECTOR_GRID_COUNT - 1, Math.floor(gx / SECTOR_SIZE)));
  const sz = Math.max(0, Math.min(SECTOR_GRID_COUNT - 1, Math.floor(gz / SECTOR_SIZE)));
  return sz * SECTOR_GRID_COUNT + sx;
}

export function getSectorBounds(sectorIndex: number): {
  minGx: number;
  maxGx: number;
  minGz: number;
  maxGz: number;
  centerWx: number;
  centerWz: number;
} {
  const sx = sectorIndex % SECTOR_GRID_COUNT;
  const sz = Math.floor(sectorIndex / SECTOR_GRID_COUNT);
  const minGx = sx * SECTOR_SIZE;
  const maxGx = minGx + SECTOR_SIZE - 1;
  const minGz = sz * SECTOR_SIZE;
  const maxGz = minGz + SECTOR_SIZE - 1;
  const centerWx = (minGx + SECTOR_SIZE / 2) * TILE_SIZE - WORLD_HALF;
  const centerWz = (minGz + SECTOR_SIZE / 2) * TILE_SIZE - WORLD_HALF;
  return { minGx, maxGx, minGz, maxGz, centerWx, centerWz };
}

export function getTileSlope(gx: number, gz: number, mapId: MapId): number {
  const h = sampleTileTerrain(gx, gz, mapId).height;
  const hN = gz > 0 ? sampleTileTerrain(gx, gz - 1, mapId).height : h;
  const hS = gz < GRID_SIZE - 1 ? sampleTileTerrain(gx, gz + 1, mapId).height : h;
  const hW = gx > 0 ? sampleTileTerrain(gx - 1, gz, mapId).height : h;
  const hE = gx < GRID_SIZE - 1 ? sampleTileTerrain(gx + 1, gz, mapId).height : h;
  return Math.max(Math.abs(h - hN), Math.abs(h - hS), Math.abs(h - hW), Math.abs(h - hE));
}

export interface NatureProp {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  kind: 'pine' | 'broadleaf' | 'rock';
  colorVariant: number;
}

export function generateWorldNatureProps(mapId: MapId): NatureProp[] {
  const props: NatureProp[] = [];
  const seed = mapId === 'harbor_bay' ? 101 : mapId === 'twin_rivers' ? 207 : 319;
  const total = 420;
  for (let i = 0; i < total; i++) {
    const r1 = hash2(i, 1, seed);
    const r2 = hash2(i, 2, seed);
    const r3 = hash2(i, 3, seed);
    const r4 = hash2(i, 4, seed);
    // Ring outside core starter area out to hills & surrounding coast
    const angle = r1 * Math.PI * 2;
    const dist = 36 + r2 * 56;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    // Leave southern highway bridge corridor clear
    if (z > WORLD_HALF - 4 && Math.abs(x) < 6) continue;
    const s = sampleTerrainWorld(x, z, mapId);
    if (s.isWater || s.isBeach) continue;
    const kind: NatureProp['kind'] =
      s.biome === 'rock' || r3 > 0.87 ? 'rock' : r4 > 0.42 ? 'pine' : 'broadleaf';
    props.push({
      x,
      y: s.height,
      z,
      scale: kind === 'rock' ? 0.55 + r3 * 1.1 : 0.78 + r3 * 0.95,
      rotY: r4 * Math.PI * 2,
      kind,
      colorVariant: i % 4,
    });
  }
  return props;
}
