import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BUILDING_CATALOG } from '../data/buildings';
import { getRoadProfile } from '../data/roadProfiles';
import { getWeatherModifiers } from '../systems/weather';
import { TrafficMetrics, WeatherKind } from '../types/game';
import { PlacedBuilding, RoadNetwork } from '../types/construction';
import { perpRight, pointAtArcFraction } from '../construction/geometryMath';
import { findSplineRoadPath, isTunnelSegment, SegmentTraversal } from '../construction/roadNetwork';

type LiveTrafficSnapshot = Pick<TrafficMetrics, 'avgFlow' | 'congestedRoads' | 'activeVehicles' | 'roadCongestion'>;

interface TrafficAndCitizensProps {
  roadNetwork: RoadNetwork;
  buildings: PlacedBuilding[];
  nightFactor: number;
  weather: WeatherKind;
  roadCongestion: Record<string, number>;
  paused?: boolean;
  followVehicleId: number | null;
  onFollowPose?: (pos: THREE.Vector3, dir: THREE.Vector3) => void;
  onTrafficUpdate?: (snapshot: LiveTrafficSnapshot) => void;
  undergroundView?: boolean;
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
  repeatRoute: boolean;
  completed: boolean;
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

function findBuildingRoadRoute(
  network: RoadNetwork,
  startNodeIds: string[],
  endNodeIds: string[]
): { route: SegmentTraversal[]; startNodeId: string; endNodeId: string; length: number } | null {
  let best: { route: SegmentTraversal[]; startNodeId: string; endNodeId: string; length: number } | null = null;
  for (const startNodeId of startNodeIds) {
    for (const endNodeId of endNodeIds) {
      const route = findSplineRoadPath(network, startNodeId, endNodeId);
      if (!route?.length) continue;
      const length = route.reduce((total, step) => total + (network.segments[step.segmentId]?.length ?? 0), 0);
      if (!best || length < best.length) best = { route, startNodeId, endNodeId, length };
    }
  }
  return best;
}

function getBuildingRoadNodes(building: PlacedBuilding, network: RoadNetwork): string[] {
  const segment = building.connectedRoadId ? network.segments[building.connectedRoadId] : null;
  if (!segment || segment.type === 'rail_track' || segment.type === 'road_pedestrian') return [];
  return [segment.nodeA, segment.nodeB].filter((id) => Boolean(network.nodes[id]));
}

function getRoutePosition(
  route: SegmentTraversal[],
  network: RoadNetwork,
  distance: number
): { stepIndex: number; distAlongSeg: number } {
  let remaining = distance;
  for (let i = 0; i < route.length; i++) {
    const segment = network.segments[route[i].segmentId];
    if (!segment) continue;
    if (remaining < segment.length || i === route.length - 1) {
      return { stepIndex: i, distAlongSeg: Math.min(remaining, segment.length) };
    }
    remaining -= segment.length;
  }
  return { stepIndex: 0, distAlongSeg: 0 };
}

function calculateLiveTrafficSnapshot(
  vehicles: SplineVehicleAgent[],
  network: RoadNetwork,
  weatherCapacityMultiplier: number
): LiveTrafficSnapshot {
  const vehiclesBySegment = new Map<string, number>();
  let activeVehicles = 0;
  for (const vehicle of vehicles) {
    if (vehicle.completed) continue;
    const segmentId = vehicle.route[vehicle.stepIndex]?.segmentId;
    if (!segmentId || !network.segments[segmentId]) continue;
    activeVehicles += 1;
    vehiclesBySegment.set(segmentId, (vehiclesBySegment.get(segmentId) ?? 0) + 1);
  }

  const roadCongestion: Record<string, number> = {};
  let weightedFlow = 0;
  let totalLength = 0;
  let congestedRoads = 0;
  for (const segment of Object.values(network.segments)) {
    const profile = getRoadProfile(segment.type);
    if (segment.type === 'rail_track' || profile.isPedestrian) continue;
    const capacity =
      profile.baseCapacity *
      (segment.laneCount / Math.max(1, profile.defaultLanes)) *
      segment.widthScale *
      Math.max(0.5, weatherCapacityMultiplier);
    const congestion = Math.min(1, (vehiclesBySegment.get(segment.id) ?? 0) / Math.max(1, capacity));
    roadCongestion[segment.id] = Number(congestion.toFixed(2));
    if (congestion >= 0.72) congestedRoads += 1;
    weightedFlow += (1 - congestion * 0.85) * 100 * segment.length;
    totalLength += segment.length;
  }

  return {
    avgFlow: totalLength > 0 ? Math.round(weightedFlow / totalLength) : 100,
    congestedRoads,
    activeVehicles,
    roadCongestion,
  };
}

export const TrafficAndCitizens: React.FC<TrafficAndCitizensProps> = ({
  roadNetwork,
  buildings,
  nightFactor,
  weather,
  roadCongestion,
  paused = false,
  followVehicleId,
  onFollowPose,
  onTrafficUpdate,
  undergroundView = false,
}) => {
  const vehicleRefs = useRef<Array<THREE.Group | null>>([]);
  const citizenRefs = useRef<Array<THREE.Group | null>>([]);
  const trafficUpdateElapsed = useRef(1);
  const lastTrafficSignature = useRef('');
  const tempPos = useMemo(() => new THREE.Vector3(), []);
  const tempDir = useMemo(() => new THREE.Vector3(), []);

  const weatherMult = getWeatherModifiers(weather).trafficSpeedMultiplier;

  // Build continuous spline-following vehicle routes via BFS on RoadNetwork
  const vehicles = useMemo<SplineVehicleAgent[]>(() => {
    const homes = buildings
      .filter((building) => BUILDING_CATALOG[building.type].housing > 0)
      .map((building) => ({ building, nodes: getBuildingRoadNodes(building, roadNetwork) }))
      .filter((entry) => entry.nodes.length > 0);
    const workplaces = buildings
      .filter((building) => BUILDING_CATALOG[building.type].jobs > 0 && BUILDING_CATALOG[building.type].housing === 0)
      .map((building) => ({ building, nodes: getBuildingRoadNodes(building, roadNetwork) }))
      .filter((entry) => entry.nodes.length > 0);
    if (!homes.length || !workplaces.length) return [];

    const residentCapacity = homes.reduce((total, { building }) => {
      const def = BUILDING_CATALOG[building.type];
      return total + def.housing * (1 + (building.level - 1) * 0.45);
    }, 0);
    const jobCapacity = workplaces.reduce((total, { building }) => {
      const def = BUILDING_CATALOG[building.type];
      return total + def.jobs * (1 + (building.level - 1) * 0.45);
    }, 0);
    const targetCount = Math.min(48, Math.max(1, Math.ceil(Math.min(residentCapacity, jobCapacity) / 18)));
    const result: SplineVehicleAgent[] = [];

    for (let i = 0; i < targetCount; i++) {
      const origin = homes[i % homes.length];
      const destination = workplaces[(i * 3 + Math.floor(i / homes.length)) % workplaces.length];
      const outbound = findBuildingRoadRoute(roadNetwork, origin.nodes, destination.nodes);
      if (!outbound) continue;

      const returnTrip = findBuildingRoadRoute(roadNetwork, [outbound.endNodeId], origin.nodes);
      const route = returnTrip ? [...outbound.route, ...returnTrip.route] : outbound.route;
      const repeatRoute = Boolean(returnTrip);
      const position = getRoutePosition(route, roadNetwork, (outbound.length + (returnTrip?.length ?? 0)) * (i / targetCount));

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
        stepIndex: position.stepIndex,
        distAlongSeg: position.distAlongSeg,
        repeatRoute,
        completed: false,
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
      if (v.completed) {
        grp.visible = false;
        continue;
      }
      grp.visible = true;

      let step = v.route[v.stepIndex];
      let seg = roadNetwork.segments[step.segmentId];
      if (!seg || seg.length < 0.2) {
        v.completed = true;
        continue;
      }
      const tunnelVisible = !undergroundView || isTunnelSegment(seg);
      grp.visible = tunnelVisible;

      const profile = getRoadProfile(seg.type);
      const cong = roadCongestion[seg.id] ?? 0;
      const congSlowdown = Math.max(0.32, 1 - cong * 0.62);
      const roadSpeedMult = profile.baseSpeed;

      v.distAlongSeg += stepDelta * v.baseSpeed * roadSpeedMult * congSlowdown * weatherMult;
      let guard = 0;
      while (v.distAlongSeg >= seg.length && guard < 4) {
        if (v.stepIndex === v.route.length - 1 && !v.repeatRoute) {
          v.distAlongSeg = seg.length;
          v.completed = true;
          break;
        }
        v.distAlongSeg -= seg.length;
        v.stepIndex = (v.stepIndex + 1) % v.route.length;
        step = v.route[v.stepIndex];
        seg = roadNetwork.segments[step.segmentId];
        if (!seg || seg.length < 0.2) {
          v.completed = true;
          break;
        }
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

      if (tunnelVisible && followVehicleId === v.id && onFollowPose) {
        tempPos.set(px, py + 0.28, pz);
        tempDir.set(dirX, 0, dirZ);
        onFollowPose(tempPos, tempDir);
      }
    }

    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      const grp = citizenRefs.current[i];
      if (!grp) continue;
      grp.visible = !undergroundView;
      if (undergroundView) continue;
      const angle = clock.elapsedTime * c.speed + c.phase;
      grp.position.set(
        c.baseX + Math.cos(angle) * c.radius,
        c.baseY + 0.08 + Math.abs(Math.sin(angle * 4)) * 0.025,
        c.baseZ + Math.sin(angle) * c.radius
      );
      grp.rotation.y = -angle;
    }

    if (onTrafficUpdate) {
      trafficUpdateElapsed.current += delta;
      if (trafficUpdateElapsed.current >= 1) {
        trafficUpdateElapsed.current = 0;
        const snapshot = calculateLiveTrafficSnapshot(vehicles, roadNetwork, weatherMult);
        const signature = `${snapshot.activeVehicles}:${snapshot.avgFlow}:${snapshot.congestedRoads}:${Object.entries(
          snapshot.roadCongestion
        )
          .map(([id, value]) => `${id}=${value}`)
          .join(',')}`;
        if (signature !== lastTrafficSignature.current) {
          lastTrafficSignature.current = signature;
          onTrafficUpdate(snapshot);
        }
      }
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
