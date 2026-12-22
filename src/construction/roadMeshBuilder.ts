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
  bridgeDeckGeo: THREE.BufferGeometry | null;
  lamps: THREE.Matrix4[];
  medianTrees: THREE.Matrix4[];
  bridgePiers: THREE.Matrix4[];
  crosswalkMatrices: THREE.Matrix4[];
}

export interface JunctionGeometries {
  asphaltGeo: THREE.BufferGeometry;
  sidewalkGeo: THREE.BufferGeometry;
  signalPositions: Array<{ pos: Vec3; rotY: number }>;
}

/**
 * Compute how far a road segment should pull back from an endpoint node
 * so it joins smoothly with the intersection polygon without z-fighting.
 */
export function getNodeTrimDistance(node: RoadNode, network: RoadNetwork): number {
  if (node.segmentIds.length <= 1) return 0;
  let maxHalfW = 0;
  for (const sid of node.segmentIds) {
    const seg = network.segments[sid];
    if (seg) {
      maxHalfW = Math.max(maxHalfW, seg.totalWidth * 0.5);
    }
  }
  if (node.segmentIds.length === 2) {
    // Gentle corner fillet pullback for 2-way angled bends
    return maxHalfW * 0.55;
  }
  return maxHalfW * 0.92;
}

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
  // Upward-facing normal (approx for smooth road ribbons)
  normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
  uvs.push(u0, v0, u1, v0, u0, v1, u1, v1);
  // Double check winding so normal points +Y
  indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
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
): { pts: Vec3[]; tans: Vec2[]; arcs: number[] } {
  const total = seg.length;
  if (total <= 0.1 || trimStart + trimEnd >= total * 0.72) {
    return { pts: seg.samples, tans: seg.tangents, arcs: seg.arcLengths };
  }
  const sMin = trimStart;
  const sMax = total - trimEnd;

  const sampleAtArc = (target: number): { pt: Vec3; tan: Vec2 } => {
    let i = 0;
    while (i < seg.arcLengths.length - 2 && seg.arcLengths[i + 1] < target) i++;
    const span = seg.arcLengths[i + 1] - seg.arcLengths[i] || 1;
    const u = Math.max(0, Math.min(1, (target - seg.arcLengths[i]) / span));
    const a = seg.samples[i];
    const b = seg.samples[i + 1];
    const ta = seg.tangents[i];
    const tb = seg.tangents[i + 1];
    return {
      pt: { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u },
      tan: normalize2({ x: ta.x + (tb.x - ta.x) * u, z: ta.z + (tb.z - ta.z) * u }),
    };
  };

  const pts: Vec3[] = [];
  const tans: Vec2[] = [];
  const arcs: number[] = [];

  const first = sampleAtArc(sMin);
  pts.push(first.pt);
  tans.push(first.tan);
  arcs.push(sMin);

  for (let i = 0; i < seg.samples.length; i++) {
    const a = seg.arcLengths[i];
    if (a > sMin + 0.05 && a < sMax - 0.05) {
      pts.push(seg.samples[i]);
      tans.push(seg.tangents[i]);
      arcs.push(a);
    }
  }

  const last = sampleAtArc(sMax);
  pts.push(last.pt);
  tans.push(last.tan);
  arcs.push(sMax);

  return { pts, tans, arcs };
}

/**
 * Generates smooth, continuous ribbon BufferGeometries for a single road segment
 * along with instanced prop matrices (streetlights, median trees, crosswalks, piers).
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
  const { pts, tans, arcs } = trimSamples(seg, trimA, trimB);

  const halfRoad = (seg.carriagewayWidth + seg.medianWidth) * 0.5;
  const halfTotal = seg.totalWidth * 0.5;
  const yAsph = 0.075;
  const ySide = 0.075 + profile.curbHeight;
  const yMark = 0.095;
  const yMed = 0.075 + profile.curbHeight * 0.9;

  const asphP: number[] = [], asphN: number[] = [], asphU: number[] = [], asphI: number[] = [];
  const sideP: number[] = [], sideN: number[] = [], sideU: number[] = [], sideI: number[] = [];
  const curbP: number[] = [], curbN: number[] = [], curbU: number[] = [], curbI: number[] = [];
  const medP: number[] = [], medN: number[] = [], medU: number[] = [], medI: number[] = [];
  const markP: number[] = [], markN: number[] = [], markU: number[] = [], markI: number[] = [];
  const brP: number[] = [], brN: number[] = [], brU: number[] = [], brI: number[] = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const na = perpRight(tans[i]);
    const nb = perpRight(tans[i + 1]);
    const v0 = arcs[i] * 0.35;
    const v1 = arcs[i + 1] * 0.35;

    // Asphalt carriageway
    appendQuad(
      asphP, asphN, asphU, asphI,
      { x: a.x - na.x * halfRoad, y: a.y + yAsph, z: a.z - na.z * halfRoad },
      { x: a.x + na.x * halfRoad, y: a.y + yAsph, z: a.z + na.z * halfRoad },
      { x: b.x - nb.x * halfRoad, y: b.y + yAsph, z: b.z - nb.z * halfRoad },
      { x: b.x + nb.x * halfRoad, y: b.y + yAsph, z: b.z + nb.z * halfRoad },
      0, v0, 1, v1
    );

    // Left sidewalk & curb vertical face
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
    // Right sidewalk & curb vertical face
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

    // Outer sidewalk skirt to eliminate gaps on sloped hills
    const skirtDrop = 0.35;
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

    // Raised median strip for avenues, boulevards, and highways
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

    // Bridge concrete under-deck slab
    if (seg.isBridge) {
      appendQuad(
        brP, brN, brU, brI,
        { x: a.x - na.x * (halfTotal + 0.14), y: a.y - 0.12, z: a.z - na.z * (halfTotal + 0.14) },
        { x: a.x + na.x * (halfTotal + 0.14), y: a.y - 0.12, z: a.z + na.z * (halfTotal + 0.14) },
        { x: b.x - nb.x * (halfTotal + 0.14), y: b.y - 0.12, z: b.z - nb.z * (halfTotal + 0.14) },
        { x: b.x + nb.x * (halfTotal + 0.14), y: b.y - 0.12, z: b.z + nb.z * (halfTotal + 0.14) }
      );
    }

    // Center & multi-lane dashed markings
    if (!profile.isPedestrian) {
      const segArcMid = (arcs[i] + arcs[i + 1]) * 0.5;
      const isDashOn = Math.floor(segArcMid / 1.15) % 2 === 0;
      const markHalfW = 0.036;

      // Centerline (solid double or dashed yellow for 2-lane without median)
      if (seg.medianWidth <= 0.08 && !profile.isOneWay && seg.laneCount >= 2) {
        if (profile.hasCenterDoubleYellow) {
          for (const offset of [-0.065, 0.065]) {
            appendQuad(
              markP, markN, markU, markI,
              { x: a.x + na.x * (offset - markHalfW), y: a.y + yMark, z: a.z + na.z * (offset - markHalfW) },
              { x: a.x + na.x * (offset + markHalfW), y: a.y + yMark, z: a.z + na.z * (offset + markHalfW) },
              { x: b.x + nb.x * (offset - markHalfW), y: b.y + yMark, z: b.z + nb.z * (offset - markHalfW) },
              { x: b.x + nb.x * (offset + markHalfW), y: b.y + yMark, z: b.z + nb.z * (offset + markHalfW) }
            );
          }
        } else if (isDashOn) {
          appendQuad(
            markP, markN, markU, markI,
            { x: a.x - na.x * markHalfW, y: a.y + yMark, z: a.z - na.z * markHalfW },
            { x: a.x + na.x * markHalfW, y: a.y + yMark, z: a.z + na.z * markHalfW },
            { x: b.x - nb.x * markHalfW, y: b.y + yMark, z: b.z - nb.z * markHalfW },
            { x: b.x + nb.x * markHalfW, y: b.y + yMark, z: b.z + nb.z * markHalfW }
          );
        }
      }

      // Dashed white lane dividers for 4+ lanes (or one-way 2+ lanes)
      if (isDashOn && seg.laneCount >= 2) {
        const lanesPerSide = Math.floor(seg.laneCount / 2);
        const sideCarriage = seg.carriagewayWidth * 0.5;
        for (const side of [-1, 1]) {
          if (lanesPerSide < 2) continue;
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

  // Place instanced streetlights, median trees, bridge piers, and crosswalks along curve
  const lamps: THREE.Matrix4[] = [];
  const medianTrees: THREE.Matrix4[] = [];
  const bridgePiers: THREE.Matrix4[] = [];
  const crosswalkMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const walkAlong = (
    spacing: number,
    cb: (pt: Vec3, tan: Vec2, idx: number) => void
  ) => {
    let nextDist = spacing * 0.5;
    let idx = 0;
    const startArc = arcs[0];
    const endArc = arcs[arcs.length - 1];
    while (nextDist < endArc - startArc - 1.2) {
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
    walkAlong(5.4, (pt) => {
      dummy.position.set(pt.x, pt.y + yMed, pt.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      medianTrees.push(dummy.matrix.clone());
    });
  }

  if (seg.isBridge) {
    walkAlong(7.0, (pt, tan) => {
      dummy.position.set(pt.x, pt.y - 1.35, pt.z);
      dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
      dummy.scale.set(Math.max(0.7, seg.totalWidth * 0.32), 1, 1);
      dummy.updateMatrix();
      bridgePiers.push(dummy.matrix.clone());
    });
  }

  // Crosswalk bars right outside intersections
  if (!profile.isPedestrian && pts.length >= 2) {
    const addCrosswalk = (pt: Vec3, tan: Vec2) => {
      const n = perpRight(tan);
      const stripeCount = Math.max(4, Math.floor(halfRoad * 3.8));
      for (let k = 0; k < stripeCount; k++) {
        const frac = stripeCount > 1 ? k / (stripeCount - 1) - 0.5 : 0;
        const off = frac * (halfRoad * 1.65);
        dummy.position.set(pt.x + n.x * off, pt.y + yMark + 0.006, pt.z + n.z * off);
        dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
        dummy.scale.set(0.14, 0.015, 0.52);
        dummy.updateMatrix();
        crosswalkMatrices.push(dummy.matrix.clone());
      }
    };
    if (nodeA && nodeA.segmentIds.length >= 3) addCrosswalk(pts[0], tans[0]);
    if (nodeB && nodeB.segmentIds.length >= 3) addCrosswalk(pts[pts.length - 1], tans[pts.length - 1]);
  }

  return {
    asphaltGeo: makeRibbonGeometry(asphP, asphN, asphU, asphI),
    sidewalkGeo: makeRibbonGeometry(sideP, sideN, sideU, sideI),
    curbGeo: makeRibbonGeometry(curbP, curbN, curbU, curbI),
    medianGeo: medP.length > 0 ? makeRibbonGeometry(medP, medN, medU, medI) : null,
    markingGeo: markP.length > 0 ? makeRibbonGeometry(markP, markN, markU, markI) : null,
    bridgeDeckGeo: brP.length > 0 ? makeRibbonGeometry(brP, brN, brU, brI) : null,
    lamps,
    medianTrees,
    bridgePiers,
    crosswalkMatrices,
  };
}

/**
 * Generates smooth circular/polygonal intersection hub geometry at every road node
 * joining 2+ segments, plus traffic signal positions for major intersections.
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

  // Smooth rounded sidewalk + asphalt polygon matching max road width
  const sideR = maxTotalHalf * (node.segmentIds.length === 2 ? 0.92 : 1.06);
  const asphR = maxHalfRoad * (node.segmentIds.length === 2 ? 0.96 : 1.04);

  const sidewalkGeo = new THREE.CylinderGeometry(sideR, sideR, 0.14 + maxCurb, 18);
  sidewalkGeo.translate(node.x, node.y + (0.075 + maxCurb) * 0.5 - 0.02, node.z);

  const asphaltGeo = new THREE.CylinderGeometry(asphR, asphR, 0.08, 18);
  asphaltGeo.translate(node.x, node.y + 0.04, node.z);

  if (node.hasTrafficSignal) {
    // Place 2 opposing signal masts neatly on the sidewalk rim
    for (let i = 0; i < Math.min(2, node.segmentIds.length); i++) {
      const seg = network.segments[node.segmentIds[i]];
      if (!seg) continue;
      const isA = seg.nodeA === node.id;
      const rawTan = isA ? seg.tangents[0] : seg.tangents[seg.tangents.length - 1];
      const tan = isA ? rawTan : { x: -rawTan.x, z: -rawTan.z };
      const n = perpRight(tan);
      const r = sideR * 0.86;
      signalPositions.push({
        pos: { x: node.x + n.x * r, y: node.y + 0.075 + maxCurb, z: node.z + n.z * r },
        rotY: Math.atan2(tan.x, tan.z),
      });
    }
  }

  return { asphaltGeo, sidewalkGeo, signalPositions };
}
