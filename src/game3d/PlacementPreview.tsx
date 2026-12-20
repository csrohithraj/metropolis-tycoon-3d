import React, { useMemo } from 'react';
import * as THREE from 'three';
import { BUILDING_CATALOG } from '../data/buildings';
import { TILE_SIZE } from '../data/constants';
import { canPlaceAt, gridToWorld } from '../systems/grid';
import { BuildingTypeId, PlacedEntity, ToolMode } from '../types/game';
import { BuildingMesh } from './BuildingMesh';

interface PlacementPreviewProps {
  hoveredCell: { gx: number; gz: number } | null;
  toolMode: ToolMode;
  selectedBuildType: BuildingTypeId | null;
  rotation: 0 | 1 | 2 | 3;
  entities: PlacedEntity[];
  money: number;
  unlockedStages: number[];
}

export const PlacementPreview: React.FC<PlacementPreviewProps> = ({
  hoveredCell,
  toolMode,
  selectedBuildType,
  rotation,
  entities,
  money,
  unlockedStages,
}) => {
  const occupied = useMemo(() => {
    if (!hoveredCell) return false;
    return entities.some((e) => e.gx === hoveredCell.gx && e.gz === hoveredCell.gz);
  }, [hoveredCell, entities]);

  if (!hoveredCell || toolMode === 'select') return null;

  const [wx, , wz] = gridToWorld(hoveredCell.gx, hoveredCell.gz);

  if (toolMode === 'bulldoze') {
    const color = occupied ? '#ef4444' : '#94a3b8';
    return (
      <group position={[wx, 0.08, wz]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[TILE_SIZE, TILE_SIZE]} />
          <meshBasicMaterial color={color} transparent opacity={occupied ? 0.42 : 0.2} side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, Math.PI / 4]} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.92, 1.05, 4]} />
          <meshBasicMaterial color={color} transparent opacity={0.9} side={THREE.DoubleSide} />
        </mesh>
      </group>
    );
  }

  if (!selectedBuildType) return null;
  const def = BUILDING_CATALOG[selectedBuildType];
  const check = canPlaceAt(hoveredCell.gx, hoveredCell.gz, entities);
  const unlocked = unlockedStages.includes(def.unlockStage);
  const canAfford = money >= def.cost;
  const isValid = check.valid && unlocked && canAfford;

  const radiusColor = def.happinessBonus >= 0 ? '#10b981' : '#f97316';

  return (
    <group position={[wx, 0, wz]}>
      {/* Footprint indicator tile */}
      <mesh position={[0, 0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[TILE_SIZE, TILE_SIZE]} />
        <meshBasicMaterial
          color={isValid ? '#22c55e' : '#ef4444'}
          transparent
          opacity={0.28}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Effect radius ring (for parks, clinics, fire stations, factories, landmarks) */}
      {def.effectRadius > 0 && (
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[def.effectRadius * TILE_SIZE - 0.14, def.effectRadius * TILE_SIZE, 48]} />
          <meshBasicMaterial color={radiusColor} transparent opacity={0.48} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Direction arrow on ground */}
      {!def.isRoad && (
        <group rotation={[0, (rotation * Math.PI) / 2, 0]}>
          <mesh position={[0, 0.1, 1.15]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.18, 0.34, 4]} />
            <meshBasicMaterial color={isValid ? '#4ade80' : '#f87171'} />
          </mesh>
        </group>
      )}

      {/* Ghost building */}
      <group rotation={[0, (rotation * Math.PI) / 2, 0]}>
        <BuildingMesh type={selectedBuildType} nightFactor={0} isPreview previewValid={isValid} />
      </group>
    </group>
  );
};
