import { Vec2, Vec3 } from '../types/construction';

export const EPS = 1e-6;

export function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

export function normalize2(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.z);
  if (len < EPS) return { x: 0, z: 1 };
  return { x: v.x / len, z: v.z / len };
}

export function perpRight(t: Vec2): Vec2 {
  // In XZ where +Y is up, right-hand normal to tangent (tx, tz) is (-tz, tx)
  return { x: -t.z, z: t.x };
}

export function lerp2(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

export function quadBezierPoint(p0: Vec2, cp: Vec2, p2: Vec2, t: number): Vec2 {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * cp.x + t * t * p2.x,
    z: u * u * p0.z + 2 * u * t * cp.z + t * t * p2.z,
  };
}

export function quadBezierTangent(p0: Vec2, cp: Vec2, p2: Vec2, t: number): Vec2 {
  const dx = 2 * (1 - t) * (cp.x - p0.x) + 2 * t * (p2.x - cp.x);
  const dz = 2 * (1 - t) * (cp.z - p0.z) + 2 * t * (p2.z - cp.z);
  return normalize2({ x: dx, z: dz });
}

export function splitQuadBezier(
  p0: Vec2,
  cp: Vec2 | null,
  p2: Vec2,
  t: number
): { leftCp: Vec2 | null; rightCp: Vec2 | null; mid: Vec2 } {
  const c = Math.max(0.02, Math.min(0.98, t));
  if (!cp) {
    return { leftCp: null, rightCp: null, mid: lerp2(p0, p2, c) };
  }
  const q0 = lerp2(p0, cp, c);
  const q1 = lerp2(cp, p2, c);
  const mid = lerp2(q0, q1, c);
  return { leftCp: q0, rightCp: q1, mid };
}

/**
 * Sample a straight or quadratic Bézier curve into evenly parameterized 3D points
 * with terrain elevation callback.
 */
export function sampleRoadCurve(
  p0: Vec2,
  cp: Vec2 | null,
  p2: Vec2,
  getY: (x: number, z: number) => number
): { samples: Vec3[]; tangents: Vec2[]; arcLengths: number[]; length: number } {
  const chord = dist2(p0, p2);
  const estLen = cp ? (dist2(p0, cp) + dist2(cp, p2) + chord) * 0.5 : chord;
  const stepTarget = cp ? 0.95 : 1.35;
  const steps = Math.max(cp ? 10 : 2, Math.min(64, Math.ceil(estLen / stepTarget)));

  const samples: Vec3[] = [];
  const tangents: Vec2[] = [];
  const arcLengths: number[] = [];
  let accum = 0;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = cp ? quadBezierPoint(p0, cp, p2, t) : lerp2(p0, p2, t);
    const tan = cp ? quadBezierTangent(p0, cp, p2, t) : normalize2({ x: p2.x - p0.x, z: p2.z - p0.z });
    const y = getY(pt.x, pt.z);
    if (i > 0) {
      accum += Math.hypot(pt.x - samples[i - 1].x, pt.z - samples[i - 1].z);
    }
    samples.push({ x: pt.x, y, z: pt.z });
    tangents.push(tan);
    arcLengths.push(accum);
  }

  return { samples, tangents, arcLengths, length: accum };
}

export function pointAtArcFraction(
  samples: Vec3[],
  tangents: Vec2[],
  arcLengths: number[],
  frac: number
): { pos: Vec3; tan: Vec2 } {
  if (samples.length === 0) return { pos: { x: 0, y: 0, z: 0 }, tan: { x: 0, z: 1 } };
  if (samples.length === 1) return { pos: samples[0], tan: tangents[0] };
  const total = arcLengths[arcLengths.length - 1] || 1;
  const target = Math.max(0, Math.min(total, frac * total));
  let lo = 0;
  let hi = arcLengths.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (arcLengths[mid] <= target) lo = mid;
    else hi = mid;
  }
  const segLen = arcLengths[hi] - arcLengths[lo] || 1;
  const u = (target - arcLengths[lo]) / segLen;
  const a = samples[lo];
  const b = samples[hi];
  const ta = tangents[lo];
  const tb = tangents[hi];
  return {
    pos: {
      x: a.x + (b.x - a.x) * u,
      y: a.y + (b.y - a.y) * u,
      z: a.z + (b.z - a.z) * u,
    },
    tan: normalize2({
      x: ta.x + (tb.x - ta.x) * u,
      z: ta.z + (tb.z - ta.z) * u,
    }),
  };
}

export function closestPointOnLineSeg(p: Vec2, a: Vec2, b: Vec2): { point: Vec2; t: number; dist: number } {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const len2 = vx * vx + vz * vz;
  if (len2 < EPS) return { point: a, t: 0, dist: dist2(p, a) };
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / len2));
  const pt = { x: a.x + vx * t, z: a.z + vz * t };
  return { point: pt, t, dist: dist2(p, pt) };
}

export function closestPointOnPolyline(
  p: Vec2,
  samples: Vec3[],
  arcLengths: number[]
): { point: Vec2; dist: number; t: number; sampleIndex: number } {
  let bestDist = Infinity;
  let bestPt: Vec2 = { x: 0, z: 0 };
  let bestT = 0;
  let bestIdx = 0;
  const totalLen = arcLengths[arcLengths.length - 1] || 1;

  for (let i = 0; i < samples.length - 1; i++) {
    const a = { x: samples[i].x, z: samples[i].z };
    const b = { x: samples[i + 1].x, z: samples[i + 1].z };
    const res = closestPointOnLineSeg(p, a, b);
    if (res.dist < bestDist) {
      bestDist = res.dist;
      bestPt = res.point;
      const arc = arcLengths[i] + (arcLengths[i + 1] - arcLengths[i]) * res.t;
      bestT = arc / totalLen;
      bestIdx = i;
    }
  }
  return { point: bestPt, dist: bestDist, t: bestT, sampleIndex: bestIdx };
}

export interface OBB2D {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  angle: number; // rotation around +Y
}

export function getOBBCorners(obb: OBB2D): Vec2[] {
  const cos = Math.cos(obb.angle);
  const sin = Math.sin(obb.angle);
  // local X = (cos, -sin), local Z = (sin, cos) matching Three.js Y-rotation
  const ux = cos * obb.halfW;
  const uz = -sin * obb.halfW;
  const vx = sin * obb.halfD;
  const vz = cos * obb.halfD;
  return [
    { x: obb.cx - ux - vx, z: obb.cz - uz - vz },
    { x: obb.cx + ux - vx, z: obb.cz + uz - vz },
    { x: obb.cx + ux + vx, z: obb.cz + uz + vz },
    { x: obb.cx - ux + vx, z: obb.cz - uz + vz },
  ];
}

function projectPoly(pts: Vec2[], axis: Vec2): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of pts) {
    const d = p.x * axis.x + p.z * axis.z;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

/**
 * Exact 2D Separating Axis Theorem overlap test for two oriented rectangles.
 * Optional `margin` shrinks both boxes slightly to allow flush rowhouses.
 */
export function obbsOverlap(a: OBB2D, b: OBB2D, margin = 0.04): boolean {
  // Fast bounding circle reject
  const rA = Math.hypot(a.halfW, a.halfD);
  const rB = Math.hypot(b.halfW, b.halfD);
  if (Math.hypot(b.cx - a.cx, b.cz - a.cz) >= rA + rB - margin) return false;

  const sa: OBB2D = { ...a, halfW: Math.max(0.05, a.halfW - margin), halfD: Math.max(0.05, a.halfD - margin) };
  const sb: OBB2D = { ...b, halfW: Math.max(0.05, b.halfW - margin), halfD: Math.max(0.05, b.halfD - margin) };
  const ca = getOBBCorners(sa);
  const cb = getOBBCorners(sb);

  const axes: Vec2[] = [
    { x: Math.cos(a.angle), z: -Math.sin(a.angle) },
    { x: Math.sin(a.angle), z: Math.cos(a.angle) },
    { x: Math.cos(b.angle), z: -Math.sin(b.angle) },
    { x: Math.sin(b.angle), z: Math.cos(b.angle) },
  ];

  for (const axis of axes) {
    const [minA, maxA] = projectPoly(ca, axis);
    const [minB, maxB] = projectPoly(cb, axis);
    if (maxA <= minB || maxB <= minA) return false;
  }
  return true;
}

export function pointInsideOBB(p: Vec2, obb: OBB2D): boolean {
  const dx = p.x - obb.cx;
  const dz = p.z - obb.cz;
  const cos = Math.cos(obb.angle);
  const sin = Math.sin(obb.angle);
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;
  return Math.abs(localX) <= obb.halfW && Math.abs(localZ) <= obb.halfD;
}

export function obbDistanceToPolyline(obb: OBB2D, samples: Vec3[], arcLengths: number[]): number {
  const corners = getOBBCorners(obb);
  const center = { x: obb.cx, z: obb.cz };
  let minD = closestPointOnPolyline(center, samples, arcLengths).dist;
  for (const c of corners) {
    const d = closestPointOnPolyline(c, samples, arcLengths).dist;
    if (d < minD) minD = d;
  }
  // Also check if polyline sample lies inside the OBB
  for (let i = 0; i < samples.length; i++) {
    if (pointInsideOBB({ x: samples[i].x, z: samples[i].z }, obb)) return 0;
  }
  // Check edge midpoints for long buildings crossing narrow roads
  for (let i = 0; i < 4; i++) {
    const m = lerp2(corners[i], corners[(i + 1) % 4], 0.5);
    const d = closestPointOnPolyline(m, samples, arcLengths).dist;
    if (d < minD) minD = d;
  }
  return minD;
}

export function snapAngleFromStart(start: Vec2, end: Vec2, stepDeg = 15): Vec2 {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return end;
  const stepRad = (stepDeg * Math.PI) / 180;
  const snapped = Math.round(Math.atan2(dz, dx) / stepRad) * stepRad;
  return { x: start.x + Math.cos(snapped) * len, z: start.z + Math.sin(snapped) * len };
}

export function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a;
}
