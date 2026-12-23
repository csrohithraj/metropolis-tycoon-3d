import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  TERRAIN_CHUNKS_PER_SIDE,
  TerrainField,
  gridIndexToWorld,
  sampleFieldHeight,
  sampleFieldSlope,
} from '../terrain/heightfield';
import { generateWorldNatureProps } from '../systems/terrain';
import { getSeasonFoliagePalette } from '../systems/weather';
import { MapId, QualityLevel, SeasonKind } from '../types/game';
import { EnvironmentState } from '../types/terrain';
import { computeNightFactor, getSharedTextures } from './textures';

interface TerrainProps {
  terrainField: TerrainField;
  terrainVersion: number;
  mapId: MapId;
  timeOfDay: number;
  season: SeasonKind;
  quality: QualityLevel;
  environment: EnvironmentState;
  undergroundView?: boolean;
}

const C_GRASS_LOW = new THREE.Color();
const C_GRASS_HIGH = new THREE.Color();
const C_MEADOW = new THREE.Color();
const C_SOIL = new THREE.Color('#7a654a');
const C_ROCK = new THREE.Color('#737874');
const C_CLIFF = new THREE.Color('#5f635e');
const C_SAND = new THREE.Color('#d2c299');
const C_WET_SAND = new THREE.Color('#9a8966');
const C_SEAFLOOR = new THREE.Color('#2c5c6e');
const C_SNOW = new THREE.Color('#e9f0f5');

function writeChunkGeometry(
  geo: THREE.BufferGeometry,
  field: TerrainField,
  chunkX: number,
  chunkZ: number,
  season: SeasonKind,
  env: EnvironmentState,
  waterLevel: number
): void {
  const { res, span, heights } = field;
  const cellsPerChunk = Math.floor((res - 1) / TERRAIN_CHUNKS_PER_SIDE);
  const startIx = chunkX * cellsPerChunk;
  const endIx = chunkX === TERRAIN_CHUNKS_PER_SIDE - 1 ? res - 1 : startIx + cellsPerChunk;
  const startIz = chunkZ * cellsPerChunk;
  const endIz = chunkZ === TERRAIN_CHUNKS_PER_SIDE - 1 ? res - 1 : startIz + cellsPerChunk;

  const wVerts = endIx - startIx + 1;
  const dVerts = endIz - startIz + 1;
  const vertCount = wVerts * dVerts;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);

  C_GRASS_LOW.set(season === 'autumn' ? '#8c944e' : season === 'winter' ? '#8b9994' : '#5e8e4c');
  C_GRASS_HIGH.set(season === 'autumn' ? '#9e8d48' : season === 'winter' ? '#9ba8a3' : '#6c9c56');
  C_MEADOW.set(season === 'autumn' ? '#7c8444' : season === 'winter' ? '#83918d' : '#527f45');

  const tmp = new THREE.Color();
  const halfSpan = span * 0.5;
  const cellSize = span / (res - 1);
  const snowLine = Math.max(2.6, 5.4 - env.snowCover * 3.1);
  const wetAmt = env.wetness;

  let v = 0;
  for (let iz = startIz; iz <= endIz; iz++) {
    const wz = -halfSpan + iz * cellSize;
    for (let ix = startIx; ix <= endIx; ix++) {
      const wx = -halfSpan + ix * cellSize;
      const h = heights[iz * res + ix];

      // Central difference slope directly from heightfield (fast & exact!)
      const hL = heights[iz * res + Math.max(0, ix - 1)];
      const hR = heights[iz * res + Math.min(res - 1, ix + 1)];
      const hD = heights[Math.max(0, iz - 1) * res + ix];
      const hU = heights[Math.min(res - 1, iz + 1) * res + ix];
      const slope = Math.hypot((hR - hL) / (2 * cellSize), (hU - hD) / (2 * cellSize));

      positions[v * 3] = wx;
      positions[v * 3 + 1] = h;
      positions[v * 3 + 2] = wz;

      uvs[v * 2] = ix / (res - 1);
      uvs[v * 2 + 1] = iz / (res - 1);

      if (h < waterLevel) {
        const depth = Math.min(1, (waterLevel - h) / 2.2);
        tmp.copy(C_WET_SAND).lerp(C_SEAFLOOR, depth);
      } else if (h < waterLevel + 0.14) {
        // Wet shoreline darkening reacts dynamically to rain & storm surge!
        tmp.copy(C_WET_SAND).lerp(C_SAND, Math.max(0, 1 - wetAmt * 0.65));
      } else if (h < waterLevel + 0.42) {
        tmp.copy(C_SAND).lerp(C_GRASS_LOW, (h - (waterLevel + 0.14)) / 0.28);
      } else {
        const patch = 0.5 + 0.5 * Math.sin(wx * 0.08 + Math.cos(wz * 0.06) * 1.4);
        tmp.copy(C_GRASS_LOW)
          .lerp(C_GRASS_HIGH, Math.min(1, Math.max(0, (h - 0.3) / 2.5)))
          .lerp(C_MEADOW, patch * 0.24);

        // Elevation-based soil/alpine stone transitions
        if (h > 2.6) {
          tmp.lerp(C_SOIL, Math.min(0.75, (h - 2.6) / 1.8));
        }
        if (h > 4.2) {
          tmp.lerp(C_ROCK, Math.min(0.92, (h - 4.2) / 2.2));
        }
        // Slope-based exposed rock/cliff strata (no texture stretching!)
        if (slope > 0.36) {
          tmp.lerp(C_CLIFF, Math.min(0.92, (slope - 0.36) / 0.42));
        }
        // Wet rain darkening across land
        if (wetAmt > 0.05) {
          tmp.multiplyScalar(1 - wetAmt * 0.14);
        }
        // Dynamic snow accumulation at high elevation or freezing winter weather
        if (h > snowLine && slope < 0.72) {
          const snowBlend = Math.min(1, (h - snowLine) / 1.4 + env.snowCover * 0.45);
          tmp.lerp(C_SNOW, snowBlend);
        } else if (env.snowCover > 0.35 && slope < 0.6) {
          tmp.lerp(C_SNOW, (env.snowCover - 0.35) * 0.9);
        }
      }

      colors[v * 3] = tmp.r;
      colors[v * 3 + 1] = tmp.g;
      colors[v * 3 + 2] = tmp.b;
      v++;
    }
  }

  const indices: number[] = [];
  for (let z = 0; z < dVerts - 1; z++) {
    for (let x = 0; x < wVerts - 1; x++) {
      const a = z * wVerts + x;
      const b = a + 1;
      const c = (z + 1) * wVerts + x;
      const d = c + 1;
      // Upward-facing CCW winding!
      indices.push(a, c, b, b, c, d);
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

export const Terrain: React.FC<TerrainProps> = ({
  terrainField,
  terrainVersion,
  mapId,
  timeOfDay,
  season,
  quality,
  environment,
  undergroundView = false,
}) => {
  const waterRef = useRef<THREE.Mesh>(null);
  const waterGeoRef = useRef<THREE.PlaneGeometry>(null);
  const pineRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const leafRef = useRef<THREE.InstancedMesh>(null);
  const rockRef = useRef<THREE.InstancedMesh>(null);
  const foliageGroupRef = useRef<THREE.Group>(null);
  const nightFactor = computeNightFactor(timeOfDay);
  const textures = useMemo(() => getSharedTextures(), []);

  const effectiveWaterLevel = terrainField.baseWaterLevel + environment.waterSurgeOffset;

  // Create 16 independent chunk BufferGeometries (4x4 spatial chunk architecture)
  const chunkGeos = useMemo(() => {
    const arr: THREE.BufferGeometry[] = [];
    for (let i = 0; i < TERRAIN_CHUNKS_PER_SIDE * TERRAIN_CHUNKS_PER_SIDE; i++) {
      arr.push(new THREE.BufferGeometry());
    }
    return arr;
  }, []);

  useEffect(() => {
    return () => {
      for (const g of chunkGeos) g.dispose();
    };
  }, [chunkGeos]);

  // Track last full biome style so we only rebuild untouched chunks on season/snow/wet/surge changes
  const lastEnvSigRef = useRef('');
  const lastFieldRef = useRef<TerrainField | null>(null);

  useLayoutEffect(() => {
    const envSig = `${season}_${Math.round(environment.wetness * 8)}_${Math.round(environment.snowCover * 8)}_${Math.round(environment.waterSurgeOffset * 10)}`;
    const fullRebuild = lastFieldRef.current !== terrainField || lastEnvSigRef.current !== envSig;
    lastFieldRef.current = terrainField;
    lastEnvSigRef.current = envSig;

    for (let cz = 0; cz < TERRAIN_CHUNKS_PER_SIDE; cz++) {
      for (let cx = 0; cx < TERRAIN_CHUNKS_PER_SIDE; cx++) {
        const idx = cz * TERRAIN_CHUNKS_PER_SIDE + cx;
        if (fullRebuild || terrainField.dirtyChunks.has(idx)) {
          writeChunkGeometry(chunkGeos[idx], terrainField, cx, cz, season, environment, effectiveWaterLevel);
        }
      }
    }
    terrainField.dirtyChunks.clear();
  }, [terrainField, terrainVersion, chunkGeos, season, environment, effectiveWaterLevel]);

  // Sample natural outer-belt trees & rocks dynamically against live edited terrain heightfield
  // (hides any trees submerged below water level or placed on steep cliffs!)
  const natureProps = useMemo(() => {
    const base = generateWorldNatureProps(mapId);
    const live = [];
    for (let i = 0; i < base.length; i++) {
      const p = base[i];
      const h = sampleFieldHeight(p.x, p.z, terrainField);
      if (h < effectiveWaterLevel + 0.25) continue;
      const slope = sampleFieldSlope(p.x, p.z, terrainField);
      if (slope > 0.72 && p.kind !== 'rock') continue;
      live.push({ ...p, y: h });
    }
    return live;
  }, [mapId, terrainField, terrainVersion, effectiveWaterLevel]);

  const foliagePalette = useMemo(() => getSeasonFoliagePalette(season), [season]);
  const pines = useMemo(() => natureProps.filter((p) => p.kind === 'pine'), [natureProps]);
  const broads = useMemo(() => natureProps.filter((p) => p.kind === 'broadleaf'), [natureProps]);
  const rocks = useMemo(() => natureProps.filter((p) => p.kind === 'rock'), [natureProps]);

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
        color.set(environment.snowCover > 0.55 ? '#cbd5e1' : foliagePalette[p.colorVariant % foliagePalette.length]);
        pineRef.current.setColorAt(i, color);
      }
      pineRef.current.count = pCount;
      pineRef.current.instanceMatrix.needsUpdate = true;
      if (pineRef.current.instanceColor) pineRef.current.instanceColor.needsUpdate = true;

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
      trunkRef.current.count = idx;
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
        color.set(environment.snowCover > 0.65 ? '#e2e8f0' : foliagePalette[(b.colorVariant + 1) % foliagePalette.length]);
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
  }, [pines, broads, rocks, foliagePalette, quality, environment.snowCover]);

  // Animate wave scroll scaled by riverFlowSpeed/windSpeed + subtle wave vertex bobbing + wind tree sway
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const flowMult = environment.riverFlowSpeed * (0.75 + environment.windSpeed * 0.3);
    textures.waterBump.offset.x = (textures.waterBump.offset.x + delta * 0.018 * flowMult) % 1;
    textures.waterBump.offset.y = (textures.waterBump.offset.y + delta * 0.011 * flowMult) % 1;

    if (waterRef.current) {
      const waveAmp = 0.035 + environment.windSpeed * 0.025 + (environment.activeEvent === 'storm_surge' ? 0.06 : 0);
      waterRef.current.position.y = effectiveWaterLevel + Math.sin(t * (1.1 + environment.windSpeed * 0.4)) * waveAmp;
    }

    if (waterGeoRef.current && quality !== 'low') {
      const pos = waterGeoRef.current.attributes.position as THREE.BufferAttribute;
      const amp = 0.025 + environment.windSpeed * 0.022;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        pos.setZ(i, Math.sin(x * 0.09 + t * 1.15) * Math.cos(y * 0.08 + t * 0.85) * amp);
      }
      pos.needsUpdate = true;
    }

    // Subtle wind-driven sway on forest canopy groups
    if (foliageGroupRef.current && quality !== 'low') {
      const sway = Math.sin(t * (1.4 + environment.windSpeed * 1.1)) * 0.008 * environment.windSpeed;
      foliageGroupRef.current.rotation.z = sway * Math.cos(environment.windAngleRad);
      foliageGroupRef.current.rotation.x = sway * Math.sin(environment.windAngleRad);
    }
  });

  const waterColor =
    nightFactor > 0.5
      ? '#0b2540'
      : environment.activeEvent === 'storm_surge' || environment.activeEvent === 'heavy_storm'
        ? '#164d68'
        : environment.activeEvent === 'drought'
          ? '#24717a'
          : '#1974a6';

  const half = terrainField.playableHalf;
  const showHwy =
    terrainField.config.layout === 'large_mainland' ||
    terrainField.config.layout === 'coastal_mainland';

  void gridIndexToWorld;

  return (
    <group visible={!undergroundView}>
      {/* 16 Independent Dirty-Updated Sculptable Terrain Chunks */}
      {chunkGeos.map((geo, i) => (
        <mesh key={i} receiveShadow geometry={geo}>
          <meshStandardMaterial
            map={textures.grass}
            vertexColors
            roughness={environment.wetness > 0.3 ? 0.72 : 0.94}
            metalness={environment.wetness > 0.3 ? 0.08 : 0.01}
          />
        </mesh>
      ))}

      {/* Subtle Playable World Perimeter Outline (scales automatically with worldSize 96/128/160!) */}
      <group position={[0, Math.max(0.18, effectiveWaterLevel + 0.52), 0]}>
        <mesh position={[0, 0, -half]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[half * 2, 0.25]} />
          <meshBasicMaterial color="#94a3b8" transparent opacity={0.26} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0, half]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[half * 2, 0.25]} />
          <meshBasicMaterial color="#94a3b8" transparent opacity={0.26} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[-half, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.25, half * 2]} />
          <meshBasicMaterial color="#94a3b8" transparent opacity={0.26} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[half, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.25, half * 2]} />
          <meshBasicMaterial color="#94a3b8" transparent opacity={0.26} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Regional Highway Approach (only on Mainland layouts; islands stay disconnected for future crossings!) */}
      {showHwy && (
        <group position={[0, 0.16, half + 28]}>
          <mesh receiveShadow castShadow>
            <boxGeometry args={[4.4, 0.28, 56]} />
            <meshStandardMaterial map={textures.asphalt} color="#343d4b" roughness={environment.wetness > 0.3 ? 0.32 : 0.88} />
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
        </group>
      )}

      {/* Animated Semi-Transparent Ocean / Lake / River Water Surface */}
      <mesh ref={waterRef} receiveShadow position={[0, effectiveWaterLevel, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry ref={waterGeoRef} args={[680, 680, quality === 'low' ? 1 : 36, quality === 'low' ? 1 : 36]} />
        <meshStandardMaterial
          color={waterColor}
          bumpMap={textures.waterBump}
          bumpScale={0.045 + environment.windSpeed * 0.02}
          roughness={nightFactor > 0.5 ? 0.14 : 0.18}
          metalness={0.36}
          transparent
          opacity={0.78}
        />
      </mesh>

      {/* Wind-Driven Natural Forests & Terrain-Following Boulders */}
      <group ref={foliageGroupRef}>
        <instancedMesh ref={trunkRef} args={[undefined, undefined, Math.max(1, natureProps.length)]} castShadow={quality !== 'low'}>
          <cylinderGeometry args={[0.1, 0.15, 0.9, 6]} />
          <meshStandardMaterial color="#6b4423" roughness={0.95} />
        </instancedMesh>
        <instancedMesh ref={pineRef} args={[undefined, undefined, Math.max(1, pines.length)]} castShadow={quality !== 'low'}>
          <coneGeometry args={[0.76, 2.2, 7]} />
          <meshStandardMaterial roughness={0.9} />
        </instancedMesh>
        <instancedMesh ref={leafRef} args={[undefined, undefined, Math.max(1, broads.length)]} castShadow={quality !== 'low'}>
          <dodecahedronGeometry args={[0.74, 0]} />
          <meshStandardMaterial roughness={0.88} />
        </instancedMesh>
      </group>
      <instancedMesh ref={rockRef} args={[undefined, undefined, Math.max(1, rocks.length)]}>
        <dodecahedronGeometry args={[0.65, 0]} />
        <meshStandardMaterial color="#7b848c" roughness={0.94} flatShading />
      </instancedMesh>
    </group>
  );
};
