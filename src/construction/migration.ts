import { BUILDING_CATALOG } from '../data/buildings';
import { getBuildingFootprint } from '../data/buildingFootprints';
import { GRID_SIZE } from '../data/constants';
import { MapId, PlacedEntity, ZoneType } from '../types/game';
import { PlacedBuilding, RoadNetwork, UrbanPlot, Vec2 } from '../types/construction';
import { gridToWorld } from '../systems/grid';
import { createScenarioStarterCity } from '../systems/simulation';
import { sampleTerrainWorld } from '../systems/terrain';
import {
  addRoadSegmentToNetwork,
  createEmptyRoadNetwork,
  recomputeRoadNetworkGeometry,
} from './roadNetwork';
import { findNearestRoadForBuilding } from './footprintValidation';
import { generateUrbanPlots } from './plotGenerator';

export interface FreeformCityBundle {
  roadNetwork: RoadNetwork;
  buildings: PlacedBuilding[];
  plots: UrbanPlot[];
}

function legacyRotToAngle(rot: 0 | 1 | 2 | 3): number {
  return rot * (Math.PI / 2);
}

/**
 * Compute terrain-conforming foundation height under a building footprint
 * so it never floats on sloped terrain.
 */
function sampleFoundationY(x: number, z: number, width: number, depth: number, angle: number, mapId: MapId): number {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const hw = width * 0.5;
  const hd = depth * 0.5;
  let maxY = sampleTerrainWorld(x, z, mapId).height;
  for (const [lx, lz] of [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ]) {
    const wx = x + lx * cos + lz * sin;
    const wz = z - lx * sin + lz * cos;
    const h = sampleTerrainWorld(wx, wz, mapId).height;
    if (h > maxY) maxY = h;
  }
  return Math.max(0.03, maxY);
}

/**
 * Losslessly migrates legacy v1 (24x24) or v2 (48x48) tile-based entities & zones
 * into the Stage 1 freeform RoadNetwork + PlacedBuilding[] + UrbanPlot[] model.
 * Contiguous horizontal/vertical road runs are merged into continuous spline segments
 * preserving intersections, bridges, and road types.
 */
export function migrateLegacyEntitiesToFreeform(
  entities: PlacedEntity[],
  zones: Record<string, ZoneType>,
  mapId: MapId,
  unlockedSectors: number[]
): FreeformCityBundle {
  let network = createEmptyRoadNetwork();

  const roadTiles = entities.filter((e) => {
    const def = BUILDING_CATALOG[e.type];
    return Boolean(def?.isRoad || def?.isRail);
  });
  const nonRoadEntities = entities.filter((e) => {
    const def = BUILDING_CATALOG[e.type];
    return !(def?.isRoad || def?.isRail);
  });

  // Build quick lookup for road tiles
  const roadMap = new Map<string, PlacedEntity>();
  for (const r of roadTiles) {
    roadMap.set(`${r.gx},${r.gz}`, r);
  }

  const visitedH = new Set<string>();
  const visitedV = new Set<string>();

  const toWorldVec = (gx: number, gz: number): Vec2 => {
    const [wx, , wz] = gridToWorld(gx, gz);
    return { x: wx, z: wz };
  };

  // Pass 1: Merge contiguous horizontal runs of matching road type
  for (const r of roadTiles) {
    const k = `${r.gx},${r.gz}`;
    if (visitedH.has(k)) continue;
    const left = roadMap.get(`${r.gx - 1},${r.gz}`);
    const right = roadMap.get(`${r.gx + 1},${r.gz}`);
    const sameLeft = left && left.type === r.type;
    const sameRight = right && right.type === r.type;
    if (!sameLeft && !sameRight) continue;
    if (sameLeft) continue; // Only start at leftmost tile of a run

    let endGx = r.gx;
    while (endGx + 1 < GRID_SIZE) {
      const next = roadMap.get(`${endGx + 1},${r.gz}`);
      if (!next || next.type !== r.type) break;
      endGx += 1;
    }
    for (let x = r.gx; x <= endGx; x++) visitedH.add(`${x},${r.gz}`);

    const start = toWorldVec(r.gx, r.gz);
    const end = toWorldVec(endGx, r.gz);
    const typeId = r.type === 'road_intersection' ? 'road_avenue' : r.type;
    const added = addRoadSegmentToNetwork(network, start, end, null, typeId, 1.0, null, mapId, r.builtDay || 1);
    network = added.network;
  }

  // Pass 2: Merge contiguous vertical runs of matching road type
  for (const r of roadTiles) {
    const k = `${r.gx},${r.gz}`;
    if (visitedV.has(k)) continue;
    const up = roadMap.get(`${r.gx},${r.gz - 1}`);
    const down = roadMap.get(`${r.gx},${r.gz + 1}`);
    const sameUp = up && up.type === r.type;
    const sameDown = down && down.type === r.type;
    if (!sameUp && !sameDown) continue;
    if (sameUp) continue;

    let endGz = r.gz;
    while (endGz + 1 < GRID_SIZE) {
      const next = roadMap.get(`${r.gx},${endGz + 1}`);
      if (!next || next.type !== r.type) break;
      endGz += 1;
    }
    for (let z = r.gz; z <= endGz; z++) visitedV.add(`${r.gx},${z}`);

    const start = toWorldVec(r.gx, r.gz);
    const end = toWorldVec(r.gx, endGz);
    const typeId = r.type === 'road_intersection' ? 'road_avenue' : r.type;
    const added = addRoadSegmentToNetwork(network, start, end, null, typeId, 1.0, null, mapId, r.builtDay || 1);
    network = added.network;
  }

  // Pass 3: Handle isolated or intersection-only road tiles by connecting to adjacent roads
  for (const r of roadTiles) {
    const k = `${r.gx},${r.gz}`;
    if (visitedH.has(k) || visitedV.has(k)) continue;
    const here = toWorldVec(r.gx, r.gz);
    const typeId = r.type === 'road_intersection' ? 'road_avenue' : r.type;
    const neighbors = [
      roadMap.get(`${r.gx + 1},${r.gz}`),
      roadMap.get(`${r.gx - 1},${r.gz}`),
      roadMap.get(`${r.gx},${r.gz + 1}`),
      roadMap.get(`${r.gx},${r.gz - 1}`),
    ].filter((n): n is PlacedEntity => Boolean(n));

    if (neighbors.length === 0) {
      // Stub road segment centered on tile so no road tile is ever lost
      const added = addRoadSegmentToNetwork(
        network,
        { x: here.x - 1.0, z: here.z },
        { x: here.x + 1.0, z: here.z },
        null,
        typeId,
        1.0,
        null,
        mapId,
        r.builtDay || 1
      );
      network = added.network;
    } else {
      for (const nb of neighbors) {
        if (nb.gx < r.gx || nb.gz < r.gz) continue; // avoid duplicating both directions
        const target = toWorldVec(nb.gx, nb.gz);
        const added = addRoadSegmentToNetwork(network, here, target, null, typeId, 1.0, null, mapId, r.builtDay || 1);
        network = added.network;
      }
    }
  }

  // Convert every non-road entity to PlacedBuilding with real individual footprint
  // Scale footprint gently for migrated tight grid saves so nothing visually breaks
  const buildings: PlacedBuilding[] = nonRoadEntities.map((e) => {
    const [wx, , wz] = gridToWorld(e.gx, e.gz);
    const fp = getBuildingFootprint(e.type);
    const nearRoad = findNearestRoadForBuilding(wx, wz, network, 5.0);
    const angle = nearRoad ? nearRoad.suggestedAngle : legacyRotToAngle(e.rotation);
    // Keep migrated buildings tightly proportioned to their legacy 2x2 tiles
    // while preserving distinct width/depth aspect ratios!
    const aspect = fp.width / Math.max(0.5, fp.depth);
    const width = aspect >= 1 ? Math.min(fp.width, 2.05) : Math.min(fp.width, 1.9);
    const depth = aspect >= 1 ? Math.min(fp.depth, 1.95 / Math.max(1, aspect * 0.78)) : Math.min(fp.depth, 2.05);
    const y = sampleFoundationY(wx, wz, width, depth, angle, mapId);

    return {
      id: e.id,
      type: e.type,
      x: wx,
      z: wz,
      y,
      angle,
      width: Number(width.toFixed(2)),
      depth: Number(depth.toFixed(2)),
      footprintShape: fp.shape,
      variant: e.variant,
      level: e.level,
      builtDay: e.builtDay,
      builtAt: e.builtAt || 0,
      zonedOrigin: e.zonedOrigin,
      connectedRoadId: nearRoad?.segmentId ?? null,
      isBridge: e.isBridge,
      legacyGx: e.gx,
      legacyGz: e.gz,
    };
  });

  // Generate street-aligned urban plots & migrate legacy grid zones by spatial proximity
  const plots = generateUrbanPlots(network, [], buildings, mapId, unlockedSectors);
  const zoneEntries = Object.entries(zones).filter(([, z]) => z && z !== 'none');
  if (zoneEntries.length > 0) {
    for (const plot of plots) {
      let bestZone: ZoneType = 'none';
      let bestDist = 2.6;
      for (const [k, z] of zoneEntries) {
        const [gxStr, gzStr] = k.split(',');
        const gx = Number(gxStr);
        const gz = Number(gzStr);
        if (!Number.isFinite(gx) || !Number.isFinite(gz)) continue;
        const [zwx, , zwz] = gridToWorld(gx, gz);
        const d = Math.hypot(plot.x - zwx, plot.z - zwz);
        if (d < bestDist) {
          bestDist = d;
          bestZone = z;
        }
      }
      if (bestZone !== 'none') {
        plot.zone = bestZone;
      }
    }
  }

  return { roadNetwork: recomputeRoadNetworkGeometry(network, mapId), buildings, plots };
}

/**
 * Helper to place a building cleanly with terrain-conforming foundation and road-facing angle
 */
function placeShowcaseBuilding(
  list: PlacedBuilding[],
  network: RoadNetwork,
  mapId: MapId,
  type: PlacedEntity['type'],
  x: number,
  z: number,
  opts?: { angle?: number; level?: 1 | 2 | 3; variant?: number }
): void {
  const fp = getBuildingFootprint(type);
  const s = sampleTerrainWorld(x, z, mapId);
  if (s.isWater && type !== 'waterfront_plaza') return;
  const near = findNearestRoadForBuilding(x, z, network, 10.0);
  const angle = opts?.angle ?? near?.suggestedAngle ?? 0;
  const y = type === 'waterfront_plaza'
    ? Math.max(0.08, sampleFoundationY(x, z, fp.width, fp.depth, angle, mapId))
    : sampleFoundationY(x, z, fp.width, fp.depth, angle, mapId);

  list.push({
    id: `show_${list.length}_${type}`,
    type,
    x,
    z,
    y,
    angle,
    width: fp.width,
    depth: fp.depth,
    footprintShape: fp.shape,
    variant: opts?.variant ?? list.length % 4,
    level: opts?.level ?? 1,
    builtDay: 1,
    builtAt: 0,
    connectedRoadId: near?.segmentId ?? null,
  });
}

let cachedShowcase: FreeformCityBundle | null = null;

/**
 * Gorgeous, curved-boulevard freeform showcase metropolis for the Main Menu.
 * Features sweeping waterfront boulevards, angled downtown avenues, signalized junctions,
 * varied-footprint skyscrapers, civic plaza, residential hillside neighborhoods,
 * industrial logistics park, and renewable energy zone.
 */
export function createFreeformShowcaseCity(): FreeformCityBundle {
  if (cachedShowcase) return cachedShowcase;
  const mapId: MapId = 'harbor_bay';
  let net = createEmptyRoadNetwork();

  const addRoad = (
    p0: Vec2,
    p2: Vec2,
    cp: Vec2 | null,
    type: PlacedEntity['type'],
    widthScale = 1.0,
    lanes: number | null = null
  ) => {
    const res = addRoadSegmentToNetwork(net, p0, p2, cp, type, widthScale, lanes, mapId, 1);
    net = res.network;
  };

  // Sweeping curved Grand Waterfront Boulevard
  addRoad({ x: -24, z: 12 }, { x: 4, z: 6 }, { x: -10, z: 14 }, 'road_boulevard', 1.05, 6);
  addRoad({ x: 4, z: 6 }, { x: 24, z: -2 }, { x: 16, z: 5 }, 'road_boulevard', 1.05, 6);

  // Curved Northern Ring Avenue
  addRoad({ x: -22, z: -12 }, { x: 2, z: -16 }, { x: -10, z: -18 }, 'road_avenue', 1.0, 4);
  addRoad({ x: 2, z: -16 }, { x: 24, z: -10 }, { x: 14, z: -16 }, 'road_avenue', 1.0, 4);

  // Diagonal Downtown Cross-Avenues forming organic city blocks
  addRoad({ x: -14, z: -16 }, { x: -11, z: 13 }, null, 'road_avenue', 1.0, 4);
  addRoad({ x: -2, z: -16 }, { x: 2, z: 8 }, { x: 1, z: -4 }, 'road_boulevard', 1.0, 6);
  addRoad({ x: 11, z: -15 }, { x: 14, z: 4 }, { x: 11, z: -5 }, 'road_avenue', 1.0, 4);

  // Midtown Horizontal Collector
  addRoad({ x: -24, z: -2 }, { x: 24, z: -4 }, { x: -1, z: 0 }, 'road_straight', 1.0, 2);

  // Winding Hillside Residential Loop (West)
  addRoad({ x: -24, z: -2 }, { x: -22, z: -12 }, { x: -27, z: -7 }, 'road_small', 1.0, 2);
  addRoad({ x: -24, z: -2 }, { x: -24, z: 12 }, { x: -26, z: 5 }, 'road_small', 1.0, 2);

  // Coastal Promenade (South-West pedestrian walk)
  addRoad({ x: -14, z: 14 }, { x: 2, z: 11 }, { x: -6, z: 15 }, 'road_pedestrian', 1.0, 2);

  // Eastern Rail Spine
  addRoad({ x: 21, z: -18 }, { x: 21, z: 10 }, null, 'rail_track', 1.0, 2);

  // Connector stub into industrial north-east (skip duplicate straight overlap with curved northern ring)
  // addRoad({ x: 2, z: -16 }, { x: 24, z: -10 }, null, 'road_straight', 0.95, 2);

  const buildings: PlacedBuilding[] = [];

  // Downtown Skyscraper Core (between x=-2 and x=11, z=-15 and z=4)
  placeShowcaseBuilding(buildings, net, mapId, 'landmark_tower', 5.2, -9.5, { level: 3 });
  placeShowcaseBuilding(buildings, net, mapId, 'corporate_skyscraper', 5.6, -4.4, { level: 3 });
  placeShowcaseBuilding(buildings, net, mapId, 'office_tower', 8.8, -9.2, { level: 3 });
  placeShowcaseBuilding(buildings, net, mapId, 'office_tower', 9.0, 1.4, { level: 2 });
  placeShowcaseBuilding(buildings, net, mapId, 'corporate_skyscraper', 5.0, 1.6, { level: 2 });
  placeShowcaseBuilding(buildings, net, mapId, 'mixed_use', 8.8, -4.4, { level: 2 });
  placeShowcaseBuilding(buildings, net, mapId, 'shopping_mall', 6.2, -13.2, { level: 2 });

  // Civic & Cultural Plaza (between x=-14 and x=-2, z=-16 and z=8)
  placeShowcaseBuilding(buildings, net, mapId, 'city_hall', -7.8, -6.5, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'street_decor', -7.4, -2.5, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'museum', -8.0, -11.4, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'library', -11.2, -8.5, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'university', -8.6, 5.2, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'hospital', -4.2, 5.0, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'park', -4.4, -9.8, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'park', -4.2, 0.8, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'metro_station', -1.8, -11.8, { level: 1 });

  // West Residential Neighborhood (varied footprints following curved streets!)
  placeShowcaseBuilding(buildings, net, mapId, 'luxury_tower', -17.8, -10.8, { level: 3 });
  placeShowcaseBuilding(buildings, net, mapId, 'apartment_large', -18.2, -6.6, { level: 2 });
  placeShowcaseBuilding(buildings, net, mapId, 'apartment_complex', -22.2, -7.2, { level: 2 });
  placeShowcaseBuilding(buildings, net, mapId, 'res_medium', -18.6, 1.8, { level: 2 });
  placeShowcaseBuilding(buildings, net, mapId, 'suburban_home', -18.8, 5.8, { level: 2 });
  placeShowcaseBuilding(buildings, net, mapId, 'house_small', -21.8, 4.6, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'house_small', -22.0, 8.2, { level: 2 });
  placeShowcaseBuilding(buildings, net, mapId, 'suburban_home', -18.2, 9.2, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'school', -17.6, -2.5, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'playground', -21.8, 1.2, { level: 1 });

  // Waterfront & East Commercial District
  placeShowcaseBuilding(buildings, net, mapId, 'commercial_block', 14.5, -1.6, { level: 2 });
  placeShowcaseBuilding(buildings, net, mapId, 'restaurant', 14.4, 2.2, { level: 2 });
  placeShowcaseBuilding(buildings, net, mapId, 'shop_small', 18.0, -1.8, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'waterfront_plaza', 1.2, 12.2, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'waterfront_plaza', -5.4, 14.2, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'stadium', 10.5, 13.2, { level: 1 });

  // North-East Industrial Logistics & Rail Terminal
  placeShowcaseBuilding(buildings, net, mapId, 'rail_station', 17.5, -6.4, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'logistics_hub', 15.8, -11.4, { level: 2 });
  placeShowcaseBuilding(buildings, net, mapId, 'warehouse', 24.4, -7.2, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'factory_small', 24.2, -13.0, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'solar_farm', -12.0, -20.8, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'wind_turbine', -17.2, -19.6, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'wind_turbine', -20.6, -18.2, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'trees', -14.8, 9.2, { level: 1 });
  placeShowcaseBuilding(buildings, net, mapId, 'trees', 12.2, -18.6, { level: 1 });

  const plots = generateUrbanPlots(net, [], buildings, mapId, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  cachedShowcase = { roadNetwork: net, buildings, plots };
  return cachedShowcase;
}

/**
 * Generates a freeform starter city for Scenario mode by migrating the authored layout
 * onto continuous spline roads and individual building footprints.
 */
export function createFreeformScenarioCity(
  scenarioId: string,
  mapId: MapId,
  unlockedSectors: number[]
): FreeformCityBundle {
  const legacy = createScenarioStarterCity(scenarioId, mapId);
  return migrateLegacyEntitiesToFreeform(legacy, {}, mapId, unlockedSectors);
}
