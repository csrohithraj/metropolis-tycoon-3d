import { GRID_SIZE, TILE_SIZE, WORLD_HALF } from '../data/constants';
import { BUILDING_CATALOG } from '../data/buildings';
import { PlacedEntity } from '../types/game';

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
  const gx = Math.floor((x + WORLD_HALF) / TILE_SIZE);
  const gz = Math.floor((z + WORLD_HALF) / TILE_SIZE);
  if (gx < 0 || gx >= GRID_SIZE || gz < 0 || gz >= GRID_SIZE) {
    return null;
  }
  return { gx, gz };
}

export function isInsideGrid(gx: number, gz: number): boolean {
  return gx >= 0 && gx < GRID_SIZE && gz >= 0 && gz < GRID_SIZE;
}

export function cellKey(gx: number, gz: number): string {
  return `${gx},${gz}`;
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

export function canPlaceAt(
  gx: number,
  gz: number,
  entities: PlacedEntity[]
): { valid: boolean; reason?: string } {
  if (!isInsideGrid(gx, gz)) {
    return { valid: false, reason: 'Outside buildable area' };
  }
  const existing = entities.find((e) => e.gx === gx && e.gz === gz);
  if (existing) {
    const def = BUILDING_CATALOG[existing.type];
    return { valid: false, reason: `Occupied by ${def.name}` };
  }
  return { valid: true };
}
