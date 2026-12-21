import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import { GRID_SIZE, SECTOR_GRID_COUNT, TILE_SIZE, WORLD_HALF } from '../data/constants';
import { worldToGrid } from '../systems/grid';
import { getSectorBounds, sampleTerrainWorld } from '../systems/terrain';
import { MapId, ToolMode } from '../types/game';

interface GridOverlayProps {
  visible: boolean;
  enabled: boolean;
  mapId: MapId;
  toolMode: ToolMode;
  unlockedSectors: number[];
  onHoverCell: (cell: { gx: number; gz: number } | null) => void;
  onCellDown: (gx: number, gz: number) => void;
  onCellUp: (gx: number, gz: number) => void;
  onCellClick: (gx: number, gz: number) => void;
}

const BOARD_SIZE = GRID_SIZE * TILE_SIZE;

export const GridOverlay: React.FC<GridOverlayProps> = ({
  visible,
  enabled,
  mapId,
  toolMode,
  unlockedSectors,
  onHoverCell,
  onCellDown,
  onCellUp,
  onCellClick,
}) => {
  const downPosRef = useRef<{ x: number; y: number; gx: number; gz: number } | null>(null);

  // Contour-hugging subtle grid lines matching the sculpted terrain elevation
  const gridGeometry = useMemo(() => {
    const pts: number[] = [];
    for (let i = 0; i <= GRID_SIZE; i++) {
      const p = i * TILE_SIZE - WORLD_HALF;
      for (let s = 0; s < GRID_SIZE; s++) {
        const a = s * TILE_SIZE - WORLD_HALF;
        const b = (s + 1) * TILE_SIZE - WORLD_HALF;
        const ha1 = Math.max(0.05, sampleTerrainWorld(p, a, mapId).height + 0.06);
        const ha2 = Math.max(0.05, sampleTerrainWorld(p, b, mapId).height + 0.06);
        pts.push(p, ha1, a, p, ha2, b);

        const hb1 = Math.max(0.05, sampleTerrainWorld(a, p, mapId).height + 0.06);
        const hb2 = Math.max(0.05, sampleTerrainWorld(b, p, mapId).height + 0.06);
        pts.push(a, hb1, p, b, hb2, p);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return geo;
  }, [mapId]);

  const handleMove = (e: ThreeEvent<PointerEvent>) => {
    if (!enabled) return;
    onHoverCell(worldToGrid(e.point.x, e.point.z));
  };

  const handleDown = (e: ThreeEvent<PointerEvent>) => {
    if (!enabled || e.button !== 0) return;
    const cell = worldToGrid(e.point.x, e.point.z);
    if (!cell) return;
    downPosRef.current = { x: e.clientX, y: e.clientY, gx: cell.gx, gz: cell.gz };
    if (toolMode === 'road_drag' || toolMode === 'zone' || toolMode === 'district') {
      e.stopPropagation();
      onCellDown(cell.gx, cell.gz);
    }
  };

  const handleUp = (e: ThreeEvent<PointerEvent>) => {
    if (!enabled || e.button !== 0 || !downPosRef.current) return;
    const cell = worldToGrid(e.point.x, e.point.z);
    const start = downPosRef.current;
    downPosRef.current = null;

    if (toolMode === 'road_drag' || toolMode === 'zone' || toolMode === 'district') {
      if (cell) {
        e.stopPropagation();
        onCellUp(cell.gx, cell.gz);
      }
      return;
    }

    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (dist > 6) return;
    if (cell) {
      e.stopPropagation();
      onCellClick(cell.gx, cell.gz);
    }
  };

  return (
    <group>
      {visible && (
        <lineSegments geometry={gridGeometry}>
          <lineBasicMaterial
            color={toolMode === 'build' || toolMode === 'road_drag' || toolMode === 'zone' ? '#fef08a' : '#e2e8f0'}
            transparent
            opacity={toolMode === 'select' ? 0.14 : 0.28}
          />
        </lineSegments>
      )}

      {/* Subtle sector boundary outlines marking locked expansion zones */}
      {Array.from({ length: SECTOR_GRID_COUNT * SECTOR_GRID_COUNT }, (_, idx) => {
        const unlocked = unlockedSectors.includes(idx);
        if (unlocked) return null;
        const b = getSectorBounds(idx);
        const span = 16 * TILE_SIZE;
        return (
          <group key={idx} position={[b.centerWx, 0.22, b.centerWz]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[span - 0.15, span - 0.15]} />
              <meshBasicMaterial color="#0f172a" transparent opacity={0.28} side={THREE.DoubleSide} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
              <ringGeometry args={[span * 0.49, span * 0.5, 4]} />
              <meshBasicMaterial color="#fbbf24" transparent opacity={0.35} side={THREE.DoubleSide} />
            </mesh>
          </group>
        );
      })}

      {/* Raycast plane spanning the 48x48 buildable world */}
      <mesh
        position={[0, 0.14, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerMove={handleMove}
        onPointerOut={() => enabled && onHoverCell(null)}
        onPointerDown={handleDown}
        onPointerUp={handleUp}
      >
        <planeGeometry args={[BOARD_SIZE, BOARD_SIZE]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
};
