import * as THREE from 'three';
import { getRoadProfile } from '../data/roadProfiles';
import { RoadNetwork, RoadNode, RoadSegment, Vec2, Vec3 } from '../types/construction';
import { normalize2, perpRight } from './geometryMath';

export interface RoadSegmentGeometries {
  asphaltGeo: THREE.BufferGeometry;
  sidewalkGeo: THREE.BufferGeometry;
  curbGeo: THREE.BufferGeometry;
  medianGeo: THREE.BufferGeometry | null;
  markingGeo: THREE.BufferGeometry | null;
  centerYellowGeo: THREE.BufferGeometry | null;
  bridgeDeckGeo: THREE.BufferGeometry | null;
  bridgeGuardrailGeo: THREE.BufferGeometry | null;
  lamps: THREE.Matrix4[];
  medianTrees: THREE.Matrix4[];
  bridgePiers: THREE.Matrix4[];
  tunnelPortals: THREE.Matrix4[];
  crosswalkMatrices: THREE.Matrix4[];
  stopLineMatrices: THREE.Matrix4[];
  oneWayArrows: THREE.Matrix4[];
}

export interface JunctionGeometries {
  asphaltGeo: THREE.BufferGeometry;
  sidewalkGeo: THREE.BufferGeometry;
  signalPositions: Array<{ pos: Vec3; rotY: number }>;
}

/**
 * Compute how far a road segment pulls back from a shared endpoint node
 * so ribbons join cleanly with the intersection hub without z-fighting.
 */
export function getNodeTrimDistance(node: RoadNode, network: RoadNetwork): number {
  if (node.segmentIds.length <= 1) return 0;
  let maxHalfRoad = 0;
  for (const sid of node.segmentIds) {
    const seg = network.segments[sid];
    if (seg) {
      maxHalfRoad = Math.max(maxHalfRoad, (seg.carriagewayWidth + seg.medianWidth) * 0.5);
    }
  }
  if (node.segmentIds.length === 2) {
    return maxHalfRoad * 0.42;
  }
  return maxHalfRoad * 0.85;
}

/**
 * Append a properly wound quad whose front-face normal points +Y (for horizontal ribbons)
 * or outward from the ribbon cross-section (for vertical curbs/skirts).
 *
 * p0 = left-A, p1 = right-A, p2 = left-B, p3 = right-B
 * Cross(p1 - p0, p2 - p0): right (+Z) x forward (+X) = +Y (UPWARD in Three.js RHS!)
 */
function appendQuad(
  positions: number[],
  normals: number[],
  uvs: number[],
  indices: number[],
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  u0 = 0,
  v0 = 0,
  u1 = 1,
  v1 = 1
): void {
  const base = positions.length / 3;
  positions.push(
    p0.x, p0.y, p0.z,
    p1.x, p1.y, p1.z,
    p2.x, p2.y, p2.z,
    p3.x, p3.y, p3.z
  );
  normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
  uvs.push(u0, v0, u1, v0, u0, v1, u1, v1);
  // Upward-facing CCW winding!
  indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
}

function makeRibbonGeometry(
  positions: number[],
  normals: number[],
  uvs: number[],
  indices: number[]
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function trimSamples(
  seg: RoadSegment,
  trimStart: number,
  trimEnd: number
): { pts: Vec3[]; tans: Vec2[]; arcs: number[]; groundHeights: number[] } {
  const total = seg.length;
  if (total <= 0.1 || trimStart + trimEnd >= total * 0.68) {
    return {
      pts: seg.samples,
      tans: seg.tangents,
      arcs: seg.arcLengths,
      groundHeights: seg.terrainHeights.length === seg.samples.length
        ? seg.terrainHeights
        : seg.samples.map((point) => point.y),
    };
  }
  const sMin = trimStart;
  const sMax = total - trimEnd;

  const sampleAtArc = (target: number): { pt: Vec3; tan: Vec2; groundHeight: number } => {
    let i = 0;
    while (i < seg.arcLengths.length - 2 && seg.arcLengths[i + 1] < target) i++;
    const span = seg.arcLengths[i + 1] - seg.arcLengths[i] || 1;
    const u = Math.max(0, Math.min(1, (target - seg.arcLengths[i]) / span));
    const a = seg.samples[i];
    const b = seg.samples[i + 1];
    const ta = seg.tangents[i];
    const tb = seg.tangents[i + 1];
    const groundA = seg.terrainHeights[i] ?? a.y;
    const groundB = seg.terrainHeights[i + 1] ?? b.y;
    return {
      pt: { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u },
      tan: normalize2({ x: ta.x + (tb.x - ta.x) * u, z: ta.z + (tb.z - ta.z) * u }),
      groundHeight: groundA + (groundB - groundA) * u,
    };
  };

  const pts: Vec3[] = [];
  const tans: Vec2[] = [];
  const arcs: number[] = [];
  const groundHeights: number[] = [];

  const first = sampleAtArc(sMin);
  pts.push(first.pt);
  tans.push(first.tan);
  arcs.push(sMin);
  groundHeights.push(first.groundHeight);

  for (let i = 0; i < seg.samples.length; i++) {
    const a = seg.arcLengths[i];
    if (a > sMin + 0.05 && a < sMax - 0.05) {
      pts.push(seg.samples[i]);
      tans.push(seg.tangents[i]);
      arcs.push(a);
      groundHeights.push(seg.terrainHeights[i] ?? seg.samples[i].y);
    }
  }

  const last = sampleAtArc(sMax);
  pts.push(last.pt);
  tans.push(last.tan);
  arcs.push(sMax);
  groundHeights.push(last.groundHeight);

  return { pts, tans, arcs, groundHeights };
}

/**
 * Generates smooth, upward-wound continuous ribbon BufferGeometries for a road segment
 * along with instanced prop matrices (streetlights, median trees, bridge piers,
 * crosswalks, stop bars, and one-way direction chevrons).
 */
export function buildRoadSegmentGeometries(
  seg: RoadSegment,
  network: RoadNetwork
): RoadSegmentGeometries {
  const profile = getRoadProfile(seg.type);
  const nodeA = network.nodes[seg.nodeA];
  const nodeB = network.nodes[seg.nodeB];
  const trimA = nodeA ? getNodeTrimDistance(nodeA, network) : 0;
  const trimB = nodeB ? getNodeTrimDistance(nodeB, network) : 0;
  const { pts, tans, arcs, groundHeights } = trimSamples(seg, trimA, trimB);

  const halfRoad = (seg.carriagewayWidth + seg.medianWidth) * 0.5;
  const halfTotal = seg.totalWidth * 0.5;
  const yAsph = 0.085;
  const ySide = 0.085 + profile.curbHeight;
  const yMark = 0.106;
  const yMed = 0.085 + profile.curbHeight * 0.95;

  const asphP: number[] = [], asphN: number[] = [], asphU: number[] = [], asphI: number[] = [];
  const sideP: number[] = [], sideN: number[] = [], sideU: number[] = [], sideI: number[] = [];
  const curbP: number[] = [], curbN: number[] = [], curbU: number[] = [], curbI: number[] = [];
  const medP: number[] = [], medN: number[] = [], medU: number[] = [], medI: number[] = [];
  const markP: number[] = [], markN: number[] = [], markU: number[] = [], markI: number[] = [];
  const yelP: number[] = [], yelN: number[] = [], yelU: number[] = [], yelI: number[] = [];
  const brP: number[] = [], brN: number[] = [], brU: number[] = [], brI: number[] = [];
  const railP: number[] = [], railN: number[] = [], railU: number[] = [], railI: number[] = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const na = perpRight(tans[i]);
    const nb = perpRight(tans[i + 1]);
    const v0 = arcs[i] * 0.35;
    const v1 = arcs[i + 1] * 0.35;

    // Continuous asphalt carriageway / walkway / rail bed
    appendQuad(
      asphP, asphN, asphU, asphI,
      { x: a.x - na.x * halfRoad, y: a.y + yAsph, z: a.z - na.z * halfRoad },
      { x: a.x + na.x * halfRoad, y: a.y + yAsph, z: a.z + na.z * halfRoad },
      { x: b.x - nb.x * halfRoad, y: b.y + yAsph, z: b.z - nb.z * halfRoad },
      { x: b.x + nb.x * halfRoad, y: b.y + yAsph, z: b.z + nb.z * halfRoad },
      0, v0, 1, v1
    );

    // Left sidewalk & curb vertical face (faces inward toward road)
    appendQuad(
      sideP, sideN, sideU, sideI,
      { x: a.x - na.x * halfTotal, y: a.y + ySide, z: a.z - na.z * halfTotal },
      { x: a.x - na.x * halfRoad, y: a.y + ySide, z: a.z - na.z * halfRoad },
      { x: b.x - nb.x * halfTotal, y: b.y + ySide, z: b.z - nb.z * halfTotal },
      { x: b.x - nb.x * halfRoad, y: b.y + ySide, z: b.z - nb.z * halfRoad },
      0, v0, 1, v1
    );
    appendQuad(
      curbP, curbN, curbU, curbI,
      { x: a.x - na.x * halfRoad, y: a.y + ySide, z: a.z - na.z * halfRoad },
      { x: a.x - na.x * halfRoad, y: a.y + yAsph, z: a.z - na.z * halfRoad },
      { x: b.x - nb.x * halfRoad, y: b.y + ySide, z: b.z - nb.z * halfRoad },
      { x: b.x - nb.x * halfRoad, y: b.y + yAsph, z: b.z - nb.z * halfRoad }
    );

    // Right sidewalk & curb vertical face (faces inward toward road)
    appendQuad(
      sideP, sideN, sideU, sideI,
      { x: a.x + na.x * halfRoad, y: a.y + ySide, z: a.z + na.z * halfRoad },
      { x: a.x + na.x * halfTotal, y: a.y + ySide, z: a.z + na.z * halfTotal },
      { x: b.x + nb.x * halfRoad, y: b.y + ySide, z: b.z + nb.z * halfRoad },
      { x: b.x + nb.x * halfTotal, y: b.y + ySide, z: b.z + nb.z * halfTotal },
      0, v0, 1, v1
    );
    appendQuad(
      curbP, curbN, curbU, curbI,
      { x: a.x + na.x * halfRoad, y: a.y + yAsph, z: a.z + na.z * halfRoad },
      { x: a.x + na.x * halfRoad, y: a.y + ySide, z: a.z + na.z * halfRoad },
      { x: b.x + nb.x * halfRoad, y: b.y + yAsph, z: b.z + nb.z * halfRoad },
      { x: b.x + nb.x * halfRoad, y: b.y + ySide, z: b.z + nb.z * halfRoad }
    );

    // Outer sidewalk skirts (prevent floating edges on hills)
    const skirtDrop = 0.28;
    appendQuad(
      curbP, curbN, curbU, curbI,
      { x: a.x - na.x * halfTotal, y: a.y - skirtDrop, z: a.z - na.z * halfTotal },
      { x: a.x - na.x * halfTotal, y: a.y + ySide, z: a.z - na.z * halfTotal },
      { x: b.x - nb.x * halfTotal, y: b.y - skirtDrop, z: b.z - nb.z * halfTotal },
      { x: b.x - nb.x * halfTotal, y: b.y + ySide, z: b.z - nb.z * halfTotal }
    );
    appendQuad(
      curbP, curbN, curbU, curbI,
      { x: a.x + na.x * halfTotal, y: a.y + ySide, z: a.z + na.z * halfTotal },
      { x: a.x + na.x * halfTotal, y: a.y - skirtDrop, z: a.z + na.z * halfTotal },
      { x: b.x + nb.x * halfTotal, y: b.y + ySide, z: b.z + nb.z * halfTotal },
      { x: b.x + nb.x * halfTotal, y: b.y - skirtDrop, z: b.z + nb.z * halfTotal }
    );

    // Subtle raised median strip for avenues, boulevards, highways
    if (seg.medianWidth > 0.08) {
      const hm = seg.medianWidth * 0.5;
      appendQuad(
        medP, medN, medU, medI,
        { x: a.x - na.x * hm, y: a.y + yMed, z: a.z - na.z * hm },
        { x: a.x + na.x * hm, y: a.y + yMed, z: a.z + na.z * hm },
        { x: b.x - nb.x * hm, y: b.y + yMed, z: b.z - nb.z * hm },
        { x: b.x + nb.x * hm, y: b.y + yMed, z: b.z + nb.z * hm }
      );
    }

    // Bridge concrete under-deck slab + side guardrails / parapets
    if (seg.isBridge) {
      const bHalf = halfTotal + 0.14;
      appendQuad(
        brP, brN, brU, brI,
        { x: a.x - na.x * bHalf, y: a.y - 0.1, z: a.z - na.z * bHalf },
        { x: a.x + na.x * bHalf, y: a.y - 0.1, z: a.z + na.z * bHalf },
        { x: b.x - nb.x * bHalf, y: b.y - 0.1, z: b.z - nb.z * bHalf },
        { x: b.x + nb.x * bHalf, y: b.y - 0.1, z: b.z + nb.z * bHalf }
      );
      const railH = ySide + 0.34;
      const rw = 0.12;
      for (const side of [-1, 1]) {
        const inner = halfTotal;
        const outer = halfTotal + rw;
        const off1 = side === -1 ? -outer : inner;
        const off2 = side === -1 ? -inner : outer;
        appendQuad(
          railP, railN, railU, railI,
          { x: a.x + na.x * off1, y: a.y + railH, z: a.z + na.z * off1 },
          { x: a.x + na.x * off2, y: a.y + railH, z: a.z + na.z * off2 },
          { x: b.x + nb.x * off1, y: b.y + railH, z: b.z + nb.z * off1 },
          { x: b.x + nb.x * off2, y: b.y + railH, z: b.z + nb.z * off2 }
        );
        // Inner vertical wall
        const inOff = side * inner;
        if (side === -1) {
          appendQuad(
            railP, railN, railU, railI,
            { x: a.x + na.x * inOff, y: a.y + railH, z: a.z + na.z * inOff },
            { x: a.x + na.x * inOff, y: a.y + ySide, z: a.z + na.z * inOff },
            { x: b.x + nb.x * inOff, y: b.y + railH, z: b.z + nb.z * inOff },
            { x: b.x + nb.x * inOff, y: b.y + ySide, z: b.z + nb.z * inOff }
          );
        } else {
          appendQuad(
            railP, railN, railU, railI,
            { x: a.x + na.x * inOff, y: a.y + ySide, z: a.z + na.z * inOff },
            { x: a.x + na.x * inOff, y: a.y + railH, z: a.z + na.z * inOff },
            { x: b.x + nb.x * inOff, y: b.y + ySide, z: b.z + nb.z * inOff },
            { x: b.x + nb.x * inOff, y: b.y + railH, z: b.z + nb.z * inOff }
          );
        }
      }
    }

    // Center & multi-lane markings + crisp white shoulder edge stripes
    if (!profile.isPedestrian && seg.type !== 'rail_track') {
      const segArcMid = (arcs[i] + arcs[i + 1]) * 0.5;
      const isDashOn = Math.floor(segArcMid / 1.25) % 2 === 0;
      const markHalfW = 0.036;

      // Subtle white edge lines near both curbs
      const edgeOff = halfRoad - 0.09;
      for (const side of [-1, 1]) {
        const eo = side * edgeOff;
        appendQuad(
          markP, markN, markU, markI,
          { x: a.x + na.x * (eo - 0.022), y: a.y + yMark, z: a.z + na.z * (eo - 0.022) },
          { x: a.x + na.x * (eo + 0.022), y: a.y + yMark, z: a.z + na.z * (eo + 0.022) },
          { x: b.x + nb.x * (eo - 0.022), y: b.y + yMark, z: b.z + nb.z * (eo - 0.022) },
          { x: b.x + nb.x * (eo + 0.022), y: b.y + yMark, z: b.z + nb.z * (eo + 0.022) }
        );
      }

      // Centerline (double yellow or dashed yellow for 2-lane without median)
      if (seg.medianWidth <= 0.08 && !profile.isOneWay && seg.laneCount >= 2) {
        if (profile.hasCenterDoubleYellow) {
          for (const offset of [-0.068, 0.068]) {
            appendQuad(
              yelP, yelN, yelU, yelI,
              { x: a.x + na.x * (offset - markHalfW), y: a.y + yMark, z: a.z + na.z * (offset - markHalfW) },
              { x: a.x + na.x * (offset + markHalfW), y: a.y + yMark, z: a.z + na.z * (offset + markHalfW) },
              { x: b.x + nb.x * (offset - markHalfW), y: b.y + yMark, z: b.z + nb.z * (offset - markHalfW) },
              { x: b.x + nb.x * (offset + markHalfW), y: b.y + yMark, z: b.z + nb.z * (offset + markHalfW) }
            );
          }
        } else if (isDashOn) {
          appendQuad(
            yelP, yelN, yelU, yelI,
            { x: a.x - na.x * markHalfW, y: a.y + yMark, z: a.z - na.z * markHalfW },
            { x: a.x + na.x * markHalfW, y: a.y + yMark, z: a.z + na.z * markHalfW },
            { x: b.x - nb.x * markHalfW, y: b.y + yMark, z: b.z - nb.z * markHalfW },
            { x: b.x + nb.x * markHalfW, y: b.y + yMark, z: b.z + nb.z * markHalfW }
          );
        }
      }

      // Dashed white lane dividers for 4+ lanes (or one-way 2+ lanes)
      if (isDashOn && seg.laneCount >= 2) {
        if (profile.isOneWay && seg.laneCount >= 2) {
          for (let l = 1; l < seg.laneCount; l++) {
            const off = -seg.carriagewayWidth * 0.5 + (seg.carriagewayWidth * l) / seg.laneCount;
            appendQuad(
              markP, markN, markU, markI,
              { x: a.x + na.x * (off - 0.028), y: a.y + yMark, z: a.z + na.z * (off - 0.028) },
              { x: a.x + na.x * (off + 0.028), y: a.y + yMark, z: a.z + na.z * (off + 0.028) },
              { x: b.x + nb.x * (off - 0.028), y: b.y + yMark, z: b.z + nb.z * (off - 0.028) },
              { x: b.x + nb.x * (off + 0.028), y: b.y + yMark, z: b.z + nb.z * (off + 0.028) }
            );
          }
        } else {
          const lanesPerSide = Math.floor(seg.laneCount / 2);
          const sideCarriage = seg.carriagewayWidth * 0.5;
          if (lanesPerSide >= 2) {
            for (const side of [-1, 1]) {
              for (let l = 1; l < lanesPerSide; l++) {
                const off = side * (seg.medianWidth * 0.5 + (sideCarriage * l) / lanesPerSide);
                appendQuad(
                  markP, markN, markU, markI,
                  { x: a.x + na.x * (off - 0.028), y: a.y + yMark, z: a.z + na.z * (off - 0.028) },
                  { x: a.x + na.x * (off + 0.028), y: a.y + yMark, z: a.z + na.z * (off + 0.028) },
                  { x: b.x + nb.x * (off - 0.028), y: b.y + yMark, z: b.z + nb.z * (off - 0.028) },
                  { x: b.x + nb.x * (off + 0.028), y: b.y + yMark, z: b.z + nb.z * (off + 0.028) }
                );
              }
            }
          }
        }
      }
    }
  }

  // Twin steel rails along rail tracks
  if (seg.type === 'rail_track') {
    for (const rOff of [-0.3, 0.3]) {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const na = perpRight(tans[i]);
        const nb = perpRight(tans[i + 1]);
        appendQuad(
          markP, markN, markU, markI,
          { x: a.x + na.x * (rOff - 0.04), y: a.y + yMark + 0.02, z: a.z + na.z * (rOff - 0.04) },
          { x: a.x + na.x * (rOff + 0.04), y: a.y + yMark + 0.02, z: a.z + na.z * (rOff + 0.04) },
          { x: b.x + nb.x * (rOff - 0.04), y: b.y + yMark + 0.02, z: b.z + nb.z * (rOff - 0.04) },
          { x: b.x + nb.x * (rOff + 0.04), y: b.y + yMark + 0.02, z: b.z + nb.z * (rOff + 0.04) }
        );
      }
    }
  }

  // Instanced props along curve
  const lamps: THREE.Matrix4[] = [];
  const medianTrees: THREE.Matrix4[] = [];
  const bridgePiers: THREE.Matrix4[] = [];
  const tunnelPortals: THREE.Matrix4[] = [];
  const crosswalkMatrices: THREE.Matrix4[] = [];
  const stopLineMatrices: THREE.Matrix4[] = [];
  const oneWayArrows: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const walkAlong = (
    spacing: number,
    cb: (pt: Vec3, tan: Vec2, idx: number) => void
  ) => {
    let nextDist = spacing * 0.5;
    let idx = 0;
    const startArc = arcs[0];
    const endArc = arcs[arcs.length - 1];
    while (nextDist < endArc - startArc - 1.0) {
      const target = startArc + nextDist;
      let s = 0;
      while (s < arcs.length - 2 && arcs[s + 1] < target) s++;
      const span = arcs[s + 1] - arcs[s] || 1;
      const u = Math.max(0, Math.min(1, (target - arcs[s]) / span));
      const a = pts[s];
      const b = pts[s + 1];
      const ta = tans[s];
      const tb = tans[s + 1];
      cb(
        { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u },
        normalize2({ x: ta.x + (tb.x - ta.x) * u, z: ta.z + (tb.z - ta.z) * u }),
        idx++
      );
      nextDist += spacing;
    }
  };

  if (profile.hasStreetlights) {
    walkAlong(profile.streetlightSpacing, (pt, tan, idx) => {
      const n = perpRight(tan);
      const side = idx % 2 === 0 ? 1 : -1;
      const off = halfRoad + seg.sidewalkWidth * 0.58;
      dummy.position.set(pt.x + n.x * off * side, pt.y + ySide, pt.z + n.z * off * side);
      const rot = Math.atan2(tan.x, tan.z) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lamps.push(dummy.matrix.clone());
    });
  }

  if (profile.hasMedianTrees && seg.medianWidth > 0.25) {
    walkAlong(6.0, (pt) => {
      dummy.position.set(pt.x, pt.y + yMed, pt.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      medianTrees.push(dummy.matrix.clone());
    });
  }

  if (profile.isOneWay) {
    walkAlong(5.2, (pt, tan) => {
      dummy.position.set(pt.x, pt.y + yMark + 0.015, pt.z);
      dummy.rotation.set(-Math.PI / 2, 0, -Math.atan2(tan.x, tan.z) + Math.PI / 2);
      dummy.scale.set(0.32, 0.55, 1);
      dummy.updateMatrix();
      oneWayArrows.push(dummy.matrix.clone());
    });
  }

  if (seg.isBridge || seg.elevationHeight > 0.05 || seg.elevationStart > 0.05 || seg.elevationEnd > 0.05) {
    walkAlong(7.0, (pt, tan, idx) => {
      const targetArc = arcs[0] + 3.5 + idx * 7;
      let groundIndex = 0;
      while (groundIndex < arcs.length - 2 && arcs[groundIndex + 1] < targetArc) groundIndex++;
      const span = arcs[groundIndex + 1] - arcs[groundIndex] || 1;
      const blend = Math.max(0, Math.min(1, (targetArc - arcs[groundIndex]) / span));
      const groundHeight =
        groundHeights[groundIndex] + (groundHeights[groundIndex + 1] - groundHeights[groundIndex]) * blend;
      const pierHeight = pt.y - groundHeight - 0.18;
      if (pierHeight < 0.7) return;
      dummy.position.set(pt.x, groundHeight + pierHeight * 0.5, pt.z);
      dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
      dummy.scale.set(Math.max(0.7, seg.totalWidth * 0.22), pierHeight / 2.7, 0.82);
      dummy.updateMatrix();
      bridgePiers.push(dummy.matrix.clone());
    });
  }

  if (seg.elevationHeight < -0.05 || seg.elevationStart < -0.05 || seg.elevationEnd < -0.05) {
    const addPortal = (pt: Vec3, tan: Vec2) => {
      const normal = perpRight(tan);
      const rotation = Math.atan2(tan.x, tan.z);
      const baseY = pt.y + yAsph;
      const pillarHeight = 1.55;
      for (const side of [-1, 1]) {
        dummy.position.set(
          pt.x + normal.x * side * (halfRoad + 0.18),
          baseY + pillarHeight * 0.5,
          pt.z + normal.z * side * (halfRoad + 0.18)
        );
        dummy.rotation.set(0, rotation, 0);
        dummy.scale.set(0.24, pillarHeight, 0.32);
        dummy.updateMatrix();
        tunnelPortals.push(dummy.matrix.clone());
      }
      dummy.position.set(pt.x, baseY + pillarHeight, pt.z);
      dummy.rotation.set(0, rotation, 0);
      dummy.scale.set(halfRoad * 2 + 0.6, 0.28, 0.36);
      dummy.updateMatrix();
      tunnelPortals.push(dummy.matrix.clone());
    };
    addPortal(seg.samples[0], seg.tangents[0]);
    addPortal(seg.samples[seg.samples.length - 1], seg.tangents[seg.tangents.length - 1]);
  }

  // Crosswalks & stop lines right outside intersections
  if (
    !profile.isPedestrian &&
    profile.kind !== 'highway' &&
    profile.kind !== 'ramp' &&
    seg.type !== 'rail_track' &&
    pts.length >= 2
  ) {
    const addCrosswalk = (pt: Vec3, tan: Vec2, dirSign: 1 | -1) => {
      const n = perpRight(tan);
      const stripeCount = Math.max(4, Math.floor(halfRoad * 3.8));
      for (let k = 0; k < stripeCount; k++) {
        const frac = stripeCount > 1 ? k / (stripeCount - 1) - 0.5 : 0;
        const off = frac * (halfRoad * 1.68);
        dummy.position.set(pt.x + n.x * off, pt.y + yMark + 0.006, pt.z + n.z * off);
        dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
        dummy.scale.set(0.14, 0.015, 0.52);
        dummy.updateMatrix();
        crosswalkMatrices.push(dummy.matrix.clone());
      }
      // Stop bar slightly behind crosswalk
      const stopDist = 0.55 * dirSign;
      dummy.position.set(
        pt.x + tan.x * stopDist + n.x * (halfRoad * 0.45 * dirSign),
        pt.y + yMark + 0.007,
        pt.z + tan.z * stopDist + n.z * (halfRoad * 0.45 * dirSign)
      );
      dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
      dummy.scale.set(halfRoad * 0.86, 0.015, 0.14);
      dummy.updateMatrix();
      stopLineMatrices.push(dummy.matrix.clone());
    };
    if (nodeA && nodeA.segmentIds.length >= 3) addCrosswalk(pts[0], tans[0], 1);
    if (nodeB && nodeB.segmentIds.length >= 3) addCrosswalk(pts[pts.length - 1], tans[pts.length - 1], -1);
  }

  return {
    asphaltGeo: makeRibbonGeometry(asphP, asphN, asphU, asphI),
    sidewalkGeo: makeRibbonGeometry(sideP, sideN, sideU, sideI),
    curbGeo: makeRibbonGeometry(curbP, curbN, curbU, curbI),
    medianGeo: medP.length > 0 ? makeRibbonGeometry(medP, medN, medU, medI) : null,
    markingGeo: markP.length > 0 ? makeRibbonGeometry(markP, markN, markU, markI) : null,
    centerYellowGeo: yelP.length > 0 ? makeRibbonGeometry(yelP, yelN, yelU, yelI) : null,
    bridgeDeckGeo: brP.length > 0 ? makeRibbonGeometry(brP, brN, brU, brI) : null,
    bridgeGuardrailGeo: railP.length > 0 ? makeRibbonGeometry(railP, railN, railU, railI) : null,
    lamps,
    medianTrees,
    bridgePiers,
    tunnelPortals,
    crosswalkMatrices,
    stopLineMatrices,
    oneWayArrows,
  };
}

/**
 * Generates flush, tightly proportioned circular/polygonal intersection hub geometry
 * matching the connected road half-widths cleanly without giant oversized discs.
 */
export function buildJunctionGeometries(
  node: RoadNode,
  network: RoadNetwork
): JunctionGeometries | null {
  if (node.segmentIds.length < 2) return null;

  let maxHalfRoad = 0;
  let maxTotalHalf = 0;
  let maxCurb = 0.06;
  const signalPositions: Array<{ pos: Vec3; rotY: number }> = [];

  for (const sid of node.segmentIds) {
    const seg = network.segments[sid];
    if (!seg) continue;
    const p = getRoadProfile(seg.type);
    maxHalfRoad = Math.max(maxHalfRoad, (seg.carriagewayWidth + seg.medianWidth) * 0.5);
    maxTotalHalf = Math.max(maxTotalHalf, seg.totalWidth * 0.5);
    maxCurb = Math.max(maxCurb, p.curbHeight);
  }

  const isBendOnly = node.segmentIds.length === 2;
  const sideR = isBendOnly ? maxTotalHalf * 0.99 : maxTotalHalf * 1.04;
  const asphR = isBendOnly ? maxHalfRoad * 0.99 : maxHalfRoad * 1.02;

  const yAsph = 0.085;
  const ySide = 0.085 + maxCurb;

  const sidewalkGeo = new THREE.CylinderGeometry(sideR, sideR, ySide + 0.04, 24);
  sidewalkGeo.translate(node.x, node.y + (ySide - 0.04) * 0.5, node.z);

  const asphaltGeo = new THREE.CylinderGeometry(asphR, asphR, yAsph + 0.04, 24);
  asphaltGeo.translate(node.x, node.y + (yAsph + 0.042) * 0.5 - 0.02, node.z);

  if (node.hasTrafficSignal) {
    for (let i = 0; i < Math.min(2, node.segmentIds.length); i++) {
      const seg = network.segments[node.segmentIds[i]];
      if (!seg) continue;
      const isA = seg.nodeA === node.id;
      const rawTan = isA ? seg.tangents[0] : seg.tangents[seg.tangents.length - 1];
      const tan = isA ? rawTan : { x: -rawTan.x, z: -rawTan.z };
      const n = perpRight(tan);
      const r = sideR * 0.9;
      signalPositions.push({
        pos: { x: node.x + n.x * r, y: node.y + ySide, z: node.z + n.z * r },
        rotY: Math.atan2(tan.x, tan.z),
      });
    }
  }

  return { asphaltGeo, sidewalkGeo, signalPositions };
}
