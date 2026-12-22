import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import { SECTOR_GRID_COUNT, SECTOR_SIZE, TILE_SIZE, WORLD_HALF } from '../data/constants';
import { MapId, ToolMode } from '../types/game';
import { PlacedBuilding, RoadNetwork, UrbanPlot, Vec2 } from '../types/construction';
import { pointInsideOBB } from '../construction/geometryMath';
import { findClosestRoadSegment } from '../construction/roadNetwork';
import { getSectorIndex } from '../systems/terrain';

interface FreeformInteractionProps {
  enabled: boolean;
  showGrid: boolean;
  toolMode: ToolMode;
  mapId: MapId;
  unlockedSectors: number[];
  buildings: PlacedBuilding[];
  roadNetwork: RoadNetwork;
  plots: UrbanPlot[];
  onHoverWorld: (pt: Vec2 | null) => void;
  onHoverPlot: (plotId: string | null) => void;
  onWorldClick: (pt: Vec2) => void;
  onPlotZone: (plotId: string) => void;
  onSelectBuilding: (buildingId: string | null) => void;
  onSelectRoad: (segmentId: string | null) => void;
  onRightClickCancel: () => void;
}

export const FreeformInteraction: React.FC<FreeformInteractionProps> = ({
  enabled,
  showGrid,
  toolMode,
  unlockedSectors,
  buildings,
  roadNetwork,
  plots,
  onHoverWorld,
  onHoverPlot,
  onWorldClick,
  onPlotZone,
  onSelectBuilding,
  onSelectRoad,
  onRightClickCancel,
}) => {
  const downPosRef = useRef<{ x: number; y: number } | null>(null);
  const paintingZoneRef = useRef(false);

  // Build subtle sector boundary boxes for locked sectors
  const lockedSectors = useMemo(() => {
    const out: Array<{ idx: number; cx: number; cz: number; size: number }> = [];
    const sectorWorldSize = SECTOR_SIZE * TILE_SIZE;
    for (let sz = 0; sz < SECTOR_GRID_COUNT; sz++) {
      for (let sx = 0; sx < SECTOR_GRID_COUNT; sx++) {
        const idx = sz * SECTOR_GRID_COUNT + sx;
        if (!unlockedSectors.includes(idx)) {
          out.push({
            idx,
            cx: -WORLD_HALF + (sx + 0.5) * sectorWorldSize,
            cz: -WORLD_HALF + (sz + 0.5) * sectorWorldSize,
            size: sectorWorldSize,
          });
        }
      }
    }
    return out;
  }, [unlockedSectors]);

  // Helper to locate plot under pointer
  const findPlotAt = (pt: Vec2): UrbanPlot | null => {
    let best: UrbanPlot | null = null;
    let bestDist = 2.4;
    for (const p of plots) {
      if (pointInsideOBB(pt, { cx: p.x, cz: p.z, halfW: p.width * 0.5, halfD: p.depth * 0.5, angle: p.angle })) {
        return p;
      }
      const d = Math.hypot(p.x - pt.x, p.z - pt.z);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!enabled) return;
    const pt: Vec2 = {
      x: Math.max(-WORLD_HALF + 0.5, Math.min(WORLD_HALF - 0.5, e.point.x)),
      z: Math.max(-WORLD_HALF + 0.5, Math.min(WORLD_HALF - 0.5, e.point.z)),
    };
    onHoverWorld(pt);

    if (toolMode === 'zone') {
      const plot = findPlotAt(pt);
      onHoverPlot(plot ? plot.id : null);
      if (paintingZoneRef.current && plot) {
        onPlotZone(plot.id);
      }
    } else {
      onHoverPlot(null);
    }
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!enabled) return;
    if (e.button === 2) {
      onRightClickCancel();
      return;
    }
    if (e.button !== 0) return;
    downPosRef.current = { x: e.clientX, y: e.clientY };

    if (toolMode === 'zone') {
      paintingZoneRef.current = true;
      const plot = findPlotAt({ x: e.point.x, z: e.point.z });
      if (plot) onPlotZone(plot.id);
    }
  };

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    paintingZoneRef.current = false;
    if (!enabled || e.button !== 0) return;
    if (toolMode === 'zone') return;

    const down = downPosRef.current;
    downPosRef.current = null;
    if (!down) return;
    // Ignore orbit drags
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) return;

    const pt: Vec2 = {
      x: Math.max(-WORLD_HALF + 0.5, Math.min(WORLD_HALF - 0.5, e.point.x)),
      z: Math.max(-WORLD_HALF + 0.5, Math.min(WORLD_HALF - 0.5, e.point.z)),
    };

    if (toolMode === 'road_drag' || toolMode === 'build') {
      onWorldClick(pt);
      return;
    }

    if (toolMode === 'bulldoze' || toolMode === 'select') {
      // 1. Check OBB hit test on placed buildings first
      const hitBuilding = buildings.find((b) =>
        pointInsideOBB(pt, {
          cx: b.x,
          cz: b.z,
          halfW: b.width * 0.5 + 0.12,
          halfD: b.depth * 0.5 + 0.12,
          angle: b.angle,
        })
      );
      if (hitBuilding) {
        if (toolMode === 'bulldoze') {
          onWorldClick(pt);
        } else {
          onSelectBuilding(hitBuilding.id);
        }
        return;
      }

      // 2. Check road segment proximity
      const hitRoad = findClosestRoadSegment(pt, roadNetwork, 2.2);
      if (hitRoad) {
        if (toolMode === 'bulldoze') {
          onWorldClick(pt);
        } else {
          onSelectRoad(hitRoad.segment.id);
        }
        return;
      }

      if (toolMode === 'select') {
        onSelectBuilding(null);
        onSelectRoad(null);
      } else if (toolMode === 'bulldoze') {
        onWorldClick(pt);
      }
    }
  };

  void getSectorIndex;

  return (
    <group>
      {/* Subtle Reference Grid (optional toggle via G) */}
      {showGrid && (
        <gridHelper
          args={[WORLD_HALF * 2, 48, '#64748b', '#94a3b8']}
          position={[0, 0.08, 0]}
          material-opacity={0.14}
          material-transparent
        />
      )}

      {/* Subtle Locked Sector Boundary Frames (no opaque dark slabs blocking landscape!) */}
      {lockedSectors.map((sec) => {
        const hs = sec.size * 0.5 - 0.15;
        return (
          <group key={sec.idx} position={[sec.cx, 0.22, sec.cz]}>
            <mesh position={[0, 0, -hs]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[sec.size - 0.3, 0.18]} />
              <meshBasicMaterial color="#fbbf24" transparent opacity={0.32} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            <mesh position={[0, 0, hs]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[sec.size - 0.3, 0.18]} />
              <meshBasicMaterial color="#fbbf24" transparent opacity={0.32} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            <mesh position={[-hs, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.18, sec.size - 0.3]} />
              <meshBasicMaterial color="#fbbf24" transparent opacity={0.32} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            <mesh position={[hs, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.18, sec.size - 0.3]} />
              <meshBasicMaterial color="#fbbf24" transparent opacity={0.32} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
          </group>
        );
      })}

      {/* Continuous XZ Raycast Ground Plane for Freeform Construction */}
      <mesh
        position={[0, 0.12, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          paintingZoneRef.current = false;
          onHoverWorld(null);
          onHoverPlot(null);
        }}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onContextMenu={(e) => {
          e.nativeEvent.preventDefault();
          onRightClickCancel();
        }}
      >
        <planeGeometry args={[WORLD_HALF * 2, WORLD_HALF * 2]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
};
