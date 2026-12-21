import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { WORLD_HALF } from '../data/constants';
import {
  WATER_LEVEL,
  generateWorldNatureProps,
  sampleTerrainWorld,
} from '../systems/terrain';
import { getSeasonFoliagePalette } from '../systems/weather';
import { MapId, QualityLevel, SeasonKind } from '../types/game';
import { computeNightFactor, getSharedTextures } from './textures';

interface TerrainProps {
  mapId: MapId;
  timeOfDay: number;
  season: SeasonKind;
  quality: QualityLevel;
}

const TERRAIN_SPAN = 188;
const TERRAIN_SEGMENTS = 84;

export const Terrain: React.FC<TerrainProps> = ({ mapId, timeOfDay, season, quality }) => {
  const waterRef = useRef<THREE.Mesh>(null);
  const pineRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const leafRef = useRef<THREE.InstancedMesh>(null);
  const rockRef = useRef<THREE.InstancedMesh>(null);
  const nightFactor = computeNightFactor(timeOfDay);
  const textures = useMemo(() => getSharedTextures(), []);

  // Build sculpted vertex-colored terrain geometry directly from pure map heightfield
  const terrainGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(TERRAIN_SPAN, TERRAIN_SPAN, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();

    const grassLow = new THREE.Color(season === 'autumn' ? '#8ea055' : season === 'winter' ? '#95a5a0' : '#589c52');
    const grassHigh = new THREE.Color(season === 'autumn' ? '#a59e50' : season === 'winter' ? '#a6b5b0' : '#6db05e');
    const sandColor = new THREE.Color('#d2c097');
    const seaFloor = new THREE.Color('#3d6a78');
    const hillColor = new THREE.Color(season === 'winter' ? '#8a999a' : '#4a7a53');
    const rockColor = new THREE.Color(season === 'winter' ? '#cbd5e1' : '#7a807d');

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      const sample = sampleTerrainWorld(wx, wz, mapId);
      pos.setY(i, sample.height);

      if (sample.isWater) {
        c.copy(seaFloor).lerp(sandColor, Math.max(0, (sample.height + 1.4) / 1.1) * 0.4);
      } else if (sample.isBeach) {
        c.copy(sandColor);
      } else if (sample.height > 3.8) {
        c.copy(rockColor);
      } else if (sample.height > 1.8) {
        c.copy(hillColor).lerp(rockColor, Math.min(1, (sample.height - 1.8) / 2.6) * 0.5);
      } else {
        c.copy(grassLow).lerp(grassHigh, Math.min(1, Math.max(0, sample.height / 1.6)));
      }

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [mapId, season]);

  const natureProps = useMemo(() => generateWorldNatureProps(mapId), [mapId]);
  const foliagePalette = useMemo(() => getSeasonFoliagePalette(season), [season]);

  const pines = useMemo(() => natureProps.filter((p) => p.kind === 'pine'), [natureProps]);
  const broads = useMemo(() => natureProps.filter((p) => p.kind === 'broadleaf'), [natureProps]);
  const rocks = useMemo(() => natureProps.filter((p) => p.kind === 'rock'), [natureProps]);

  // Populate instanced nature meshes (hundreds of trees & boulders in 4 draw calls!)
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const qualityMult = quality === 'low' ? 0.55 : quality === 'medium' ? 0.8 : 1;

    if (pineRef.current && trunkRef.current) {
      const pCount = Math.floor(pines.length * qualityMult);
      for (let i = 0; i < pCount; i++) {
        const p = pines[i];
        dummy.position.set(p.x, p.y + 1.35 * p.scale, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(p.scale, p.scale * 1.15, p.scale);
        dummy.updateMatrix();
        pineRef.current.setMatrixAt(i, dummy.matrix);
        color.set(foliagePalette[p.colorVariant % foliagePalette.length]);
        pineRef.current.setColorAt(i, color);
      }
      pineRef.current.count = pCount;
      pineRef.current.instanceMatrix.needsUpdate = true;
      if (pineRef.current.instanceColor) pineRef.current.instanceColor.needsUpdate = true;

      const tCount = Math.floor((pines.length + broads.length) * qualityMult);
      let idx = 0;
      for (let i = 0; i < pCount; i++) {
        const p = pines[i];
        dummy.position.set(p.x, p.y + 0.45 * p.scale, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(p.scale, p.scale, p.scale);
        dummy.updateMatrix();
        trunkRef.current.setMatrixAt(idx++, dummy.matrix);
      }
      const bCount = Math.floor(broads.length * qualityMult);
      for (let i = 0; i < bCount; i++) {
        const b = broads[i];
        dummy.position.set(b.x, b.y + 0.48 * b.scale, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.scale, b.scale, b.scale);
        dummy.updateMatrix();
        trunkRef.current.setMatrixAt(idx++, dummy.matrix);
      }
      trunkRef.current.count = Math.min(idx, tCount);
      trunkRef.current.instanceMatrix.needsUpdate = true;
    }

    if (leafRef.current) {
      const bCount = Math.floor(broads.length * qualityMult);
      for (let i = 0; i < bCount; i++) {
        const b = broads[i];
        dummy.position.set(b.x, b.y + 1.25 * b.scale, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.scale, b.scale * 0.9, b.scale);
        dummy.updateMatrix();
        leafRef.current.setMatrixAt(i, dummy.matrix);
        color.set(foliagePalette[(b.colorVariant + 1) % foliagePalette.length]);
        leafRef.current.setColorAt(i, color);
      }
      leafRef.current.count = bCount;
      leafRef.current.instanceMatrix.needsUpdate = true;
      if (leafRef.current.instanceColor) leafRef.current.instanceColor.needsUpdate = true;
    }

    if (rockRef.current) {
      const rCount = Math.floor(rocks.length * qualityMult);
      for (let i = 0; i < rCount; i++) {
        const r = rocks[i];
        dummy.position.set(r.x, r.y + 0.25 * r.scale, r.z);
        dummy.rotation.set(0.2 * i, r.rotY, 0.1 * i);
        dummy.scale.set(r.scale * 1.4, r.scale * 0.85, r.scale * 1.15);
        dummy.updateMatrix();
        rockRef.current.setMatrixAt(i, dummy.matrix);
      }
      rockRef.current.count = rCount;
      rockRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [pines, broads, rocks, foliagePalette, quality]);

  // Distant coastal mountains framing horizon
  const mountains = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => {
        const angle = (i / 24) * Math.PI * 2;
        const r = 112 + ((i * 19) % 34);
        return {
          x: Math.cos(angle) * r,
          z: Math.sin(angle) * r,
          rad: 22 + ((i * 9) % 16),
          h: 16 + ((i * 13) % 24),
          color: i % 2 === 0 ? '#4d6f61' : '#3d5c54',
        };
      }),
    []
  );

  // Distant skyline silhouette across the bay
  const distantTowers = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const angle = -Math.PI * 0.88 + (i / 21) * Math.PI * 0.78;
        const dist = 122 + (i % 3) * 6;
        return {
          x: Math.cos(angle) * dist,
          z: Math.sin(angle) * dist,
          w: 4 + (i % 4) * 1.6,
          d: 4 + ((i + 1) % 3) * 1.5,
          h: 14 + ((i * 11) % 24),
        };
      }),
    []
  );

  useFrame(({ clock }, delta) => {
    textures.waterBump.offset.x = (textures.waterBump.offset.x + delta * 0.015) % 1;
    textures.waterBump.offset.y = (textures.waterBump.offset.y + delta * 0.008) % 1;
    if (waterRef.current) {
      waterRef.current.position.y = WATER_LEVEL + Math.sin(clock.elapsedTime * 0.7) * 0.04;
    }
  });

  const waterColor = nightFactor > 0.5 ? '#0d2c4a' : mapId === 'twin_rivers' ? '#1e88b5' : '#1b7fb2';

  return (
    <group>
      {/* Main sculpted heightfield world */}
      <mesh receiveShadow geometry={terrainGeometry}>
        <meshStandardMaterial
          map={textures.grass}
          vertexColors
          roughness={0.93}
          metalness={0.02}
        />
      </mesh>

      {/* Regional incoming Southern Highway Bridge */}
      <group position={[0, 0.2, WORLD_HALF + 20]}>
        <mesh receiveShadow castShadow position={[0, 0, 0]}>
          <boxGeometry args={[4.4, 0.34, 42]} />
          <meshStandardMaterial map={textures.asphalt} color="#343d4b" roughness={0.88} />
        </mesh>
        <mesh position={[-2.35, 0.16, 0]}>
          <boxGeometry args={[0.35, 0.52, 42]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.78} />
        </mesh>
        <mesh position={[2.35, 0.16, 0]}>
          <boxGeometry args={[0.35, 0.52, 42]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.78} />
        </mesh>
        {Array.from({ length: 14 }, (_, i) => (
          <mesh key={i} position={[0, 0.19, -18 + i * 2.8]}>
            <boxGeometry args={[0.14, 0.02, 1.3]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
        ))}
        {[-12, -2, 8, 18].map((pz) => (
          <group key={pz} position={[0, -1.6, pz]}>
            <mesh position={[-1.5, 0, 0]}>
              <boxGeometry args={[0.65, 3.2, 0.9]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.85} />
            </mesh>
            <mesh position={[1.5, 0, 0]}>
              <boxGeometry args={[0.65, 3.2, 0.9]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.85} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Animated reflective bay / river water */}
      <mesh ref={waterRef} receiveShadow position={[0, WATER_LEVEL, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[420, 420]} />
        <meshStandardMaterial
          color={waterColor}
          bumpMap={textures.waterBump}
          bumpScale={0.04}
          roughness={nightFactor > 0.5 ? 0.16 : 0.22}
          metalness={0.32}
          transparent
          opacity={0.88}
        />
      </mesh>

      {/* Instanced forests & rocks */}
      <instancedMesh ref={trunkRef} args={[undefined, undefined, natureProps.length]} castShadow={quality !== 'low'}>
        <cylinderGeometry args={[0.1, 0.15, 0.9, 6]} />
        <meshStandardMaterial color="#6b4423" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={pineRef} args={[undefined, undefined, pines.length]} castShadow={quality !== 'low'}>
        <coneGeometry args={[0.76, 2.2, 7]} />
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={leafRef} args={[undefined, undefined, broads.length]} castShadow={quality !== 'low'}>
        <dodecahedronGeometry args={[0.74, 0]} />
        <meshStandardMaterial roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={rockRef} args={[undefined, undefined, rocks.length]}>
        <dodecahedronGeometry args={[0.65, 0]} />
        <meshStandardMaterial color="#7b848c" roughness={0.92} flatShading />
      </instancedMesh>

      {/* Horizon mountains */}
      {mountains.map((m, i) => (
        <mesh key={i} position={[m.x, m.h * 0.35 - 2.6, m.z]}>
          <coneGeometry args={[m.rad, m.h, 7]} />
          <meshStandardMaterial
            color={nightFactor > 0.5 ? '#1b2c36' : m.color}
            roughness={0.98}
            flatShading
          />
        </mesh>
      ))}

      {/* Distant across-the-bay skyline */}
      {distantTowers.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2 - 2.2, b.z]}>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshStandardMaterial
            color={nightFactor > 0.5 ? '#1a2740' : '#7b93ad'}
            emissive={nightFactor > 0.5 ? '#3b5780' : '#000000'}
            emissiveIntensity={nightFactor * 0.55}
            roughness={0.78}
          />
        </mesh>
      ))}
    </group>
  );
};
