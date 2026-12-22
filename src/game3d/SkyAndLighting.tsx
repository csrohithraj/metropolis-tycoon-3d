import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { QualityLevel, WeatherKind } from '../types/game';
import { EnvironmentState } from '../types/terrain';
import { getWeatherModifiers } from '../systems/weather';
import { computeNightFactor } from './textures';

interface SkyAndLightingProps {
  timeOfDay: number;
  quality: QualityLevel;
  weather: WeatherKind;
  environment?: EnvironmentState;
}

const DAY_SKY = new THREE.Color('#6db8f2');
const SUNSET_SKY = new THREE.Color('#eb8e52');
const DUSK_SKY = new THREE.Color('#273b66');
const NIGHT_SKY = new THREE.Color('#0a1428');
const DAWN_SKY = new THREE.Color('#eda98c');
const STORM_TINT = new THREE.Color('#283447');

const DAY_FOG = new THREE.Color('#a7d4f5');
const SUNSET_FOG = new THREE.Color('#e3ac86');
const NIGHT_FOG = new THREE.Color('#12203a');

const DAY_SUN = new THREE.Color('#fff7e2');
const SUNSET_SUN = new THREE.Color('#ff9d52');
const MOON_LIGHT = new THREE.Color('#9ec0fa');

const RAIN_COUNT = 900;

export const SkyAndLighting: React.FC<SkyAndLightingProps> = ({ timeOfDay, quality, weather, environment }) => {
  const cloudsRef = useRef<THREE.Group>(null);
  const rainRef = useRef<THREE.InstancedMesh>(null);
  const snowRef = useRef<THREE.InstancedMesh>(null);
  const flashLightRef = useRef<THREE.DirectionalLight>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const nightFactor = computeNightFactor(timeOfDay);
  const weatherMods = getWeatherModifiers(weather);
  const windSpeed = environment?.windSpeed ?? 1.0;
  const windAngle = environment?.windAngleRad ?? 0.45;
  const rainStrength = environment ? environment.rainIntensity : weatherMods.rainIntensity;
  const snowStrength = environment?.snowIntensity ?? 0;
  const isHeavyStorm = weather === 'storm' || environment?.activeEvent === 'heavy_storm' || environment?.activeEvent === 'storm_surge';

  const cloudData = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => {
        const angle = (i / 24) * Math.PI * 2;
        const radius = 38 + ((i * 23) % 72);
        return {
          x: Math.cos(angle) * radius,
          y: 28 + ((i * 9) % 14),
          z: Math.sin(angle) * radius,
          scale: 0.9 + ((i * 5) % 11) * 0.16,
          seed: i,
        };
      }),
    []
  );

  const rainSeeds = useMemo(
    () =>
      Array.from({ length: RAIN_COUNT }, (_, i) => ({
        x: ((Math.sin(i * 12.9898) * 43758.5) % 1) * 110,
        z: ((Math.sin(i * 78.233) * 19283.1) % 1) * 110,
        y: Math.abs((Math.sin(i * 39.425) * 91827.3) % 1) * 38,
        speed: 24 + (i % 7) * 2.5,
      })),
    []
  );

  const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
  const sunX = Math.cos(sunAngle) * 85;
  const sunY = Math.sin(sunAngle) * 74;
  const sunZ = 36;
  const isDay = sunY > -4;
  const lightPos: [number, number, number] = isDay
    ? [sunX, Math.max(12, sunY), sunZ]
    : [-sunX, Math.max(20, -sunY * 0.72), -sunZ];

  const t = ((timeOfDay % 24) + 24) % 24;
  const skyColor = new THREE.Color();
  const fogColor = new THREE.Color();
  const dirColor = new THREE.Color();

  if (t >= 8 && t <= 16.5) {
    skyColor.copy(DAY_SKY);
    fogColor.copy(DAY_FOG);
    dirColor.copy(DAY_SUN);
  } else if (t > 16.5 && t <= 18.6) {
    const k = (t - 16.5) / 2.1;
    skyColor.copy(DAY_SKY).lerp(SUNSET_SKY, k);
    fogColor.copy(DAY_FOG).lerp(SUNSET_FOG, k);
    dirColor.copy(DAY_SUN).lerp(SUNSET_SUN, k);
  } else if (t > 18.6 && t <= 20.6) {
    const k = (t - 18.6) / 2.0;
    skyColor.copy(SUNSET_SKY).lerp(DUSK_SKY, Math.min(1, k * 1.4)).lerp(NIGHT_SKY, Math.max(0, (k - 0.35) / 0.65));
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

  if (weatherMods.skyDarken > 0) {
    skyColor.lerp(STORM_TINT, weatherMods.skyDarken);
    fogColor.lerp(STORM_TINT, weatherMods.skyDarken * 0.85);
  }

  const dirIntensity =
    THREE.MathUtils.lerp(2.35, 1.0, nightFactor) * (1 - weatherMods.skyDarken * 0.45);
  const hemiIntensity =
    THREE.MathUtils.lerp(0.92, 0.52, nightFactor) * (1 - weatherMods.skyDarken * 0.25);

  const shadowSize =
    quality === 'ultra' ? 2048 : quality === 'high' ? 2048 : quality === 'medium' ? 1024 : 512;

  useFrame(({ clock }, delta) => {
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += delta * (0.006 * windSpeed + (isHeavyStorm ? 0.015 : 0));
    }

    // Wind-driven rain streaks
    if (rainRef.current && rainStrength > 0.05) {
      const count = Math.floor(RAIN_COUNT * rainStrength * (quality === 'low' ? 0.35 : 1));
      const tiltX = Math.cos(windAngle) * 0.14 * windSpeed;
      const tiltZ = Math.sin(windAngle) * 0.14 * windSpeed;
      for (let i = 0; i < count; i++) {
        const s = rainSeeds[i];
        s.y -= delta * s.speed * (0.85 + windSpeed * 0.25);
        s.x += delta * Math.cos(windAngle) * 4.5 * windSpeed;
        if (s.y < -1) {
          s.y = 38;
          s.x = ((Math.sin(i * 12.9898 + clock.elapsedTime) * 43758.5) % 1) * 120;
        }
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(tiltZ, 0, tiltX);
        dummy.scale.set(1, isHeavyStorm ? 1.5 : 1.0, 1);
        dummy.updateMatrix();
        rainRef.current.setMatrixAt(i, dummy.matrix);
      }
      rainRef.current.count = count;
      rainRef.current.instanceMatrix.needsUpdate = true;
    }

    // Gentle wind-drifting snow flakes when cold & precipitating
    if (snowRef.current && snowStrength > 0.05) {
      const count = Math.floor(RAIN_COUNT * 0.7 * snowStrength * (quality === 'low' ? 0.35 : 1));
      for (let i = 0; i < count; i++) {
        const s = rainSeeds[i];
        s.y -= delta * (4.2 + (i % 5) * 0.65);
        s.x += delta * (Math.cos(windAngle) * 2.2 * windSpeed + Math.sin(clock.elapsedTime + i) * 0.8);
        if (s.y < -1) s.y = 36;
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1.4, 1.4, 1.4);
        dummy.updateMatrix();
        snowRef.current.setMatrixAt(i, dummy.matrix);
      }
      snowRef.current.count = count;
      snowRef.current.instanceMatrix.needsUpdate = true;
    }

    // Lightning flash during thunderstorms / storm surges
    if (flashLightRef.current) {
      if (isHeavyStorm) {
        const wave = Math.sin(clock.elapsedTime * 1.9) * Math.sin(clock.elapsedTime * 5.7);
        flashLightRef.current.intensity = wave > 0.94 ? 3.2 : 0;
      } else {
        flashLightRef.current.intensity = 0;
      }
    }
  });

  const cloudColor =
    weather === 'storm'
      ? '#475569'
      : weather === 'rain' || weather === 'cloudy'
        ? '#94a3b8'
        : nightFactor > 0.5
          ? '#334155'
          : t > 16.5 && t < 19.2
            ? '#fed7aa'
            : '#ffffff';

  return (
    <>
      <color attach="background" args={[skyColor]} />
      <fog attach="fog" args={[fogColor, weatherMods.fogNear, weatherMods.fogFar]} />

      <hemisphereLight
        args={[
          nightFactor > 0.5 ? '#5b82c4' : '#e0f2fe',
          nightFactor > 0.5 ? '#1b2838' : '#58824c',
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
        shadow-camera-left={-58}
        shadow-camera-right={58}
        shadow-camera-top={58}
        shadow-camera-bottom={-58}
        shadow-camera-near={4}
        shadow-camera-far={220}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />

      {/* Cool sky bounce fill opposite the sun */}
      <directionalLight
        position={[-lightPos[0] * 0.55, 24, -lightPos[2] * 0.55]}
        intensity={nightFactor > 0.5 ? 0.34 : 0.42}
        color={nightFactor > 0.5 ? '#60a5fa' : '#cce6ff'}
      />

      {/* Lightning flash light */}
      <directionalLight ref={flashLightRef} position={[12, 48, 8]} intensity={0} color="#dbeafe" />

      {/* Visible Sun / Moon orb */}
      <mesh position={[sunX * 1.45, Math.max(-10, sunY * 1.2), sunZ * 1.35 - 75]}>
        <sphereGeometry args={[4.8, 22, 22]} />
        <meshBasicMaterial color={t > 16.5 && t < 19.5 ? '#ff9f43' : '#fff7cf'} />
      </mesh>
      <mesh position={[-sunX * 1.45, Math.max(-10, -sunY * 1.2), -sunZ * 1.35 - 65]}>
        <sphereGeometry args={[3.1, 16, 16]} />
        <meshBasicMaterial color="#e2e8f0" />
      </mesh>

      {nightFactor > 0.25 && weather === 'clear' && (
        <Stars
          radius={140}
          depth={45}
          count={quality === 'low' ? 600 : 1800}
          factor={3.6}
          saturation={0.2}
          fade
          speed={0.4}
        />
      )}

      {/* Drifting clouds */}
      <group ref={cloudsRef}>
        {cloudData.map((c) => (
          <group key={c.seed} position={[c.x, c.y, c.z]} scale={c.scale}>
            <mesh>
              <boxGeometry args={[8.2, 1.6, 4.4]} />
              <meshStandardMaterial
                color={cloudColor}
                roughness={1}
                transparent
                opacity={nightFactor > 0.5 ? 0.36 : weather === 'clear' ? 0.78 : 0.9}
              />
            </mesh>
            <mesh position={[1.8, 1.0, 0.3]}>
              <boxGeometry args={[4.8, 1.4, 3.2]} />
              <meshStandardMaterial
                color={cloudColor}
                roughness={1}
                transparent
                opacity={nightFactor > 0.5 ? 0.32 : 0.8}
              />
            </mesh>
            <mesh position={[-2.0, 0.8, -0.3]}>
              <boxGeometry args={[3.9, 1.2, 2.9]} />
              <meshStandardMaterial
                color={cloudColor}
                roughness={1}
                transparent
                opacity={nightFactor > 0.5 ? 0.32 : 0.78}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Instanced wind-angled rain streaks */}
      {rainStrength > 0.05 && (
        <instancedMesh ref={rainRef} args={[undefined, undefined, RAIN_COUNT]}>
          <boxGeometry args={[0.045, 1.35, 0.045]} />
          <meshBasicMaterial color="#cbd5e1" transparent opacity={0.48} />
        </instancedMesh>
      )}

      {/* Instanced snow flakes when freezing */}
      {snowStrength > 0.05 && (
        <instancedMesh ref={snowRef} args={[undefined, undefined, RAIN_COUNT]}>
          <octahedronGeometry args={[0.14, 0]} />
          <meshBasicMaterial color="#f8fafc" transparent opacity={0.82} />
        </instancedMesh>
      )}
    </>
  );
};
