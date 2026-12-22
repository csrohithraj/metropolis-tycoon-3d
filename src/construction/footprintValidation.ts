import { BUILDING_CATALOG } from '../data/buildings';
import { getBuildingFootprint } from '../data/buildingFootprints';
import { WORLD_HALF } from '../data/constants';
import { BuildingTypeId, MapId } from '../types/game';
import {
  BuildingValidationResult,
  PlacedBuilding,
  RoadNetwork,
  Vec2,
} from '../types/construction';
import { sampleTerrainWorld } from '../systems/terrain';
import { getActiveTerrainField } from '../terrain/heightfield';
import {
  closestPointOnPolyline,
  getOBBCorners,
  obbDistanceToPolyline,
  obbsOverlap,
  OBB2D,
} from './geometryMath';
import { isPointInUnlockedSector } from './roadNetwork';

export const ROAD_ACCESS_DISTANCE = 4.6;
export const MAX_BUILDING_SLOPE_DELTA = 2.6;

export function findNearestRoadForBuilding(
  x: number,
  z: number,
  network: RoadNetwork,
  maxDist = ROAD_ACCESS_DISTANCE
): { segmentId: string; dist: number; point: Vec2; suggestedAngle: number } | null {
  let best: { segmentId: string; dist: number; point: Vec2; suggestedAngle: number } | null = null;
  for (const seg of Object.values(network.segments)) {
    if (seg.type === 'rail_track') continue;
    const hit = closestPointOnPolyline({ x, z }, seg.samples, seg.arcLengths);
    const edgeDist = hit.dist - seg.totalWidth * 0.5;
    if (edgeDist <= maxDist && (!best || edgeDist < best.dist)) {
      // Face local +Z toward the closest point on the road!
      const angle = Math.atan2(hit.point.x - x, hit.point.z - z);
      best = {
        segmentId: seg.id,
        dist: edgeDist,
        point: hit.point,
        suggestedAngle: angle,
      };
    }
  }
  return best;
}

export function validateBuildingFootprint(
  type: BuildingTypeId,
  x: number,
  z: number,
  angle: number,
  buildings: PlacedBuilding[],
  network: RoadNetwork,
  mapId: MapId,
  unlockedSectors: number[],
  money: number,
  unlimitedMoney: boolean,
  ignoreBuildingId?: string
): BuildingValidationResult {
  const def = BUILDING_CATALOG[type];
  const fp = getBuildingFootprint(type);
  const obb: OBB2D = { cx: x, cz: z, halfW: fp.width * 0.5, halfD: fp.depth * 0.5, angle };
  const corners = getOBBCorners(obb);

  // Sample terrain under center + all 4 corners to guarantee zero floating edges
  let minGroundY = Infinity;
  let maxGroundY = -Infinity;
  let touchesWater = false;
  let outOfSector = false;

  const field = getActiveTerrainField();
  const half = field ? field.playableHalf : WORLD_HALF;

  for (const pt of [{ x, z }, ...corners]) {
    if (Math.abs(pt.x) > half || Math.abs(pt.z) > half) {
      outOfSector = true;
    }
    if (!isPointInUnlockedSector(pt.x, pt.z, unlockedSectors)) {
      outOfSector = true;
    }
    const s = sampleTerrainWorld(pt.x, pt.z, mapId);
    if (s.isWater) touchesWater = true;
    if (s.height < minGroundY) minGroundY = s.height;
    if (s.height > maxGroundY) maxGroundY = s.height;
  }

  const slopeDelta = maxGroundY - minGroundY;
  // Sit foundation cleanly at maxGroundY (or slightly above water for waterfront decks)
  const foundationY = type === 'waterfront_plaza'
    ? Math.max(0.08, maxGroundY)
    : Math.max(0.03, maxGroundY);

  const nearRoad = findNearestRoadForBuilding(x, z, network);
  const suggestedAngle = nearRoad ? nearRoad.suggestedAngle : angle;

  if (outOfSector) {
    return {
      valid: false,
      reason: 'Footprint extends outside unlocked sector or world border',
      foundationY, minGroundY, maxGroundY, slopeDelta,
      connectedRoadId: nearRoad?.segmentId ?? null,
      suggestedAngle,
    };
  }

  if (touchesWater && type !== 'waterfront_plaza') {
    return {
      valid: false,
      reason: 'Cannot build footprint on water (only roads & waterfront boardwalks)',
      foundationY, minGroundY, maxGroundY, slopeDelta,
      connectedRoadId: nearRoad?.segmentId ?? null,
      suggestedAngle,
    };
  }

  if (slopeDelta > MAX_BUILDING_SLOPE_DELTA) {
    return {
      valid: false,
      reason: 'Slope too steep under building footprint',
      foundationY, minGroundY, maxGroundY, slopeDelta,
      connectedRoadId: nearRoad?.segmentId ?? null,
      suggestedAngle,
    };
  }

  // OBB collision check vs every existing building footprint
  for (const other of buildings) {
    if (other.id === ignoreBuildingId) continue;
    const otherObb: OBB2D = {
      cx: other.x,
      cz: other.z,
      halfW: other.width * 0.5,
      halfD: other.depth * 0.5,
      angle: other.angle,
    };
    if (obbsOverlap(obb, otherObb, 0.08)) {
      return {
        valid: false,
        reason: `Overlaps ${BUILDING_CATALOG[other.type].name}`,
        foundationY, minGroundY, maxGroundY, slopeDelta,
        connectedRoadId: nearRoad?.segmentId ?? null,
        suggestedAngle,
      };
    }
  }

  // Collision check vs road corridors
  for (const seg of Object.values(network.segments)) {
    const dist = obbDistanceToPolyline(obb, seg.samples, seg.arcLengths);
    if (dist < seg.totalWidth * 0.5 - 0.06) {
      return {
        valid: false,
        reason: 'Overlaps road corridor',
        foundationY, minGroundY, maxGroundY, slopeDelta,
        connectedRoadId: nearRoad?.segmentId ?? null,
        suggestedAngle,
      };
    }
  }

  if (!unlimitedMoney && money < def.cost) {
    return {
      valid: false,
      reason: `Insufficient funds (need $${def.cost.toLocaleString()})`,
      foundationY, minGroundY, maxGroundY, slopeDelta,
      connectedRoadId: nearRoad?.segmentId ?? null,
      suggestedAngle,
    };
  }

  let warning: string | undefined;
  if (def.requiresRoad && !nearRoad) {
    warning = 'No street nearby — connect a road for 100% efficiency';
  } else if (slopeDelta > 0.75) {
    warning = 'Deep retaining foundation added for slope';
  }

  return {
    valid: true,
    warning,
    foundationY,
    minGroundY,
    maxGroundY,
    slopeDelta,
    connectedRoadId: nearRoad?.segmentId ?? null,
    suggestedAngle,
  };
}
