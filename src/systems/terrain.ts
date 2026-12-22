import { GRID_SIZE, SECTOR_GRID_COUNT, SECTOR_SIZE, TILE_SIZE, WORLD_HALF } from '../data/constants';
import { MapId } from '../types/game';
import {
  BASE_WATER_LEVEL,
  getActiveTerrainField,
  getActiveWaterLevel,
  sampleFieldHeight,
  sampleFieldSlope,
} from '../terrain/heightfield';

export const WATER_LEVEL = BASE_WATER_LEVEL;

export interface TerrainSample {
  height: number; // world Y elevation at point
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
 * Provides a large, open, cleanly buildable 96x96 playable basin surrounded by
 * continuous rolling mainland hills (no artificial floating cones) and clean coastal water.
 */
export function sampleTerrainWorld(wx: number, wz: number, mapId: MapId): TerrainSample {
  // Stage 2: when an editable TerrainField is active, delegate ALL road/building/plot sampling to it!
  const field = getActiveTerrainField();
  if (field) {
    const h = sampleFieldHeight(wx, wz, field);
    const slope = sampleFieldSlope(wx, wz, field);
    const wl = getActiveWaterLevel();
    const isWater = h < wl;
    const isBeach = !isWater && h < wl + 0.34;
    const isHighland = h > 2.6;
    let biome: TerrainSample['biome'] = 'grass';
    if (isWater) biome = 'water';
    else if (isBeach) biome = 'beach';
    else if (h > 4.6 || slope > 0.55) biome = 'rock';
    else if (h > 2.0) biome = 'hill';
    else if (fbm((wx / WORLD_HALF) * 4.5 + 11, (wz / WORLD_HALF) * 4.5 + 11, 77) > 0.56) biome = 'forest';
    return { height: h, isWater, isBeach, isHighland, biome };
  }

  const nx = wx / WORLD_HALF; // -1..1 inside buildable 96x96 region
  const nz = wz / WORLD_HALF;
  const distFromCenter = Math.hypot(nx, nz);

  let h = 0.12;

  if (mapId === 'harbor_bay') {
    const n = fbm(nx * 1.6 + 3, nz * 1.6 + 3, 101);
    const nFine = fbm(nx * 3.4 + 8, nz * 3.4 + 8, 131);
    // Broad flat meadow basin covering almost the entire playable center
    const flatMask = Math.min(1, Math.max(0, (distFromCenter - 0.52) / 0.55));
    // Gentle rolling mainland foothills to the North & West (continuous beyond map edge)
    const northWestSlope = Math.max(0, -nz - 0.45) * (1.2 + n * 3.2) + Math.max(0, -nx - 0.72) * (0.8 + n * 2.2);
    // Clean scenic bay along the East & South-East coast
    const bayDist = Math.hypot(nx - 1.15, nz - 0.55);
    const eastBay = Math.max(0, 0.85 - bayDist) * 3.8;
    const outerSouthEastSea = Math.max(0, nx * 0.5 + nz * 0.85 - 1.25) * 4.5;
    // Keep southern highway corridor dry
    const highwayCorridor = Math.exp(-Math.pow(wx / 7.5, 2)) * (nz > 0.15 ? 1 : 0);

    h = 0.12 + flatMask * (n - 0.44) * 1.8 + northWestSlope + (nFine - 0.5) * 0.18 - eastBay - outerSouthEastSea;
    h = h * (1 - highwayCorridor * 0.78) + 0.1 * (highwayCorridor * 0.78);
    // Smooth dry buildable center — eliminate stray beach/sand spots!
    if (distFromCenter < 0.54) {
      h = Math.max(0.08, Math.min(0.32, h * 0.25 + 0.1));
    }
  } else if (mapId === 'twin_rivers') {
    const n = fbm(nx * 1.7 + 5, nz * 1.7 + 5, 207);
    const river1X = -0.44 + Math.sin(nz * 2.6) * 0.14;
    const river2X = 0.44 + Math.cos(nz * 2.4 + 0.8) * 0.14;
    const d1 = Math.abs(nx - river1X);
    const d2 = Math.abs(nx - river2X);
    const carve1 = Math.exp(-Math.pow(d1 / 0.085, 2)) * 1.85;
    const carve2 = Math.exp(-Math.pow(d2 / 0.075, 2)) * 1.75;
    const sideHills = Math.max(0, Math.abs(nx) - 0.78) * (0.9 + n * 2.8);
    const centerIsland = Math.exp(-Math.pow(distFromCenter / 0.38, 2));
    h = 0.16 + (n - 0.45) * 1.0 + sideHills - Math.max(carve1, carve2) * (1 - centerIsland * 0.76);
  } else {
    // highland_mesa
    const n = fbm(nx * 1.9 + 2, nz * 1.9 + 2, 319);
    const lakeDist = Math.hypot(nx - 0.42, nz + 0.36);
    const lake = Math.max(0, 0.32 - lakeDist) * 4.8;
    const westMesa = Math.max(0, -nx - 0.28) * (0.8 + n * 2.2);
    const terraced = Math.round((westMesa + (n - 0.45) * 1.1) * 1.3) / 1.3;
    h = 0.18 + terraced * 0.72 - lake;
    if (distFromCenter < 0.42) {
      h = Math.max(0.1, Math.min(0.32, h * 0.25 + 0.12));
    }
  }

  // Clamp elevations so horizon foothills stay gentle and natural
  h = Math.max(-2.6, Math.min(8.5, h));

  const isWater = h < WATER_LEVEL;
  const isBeach = !isWater && h < WATER_LEVEL + 0.26;
  const isHighland = h > 2.2;

  let biome: TerrainSample['biome'] = 'grass';
  if (isWater) biome = 'water';
  else if (isBeach) biome = 'beach';
  else if (h > 4.1) biome = 'rock';
  else if (h > 1.9) biome = 'hill';
  else if (fbm(nx * 4.5 + 11, nz * 4.5 + 11, 77) > 0.56) biome = 'forest';

  return { height: h, isWater, isBeach, isHighland, biome };
}

export function sampleTileTerrain(gx: number, gz: number, mapId: MapId): TerrainSample {
  const wx = gx * TILE_SIZE - WORLD_HALF + TILE_SIZE / 2;
  const wz = gz * TILE_SIZE - WORLD_HALF + TILE_SIZE / 2;
  return sampleTerrainWorld(wx, wz, mapId);
}

/**
 * Returns the surface Y elevation where a placed building or road sits on (gx, gz).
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
  const total = 520;
  for (let i = 0; i < total; i++) {
    const r1 = hash2(i, 1, seed);
    const r2 = hash2(i, 2, seed);
    const r3 = hash2(i, 3, seed);
    const r4 = hash2(i, 4, seed);
    // Natural outer woodland belt leaving the vast 96x96 playable meadow open
    const angle = r1 * Math.PI * 2;
    const dist = 42 + r2 * 76;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (z > WORLD_HALF - 4 && Math.abs(x) < 7) continue;
    const s = sampleTerrainWorld(x, z, mapId);
    if (s.isWater || s.isBeach) continue;
    const kind: NatureProp['kind'] =
      s.biome === 'rock' || r3 > 0.88 ? 'rock' : r4 > 0.44 ? 'pine' : 'broadleaf';
    props.push({
      x,
      y: s.height,
      z,
      scale: kind === 'rock' ? 0.5 + r3 * 0.95 : 0.72 + r3 * 0.9,
      rotY: r4 * Math.PI * 2,
      kind,
      colorVariant: i % 4,
    });
  }
  return props;
}
