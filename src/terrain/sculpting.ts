import { MapId } from '../types/game';
import { PlacedBuilding, RoadNetwork, UrbanPlot } from '../types/construction';
import {
  TerrainBrushOptions,
  TerrainCellDelta,
  TerrainEditOp,
} from '../types/terrain';
import {
  MAX_TERRAIN_Y,
  MIN_TERRAIN_Y,
  TerrainField,
  analyzeTerrainBodies,
  getTerrainChunkIndex,
  gridIndexToWorld,
  sampleFieldHeight,
} from './heightfield';
import { recomputeRoadNetworkGeometry } from '../construction/roadNetwork';
import { generateUrbanPlots } from '../construction/plotGenerator';

export interface AffectedConstructionSummary {
  roadIds: string[];
  buildingIds: string[];
  submergedBuildings: number;
  message?: string;
}

/**
 * Checks which existing roads or buildings fall within a terrain sculpting brush
 * so we can warn players instead of silently destroying structures.
 */
export function checkConstructionInBrush(
  cx: number,
  cz: number,
  radius: number,
  roadNetwork: RoadNetwork,
  buildings: PlacedBuilding[],
  waterLevel: number
): AffectedConstructionSummary {
  const rPad = radius + 1.5;
  const roadIds: string[] = [];
  for (const seg of Object.values(roadNetwork.segments)) {
    const hit = seg.samples.some((p) => Math.hypot(p.x - cx, p.z - cz) <= rPad);
    if (hit) roadIds.push(seg.id);
  }
  const buildingIds: string[] = [];
  let submergedBuildings = 0;
  for (const b of buildings) {
    if (Math.hypot(b.x - cx, b.z - cz) <= rPad + Math.max(b.width, b.depth) * 0.4) {
      buildingIds.push(b.id);
      if (b.y < waterLevel + 0.05) submergedBuildings += 1;
    }
  }
  let message: string | undefined;
  if (submergedBuildings > 0) {
    message = `Warning: ${submergedBuildings} building(s) near or below water level! Raise land or relocate.`;
  } else if (roadIds.length > 0 || buildingIds.length > 0) {
    message = `Editing near ${roadIds.length} road(s) & ${buildingIds.length} building(s) — foundations will auto-conform.`;
  }
  return { roadIds, buildingIds, submergedBuildings, message };
}

/**
 * Applies a smooth Gaussian-falloff terrain brush directly to `field.heights`
 * and returns a sparse TerrainEditOp for lossless undo/redo.
 */
export function applyTerrainBrush(
  field: TerrainField,
  cx: number,
  cz: number,
  brush: TerrainBrushOptions,
  flattenAnchorY?: number
): TerrainEditOp | null {
  const { res, span, heights } = field;
  const cellSize = span / (res - 1);
  const rad = Math.max(2.5, Math.min(26, brush.radius));
  const halfSpan = span * 0.5;
  const minIx = Math.max(0, Math.floor(((cx - rad + halfSpan) / span) * (res - 1)));
  const maxIx = Math.min(res - 1, Math.ceil(((cx + rad + halfSpan) / span) * (res - 1)));
  const minIz = Math.max(0, Math.floor(((cz - rad + halfSpan) / span) * (res - 1)));
  const maxIz = Math.min(res - 1, Math.ceil(((cz + rad + halfSpan) / span) * (res - 1)));

  const targetY =
    brush.mode === 'level'
      ? brush.targetHeight
      : flattenAnchorY ?? sampleFieldHeight(cx, cz, field);

  // Snapshot neighborhood before smoothing so brush reads consistent pre-step values
  const prevCopy = brush.mode === 'smooth' ? new Float32Array(heights) : null;
  const deltas: TerrainCellDelta[] = [];
  const stepScale = Math.max(0.08, Math.min(1.0, brush.strength));

  for (let iz = minIz; iz <= maxIz; iz++) {
    const wz = -halfSpan + iz * cellSize;
    for (let ix = minIx; ix <= maxIx; ix++) {
      const wx = -halfSpan + ix * cellSize;
      const d = Math.hypot(wx - cx, wz - cz);
      if (d > rad) continue;

      // Smooth cosine/cubic falloff — zero harsh square edges!
      const t = d / rad;
      const falloff = (1 - t * t) * (1 - t * t);
      const idx = iz * res + ix;
      const prev = heights[idx];
      let next = prev;

      if (brush.mode === 'raise') {
        next = prev + falloff * stepScale * 0.65;
      } else if (brush.mode === 'lower') {
        next = prev - falloff * stepScale * 0.65;
      } else if (brush.mode === 'flatten' || brush.mode === 'level') {
        const blend = Math.min(1, falloff * stepScale * 0.58);
        next = prev + (targetY - prev) * blend;
      } else if (brush.mode === 'smooth' && prevCopy) {
        let sum = 0;
        let weight = 0;
        for (let oz = -1; oz <= 1; oz++) {
          const nz = iz + oz;
          if (nz < 0 || nz >= res) continue;
          for (let ox = -1; ox <= 1; ox++) {
            const nx = ix + ox;
            if (nx < 0 || nx >= res) continue;
            const w = ox === 0 && oz === 0 ? 4 : ox === 0 || oz === 0 ? 2 : 1;
            sum += prevCopy[nz * res + nx] * w;
            weight += w;
          }
        }
        const avg = sum / weight;
        next = prev + (avg - prev) * Math.min(1, falloff * stepScale * 0.72);
      }

      next = Math.max(MIN_TERRAIN_Y, Math.min(MAX_TERRAIN_Y, next));
      if (Math.abs(next - prev) > 0.002) {
        heights[idx] = next;
        deltas.push({ idx, prev, next });
        // Mark affected chunk and immediate seam neighbors dirty
        const cIdx = getTerrainChunkIndex(ix, iz, res);
        field.dirtyChunks.add(cIdx);
        for (const [ox, oz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nx = Math.max(0, Math.min(res - 1, ix + ox * 2));
          const nz = Math.max(0, Math.min(res - 1, iz + oz * 2));
          field.dirtyChunks.add(getTerrainChunkIndex(nx, nz, res));
        }
      }
    }
  }

  if (deltas.length === 0) return null;
  field.version += 1;
  return { mode: brush.mode, deltas };
}

function applyDeltaList(field: TerrainField, deltas: TerrainCellDelta[], direction: 'undo' | 'redo'): void {
  const { res, heights } = field;
  for (let i = 0; i < deltas.length; i++) {
    const d = deltas[i];
    heights[d.idx] = direction === 'undo' ? d.prev : d.next;
    const iz = Math.floor(d.idx / res);
    const ix = d.idx - iz * res;
    field.dirtyChunks.add(getTerrainChunkIndex(ix, iz, res));
    for (const [ox, oz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nx = Math.max(0, Math.min(res - 1, ix + ox * 2));
      const nz = Math.max(0, Math.min(res - 1, iz + oz * 2));
      field.dirtyChunks.add(getTerrainChunkIndex(nx, nz, res));
    }
  }
  field.version += 1;
  const info = analyzeTerrainBodies(field);
  field.islands = info.islands;
  field.waterBodies = info.waterBodies;
}

export function undoTerrainEdit(field: TerrainField, op: TerrainEditOp): void {
  applyDeltaList(field, op.deltas, 'undo');
}

export function redoTerrainEdit(field: TerrainField, op: TerrainEditOp): void {
  applyDeltaList(field, op.deltas, 'redo');
}

export function refreshFieldIslands(field: TerrainField): void {
  const info = analyzeTerrainBodies(field);
  field.islands = info.islands;
  field.waterBodies = info.waterBodies;
}

/**
 * Safely conforms existing roads, building foundations, and street plots
 * to the newly sculpted terrain heights without deleting any structure!
 */
export function syncConstructionToTerrain(
  field: TerrainField,
  roadNetwork: RoadNetwork,
  buildings: PlacedBuilding[],
  existingPlots: UrbanPlot[],
  mapId: MapId,
  unlockedSectors: number[]
): { roadNetwork: RoadNetwork; buildings: PlacedBuilding[]; plots: UrbanPlot[]; warnings: number } {
  const syncedNet = recomputeRoadNetworkGeometry(roadNetwork, mapId);
  let warnings = 0;

  const syncedBuildings = buildings.map((b) => {
    const cos = Math.cos(b.angle);
    const sin = Math.sin(b.angle);
    const hw = b.width * 0.5;
    const hd = b.depth * 0.5;
    let maxY = sampleFieldHeight(b.x, b.z, field);
    let minY = maxY;
    for (const [lx, lz] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) {
      const wx = b.x + lx * cos + lz * sin;
      const wz = b.z - lx * sin + lz * cos;
      const h = sampleFieldHeight(wx, wz, field);
      if (h > maxY) maxY = h;
      if (h < minY) minY = h;
    }
    if (minY < field.baseWaterLevel && b.type !== 'waterfront_plaza') {
      warnings += 1;
    }
    return {
      ...b,
      y: Math.max(field.baseWaterLevel + 0.35, maxY),
    };
  });

  const syncedPlots = generateUrbanPlots(syncedNet, existingPlots, syncedBuildings, mapId, unlockedSectors);
  void gridIndexToWorld;
  return { roadNetwork: syncedNet, buildings: syncedBuildings, plots: syncedPlots, warnings };
}
