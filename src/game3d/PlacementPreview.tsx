import React, { useMemo } from 'react';
import * as THREE from 'three';
import { BUILDING_CATALOG } from '../data/buildings';
import { TILE_SIZE, ZONE_META } from '../data/constants';
import {
  buildRectCells,
  buildRoadDragPath,
  canPlaceAt,
  gridToWorld,
} from '../systems/grid';
import { getBuildSurfaceY } from '../systems/terrain';
import { BuildingTypeId, MapId, PlacedEntity, ToolMode, ZoneType } from '../types/game';
import { BuildingMesh } from './BuildingMesh';

interface PlacementPreviewProps {
  hoveredCell: { gx: number; gz: number } | null;
  dragStartCell: { gx: number; gz: number } | null;
  toolMode: ToolMode;
  selectedBuildType: BuildingTypeId | null;
  selectedZoneType: ZoneType;
  rotation: 0 | 1 | 2 | 3;
  entities: PlacedEntity[];
  mapId: MapId;
  money: number;
  unlimitedMoney: boolean;
  unlockedStages: number[];
  unlockAllBuildings: boolean;
  unlockedSectors: number[];
}

export const PlacementPreview: React.FC<PlacementPreviewProps> = ({
  hoveredCell,
  dragStartCell,
  toolMode,
  selectedBuildType,
  selectedZoneType,
  rotation,
  entities,
  mapId,
  money,
  unlimitedMoney,
  unlockedStages,
  unlockAllBuildings,
  unlockedSectors,
}) => {
  const occupied = useMemo(() => {
    if (!hoveredCell) return false;
    return entities.some((e) => e.gx === hoveredCell.gx && e.gz === hoveredCell.gz);
  }, [hoveredCell, entities]);

  if (!hoveredCell || toolMode === 'select') return null;

  // Bulldoze highlight
  if (toolMode === 'bulldoze') {
    const [wx, , wz] = gridToWorld(hoveredCell.gx, hoveredCell.gz);
    const y = getBuildSurfaceY(hoveredCell.gx, hoveredCell.gz, mapId, true) + 0.12;
    const color = occupied ? '#ef4444' : '#94a3b8';
    return (
      <group position={[wx, y, wz]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[TILE_SIZE, TILE_SIZE]} />
          <meshBasicMaterial color={color} transparent opacity={occupied ? 0.44 : 0.22} side={THREE.DoubleSide} />
        </mesh>
      </group>
    );
  }

  // Zone / District rectangle drag preview
  if (toolMode === 'zone' || toolMode === 'district') {
    const start = dragStartCell ?? hoveredCell;
    const cells = buildRectCells(start, hoveredCell, toolMode === 'district' ? 14 : 12);
    const color = toolMode === 'zone' ? ZONE_META[selectedZoneType].color : '#a78bfa';
    return (
      <group>
        {cells.map((c) => {
          const [wx, , wz] = gridToWorld(c.gx, c.gz);
          const y = getBuildSurfaceY(c.gx, c.gz, mapId) + 0.14;
          return (
            <mesh key={`${c.gx},${c.gz}`} position={[wx, y, wz]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[TILE_SIZE * 0.94, TILE_SIZE * 0.94]} />
              <meshBasicMaterial color={color} transparent opacity={0.44} side={THREE.DoubleSide} />
            </mesh>
          );
        })}
      </group>
    );
  }

  if (!selectedBuildType) return null;
  const def = BUILDING_CATALOG[selectedBuildType];
  const unlocked = unlockAllBuildings || unlockedStages.includes(def.unlockStage);

  // Road / Rail L-path click-and-drag preview
  if (toolMode === 'road_drag' && (def.isRoad || def.isRail)) {
    const path = dragStartCell ? buildRoadDragPath(dragStartCell, hoveredCell) : [hoveredCell];
    const totalCost = unlimitedMoney ? 0 : path.length * def.cost;
    const canAffordAll = unlimitedMoney || money >= totalCost;
    return (
      <group>
        {path.map((c) => {
          const check = canPlaceAt(
            c.gx,
            c.gz,
            entities,
            mapId,
            unlockedSectors,
            Boolean(def.isBridgeCapable),
            Boolean(def.isRoad),
            def.id
          );
          const ok = check.valid && unlocked && canAffordAll;
          const [wx, , wz] = gridToWorld(c.gx, c.gz);
          const y = getBuildSurfaceY(c.gx, c.gz, mapId, check.isBridge);
          return (
            <mesh key={`${c.gx},${c.gz}`} position={[wx, y + 0.15, wz]}>
              <boxGeometry args={[TILE_SIZE * 0.94, 0.12, TILE_SIZE * 0.94]} />
              <meshBasicMaterial color={ok ? (check.isBridge ? '#38bdf8' : '#22c55e') : '#ef4444'} transparent opacity={0.58} />
            </mesh>
          );
        })}
      </group>
    );
  }

  // Single building ghost preview
  const [wx, , wz] = gridToWorld(hoveredCell.gx, hoveredCell.gz);
  const check = canPlaceAt(
    hoveredCell.gx,
    hoveredCell.gz,
    entities,
    mapId,
    unlockedSectors,
    Boolean(def.isBridgeCapable),
    Boolean(def.isRoad),
    def.id
  );
  const y = getBuildSurfaceY(hoveredCell.gx, hoveredCell.gz, mapId, check.isBridge);
  const isValid = check.valid && unlocked && (unlimitedMoney || money >= def.cost);

  return (
    <group position={[wx, y, wz]}>
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[TILE_SIZE, TILE_SIZE]} />
        <meshBasicMaterial color={isValid ? '#22c55e' : '#ef4444'} transparent opacity={0.32} side={THREE.DoubleSide} />
      </mesh>
      {def.effectRadius > 0 && (
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[def.effectRadius * TILE_SIZE - 0.16, def.effectRadius * TILE_SIZE, 48]} />
          <meshBasicMaterial
            color={def.happinessBonus >= 0 ? '#10b981' : '#f97316'}
            transparent
            opacity={0.48}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      <group rotation={[0, (rotation * Math.PI) / 2, 0]}>
        <BuildingMesh type={selectedBuildType} nightFactor={0} isPreview previewValid={isValid} />
      </group>
    </group>
  );
};
