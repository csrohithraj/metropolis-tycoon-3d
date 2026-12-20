import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BUILDING_CATALOG } from '../data/buildings';
import { gridToWorld, isRoadEntity } from '../systems/grid';
import { PlacedEntity } from '../types/game';

interface AnimatedLifeProps {
  entities: PlacedEntity[];
  nightFactor: number;
  paused?: boolean;
}

interface VehicleAgent {
  id: number;
  color: string;
  speed: number;
  length: number;
  laneOffset: number;
  path: Array<[number, number]>;
  progress: number;
}

interface CitizenAgent {
  id: number;
  color: string;
  baseX: number;
  baseZ: number;
  radius: number;
  speed: number;
  phase: number;
}

const CAR_COLORS = ['#ef4444', '#3b82f6', '#facc15', '#f8fafc', '#10b981', '#f97316', '#a855f7'];
const CITIZEN_COLORS = ['#f43f5e', '#38bdf8', '#facc15', '#34d399', '#e879f9', '#fb923c'];

export const AnimatedLife: React.FC<AnimatedLifeProps> = ({ entities, nightFactor, paused = false }) => {
  const vehicleRefs = useRef<Array<THREE.Group | null>>([]);
  const citizenRefs = useRef<Array<THREE.Mesh | null>>([]);

  const vehicles = useMemo<VehicleAgent[]>(() => {
    const roadCells = entities.filter((e) => isRoadEntity(e));
    if (roadCells.length < 2) return [];

    const byKey = new Map<string, PlacedEntity>();
    for (const r of roadCells) {
      byKey.set(`${r.gx},${r.gz}`, r);
    }

    const dirs: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    const maxVehicles = Math.min(26, Math.max(2, Math.floor(roadCells.length / 2.2)));
    const result: VehicleAgent[] = [];

    for (let i = 0; i < maxVehicles; i++) {
      const start = roadCells[(i * 7 + 3) % roadCells.length];
      const path: Array<[number, number]> = [[start.gx, start.gz]];
      let cx = start.gx;
      let cz = start.gz;
      let prevDx = 0;
      let prevDz = 0;

      for (let step = 0; step < 12; step++) {
        const candidates: Array<[number, number]> = [];
        for (const [dx, dz] of dirs) {
          if (byKey.has(`${cx + dx},${cz + dz}`)) {
            candidates.push([dx, dz]);
          }
        }
        if (candidates.length === 0) break;
        // Prefer continuing straight or turning rather than immediate U-turn
        const nonReverse = candidates.filter(([dx, dz]) => !(dx === -prevDx && dz === -prevDz));
        const pool = nonReverse.length > 0 ? nonReverse : candidates;
        const pick = pool[(i + step * 3) % pool.length];
        cx += pick[0];
        cz += pick[1];
        prevDx = pick[0];
        prevDz = pick[1];
        path.push([cx, cz]);
      }

      // Make round-trip loop if path didn't close
      if (path.length >= 2) {
        const rev = [...path].reverse().slice(1);
        const fullPath = [...path, ...rev];
        result.push({
          id: i,
          color: CAR_COLORS[i % CAR_COLORS.length],
          speed: 1.55 + (i % 5) * 0.25,
          length: i % 6 === 0 ? 0.62 : 0.44, // Occasional little city bus/van
          laneOffset: 0.26,
          path: fullPath,
          progress: (i * 1.7) % (fullPath.length - 1),
        });
      }
    }

    return result;
  }, [entities]);

  const citizens = useMemo<CitizenAgent[]>(() => {
    const spots = entities.filter((e) => {
      const def = BUILDING_CATALOG[e.type];
      return def.serviceType === 'park' || def.serviceType === 'decor' || def.category === 'commercial';
    });
    if (spots.length === 0) return [];
    const maxCitizens = Math.min(28, spots.length * 2);
    return Array.from({ length: maxCitizens }, (_, i) => {
      const spot = spots[i % spots.length];
      const [wx, , wz] = gridToWorld(spot.gx, spot.gz);
      return {
        id: i,
        color: CITIZEN_COLORS[i % CITIZEN_COLORS.length],
        baseX: wx,
        baseZ: wz,
        radius: 0.46 + (i % 3) * 0.14,
        speed: 0.5 + (i % 4) * 0.18,
        phase: i * 1.37,
      };
    });
  }, [entities]);

  useFrame(({ clock }, delta) => {
    const stepDelta = paused ? 0 : Math.min(delta, 0.08);

    // Move vehicles smoothly along road segments with right-hand lane offset
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const mesh = vehicleRefs.current[i];
      if (!mesh || v.path.length < 2) continue;

      const maxIdx = v.path.length - 1;
      v.progress = (v.progress + stepDelta * v.speed) % maxIdx;
      const segIdx = Math.floor(v.progress);
      const frac = v.progress - segIdx;

      const [ax, az] = v.path[segIdx];
      const [bx, bz] = v.path[segIdx + 1];
      const [awx, , awz] = gridToWorld(ax, az);
      const [bwx, , bwz] = gridToWorld(bx, bz);

      const dx = bwx - awx;
      const dz = bwz - awz;
      const len = Math.hypot(dx, dz) || 1;
      const dirX = dx / len;
      const dirZ = dz / len;
      // Right-hand perpendicular offset
      const rightX = -dirZ * v.laneOffset;
      const rightZ = dirX * v.laneOffset;

      mesh.position.set(
        awx + dx * frac + rightX,
        0.15,
        awz + dz * frac + rightZ
      );
      mesh.rotation.y = Math.atan2(dirX, dirZ);
    }

    // Strolling citizens
    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      const m = citizenRefs.current[i];
      if (!m) continue;
      const angle = clock.elapsedTime * c.speed + c.phase;
      m.position.set(
        c.baseX + Math.cos(angle) * c.radius,
        0.18 + Math.abs(Math.sin(angle * 4)) * 0.03,
        c.baseZ + Math.sin(angle) * c.radius
      );
    }
  });

  const headlightIntensity = nightFactor > 0.25 ? nightFactor * 2.2 : 0;

  return (
    <group>
      {vehicles.map((v, idx) => (
        <group
          key={v.id}
          ref={(el) => {
            vehicleRefs.current[idx] = el;
          }}
        >
          {/* Chassis */}
          <mesh castShadow position={[0, 0.05, 0]}>
            <boxGeometry args={[0.24, 0.12, v.length]} />
            <meshStandardMaterial color={v.color} roughness={0.45} metalness={0.25} />
          </mesh>
          {/* Cabin */}
          <mesh castShadow position={[0, 0.14, -0.02]}>
            <boxGeometry args={[0.2, 0.1, v.length * 0.58]} />
            <meshStandardMaterial color="#e0f2fe" roughness={0.25} metalness={0.4} />
          </mesh>
          {/* Headlights */}
          <mesh position={[-0.07, 0.06, v.length / 2 + 0.01]}>
            <boxGeometry args={[0.05, 0.04, 0.02]} />
            <meshStandardMaterial
              color="#fef9c3"
              emissive="#fef08a"
              emissiveIntensity={headlightIntensity}
            />
          </mesh>
          <mesh position={[0.07, 0.06, v.length / 2 + 0.01]}>
            <boxGeometry args={[0.05, 0.04, 0.02]} />
            <meshStandardMaterial
              color="#fef9c3"
              emissive="#fef08a"
              emissiveIntensity={headlightIntensity}
            />
          </mesh>
          {/* Taillights */}
          <mesh position={[0, 0.06, -v.length / 2 - 0.01]}>
            <boxGeometry args={[0.18, 0.035, 0.02]} />
            <meshStandardMaterial
              color="#ef4444"
              emissive="#ef4444"
              emissiveIntensity={headlightIntensity * 0.7}
            />
          </mesh>
        </group>
      ))}

      {citizens.map((c, idx) => (
        <mesh
          key={c.id}
          ref={(el) => {
            citizenRefs.current[idx] = el;
          }}
        >
          <capsuleGeometry args={[0.05, 0.12, 4, 6]} />
          <meshStandardMaterial color={c.color} roughness={0.75} />
        </mesh>
      ))}
    </group>
  );
};
