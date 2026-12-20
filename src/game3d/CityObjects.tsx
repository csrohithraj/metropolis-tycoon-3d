import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BUILDING_CATALOG } from '../data/buildings';
import { buildEntityMap, getRoadNeighbors, gridToWorld } from '../systems/grid';
import { PlacedEntity } from '../types/game';
import { BuildingMesh } from './BuildingMesh';
import { RoadMesh } from './RoadMesh';

interface CityObjectsProps {
  entities: PlacedEntity[];
  nightFactor: number;
  selectedEntityId: string | null;
}

const PlacedEntityNode: React.FC<{
  entity: PlacedEntity;
  nightFactor: number;
  isSelected: boolean;
  neighbors?: ReturnType<typeof getRoadNeighbors>;
}> = React.memo(({ entity, nightFactor, isSelected, neighbors }) => {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const def = BUILDING_CATALOG[entity.type];
  const [wx, , wz] = gridToWorld(entity.gx, entity.gz);

  useFrame(({ clock }) => {
    if (groupRef.current && entity.builtAt > 0) {
      const elapsed = (Date.now() - entity.builtAt) / 260;
      if (elapsed < 1) {
        // Bouncy construction pop-in
        const t = Math.max(0, Math.min(1, elapsed));
        const eased = 1 - Math.pow(1 - t, 3);
        const overshoot = t < 0.8 ? eased * 1.06 : 1.06 - ((t - 0.8) / 0.2) * 0.06;
        groupRef.current.scale.set(1, Math.max(0.05, overshoot), 1);
      } else {
        groupRef.current.scale.set(1, 1, 1);
      }
    }
    if (ringRef.current) {
      const pulse = 1 + Math.sin(clock.elapsedTime * 4) * 0.04;
      ringRef.current.scale.set(pulse, pulse, 1);
    }
  });

  return (
    <group position={[wx, 0, wz]}>
      {isSelected && (
        <group>
          <mesh ref={ringRef} position={[0, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.92, 1.08, 4]} />
            <meshBasicMaterial color="#38bdf8" side={THREE.DoubleSide} />
          </mesh>
          {def.effectRadius > 0 && (
            <mesh position={[0, 0.065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry
                args={[def.effectRadius * 2 - 0.14, def.effectRadius * 2, 48]}
              />
              <meshBasicMaterial
                color={def.happinessBonus >= 0 ? '#10b981' : '#f97316'}
                transparent
                opacity={0.42}
                side={THREE.DoubleSide}
              />
            </mesh>
          )}
        </group>
      )}
      <group ref={groupRef} rotation={[0, def.isRoad ? 0 : (entity.rotation * Math.PI) / 2, 0]}>
        {def.isRoad && neighbors ? (
          <RoadMesh
            neighbors={neighbors}
            isGrandIntersection={entity.type === 'road_intersection'}
            nightFactor={nightFactor}
            isSelected={isSelected}
          />
        ) : (
          <BuildingMesh
            type={entity.type}
            variant={entity.variant}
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
  nightFactor,
  selectedEntityId,
}) => {
  const entityMap = useMemo(() => buildEntityMap(entities), [entities]);

  return (
    <group>
      {entities.map((entity) => {
        const def = BUILDING_CATALOG[entity.type];
        const neighbors = def.isRoad ? getRoadNeighbors(entity.gx, entity.gz, entityMap) : undefined;
        return (
          <PlacedEntityNode
            key={entity.id}
            entity={entity}
            nightFactor={nightFactor}
            isSelected={entity.id === selectedEntityId}
            neighbors={neighbors}
          />
        );
      })}
    </group>
  );
};
