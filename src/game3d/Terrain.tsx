import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GRID_SIZE, TILE_SIZE, WORLD_HALF } from '../data/constants';
import { computeNightFactor, getSharedTextures } from './textures';

interface TerrainProps {
  timeOfDay: number;
}

const BOARD_SIZE = GRID_SIZE * TILE_SIZE; // 48

export const Terrain: React.FC<TerrainProps> = ({ timeOfDay }) => {
  const waterRef = useRef<THREE.Mesh>(null);
  const nightFactor = computeNightFactor(timeOfDay);
  const textures = useMemo(() => getSharedTextures(), []);

  // Perimeter decorative pine trees outside the buildable grid
  const borderTrees = useMemo(() => {
    const arr: Array<{ x: number; z: number; h: number; s: number; shade: string }> = [];
    const shades = ['#2d6a4f', '#40916c', '#1b4332', '#3a7d44'];
    const rng = (n: number) => {
      const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    };

    for (let i = 0; i < 64; i++) {
      const side = i % 4;
      const along = -WORLD_HALF - 1.5 + rng(i * 3 + 1) * (BOARD_SIZE + 3);
      const offset = WORLD_HALF + 2.2 + rng(i * 3 + 2) * 3.6;
      // Leave space for the southern highway bridge
      if (side === 1 && Math.abs(along) < 4.5) continue;

      let x = 0;
      let z = 0;
      if (side === 0) {
        x = along;
        z = -offset;
      } else if (side === 1) {
        x = along;
        z = offset;
      } else if (side === 2) {
        x = -offset;
        z = along;
      } else {
        x = offset;
        z = along;
      }
      arr.push({
        x,
        z,
        h: 1.5 + rng(i * 5 + 3) * 1.6,
        s: 0.75 + rng(i * 7 + 4) * 0.65,
        shade: shades[i % shades.length],
      });
    }
    return arr;
  }, []);

  // Distant surrounding mountain hills for horizon framing
  const hills = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2;
        const r = 68 + ((i * 13) % 24);
        const radius = 14 + ((i * 7) % 10);
        const height = 8 + ((i * 11) % 14);
        return {
          x: Math.cos(angle) * r,
          z: Math.sin(angle) * r,
          radius,
          height,
          color: i % 2 === 0 ? '#4d7c5c' : '#3d6952',
        };
      }),
    []
  );

  // Distant skyline silhouette across the bay (north-west & north-east)
  const distantTowers = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => {
        const angle = -Math.PI * 0.85 + (i / 15) * Math.PI * 0.7;
        const dist = 78 + (i % 3) * 5;
        return {
          x: Math.cos(angle) * dist,
          z: Math.sin(angle) * dist,
          w: 3.5 + (i % 4) * 1.4,
          d: 3.5 + ((i + 1) % 3) * 1.5,
          h: 9 + ((i * 9) % 18),
        };
      }),
    []
  );

  useFrame(({ clock }) => {
    if (waterRef.current) {
      waterRef.current.position.y = -1.35 + Math.sin(clock.elapsedTime * 0.8) * 0.06;
    }
  });

  const waterColor = nightFactor > 0.5 ? '#0f2d4c' : '#2589bd';

  return (
    <group>
      {/* Main buildable island grass surface */}
      <mesh receiveShadow position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[BOARD_SIZE, BOARD_SIZE]} />
        <meshStandardMaterial map={textures.grass} roughness={0.94} metalness={0.02} />
      </mesh>

      {/* Outer meadow apron framing the buildable grid */}
      <mesh receiveShadow position={[0, -0.08, 0]}>
        <boxGeometry args={[BOARD_SIZE + 14, 0.25, BOARD_SIZE + 14]} />
        <meshStandardMaterial color="#4f8846" roughness={0.95} />
      </mesh>

      {/* Crisp stone/earth island foundation skirt */}
      <mesh receiveShadow position={[0, -0.95, 0]}>
        <boxGeometry args={[BOARD_SIZE + 15.2, 1.55, BOARD_SIZE + 15.2]} />
        <meshStandardMaterial color="#8b7d6b" roughness={0.95} />
      </mesh>

      {/* Sandy coastal rim right at water level */}
      <mesh receiveShadow position={[0, -1.45, 0]}>
        <boxGeometry args={[BOARD_SIZE + 18, 0.55, BOARD_SIZE + 18]} />
        <meshStandardMaterial color="#cbb994" roughness={0.95} />
      </mesh>

      {/* Subtle border curb framing the exact buildable 24x24 zone */}
      <group>
        {[
          { p: [0, 0.03, -WORLD_HALF - 0.15], s: [BOARD_SIZE + 0.6, 0.08, 0.3] },
          { p: [0, 0.03, WORLD_HALF + 0.15], s: [BOARD_SIZE + 0.6, 0.08, 0.3] },
          { p: [-WORLD_HALF - 0.15, 0.03, 0], s: [0.3, 0.08, BOARD_SIZE + 0.6] },
          { p: [WORLD_HALF + 0.15, 0.03, 0], s: [0.3, 0.08, BOARD_SIZE + 0.6] },
        ].map((edge, idx) => (
          <mesh key={idx} position={edge.p as [number, number, number]} receiveShadow>
            <boxGeometry args={edge.s as [number, number, number]} />
            <meshStandardMaterial color="#b4c0a8" roughness={0.85} />
          </mesh>
        ))}
      </group>

      {/* Scenic Southern Approach Highway Bridge */}
      <group position={[0, 0, WORLD_HALF + 14]}>
        {/* Bridge deck */}
        <mesh receiveShadow castShadow position={[0, -0.02, 0]}>
          <boxGeometry args={[3.4, 0.28, 28]} />
          <meshStandardMaterial color="#3b4252" roughness={0.88} />
        </mesh>
        {/* Bridge sidewalks */}
        <mesh receiveShadow position={[-1.9, 0.06, 0]}>
          <boxGeometry args={[0.45, 0.34, 28]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.8} />
        </mesh>
        <mesh receiveShadow position={[1.9, 0.06, 0]}>
          <boxGeometry args={[0.45, 0.34, 28]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.8} />
        </mesh>
        {/* Dashed yellow highway centerlines */}
        {Array.from({ length: 10 }, (_, i) => (
          <mesh key={i} position={[0, 0.13, -12 + i * 2.6]}>
            <boxGeometry args={[0.14, 0.02, 1.3]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
        ))}
        {/* Bridge piers into the bay */}
        {[-5, 4, 13].map((pz) => (
          <group key={pz} position={[0, -1.2, pz]}>
            <mesh position={[-1.3, 0, 0]}>
              <boxGeometry args={[0.6, 2.2, 0.8]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.9} />
            </mesh>
            <mesh position={[1.3, 0, 0]}>
              <boxGeometry args={[0.6, 2.2, 0.8]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.9} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Shimmering surrounding bay/water */}
      <mesh ref={waterRef} receiveShadow position={[0, -1.35, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[360, 360]} />
        <meshStandardMaterial
          color={waterColor}
          roughness={0.22}
          metalness={0.25}
          transparent
          opacity={0.92}
        />
      </mesh>

      {/* Perimeter pine trees */}
      {borderTrees.map((t, idx) => (
        <group key={idx} position={[t.x, 0.04, t.z]} scale={t.s}>
          <mesh castShadow position={[0, t.h * 0.25, 0]}>
            <cylinderGeometry args={[0.1, 0.14, t.h * 0.5, 6]} />
            <meshStandardMaterial color="#6b4423" roughness={0.95} />
          </mesh>
          <mesh castShadow position={[0, t.h * 0.65, 0]}>
            <coneGeometry args={[0.72, t.h * 0.9, 7]} />
            <meshStandardMaterial color={t.shade} roughness={0.85} />
          </mesh>
          <mesh castShadow position={[0, t.h * 1.05, 0]}>
            <coneGeometry args={[0.48, t.h * 0.68, 7]} />
            <meshStandardMaterial color={t.shade} roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* Surrounding low-poly hills */}
      {hills.map((h, i) => (
        <mesh key={i} position={[h.x, -1.8, h.z]}>
          <coneGeometry args={[h.radius, h.height, 7]} />
          <meshStandardMaterial
            color={nightFactor > 0.5 ? '#203630' : h.color}
            roughness={0.98}
            flatShading
          />
        </mesh>
      ))}

      {/* Distant bay skyline silhouette */}
      {distantTowers.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2 - 1.8, b.z]}>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshStandardMaterial
            color={nightFactor > 0.5 ? '#1c2a42' : '#7b93ad'}
            emissive={nightFactor > 0.5 ? '#334c70' : '#000000'}
            emissiveIntensity={nightFactor * 0.45}
            roughness={0.8}
          />
        </mesh>
      ))}
    </group>
  );
};
