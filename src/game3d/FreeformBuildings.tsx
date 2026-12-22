import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BUILDING_CATALOG } from '../data/buildings';
import { getBuildingFootprint } from '../data/buildingFootprints';
import { OverlayMode } from '../types/game';
import { PlacedBuilding } from '../types/construction';
import { BuildingMesh } from './BuildingMesh';

interface FreeformBuildingsProps {
  buildings: PlacedBuilding[];
  nightFactor: number;
  selectedBuildingId: string | null;
  overlayMode: OverlayMode;
}

const apronColorsByCategory: Record<string, string> = {
  residential: '#6a9659',
  commercial: '#b8c2ce',
  industrial: '#8c96a4',
  services: '#cdd5df',
  utilities: '#8b95a3',
  transport: '#aeb8c4',
  landscaping: '#5d8c4d',
};

const SingleFreeformBuilding: React.FC<{
  building: PlacedBuilding;
  nightFactor: number;
  isSelected: boolean;
  overlayMode: OverlayMode;
}> = React.memo(({ building, nightFactor, isSelected, overlayMode }) => {
  const animRef = useRef<THREE.Group>(null);
  const def = BUILDING_CATALOG[building.type];
  const fp = getBuildingFootprint(building.type);

  // Smooth pop-in scale animation on placement or upgrade
  useFrame(() => {
    const g = animRef.current;
    if (!g) return;
    if (building.builtAt <= 0) {
      g.scale.set(1, 1, 1);
      return;
    }
    const elapsed = (Date.now() - building.builtAt) / 360;
    if (elapsed >= 1) {
      g.scale.set(1, 1, 1);
    } else {
      const ease = 1 - Math.pow(1 - Math.max(0, elapsed), 3);
      g.scale.set(0.88 + 0.12 * ease, 0.25 + 0.75 * ease, 0.88 + 0.12 * ease);
    }
  });

  // Use UNIFORM scaling derived from the smaller lot dimension so circular roofs,
  // helipad H markings, cafe umbrellas, doors, and windows are NEVER distorted or stretched!
  const uniformScale = useMemo(() => {
    const minSide = Math.min(building.width, building.depth);
    const base = minSide / 2.0;
    if (building.type === 'stadium') return Math.max(1.4, Math.min(2.6, base * 0.95));
    if (building.type === 'university' || building.type === 'hospital' || building.type === 'rail_station') {
      return Math.max(1.1, Math.min(1.85, base * 0.95));
    }
    if (building.type === 'landmark_tower' || building.type === 'corporate_skyscraper') {
      return Math.max(1.25, Math.min(1.95, base * 0.96));
    }
    if (building.type === 'wind_turbine') return 1.15;
    if (building.type === 'waterfront_plaza') return Math.max(1.0, Math.min(1.35, base * 0.92));
    return Math.max(0.85, Math.min(1.7, base * 0.96));
  }, [building.width, building.depth, building.type]);

  const foundationDepth = fp.foundationExtraDepth + 0.9;
  const apronColor =
    overlayMode === 'land_value'
      ? '#38bdf8'
      : overlayMode === 'pollution' && def.pollution
        ? '#f97316'
        : apronColorsByCategory[def.category] ?? '#aeb8c4';

  const isLandscape = def.category === 'landscaping' || building.type === 'trees';
  const showParkingStripes =
    (def.category === 'commercial' && building.width >= 3.5) ||
    building.type === 'shopping_mall' ||
    building.type === 'hospital' ||
    building.type === 'stadium';

  return (
    <group position={[building.x, building.y, building.z]} rotation={[0, building.angle, 0]}>
      {/* Deep recessed terrain-conforming concrete foundation block (never floats on slopes!) */}
      <mesh receiveShadow castShadow position={[0, -foundationDepth * 0.5 + 0.015, 0]}>
        <boxGeometry args={[building.width, foundationDepth, building.depth]} />
        <meshStandardMaterial color={isLandscape ? '#557d47' : '#6c7788'} roughness={0.95} />
      </mesh>

      {/* Clean single footprint-proportioned Lot Pad (sits subtly at ground height) */}
      <mesh receiveShadow position={[0, 0.018, 0]}>
        <boxGeometry args={[building.width, 0.036, building.depth]} />
        <meshStandardMaterial color={apronColor} roughness={0.92} />
      </mesh>

      {/* Subtle landscaped / paved apron extras filling wider rectangular lots naturally */}
      {showParkingStripes && (
        <group position={[building.width * 0.36, 0.042, building.depth * 0.12]}>
          <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[Math.min(1.4, building.width * 0.22), building.depth * 0.65]} />
            <meshStandardMaterial color="#475569" roughness={0.9} />
          </mesh>
        </group>
      )}

      {/* Subtle Front Walkway / Driveway connecting local +Z entrance toward the street */}
      {fp.hasDriveway && (
        <mesh receiveShadow position={[0, 0.042, building.depth * 0.35]}>
          <boxGeometry args={[Math.min(0.66, building.width * 0.26), 0.014, building.depth * 0.28]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.86} />
        </mesh>
      )}

      {/* Crisp small ornamental yard/plaza trees filling rectangular setbacks */}
      {fp.hasLandscaping && building.width > 3.2 && !isLandscape && (
        <>
          <mesh castShadow position={[-building.width * 0.42, 0.34, building.depth * 0.36]}>
            <sphereGeometry args={[0.22, 7, 7]} />
            <meshStandardMaterial color="#3c7a49" roughness={0.9} />
          </mesh>
          <mesh castShadow position={[building.width * 0.42, 0.32, -building.depth * 0.32]}>
            <sphereGeometry args={[0.2, 7, 7]} />
            <meshStandardMaterial color="#478752" roughness={0.9} />
          </mesh>
        </>
      )}

      {/* Undistorted, Uniformly Scaled Detailed Architectural Mesh */}
      <group ref={animRef} position={[0, 0.02, 0]}>
        <group scale={[uniformScale, uniformScale, uniformScale]}>
          <BuildingMesh
            type={building.type}
            variant={building.variant}
            level={building.level}
            nightFactor={nightFactor}
          />
        </group>
      </group>

      {/* Architectural OBB Selection Outline + Service Effect Radius Ring */}
      {isSelected && (
        <group position={[0, 0.095, 0]}>
          <mesh position={[0, 0, building.depth * 0.5 + 0.12]}>
            <boxGeometry args={[building.width + 0.32, 0.055, 0.09]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          <mesh position={[0, 0, -building.depth * 0.5 - 0.12]}>
            <boxGeometry args={[building.width + 0.32, 0.055, 0.09]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          <mesh position={[-building.width * 0.5 - 0.12, 0, 0]}>
            <boxGeometry args={[0.09, 0.055, building.depth + 0.32]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          <mesh position={[building.width * 0.5 + 0.12, 0, 0]}>
            <boxGeometry args={[0.09, 0.055, building.depth + 0.32]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          <mesh position={[0, 0.04, building.depth * 0.5 + 0.38]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.2, 0.38, 4]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          {def.effectRadius > 0 && (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
              <ringGeometry args={[def.effectRadius * 2 - 0.18, def.effectRadius * 2, 48]} />
              <meshBasicMaterial
                color={def.pollution && def.pollution > 0 ? '#f97316' : '#38bdf8'}
                transparent
                opacity={0.42}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
});

export const FreeformBuildings: React.FC<FreeformBuildingsProps> = ({
  buildings,
  nightFactor,
  selectedBuildingId,
  overlayMode,
}) => {
  return (
    <group>
      {buildings.map((b) => (
        <SingleFreeformBuilding
          key={b.id}
          building={b}
          nightFactor={nightFactor}
          isSelected={b.id === selectedBuildingId}
          overlayMode={overlayMode}
        />
      ))}
    </group>
  );
};
