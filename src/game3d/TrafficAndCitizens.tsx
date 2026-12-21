import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BUILDING_CATALOG } from '../data/buildings';
import { cellKey, gridToWorld } from '../systems/grid';
import { buildRoadGraph, findNearestRoadKey, findRoadPath } from '../systems/roadGraph';
import { getBuildSurfaceY } from '../systems/terrain';
import { getWeatherModifiers } from '../systems/weather';
import { MapId, PlacedEntity, WeatherKind } from '../types/game';

interface TrafficAndCitizensProps {
  entities: PlacedEntity[];
  mapId: MapId;
  nightFactor: number;
  weather: WeatherKind;
  roadCongestion: Record<string, number>;
  paused?: boolean;
  followVehicleId: number | null;
  onFollowPose?: (pos: THREE.Vector3, dir: THREE.Vector3) => void;
}

type VehicleKind = 'car' | 'taxi' | 'bus' | 'van' | 'truck' | 'emergency';

interface VehicleAgent {
  id: number;
  kind: VehicleKind;
  color: string;
  baseSpeed: number;
  length: number;
  width: number;
  height: number;
  laneOffset: number;
  path: Array<[number, number]>;
  progress: number;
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
  entities,
  mapId,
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

  // Build REAL pathfinding vehicle trips between actual homes, jobs, shops & depots!
  const vehicles = useMemo<VehicleAgent[]>(() => {
    const graph = buildRoadGraph(entities);
    if (graph.keys.length < 2) return [];

    const tripNodes = entities.filter((e) => {
      const def = BUILDING_CATALOG[e.type];
      return (
        def.category === 'residential' ||
        def.category === 'commercial' ||
        def.category === 'industrial' ||
        def.serviceType === 'transit_bus' ||
        def.serviceType === 'fire' ||
        def.serviceType === 'police' ||
        def.serviceType === 'hospital'
      );
    });

    const nodeRoadKeys: string[] = [];
    for (const n of tripNodes) {
      const rk = findNearestRoadKey(n.gx, n.gz, graph);
      if (rk) nodeRoadKeys.push(rk);
    }

    const endpoints = nodeRoadKeys.length >= 2 ? nodeRoadKeys : graph.keys;
    const targetCount = Math.min(44, Math.max(3, Math.floor(graph.keys.length * 0.48)));
    const result: VehicleAgent[] = [];

    for (let i = 0; i < targetCount; i++) {
      const startKey = endpoints[(i * 5) % endpoints.length];
      const endKey = endpoints[(i * 7 + 3) % endpoints.length];
      const rawPath = findRoadPath(graph, startKey, endKey);
      let path = rawPath;

      if (!path || path.length < 2) {
        // Fallback random walk on connected subgraph
        const startNode = graph.nodes.get(startKey)!;
        path = [[startNode.gx, startNode.gz]];
        let cur = startNode;
        for (let step = 0; step < 10 && cur.neighbors.length > 0; step++) {
          const nextKey = cur.neighbors[(i + step * 3) % cur.neighbors.length];
          cur = graph.nodes.get(nextKey)!;
          path.push([cur.gx, cur.gz]);
        }
      }
      if (path.length < 2) continue;

      const fullPath = [...path, ...[...path].reverse().slice(1)];
      let kind: VehicleKind = 'car';
      let color = CAR_COLORS[i % CAR_COLORS.length];
      let length = 0.46;
      let width = 0.24;
      let height = 0.13;
      let baseSpeed = 1.65 + (i % 5) * 0.22;

      if (i % 9 === 0) {
        kind = 'bus';
        color = '#f59e0b';
        length = 0.86;
        width = 0.28;
        height = 0.24;
        baseSpeed = 1.35;
      } else if (i % 7 === 0) {
        kind = 'taxi';
        color = '#facc15';
      } else if (i % 8 === 0) {
        kind = 'truck';
        color = '#e2e8f0';
        length = 0.78;
        width = 0.28;
        height = 0.22;
        baseSpeed = 1.25;
      } else if (i % 11 === 0) {
        kind = 'emergency';
        color = i % 2 === 0 ? '#ef4444' : '#f8fafc';
        length = 0.56;
        height = 0.18;
        baseSpeed = 2.2;
      } else if (i % 5 === 0) {
        kind = 'van';
        color = '#cbd5e1';
        length = 0.58;
        height = 0.18;
      }

      result.push({
        id: i,
        kind,
        color,
        baseSpeed,
        length,
        width,
        height,
        laneOffset: 0.28,
        path: fullPath,
        progress: (i * 1.47) % (fullPath.length - 1),
      });
    }

    return result;
  }, [entities]);

  // Purposeful strolling citizens near parks, plazas, transit stops, and commercial storefronts
  const citizens = useMemo<CitizenAgent[]>(() => {
    const spots = entities.filter((e) => {
      const def = BUILDING_CATALOG[e.type];
      return (
        def.serviceType === 'park' ||
        def.serviceType === 'decor' ||
        def.serviceType === 'transit_bus' ||
        def.serviceType === 'transit_metro' ||
        def.category === 'commercial'
      );
    });
    const max = Math.min(36, spots.length * 2);
    return Array.from({ length: max }, (_, i) => {
      const s = spots[i % spots.length];
      const [wx, , wz] = gridToWorld(s.gx, s.gz);
      const y = getBuildSurfaceY(s.gx, s.gz, mapId, Boolean(s.isBridge));
      return {
        id: i,
        color: CITIZEN_COLORS[i % CITIZEN_COLORS.length],
        baseX: wx,
        baseY: y,
        baseZ: wz,
        radius: 0.44 + (i % 3) * 0.16,
        speed: 0.55 + (i % 4) * 0.16,
        phase: i * 1.37,
      };
    });
  }, [entities, mapId]);

  useFrame(({ clock }, delta) => {
    const stepDelta = paused ? 0 : Math.min(delta, 0.08);

    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const grp = vehicleRefs.current[i];
      if (!grp || v.path.length < 2) continue;

      const curIdx = Math.floor(v.progress);
      const [cx, cz] = v.path[curIdx];
      const cong = roadCongestion[cellKey(cx, cz)] ?? 0;
      const congSlowdown = Math.max(0.32, 1 - cong * 0.65);

      const maxIdx = v.path.length - 1;
      v.progress = (v.progress + stepDelta * v.baseSpeed * congSlowdown * weatherMult) % maxIdx;
      const segIdx = Math.floor(v.progress);
      const frac = v.progress - segIdx;

      const [ax, az] = v.path[segIdx];
      const [bx, bz] = v.path[segIdx + 1];
      const [awx, , awz] = gridToWorld(ax, az);
      const [bwx, , bwz] = gridToWorld(bx, bz);
      const ay = getBuildSurfaceY(ax, az, mapId, true);
      const by = getBuildSurfaceY(bx, bz, mapId, true);

      const dx = bwx - awx;
      const dz = bwz - awz;
      const len = Math.hypot(dx, dz) || 1;
      const dirX = dx / len;
      const dirZ = dz / len;
      const rightX = -dirZ * v.laneOffset;
      const rightZ = dirX * v.laneOffset;

      const px = awx + dx * frac + rightX;
      const py = THREE.MathUtils.lerp(ay, by, frac) + 0.11;
      const pz = awz + dz * frac + rightZ;

      grp.position.set(px, py, pz);
      grp.rotation.y = Math.atan2(dirX, dirZ);

      if (followVehicleId === v.id && onFollowPose) {
        tempPos.set(px, py + 0.25, pz);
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
        c.baseY + 0.1 + Math.abs(Math.sin(angle * 4)) * 0.025,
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
          <mesh position={[0, v.height + 0.045, v.kind === 'truck' ? v.length * 0.24 : -0.02]}>
            <boxGeometry args={[v.width * 0.86, v.kind === 'bus' ? 0.08 : 0.1, v.kind === 'truck' ? 0.22 : v.length * 0.56]} />
            <meshStandardMaterial color="#bae6fd" roughness={0.2} metalness={0.5} />
          </mesh>
          {/* Emergency flashing roof bar */}
          {v.kind === 'emergency' && (
            <mesh position={[0, v.height + 0.12, 0]}>
              <boxGeometry args={[0.16, 0.04, 0.06]} />
              <meshStandardMaterial color="#ef4444" emissive="#3b82f6" emissiveIntensity={2.5} />
            </mesh>
          )}
          {/* Headlights */}
          <mesh position={[-v.width * 0.3, v.height * 0.45, v.length / 2 + 0.01]}>
            <boxGeometry args={[0.055, 0.04, 0.02]} />
            <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={headlightIntensity} />
          </mesh>
          <mesh position={[v.width * 0.3, v.height * 0.45, v.length / 2 + 0.01]}>
            <boxGeometry args={[0.055, 0.04, 0.02]} />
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
            <cylinderGeometry args={[0.04, 0.05, 0.16, 6]} />
            <meshStandardMaterial color={c.color} roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.24, 0]}>
            <sphereGeometry args={[0.045, 7, 7]} />
            <meshStandardMaterial color="#fed7aa" roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
