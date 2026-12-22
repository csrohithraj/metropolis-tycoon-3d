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

// Wide continuous mainland terrain fading smoothly into horizon fog — zero floating board or cone islands
const TERRAIN_SPAN = 280;
const TERRAIN_SEGMENTS = 104;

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

    // Rich natural muted meadow palette (less neon/plastic than bright green)
    const grassLow = new THREE.Color(season === 'autumn' ? '#8c9652' : season === 'winter' ? '#98a6a2' : '#5f8f4e');
    const grassHigh = new THREE.Color(season === 'autumn' ? '#9d8f4a' : season === 'winter' ? '#a6b3af' : '#6c9c56');
    const meadowVar = new THREE.Color(season === 'autumn' ? '#7d8848' : season === 'winter' ? '#8e9c98' : '#548247');
    const sandColor = new THREE.Color('#cfc09a');
    const seaFloor = new THREE.Color('#355e6e');
    const hillColor = new THREE.Color(season === 'winter' ? '#7f8e90' : '#4a6f47');
    const rockColor = new THREE.Color(season === 'winter' ? '#cbd5e1' : '#747a74');

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      const sample = sampleTerrainWorld(wx, wz, mapId);
      pos.setY(i, sample.height);

      if (sample.isWater) {
        c.copy(seaFloor).lerp(sandColor, Math.max(0, (sample.height + 1.4) / 1.1) * 0.35);
      } else if (sample.isBeach) {
        c.copy(sandColor);
      } else if (sample.height > 4.2) {
        c.copy(rockColor);
      } else if (sample.height > 1.9) {
        c.copy(hillColor).lerp(rockColor, Math.min(1, (sample.height - 1.9) / 2.6) * 0.52);
      } else {
        const patch = 0.5 + 0.5 * Math.sin(wx * 0.09 + Math.cos(wz * 0.07) * 1.4);
        c.copy(grassLow)
          .lerp(grassHigh, Math.min(1, Math.max(0, sample.height / 1.8)))
          .lerp(meadowVar, patch * 0.25);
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

  // Populate instanced nature meshes (trees & boulders across natural surrounding hills)
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const qualityMult = quality === 'low' ? 0.55 : quality === 'medium' ? 0.8 : 1;

    if (pineRef.current && trunkRef.current) {
      const pCount = Math.floor(pines.length * qualityMult);
      for (let i = 0; i < pCount; i++) {
        const p = pines[i];
        dummy.position.set(p.x, p.y + 1.32 * p.scale, p.z);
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
        dummy.position.set(b.x, b.y + 1.22 * b.scale, b.z);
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
        dummy.position.set(r.x, r.y + 0.2 * r.scale, r.z);
        dummy.rotation.set(0.2 * i, r.rotY, 0.1 * i);
        dummy.scale.set(r.scale * 1.4, r.scale * 0.72, r.scale * 1.15);
        dummy.updateMatrix();
        rockRef.current.setMatrixAt(i, dummy.matrix);
      }
      rockRef.current.count = rCount;
      rockRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [pines, broads, rocks, foliagePalette, quality]);

  useFrame(({ clock }, delta) => {
    textures.waterBump.offset.x = (textures.waterBump.offset.x + delta * 0.015) % 1;
    textures.waterBump.offset.y = (textures.waterBump.offset.y + delta * 0.008) % 1;
    if (waterRef.current) {
      waterRef.current.position.y = WATER_LEVEL + Math.sin(clock.elapsedTime * 0.7) * 0.03;
    }
  });

  const waterColor = nightFactor > 0.5 ? '#0e2d4c' : mapId === 'twin_rivers' ? '#1f7ea8' : '#1b78a8';

  return (
    <group>
      {/* Main sculpted continuous mainland terrain */}
      <mesh receiveShadow geometry={terrainGeometry}>
        <meshStandardMaterial
          map={textures.grass}
          vertexColors
          roughness={0.95}
          metalness={0.01}
        />
      </mesh>

      {/* Regional incoming Southern Highway Approach */}
      <group position={[0, 0.14, WORLD_HALF + 28]}>
        <mesh receiveShadow castShadow position={[0, 0, 0]}>
          <boxGeometry args={[4.4, 0.28, 56]} />
          <meshStandardMaterial map={textures.asphalt} color="#343d4b" roughness={0.88} />
        </mesh>
        <mesh position={[-2.35, 0.14, 0]}>
          <boxGeometry args={[0.32, 0.42, 56]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.78} />
        </mesh>
        <mesh position={[2.35, 0.14, 0]}>
          <boxGeometry args={[0.32, 0.42, 56]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.78} />
        </mesh>
        {Array.from({ length: 18 }, (_, i) => (
          <mesh key={i} position={[0, 0.16, -24 + i * 2.8]}>
            <boxGeometry args={[0.14, 0.02, 1.3]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
        ))}
        {[-16, -4, 8, 20].map((pz) => (
          <group key={pz} position={[0, -1.6, pz]}>
            <mesh position={[-1.5, 0, 0]}>
              <boxGeometry args={[0.62, 3.2, 0.85]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.85} />
            </mesh>
            <mesh position={[1.5, 0, 0]}>
              <boxGeometry args={[0.62, 3.2, 0.85]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.85} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Wide reflective bay / ocean water fading smoothly into horizon fog */}
      <mesh ref={waterRef} receiveShadow position={[0, WATER_LEVEL, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[620, 620]} />
        <meshStandardMaterial
          color={waterColor}
          bumpMap={textures.waterBump}
          bumpScale={0.035}
          roughness={nightFactor > 0.5 ? 0.18 : 0.24}
          metalness={0.28}
          transparent
          opacity={0.9}
        />
      </mesh>

      {/* Instanced natural forests & boulders */}
      <instancedMesh ref={trunkRef} args={[undefined, undefined, natureProps.length]} castShadow={quality !== 'low'}>
        <cylinderGeometry args={[0.1, 0.15, 0.9, 6]} />
        <meshStandardMaterial color="#6b4423" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={pineRef} args={[undefined, undefined, pines.length]} castShadow={quality !== 'low'}>
        <coneGeometry args={[0.76, 2.2, 7]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={leafRef} args={[undefined, undefined, broads.length]} castShadow={quality !== 'low'}>
        <dodecahedronGeometry args={[0.74, 0]} />
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={rockRef} args={[undefined, undefined, rocks.length]}>
        <dodecahedronGeometry args={[0.65, 0]} />
        <meshStandardMaterial color="#7b848c" roughness={0.94} flatShading />
      </instancedMesh>
    </group>
  );
};
