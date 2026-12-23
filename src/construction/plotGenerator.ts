import { WORLD_HALF } from '../data/constants';
import { getRoadProfile } from '../data/roadProfiles';
import { MapId, ZoneType } from '../types/game';
import { PlacedBuilding, RoadNetwork, UrbanPlot } from '../types/construction';
import { sampleTerrainWorld } from '../systems/terrain';
import { getActiveTerrainField } from '../terrain/heightfield';
import {
  getOBBCorners,
  obbDistanceToPolyline,
  obbsOverlap,
  OBB2D,
  perpRight,
  pointAtArcFraction,
} from './geometryMath';
import { isPointInUnlockedSector } from './roadNetwork';

const PLOT_FRONTAGE = 3.0;
const PLOT_DEPTH = 3.2;
const PLOT_SETBACK_FROM_CURB = 0.25;
const JUNCTION_CLEARANCE = 2.6;

/**
 * Automatically generates street-aligned rectangular urban plots along both sides
 * of every non-highway, non-rail road segment. Preserves existing zone assignments
 * and building bindings whenever roads are edited!
 */
export function generateUrbanPlots(
  network: RoadNetwork,
  existingPlots: UrbanPlot[],
  buildings: PlacedBuilding[],
  mapId: MapId,
  unlockedSectors: number[]
): UrbanPlot[] {
  const previousById = new Map<string, UrbanPlot>();
  const previousList = existingPlots.filter((p) => p.zone !== 'none' || p.buildingId);
  for (const p of existingPlots) {
    previousById.set(p.id, p);
  }

  const plots: UrbanPlot[] = [];
  const plotObbs: OBB2D[] = [];
  const buildingObbs: OBB2D[] = buildings.map((b) => ({
    cx: b.x,
    cz: b.z,
    halfW: b.width * 0.5,
    halfD: b.depth * 0.5,
    angle: b.angle,
  }));

  const field = getActiveTerrainField();
  const half = field ? field.playableHalf : WORLD_HALF;

  for (const seg of Object.values(network.segments)) {
    const profile = getRoadProfile(seg.type);
    if (seg.type === 'rail_track' || profile.kind === 'highway' || profile.kind === 'ramp') continue;
    if (seg.isBridge) continue;
    if (Math.abs(seg.elevationHeight) > 0.05 || Math.abs(seg.elevationStart) > 0.05 || Math.abs(seg.elevationEnd) > 0.05) continue;
    if (profile.isPedestrian && seg.length < 4) continue;

    const nodeA = network.nodes[seg.nodeA];
    const nodeB = network.nodes[seg.nodeB];
    const startClear = nodeA && nodeA.segmentIds.length >= 3 ? JUNCTION_CLEARANCE : 1.0;
    const endClear = nodeB && nodeB.segmentIds.length >= 3 ? JUNCTION_CLEARANCE : 1.0;
    const usable = seg.length - startClear - endClear;
    if (usable < PLOT_FRONTAGE * 0.8) continue;

    const count = Math.max(1, Math.floor(usable / PLOT_FRONTAGE));
    const stepLen = usable / count;

    for (const side of [-1, 1] as Array<-1 | 1>) {
      for (let i = 0; i < count; i++) {
        const arcDist = startClear + (i + 0.5) * stepLen;
        const frac = Math.max(0.02, Math.min(0.98, arcDist / seg.length));
        const { pos, tan } = pointAtArcFraction(seg.samples, seg.tangents, seg.arcLengths, frac);
        const normal = perpRight(tan);
        const offset = seg.totalWidth * 0.5 + PLOT_SETBACK_FROM_CURB + PLOT_DEPTH * 0.5;
        const cx = pos.x + normal.x * side * offset;
        const cz = pos.z + normal.z * side * offset;

        if (Math.abs(cx) > half - 1 || Math.abs(cz) > half - 1) continue;
        if (!isPointInUnlockedSector(cx, cz, unlockedSectors)) continue;

        // Local +Z points back toward the road centerline!
        const angle = Math.atan2(-normal.x * side, -normal.z * side);
        const width = Math.min(3.5, Math.max(2.4, stepLen - 0.14));
        const depth = PLOT_DEPTH;
        const obb: OBB2D = { cx, cz, halfW: width * 0.5, halfD: depth * 0.5, angle };

        // Check water & terrain slope
        const corners = getOBBCorners(obb);
        let invalidTerrain = false;
        let maxY = 0;
        let minY = Infinity;
        for (const c of [{ x: cx, z: cz }, ...corners]) {
          const s = sampleTerrainWorld(c.x, c.z, mapId);
          if (s.isWater) {
            invalidTerrain = true;
            break;
          }
          if (s.height > maxY) maxY = s.height;
          if (s.height < minY) minY = s.height;
        }
        if (invalidTerrain || maxY - minY > 1.8) continue;

        // Avoid overlapping ANY road corridor (including neighboring cross streets)
        let hitsRoad = false;
        for (const otherSeg of Object.values(network.segments)) {
          const d = obbDistanceToPolyline(obb, otherSeg.samples, otherSeg.arcLengths);
          if (d < otherSeg.totalWidth * 0.5 + 0.08) {
            hitsRoad = true;
            break;
          }
        }
        if (hitsRoad) continue;

        // Avoid overlapping already-generated plots
        if (plotObbs.some((po) => obbsOverlap(obb, po, 0.06))) continue;

        // Match previous plot zone by exact id or spatial proximity
        const id = `pl_${seg.id}_${side}_${i}`;
        let zone: ZoneType = 'none';
        let buildingId: string | null = null;
        const prev = previousById.get(id);
        if (prev) {
          zone = prev.zone;
          buildingId = prev.buildingId;
        } else {
          const nearby = previousList.find((p) => Math.hypot(p.x - cx, p.z - cz) < 1.35);
          if (nearby) {
            zone = nearby.zone;
            buildingId = nearby.buildingId;
          }
        }

        // Verify buildingId still overlaps if present
        if (buildingId) {
          const b = buildings.find((item) => item.id === buildingId);
          if (!b) buildingId = null;
        } else {
          // Skip marking empty if a manually placed building occupies this plot
          const bIdx = buildingObbs.findIndex((bo) => obbsOverlap(obb, bo, 0.25));
          if (bIdx !== -1) {
            buildingId = buildings[bIdx].id;
          }
        }

        plotObbs.push(obb);
        plots.push({
          id,
          roadSegmentId: seg.id,
          side,
          tAlongRoad: frac,
          x: cx,
          z: cz,
          y: Math.max(0.04, maxY),
          angle,
          width,
          depth,
          zone,
          buildingId,
        });
      }
    }
  }

  return plots;
}
