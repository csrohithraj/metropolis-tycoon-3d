import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BuildingTypeId } from '../types/game';
import { getSharedTextures } from './textures';

interface BuildingMeshProps {
  type: BuildingTypeId;
  variant?: number;
  nightFactor: number;
  isPreview?: boolean;
  previewValid?: boolean;
}

const HOUSE_WALLS = ['#f8fafc', '#fef3c7', '#e0f2fe', '#fce7f3'];
const HOUSE_ROOFS = ['#c2410c', '#991b1b', '#334155', '#1e40af'];
const TOWNHOUSE_COLORS = ['#d97757', '#d4a373', '#94a3b8', '#b08968'];
const SHOP_AWNINGS = ['#ef4444', '#0284c7', '#10b981', '#f59e0b'];

export const BuildingMesh: React.FC<BuildingMeshProps> = ({
  type,
  variant = 0,
  nightFactor,
  isPreview = false,
  previewValid = true,
}) => {
  const textures = useMemo(() => getSharedTextures(), []);
  const beaconRef = useRef<THREE.Mesh>(null);
  const waterJetRef = useRef<THREE.Mesh>(null);

  const glow = isPreview ? 0 : Math.max(0, nightFactor);

  useFrame(({ clock }) => {
    if (beaconRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 3.5);
      const mat = beaconRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.2 + pulse * 2.4;
    }
    if (waterJetRef.current) {
      waterJetRef.current.scale.y = 0.85 + Math.sin(clock.elapsedTime * 5) * 0.2;
    }
  });

  // Override material tint when rendered as a ghost placement preview
  if (isPreview) {
    const tint = previewValid ? '#22c55e' : '#ef4444';
    const previewHeights: Record<BuildingTypeId, number> = {
      house_small: 1.5,
      res_medium: 2.9,
      apartment_large: 6.2,
      shop_small: 1.8,
      commercial_block: 3.4,
      office_tower: 8.0,
      factory_small: 2.2,
      warehouse: 2.3,
      industrial_plant: 4.4,
      road_straight: 0.14,
      road_intersection: 0.18,
      trees: 1.8,
      park: 0.9,
      street_decor: 1.2,
      clinic: 2.8,
      fire_station: 3.5,
      landmark_tower: 10.6,
    };
    const h = previewHeights[type];
    const foot = type.startsWith('road') ? 1.94 : 1.72;
    return (
      <group>
        <mesh position={[0, h / 2 + 0.04, 0]}>
          <boxGeometry args={[foot, h, foot]} />
          <meshStandardMaterial color={tint} transparent opacity={0.48} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.78, 0.98, 4]} />
          <meshBasicMaterial color={tint} transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      </group>
    );
  }

  switch (type) {
    case 'house_small': {
      const wall = HOUSE_WALLS[variant % HOUSE_WALLS.length];
      const roof = HOUSE_ROOFS[variant % HOUSE_ROOFS.length];
      return (
        <group>
          {/* Yard plot */}
          <mesh receiveShadow position={[0, 0.025, 0]}>
            <boxGeometry args={[1.88, 0.05, 1.88]} />
            <meshStandardMaterial color="#70ad5d" roughness={0.95} />
          </mesh>
          {/* Driveway / path */}
          <mesh receiveShadow position={[0.3, 0.055, 0.56]}>
            <boxGeometry args={[0.32, 0.02, 0.7]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.88} />
          </mesh>
          {/* Main body */}
          <mesh castShadow receiveShadow position={[0, 0.48, -0.08]}>
            <boxGeometry args={[1.18, 0.88, 1.04]} />
            <meshStandardMaterial color={wall} roughness={0.78} />
          </mesh>
          {/* Pitched roof */}
          <mesh castShadow receiveShadow position={[0, 1.18, -0.08]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[0.98, 0.62, 4]} />
            <meshStandardMaterial color={roof} roughness={0.82} />
          </mesh>
          {/* Chimney */}
          <mesh castShadow position={[0.34, 1.24, -0.25]}>
            <boxGeometry args={[0.18, 0.42, 0.18]} />
            <meshStandardMaterial color="#78716c" roughness={0.9} />
          </mesh>
          {/* Front door */}
          <mesh position={[0.25, 0.25, 0.45]}>
            <boxGeometry args={[0.22, 0.42, 0.04]} />
            <meshStandardMaterial color="#78350f" roughness={0.85} />
          </mesh>
          {/* Glowing windows */}
          {[-0.3, 0.02].map((wx) => (
            <mesh key={wx} position={[wx, 0.58, 0.45]}>
              <boxGeometry args={[0.2, 0.22, 0.04]} />
              <meshStandardMaterial
                color={glow > 0.3 ? '#fef08a' : '#7dd3fc'}
                emissive="#fde047"
                emissiveIntensity={glow * 1.6}
              />
            </mesh>
          ))}
          <mesh position={[-0.6, 0.58, -0.08]}>
            <boxGeometry args={[0.04, 0.22, 0.24]} />
            <meshStandardMaterial
              color={glow > 0.3 ? '#fef08a' : '#7dd3fc'}
              emissive="#fde047"
              emissiveIntensity={glow * 1.6}
            />
          </mesh>
          {/* Cute backyard bush / tree */}
          <mesh castShadow position={[-0.65, 0.32, 0.58]}>
            <sphereGeometry args={[0.22, 8, 8]} />
            <meshStandardMaterial color="#2d6a4f" roughness={0.9} />
          </mesh>
          <mesh castShadow position={[0.68, 0.45, -0.6]}>
            <cylinderGeometry args={[0.06, 0.08, 0.42, 6]} />
            <meshStandardMaterial color="#6b4423" roughness={0.95} />
          </mesh>
          <mesh castShadow position={[0.68, 0.72, -0.6]}>
            <coneGeometry args={[0.28, 0.58, 7]} />
            <meshStandardMaterial color="#40916c" roughness={0.88} />
          </mesh>
        </group>
      );
    }

    case 'res_medium': {
      const colorA = TOWNHOUSE_COLORS[variant % TOWNHOUSE_COLORS.length];
      const colorB = TOWNHOUSE_COLORS[(variant + 1) % TOWNHOUSE_COLORS.length];
      return (
        <group>
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.9, 0.06, 1.9]} />
            <meshStandardMaterial map={textures.concrete} color="#cbd5e1" roughness={0.88} />
          </mesh>
          {/* Twin townhouse units */}
          <mesh castShadow receiveShadow position={[-0.4, 1.25, 0]}>
            <boxGeometry args={[0.78, 2.4, 1.38]} />
            <meshStandardMaterial color={colorA} roughness={0.8} />
          </mesh>
          <mesh castShadow receiveShadow position={[0.4, 1.5, -0.05]}>
            <boxGeometry args={[0.78, 2.9, 1.3]} />
            <meshStandardMaterial color={colorB} roughness={0.8} />
          </mesh>
          {/* Rooftop parapets & AC boxes */}
          <mesh castShadow position={[-0.4, 2.52, 0]}>
            <boxGeometry args={[0.84, 0.14, 1.44]} />
            <meshStandardMaterial color="#475569" roughness={0.85} />
          </mesh>
          <mesh castShadow position={[0.4, 3.02, -0.05]}>
            <boxGeometry args={[0.84, 0.14, 1.36]} />
            <meshStandardMaterial color="#334155" roughness={0.85} />
          </mesh>
          <mesh castShadow position={[0.4, 3.2, -0.1]}>
            <boxGeometry args={[0.35, 0.24, 0.35]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.7} />
          </mesh>
          {/* Window rows */}
          {[0.65, 1.25, 1.85].map((wy) => (
            <React.Fragment key={wy}>
              <mesh position={[-0.4, wy, 0.7]}>
                <boxGeometry args={[0.5, 0.28, 0.03]} />
                <meshStandardMaterial
                  color={glow > 0.3 ? '#fde68a' : '#7dd3fc'}
                  emissive="#fde047"
                  emissiveIntensity={glow * 1.4}
                />
              </mesh>
              <mesh position={[0.4, wy, 0.62]}>
                <boxGeometry args={[0.5, 0.28, 0.03]} />
                <meshStandardMaterial
                  color={glow > 0.3 ? '#fde68a' : '#bae6fd'}
                  emissive="#fbbf24"
                  emissiveIntensity={glow * 1.4}
                />
              </mesh>
            </React.Fragment>
          ))}
          <mesh position={[0.4, 2.45, 0.62]}>
            <boxGeometry args={[0.5, 0.28, 0.03]} />
            <meshStandardMaterial
              color={glow > 0.3 ? '#fef08a' : '#7dd3fc'}
              emissive="#fde047"
              emissiveIntensity={glow * 1.5}
            />
          </mesh>
        </group>
      );
    }

    case 'apartment_large': {
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.92, 0.08, 1.92]} />
            <meshStandardMaterial map={textures.concrete} color="#c5cdd6" roughness={0.85} />
          </mesh>
          {/* Podium */}
          <mesh castShadow receiveShadow position={[0, 0.55, 0]}>
            <boxGeometry args={[1.66, 1.0, 1.66]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.78} />
          </mesh>
          {/* Main tower */}
          <mesh castShadow receiveShadow position={[0, 3.45, 0]}>
            <boxGeometry args={[1.36, 4.9, 1.32]} />
            <meshStandardMaterial
              map={textures.glassFacade}
              emissive="#fef08a"
              emissiveMap={textures.glassEmissive}
              emissiveIntensity={glow * 1.6}
              color={variant % 2 === 0 ? '#f1f5f9' : '#e0f2fe'}
              roughness={0.4}
              metalness={0.2}
            />
          </mesh>
          {/* Balcony ribs */}
          {[1.8, 2.7, 3.6, 4.5, 5.4].map((by) => (
            <mesh key={by} castShadow position={[0, by, 0]}>
              <boxGeometry args={[1.5, 0.12, 1.44]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.7} />
            </mesh>
          ))}
          {/* Rooftop penthouse & garden */}
          <mesh castShadow position={[-0.22, 6.2, -0.15]}>
            <boxGeometry args={[0.7, 0.6, 0.72]} />
            <meshStandardMaterial color="#475569" roughness={0.72} />
          </mesh>
          <mesh position={[0.36, 6.02, 0.34]}>
            <boxGeometry args={[0.42, 0.24, 0.42]} />
            <meshStandardMaterial color="#22c55e" roughness={0.9} />
          </mesh>
        </group>
      );
    }

    case 'shop_small': {
      const awning = SHOP_AWNINGS[variant % SHOP_AWNINGS.length];
      return (
        <group>
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.9, 0.06, 1.9]} />
            <meshStandardMaterial map={textures.concrete} color="#d6d3d1" roughness={0.85} />
          </mesh>
          {/* Main retail block */}
          <mesh castShadow receiveShadow position={[0, 0.78, -0.08]}>
            <boxGeometry args={[1.48, 1.46, 1.32]} />
            <meshStandardMaterial color="#f5f0e6" roughness={0.8} />
          </mesh>
          {/* Colored roof trim */}
          <mesh castShadow position={[0, 1.58, -0.08]}>
            <boxGeometry args={[1.58, 0.2, 1.42]} />
            <meshStandardMaterial color={awning} roughness={0.65} />
          </mesh>
          {/* Striped awning */}
          <mesh castShadow position={[0, 0.82, 0.74]} rotation={[0.35, 0, 0]}>
            <boxGeometry args={[1.38, 0.08, 0.44]} />
            <meshStandardMaterial color={awning} roughness={0.6} />
          </mesh>
          {/* Storefront glowing glass */}
          <mesh position={[0, 0.42, 0.59]}>
            <boxGeometry args={[1.18, 0.56, 0.04]} />
            <meshStandardMaterial
              color={glow > 0.25 ? '#fef08a' : '#bae6fd'}
              emissive="#fde047"
              emissiveIntensity={0.25 + glow * 1.6}
              roughness={0.25}
            />
          </mesh>
          {/* Rooftop signboard */}
          <mesh castShadow position={[0, 1.88, 0.36]}>
            <boxGeometry args={[0.92, 0.32, 0.1]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive={awning}
              emissiveIntensity={0.18 + glow * 0.9}
            />
          </mesh>
        </group>
      );
    }

    case 'commercial_block': {
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.92, 0.08, 1.92]} />
            <meshStandardMaterial map={textures.concrete} color="#cbd5e1" roughness={0.82} />
          </mesh>
          {/* Ground floor retail podium */}
          <mesh castShadow receiveShadow position={[0, 0.55, 0]}>
            <boxGeometry args={[1.68, 1.0, 1.64]} />
            <meshStandardMaterial color="#334155" roughness={0.65} />
          </mesh>
          {/* Glowing entrance arcade */}
          <mesh position={[0, 0.42, 0.83]}>
            <boxGeometry args={[1.36, 0.6, 0.04]} />
            <meshStandardMaterial
              color="#e0f2fe"
              emissive="#7dd3fc"
              emissiveIntensity={0.2 + glow * 1.2}
            />
          </mesh>
          {/* Upper floors */}
          <mesh castShadow receiveShadow position={[0, 2.05, 0]}>
            <boxGeometry args={[1.52, 2.05, 1.46]} />
            <meshStandardMaterial
              map={textures.glassFacade}
              emissive="#bae6fd"
              emissiveMap={textures.glassEmissive}
              emissiveIntensity={glow * 1.5}
              color="#e0f2fe"
              roughness={0.32}
              metalness={0.3}
            />
          </mesh>
          {/* Roof crown & accent sign */}
          <mesh castShadow position={[0, 3.18, 0]}>
            <boxGeometry args={[1.6, 0.22, 1.54]} />
            <meshStandardMaterial color="#0284c7" roughness={0.5} />
          </mesh>
          <mesh position={[0, 3.45, 0.42]}>
            <boxGeometry args={[0.9, 0.34, 0.14]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={0.25 + glow * 1.3}
            />
          </mesh>
        </group>
      );
    }

    case 'office_tower': {
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.92, 0.08, 1.92]} />
            <meshStandardMaterial map={textures.concrete} color="#94a3b8" roughness={0.78} />
          </mesh>
          {/* Lobby base */}
          <mesh castShadow receiveShadow position={[0, 0.68, 0]}>
            <boxGeometry args={[1.68, 1.24, 1.68]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.35} />
          </mesh>
          {/* Main sleek glass shaft */}
          <mesh castShadow receiveShadow position={[0, 4.15, 0]}>
            <boxGeometry args={[1.38, 5.75, 1.38]} />
            <meshStandardMaterial
              map={textures.glassFacade}
              emissive="#bae6fd"
              emissiveMap={textures.glassEmissive}
              emissiveIntensity={glow * 1.75}
              color={variant % 2 === 0 ? '#7dd3fc' : '#a5b4fc'}
              roughness={0.2}
              metalness={0.55}
            />
          </mesh>
          {/* Stepped upper crown */}
          <mesh castShadow receiveShadow position={[0, 7.42, 0]}>
            <boxGeometry args={[1.04, 0.85, 1.04]} />
            <meshStandardMaterial
              color="#0f172a"
              emissive="#38bdf8"
              emissiveIntensity={0.12 + glow * 0.6}
              roughness={0.28}
              metalness={0.65}
            />
          </mesh>
          {/* Communication spire */}
          <mesh castShadow position={[0, 8.5, 0]}>
            <cylinderGeometry args={[0.04, 0.09, 1.4, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh ref={beaconRef} position={[0, 9.24, 0]}>
            <sphereGeometry args={[0.09, 8, 8]} />
            <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.6} />
          </mesh>
        </group>
      );
    }

    case 'factory_small': {
      return (
        <group>
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.92, 0.06, 1.92]} />
            <meshStandardMaterial color="#78716c" roughness={0.92} />
          </mesh>
          {/* Main brick warehouse body */}
          <mesh castShadow receiveShadow position={[-0.1, 0.72, 0]}>
            <boxGeometry args={[1.42, 1.32, 1.36]} />
            <meshStandardMaterial color="#a8a29e" roughness={0.88} />
          </mesh>
          {/* Sawtooth industrial roof */}
          {[-0.36, 0.16].map((rx) => (
            <mesh key={rx} castShadow position={[rx, 1.56, 0]} rotation={[0, 0, Math.PI / 4]}>
              <boxGeometry args={[0.42, 0.42, 1.32]} />
              <meshStandardMaterial color="#475569" roughness={0.82} />
            </mesh>
          ))}
          {/* Smokestack */}
          <mesh castShadow position={[0.58, 1.4, -0.45]}>
            <cylinderGeometry args={[0.14, 0.22, 2.65, 10]} />
            <meshStandardMaterial color="#57534e" roughness={0.88} />
          </mesh>
          {/* Warning stripe on stack */}
          <mesh position={[0.58, 2.42, -0.45]}>
            <cylinderGeometry args={[0.155, 0.165, 0.26, 10]} />
            <meshStandardMaterial color="#ea580c" roughness={0.6} />
          </mesh>
          {/* Cargo bay door */}
          <mesh position={[-0.1, 0.36, 0.69]}>
            <boxGeometry args={[0.68, 0.62, 0.04]} />
            <meshStandardMaterial color="#d97706" roughness={0.75} />
          </mesh>
        </group>
      );
    }

    case 'warehouse': {
      return (
        <group>
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.92, 0.06, 1.92]} />
            <meshStandardMaterial color="#64748b" roughness={0.9} />
          </mesh>
          {/* Wide corrugated hall */}
          <mesh castShadow receiveShadow position={[0, 0.88, -0.05]}>
            <boxGeometry args={[1.66, 1.66, 1.46]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.75} metalness={0.2} />
          </mesh>
          {/* Blue accent fascia */}
          <mesh position={[0, 1.64, -0.05]}>
            <boxGeometry args={[1.7, 0.22, 1.5]} />
            <meshStandardMaterial color="#f97316" roughness={0.65} />
          </mesh>
          {/* Twin loading docks */}
          {[-0.42, 0.42].map((dx) => (
            <mesh key={dx} position={[dx, 0.42, 0.69]}>
              <boxGeometry args={[0.54, 0.72, 0.04]} />
              <meshStandardMaterial color="#334155" roughness={0.8} />
            </mesh>
          ))}
          {/* Rooftop vents */}
          {[-0.45, 0, 0.45].map((vx) => (
            <mesh key={vx} castShadow position={[vx, 1.82, -0.15]}>
              <boxGeometry args={[0.24, 0.18, 0.24]} />
              <meshStandardMaterial color="#64748b" roughness={0.7} />
            </mesh>
          ))}
          {/* Stacked shipping container */}
          <mesh castShadow position={[0.55, 0.22, 0.82]}>
            <boxGeometry args={[0.55, 0.34, 0.24]} />
            <meshStandardMaterial color="#0284c7" roughness={0.7} />
          </mesh>
        </group>
      );
    }

    case 'industrial_plant': {
      return (
        <group>
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.94, 0.06, 1.94]} />
            <meshStandardMaterial color="#57534e" roughness={0.94} />
          </mesh>
          {/* Main heavy plant block */}
          <mesh castShadow receiveShadow position={[-0.22, 1.1, 0]}>
            <boxGeometry args={[1.28, 2.08, 1.48]} />
            <meshStandardMaterial color="#64748b" roughness={0.8} metalness={0.25} />
          </mesh>
          {/* Storage silos */}
          <mesh castShadow receiveShadow position={[0.62, 1.0, 0.38]}>
            <cylinderGeometry args={[0.26, 0.26, 1.9, 12]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.45} metalness={0.5} />
          </mesh>
          <mesh castShadow receiveShadow position={[0.62, 0.8, -0.25]}>
            <cylinderGeometry args={[0.24, 0.24, 1.5, 12]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.45} metalness={0.5} />
          </mesh>
          {/* Tall twin smokestacks */}
          <mesh castShadow position={[-0.56, 2.25, -0.45]}>
            <cylinderGeometry args={[0.16, 0.24, 4.3, 10]} />
            <meshStandardMaterial color="#475569" roughness={0.82} />
          </mesh>
          <mesh castShadow position={[-0.1, 2.0, -0.45]}>
            <cylinderGeometry args={[0.14, 0.22, 3.8, 10]} />
            <meshStandardMaterial color="#475569" roughness={0.82} />
          </mesh>
          <mesh position={[-0.56, 4.05, -0.45]}>
            <cylinderGeometry args={[0.175, 0.185, 0.3, 10]} />
            <meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={glow * 0.4} />
          </mesh>
          {/* Connecting pipe */}
          <mesh position={[0.32, 1.45, 0.38]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.07, 0.07, 0.65, 8]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.5} metalness={0.4} />
          </mesh>
        </group>
      );
    }

    case 'trees': {
      const trees = [
        { x: -0.45, z: -0.4, s: 1.0, c: '#2d6a4f' },
        { x: 0.42, z: -0.28, s: 0.85, c: '#40916c' },
        { x: -0.1, z: 0.44, s: 0.92, c: '#1b4332' },
        { x: 0.52, z: 0.5, s: 0.7, c: '#52b788' },
      ];
      return (
        <group>
          <mesh receiveShadow position={[0, 0.02, 0]}>
            <boxGeometry args={[1.88, 0.04, 1.88]} />
            <meshStandardMaterial color="#589a4d" roughness={0.96} />
          </mesh>
          {trees.map((t, i) => (
            <group key={i} position={[t.x, 0.04, t.z]} scale={t.s}>
              <mesh castShadow position={[0, 0.32, 0]}>
                <cylinderGeometry args={[0.08, 0.11, 0.64, 6]} />
                <meshStandardMaterial color="#6b4423" roughness={0.95} />
              </mesh>
              <mesh castShadow position={[0, 0.82, 0]}>
                <coneGeometry args={[0.48, 0.86, 7]} />
                <meshStandardMaterial color={t.c} roughness={0.88} />
              </mesh>
              <mesh castShadow position={[0, 1.24, 0]}>
                <coneGeometry args={[0.34, 0.64, 7]} />
                <meshStandardMaterial color={t.c} roughness={0.88} />
              </mesh>
            </group>
          ))}
        </group>
      );
    }

    case 'park': {
      return (
        <group>
          {/* Lush lawn */}
          <mesh receiveShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[1.92, 0.06, 1.92]} />
            <meshStandardMaterial color="#4ade80" roughness={0.94} />
          </mesh>
          {/* Cross stone walkway */}
          <mesh receiveShadow position={[0, 0.068, 0]}>
            <boxGeometry args={[0.34, 0.02, 1.88]} />
            <meshStandardMaterial color="#e5e7eb" roughness={0.88} />
          </mesh>
          <mesh receiveShadow position={[0, 0.068, 0]}>
            <boxGeometry args={[1.88, 0.02, 0.34]} />
            <meshStandardMaterial color="#e5e7eb" roughness={0.88} />
          </mesh>
          {/* Central gazebo/flower ring */}
          <mesh receiveShadow position={[0, 0.09, 0]}>
            <cylinderGeometry args={[0.42, 0.45, 0.06, 12]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.14, 0]}>
            <cylinderGeometry args={[0.26, 0.28, 0.06, 12]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.2} metalness={0.25} />
          </mesh>
          {/* Corner trees */}
          {[
            [-0.58, -0.58],
            [0.58, -0.58],
            [-0.58, 0.58],
            [0.58, 0.58],
          ].map(([tx, tz], i) => (
            <group key={i} position={[tx, 0.06, tz]}>
              <mesh castShadow position={[0, 0.28, 0]}>
                <cylinderGeometry args={[0.06, 0.08, 0.56, 6]} />
                <meshStandardMaterial color="#713f12" roughness={0.95} />
              </mesh>
              <mesh castShadow position={[0, 0.72, 0]}>
                <sphereGeometry args={[0.32, 9, 8]} />
                <meshStandardMaterial color={i % 2 === 0 ? '#16a34a' : '#22c55e'} roughness={0.88} />
              </mesh>
            </group>
          ))}
          {/* Warm park bench */}
          <mesh castShadow position={[0.28, 0.16, 0.52]}>
            <boxGeometry args={[0.28, 0.08, 0.1]} />
            <meshStandardMaterial color="#92400e" roughness={0.85} />
          </mesh>
        </group>
      );
    }

    case 'street_decor': {
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.92, 0.08, 1.92]} />
            <meshStandardMaterial map={textures.concrete} color="#e2e8f0" roughness={0.82} />
          </mesh>
          {/* Tiered Fountain */}
          <mesh castShadow receiveShadow position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.64, 0.7, 0.24, 16]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.26, 0]}>
            <cylinderGeometry args={[0.52, 0.52, 0.16, 16]} />
            <meshStandardMaterial color="#0ea5e9" roughness={0.18} metalness={0.3} />
          </mesh>
          <mesh castShadow position={[0, 0.52, 0]}>
            <cylinderGeometry args={[0.1, 0.14, 0.52, 10]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
          </mesh>
          <mesh ref={waterJetRef} position={[0, 0.92, 0]}>
            <coneGeometry args={[0.2, 0.42, 10]} />
            <meshStandardMaterial color="#7dd3fc" transparent opacity={0.8} roughness={0.1} />
          </mesh>
          {/* Corner lamp planters */}
          {[
            [-0.72, -0.72],
            [0.72, -0.72],
            [-0.72, 0.72],
            [0.72, 0.72],
          ].map(([lx, lz], i) => (
            <group key={i} position={[lx, 0.08, lz]}>
              <mesh castShadow position={[0, 0.1, 0]}>
                <boxGeometry args={[0.3, 0.2, 0.3]} />
                <meshStandardMaterial color="#94a3b8" roughness={0.8} />
              </mesh>
              <mesh castShadow position={[0, 0.45, 0]}>
                <cylinderGeometry args={[0.025, 0.035, 0.58, 6]} />
                <meshStandardMaterial color="#334155" metalness={0.5} />
              </mesh>
              <mesh position={[0, 0.78, 0]}>
                <sphereGeometry args={[0.09, 8, 8]} />
                <meshStandardMaterial
                  color="#fef9c3"
                  emissive="#fde047"
                  emissiveIntensity={0.25 + glow * 2.4}
                />
              </mesh>
            </group>
          ))}
        </group>
      );
    }

    case 'clinic': {
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.92, 0.08, 1.92]} />
            <meshStandardMaterial map={textures.concrete} color="#e2e8f0" roughness={0.82} />
          </mesh>
          {/* Clean white medical building */}
          <mesh castShadow receiveShadow position={[0, 0.95, 0]}>
            <boxGeometry args={[1.6, 1.76, 1.4]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.62} />
          </mesh>
          {/* Teal accent band */}
          <mesh position={[0, 1.72, 0]}>
            <boxGeometry args={[1.64, 0.18, 1.44]} />
            <meshStandardMaterial color="#0d9488" roughness={0.55} />
          </mesh>
          {/* Upper ward wing */}
          <mesh castShadow position={[0, 2.28, -0.15]}>
            <boxGeometry args={[1.0, 0.88, 0.95]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.65} />
          </mesh>
          {/* Iconic red medical cross on facade & roof */}
          <group position={[0, 2.3, 0.34]}>
            <mesh>
              <boxGeometry args={[0.14, 0.46, 0.05]} />
              <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.25 + glow * 1.1} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.46, 0.14, 0.05]} />
              <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.25 + glow * 1.1} />
            </mesh>
          </group>
          {/* Glass entrance */}
          <mesh position={[0, 0.45, 0.71]}>
            <boxGeometry args={[0.76, 0.7, 0.04]} />
            <meshStandardMaterial
              color="#bae6fd"
              emissive="#e0f2fe"
              emissiveIntensity={0.2 + glow * 1.1}
            />
          </mesh>
        </group>
      );
    }

    case 'fire_station': {
      return (
        <group>
          <mesh receiveShadow position={[0, 0.04, 0]}>
            <boxGeometry args={[1.92, 0.08, 1.92]} />
            <meshStandardMaterial map={textures.concrete} color="#cbd5e1" roughness={0.85} />
          </mesh>
          {/* Apparatus bay */}
          <mesh castShadow receiveShadow position={[-0.12, 0.82, 0.05]}>
            <boxGeometry args={[1.48, 1.5, 1.38]} />
            <meshStandardMaterial color="#dc2626" roughness={0.7} />
          </mesh>
          {/* White roof cap */}
          <mesh castShadow position={[-0.12, 1.62, 0.05]}>
            <boxGeometry args={[1.56, 0.16, 1.46]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.72} />
          </mesh>
          {/* Hose drying tower */}
          <mesh castShadow receiveShadow position={[0.48, 1.85, -0.35]}>
            <boxGeometry args={[0.56, 3.55, 0.56]} />
            <meshStandardMaterial color="#b91c1c" roughness={0.72} />
          </mesh>
          <mesh castShadow position={[0.48, 3.7, -0.35]}>
            <boxGeometry args={[0.64, 0.18, 0.64]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.65} />
          </mesh>
          {/* Two white garage doors */}
          {[-0.44, 0.14].map((gx) => (
            <mesh key={gx} position={[gx, 0.44, 0.75]}>
              <boxGeometry args={[0.46, 0.74, 0.04]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
            </mesh>
          ))}
          {/* Emergency beacon */}
          <mesh ref={beaconRef} position={[0.48, 3.88, -0.35]}>
            <sphereGeometry args={[0.1, 8, 8]} />
            <meshStandardMaterial color="#fbbf24" emissive="#ef4444" emissiveIntensity={1.6} />
          </mesh>
        </group>
      );
    }

    case 'landmark_tower': {
      return (
        <group>
          {/* Marble civic plaza */}
          <mesh receiveShadow position={[0, 0.05, 0]}>
            <boxGeometry args={[1.96, 0.1, 1.96]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
          </mesh>
          {/* Gold-trimmed base */}
          <mesh castShadow receiveShadow position={[0, 0.45, 0]}>
            <cylinderGeometry args={[0.78, 0.9, 0.72, 8]} />
            <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.45} />
          </mesh>
          <mesh position={[0, 0.84, 0]}>
            <cylinderGeometry args={[0.8, 0.8, 0.12, 8]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.3} metalness={0.75} />
          </mesh>
          {/* Tapered skyscraper column */}
          <mesh castShadow receiveShadow position={[0, 4.1, 0]}>
            <cylinderGeometry args={[0.32, 0.56, 6.5, 8]} />
            <meshStandardMaterial
              map={textures.glassFacade}
              emissive="#fef08a"
              emissiveMap={textures.glassEmissive}
              emissiveIntensity={0.25 + glow * 1.6}
              color="#bae6fd"
              roughness={0.2}
              metalness={0.65}
            />
          </mesh>
          {/* Iconic observation deck pod */}
          <mesh castShadow position={[0, 7.25, 0]}>
            <cylinderGeometry args={[0.92, 0.62, 0.72, 12]} />
            <meshStandardMaterial
              color="#0f172a"
              emissive="#fbbf24"
              emissiveIntensity={0.2 + glow * 1.1}
              roughness={0.25}
              metalness={0.7}
            />
          </mesh>
          <mesh position={[0, 7.26, 0]}>
            <cylinderGeometry args={[0.94, 0.94, 0.18, 12]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#fbbf24"
              emissiveIntensity={0.4 + glow * 2.0}
            />
          </mesh>
          {/* Crown dome & spire */}
          <mesh castShadow position={[0, 7.82, 0]}>
            <sphereGeometry args={[0.45, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#fbbf24" roughness={0.25} metalness={0.85} />
          </mesh>
          <mesh castShadow position={[0, 9.2, 0]}>
            <cylinderGeometry args={[0.04, 0.14, 2.7, 8]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.25} metalness={0.85} />
          </mesh>
          <mesh ref={beaconRef} position={[0, 10.65, 0]}>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshStandardMaterial color="#fbbf24" emissive="#fbbf24" emissiveIntensity={2.0} />
          </mesh>
        </group>
      );
    }

    default:
      return null;
  }
};
