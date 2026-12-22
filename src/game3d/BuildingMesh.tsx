import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BuildingTypeId } from '../types/game';
import { BUILDING_CATALOG } from '../data/buildings';
import { getSharedTextures } from './textures';

interface BuildingMeshProps {
  type: BuildingTypeId;
  variant?: number;
  level?: 1 | 2 | 3;
  nightFactor: number;
  isPreview?: boolean;
  previewValid?: boolean;
}

const HOUSE_WALLS = ['#f8fafc', '#fef3c7', '#e0f2fe', '#fce7f3'];
const HOUSE_ROOFS = ['#b45309', '#991b1b', '#334155', '#1d4ed8'];
const BRICK_TINTS = ['#d97757', '#c9976f', '#9aa5b1', '#b08968'];
const AWNINGS = ['#dc2626', '#0284c7', '#059669', '#d97706'];

export const BuildingMesh: React.FC<BuildingMeshProps> = ({
  type,
  variant = 0,
  level = 1,
  nightFactor,
  isPreview = false,
  previewValid = true,
}) => {
  const textures = useMemo(() => getSharedTextures(), []);
  const rotorRef = useRef<THREE.Group>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  const waterJetRef = useRef<THREE.Mesh>(null);

  const glow = isPreview ? 0 : Math.max(0, nightFactor);
  const lvlBonus = (level - 1) * 0.24; // Visible architectural vertical growth on upgrades!

  useFrame(({ clock }, delta) => {
    if (rotorRef.current) {
      rotorRef.current.rotation.z -= delta * 1.9;
    }
    if (beaconRef.current) {
      const mat = beaconRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.2 + (0.5 + 0.5 * Math.sin(clock.elapsedTime * 3.8)) * 2.2;
    }
    if (waterJetRef.current) {
      waterJetRef.current.scale.y = 0.8 + Math.sin(clock.elapsedTime * 5.2) * 0.24;
    }
  });

  if (isPreview) {
    const def = BUILDING_CATALOG[type];
    const tint = previewValid ? '#22c55e' : '#ef4444';
    const h = Math.max(0.18, def.heightHint);
    const foot = def.isRoad || def.isRail ? 1.94 : 1.74;
    return (
      <group>
        <mesh position={[0, h / 2 + 0.05, 0]}>
          <boxGeometry args={[foot, h, foot]} />
          <meshStandardMaterial color={tint} transparent opacity={0.46} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.78, 0.99, 4]} />
          <meshBasicMaterial color={tint} transparent opacity={0.9} side={THREE.DoubleSide} />
        </mesh>
      </group>
    );
  }

  switch (type) {
    // === RESIDENTIAL ===
    case 'house_small': {
      const wall = HOUSE_WALLS[variant % 4];
      const roof = HOUSE_ROOFS[variant % 4];
      const h = 0.86 + lvlBonus;
      return (
        <group>
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.9, 0.06, 1.9]} />
            <meshStandardMaterial color="#67a855" roughness={0.94} />
          </mesh>
          <mesh receiveShadow position={[0.32, 0.062, 0.58]}>
            <boxGeometry args={[0.38, 0.02, 0.68]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.85} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, h / 2 + 0.05, -0.06]}>
            <boxGeometry args={[1.22, h, 1.06]} />
            <meshStandardMaterial color={wall} roughness={0.78} />
          </mesh>
          {/* Porch overhang */}
          <mesh castShadow position={[0.18, 0.42, 0.58]}>
            <boxGeometry args={[0.56, 0.07, 0.34]} />
            <meshStandardMaterial color={roof} roughness={0.8} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, h + 0.35, -0.06]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[1.0, 0.64, 4]} />
            <meshStandardMaterial color={roof} roughness={0.82} />
          </mesh>
          <mesh castShadow position={[0.34, h + 0.42, -0.24]}>
            <boxGeometry args={[0.18, 0.44, 0.18]} />
            <meshStandardMaterial color="#78716c" roughness={0.9} />
          </mesh>
          <mesh position={[0.24, 0.27, 0.48]}>
            <boxGeometry args={[0.22, 0.42, 0.04]} />
            <meshStandardMaterial color="#78350f" />
          </mesh>
          {[-0.3, 0.02].map((wx) => (
            <mesh key={wx} position={[wx, 0.58, 0.48]}>
              <boxGeometry args={[0.2, 0.24, 0.04]} />
              <meshStandardMaterial color={glow > 0.25 ? '#fef08a' : '#7dd3fc'} emissive="#fde047" emissiveIntensity={glow * 1.8} />
            </mesh>
          ))}
          {level >= 2 && (
            <mesh castShadow position={[-0.25, h + 0.32, 0.2]}>
              <boxGeometry args={[0.34, 0.26, 0.3]} />
              <meshStandardMaterial color={wall} roughness={0.78} />
            </mesh>
          )}
          <mesh castShadow position={[-0.68, 0.42, 0.58]}>
            <sphereGeometry args={[0.26, 8, 8]} />
            <meshStandardMaterial color="#2d6a4f" roughness={0.9} />
          </mesh>
          <mesh castShadow position={[0.68, 0.45, -0.58]}>
            <cylinderGeometry args={[0.06, 0.08, 0.5, 6]} />
            <meshStandardMaterial color="#6b4423" />
          </mesh>
          <mesh castShadow position={[0.68, 0.82, -0.58]}>
            <coneGeometry args={[0.3, 0.65, 7]} />
            <meshStandardMaterial color="#40916c" />
          </mesh>
        </group>
      );
    }

    case 'suburban_home': {
      const wall = HOUSE_WALLS[(variant + 1) % 4];
      const roof = HOUSE_ROOFS[(variant + 2) % 4];
      return (
        <group>
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.92, 0.06, 1.92]} />
            <meshStandardMaterial color="#5ea04d" roughness={0.94} />
          </mesh>
          {/* Main 2-story villa */}
          <mesh castShadow receiveShadow position={[-0.18, 0.72 + lvlBonus * 0.4, -0.1]}>
            <boxGeometry args={[1.18, 1.32 + lvlBonus * 0.8, 1.18]} />
            <meshStandardMaterial color={wall} roughness={0.75} />
          </mesh>
          {/* Garage wing */}
          <mesh castShadow receiveShadow position={[0.56, 0.4, 0.16]}>
            <boxGeometry args={[0.58, 0.7, 0.92]} />
            <meshStandardMaterial color={wall} roughness={0.78} />
          </mesh>
          <mesh position={[0.56, 0.28, 0.63]}>
            <boxGeometry args={[0.42, 0.44, 0.03]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
          </mesh>
          {/* Hip roof */}
          <mesh castShadow position={[-0.18, 1.65 + lvlBonus * 0.8, -0.1]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[0.98, 0.56, 4]} />
            <meshStandardMaterial color={roof} roughness={0.8} />
          </mesh>
          {/* Upper balcony windows */}
          {[-0.4, 0.04].map((wx) => (
            <mesh key={wx} position={[wx, 1.05, 0.5]}>
              <boxGeometry args={[0.26, 0.26, 0.04]} />
              <meshStandardMaterial color={glow > 0.25 ? '#fde68a' : '#93c5fd'} emissive="#fbbf24" emissiveIntensity={glow * 1.7} />
            </mesh>
          ))}
          {/* Back pool at Lv2+ */}
          {level >= 2 && (
            <mesh position={[0.42, 0.07, -0.58]}>
              <boxGeometry args={[0.55, 0.03, 0.42]} />
              <meshStandardMaterial color="#38bdf8" roughness={0.18} metalness={0.3} />
            </mesh>
          )}
          <mesh castShadow position={[-0.74, 0.34, 0.65]}>
            <sphereGeometry args={[0.24, 8, 8]} />
            <meshStandardMaterial color="#16a34a" />
          </mesh>
        </group>
      );
    }

    case 'res_medium': {
      const cA = BRICK_TINTS[variant % 4];
      const cB = BRICK_TINTS[(variant + 1) % 4];
      const hA = 2.4 + lvlBonus * 1.8;
      const hB = 2.95 + lvlBonus * 2.1;
      return (
        <group>
          <mesh receiveShadow position={[0, 0.035, 0]}>
            <boxGeometry args={[1.92, 0.07, 1.92]} />
            <meshStandardMaterial map={textures.concrete} color="#cbd5e1" roughness={0.86} />
          </mesh>
          <mesh castShadow receiveShadow position={[-0.42, hA / 2 + 0.06, 0]}>
            <boxGeometry args={[0.8, hA, 1.4]} />
            <meshStandardMaterial map={textures.brick} color={cA} roughness={0.82} />
          </mesh>
          <mesh castShadow receiveShadow position={[0.42, hB / 2 + 0.06, -0.04]}>
            <boxGeometry args={[0.8, hB, 1.32]} />
            <meshStandardMaterial map={textures.brick} color={cB} roughness={0.82} />
          </mesh>
          {/* Roof cornices */}
          <mesh castShadow position={[-0.42, hA + 0.12, 0]}>
            <boxGeometry args={[0.88, 0.14, 1.48]} />
            <meshStandardMaterial color="#334155" roughness={0.8} />
          </mesh>
          <mesh castShadow position={[0.42, hB + 0.12, -0.04]}>
            <boxGeometry args={[0.88, 0.14, 1.4]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
          {/* Window rows */}
          {[0.65, 1.3, 1.95, 2.55].map((wy) =>
            wy < hB - 0.15 ? (
              <React.Fragment key={wy}>
                {wy < hA - 0.15 && (
                  <mesh position={[-0.42, wy, 0.71]}>
                    <boxGeometry args={[0.56, 0.3, 0.03]} />
                    <meshStandardMaterial color={glow > 0.25 ? '#fef08a' : '#bae6fd'} emissive="#fde047" emissiveIntensity={glow * 1.5} />
                  </mesh>
                )}
                <mesh position={[0.42, wy, 0.63]}>
                  <boxGeometry args={[0.56, 0.3, 0.03]} />
                  <meshStandardMaterial color={glow > 0.25 ? '#fde68a' : '#7dd3fc'} emissive="#fbbf24" emissiveIntensity={glow * 1.5} />
                </mesh>
              </React.Fragment>
            ) : null
          )}
        </group>
      );
    }

    case 'apartment_complex': {
      const h = 3.8 + lvlBonus * 2.2;
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#c5cdd6" />
          </mesh>
          {/* L-shaped courtyard apartment */}
          <mesh castShadow receiveShadow position={[-0.18, h / 2 + 0.08, -0.35]}>
            <boxGeometry args={[1.42, h, 0.96]} />
            <meshStandardMaterial
              map={textures.glassRes}
              emissive="#fef08a"
              emissiveMap={textures.glassEmissiveWarm}
              emissiveIntensity={glow * 1.55}
              color={variant % 2 === 0 ? '#e2e8f0' : '#fef3c7'}
              roughness={0.55}
            />
          </mesh>
          <mesh castShadow receiveShadow position={[-0.45, h / 2 - 0.15, 0.42]}>
            <boxGeometry args={[0.88, h - 0.45, 0.68]} />
            <meshStandardMaterial
              map={textures.glassRes}
              emissive="#fde68a"
              emissiveMap={textures.glassEmissiveWarm}
              emissiveIntensity={glow * 1.45}
              color="#cbd5e1"
              roughness={0.58}
            />
          </mesh>
          {/* Courtyard garden */}
          <mesh position={[0.42, 0.1, 0.42]}>
            <boxGeometry args={[0.7, 0.06, 0.7]} />
            <meshStandardMaterial color="#22c55e" roughness={0.92} />
          </mesh>
          {/* Rooftop terrace pergolas */}
          <mesh castShadow position={[-0.18, h + 0.2, -0.35]}>
            <boxGeometry args={[1.48, 0.16, 1.02]} />
            <meshStandardMaterial color="#475569" roughness={0.75} />
          </mesh>
          <mesh position={[0.22, h + 0.34, -0.35]}>
            <boxGeometry args={[0.46, 0.14, 0.56]} />
            <meshStandardMaterial color="#16a34a" roughness={0.9} />
          </mesh>
        </group>
      );
    }

    case 'apartment_large': {
      const h = 5.4 + lvlBonus * 3.0;
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#c5cdd6" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.6, 0]}>
            <boxGeometry args={[1.68, 1.08, 1.68]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.75} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 1.14 + h / 2, 0]}>
            <boxGeometry args={[1.36, h, 1.32]} />
            <meshStandardMaterial
              map={textures.glassRes}
              emissive="#fef08a"
              emissiveMap={textures.glassEmissiveWarm}
              emissiveIntensity={glow * 1.65}
              color={variant % 2 === 0 ? '#f1f5f9' : '#e0f2fe'}
              roughness={0.38}
              metalness={0.22}
            />
          </mesh>
          {[2.0, 3.0, 4.0, 5.0, 6.0].map((by) =>
            by < 1.14 + h ? (
              <mesh key={by} castShadow position={[0, by, 0]}>
                <boxGeometry args={[1.52, 0.11, 1.46]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.65} />
              </mesh>
            ) : null
          )}
          <mesh castShadow position={[-0.2, 1.4 + h, -0.15]}>
            <boxGeometry args={[0.72, 0.56, 0.72]} />
            <meshStandardMaterial color="#334155" roughness={0.7} />
          </mesh>
          <mesh position={[0.36, 1.24 + h, 0.34]}>
            <boxGeometry args={[0.42, 0.22, 0.42]} />
            <meshStandardMaterial color="#22c55e" roughness={0.9} />
          </mesh>
        </group>
      );
    }

    case 'luxury_tower': {
      const h = 8.4 + lvlBonus * 3.5;
      return (
        <group>
          <mesh receiveShadow position={[0, 0.05, 0]}>
            <boxGeometry args={[1.96, 0.1, 1.96]} />
            <meshStandardMaterial map={textures.concrete} color="#f1f5f9" />
          </mesh>
          <mesh castShadow position={[0, 0.65, 0]}>
            <boxGeometry args={[1.7, 1.15, 1.7]} />
            <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.4} />
          </mesh>
          {/* Tapered chamfered luxury glass shaft */}
          <mesh castShadow receiveShadow position={[0, 1.2 + h / 2, 0]}>
            <cylinderGeometry args={[0.72, 0.96, h, 8]} />
            <meshStandardMaterial
              map={textures.glassOffice}
              emissive="#fef08a"
              emissiveMap={textures.glassEmissiveWarm}
              emissiveIntensity={0.12 + glow * 1.75}
              color="#e0f2fe"
              roughness={0.18}
              metalness={0.55}
            />
          </mesh>
          {/* Sky-garden collar */}
          <mesh position={[0, 1.2 + h * 0.62, 0]}>
            <cylinderGeometry args={[0.92, 0.92, 0.28, 8]} />
            <meshStandardMaterial color="#22c55e" roughness={0.85} />
          </mesh>
          {/* Golden luxury penthouse crown */}
          <mesh castShadow position={[0, 1.5 + h, 0]}>
            <cylinderGeometry args={[0.62, 0.78, 0.65, 8]} />
            <meshStandardMaterial
              color="#0f172a"
              emissive="#fbbf24"
              emissiveIntensity={0.22 + glow * 1.2}
              metalness={0.75}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 1.88 + h, 0]}>
            <cylinderGeometry args={[0.64, 0.64, 0.1, 8]} />
            <meshStandardMaterial color="#fbbf24" emissive="#fbbf24" emissiveIntensity={0.35 + glow * 1.5} metalness={0.85} roughness={0.2} />
          </mesh>
        </group>
      );
    }

    // === COMMERCIAL ===
    case 'shop_small': {
      const awning = AWNINGS[variant % 4];
      return (
        <group>
          <mesh receiveShadow position={[0, 0.035, 0]}>
            <boxGeometry args={[1.92, 0.07, 1.92]} />
            <meshStandardMaterial map={textures.concrete} color="#d6d3d1" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.78 + lvlBonus * 0.6, -0.06]}>
            <boxGeometry args={[1.5, 1.44 + lvlBonus * 1.2, 1.32]} />
            <meshStandardMaterial color="#f5f0e6" roughness={0.78} />
          </mesh>
          <mesh castShadow position={[0, 1.56 + lvlBonus * 1.2, -0.06]}>
            <boxGeometry args={[1.6, 0.22, 1.42]} />
            <meshStandardMaterial color={awning} roughness={0.6} />
          </mesh>
          <mesh castShadow position={[0, 0.84, 0.74]} rotation={[0.35, 0, 0]}>
            <boxGeometry args={[1.42, 0.08, 0.44]} />
            <meshStandardMaterial color={awning} />
          </mesh>
          <mesh position={[0, 0.42, 0.61]}>
            <boxGeometry args={[1.22, 0.58, 0.04]} />
            <meshStandardMaterial color="#bae6fd" emissive="#fde047" emissiveIntensity={0.2 + glow * 1.65} />
          </mesh>
          <mesh castShadow position={[0, 1.9 + lvlBonus * 1.2, 0.36]}>
            <boxGeometry args={[0.96, 0.34, 0.1]} />
            <meshStandardMaterial color="#ffffff" emissive={awning} emissiveIntensity={0.2 + glow * 1.0} />
          </mesh>
        </group>
      );
    }

    case 'restaurant': {
      return (
        <group>
          <mesh receiveShadow position={[0, 0.035, 0]}>
            <boxGeometry args={[1.92, 0.07, 1.92]} />
            <meshStandardMaterial map={textures.concrete} color="#d6c5b3" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.88 + lvlBonus * 0.5, -0.22]}>
            <boxGeometry args={[1.52, 1.62 + lvlBonus, 1.08]} />
            <meshStandardMaterial map={textures.brick} color="#c27a57" roughness={0.8} />
          </mesh>
          <mesh castShadow position={[0, 1.78 + lvlBonus, -0.22]}>
            <boxGeometry args={[1.6, 0.2, 1.18]} />
            <meshStandardMaterial color="#0f766e" roughness={0.65} />
          </mesh>
          {/* Warm glowing cafe windows */}
          <mesh position={[0, 0.55, 0.33]}>
            <boxGeometry args={[1.28, 0.72, 0.04]} />
            <meshStandardMaterial color="#fef08a" emissive="#fbbf24" emissiveIntensity={0.3 + glow * 1.8} />
          </mesh>
          {/* Patio umbrellas */}
          {[-0.45, 0.45].map((ux) => (
            <group key={ux} position={[ux, 0.08, 0.62]}>
              <mesh position={[0, 0.28, 0]}>
                <cylinderGeometry args={[0.02, 0.02, 0.56, 6]} />
                <meshStandardMaterial color="#334155" />
              </mesh>
              <mesh castShadow position={[0, 0.56, 0]}>
                <coneGeometry args={[0.3, 0.16, 8]} />
                <meshStandardMaterial color={ux < 0 ? '#ef4444' : '#f59e0b'} />
              </mesh>
            </group>
          ))}
        </group>
      );
    }

    case 'commercial_block': {
      const h = 2.6 + lvlBonus * 1.8;
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#cbd5e1" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.58, 0]}>
            <boxGeometry args={[1.7, 1.04, 1.66]} />
            <meshStandardMaterial color="#1e293b" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.44, 0.84]}>
            <boxGeometry args={[1.4, 0.64, 0.04]} />
            <meshStandardMaterial color="#e0f2fe" emissive="#7dd3fc" emissiveIntensity={0.22 + glow * 1.4} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 1.1 + h / 2, 0]}>
            <boxGeometry args={[1.54, h, 1.48]} />
            <meshStandardMaterial
              map={textures.glassOffice}
              emissive="#bae6fd"
              emissiveMap={textures.glassEmissiveCool}
              emissiveIntensity={glow * 1.55}
              color="#e0f2fe"
              roughness={0.3}
              metalness={0.32}
            />
          </mesh>
          <mesh castShadow position={[0, 1.2 + h, 0]}>
            <boxGeometry args={[1.64, 0.22, 1.58]} />
            <meshStandardMaterial color="#0284c7" roughness={0.45} />
          </mesh>
          <mesh position={[0, 1.48 + h, 0.45]}>
            <boxGeometry args={[1.0, 0.34, 0.14]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.3 + glow * 1.4} />
          </mesh>
        </group>
      );
    }

    case 'mixed_use': {
      const h = 4.1 + lvlBonus * 2.1;
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#d6d3d1" />
          </mesh>
          {/* Active retail base */}
          <mesh castShadow receiveShadow position={[0, 0.62, 0]}>
            <boxGeometry args={[1.76, 1.1, 1.76]} />
            <meshStandardMaterial color="#0f766e" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.48, 0.89]}>
            <boxGeometry args={[1.42, 0.68, 0.04]} />
            <meshStandardMaterial color="#fef08a" emissive="#fde047" emissiveIntensity={0.28 + glow * 1.5} />
          </mesh>
          {/* Residential upper tower set back */}
          <mesh castShadow receiveShadow position={[0, 1.16 + h / 2, -0.1]}>
            <boxGeometry args={[1.38, h, 1.32]} />
            <meshStandardMaterial
              map={textures.glassRes}
              emissive="#fde68a"
              emissiveMap={textures.glassEmissiveWarm}
              emissiveIntensity={glow * 1.5}
              color="#f8fafc"
              roughness={0.45}
            />
          </mesh>
          <mesh position={[0, 1.24, 0.66]}>
            <boxGeometry args={[1.55, 0.14, 0.34]} />
            <meshStandardMaterial color="#22c55e" roughness={0.9} />
          </mesh>
        </group>
      );
    }

    case 'shopping_mall': {
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.96, 0.08, 1.96]} />
            <meshStandardMaterial map={textures.concrete} color="#cbd5e1" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 1.1 + lvlBonus, 0]}>
            <boxGeometry args={[1.82, 2.0 + lvlBonus * 2, 1.76]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
          </mesh>
          {/* Curved glass atrium skylight */}
          <mesh castShadow position={[0, 2.25 + lvlBonus * 2, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.56, 0.56, 1.48, 12, 1, false, 0, Math.PI]} />
            <meshStandardMaterial
              color="#7dd3fc"
              emissive="#38bdf8"
              emissiveIntensity={0.18 + glow * 1.1}
              roughness={0.18}
              metalness={0.45}
            />
          </mesh>
          <mesh position={[0, 0.72, 0.89]}>
            <boxGeometry args={[1.38, 0.92, 0.04]} />
            <meshStandardMaterial color="#fef08a" emissive="#7dd3fc" emissiveIntensity={0.28 + glow * 1.5} />
          </mesh>
          <mesh position={[0, 2.0 + lvlBonus * 2, 0.89]}>
            <boxGeometry args={[1.82, 0.24, 0.06]} />
            <meshStandardMaterial color="#0284c7" emissive="#38bdf8" emissiveIntensity={0.2 + glow * 1.2} />
          </mesh>
        </group>
      );
    }

    case 'office_block': {
      const h = 4.6 + lvlBonus * 2.2;
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#94a3b8" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, h / 2 + 0.08, 0]}>
            <boxGeometry args={[1.56, h, 1.52]} />
            <meshStandardMaterial
              map={textures.glassOffice}
              emissive="#bae6fd"
              emissiveMap={textures.glassEmissiveCool}
              emissiveIntensity={glow * 1.55}
              color="#93c5fd"
              roughness={0.26}
              metalness={0.45}
            />
          </mesh>
          <mesh castShadow position={[0, h + 0.2, 0]}>
            <boxGeometry args={[1.64, 0.2, 1.6]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh castShadow position={[-0.32, h + 0.48, -0.25]}>
            <boxGeometry args={[0.56, 0.36, 0.56]} />
            <meshStandardMaterial color="#475569" roughness={0.65} />
          </mesh>
        </group>
      );
    }

    case 'office_tower': {
      const h = 7.4 + lvlBonus * 3.0;
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#94a3b8" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.72, 0]}>
            <boxGeometry args={[1.72, 1.32, 1.72]} />
            <meshStandardMaterial color="#0f172a" roughness={0.45} metalness={0.4} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 1.36 + h / 2, 0]}>
            <boxGeometry args={[1.4, h, 1.4]} />
            <meshStandardMaterial
              map={textures.glassOffice}
              emissive="#bae6fd"
              emissiveMap={textures.glassEmissiveCool}
              emissiveIntensity={glow * 1.8}
              color={variant % 2 === 0 ? '#7dd3fc' : '#a5b4fc'}
              roughness={0.18}
              metalness={0.58}
            />
          </mesh>
          <mesh castShadow position={[0, 1.8 + h, 0]}>
            <boxGeometry args={[1.08, 0.9, 1.08]} />
            <meshStandardMaterial color="#0f172a" emissive="#38bdf8" emissiveIntensity={0.15 + glow * 0.7} roughness={0.28} metalness={0.68} />
          </mesh>
          <mesh castShadow position={[0, 2.9 + h, 0]}>
            <cylinderGeometry args={[0.04, 0.09, 1.5, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.25} />
          </mesh>
          <mesh ref={beaconRef} position={[0, 3.7 + h, 0]}>
            <sphereGeometry args={[0.1, 8, 8]} />
            <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.6} />
          </mesh>
        </group>
      );
    }

    case 'corporate_skyscraper': {
      const h = 11.4 + lvlBonus * 3.8;
      return (
        <group>
          <mesh receiveShadow position={[0, 0.05, 0]}>
            <boxGeometry args={[1.96, 0.1, 1.96]} />
            <meshStandardMaterial color="#1e293b" roughness={0.55} />
          </mesh>
          {/* Tier 1 */}
          <mesh castShadow receiveShadow position={[0, h * 0.25 + 0.1, 0]}>
            <boxGeometry args={[1.66, h * 0.5, 1.66]} />
            <meshStandardMaterial
              map={textures.glassDark}
              emissive="#bae6fd"
              emissiveMap={textures.glassEmissiveCool}
              emissiveIntensity={0.12 + glow * 1.9}
              color="#93c5fd"
              roughness={0.14}
              metalness={0.72}
            />
          </mesh>
          {/* Tier 2 setback */}
          <mesh castShadow receiveShadow position={[0, h * 0.65, 0]}>
            <boxGeometry args={[1.28, h * 0.36, 1.28]} />
            <meshStandardMaterial
              map={textures.glassDark}
              emissive="#fef08a"
              emissiveMap={textures.glassEmissiveCool}
              emissiveIntensity={0.15 + glow * 1.85}
              color="#bae6fd"
              roughness={0.14}
              metalness={0.75}
            />
          </mesh>
          {/* Tier 3 illuminated crown & helipad */}
          <mesh castShadow position={[0, h * 0.92, 0]}>
            <boxGeometry args={[0.92, h * 0.22, 0.92]} />
            <meshStandardMaterial color="#0f172a" emissive="#60a5fa" emissiveIntensity={0.3 + glow * 1.4} metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh position={[0, h * 1.04, 0]}>
            <cylinderGeometry args={[0.36, 0.36, 0.08, 12]} />
            <meshStandardMaterial color="#475569" roughness={0.6} />
          </mesh>
          <mesh castShadow position={[0, h * 1.15, 0]}>
            <cylinderGeometry args={[0.03, 0.08, 2.4, 8]} />
            <meshStandardMaterial color="#f8fafc" metalness={0.85} roughness={0.2} />
          </mesh>
          <mesh ref={beaconRef} position={[0, h * 1.26, 0]}>
            <sphereGeometry args={[0.11, 8, 8]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2.0} />
          </mesh>
        </group>
      );
    }

    // === INDUSTRIAL ===
    case 'warehouse':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.035, 0]}>
            <boxGeometry args={[1.94, 0.07, 1.94]} />
            <meshStandardMaterial color="#64748b" roughness={0.92} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.9 + lvlBonus * 0.6, -0.06]}>
            <boxGeometry args={[1.68, 1.66 + lvlBonus * 1.2, 1.46]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.72} metalness={0.24} />
          </mesh>
          <mesh position={[0, 1.64 + lvlBonus * 1.2, -0.06]}>
            <boxGeometry args={[1.72, 0.24, 1.5]} />
            <meshStandardMaterial color="#f97316" roughness={0.6} />
          </mesh>
          {[-0.44, 0.44].map((dx) => (
            <mesh key={dx} position={[dx, 0.42, 0.68]}>
              <boxGeometry args={[0.56, 0.72, 0.04]} />
              <meshStandardMaterial color="#334155" />
            </mesh>
          ))}
          <mesh castShadow position={[0.54, 0.22, 0.82]}>
            <boxGeometry args={[0.56, 0.34, 0.26]} />
            <meshStandardMaterial color="#0284c7" roughness={0.7} />
          </mesh>
        </group>
      );

    case 'factory_small':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.035, 0]}>
            <boxGeometry args={[1.94, 0.07, 1.94]} />
            <meshStandardMaterial color="#78716c" roughness={0.92} />
          </mesh>
          <mesh castShadow receiveShadow position={[-0.1, 0.78 + lvlBonus * 0.5, 0]}>
            <boxGeometry args={[1.44, 1.42 + lvlBonus, 1.38]} />
            <meshStandardMaterial map={textures.brick} color="#a8a29e" roughness={0.86} />
          </mesh>
          {[-0.36, 0.16].map((rx) => (
            <mesh key={rx} castShadow position={[rx, 1.66 + lvlBonus, 0]} rotation={[0, 0, Math.PI / 4]}>
              <boxGeometry args={[0.42, 0.42, 1.34]} />
              <meshStandardMaterial color="#475569" roughness={0.8} />
            </mesh>
          ))}
          <mesh castShadow position={[0.58, 1.55, -0.46]}>
            <cylinderGeometry args={[0.14, 0.22, 2.95, 10]} />
            <meshStandardMaterial color="#57534e" roughness={0.85} />
          </mesh>
          <mesh position={[0.58, 2.65, -0.46]}>
            <cylinderGeometry args={[0.155, 0.165, 0.26, 10]} />
            <meshStandardMaterial color="#ea580c" />
          </mesh>
          <mesh position={[-0.1, 0.38, 0.7]}>
            <boxGeometry args={[0.7, 0.64, 0.04]} />
            <meshStandardMaterial color="#d97706" />
          </mesh>
        </group>
      );

    case 'logistics_hub':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.035, 0]}>
            <boxGeometry args={[1.94, 0.07, 1.94]} />
            <meshStandardMaterial color="#52525b" roughness={0.92} />
          </mesh>
          <mesh castShadow receiveShadow position={[-0.15, 0.9, -0.3]}>
            <boxGeometry args={[1.5, 1.65, 1.08]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.72} metalness={0.2} />
          </mesh>
          {/* Colorful stacked shipping containers */}
          {[
            { x: -0.48, y: 0.22, z: 0.54, c: '#0284c7' },
            { x: 0.18, y: 0.22, z: 0.54, c: '#ef4444' },
            { x: -0.48, y: 0.54, z: 0.54, c: '#f59e0b' },
            { x: 0.18, y: 0.54, z: 0.54, c: '#10b981' },
          ].map((b, i) => (
            <mesh key={i} castShadow position={[b.x, b.y, b.z]}>
              <boxGeometry args={[0.6, 0.3, 0.34]} />
              <meshStandardMaterial color={b.c} roughness={0.7} />
            </mesh>
          ))}
          {/* Gantry crane */}
          <mesh castShadow position={[0.68, 1.35, 0.45]}>
            <boxGeometry args={[0.12, 2.6, 0.12]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.5} />
          </mesh>
          <mesh castShadow position={[0.1, 2.65, 0.45]}>
            <boxGeometry args={[1.4, 0.14, 0.16]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.5} />
          </mesh>
        </group>
      );

    case 'industrial_plant':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial color="#57534e" roughness={0.94} />
          </mesh>
          <mesh castShadow receiveShadow position={[-0.22, 1.18 + lvlBonus * 0.6, 0]}>
            <boxGeometry args={[1.3, 2.2 + lvlBonus * 1.2, 1.5]} />
            <meshStandardMaterial color="#64748b" roughness={0.78} metalness={0.28} />
          </mesh>
          <mesh castShadow position={[0.62, 1.05, 0.38]}>
            <cylinderGeometry args={[0.26, 0.26, 2.0, 12]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.52} roughness={0.4} />
          </mesh>
          <mesh castShadow position={[0.62, 0.85, -0.25]}>
            <cylinderGeometry args={[0.24, 0.24, 1.6, 12]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.52} roughness={0.4} />
          </mesh>
          <mesh castShadow position={[-0.56, 2.45, -0.45]}>
            <cylinderGeometry args={[0.16, 0.24, 4.7, 10]} />
            <meshStandardMaterial color="#475569" roughness={0.8} />
          </mesh>
          <mesh castShadow position={[-0.1, 2.1, -0.45]}>
            <cylinderGeometry args={[0.14, 0.22, 4.0, 10]} />
            <meshStandardMaterial color="#475569" roughness={0.8} />
          </mesh>
          <mesh position={[-0.56, 4.4, -0.45]}>
            <cylinderGeometry args={[0.18, 0.19, 0.3, 10]} />
            <meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={glow * 0.5} />
          </mesh>
        </group>
      );

    // === CIVIC SERVICES ===
    case 'clinic':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#e2e8f0" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.95, 0]}>
            <boxGeometry args={[1.62, 1.76, 1.42]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.58} />
          </mesh>
          <mesh position={[0, 1.72, 0]}>
            <boxGeometry args={[1.66, 0.18, 1.46]} />
            <meshStandardMaterial color="#0d9488" />
          </mesh>
          <mesh castShadow position={[0, 2.28, -0.15]}>
            <boxGeometry args={[1.02, 0.88, 0.96]} />
            <meshStandardMaterial color="#f1f5f9" />
          </mesh>
          <group position={[0, 2.3, 0.34]}>
            <mesh><boxGeometry args={[0.14, 0.46, 0.05]} /><meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.3 + glow * 1.2} /></mesh>
            <mesh><boxGeometry args={[0.46, 0.14, 0.05]} /><meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.3 + glow * 1.2} /></mesh>
          </group>
          <mesh position={[0, 0.45, 0.72]}>
            <boxGeometry args={[0.78, 0.72, 0.04]} />
            <meshStandardMaterial color="#bae6fd" emissive="#e0f2fe" emissiveIntensity={0.22 + glow * 1.1} />
          </mesh>
        </group>
      );

    case 'hospital':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.96, 0.08, 1.96]} />
            <meshStandardMaterial map={textures.concrete} color="#e2e8f0" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 1.1, 0]}>
            <boxGeometry args={[1.76, 2.05, 1.66]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.55} />
          </mesh>
          <mesh castShadow receiveShadow position={[-0.1, 3.2, -0.1]}>
            <boxGeometry args={[1.28, 2.25, 1.16]} />
            <meshStandardMaterial map={textures.glassRes} emissive="#e0f2fe" emissiveMap={textures.glassEmissiveCool} emissiveIntensity={glow * 1.4} color="#f1f5f9" roughness={0.4} />
          </mesh>
          <mesh position={[0, 2.15, 0]}>
            <boxGeometry args={[1.8, 0.18, 1.7]} />
            <meshStandardMaterial color="#e11d48" />
          </mesh>
          {/* Rooftop helipad */}
          <mesh position={[-0.1, 4.38, -0.1]}>
            <cylinderGeometry args={[0.42, 0.42, 0.08, 14]} />
            <meshStandardMaterial color="#475569" />
          </mesh>
          <group position={[-0.1, 4.44, -0.1]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh position={[-0.14, 0, 0]}><planeGeometry args={[0.07, 0.38]} /><meshBasicMaterial color="#fbbf24" /></mesh>
            <mesh position={[0.14, 0, 0]}><planeGeometry args={[0.07, 0.38]} /><meshBasicMaterial color="#fbbf24" /></mesh>
            <mesh><planeGeometry args={[0.32, 0.07]} /><meshBasicMaterial color="#fbbf24" /></mesh>
          </group>
        </group>
      );

    case 'school':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial color="#70ad5d" roughness={0.94} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.85, -0.12]}>
            <boxGeometry args={[1.66, 1.56, 1.1]} />
            <meshStandardMaterial map={textures.brick} color="#eab308" roughness={0.78} />
          </mesh>
          <mesh castShadow position={[0, 1.72, -0.12]}>
            <boxGeometry args={[1.74, 0.18, 1.18]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
          {/* Little clock gable */}
          <mesh castShadow position={[0, 2.05, 0.25]}>
            <boxGeometry args={[0.48, 0.56, 0.36]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh position={[0, 2.05, 0.44]}>
            <circleGeometry args={[0.14, 12]} />
            <meshStandardMaterial color="#fef08a" emissive="#fde047" emissiveIntensity={glow * 1.2} />
          </mesh>
          {/* Courtyard paved strip */}
          <mesh position={[0, 0.07, 0.62]}>
            <boxGeometry args={[1.4, 0.02, 0.46]} />
            <meshStandardMaterial color="#cbd5e1" />
          </mesh>
        </group>
      );

    case 'university':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.96, 0.08, 1.96]} />
            <meshStandardMaterial color="#67a855" roughness={0.94} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 1.0, 0.06]}>
            <boxGeometry args={[1.74, 1.85, 1.44]} />
            <meshStandardMaterial map={textures.brick} color="#b45309" roughness={0.78} />
          </mesh>
          <mesh castShadow position={[0, 2.15, 0.06]}>
            <coneGeometry args={[1.38, 0.62, 4]} />
            <meshStandardMaterial color="#334155" roughness={0.75} />
          </mesh>
          {/* Historic campus clocktower */}
          <mesh castShadow position={[0, 3.0, -0.35]}>
            <boxGeometry args={[0.62, 4.2, 0.62]} />
            <meshStandardMaterial color="#d6c8b6" roughness={0.72} />
          </mesh>
          <mesh castShadow position={[0, 5.42, -0.35]}>
            <coneGeometry args={[0.48, 0.85, 4]} />
            <meshStandardMaterial color="#0d9488" roughness={0.5} metalness={0.3} />
          </mesh>
          <mesh position={[0, 4.4, -0.02]}>
            <circleGeometry args={[0.18, 12]} />
            <meshStandardMaterial color="#fef9c3" emissive="#fde047" emissiveIntensity={0.35 + glow * 1.5} />
          </mesh>
        </group>
      );

    case 'police_station':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#cbd5e1" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.96, 0]}>
            <boxGeometry args={[1.64, 1.78, 1.44]} />
            <meshStandardMaterial color="#1e3a8a" roughness={0.62} />
          </mesh>
          <mesh castShadow position={[0, 1.92, 0]}>
            <boxGeometry args={[1.72, 0.2, 1.52]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh position={[0, 0.56, 0.73]}>
            <boxGeometry args={[0.92, 0.84, 0.04]} />
            <meshStandardMaterial color="#93c5fd" emissive="#3b82f6" emissiveIntensity={0.28 + glow * 1.4} />
          </mesh>
          <mesh ref={beaconRef} position={[0, 2.25, 0.42]}>
            <sphereGeometry args={[0.12, 8, 8]} />
            <meshStandardMaterial color="#3b82f6" emissive="#3b82f6" emissiveIntensity={1.8} />
          </mesh>
        </group>
      );

    case 'fire_station':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#cbd5e1" />
          </mesh>
          <mesh castShadow receiveShadow position={[-0.12, 0.84, 0.05]}>
            <boxGeometry args={[1.48, 1.54, 1.38]} />
            <meshStandardMaterial color="#dc2626" roughness={0.68} />
          </mesh>
          <mesh castShadow position={[-0.12, 1.66, 0.05]}>
            <boxGeometry args={[1.56, 0.16, 1.46]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh castShadow position={[0.48, 1.92, -0.35]}>
            <boxGeometry args={[0.56, 3.7, 0.56]} />
            <meshStandardMaterial color="#b91c1c" />
          </mesh>
          <mesh castShadow position={[0.48, 3.84, -0.35]}>
            <boxGeometry args={[0.64, 0.18, 0.64]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          {[-0.44, 0.14].map((gx) => (
            <mesh key={gx} position={[gx, 0.44, 0.75]}>
              <boxGeometry args={[0.46, 0.76, 0.04]} />
              <meshStandardMaterial color="#e2e8f0" />
            </mesh>
          ))}
          <mesh ref={beaconRef} position={[0.48, 4.02, -0.35]}>
            <sphereGeometry args={[0.11, 8, 8]} />
            <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.8} />
          </mesh>
        </group>
      );

    case 'city_hall':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.06, 0]}>
            <boxGeometry args={[1.96, 0.12, 1.96]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.7} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 1.15, 0]}>
            <boxGeometry args={[1.7, 2.05, 1.48]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.62} />
          </mesh>
          {/* Neoclassical columns */}
          {[-0.54, -0.18, 0.18, 0.54].map((cx) => (
            <mesh key={cx} castShadow position={[cx, 1.05, 0.78]}>
              <cylinderGeometry args={[0.075, 0.09, 1.85, 8]} />
              <meshStandardMaterial color="#f8fafc" />
            </mesh>
          ))}
          {/* Iconic golden-capped dome */}
          <mesh castShadow position={[0, 2.45, 0]}>
            <cylinderGeometry args={[0.62, 0.68, 0.62, 14]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh castShadow position={[0, 2.75, 0]}>
            <sphereGeometry args={[0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.78} roughness={0.28} emissive="#d97706" emissiveIntensity={glow * 0.55} />
          </mesh>
          <mesh position={[0, 3.65, 0]}>
            <cylinderGeometry args={[0.03, 0.06, 0.7, 6]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.8} />
          </mesh>
        </group>
      );

    case 'library':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#d6d3d1" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.92, 0]}>
            <boxGeometry args={[1.64, 1.7, 1.38]} />
            <meshStandardMaterial color="#d4a373" roughness={0.72} />
          </mesh>
          <mesh castShadow position={[0, 1.86, 0]}>
            <boxGeometry args={[1.82, 0.24, 1.56]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
          <mesh position={[0, 0.85, 0.7]}>
            <boxGeometry args={[1.38, 1.15, 0.04]} />
            <meshStandardMaterial color="#e0f2fe" emissive="#fef08a" emissiveIntensity={0.22 + glow * 1.4} />
          </mesh>
        </group>
      );

    case 'museum':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.05, 0]}>
            <boxGeometry args={[1.96, 0.1, 1.96]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 1.1, 0]}>
            <boxGeometry args={[1.7, 1.96, 1.5]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.45} metalness={0.1} />
          </mesh>
          {/* Sculptural tilted glass wing */}
          <mesh castShadow position={[0.2, 2.25, 0.1]} rotation={[0.14, 0.4, 0.16]}>
            <octahedronGeometry args={[0.85, 0]} />
            <meshStandardMaterial color="#c084fc" emissive="#a855f7" emissiveIntensity={0.18 + glow * 0.9} roughness={0.18} metalness={0.6} />
          </mesh>
        </group>
      );

    case 'stadium':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.98, 0.06, 1.98]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.85} />
          </mesh>
          {/* Tiered architectural bowl shell */}
          <mesh castShadow receiveShadow position={[0, 0.42, 0]}>
            <cylinderGeometry args={[0.92, 0.84, 0.72, 24]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
          </mesh>
          {/* Upper canopy fascia ring */}
          <mesh castShadow position={[0, 0.82, 0]}>
            <cylinderGeometry args={[0.97, 0.92, 0.16, 24]} />
            <meshStandardMaterial color="#334155" roughness={0.42} metalness={0.35} />
          </mesh>
          {/* Dark recessed seating ring */}
          <mesh position={[0, 0.905, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.66, 0.91, 24]} />
            <meshStandardMaterial color="#475569" roughness={0.85} />
          </mesh>
          {/* Turf pitch with crisp white center markings */}
          <mesh position={[0, 0.895, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.67, 24]} />
            <meshStandardMaterial color="#2f7d45" roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.91, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.14, 0.16, 20]} />
            <meshBasicMaterial color="#f1f5f9" />
          </mesh>
          {/* Subtle architectural accent rim */}
          <mesh position={[0, 0.91, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.93, 0.032, 8, 28]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.18 + glow * 1.1} />
          </mesh>
          {/* 4 slender floodlight masts */}
          {[
            [-0.78, -0.78],
            [0.78, -0.78],
            [-0.78, 0.78],
            [0.78, 0.78],
          ].map(([fx, fz], i) => (
            <group key={i} position={[fx, 0.08, fz]}>
              <mesh position={[0, 0.86, 0]}>
                <cylinderGeometry args={[0.025, 0.038, 1.72, 6]} />
                <meshStandardMaterial color="#475569" metalness={0.5} />
              </mesh>
              <mesh position={[0, 1.74, 0]}>
                <boxGeometry args={[0.2, 0.09, 0.12]} />
                <meshStandardMaterial color="#f8fafc" emissive="#fef9c3" emissiveIntensity={0.28 + glow * 2.4} />
              </mesh>
            </group>
          ))}
        </group>
      );

    // === UTILITIES ===
    case 'wind_turbine':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <cylinderGeometry args={[0.48, 0.54, 0.08, 12]} />
            <meshStandardMaterial color="#cbd5e1" />
          </mesh>
          <mesh castShadow position={[0, 2.55, 0]}>
            <cylinderGeometry args={[0.09, 0.2, 5.0, 10]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.45} metalness={0.2} />
          </mesh>
          <mesh castShadow position={[0, 5.05, 0.08]}>
            <boxGeometry args={[0.26, 0.26, 0.62]} />
            <meshStandardMaterial color="#e2e8f0" />
          </mesh>
          {/* Rotating 3-blade rotor */}
          <group ref={rotorRef} position={[0, 5.05, 0.4]}>
            {[0, 1, 2].map((b) => (
              <mesh key={b} rotation={[0, 0, (b * Math.PI * 2) / 3]}>
                <boxGeometry args={[0.14, 3.6, 0.05]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.35} />
              </mesh>
            ))}
            <mesh>
              <sphereGeometry args={[0.16, 8, 8]} />
              <meshStandardMaterial color="#38bdf8" />
            </mesh>
          </group>
        </group>
      );

    case 'solar_farm':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.94, 0.06, 1.94]} />
            <meshStandardMaterial color="#588a4f" roughness={0.94} />
          </mesh>
          {[-0.48, 0.48].map((sz) => (
            <group key={sz} position={[0, 0.34, sz]}>
              <mesh castShadow rotation={[0.42, 0, 0]}>
                <boxGeometry args={[1.64, 0.08, 0.68]} />
                <meshStandardMaterial color="#1e3a8a" roughness={0.18} metalness={0.78} />
              </mesh>
              <mesh position={[-0.55, -0.18, 0]}>
                <boxGeometry args={[0.08, 0.34, 0.08]} />
                <meshStandardMaterial color="#64748b" />
              </mesh>
              <mesh position={[0.55, -0.18, 0]}>
                <boxGeometry args={[0.08, 0.34, 0.08]} />
                <meshStandardMaterial color="#64748b" />
              </mesh>
            </group>
          ))}
        </group>
      );

    case 'power_plant':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.96, 0.08, 1.96]} />
            <meshStandardMaterial color="#52525b" />
          </mesh>
          <mesh castShadow receiveShadow position={[-0.25, 1.0, 0.1]}>
            <boxGeometry args={[1.22, 1.88, 1.48]} />
            <meshStandardMaterial color="#475569" roughness={0.78} />
          </mesh>
          {/* Twin cooling towers */}
          {[[0.55, -0.35], [0.55, 0.45]].map(([tx, tz], i) => (
            <mesh key={i} castShadow position={[tx, 1.85, tz]}>
              <cylinderGeometry args={[0.26, 0.38, 3.6, 12]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.85} />
            </mesh>
          ))}
          <mesh position={[-0.25, 2.02, 0.1]}>
            <boxGeometry args={[1.28, 0.2, 1.54]} />
            <meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={glow * 0.6} />
          </mesh>
        </group>
      );

    case 'water_tower':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.8, 0.08, 1.8]} />
            <meshStandardMaterial color="#64748b" />
          </mesh>
          {[
            [-0.36, -0.36],
            [0.36, -0.36],
            [-0.36, 0.36],
            [0.36, 0.36],
          ].map(([lx, lz], i) => (
            <mesh key={i} castShadow position={[lx, 1.45, lz]}>
              <cylinderGeometry args={[0.07, 0.09, 2.8, 6]} />
              <meshStandardMaterial color="#475569" metalness={0.5} />
            </mesh>
          ))}
          <mesh castShadow position={[0, 3.15, 0]}>
            <cylinderGeometry args={[0.66, 0.66, 1.0, 14]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.35} metalness={0.25} />
          </mesh>
          <mesh castShadow position={[0, 3.92, 0]}>
            <coneGeometry args={[0.7, 0.56, 14]} />
            <meshStandardMaterial color="#0284c7" roughness={0.4} />
          </mesh>
        </group>
      );

    case 'water_pump':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial color="#94a3b8" />
          </mesh>
          <mesh castShadow position={[-0.4, 0.72, -0.25]}>
            <boxGeometry args={[0.96, 1.32, 1.1]} />
            <meshStandardMaterial color="#e2e8f0" />
          </mesh>
          {/* Twin clarifier water basins */}
          {[[0.46, -0.38], [0.46, 0.44]].map(([bx, bz], i) => (
            <group key={i} position={[bx, 0.25, bz]}>
              <mesh>
                <cylinderGeometry args={[0.38, 0.38, 0.42, 14]} />
                <meshStandardMaterial color="#cbd5e1" />
              </mesh>
              <mesh position={[0, 0.16, 0]}>
                <cylinderGeometry args={[0.32, 0.32, 0.16, 14]} />
                <meshStandardMaterial color="#0ea5e9" roughness={0.18} metalness={0.35} />
              </mesh>
            </group>
          ))}
        </group>
      );

    case 'recycling_center':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial color="#64748b" />
          </mesh>
          <mesh castShadow position={[0, 0.85, -0.1]}>
            <boxGeometry args={[1.58, 1.56, 1.32]} />
            <meshStandardMaterial color="#10b981" roughness={0.68} />
          </mesh>
          <mesh castShadow position={[0, 1.72, -0.1]}>
            <boxGeometry args={[1.64, 0.18, 1.38]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          {[-0.45, 0, 0.45].map((bx, i) => (
            <mesh key={i} castShadow position={[bx, 0.24, 0.72]}>
              <boxGeometry args={[0.32, 0.36, 0.28]} />
              <meshStandardMaterial color={['#3b82f6', '#fbbf24', '#22c55e'][i]} />
            </mesh>
          ))}
        </group>
      );

    // === TRANSPORT ===
    case 'bus_stop':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.82, 0.08, 1.82]} />
            <meshStandardMaterial map={textures.concrete} color="#d6dbe0" />
          </mesh>
          <mesh castShadow position={[0, 0.56, -0.35]}>
            <boxGeometry args={[1.18, 0.96, 0.08]} />
            <meshStandardMaterial color="#7dd3fc" transparent opacity={0.7} />
          </mesh>
          <mesh castShadow position={[0, 1.06, -0.22]}>
            <boxGeometry args={[1.32, 0.1, 0.62]} />
            <meshStandardMaterial color="#f59e0b" />
          </mesh>
          <mesh position={[0.72, 0.72, 0.42]}>
            <cylinderGeometry args={[0.03, 0.03, 1.36, 6]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
          <mesh position={[0.72, 1.38, 0.42]}>
            <boxGeometry args={[0.26, 0.26, 0.06]} />
            <meshStandardMaterial color="#f59e0b" emissive="#fbbf24" emissiveIntensity={glow * 1.1} />
          </mesh>
        </group>
      );

    case 'bus_depot':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial color="#475569" />
          </mesh>
          <mesh castShadow position={[0, 0.92, -0.2]}>
            <boxGeometry args={[1.68, 1.68, 1.24]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.62} />
          </mesh>
          <mesh castShadow position={[0, 1.8, -0.2]}>
            <boxGeometry args={[1.76, 0.18, 1.32]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
          {[-0.45, 0.45].map((dx) => (
            <mesh key={dx} position={[dx, 0.46, 0.44]}>
              <boxGeometry args={[0.58, 0.78, 0.04]} />
              <meshStandardMaterial color="#e2e8f0" />
            </mesh>
          ))}
        </group>
      );

    case 'metro_station':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.05, 0]}>
            <boxGeometry args={[1.94, 0.1, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#cbd5e1" />
          </mesh>
          <mesh castShadow position={[0, 0.75, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.78, 0.78, 1.62, 14, 1, false, 0, Math.PI]} />
            <meshStandardMaterial color="#06b6d4" emissive="#06b6d4" emissiveIntensity={0.22 + glow * 1.2} roughness={0.28} metalness={0.5} />
          </mesh>
          <mesh position={[0, 1.56, 0.7]}>
            <boxGeometry args={[0.92, 0.3, 0.1]} />
            <meshStandardMaterial color="#0f172a" emissive="#22d3ee" emissiveIntensity={0.45 + glow * 1.8} />
          </mesh>
        </group>
      );

    case 'rail_station':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.05, 0]}>
            <boxGeometry args={[1.96, 0.1, 1.96]} />
            <meshStandardMaterial map={textures.concrete} color="#d6d3d1" />
          </mesh>
          <mesh castShadow position={[0, 0.9, 0]}>
            <boxGeometry args={[1.76, 1.62, 1.54]} />
            <meshStandardMaterial color="#f5f0e6" roughness={0.7} />
          </mesh>
          {/* Classic vaulted train shed roof */}
          <mesh castShadow position={[0, 1.95, 0]} rotation={[0, Math.PI / 2, Math.PI / 2]}>
            <cylinderGeometry args={[0.78, 0.78, 1.8, 14, 1, false, 0, Math.PI]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.14 + glow * 0.9} roughness={0.22} metalness={0.5} />
          </mesh>
          <mesh position={[0, 1.85, 0.8]}>
            <boxGeometry args={[1.0, 0.3, 0.08]} />
            <meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={0.3 + glow * 1.2} />
          </mesh>
        </group>
      );

    // === LANDSCAPING & LANDMARKS ===
    case 'trees':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.025, 0]}>
            <boxGeometry args={[1.9, 0.05, 1.9]} />
            <meshStandardMaterial color="#589a4d" roughness={0.96} />
          </mesh>
          {[
            { x: -0.45, z: -0.42, s: 1.05, c: '#2d6a4f' },
            { x: 0.42, z: -0.3, s: 0.88, c: '#40916c' },
            { x: -0.08, z: 0.42, s: 0.94, c: '#1b4332' },
            { x: 0.54, z: 0.5, s: 0.72, c: '#52b788' },
          ].map((t, i) => (
            <group key={i} position={[t.x, 0.04, t.z]} scale={t.s}>
              <mesh castShadow position={[0, 0.34, 0]}>
                <cylinderGeometry args={[0.08, 0.11, 0.68, 6]} />
                <meshStandardMaterial color="#6b4423" />
              </mesh>
              <mesh castShadow position={[0, 0.88, 0]}>
                <coneGeometry args={[0.48, 0.9, 7]} />
                <meshStandardMaterial color={t.c} />
              </mesh>
              <mesh castShadow position={[0, 1.32, 0]}>
                <coneGeometry args={[0.34, 0.66, 7]} />
                <meshStandardMaterial color={t.c} />
              </mesh>
            </group>
          ))}
        </group>
      );

    case 'park':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.94, 0.06, 1.94]} />
            <meshStandardMaterial color="#4ade80" roughness={0.94} />
          </mesh>
          <mesh receiveShadow position={[0, 0.068, 0]}>
            <boxGeometry args={[0.36, 0.02, 1.9]} />
            <meshStandardMaterial color="#e5e7eb" />
          </mesh>
          <mesh receiveShadow position={[0, 0.068, 0]}>
            <boxGeometry args={[1.9, 0.02, 0.36]} />
            <meshStandardMaterial color="#e5e7eb" />
          </mesh>
          <mesh receiveShadow position={[0, 0.095, 0]}>
            <cylinderGeometry args={[0.44, 0.48, 0.06, 14]} />
            <meshStandardMaterial color="#cbd5e1" />
          </mesh>
          <mesh position={[0, 0.14, 0]}>
            <cylinderGeometry args={[0.28, 0.3, 0.06, 14]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.18} metalness={0.35} />
          </mesh>
          {[[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].map(([tx, tz], i) => (
            <group key={i} position={[tx, 0.06, tz]}>
              <mesh castShadow position={[0, 0.28, 0]}>
                <cylinderGeometry args={[0.06, 0.08, 0.56, 6]} />
                <meshStandardMaterial color="#713f12" />
              </mesh>
              <mesh castShadow position={[0, 0.72, 0]}>
                <sphereGeometry args={[0.32, 9, 8]} />
                <meshStandardMaterial color={i % 2 === 0 ? '#16a34a' : '#22c55e'} />
              </mesh>
            </group>
          ))}
        </group>
      );

    case 'playground':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.92, 0.06, 1.92]} />
            <meshStandardMaterial color="#67b863" roughness={0.95} />
          </mesh>
          <mesh receiveShadow position={[0, 0.065, 0]}>
            <boxGeometry args={[1.38, 0.02, 1.38]} />
            <meshStandardMaterial color="#fcd34d" roughness={0.95} />
          </mesh>
          <mesh castShadow position={[-0.25, 0.48, -0.25]}>
            <boxGeometry args={[0.52, 0.78, 0.52]} />
            <meshStandardMaterial color="#f97316" />
          </mesh>
          <mesh castShadow position={[-0.25, 1.0, -0.25]}>
            <coneGeometry args={[0.42, 0.34, 4]} />
            <meshStandardMaterial color="#3b82f6" />
          </mesh>
          <mesh castShadow position={[0.25, 0.32, -0.25]} rotation={[0, 0, -0.7]}>
            <boxGeometry args={[0.18, 0.65, 0.24]} />
            <meshStandardMaterial color="#ef4444" />
          </mesh>
        </group>
      );

    case 'sports_field':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.96, 0.08, 1.96]} />
            <meshStandardMaterial color="#16a34a" roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.085, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.28, 0.33, 20]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0, 0.085, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.65, 0.04]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          {/* Bleachers */}
          <mesh castShadow position={[0, 0.24, -0.82]}>
            <boxGeometry args={[1.5, 0.34, 0.24]} />
            <meshStandardMaterial color="#cbd5e1" />
          </mesh>
          {/* Floodlights */}
          {[[-0.86, 0.86], [0.86, 0.86]].map(([fx, fz], i) => (
            <group key={i} position={[fx, 0.08, fz]}>
              <mesh position={[0, 0.85, 0]}>
                <cylinderGeometry args={[0.025, 0.035, 1.7, 6]} />
                <meshStandardMaterial color="#475569" />
              </mesh>
              <mesh position={[0, 1.72, 0]}>
                <boxGeometry args={[0.2, 0.1, 0.14]} />
                <meshStandardMaterial color="#ffffff" emissive="#fef9c3" emissiveIntensity={0.3 + glow * 2.2} />
              </mesh>
            </group>
          ))}
        </group>
      );

    case 'street_decor':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.94, 0.08, 1.94]} />
            <meshStandardMaterial map={textures.concrete} color="#e2e8f0" />
          </mesh>
          <mesh castShadow position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.66, 0.72, 0.24, 16]} />
            <meshStandardMaterial color="#cbd5e1" />
          </mesh>
          <mesh position={[0, 0.26, 0]}>
            <cylinderGeometry args={[0.52, 0.52, 0.16, 16]} />
            <meshStandardMaterial color="#0ea5e9" roughness={0.16} metalness={0.35} />
          </mesh>
          <mesh castShadow position={[0, 0.52, 0]}>
            <cylinderGeometry args={[0.1, 0.14, 0.54, 10]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh ref={waterJetRef} position={[0, 0.94, 0]}>
            <coneGeometry args={[0.22, 0.44, 10]} />
            <meshStandardMaterial color="#7dd3fc" transparent opacity={0.82} />
          </mesh>
          {[[-0.72, -0.72], [0.72, -0.72], [-0.72, 0.72], [0.72, 0.72]].map(([lx, lz], i) => (
            <group key={i} position={[lx, 0.08, lz]}>
              <mesh position={[0, 0.42, 0]}>
                <cylinderGeometry args={[0.025, 0.035, 0.74, 6]} />
                <meshStandardMaterial color="#334155" />
              </mesh>
              <mesh position={[0, 0.82, 0]}>
                <sphereGeometry args={[0.09, 8, 8]} />
                <meshStandardMaterial color="#fef9c3" emissive="#fde047" emissiveIntensity={0.25 + glow * 2.5} />
              </mesh>
            </group>
          ))}
        </group>
      );

    case 'waterfront_plaza':
      return (
        <group>
          {/* Warm wooden boardwalk deck */}
          <mesh receiveShadow position={[0, 0.06, 0]}>
            <boxGeometry args={[1.94, 0.12, 1.94]} />
            <meshStandardMaterial color="#a16207" roughness={0.88} />
          </mesh>
          {/* Cafe umbrellas */}
          {[[-0.45, -0.35], [0.45, -0.35], [0, 0.42]].map(([ux, uz], i) => (
            <group key={i} position={[ux, 0.12, uz]}>
              <mesh position={[0, 0.34, 0]}>
                <cylinderGeometry args={[0.025, 0.025, 0.68, 6]} />
                <meshStandardMaterial color="#f8fafc" />
              </mesh>
              <mesh castShadow position={[0, 0.68, 0]}>
                <coneGeometry args={[0.36, 0.18, 8]} />
                <meshStandardMaterial color={['#38bdf8', '#fb923c', '#f43f5e'][i]} />
              </mesh>
            </group>
          ))}
          {[[-0.82, 0.82], [0.82, -0.82]].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, 0.62, lz]}>
              <sphereGeometry args={[0.09, 8, 8]} />
              <meshStandardMaterial color="#fef08a" emissive="#fde047" emissiveIntensity={0.35 + glow * 2.2} />
            </mesh>
          ))}
        </group>
      );

    case 'landmark_tower':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.06, 0]}>
            <boxGeometry args={[1.98, 0.12, 1.98]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.55} />
          </mesh>
          <mesh castShadow position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.82, 0.94, 0.88, 8]} />
            <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.5} />
          </mesh>
          <mesh position={[0, 1.02, 0]}>
            <cylinderGeometry args={[0.84, 0.84, 0.14, 8]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.8} roughness={0.22} />
          </mesh>
          <mesh castShadow position={[0, 5.2, 0]}>
            <cylinderGeometry args={[0.34, 0.6, 8.2, 10]} />
            <meshStandardMaterial
              map={textures.glassDark}
              emissive="#fef08a"
              emissiveMap={textures.glassEmissiveCool}
              emissiveIntensity={0.28 + glow * 1.8}
              color="#bae6fd"
              roughness={0.16}
              metalness={0.72}
            />
          </mesh>
          <mesh castShadow position={[0, 9.2, 0]}>
            <cylinderGeometry args={[1.0, 0.65, 0.8, 14]} />
            <meshStandardMaterial color="#0f172a" emissive="#fbbf24" emissiveIntensity={0.25 + glow * 1.2} roughness={0.22} metalness={0.78} />
          </mesh>
          <mesh position={[0, 9.22, 0]}>
            <cylinderGeometry args={[1.02, 1.02, 0.18, 14]} />
            <meshStandardMaterial color="#fef08a" emissive="#fbbf24" emissiveIntensity={0.45 + glow * 2.2} />
          </mesh>
          <mesh castShadow position={[0, 9.85, 0]}>
            <sphereGeometry args={[0.48, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.88} roughness={0.2} />
          </mesh>
          <mesh castShadow position={[0, 11.9, 0]}>
            <cylinderGeometry args={[0.04, 0.14, 4.0, 8]} />
            <meshStandardMaterial color="#f8fafc" metalness={0.88} roughness={0.2} />
          </mesh>
          <mesh ref={beaconRef} position={[0, 13.95, 0]}>
            <sphereGeometry args={[0.16, 10, 10]} />
            <meshStandardMaterial color="#fbbf24" emissive="#fbbf24" emissiveIntensity={2.2} />
          </mesh>
        </group>
      );

    default:
      return null;
  }
};
