import React, { useMemo } from 'react';
import { TILE_SIZE } from '../data/constants';
import { RoadNeighbors } from '../systems/grid';
import { getSharedTextures } from './textures';

interface RoadMeshProps {
  neighbors: RoadNeighbors;
  isGrandIntersection?: boolean;
  nightFactor: number;
  isSelected?: boolean;
}

const ROAD_WIDTH = 1.18;
const CURB_SIZE = TILE_SIZE;
const Y_SIDEWALK = 0.04;
const Y_ASPHALT = 0.065;
const Y_MARK = 0.072;

export const RoadMesh: React.FC<RoadMeshProps> = ({
  neighbors,
  isGrandIntersection = false,
  nightFactor,
  isSelected = false,
}) => {
  const textures = useMemo(() => getSharedTextures(), []);

  const n = isGrandIntersection || neighbors.north;
  const s = isGrandIntersection || neighbors.south;
  const e = isGrandIntersection || neighbors.east;
  const w = isGrandIntersection || neighbors.west;
  const armCount = (n ? 1 : 0) + (s ? 1 : 0) + (e ? 1 : 0) + (w ? 1 : 0);
  const showCrosswalk = isGrandIntersection || armCount >= 3;

  const lampGlow = nightFactor > 0.25 ? nightFactor : 0;

  return (
    <group>
      {/* Concrete sidewalk tile base */}
      <mesh receiveShadow position={[0, Y_SIDEWALK / 2, 0]}>
        <boxGeometry args={[CURB_SIZE, Y_SIDEWALK, CURB_SIZE]} />
        <meshStandardMaterial
          map={textures.concrete}
          color={isSelected ? '#93c5fd' : '#d6dbe0'}
          roughness={0.86}
        />
      </mesh>

      {/* Center asphalt hub */}
      <mesh receiveShadow position={[0, Y_ASPHALT, 0]}>
        <boxGeometry args={[ROAD_WIDTH, 0.03, ROAD_WIDTH]} />
        <meshStandardMaterial map={textures.asphalt} color="#3a4352" roughness={0.9} />
      </mesh>

      {/* Connected asphalt arms */}
      {n && (
        <mesh receiveShadow position={[0, Y_ASPHALT, -(CURB_SIZE / 2 + ROAD_WIDTH / 2) / 2]}>
          <boxGeometry args={[ROAD_WIDTH, 0.03, (CURB_SIZE - ROAD_WIDTH) / 2 + 0.02]} />
          <meshStandardMaterial map={textures.asphalt} color="#3a4352" roughness={0.9} />
        </mesh>
      )}
      {s && (
        <mesh receiveShadow position={[0, Y_ASPHALT, (CURB_SIZE / 2 + ROAD_WIDTH / 2) / 2]}>
          <boxGeometry args={[ROAD_WIDTH, 0.03, (CURB_SIZE - ROAD_WIDTH) / 2 + 0.02]} />
          <meshStandardMaterial map={textures.asphalt} color="#3a4352" roughness={0.9} />
        </mesh>
      )}
      {w && (
        <mesh receiveShadow position={[-(CURB_SIZE / 2 + ROAD_WIDTH / 2) / 2, Y_ASPHALT, 0]}>
          <boxGeometry args={[(CURB_SIZE - ROAD_WIDTH) / 2 + 0.02, 0.03, ROAD_WIDTH]} />
          <meshStandardMaterial map={textures.asphalt} color="#3a4352" roughness={0.9} />
        </mesh>
      )}
      {e && (
        <mesh receiveShadow position={[(CURB_SIZE / 2 + ROAD_WIDTH / 2) / 2, Y_ASPHALT, 0]}>
          <boxGeometry args={[(CURB_SIZE - ROAD_WIDTH) / 2 + 0.02, 0.03, ROAD_WIDTH]} />
          <meshStandardMaterial map={textures.asphalt} color="#3a4352" roughness={0.9} />
        </mesh>
      )}

      {/* Yellow dashed lane markings */}
      {!showCrosswalk && n && (
        <mesh position={[0, Y_MARK, -0.62]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.07, 0.42]} />
          <meshBasicMaterial color="#fbbf24" />
        </mesh>
      )}
      {!showCrosswalk && s && (
        <mesh position={[0, Y_MARK, 0.62]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.07, 0.42]} />
          <meshBasicMaterial color="#fbbf24" />
        </mesh>
      )}
      {!showCrosswalk && w && (
        <mesh position={[-0.62, Y_MARK, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.42, 0.07]} />
          <meshBasicMaterial color="#fbbf24" />
        </mesh>
      )}
      {!showCrosswalk && e && (
        <mesh position={[0.62, Y_MARK, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.42, 0.07]} />
          <meshBasicMaterial color="#fbbf24" />
        </mesh>
      )}

      {/* White crosswalk stripes on intersections */}
      {showCrosswalk &&
        [-0.36, -0.18, 0, 0.18, 0.36].map((offset) => (
          <React.Fragment key={offset}>
            {n && (
              <mesh position={[offset, Y_MARK, -0.76]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.09, 0.28]} />
                <meshBasicMaterial color="#f1f5f9" />
              </mesh>
            )}
            {s && (
              <mesh position={[offset, Y_MARK, 0.76]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.09, 0.28]} />
                <meshBasicMaterial color="#f1f5f9" />
              </mesh>
            )}
            {w && (
              <mesh position={[-0.76, Y_MARK, offset]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.28, 0.09]} />
                <meshBasicMaterial color="#f1f5f9" />
              </mesh>
            )}
            {e && (
              <mesh position={[0.76, Y_MARK, offset]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.28, 0.09]} />
                <meshBasicMaterial color="#f1f5f9" />
              </mesh>
            )}
          </React.Fragment>
        ))}

      {/* Streetlight on straight/corner roads */}
      {!isGrandIntersection && armCount <= 2 && (
        <group position={[0.76, Y_SIDEWALK, -0.76]}>
          <mesh castShadow position={[0, 0.42, 0]}>
            <cylinderGeometry args={[0.03, 0.04, 0.84, 6]} />
            <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.5} />
          </mesh>
          <mesh position={[-0.08, 0.84, 0.08]}>
            <boxGeometry args={[0.2, 0.05, 0.2]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#fde047"
              emissiveIntensity={lampGlow * 2.2}
            />
          </mesh>
        </group>
      )}

      {/* Grand Intersection: decorative corner bollards, signal poles & warm night lamps */}
      {isGrandIntersection &&
        [
          [-0.78, -0.78],
          [0.78, 0.78],
        ].map(([px, pz], idx) => (
          <group key={idx} position={[px, Y_SIDEWALK, pz]}>
            <mesh castShadow position={[0, 0.52, 0]}>
              <cylinderGeometry args={[0.035, 0.045, 1.04, 6]} />
              <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.6} />
            </mesh>
            {/* Traffic light box */}
            <mesh position={[0, 0.88, 0]}>
              <boxGeometry args={[0.14, 0.3, 0.14]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.96, 0.075]}>
              <sphereGeometry args={[0.032, 6, 6]} />
              <meshBasicMaterial color={idx === 0 ? '#ef4444' : '#22c55e'} />
            </mesh>
            <mesh position={[0, 0.88, 0.075]}>
              <sphereGeometry args={[0.032, 6, 6]} />
              <meshBasicMaterial color="#fbbf24" />
            </mesh>
            <mesh position={[0, 0.8, 0.075]}>
              <sphereGeometry args={[0.032, 6, 6]} />
              <meshBasicMaterial color={idx === 0 ? '#22c55e' : '#ef4444'} />
            </mesh>
            {/* Top lamp glow */}
            <mesh position={[0, 1.08, 0]}>
              <sphereGeometry args={[0.075, 8, 8]} />
              <meshStandardMaterial
                color="#fef9c3"
                emissive="#fde047"
                emissiveIntensity={lampGlow * 2.5}
              />
            </mesh>
          </group>
        ))}

      {/* Subtle central round dot on grand intersection */}
      {isGrandIntersection && (
        <mesh position={[0, Y_MARK, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.18, 0.25, 16]} />
          <meshBasicMaterial color="#f1f5f9" />
        </mesh>
      )}
    </group>
  );
};
