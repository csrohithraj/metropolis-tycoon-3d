import { BUILDING_CATALOG } from '../data/buildings';
import { PlacedEntity, TrafficMetrics } from '../types/game';
import { cellKey, gridDistance, isRoadEntity } from './grid';

export interface RoadNode {
  key: string;
  gx: number;
  gz: number;
  capacity: number;
  speed: number;
  tier: number;
  isOneWay: boolean;
  rotation: number;
  neighbors: string[];
}

export interface RoadGraph {
  nodes: Map<string, RoadNode>;
  keys: string[];
}

export function buildRoadGraph(entities: PlacedEntity[]): RoadGraph {
  const nodes = new Map<string, RoadNode>();

  for (const e of entities) {
    if (!isRoadEntity(e)) continue;
    const def = BUILDING_CATALOG[e.type];
    const key = cellKey(e.gx, e.gz);
    nodes.set(key, {
      key,
      gx: e.gx,
      gz: e.gz,
      capacity: def.roadCapacity ?? 18,
      speed: def.roadSpeed ?? 1.0,
      tier: def.roadTier ?? 2,
      isOneWay: Boolean(def.isOneWay),
      rotation: e.rotation,
      neighbors: [],
    });
  }

  const dirs: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (const node of nodes.values()) {
    for (const [dx, dz] of dirs) {
      const nKey = cellKey(node.gx + dx, node.gz + dz);
      if (nodes.has(nKey)) {
        node.neighbors.push(nKey);
      }
    }
  }

  return { nodes, keys: Array.from(nodes.keys()) };
}

/**
 * Shortest-path BFS on the connected road graph.
 * Returns array of [gx, gz] tiles from startKey to endKey, or null if disconnected.
 */
export function findRoadPath(
  graph: RoadGraph,
  startKey: string,
  endKey: string,
  maxVisited = 220
): Array<[number, number]> | null {
  if (!graph.nodes.has(startKey) || !graph.nodes.has(endKey)) return null;
  if (startKey === endKey) {
    const n = graph.nodes.get(startKey)!;
    return [[n.gx, n.gz]];
  }

  const queue: string[] = [startKey];
  const prev = new Map<string, string | null>();
  prev.set(startKey, null);
  let head = 0;

  while (head < queue.length && head < maxVisited) {
    const cur = queue[head++];
    if (cur === endKey) break;
    const node = graph.nodes.get(cur);
    if (!node) continue;
    for (const next of node.neighbors) {
      if (!prev.has(next)) {
        prev.set(next, cur);
        queue.push(next);
      }
    }
  }

  if (!prev.has(endKey)) return null;

  const path: Array<[number, number]> = [];
  let cursor: string | null = endKey;
  while (cursor) {
    const n = graph.nodes.get(cursor)!;
    path.push([n.gx, n.gz]);
    cursor = prev.get(cursor) ?? null;
  }
  path.reverse();
  return path;
}

export function findNearestRoadKey(
  gx: number,
  gz: number,
  graph: RoadGraph
): string | null {
  const dirs = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ];
  for (const [dx, dz] of dirs) {
    const k = cellKey(gx + dx, gz + dz);
    if (graph.nodes.has(k)) return k;
  }
  return null;
}

export function computeTrafficMetrics(
  entities: PlacedEntity[],
  population: number,
  unlockedResearch: string[],
  weatherSpeedMult: number
): TrafficMetrics {
  const graph = buildRoadGraph(entities);
  const roadCount = graph.keys.length;

  let busStops = 0;
  let busDepots = 0;
  let metroStations = 0;
  let railStations = 0;
  let homesCount = 0;
  let transitCoveredHomes = 0;

  const transitNodes: PlacedEntity[] = [];
  const residentialNodes: PlacedEntity[] = [];
  const activeTripGenerators: Array<{ gx: number; gz: number; weight: number }> = [];

  for (const e of entities) {
    const def = BUILDING_CATALOG[e.type];
    if (def.serviceType === 'transit_bus') {
      if (e.type === 'bus_depot') busDepots += 1;
      else busStops += 1;
      transitNodes.push(e);
    } else if (def.serviceType === 'transit_metro') {
      metroStations += 1;
      transitNodes.push(e);
    } else if (def.serviceType === 'transit_rail') {
      railStations += 1;
      transitNodes.push(e);
    }

    if (def.category === 'residential') {
      homesCount += 1;
      residentialNodes.push(e);
      activeTripGenerators.push({ gx: e.gx, gz: e.gz, weight: Math.max(1, def.housing * e.level * 0.25) });
    } else if (def.category === 'commercial' || def.category === 'industrial') {
      activeTripGenerators.push({ gx: e.gx, gz: e.gz, weight: Math.max(1, def.jobs * e.level * 0.32) });
    }
  }

  for (const home of residentialNodes) {
    const covered = transitNodes.some(
      (t) => gridDistance(home.gx, home.gz, t.gx, t.gz) <= (BUILDING_CATALOG[t.type].effectRadius || 4)
    );
    if (covered) transitCoveredHomes += 1;
  }

  const transitCoverage =
    homesCount > 0 ? Math.round((transitCoveredHomes / homesCount) * 100) : transitNodes.length > 0 ? 100 : 0;

  const researchCapBoost =
    1 +
    (unlockedResearch.includes('brt_corridors') ? 0.2 : 0) +
    (unlockedResearch.includes('smart_traffic') ? 0.25 : 0);

  // Transit meaningfully lowers road congestion
  const transitRelief = Math.max(0.52, 1 - (transitCoverage / 100) * 0.36 - metroStations * 0.04 - railStations * 0.03);

  const roadCongestion: Record<string, number> = {};
  let totalLoadScore = 0;
  let congestedRoads = 0;

  for (const node of graph.nodes.values()) {
    let localLoad = 0;
    for (const gen of activeTripGenerators) {
      const dist = gridDistance(node.gx, node.gz, gen.gx, gen.gz);
      if (dist <= 6) {
        localLoad += gen.weight * (1 - dist / 7);
      }
    }
    // Intersections carry extra turning load
    if (node.neighbors.length >= 3) localLoad *= 1.16;

    const effectiveCap = node.capacity * researchCapBoost * weatherSpeedMult;
    const ratio = Math.min(1, (localLoad * transitRelief) / Math.max(4, effectiveCap));
    roadCongestion[node.key] = Number(ratio.toFixed(2));
    totalLoadScore += ratio;
    if (ratio >= 0.72) congestedRoads += 1;
  }

  const avgLoad = roadCount > 0 ? totalLoadScore / roadCount : 0;
  const avgFlow = roadCount > 0 ? Math.round(Math.max(15, Math.min(100, (1 - avgLoad * 0.85) * 100))) : 100;

  const activeVehicles =
    roadCount >= 2 ? Math.min(64, Math.max(3, Math.round(roadCount * 0.35 + population * 0.06))) : 0;

  return {
    avgFlow,
    congestedRoads,
    transitCoverage,
    activeVehicles,
    busRoutes: Math.min(busDepots * 2 + Math.floor(busStops / 2), busStops),
    metroStations,
    railStations,
    roadCongestion,
  };
}
