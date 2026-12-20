import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { QualityLevel } from '../types/game';
import { computeNightFactor } from './textures';

interface SkyAndLightingProps {
  timeOfDay: number;
  quality: QualityLevel;
}

const DAY_SKY = new THREE.Color('#7cc4f5');
const SUNSET_SKY = new THREE.Color('#f4a261');
const NIGHT_SKY = new THREE.Color('#0c1730');
const DAWN_SKY = new THREE.Color('#f0b699');

const DAY_FOG = new THREE.Color('#a7d7f7');
const SUNSET_FOG = new THREE.Color('#e8b28d');
const NIGHT_FOG = new THREE.Color('#13203d');

const DAY_SUN = new THREE.Color('#fff7e0');
const SUNSET_SUN = new THREE.Color('#ff9f5a');
const MOON_LIGHT = new THREE.Color('#8bb4f7');

export const SkyAndLighting: React.FC<SkyAndLightingProps> = ({ timeOfDay, quality }) => {
  const cloudsRef = useRef<THREE.Group>(null);
  const nightFactor = computeNightFactor(timeOfDay);

  const cloudData = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const angle = (i / 14) * Math.PI * 2;
        const radius = 38 + ((i * 19) % 42);
        return {
          x: Math.cos(angle) * radius,
          y: 26 + ((i * 7) % 10),
          z: Math.sin(angle) * radius,
          scale: 0.8 + ((i * 5) % 9) * 0.14,
          seed: i,
        };
      }),
    []
  );

  // Sun angle (06:00 rises east, 12:00 overhead, 18:00 sets west)
  const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
  const sunX = Math.cos(sunAngle) * 65;
  const sunY = Math.sin(sunAngle) * 58;
  const sunZ = 28;

  const isDay = sunY > -4;
  const lightPos: [number, number, number] = isDay
    ? [sunX, Math.max(10, sunY), sunZ]
    : [-sunX, Math.max(16, -sunY * 0.7), -sunZ];

  // Blend sky & fog colors gracefully through dawn, day, sunset, and night
  const t = ((timeOfDay % 24) + 24) % 24;
  const skyColor = new THREE.Color();
  const fogColor = new THREE.Color();
  const dirColor = new THREE.Color();

  if (t >= 8 && t <= 16.5) {
    skyColor.copy(DAY_SKY);
    fogColor.copy(DAY_FOG);
    dirColor.copy(DAY_SUN);
  } else if (t > 16.5 && t <= 18.8) {
    const k = (t - 16.5) / 2.3;
    skyColor.copy(DAY_SKY).lerp(SUNSET_SKY, k);
    fogColor.copy(DAY_FOG).lerp(SUNSET_FOG, k);
    dirColor.copy(DAY_SUN).lerp(SUNSET_SUN, k);
  } else if (t > 18.8 && t <= 20.8) {
    const k = (t - 18.8) / 2.0;
    skyColor.copy(SUNSET_SKY).lerp(NIGHT_SKY, k);
    fogColor.copy(SUNSET_FOG).lerp(NIGHT_FOG, k);
    dirColor.copy(SUNSET_SUN).lerp(MOON_LIGHT, k);
  } else if (t >= 4.5 && t < 6.4) {
    const k = (t - 4.5) / 1.9;
    skyColor.copy(NIGHT_SKY).lerp(DAWN_SKY, k);
    fogColor.copy(NIGHT_FOG).lerp(SUNSET_FOG, k);
    dirColor.copy(MOON_LIGHT).lerp(SUNSET_SUN, k);
  } else if (t >= 6.4 && t < 8) {
    const k = (t - 6.4) / 1.6;
    skyColor.copy(DAWN_SKY).lerp(DAY_SKY, k);
    fogColor.copy(SUNSET_FOG).lerp(DAY_FOG, k);
    dirColor.copy(SUNSET_SUN).lerp(DAY_SUN, k);
  } else {
    skyColor.copy(NIGHT_SKY);
    fogColor.copy(NIGHT_FOG);
    dirColor.copy(MOON_LIGHT);
  }

  const dirIntensity = THREE.MathUtils.lerp(2.15, 0.95, nightFactor);
  const hemiIntensity = THREE.MathUtils.lerp(0.85, 0.48, nightFactor);
  const shadowSize = quality === 'high' ? 2048 : quality === 'medium' ? 1024 : 512;

  useFrame((_, delta) => {
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += delta * 0.006;
    }
  });

  return (
    <>
      <color attach="background" args={[skyColor]} />
      <fog attach="fog" args={[fogColor, 68, 175]} />

      <hemisphereLight
        args={[
          nightFactor > 0.5 ? '#5b82c4' : '#e0f2fe',
          nightFactor > 0.5 ? '#1b2838' : '#5f8a4e',
          hemiIntensity,
        ]}
      />

      <directionalLight
        position={lightPos}
        intensity={dirIntensity}
        color={dirColor}
        castShadow={quality !== 'low'}
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-camera-near={2}
        shadow-camera-far={160}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />

      {/* Subtle cool rim light opposite the sun for crisp 3D readability */}
      <directionalLight
        position={[-lightPos[0] * 0.6, 18, -lightPos[2] * 0.6]}
        intensity={nightFactor > 0.5 ? 0.28 : 0.35}
        color={nightFactor > 0.5 ? '#60a5fa' : '#cbe5ff'}
      />

      {/* Visible Sun / Moon orb */}
      <mesh position={[sunX * 1.45, Math.max(-8, sunY * 1.25), sunZ * 1.35 - 55]}>
        <sphereGeometry args={[3.8, 20, 20]} />
        <meshBasicMaterial color={t > 16.5 && t < 19.5 ? '#ff9f43' : '#fff5bf'} />
      </mesh>
      <mesh position={[-sunX * 1.45, Math.max(-8, -sunY * 1.25), -sunZ * 1.35 - 50]}>
        <sphereGeometry args={[2.5, 16, 16]} />
        <meshBasicMaterial color="#e2e8f0" />
      </mesh>

      {/* Twinkling stars at dusk/night */}
      {nightFactor > 0.25 && (
        <Stars
          radius={95}
          depth={40}
          count={quality === 'low' ? 600 : 1600}
          factor={3.5}
          saturation={0.2}
          fade
          speed={0.5}
        />
      )}

      {/* Soft floating low-poly clouds */}
      <group ref={cloudsRef}>
        {cloudData.map((c) => (
          <group key={c.seed} position={[c.x, c.y, c.z]} scale={c.scale}>
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[6.5, 1.4, 3.6]} />
              <meshStandardMaterial
                color={nightFactor > 0.5 ? '#334155' : t > 16.5 && t < 19.5 ? '#fed7aa' : '#ffffff'}
                roughness={1}
                transparent
                opacity={nightFactor > 0.5 ? 0.38 : 0.82}
              />
            </mesh>
            <mesh position={[1.4, 0.9, 0.2]}>
              <boxGeometry args={[3.8, 1.2, 2.6]} />
              <meshStandardMaterial
                color={nightFactor > 0.5 ? '#3e4c63' : '#f8fafc'}
                roughness={1}
                transparent
                opacity={nightFactor > 0.5 ? 0.35 : 0.82}
              />
            </mesh>
            <mesh position={[-1.6, 0.7, -0.3]}>
              <boxGeometry args={[3.2, 1.0, 2.4]} />
              <meshStandardMaterial
                color={nightFactor > 0.5 ? '#334155' : '#f1f5f9'}
                roughness={1}
                transparent
                opacity={nightFactor > 0.5 ? 0.35 : 0.8}
              />
            </mesh>
          </group>
        ))}
      </group>
    </>
  );
};
