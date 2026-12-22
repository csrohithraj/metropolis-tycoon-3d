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
  residential: '#73a661',
  commercial: '#cbd5e1',
  industrial: '#9ca3af',
  services: '#d8dee6',
  utilities: '#94a3b8',
  transport: '#b8c2cc',
  landscaping: '#639d52',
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

  // Smooth pop-in scale animation on new placement or level upgrade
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
      g.scale.set(0.86 + 0.14 * ease, 0.25 + 0.75 * ease, 0.86 + 0.14 * ease);
    }
  });

  // Scale our rich 54 architectural models from legacy ~1.8x1.8 footprint into
  // each building's real individual width × depth × height proportion!
  const scaleX = building.width / 1.9;
  const scaleZ = building.depth / 1.9;
  const scaleY = useMemo(() => {
    const baseRatio = Math.max(0.75, Math.min(1.55, (scaleX + scaleZ) * 0.52));
    // Keep tall skyscrapers dramatic while ensuring cozy houses stay human-scale
    if (def.category === 'utilities' && building.type === 'wind_turbine') return 1.15;
    if (building.type === 'landmark_tower' || building.type === 'corporate_skyscraper') {
      return Math.max(1.15, baseRatio * 1.1);
    }
    return baseRatio;
  }, [scaleX, scaleZ, def.category, building.type]);

  const foundationDepth = fp.foundationExtraDepth + 0.85;
  const apronColor =
    overlayMode === 'land_value'
      ? '#38bdf8'
      : overlayMode === 'pollution' && def.pollution
        ? '#f97316'
        : apronColorsByCategory[def.category] ?? '#b6c0cc';

  const isLandscape = def.category === 'landscaping' || building.type === 'trees';

  return (
    <group position={[building.x, building.y, building.z]} rotation={[0, building.angle, 0]}>
      {/* Deep terrain-conforming concrete foundation block (never floats on slopes!) */}
      <mesh receiveShadow castShadow position={[0, -foundationDepth * 0.5 + 0.02, 0]}>
        <boxGeometry args={[building.width + 0.08, foundationDepth, building.depth + 0.08]} />
        <meshStandardMaterial color={isLandscape ? '#5b8a4b' : '#788496'} roughness={0.94} />
      </mesh>

      {/* Footprint-proportioned Lot Apron / Curb Pad */}
      <mesh receiveShadow position={[0, 0.028, 0]}>
        <boxGeometry args={[building.width + 0.06, 0.056, building.depth + 0.06]} />
        <meshStandardMaterial color={apronColor} roughness={0.92} />
      </mesh>

      {/* Subtle Front Walkway / Driveway connecting local +Z facade to street */}
      {fp.hasDriveway && (
        <mesh receiveShadow position={[0, 0.06, building.depth * 0.34]}>
          <boxGeometry args={[Math.min(0.68, building.width * 0.28), 0.015, building.depth * 0.32]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.86} />
        </mesh>
      )}

      {/* Animated Detailed Architectural Mesh scaled cleanly to individual footprint */}
      <group ref={animRef} position={[0, 0.025, 0]}>
        <group scale={[scaleX, scaleY, scaleZ]}>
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
          {/* Front */}
          <mesh position={[0, 0, building.depth * 0.5 + 0.14]}>
            <boxGeometry args={[building.width + 0.36, 0.06, 0.1]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          {/* Back */}
          <mesh position={[0, 0, -building.depth * 0.5 - 0.14]}>
            <boxGeometry args={[building.width + 0.36, 0.06, 0.1]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          {/* Left */}
          <mesh position={[-building.width * 0.5 - 0.14, 0, 0]}>
            <boxGeometry args={[0.1, 0.06, building.depth + 0.36]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          {/* Right */}
          <mesh position={[building.width * 0.5 + 0.14, 0, 0]}>
            <boxGeometry args={[0.1, 0.06, building.depth + 0.36]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          {/* Direction indicator arrow pointing toward street (+Z) */}
          <mesh position={[0, 0.04, building.depth * 0.5 + 0.42]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.22, 0.4, 4]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          {/* Service / Pollution Effect Radius Ring */}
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
