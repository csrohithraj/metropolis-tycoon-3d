import { GRID_SIZE, TILE_SIZE, WORLD_HALF } from '../data/constants';
import { BUILDING_CATALOG } from '../data/buildings';
import { MapId, PlacedEntity } from '../types/game';
import { getSectorIndex, sampleTileTerrain } from './terrain';

export interface RoadNeighbors {
  north: boolean; // gz - 1
  south: boolean; // gz + 1
  east: boolean; // gx + 1
  west: boolean; // gx - 1
  count: number;
}

export function gridToWorld(gx: number, gz: number): [number, number, number] {
  const x = gx * TILE_SIZE - WORLD_HALF + TILE_SIZE / 2;
  const z = gz * TILE_SIZE - WORLD_HALF + TILE_SIZE / 2;
  return [x, 0, z];
}

export function worldToGrid(x: number, z: number): { gx: number; gz: number } | null {
  const cell = worldToGridUnbounded(x, z);
  if (!isInsideGrid(cell.gx, cell.gz)) {
    return null;
  }
  return cell;
}

export function worldToGridUnbounded(x: number, z: number): { gx: number; gz: number } {
  const gx = Math.floor((x + WORLD_HALF) / TILE_SIZE);
  const gz = Math.floor((z + WORLD_HALF) / TILE_SIZE);
  return { gx, gz };
}

export function isInsideGrid(gx: number, gz: number): boolean {
  return gx >= 0 && gx < GRID_SIZE && gz >= 0 && gz < GRID_SIZE;
}

export function cellKey(gx: number, gz: number): string {
  return `${gx},${gz}`;
}

export function parseCellKey(key: string): [number, number] {
  const [x, z] = key.split(',').map(Number);
  return [x, z];
}

export function buildEntityMap(entities: PlacedEntity[]): Map<string, PlacedEntity> {
  const map = new Map<string, PlacedEntity>();
  for (const e of entities) {
    map.set(cellKey(e.gx, e.gz), e);
  }
  return map;
}

export function isRoadEntity(entity: PlacedEntity | undefined): boolean {
  if (!entity) return false;
  return Boolean(BUILDING_CATALOG[entity.type]?.isRoad);
}

export function isRailEntity(entity: PlacedEntity | undefined): boolean {
  if (!entity) return false;
  return Boolean(BUILDING_CATALOG[entity.type]?.isRail);
}

export function getRoadNeighbors(
  gx: number,
  gz: number,
  entityMap: Map<string, PlacedEntity>
): RoadNeighbors {
  const north = isRoadEntity(entityMap.get(cellKey(gx, gz - 1)));
  const south = isRoadEntity(entityMap.get(cellKey(gx, gz + 1)));
  const east = isRoadEntity(entityMap.get(cellKey(gx + 1, gz)));
  const west = isRoadEntity(entityMap.get(cellKey(gx - 1, gz)));
  const count = (north ? 1 : 0) + (south ? 1 : 0) + (east ? 1 : 0) + (west ? 1 : 0);
  return { north, south, east, west, count };
}

export function getRailNeighbors(
  gx: number,
  gz: number,
  entityMap: Map<string, PlacedEntity>
): RoadNeighbors {
  const isTrack = (e: PlacedEntity | undefined) =>
    Boolean(e && (BUILDING_CATALOG[e.type]?.isRail || e.type === 'rail_station'));
  const north = isTrack(entityMap.get(cellKey(gx, gz - 1)));
  const south = isTrack(entityMap.get(cellKey(gx, gz + 1)));
  const east = isTrack(entityMap.get(cellKey(gx + 1, gz)));
  const west = isTrack(entityMap.get(cellKey(gx - 1, gz)));
  const count = (north ? 1 : 0) + (south ? 1 : 0) + (east ? 1 : 0) + (west ? 1 : 0);
  return { north, south, east, west, count };
}

export function hasAdjacentRoad(
  gx: number,
  gz: number,
  entityMap: Map<string, PlacedEntity>
): boolean {
  return getRoadNeighbors(gx, gz, entityMap).count > 0;
}

export function gridDistance(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

/**
 * Computes an L-shaped orthogonal road drag path between start and end cells.
 * Feels crisp, predictable, and never leaves diagonal gaps!
 */
export function buildRoadDragPath(
  start: { gx: number; gz: number },
  end: { gx: number; gz: number }
): Array<{ gx: number; gz: number }> {
  const cells: Array<{ gx: number; gz: number }> = [];
  const dx = end.gx - start.gx;
  const dz = end.gz - start.gz;

  if (Math.abs(dx) >= Math.abs(dz)) {
    const stepX = dx >= 0 ? 1 : -1;
    for (let x = start.gx; x !== end.gx + stepX; x += stepX) {
      if (isInsideGrid(x, start.gz)) cells.push({ gx: x, gz: start.gz });
    }
    if (dz !== 0) {
      const stepZ = dz >= 0 ? 1 : -1;
      for (let z = start.gz + stepZ; z !== end.gz + stepZ; z += stepZ) {
        if (isInsideGrid(end.gx, z)) cells.push({ gx: end.gx, gz: z });
      }
    }
  } else {
    const stepZ = dz >= 0 ? 1 : -1;
    for (let z = start.gz; z !== end.gz + stepZ; z += stepZ) {
      if (isInsideGrid(start.gx, z)) cells.push({ gx: start.gx, gz: z });
    }
    if (dx !== 0) {
      const stepX = dx >= 0 ? 1 : -1;
      for (let x = start.gx + stepX; x !== end.gx + stepX; x += stepX) {
        if (isInsideGrid(x, end.gz)) cells.push({ gx: x, gz: end.gz });
      }
    }
  }
  return cells;
}

/**
 * Computes a filled grid rectangle for zoning or district painting.
 */
export function buildRectCells(
  start: { gx: number; gz: number },
  end: { gx: number; gz: number },
  maxSpan = 12
): Array<{ gx: number; gz: number }> {
  const minX = Math.max(0, Math.min(start.gx, end.gx));
  const maxX = Math.min(GRID_SIZE - 1, Math.max(start.gx, end.gx), minX + maxSpan - 1);
  const minZ = Math.max(0, Math.min(start.gz, end.gz));
  const maxZ = Math.min(GRID_SIZE - 1, Math.max(start.gz, end.gz), minZ + maxSpan - 1);
  const cells: Array<{ gx: number; gz: number }> = [];
  for (let gx = minX; gx <= maxX; gx++) {
    for (let gz = minZ; gz <= maxZ; gz++) {
      cells.push({ gx, gz });
    }
  }
  return cells;
}

export function canPlaceAt(
  gx: number,
  gz: number,
  entities: PlacedEntity[],
  mapId: MapId,
  unlockedSectors: number[],
  allowBridge = false,
  allowRoadUpgrade = false,
  buildingTypeId?: string
): { valid: boolean; reason?: string; isBridge?: boolean; isUpgrade?: boolean } {
  if (!isInsideGrid(gx, gz)) {
    return { valid: false, reason: 'Outside world boundaries' };
  }

  const sector = getSectorIndex(gx, gz);
  if (!unlockedSectors.includes(sector)) {
    return { valid: false, reason: 'Sector locked — expand your city first' };
  }

  const terrain = sampleTileTerrain(gx, gz, mapId);
  if (terrain.isWater && !allowBridge) {
    return { valid: false, reason: 'Cannot build on water (only roads & rail build bridges)' };
  }

  const existing = entities.find((e) => e.gx === gx && e.gz === gz);
  if (existing) {
    const existingDef = BUILDING_CATALOG[existing.type];
    if (allowRoadUpgrade && existingDef.isRoad && buildingTypeId && existing.type !== buildingTypeId) {
      return { valid: true, isBridge: terrain.isWater, isUpgrade: true };
    }
    return { valid: false, reason: `Occupied by ${existingDef.name}` };
  }

  return { valid: true, isBridge: terrain.isWater };
}
