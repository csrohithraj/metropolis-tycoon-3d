import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import { SECTOR_GRID_COUNT, TILE_SIZE } from '../data/constants';
import { District, OverlayMode, ToolMode } from '../types/game';
import { PlacedBuilding, RoadNetwork, UrbanPlot, Vec2 } from '../types/construction';
import { pointInsideOBB } from '../construction/geometryMath';
import { findClosestRoadSegment } from '../construction/roadNetwork';
import { cellKey, gridToWorld, parseCellKey, worldToGridUnbounded } from '../systems/grid';
import { sampleFieldHeight, TerrainField } from '../terrain/heightfield';

interface FreeformInteractionProps {
  enabled: boolean;
  showGrid: boolean;
  worldHalf: number;
  toolMode: ToolMode;
  overlayMode: OverlayMode;
  terrainField: TerrainField;
  terrainVersion: number;
  unlockedSectors: number[];
  buildings: PlacedBuilding[];
  roadNetwork: RoadNetwork;
  plots: UrbanPlot[];
  districts: District[];
  activeDistrictId: string | null;
  onHoverWorld: (pt: Vec2 | null) => void;
  onHoverPlot: (plotId: string | null) => void;
  onWorldClick: (pt: Vec2) => void;
  onPaintDistrict: (cellKeys: string[]) => void;
  onTerrainSculptStart?: (pt: Vec2) => void;
  onTerrainSculptMove?: (pt: Vec2) => void;
  onTerrainSculptEnd?: () => void;
  onPlotZone: (plotId: string) => void;
  onSelectBuilding: (buildingId: string | null) => void;
  onSelectRoad: (segmentId: string | null) => void;
  onRightClickCancel: () => void;
}

export const FreeformInteraction: React.FC<FreeformInteractionProps> = ({
  enabled,
  showGrid,
  worldHalf,
  toolMode,
  overlayMode,
  terrainField,
  terrainVersion,
  unlockedSectors,
  buildings,
  roadNetwork,
  plots,
  districts,
  activeDistrictId,
  onHoverWorld,
  onHoverPlot,
  onWorldClick,
  onPaintDistrict,
  onTerrainSculptStart,
  onTerrainSculptMove,
  onTerrainSculptEnd,
  onPlotZone,
  onSelectBuilding,
  onSelectRoad,
  onRightClickCancel,
}) => {
  const downPosRef = useRef<{ x: number; y: number } | null>(null);
  const districtStartRef = useRef<{ gx: number; gz: number } | null>(null);
  const paintingZoneRef = useRef(false);
  const sculptingRef = useRef(false);

  // Build subtle sector boundary boxes for locked sectors
  const lockedSectors = useMemo(() => {
    const out: Array<{ idx: number; cx: number; cz: number; size: number }> = [];
    const sectorWorldSize = (worldHalf * 2) / SECTOR_GRID_COUNT;
    for (let sz = 0; sz < SECTOR_GRID_COUNT; sz++) {
      for (let sx = 0; sx < SECTOR_GRID_COUNT; sx++) {
        const idx = sz * SECTOR_GRID_COUNT + sx;
        if (!unlockedSectors.includes(idx)) {
          out.push({
            idx,
            cx: -worldHalf + (sx + 0.5) * sectorWorldSize,
            cz: -worldHalf + (sz + 0.5) * sectorWorldSize,
            size: sectorWorldSize,
          });
        }
      }
    }
    return out;
  }, [unlockedSectors, worldHalf]);

  const districtMeshes = useMemo(() => {
    if (toolMode !== 'district' && overlayMode !== 'districts') return [];

    const meshes: Array<{ id: string; color: string; geometry: THREE.BufferGeometry }> = [];
    for (const district of districts) {
      if (!district.cells.length) continue;

      const vertices: number[] = [];
      const indices: number[] = [];
      for (const cell of district.cells) {
        const [gx, gz] = parseCellKey(cell);
        if (!Number.isInteger(gx) || !Number.isInteger(gz)) continue;
        const [cx, , cz] = gridToWorld(gx, gz);
        const half = TILE_SIZE * 0.47;
        const base = vertices.length / 3;
        for (const [x, z] of [
          [cx - half, cz - half],
          [cx + half, cz - half],
          [cx + half, cz + half],
          [cx - half, cz + half],
        ]) {
          vertices.push(x, sampleFieldHeight(x, z, terrainField) + 0.12, z);
        }
        indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }

      if (!vertices.length) continue;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      meshes.push({ id: district.id, color: district.color, geometry });
    }
    return meshes;
  }, [districts, overlayMode, terrainField, terrainVersion, toolMode]);

  useEffect(() => () => districtMeshes.forEach(({ geometry }) => geometry.dispose()), [districtMeshes]);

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
    const limit = worldHalf - 0.5;
    const pt: Vec2 = {
      x: Math.max(-limit, Math.min(limit, e.point.x)),
      z: Math.max(-limit, Math.min(limit, e.point.z)),
    };
    onHoverWorld(pt);

    if (toolMode === 'terrain' && sculptingRef.current) {
      onTerrainSculptMove?.(pt);
      return;
    }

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

    if (toolMode === 'terrain') {
      sculptingRef.current = true;
      onTerrainSculptStart?.({ x: e.point.x, z: e.point.z });
      return;
    }

    if (toolMode === 'zone') {
      paintingZoneRef.current = true;
      const plot = findPlotAt({ x: e.point.x, z: e.point.z });
      if (plot) onPlotZone(plot.id);
    } else if (toolMode === 'district') {
      const limit = worldHalf - 0.5;
      districtStartRef.current = worldToGridUnbounded(
        Math.max(-limit, Math.min(limit, e.point.x)),
        Math.max(-limit, Math.min(limit, e.point.z))
      );
    }
  };

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    paintingZoneRef.current = false;
    if (sculptingRef.current) {
      sculptingRef.current = false;
      onTerrainSculptEnd?.();
      return;
    }
    if (!enabled || e.button !== 0) return;
    if (toolMode === 'zone' || toolMode === 'terrain') return;

    const down = downPosRef.current;
    downPosRef.current = null;
    if (!down) return;

    const limit = worldHalf - 0.5;
    const pt: Vec2 = {
      x: Math.max(-limit, Math.min(limit, e.point.x)),
      z: Math.max(-limit, Math.min(limit, e.point.z)),
    };

    if (toolMode === 'district') {
      const start = districtStartRef.current;
      districtStartRef.current = null;
      if (!start || !activeDistrictId) return;

      const end = worldToGridUnbounded(pt.x, pt.z);
      const minX = Math.min(start.gx, end.gx);
      const minZ = Math.min(start.gz, end.gz);
      const maxX = Math.min(Math.max(start.gx, end.gx), minX + 13);
      const maxZ = Math.min(Math.max(start.gz, end.gz), minZ + 13);
      const cellKeys: string[] = [];
      for (let gx = minX; gx <= maxX; gx++) {
        for (let gz = minZ; gz <= maxZ; gz++) {
          cellKeys.push(cellKey(gx, gz));
        }
      }
      onPaintDistrict(cellKeys);
      return;
    }

    // Ignore orbit drags
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) return;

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

  return (
    <group>
      {/* Subtle Reference Grid (optional toggle via G) */}
      {showGrid && (
        <gridHelper
          args={[worldHalf * 2, Math.round(worldHalf), '#64748b', '#94a3b8']}
          position={[0, 0.14, 0]}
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
          districtStartRef.current = null;
          if (sculptingRef.current) {
            sculptingRef.current = false;
            onTerrainSculptEnd?.();
          }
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
        <planeGeometry args={[worldHalf * 2 + 24, worldHalf * 2 + 24]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {districtMeshes.map(({ id, color, geometry }) => (
        <mesh key={id} geometry={geometry} raycast={() => undefined}>
          <meshBasicMaterial
            color={color}
            transparent
            opacity={id === activeDistrictId && toolMode === 'district' ? 0.38 : 0.24}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
};
