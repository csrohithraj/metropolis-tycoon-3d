import { WORLD_HALF } from '../data/constants';
import { computeRoadDimensions, getRoadProfile } from '../data/roadProfiles';
import { BuildingTypeId, MapId } from '../types/game';
import {
  RoadNetwork,
  RoadNode,
  RoadSegment,
  RoadValidationResult,
  SnapResult,
  Vec2,
} from '../types/construction';
import { getSectorIndex, sampleTerrainWorld, WATER_LEVEL } from '../systems/terrain';
import { getActiveTerrainField, getActiveWaterLevel } from '../terrain/heightfield';
import {
  closestPointOnPolyline,
  dist2,
  sampleRoadCurve,
  snapAngleFromStart,
  splitQuadBezier,
} from './geometryMath';

export const NODE_SNAP_RADIUS = 1.65;
export const SEGMENT_SNAP_RADIUS = 1.35;
export const MIN_ROAD_LENGTH = 2.0;
export const MAX_ROAD_LENGTH = 60.0;
export const MAX_ROAD_SLOPE = 0.72; // max height delta per world unit

let idSeq = 1;
export function nextRoadId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${(idSeq++).toString(36)}`;
}

export function createEmptyRoadNetwork(): RoadNetwork {
  return { nodes: {}, segments: {} };
}

export function getTerrainRoadY(x: number, z: number, mapId: MapId): number {
  const s = sampleTerrainWorld(x, z, mapId);
  const wl = getActiveWaterLevel();
  if (s.isWater) return wl + 0.44;
  return Math.max(0.03, s.height);
}

export function isPointInUnlockedSector(x: number, z: number, unlockedSectors: number[]): boolean {
  const field = getActiveTerrainField();
  const half = field ? field.playableHalf : WORLD_HALF;
  if (Math.abs(x) > half || Math.abs(z) > half) return false;
  // Map any world size (96/128/160) uniformly onto the 3x3 expansion sector grid
  const gx = Math.max(0, Math.min(47, Math.floor(((x + half) / (half * 2)) * 48)));
  const gz = Math.max(0, Math.min(47, Math.floor(((z + half) / (half * 2)) * 48)));
  return unlockedSectors.includes(getSectorIndex(gx, gz));
}

export function findSnapPoint(
  raw: Vec2,
  network: RoadNetwork,
  options?: {
    startPoint?: Vec2 | null;
    snapToAngles?: boolean;
    snapToGrid?: boolean;
    ignoreSegmentId?: string;
  }
): SnapResult {
  // 1. Snap directly to existing road nodes (highest priority)
  let bestNode: RoadNode | null = null;
  let bestNodeDist = NODE_SNAP_RADIUS;
  for (const node of Object.values(network.nodes)) {
    const d = dist2(raw, node);
    if (d < bestNodeDist) {
      bestNodeDist = d;
      bestNode = node;
    }
  }
  if (bestNode) {
    return {
      point: { x: bestNode.x, z: bestNode.z },
      kind: 'node',
      nodeId: bestNode.id,
    };
  }

  // 2. Snap to interior of existing road segments (creates clean T-junction on commit)
  let bestSeg: RoadSegment | null = null;
  let bestSegDist = SEGMENT_SNAP_RADIUS;
  let bestSegPt: Vec2 = raw;
  let bestSegT = 0.5;
  for (const seg of Object.values(network.segments)) {
    if (seg.id === options?.ignoreSegmentId) continue;
    const hit = closestPointOnPolyline(raw, seg.samples, seg.arcLengths);
    if (hit.t < 0.08 || hit.t > 0.92) continue;
    if (hit.dist < bestSegDist) {
      bestSegDist = hit.dist;
      bestSeg = seg;
      bestSegPt = hit.point;
      bestSegT = hit.t;
    }
  }
  if (bestSeg) {
    return {
      point: bestSegPt,
      kind: 'segment',
      segmentId: bestSeg.id,
      segmentT: bestSegT,
    };
  }

  // 3. Optional 15° angle snap from drag start
  if (options?.startPoint && options.snapToAngles) {
    const snapped = snapAngleFromStart(options.startPoint, raw, 15);
    return {
      point: snapped,
      kind: 'angle',
      angleRad: Math.atan2(snapped.z - options.startPoint.z, snapped.x - options.startPoint.x),
    };
  }

  // 4. Optional soft world grid snap (1-unit increments)
  if (options?.snapToGrid) {
    return {
      point: { x: Math.round(raw.x), z: Math.round(raw.z) },
      kind: 'grid',
    };
  }

  return { point: raw, kind: 'none' };
}

function buildSegmentGeometryData(
  nodeA: RoadNode,
  nodeB: RoadNode,
  controlPoint: Vec2 | null,
  type: BuildingTypeId,
  widthScale: number,
  laneOverride: number | null,
  mapId: MapId,
  builtDay: number,
  elevationHeight = 0,
  id?: string
): RoadSegment {
  const dims = computeRoadDimensions(type, widthScale, laneOverride);
  const p0 = { x: nodeA.x, z: nodeA.z };
  const p2 = { x: nodeB.x, z: nodeB.z };

  // Detect water crossings for smooth bridge decks against active water level
  const wl = getActiveWaterLevel();
  const sampledRaw = sampleRoadCurve(p0, controlPoint, p2, (x, z) => sampleTerrainWorld(x, z, mapId).height);
  const waterHits = sampledRaw.samples.filter((pt) => pt.y < wl).length;
  const isBridge = waterHits > 0;

  const sampled = sampleRoadCurve(p0, controlPoint, p2, (x, z) => {
    const s = sampleTerrainWorld(x, z, mapId);
    if (isBridge && s.height < wl + 0.44) {
      return wl + 0.44;
    }
    return Math.max(0.03, s.height);
  });

  // Smooth elevation transitions at bridge approaches so ramps look natural.
  if (isBridge && sampled.samples.length > 2) {
    const smoothed = sampled.samples.map((p) => p.y);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < smoothed.length - 1; i++) {
        smoothed[i] = Math.max(smoothed[i], (smoothed[i - 1] + smoothed[i] + smoothed[i + 1]) / 3);
      }
    }
    for (let i = 0; i < sampled.samples.length; i++) {
      sampled.samples[i].y = smoothed[i];
    }
  }

  const terrainHeights = sampled.samples.map((point) => sampleTerrainWorld(point.x, point.z, mapId).height);
  for (let i = 0; i < sampled.samples.length; i++) {
    const fraction = sampled.length > 0 ? sampled.arcLengths[i] / sampled.length : 0;
    sampled.samples[i].y += verticalProfileOffset(
      fraction,
      nodeA.elevationOffset,
      nodeB.elevationOffset,
      elevationHeight
    );
  }

  return {
    id: id ?? nextRoadId('seg'),
    type,
    nodeA: nodeA.id,
    nodeB: nodeB.id,
    controlPoint,
    laneCount: dims.laneCount,
    widthScale,
    totalWidth: dims.totalWidth,
    carriagewayWidth: dims.carriagewayWidth,
    medianWidth: dims.medianWidth,
    sidewalkWidth: dims.sidewalkWidth,
    length: Number(sampled.length.toFixed(2)),
    samples: sampled.samples,
    tangents: sampled.tangents,
    arcLengths: sampled.arcLengths,
    isBridge,
    elevationHeight,
    terrainHeights,
    elevationStart: nodeA.elevationOffset,
    elevationEnd: nodeB.elevationOffset,
    builtDay,
    builtAt: Date.now(),
  };
}

function verticalProfileOffset(fraction: number, start: number, end: number, center: number): number {
  const t = Math.max(0, Math.min(1, fraction));
  return start + (end - start) * t + center * Math.sin(Math.PI * t) ** 2;
}

export function isTunnelSegment(segment: RoadSegment): boolean {
  return segment.elevationHeight < -0.05 || segment.elevationStart < -0.05 || segment.elevationEnd < -0.05;
}

function getSnapElevationOffset(snap: SnapResult, network: RoadNetwork): number {
  if (snap.kind === 'node' && snap.nodeId) {
    return network.nodes[snap.nodeId]?.elevationOffset ?? 0;
  }
  if (snap.kind === 'segment' && snap.segmentId) {
    const segment = network.segments[snap.segmentId];
    if (segment) {
      const t = snap.segmentT ?? 0.5;
      return verticalProfileOffset(
        t,
        segment.elevationStart,
        segment.elevationEnd,
        segment.elevationHeight ?? 0
      );
    }
  }
  return 0;
}

export function validateProposedRoad(
  start: Vec2,
  end: Vec2,
  controlPoint: Vec2 | null,
  type: BuildingTypeId,
  widthScale: number,
  laneOverride: number | null,
  network: RoadNetwork,
  mapId: MapId,
  unlockedSectors: number[],
  money: number,
  unlimitedMoney: boolean,
  elevationHeight = 0
): RoadValidationResult {
  const profile = getRoadProfile(type);
  const snapA = findSnapPoint(start, network);
  const snapB = findSnapPoint(end, network);
  const startElevation = getSnapElevationOffset(snapA, network);
  const endElevation = getSnapElevationOffset(snapB, network);
  const sampled = sampleRoadCurve(start, controlPoint, end, (x, z) => getTerrainRoadY(x, z, mapId));
  const length = sampled.length;
  if (!Number.isFinite(elevationHeight) || Math.abs(elevationHeight) > 6) {
    return {
      valid: false,
      reason: 'Road elevation must be between -6 and +6 units',
      cost: 0,
      length,
      maxSlope: 0,
      isBridge: false,
      splitSegmentIds: [],
    };
  }
  if (elevationHeight > 0 && !profile.supportsElevation) {
    return {
      valid: false,
      reason: `${profile.name} does not support elevated construction`,
      cost: 0,
      length,
      maxSlope: 0,
      isBridge: false,
      splitSegmentIds: [],
    };
  }
  if (elevationHeight < 0 && !profile.supportsTunnel) {
    return {
      valid: false,
      reason: `${profile.name} does not support tunnel construction`,
      cost: 0,
      length,
      maxSlope: 0,
      isBridge: false,
      splitSegmentIds: [],
    };
  }
  for (let i = 0; i < sampled.samples.length; i++) {
    const fraction = sampled.length > 0 ? sampled.arcLengths[i] / sampled.length : 0;
    sampled.samples[i].y += verticalProfileOffset(fraction, startElevation, endElevation, elevationHeight);
  }
  const isBridge = sampled.samples.some((point) => sampleTerrainWorld(point.x, point.z, mapId).isWater);
  const verticalCostMultiplier =
    elevationHeight < -0.05 || startElevation < -0.05 || endElevation < -0.05
      ? 1.65
      : elevationHeight > 0.05 || startElevation > 0.05 || endElevation > 0.05
        ? 1.5
        : 1;
  const costMultiplier = Math.max(isBridge ? 1.4 : 1, verticalCostMultiplier);
  const cost = unlimitedMoney
    ? 0
    : Math.max(profile.costPerUnit, Math.round(length * profile.costPerUnit * costMultiplier));

  if (length < MIN_ROAD_LENGTH) {
    return {
      valid: false,
      reason: `Road too short (min ${MIN_ROAD_LENGTH.toFixed(1)} units)`,
      cost,
      length,
      maxSlope: 0,
      isBridge: false,
      splitSegmentIds: [],
    };
  }
  if (length > MAX_ROAD_LENGTH) {
    return {
      valid: false,
      reason: `Segment too long (max ${MAX_ROAD_LENGTH} units — split into two segments)`,
      cost,
      length,
      maxSlope: 0,
      isBridge: false,
      splitSegmentIds: [],
    };
  }

  let maxSlope = 0;
  for (let i = 0; i < sampled.samples.length; i++) {
    const p = sampled.samples[i];
    if (!isPointInUnlockedSector(p.x, p.z, unlockedSectors)) {
      return {
        valid: false,
        reason: 'Crosses locked sector or world boundary',
        cost,
        length,
        maxSlope,
        isBridge,
        splitSegmentIds: [],
      };
    }
    if (i > 0) {
      const prev = sampled.samples[i - 1];
      const horiz = Math.hypot(p.x - prev.x, p.z - prev.z);
      if (horiz > 0.01) {
        const slope = Math.abs(p.y - prev.y) / horiz;
        if (slope > maxSlope) maxSlope = slope;
      }
    }
  }

  if (elevationHeight < 0 && isBridge) {
    return {
      valid: false,
      reason: 'Tunnels cannot cross water; build a bridge instead',
      cost,
      length,
      maxSlope,
      isBridge,
      splitSegmentIds: [],
    };
  }

  if (maxSlope > MAX_ROAD_SLOPE) {
    return {
      valid: false,
      reason: 'Terrain slope too steep for road construction',
      cost,
      length,
      maxSlope,
      isBridge,
      splitSegmentIds: [],
    };
  }

  // Prevent exact duplicate segment between same two snapped nodes
  if (profile.highwayRampDirection) {
    const highwaySnap = profile.highwayRampDirection === 'merge' ? snapB : snapA;
    if (!snapTouchesHighway(highwaySnap, network)) {
      return {
        valid: false,
        reason:
          profile.highwayRampDirection === 'merge'
            ? 'An on-ramp must end at an existing highway'
            : 'An off-ramp must start at an existing highway',
        cost,
        length,
        maxSlope,
        isBridge,
        splitSegmentIds: [],
      };
    }
  }
  if (snapA.kind === 'node' && snapB.kind === 'node' && snapA.nodeId === snapB.nodeId) {
    return {
      valid: false,
      reason: 'Start and end connect to the same node',
      cost,
      length,
      maxSlope,
      isBridge,
      splitSegmentIds: [],
    };
  }
  if (snapA.kind === 'node' && snapB.kind === 'node') {
    for (const seg of Object.values(network.segments)) {
      const samePair =
        (seg.nodeA === snapA.nodeId && seg.nodeB === snapB.nodeId) ||
        (seg.nodeA === snapB.nodeId && seg.nodeB === snapA.nodeId);
      if (samePair && !controlPoint && !seg.controlPoint) {
        return {
          valid: false,
          reason: 'Road already exists between these junctions',
          cost,
          length,
          maxSlope,
          isBridge,
          splitSegmentIds: [],
        };
      }
    }
  }

  if (!unlimitedMoney && money < cost) {
    return {
      valid: false,
      reason: `Insufficient funds (need $${cost.toLocaleString()})`,
      cost,
      length,
      maxSlope,
      isBridge,
      splitSegmentIds: [],
    };
  }

  // Soft warning if very steep or forming a bridge
  const dims = computeRoadDimensions(type, widthScale, laneOverride);
  let warning: string | undefined;
  if (elevationHeight > 0) warning = `Elevated span (+${elevationHeight.toFixed(1)}u clearance)`;
  else if (elevationHeight < 0) warning = `Road tunnel (${Math.abs(elevationHeight).toFixed(1)}u below terrain)`;
  else if (isBridge) warning = `Auto-bridge deck over water (+${dims.totalWidth.toFixed(1)}u wide)`;
  else if (maxSlope > 0.36) warning = 'Moderate grade — smooth ramps applied';

  const splitSegmentIds: string[] = [];
  void WATER_LEVEL;
  if (snapA.kind === 'segment' && snapA.segmentId) splitSegmentIds.push(snapA.segmentId);
  if (snapB.kind === 'segment' && snapB.segmentId && snapB.segmentId !== snapA.segmentId) {
    splitSegmentIds.push(snapB.segmentId);
  }

  return { valid: true, warning, cost, length, maxSlope, isBridge, splitSegmentIds };
}

function snapTouchesHighway(snap: SnapResult, network: RoadNetwork): boolean {
  if (snap.kind === 'segment' && snap.segmentId) {
    return network.segments[snap.segmentId]?.type === 'road_highway';
  }
  if (snap.kind === 'node' && snap.nodeId) {
    const node = network.nodes[snap.nodeId];
    return Boolean(node?.segmentIds.some((id) => network.segments[id]?.type === 'road_highway'));
  }
  return false;
}

function refreshNodeFlags(network: RoadNetwork): void {
  for (const node of Object.values(network.nodes)) {
    const validSegs = node.segmentIds.filter((sid) => Boolean(network.segments[sid]));
    node.segmentIds = validSegs;
    node.isIntersection = validSegs.length >= 3;
    const hasMajor = validSegs.some((sid) => {
      const seg = network.segments[sid];
      return seg && (seg.laneCount >= 4 || seg.type === 'road_intersection' || seg.type === 'road_avenue' || seg.type === 'road_boulevard');
    });
    node.hasTrafficSignal = validSegs.length >= 3 && hasMajor;
  }
}

function splitSegmentAt(
  network: RoadNetwork,
  segmentId: string,
  t: number,
  mapId: MapId
): RoadNode | null {
  const seg = network.segments[segmentId];
  if (!seg) return null;
  const nodeA = network.nodes[seg.nodeA];
  const nodeB = network.nodes[seg.nodeB];
  if (!nodeA || !nodeB) return null;

  const { leftCp, rightCp, mid } = splitQuadBezier(
    { x: nodeA.x, z: nodeA.z },
    seg.controlPoint,
    { x: nodeB.x, z: nodeB.z },
    t
  );

  const midNode: RoadNode = {
    id: nextRoadId('nd'),
    x: mid.x,
    z: mid.z,
    y: getTerrainRoadY(mid.x, mid.z, mapId) +
      verticalProfileOffset(t, seg.elevationStart, seg.elevationEnd, seg.elevationHeight ?? 0),
    elevationOffset: verticalProfileOffset(t, seg.elevationStart, seg.elevationEnd, seg.elevationHeight ?? 0),
    segmentIds: [],
    isIntersection: true,
    hasTrafficSignal: false,
  };
  network.nodes[midNode.id] = midNode;

  // Remove old segment references
  delete network.segments[segmentId];
  nodeA.segmentIds = nodeA.segmentIds.filter((id) => id !== segmentId);
  nodeB.segmentIds = nodeB.segmentIds.filter((id) => id !== segmentId);

  const segLeft = buildSegmentGeometryData(
    nodeA,
    midNode,
    leftCp,
    seg.type,
    seg.widthScale,
    seg.laneCount,
    mapId,
    seg.builtDay,
    0
  );
  const segRight = buildSegmentGeometryData(
    midNode,
    nodeB,
    rightCp,
    seg.type,
    seg.widthScale,
    seg.laneCount,
    mapId,
    seg.builtDay,
    0
  );

  network.segments[segLeft.id] = segLeft;
  network.segments[segRight.id] = segRight;
  nodeA.segmentIds.push(segLeft.id);
  nodeB.segmentIds.push(segRight.id);
  midNode.segmentIds.push(segLeft.id, segRight.id);
  return midNode;
}

/**
 * Purely returns a new RoadNetwork with the proposed segment added,
 * snapping endpoints to existing nodes and splitting existing segments
 * automatically to form clean T-junctions / 4-way intersections!
 */
export function addRoadSegmentToNetwork(
  source: RoadNetwork,
  startRaw: Vec2,
  endRaw: Vec2,
  controlPoint: Vec2 | null,
  type: BuildingTypeId,
  widthScale: number,
  laneOverride: number | null,
  mapId: MapId,
  builtDay: number,
  elevationHeight = 0
): { network: RoadNetwork; addedSegmentId: string | null } {
  const network: RoadNetwork = {
    nodes: Object.fromEntries(Object.entries(source.nodes).map(([k, v]) => [k, { ...v, segmentIds: [...v.segmentIds] }])),
    segments: Object.fromEntries(Object.entries(source.segments).map(([k, v]) => [k, { ...v }])),
  };

  const snapA = findSnapPoint(startRaw, network);
  const snapB = findSnapPoint(endRaw, network);

  const resolveNode = (snap: SnapResult, fallback: Vec2): RoadNode => {
    if (snap.kind === 'node' && snap.nodeId && network.nodes[snap.nodeId]) {
      return network.nodes[snap.nodeId];
    }
    if (snap.kind === 'segment' && snap.segmentId && typeof snap.segmentT === 'number') {
      // If segment was already split earlier in this call, re-snap to the nearest split piece
      const targetSeg = network.segments[snap.segmentId];
      if (targetSeg) {
        const splitNode = splitSegmentAt(network, snap.segmentId, snap.segmentT, mapId);
        if (splitNode) return splitNode;
      } else {
        const retry = findSnapPoint(snap.point, network);
        if (retry.kind === 'node' && retry.nodeId && network.nodes[retry.nodeId]) {
          return network.nodes[retry.nodeId];
        }
        if (retry.kind === 'segment' && retry.segmentId && typeof retry.segmentT === 'number') {
          const splitNode = splitSegmentAt(network, retry.segmentId, retry.segmentT, mapId);
          if (splitNode) return splitNode;
        }
      }
    }
    const p = snap.kind === 'none' ? fallback : snap.point;
    const node: RoadNode = {
      id: nextRoadId('nd'),
      x: p.x,
      z: p.z,
      y: getTerrainRoadY(p.x, p.z, mapId),
      elevationOffset: 0,
      segmentIds: [],
      isIntersection: false,
      hasTrafficSignal: false,
    };
    network.nodes[node.id] = node;
    return node;
  };

  const nodeA = resolveNode(snapA, startRaw);
  const nodeB = resolveNode(snapB, endRaw);

  if (nodeA.id === nodeB.id) {
    return { network: source, addedSegmentId: null };
  }

  const seg = buildSegmentGeometryData(
    nodeA,
    nodeB,
    controlPoint,
    type,
    widthScale,
    laneOverride,
    mapId,
    builtDay,
    elevationHeight
  );
  network.segments[seg.id] = seg;
  nodeA.segmentIds.push(seg.id);
  nodeB.segmentIds.push(seg.id);
  refreshNodeFlags(network);

  return { network, addedSegmentId: seg.id };
}

export function updateRoadSegmentInNetwork(
  source: RoadNetwork,
  segmentId: string,
  patch: { type?: BuildingTypeId; widthScale?: number; laneCount?: number },
  mapId: MapId
): RoadNetwork {
  const existing = source.segments[segmentId];
  if (!existing) return source;
  const nodeA = source.nodes[existing.nodeA];
  const nodeB = source.nodes[existing.nodeB];
  if (!nodeA || !nodeB) return source;

  const network: RoadNetwork = {
    nodes: Object.fromEntries(Object.entries(source.nodes).map(([k, v]) => [k, { ...v, segmentIds: [...v.segmentIds] }])),
    segments: Object.fromEntries(Object.entries(source.segments).map(([k, v]) => [k, { ...v }])),
  };

  const updated = buildSegmentGeometryData(
    network.nodes[nodeA.id],
    network.nodes[nodeB.id],
    existing.controlPoint,
    patch.type ?? existing.type,
    patch.widthScale ?? existing.widthScale,
    patch.laneCount ?? existing.laneCount,
    mapId,
    existing.builtDay,
    existing.elevationHeight,
    existing.id
  );
  network.segments[segmentId] = updated;
  refreshNodeFlags(network);
  return network;
}

export function removeRoadSegmentFromNetwork(source: RoadNetwork, segmentId: string): RoadNetwork {
  const target = source.segments[segmentId];
  if (!target) return source;

  const network: RoadNetwork = {
    nodes: Object.fromEntries(Object.entries(source.nodes).map(([k, v]) => [k, { ...v, segmentIds: [...v.segmentIds] }])),
    segments: Object.fromEntries(Object.entries(source.segments).map(([k, v]) => [k, { ...v }])),
  };

  delete network.segments[segmentId];
  for (const nid of [target.nodeA, target.nodeB]) {
    const node = network.nodes[nid];
    if (!node) continue;
    node.segmentIds = node.segmentIds.filter((id) => id !== segmentId);
    if (node.segmentIds.length === 0) {
      delete network.nodes[nid];
    }
  }
  refreshNodeFlags(network);
  return network;
}

export function findClosestRoadSegment(
  pt: Vec2,
  network: RoadNetwork,
  maxDist = 2.6
): { segment: RoadSegment; dist: number; t: number; point: Vec2 } | null {
  let best: { segment: RoadSegment; dist: number; t: number; point: Vec2 } | null = null;
  for (const seg of Object.values(network.segments)) {
    const hit = closestPointOnPolyline(pt, seg.samples, seg.arcLengths);
    const pad = seg.totalWidth * 0.5;
    if (hit.dist <= Math.max(maxDist, pad + 0.6)) {
      if (!best || hit.dist < best.dist) {
        best = { segment: seg, dist: hit.dist, t: hit.t, point: hit.point };
      }
    }
  }
  return best;
}

/**
 * Rebuild sample caches for loaded/migrated road networks.
 */
export function recomputeRoadNetworkGeometry(source: RoadNetwork, mapId: MapId): RoadNetwork {
  const nodes: Record<string, RoadNode> = {};
  for (const n of Object.values(source.nodes)) {
    nodes[n.id] = {
      ...n,
      y: getTerrainRoadY(n.x, n.z, mapId) + n.elevationOffset,
      segmentIds: [],
    };
  }
  const segments: Record<string, RoadSegment> = {};
  for (const s of Object.values(source.segments)) {
    const a = nodes[s.nodeA];
    const b = nodes[s.nodeB];
    if (!a || !b) continue;
    const rebuilt = buildSegmentGeometryData(
      a,
      b,
      s.controlPoint,
      s.type,
      s.widthScale ?? 1,
      s.laneCount ?? null,
      mapId,
      s.builtDay ?? 1,
      s.elevationHeight ?? 0,
      s.id
    );
    segments[rebuilt.id] = rebuilt;
    a.segmentIds.push(rebuilt.id);
    b.segmentIds.push(rebuilt.id);
  }
  const net: RoadNetwork = { nodes, segments };
  refreshNodeFlags(net);
  return net;
}

/**
 * BFS pathfinding along continuous RoadNetwork returning ordered segment traversals.
 */
export interface SegmentTraversal {
  segmentId: string;
  forward: boolean; // true = nodeA -> nodeB, false = nodeB -> nodeA
}

export function findSplineRoadPath(
  network: RoadNetwork,
  startNodeId: string,
  endNodeId: string,
  maxVisited = Number.POSITIVE_INFINITY
): SegmentTraversal[] | null {
  if (!network.nodes[startNodeId] || !network.nodes[endNodeId] || startNodeId === endNodeId) {
    return null;
  }

  const queue: string[] = [startNodeId];
  const prev = new Map<string, { from: string; segId: string; forward: boolean } | null>();
  prev.set(startNodeId, null);
  let head = 0;

  while (head < queue.length && head < maxVisited) {
    const curId = queue[head++];
    if (curId === endNodeId) break;
    const node = network.nodes[curId];
    if (!node) continue;
    for (const sid of node.segmentIds) {
      const seg = network.segments[sid];
      if (!seg) continue;
      const profile = getRoadProfile(seg.type);
      if (seg.type === 'rail_track' || profile.isPedestrian) continue;
      const isForward = seg.nodeA === curId;
      // Respect one-way direction!
      if (profile.isOneWay && !isForward) continue;
      const nextId = isForward ? seg.nodeB : seg.nodeA;
      if (!prev.has(nextId)) {
        prev.set(nextId, { from: curId, segId: sid, forward: isForward });
        queue.push(nextId);
      }
    }
  }

  if (!prev.has(endNodeId)) return null;
  const route: SegmentTraversal[] = [];
  let cursor = endNodeId;
  while (cursor !== startNodeId) {
    const step = prev.get(cursor);
    if (!step) break;
    route.push({ segmentId: step.segId, forward: step.forward });
    cursor = step.from;
  }
  route.reverse();
  return route;
}
