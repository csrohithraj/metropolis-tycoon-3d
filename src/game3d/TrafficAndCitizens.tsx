import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BUILDING_CATALOG } from '../data/buildings';
import { getRoadProfile } from '../data/roadProfiles';
import { getWeatherModifiers } from '../systems/weather';
import { WeatherKind } from '../types/game';
import { PlacedBuilding, RoadNetwork } from '../types/construction';
import { perpRight, pointAtArcFraction } from '../construction/geometryMath';
import { findSplineRoadPath, SegmentTraversal } from '../construction/roadNetwork';

interface TrafficAndCitizensProps {
  roadNetwork: RoadNetwork;
  buildings: PlacedBuilding[];
  nightFactor: number;
  weather: WeatherKind;
  roadCongestion: Record<string, number>;
  paused?: boolean;
  followVehicleId: number | null;
  onFollowPose?: (pos: THREE.Vector3, dir: THREE.Vector3) => void;
}

type VehicleKind = 'car' | 'taxi' | 'bus' | 'van' | 'truck' | 'emergency';

interface SplineVehicleAgent {
  id: number;
  kind: VehicleKind;
  color: string;
  baseSpeed: number; // world units per second
  length: number;
  width: number;
  height: number;
  laneSlot: number; // 0 = inner right lane, 1 = outer right lane (for 4+ lanes)
  route: SegmentTraversal[];
  stepIndex: number;
  distAlongSeg: number; // 0 .. seg.length
}

interface CitizenAgent {
  id: number;
  color: string;
  baseX: number;
  baseY: number;
  baseZ: number;
  radius: number;
  speed: number;
  phase: number;
}

const CAR_COLORS = ['#ef4444', '#3b82f6', '#f8fafc', '#10b981', '#a855f7', '#06b6d4', '#64748b'];
const CITIZEN_COLORS = ['#f43f5e', '#38bdf8', '#facc15', '#34d399', '#e879f9', '#fb923c'];

export const TrafficAndCitizens: React.FC<TrafficAndCitizensProps> = ({
  roadNetwork,
  buildings,
  nightFactor,
  weather,
  roadCongestion,
  paused = false,
  followVehicleId,
  onFollowPose,
}) => {
  const vehicleRefs = useRef<Array<THREE.Group | null>>([]);
  const citizenRefs = useRef<Array<THREE.Group | null>>([]);
  const tempPos = useMemo(() => new THREE.Vector3(), []);
  const tempDir = useMemo(() => new THREE.Vector3(), []);

  const weatherMult = getWeatherModifiers(weather).trafficSpeedMultiplier;

  // Build continuous spline-following vehicle routes via BFS on RoadNetwork
  const vehicles = useMemo<SplineVehicleAgent[]>(() => {
    const driveableSegs = Object.values(roadNetwork.segments).filter(
      (s) => s.type !== 'rail_track' && s.type !== 'road_pedestrian' && s.length >= 1.5
    );
    if (driveableSegs.length === 0) return [];

    // Collect road nodes attached to driveable segments
    const nodeIdSet = new Set<string>();
    for (const s of driveableSegs) {
      nodeIdSet.add(s.nodeA);
      nodeIdSet.add(s.nodeB);
    }
    const allNodeIds = Array.from(nodeIdSet);
    if (allNodeIds.length < 2) return [];

    // Prefer endpoints near homes, shops, offices, industry & civic services
    const tripNodeIds: string[] = [];
    for (const b of buildings) {
      const def = BUILDING_CATALOG[b.type];
      if (
        !b.connectedRoadId ||
        !(
          def.category === 'residential' ||
          def.category === 'commercial' ||
          def.category === 'industrial' ||
          def.serviceType === 'transit_bus' ||
          def.serviceType === 'fire' ||
          def.serviceType === 'police' ||
          def.serviceType === 'hospital'
        )
      ) {
        continue;
      }
      const seg = roadNetwork.segments[b.connectedRoadId];
      if (seg && seg.type !== 'rail_track' && seg.type !== 'road_pedestrian') {
        tripNodeIds.push(seg.nodeA, seg.nodeB);
      }
    }

    const endpoints = tripNodeIds.length >= 4 ? tripNodeIds : allNodeIds;
    const targetCount = Math.min(48, Math.max(4, Math.floor(driveableSegs.length * 1.9)));
    const result: SplineVehicleAgent[] = [];

    for (let i = 0; i < targetCount; i++) {
      const startId = endpoints[(i * 5) % endpoints.length];
      const endId = endpoints[(i * 7 + 3) % endpoints.length];
      let route = findSplineRoadPath(roadNetwork, startId, endId);

      // Filter out rail/pedestrian segments if BFS traversed them
      if (route) {
        route = route.filter((step) => {
          const seg = roadNetwork.segments[step.segmentId];
          return seg && seg.type !== 'rail_track' && seg.type !== 'road_pedestrian';
        });
      }

      if (!route || route.length === 0) {
        // Fallback: ping-pong directly on a valid driveable segment
        const seg = driveableSegs[i % driveableSegs.length];
        const profile = getRoadProfile(seg.type);
        route = profile.isOneWay
          ? [{ segmentId: seg.id, forward: true }]
          : [
              { segmentId: seg.id, forward: true },
              { segmentId: seg.id, forward: false },
            ];
      } else {
        // Append return leg if none of the route is one-way so cars loop continuously
        const hasOneWay = route.some((st) => {
          const s = roadNetwork.segments[st.segmentId];
          return s && getRoadProfile(s.type).isOneWay;
        });
        if (!hasOneWay) {
          const back = [...route].reverse().map((st) => ({ segmentId: st.segmentId, forward: !st.forward }));
          route = [...route, ...back];
        }
      }

      const firstSeg = roadNetwork.segments[route[0].segmentId];
      if (!firstSeg) continue;

      let kind: VehicleKind = 'car';
      let color = CAR_COLORS[i % CAR_COLORS.length];
      let length = 0.56;
      let width = 0.28;
      let height = 0.14;
      let baseSpeed = 3.6 + (i % 5) * 0.55;

      if (i % 9 === 0) {
        kind = 'bus';
        color = '#f59e0b';
        length = 1.02;
        width = 0.34;
        height = 0.27;
        baseSpeed = 2.9;
      } else if (i % 7 === 0) {
        kind = 'taxi';
        color = '#facc15';
      } else if (i % 8 === 0) {
        kind = 'truck';
        color = '#e2e8f0';
        length = 0.92;
        width = 0.34;
        height = 0.25;
        baseSpeed = 2.7;
      } else if (i % 11 === 0) {
        kind = 'emergency';
        color = i % 2 === 0 ? '#ef4444' : '#f8fafc';
        length = 0.66;
        height = 0.2;
        baseSpeed = 4.9;
      } else if (i % 5 === 0) {
        kind = 'van';
        color = '#cbd5e1';
        length = 0.68;
        height = 0.2;
      }

      result.push({
        id: i,
        kind,
        color,
        baseSpeed,
        length,
        width,
        height,
        laneSlot: i % 2,
        route,
        stepIndex: i % route.length,
        distAlongSeg: ((i * 3.17) % Math.max(0.5, firstSeg.length)),
      });
    }

    return result;
  }, [roadNetwork, buildings]);

  // Strolling citizens around parks, waterfront plazas, transit stops & storefronts
  const citizens = useMemo<CitizenAgent[]>(() => {
    const spots = buildings.filter((b) => {
      const def = BUILDING_CATALOG[b.type];
      return (
        def.serviceType === 'park' ||
        def.serviceType === 'decor' ||
        def.serviceType === 'transit_bus' ||
        def.serviceType === 'transit_metro' ||
        def.category === 'commercial'
      );
    });
    const max = Math.min(40, spots.length * 2);
    return Array.from({ length: max }, (_, i) => {
      const s = spots[i % spots.length];
      return {
        id: i,
        color: CITIZEN_COLORS[i % CITIZEN_COLORS.length],
        baseX: s.x,
        baseY: s.y,
        baseZ: s.z,
        radius: Math.min(s.width, s.depth) * 0.32 + (i % 3) * 0.14,
        speed: 0.55 + (i % 4) * 0.16,
        phase: i * 1.37,
      };
    });
  }, [buildings]);

  useFrame(({ clock }, delta) => {
    const stepDelta = paused ? 0 : Math.min(delta, 0.08);

    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const grp = vehicleRefs.current[i];
      if (!grp || v.route.length === 0) continue;

      let step = v.route[v.stepIndex];
      let seg = roadNetwork.segments[step.segmentId];
      if (!seg || seg.length < 0.2) {
        v.stepIndex = (v.stepIndex + 1) % v.route.length;
        v.distAlongSeg = 0;
        continue;
      }

      const profile = getRoadProfile(seg.type);
      const cong = roadCongestion[seg.id] ?? 0;
      const congSlowdown = Math.max(0.32, 1 - cong * 0.62);
      const roadSpeedMult = profile.baseSpeed;

      v.distAlongSeg += stepDelta * v.baseSpeed * roadSpeedMult * congSlowdown * weatherMult;
      let guard = 0;
      while (v.distAlongSeg >= seg.length && guard < 4) {
        v.distAlongSeg -= seg.length;
        v.stepIndex = (v.stepIndex + 1) % v.route.length;
        step = v.route[v.stepIndex];
        seg = roadNetwork.segments[step.segmentId];
        if (!seg || seg.length < 0.2) break;
        guard += 1;
      }
      if (!seg || seg.length < 0.2) continue;

      const uRaw = Math.max(0, Math.min(1, v.distAlongSeg / seg.length));
      const u = step.forward ? uRaw : 1 - uRaw;
      const { pos, tan } = pointAtArcFraction(seg.samples, seg.tangents, seg.arcLengths, u);

      // Forward direction along travel direction
      const dirX = step.forward ? tan.x : -tan.x;
      const dirZ = step.forward ? tan.z : -tan.z;
      const right = perpRight({ x: dirX, z: dirZ });

      // Exact right-hand lane offset matching segment carriageway & median width
      const lanesPerSide = profile.isOneWay ? seg.laneCount : Math.max(1, Math.floor(seg.laneCount / 2));
      const laneW = seg.carriagewayWidth / Math.max(1, profile.isOneWay ? seg.laneCount : lanesPerSide * 2);
      const laneIdx = v.laneSlot % lanesPerSide;
      const offsetFromCenter = profile.isOneWay
        ? -seg.carriagewayWidth * 0.5 + (laneIdx + 0.5) * laneW
        : seg.medianWidth * 0.5 + (laneIdx + 0.5) * laneW;

      const px = pos.x + right.x * offsetFromCenter;
      const py = pos.y + 0.085;
      const pz = pos.z + right.z * offsetFromCenter;

      grp.position.set(px, py, pz);
      grp.rotation.y = Math.atan2(dirX, dirZ);

      if (followVehicleId === v.id && onFollowPose) {
        tempPos.set(px, py + 0.28, pz);
        tempDir.set(dirX, 0, dirZ);
        onFollowPose(tempPos, tempDir);
      }
    }

    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      const grp = citizenRefs.current[i];
      if (!grp) continue;
      const angle = clock.elapsedTime * c.speed + c.phase;
      grp.position.set(
        c.baseX + Math.cos(angle) * c.radius,
        c.baseY + 0.08 + Math.abs(Math.sin(angle * 4)) * 0.025,
        c.baseZ + Math.sin(angle) * c.radius
      );
      grp.rotation.y = -angle;
    }
  });

  const headlightIntensity = nightFactor > 0.2 || weather === 'rain' || weather === 'storm' ? 2.1 : 0;

  return (
    <group>
      {vehicles.map((v, idx) => (
        <group
          key={v.id}
          ref={(el) => {
            vehicleRefs.current[idx] = el;
          }}
        >
          {/* Body */}
          <mesh castShadow position={[0, v.height / 2, 0]}>
            <boxGeometry args={[v.width, v.height, v.length]} />
            <meshStandardMaterial color={v.color} roughness={0.42} metalness={0.28} />
          </mesh>
          {/* Cabin / Windshield */}
          <mesh position={[0, v.height + 0.05, v.kind === 'truck' ? v.length * 0.24 : -0.02]}>
            <boxGeometry args={[v.width * 0.86, v.kind === 'bus' ? 0.09 : 0.11, v.kind === 'truck' ? 0.24 : v.length * 0.56]} />
            <meshStandardMaterial color="#bae6fd" roughness={0.2} metalness={0.5} />
          </mesh>
          {/* Emergency flashing roof bar */}
          {v.kind === 'emergency' && (
            <mesh position={[0, v.height + 0.13, 0]}>
              <boxGeometry args={[0.18, 0.045, 0.065]} />
              <meshStandardMaterial color="#ef4444" emissive="#3b82f6" emissiveIntensity={2.5} />
            </mesh>
          )}
          {/* Headlights */}
          <mesh position={[-v.width * 0.3, v.height * 0.45, v.length / 2 + 0.01]}>
            <boxGeometry args={[0.06, 0.04, 0.02]} />
            <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={headlightIntensity} />
          </mesh>
          <mesh position={[v.width * 0.3, v.height * 0.45, v.length / 2 + 0.01]}>
            <boxGeometry args={[0.06, 0.04, 0.02]} />
            <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={headlightIntensity} />
          </mesh>
          {/* Taillights */}
          <mesh position={[0, v.height * 0.45, -v.length / 2 - 0.01]}>
            <boxGeometry args={[v.width * 0.78, 0.035, 0.02]} />
            <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={headlightIntensity * 0.7} />
          </mesh>
        </group>
      ))}

      {citizens.map((c, idx) => (
        <group
          key={c.id}
          ref={(el) => {
            citizenRefs.current[idx] = el;
          }}
        >
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.042, 0.052, 0.17, 6]} />
            <meshStandardMaterial color={c.color} roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.25, 0]}>
            <sphereGeometry args={[0.048, 7, 7]} />
            <meshStandardMaterial color="#fed7aa" roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
