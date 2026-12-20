import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import { GRID_SIZE, TILE_SIZE, WORLD_HALF } from '../data/constants';
import { worldToGrid } from '../systems/grid';
import { ToolMode } from '../types/game';

interface GridOverlayProps {
  visible: boolean;
  enabled: boolean;
  toolMode: ToolMode;
  onHoverCell: (cell: { gx: number; gz: number } | null) => void;
  onCellClick: (gx: number, gz: number) => void;
}

const BOARD_SIZE = GRID_SIZE * TILE_SIZE;

export const GridOverlay: React.FC<GridOverlayProps> = ({
  visible,
  enabled,
  toolMode,
  onHoverCell,
  onCellClick,
}) => {
  const downPosRef = useRef<{ x: number; y: number } | null>(null);

  const gridGeometry = useMemo(() => {
    const points: number[] = [];
    for (let i = 0; i <= GRID_SIZE; i++) {
      const p = i * TILE_SIZE - WORLD_HALF;
      // Line along Z
      points.push(p, 0.035, -WORLD_HALF, p, 0.035, WORLD_HALF);
      // Line along X
      points.push(-WORLD_HALF, 0.035, p, WORLD_HALF, 0.035, p);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    return geo;
  }, []);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!enabled) return;
    const cell = worldToGrid(e.point.x, e.point.z);
    onHoverCell(cell);
  };

  const handlePointerOut = () => {
    if (!enabled) return;
    onHoverCell(null);
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!enabled || e.button !== 0) return;
    downPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (!enabled || e.button !== 0) return;
    if (!downPosRef.current) return;
    const dist = Math.hypot(e.clientX - downPosRef.current.x, e.clientY - downPosRef.current.y);
    downPosRef.current = null;
    // Ignore drags meant for panning/orbiting camera
    if (dist > 6) return;

    const cell = worldToGrid(e.point.x, e.point.z);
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
            color={toolMode === 'build' ? '#fef08a' : '#e2e8f0'}
            transparent
            opacity={toolMode === 'build' ? 0.36 : 0.18}
          />
        </lineSegments>
      )}

      {/* Invisible precise raycast plane matching the buildable grid */}
      <mesh
        position={[0, 0.02, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
      >
        <planeGeometry args={[BOARD_SIZE, BOARD_SIZE]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
};
