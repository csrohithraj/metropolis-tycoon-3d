import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BUILDING_CATALOG } from '../data/buildings';
import { TILE_SIZE, ZONE_META } from '../data/constants';
import {
  buildEntityMap,
  cellKey,
  getRailNeighbors,
  getRoadNeighbors,
  gridToWorld,
  parseCellKey,
} from '../systems/grid';
import { getBuildSurfaceY } from '../systems/terrain';
import { District, MapId, OverlayMode, PlacedEntity, ZoneType } from '../types/game';
import { BuildingMesh } from './BuildingMesh';
import { RoadMesh } from './RoadMesh';

interface CityObjectsProps {
  entities: PlacedEntity[];
  zones: Record<string, ZoneType>;
  districts: District[];
  mapId: MapId;
  nightFactor: number;
  selectedEntityId: string | null;
  overlayMode: OverlayMode;
  roadCongestion: Record<string, number>;
}

const PlacedEntityNode: React.FC<{
  entity: PlacedEntity;
  mapId: MapId;
  nightFactor: number;
  isSelected: boolean;
  neighbors?: ReturnType<typeof getRoadNeighbors>;
  congestion?: number;
  showTrafficTint?: boolean;
}> = React.memo(({ entity, mapId, nightFactor, isSelected, neighbors, congestion, showTrafficTint }) => {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const def = BUILDING_CATALOG[entity.type];
  const [wx, , wz] = gridToWorld(entity.gx, entity.gz);
  const y = getBuildSurfaceY(entity.gx, entity.gz, mapId, Boolean(entity.isBridge));

  useFrame(({ clock }) => {
    if (groupRef.current && entity.builtAt > 0) {
      const elapsed = (Date.now() - entity.builtAt) / 280;
      if (elapsed < 1) {
        const t = Math.max(0, Math.min(1, elapsed));
        const eased = 1 - Math.pow(1 - t, 3);
        const overshoot = t < 0.8 ? eased * 1.07 : 1.07 - ((t - 0.8) / 0.2) * 0.07;
        groupRef.current.scale.set(1, Math.max(0.06, overshoot), 1);
      } else {
        groupRef.current.scale.set(1, 1, 1);
      }
    }
    if (ringRef.current) {
      const p = 1 + Math.sin(clock.elapsedTime * 4) * 0.04;
      ringRef.current.scale.set(p, p, 1);
    }
  });

  return (
    <group position={[wx, y, wz]}>
      {isSelected && (
        <group>
          <mesh ref={ringRef} position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.92, 1.08, 4]} />
            <meshBasicMaterial color="#38bdf8" side={THREE.DoubleSide} />
          </mesh>
          {def.effectRadius > 0 && (
            <mesh position={[0, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[def.effectRadius * TILE_SIZE - 0.15, def.effectRadius * TILE_SIZE, 48]} />
              <meshBasicMaterial
                color={def.happinessBonus >= 0 ? '#10b981' : '#f97316'}
                transparent
                opacity={0.44}
                side={THREE.DoubleSide}
              />
            </mesh>
          )}
        </group>
      )}
      <group
        ref={groupRef}
        rotation={[0, def.isRoad && entity.type !== 'road_oneway' ? 0 : (entity.rotation * Math.PI) / 2, 0]}
      >
        {(def.isRoad || def.isRail) && neighbors ? (
          <RoadMesh
            type={entity.type}
            neighbors={neighbors}
            nightFactor={nightFactor}
            isSelected={isSelected}
            isBridge={entity.isBridge}
            rotation={entity.rotation}
            congestion={congestion}
            showTrafficTint={showTrafficTint}
          />
        ) : (
          <BuildingMesh
            type={entity.type}
            variant={entity.variant}
            level={entity.level}
            nightFactor={nightFactor}
          />
        )}
      </group>
    </group>
  );
});

PlacedEntityNode.displayName = 'PlacedEntityNode';

export const CityObjects: React.FC<CityObjectsProps> = ({
  entities,
  zones,
  districts,
  mapId,
  nightFactor,
  selectedEntityId,
  overlayMode,
  roadCongestion,
}) => {
  const entityMap = useMemo(() => buildEntityMap(entities), [entities]);
  const showTrafficTint = overlayMode === 'traffic';

  // Empty zoned lot visual pads (always subtly visible, brighter in zoning overlay)
  const emptyZonePads = useMemo(() => {
    const pads: Array<{ key: string; wx: number; y: number; wz: number; color: string }> = [];
    for (const [k, z] of Object.entries(zones)) {
      if (!z || z === 'none') continue;
      if (overlayMode !== 'zoning' && entityMap.has(k)) continue;
      const [gx, gz] = parseCellKey(k);
      const [wx, , wz] = gridToWorld(gx, gz);
      const y = getBuildSurfaceY(gx, gz, mapId) + 0.06;
      pads.push({ key: k, wx, y, wz, color: ZONE_META[z]?.color ?? '#94a3b8' });
    }
    return pads;
  }, [zones, entityMap, mapId, overlayMode]);

  // District tinted floor pads when districts overlay active
  const districtPads = useMemo(() => {
    if (overlayMode !== 'districts') return [];
    const pads: Array<{ key: string; wx: number; y: number; wz: number; color: string }> = [];
    for (const d of districts) {
      for (const k of d.cells) {
        const [gx, gz] = parseCellKey(k);
        const [wx, , wz] = gridToWorld(gx, gz);
        const y = getBuildSurfaceY(gx, gz, mapId) + 0.16;
        pads.push({ key: `${d.id}_${k}`, wx, y, wz, color: d.color });
      }
    }
    return pads;
  }, [districts, overlayMode, mapId]);

  // Building-level overlay halos for Power / Water / Pollution / Services / Happiness / Land Value / Transport
  const overlayHalos = useMemo(() => {
    if (
      overlayMode === 'none' ||
      overlayMode === 'traffic' ||
      overlayMode === 'zoning' ||
      overlayMode === 'districts'
    ) {
      return [];
    }
    const items: Array<{ key: string; wx: number; y: number; wz: number; radius: number; color: string }> = [];
    for (const e of entities) {
      const def = BUILDING_CATALOG[e.type];
      if (def.isRoad || def.isRail) continue;
      let color: string | null = null;
      let rad = def.effectRadius * TILE_SIZE;

      if (overlayMode === 'electricity' && def.powerProduction) color = '#fbbf24';
      else if (overlayMode === 'water' && def.waterProduction) color = '#38bdf8';
      else if (overlayMode === 'pollution' && (def.pollution ?? 0) > 0) color = '#ea580c';
      else if (overlayMode === 'services' && (def.healthcareBoost || def.educationBoost || def.safetyBoost)) color = '#22c55e';
      else if (overlayMode === 'happiness' && def.happinessBonus > 0 && def.effectRadius > 0) color = '#4ade80';
      else if (overlayMode === 'land_value' && (def.landValueBoost ?? 0) > 0) color = '#a78bfa';
      else if (overlayMode === 'transport' && (def.transitBonus ?? 0) > 0) color = '#06b6d4';

      if (!color) continue;
      if (rad < 2) rad = 3.5;
      const [wx, , wz] = gridToWorld(e.gx, e.gz);
      const y = getBuildSurfaceY(e.gx, e.gz, mapId) + 0.14;
      items.push({ key: e.id, wx, y, wz, radius: rad, color });
    }
    return items;
  }, [entities, overlayMode, mapId]);

  return (
    <group>
      {/* Zoned lot indicators */}
      {emptyZonePads.map((p) => (
        <mesh key={p.key} position={[p.wx, p.y, p.wz]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[TILE_SIZE * 0.92, TILE_SIZE * 0.92]} />
          <meshBasicMaterial
            color={p.color}
            transparent
            opacity={overlayMode === 'zoning' ? 0.56 : 0.34}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* District boundary pads */}
      {districtPads.map((p) => (
        <mesh key={p.key} position={[p.wx, p.y, p.wz]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[TILE_SIZE * 0.98, TILE_SIZE * 0.98]} />
          <meshBasicMaterial color={p.color} transparent opacity={0.38} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* Service/Utility/Pollution/Value overlay rings */}
      {overlayHalos.map((h) => (
        <mesh key={h.key} position={[h.wx, h.y, h.wz]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[h.radius, 28]} />
          <meshBasicMaterial color={h.color} transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}

      {/* Placed roads, rail tracks & buildings */}
      {entities.map((entity) => {
        const def = BUILDING_CATALOG[entity.type];
        const neighbors = def.isRoad
          ? getRoadNeighbors(entity.gx, entity.gz, entityMap)
          : def.isRail
            ? getRailNeighbors(entity.gx, entity.gz, entityMap)
            : undefined;
        const k = cellKey(entity.gx, entity.gz);
        return (
          <PlacedEntityNode
            key={entity.id}
            entity={entity}
            mapId={mapId}
            nightFactor={nightFactor}
            isSelected={entity.id === selectedEntityId}
            neighbors={neighbors}
            congestion={roadCongestion[k] ?? 0}
            showTrafficTint={showTrafficTint}
          />
        );
      })}
    </group>
  );
};
