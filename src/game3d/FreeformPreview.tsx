import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { BUILDING_CATALOG } from '../data/buildings';
import { getBuildingFootprint } from '../data/buildingFootprints';
import { computeRoadDimensions } from '../data/roadProfiles';
import { BuildingTypeId, MapId, ToolMode } from '../types/game';
import {
  BuildingValidationResult,
  ConstructionToolOptions,
  RoadNetwork,
  RoadValidationResult,
  SnapResult,
  Vec2,
} from '../types/construction';
import { sampleRoadCurve, perpRight } from '../construction/geometryMath';
import { getTerrainRoadY } from '../construction/roadNetwork';

interface FreeformPreviewProps {
  toolMode: ToolMode;
  selectedBuildType: BuildingTypeId | null;
  roadDrawStart: Vec2 | null;
  roadDrawControl: Vec2 | null;
  hoveredWorldPoint: Vec2 | null;
  snapResult: SnapResult | null;
  buildingAngle: number;
  constructionOptions: ConstructionToolOptions;
  roadValidation: RoadValidationResult | null;
  buildingValidation: BuildingValidationResult | null;
  network: RoadNetwork;
  mapId: MapId;
}

function buildPreviewRibbon(
  start: Vec2,
  control: Vec2 | null,
  end: Vec2,
  totalWidth: number,
  mapId: MapId
): THREE.BufferGeometry {
  const { samples, tangents } = sampleRoadCurve(start, control, end, (x, z) =>
    getTerrainRoadY(x, z, mapId)
  );
  const hw = totalWidth * 0.5;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const n = perpRight(tangents[i]);
    pos.push(
      p.x - n.x * hw, p.y + 0.16, p.z - n.z * hw,
      p.x + n.x * hw, p.y + 0.16, p.z + n.z * hw
    );
    if (i < samples.length - 1) {
      const b = i * 2;
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export const FreeformPreview: React.FC<FreeformPreviewProps> = ({
  toolMode,
  selectedBuildType,
  roadDrawStart,
  roadDrawControl,
  hoveredWorldPoint,
  snapResult,
  buildingAngle,
  constructionOptions,
  roadValidation,
  buildingValidation,
  mapId,
}) => {
  const isRoad = toolMode === 'road_drag' && selectedBuildType;
  const isBuild = toolMode === 'build' && selectedBuildType;

  // Build spline ribbon preview geometry when drawing a road
  const roadGeo = useMemo(() => {
    if (!isRoad || !selectedBuildType || !roadDrawStart || !hoveredWorldPoint) return null;
    const dims = computeRoadDimensions(
      selectedBuildType,
      constructionOptions.roadWidthScale,
      constructionOptions.roadLaneOverride
    );
    const targetEnd = snapResult ? snapResult.point : hoveredWorldPoint;
    if (Math.hypot(targetEnd.x - roadDrawStart.x, targetEnd.z - roadDrawStart.z) < 0.35) {
      return null;
    }
    return buildPreviewRibbon(roadDrawStart, roadDrawControl, targetEnd, dims.totalWidth, mapId);
  }, [
    isRoad,
    selectedBuildType,
    roadDrawStart,
    roadDrawControl,
    hoveredWorldPoint,
    snapResult,
    constructionOptions.roadWidthScale,
    constructionOptions.roadLaneOverride,
    mapId,
  ]);

  useEffect(() => {
    return () => {
      roadGeo?.dispose();
    };
  }, [roadGeo]);

  // Snap target ring indicator (cyan for node, amber for mid-segment T-junction)
  const snapRing = isRoad && (snapResult || hoveredWorldPoint) ? (
    <group
      position={[
        (snapResult?.point ?? hoveredWorldPoint!).x,
        getTerrainRoadY((snapResult?.point ?? hoveredWorldPoint!).x, (snapResult?.point ?? hoveredWorldPoint!).z, mapId) + 0.19,
        (snapResult?.point ?? hoveredWorldPoint!).z,
      ]}
    >
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry
          args={[
            snapResult?.kind === 'node' ? 0.55 : snapResult?.kind === 'segment' ? 0.48 : 0.35,
            snapResult?.kind === 'node' ? 0.85 : snapResult?.kind === 'segment' ? 0.78 : 0.56,
            24,
          ]}
        />
        <meshBasicMaterial
          color={
            snapResult?.kind === 'node'
              ? '#22d3ee'
              : snapResult?.kind === 'segment'
                ? '#f59e0b'
                : '#4ade80'
          }
          side={THREE.DoubleSide}
          transparent
          opacity={0.92}
        />
      </mesh>
    </group>
  ) : null;

  // Road start anchor marker + active curve control point handle
  const startMarker = isRoad && roadDrawStart ? (
    <mesh
      position={[
        roadDrawStart.x,
        getTerrainRoadY(roadDrawStart.x, roadDrawStart.z, mapId) + 0.24,
        roadDrawStart.z,
      ]}
    >
      <cylinderGeometry args={[0.38, 0.38, 0.18, 16]} />
      <meshBasicMaterial color="#38bdf8" transparent opacity={0.9} />
    </mesh>
  ) : null;

  const controlMarker = isRoad && roadDrawControl ? (
    <mesh
      position={[
        roadDrawControl.x,
        getTerrainRoadY(roadDrawControl.x, roadDrawControl.z, mapId) + 0.32,
        roadDrawControl.z,
      ]}
    >
      <octahedronGeometry args={[0.36, 0]} />
      <meshBasicMaterial color="#facc15" transparent opacity={0.92} />
    </mesh>
  ) : null;

  // Ribbon mesh tint based on validity & auto-bridge status
  const roadColor = !roadValidation
    ? '#38bdf8'
    : !roadValidation.valid
      ? '#ef4444'
      : roadValidation.isBridge
        ? '#f59e0b'
        : '#22c55e';

  // Individual Building Ghost Preview matching real W × D × H footprint
  const buildingGhost =
    isBuild && selectedBuildType && hoveredWorldPoint && buildingValidation ? (() => {
      const def = BUILDING_CATALOG[selectedBuildType];
      const fp = getBuildingFootprint(selectedBuildType);
      const tint = buildingValidation.valid ? '#22c55e' : '#ef4444';
      const y = buildingValidation.foundationY;
      const h = Math.max(0.5, fp.height);
      const foundDepth = fp.foundationExtraDepth + 0.5;

      return (
        <group
          position={[hoveredWorldPoint.x, y, hoveredWorldPoint.z]}
          rotation={[0, buildingAngle, 0]}
        >
          {/* Ghost volume */}
          <mesh position={[0, h * 0.5 + 0.05, 0]}>
            <boxGeometry args={[fp.width, h, fp.depth]} />
            <meshStandardMaterial color={tint} transparent opacity={0.44} depthWrite={false} />
          </mesh>
          {/* Ghost foundation skirt */}
          <mesh position={[0, -foundDepth * 0.5 + 0.03, 0]}>
            <boxGeometry args={[fp.width + 0.08, foundDepth, fp.depth + 0.08]} />
            <meshStandardMaterial color={tint} transparent opacity={0.22} depthWrite={false} />
          </mesh>
          {/* Street-facing front arrow (+Z) */}
          <mesh position={[0, 0.14, fp.depth * 0.5 + 0.45]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.28, 0.52, 4]} />
            <meshBasicMaterial color={buildingValidation.valid ? '#38bdf8' : '#ef4444'} />
          </mesh>
          {/* Crisp rectangular footprint frame */}
          <mesh position={[0, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[fp.width + 0.16, fp.depth + 0.16]} />
            <meshBasicMaterial color={tint} transparent opacity={0.26} depthWrite={false} />
          </mesh>
          {/* Effect radius ring for services/pollution */}
          {def.effectRadius > 0 && (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.11, 0]}>
              <ringGeometry args={[def.effectRadius * 2 - 0.18, def.effectRadius * 2, 48]} />
              <meshBasicMaterial
                color={def.pollution && def.pollution > 0 ? '#f97316' : '#38bdf8'}
                transparent
                opacity={0.34}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          )}
        </group>
      );
    })() : null;

  return (
    <group>
      {roadGeo && (
        <mesh geometry={roadGeo}>
          <meshBasicMaterial color={roadColor} transparent opacity={0.62} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
      {startMarker}
      {controlMarker}
      {snapRing}
      {buildingGhost}
    </group>
  );
};
