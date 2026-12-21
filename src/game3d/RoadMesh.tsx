import React, { useMemo } from 'react';
import { BUILDING_CATALOG } from '../data/buildings';
import { TILE_SIZE } from '../data/constants';
import { RoadNeighbors } from '../systems/grid';
import { BuildingTypeId } from '../types/game';
import { getSharedTextures } from './textures';

interface RoadMeshProps {
  type: BuildingTypeId;
  neighbors: RoadNeighbors;
  nightFactor: number;
  isSelected?: boolean;
  isBridge?: boolean;
  rotation?: number;
  congestion?: number; // 0..1 optional tint
  showTrafficTint?: boolean;
}

export const RoadMesh: React.FC<RoadMeshProps> = ({
  type,
  neighbors,
  nightFactor,
  isSelected = false,
  isBridge = false,
  rotation = 0,
  congestion = 0,
  showTrafficTint = false,
}) => {
  const textures = useMemo(() => getSharedTextures(), []);

  // === RAILWAY TRACK ===
  if (type === 'rail_track') {
    const n = neighbors.north;
    const s = neighbors.south;
    const e = neighbors.east;
    const w = neighbors.west;
    const isEW = (e || w) && !(n || s);
    return (
      <group>
        {isBridge && (
          <group position={[0, -0.7, 0]}>
            <mesh position={[0, -0.45, 0]}>
              <boxGeometry args={[0.7, 1.5, 0.7]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.88} />
            </mesh>
            <mesh position={[0, 0.58, 0]}>
              <boxGeometry args={[1.95, 0.28, 1.95]} />
              <meshStandardMaterial color="#64748b" roughness={0.85} />
            </mesh>
          </group>
        )}
        <mesh receiveShadow position={[0, 0.03, 0]}>
          <boxGeometry args={[isEW ? TILE_SIZE : 1.15, 0.06, isEW ? 1.15 : TILE_SIZE]} />
          <meshStandardMaterial color="#6b7280" roughness={0.96} />
        </mesh>
        {/* Timber sleepers */}
        {[-0.72, -0.36, 0, 0.36, 0.72].map((off) => (
          <mesh
            key={off}
            position={[isEW ? off : 0, 0.075, isEW ? 0 : off]}
          >
            <boxGeometry args={[isEW ? 0.14 : 0.88, 0.04, isEW ? 0.88 : 0.14]} />
            <meshStandardMaterial color="#5c4033" roughness={0.95} />
          </mesh>
        ))}
        {/* Twin steel rails */}
        {[-0.28, 0.28].map((r) => (
          <mesh key={r} position={[isEW ? 0 : r, 0.11, isEW ? r : 0]}>
            <boxGeometry args={[isEW ? TILE_SIZE : 0.06, 0.04, isEW ? 0.06 : TILE_SIZE]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.32} />
          </mesh>
        ))}
      </group>
    );
  }

  const def = BUILDING_CATALOG[type];
  const isPed = type === 'road_pedestrian';
  const isGrand = type === 'road_intersection';
  const isHighway = type === 'road_highway';
  const isBoulevard = type === 'road_boulevard';
  const isAvenue = type === 'road_avenue';
  const isOneWay = type === 'road_oneway';

  const roadW = isHighway
    ? 1.62
    : isBoulevard
      ? 1.56
      : isAvenue
        ? 1.4
        : type === 'road_small'
          ? 1.02
          : isPed
            ? 1.65
            : 1.2;

  const n = isGrand || neighbors.north;
  const s = isGrand || neighbors.south;
  const e = isGrand || neighbors.east;
  const w = isGrand || neighbors.west;
  const armCount = (n ? 1 : 0) + (s ? 1 : 0) + (e ? 1 : 0) + (w ? 1 : 0);
  const showCrosswalk = isGrand || (!isHighway && armCount >= 3);

  const lampGlow = nightFactor > 0.22 ? nightFactor * 2.4 : 0;

  let asphaltColor = isHighway ? '#262d38' : isPed ? '#b69f89' : '#323b49';
  if (showTrafficTint) {
    asphaltColor = congestion >= 0.72 ? '#dc2626' : congestion >= 0.45 ? '#f59e0b' : '#22c55e';
  } else if (isSelected) {
    asphaltColor = '#3b82f6';
  }

  const ySide = 0.04;
  const yAsph = 0.072;
  const yMark = 0.089;
  const lineCol = isAvenue || isBoulevard || isHighway ? '#f8fafc' : '#fbbf24';

  return (
    <group>
      {/* Bridge deck & concrete piers automatically when built over water */}
      {isBridge && (
        <group>
          <mesh receiveShadow castShadow position={[0, -0.06, 0]}>
            <boxGeometry args={[TILE_SIZE, 0.2, TILE_SIZE]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.82} />
          </mesh>
          <mesh position={[-0.78, 0.2, 0]}>
            <boxGeometry args={[0.12, 0.36, TILE_SIZE]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.78} />
          </mesh>
          <mesh position={[0.78, 0.2, 0]}>
            <boxGeometry args={[0.12, 0.36, TILE_SIZE]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.78} />
          </mesh>
          <mesh position={[0, -0.95, 0]}>
            <boxGeometry args={[0.62, 1.85, 0.62]} />
            <meshStandardMaterial color="#64748b" roughness={0.88} />
          </mesh>
        </group>
      )}

      {/* Concrete sidewalk base */}
      <mesh receiveShadow position={[0, ySide / 2, 0]}>
        <boxGeometry args={[TILE_SIZE, ySide, TILE_SIZE]} />
        <meshStandardMaterial
          map={textures.concrete}
          color={isPed ? '#d6c8b6' : isSelected ? '#93c5fd' : '#d2d8df'}
          roughness={0.86}
        />
      </mesh>

      {/* Road center hub */}
      <mesh receiveShadow position={[0, yAsph, 0]}>
        <boxGeometry args={[roadW, 0.032, roadW]} />
        <meshStandardMaterial
          map={isPed ? textures.concrete : textures.asphalt}
          color={asphaltColor}
          roughness={showTrafficTint ? 0.5 : 0.86}
        />
      </mesh>

      {/* Connected road arms */}
      {n && (
        <mesh receiveShadow position={[0, yAsph, -(TILE_SIZE / 2 + roadW / 2) / 2]}>
          <boxGeometry args={[roadW, 0.032, (TILE_SIZE - roadW) / 2 + 0.02]} />
          <meshStandardMaterial map={isPed ? textures.concrete : textures.asphalt} color={asphaltColor} roughness={0.86} />
        </mesh>
      )}
      {s && (
        <mesh receiveShadow position={[0, yAsph, (TILE_SIZE / 2 + roadW / 2) / 2]}>
          <boxGeometry args={[roadW, 0.032, (TILE_SIZE - roadW) / 2 + 0.02]} />
          <meshStandardMaterial map={isPed ? textures.concrete : textures.asphalt} color={asphaltColor} roughness={0.86} />
        </mesh>
      )}
      {w && (
        <mesh receiveShadow position={[-(TILE_SIZE / 2 + roadW / 2) / 2, yAsph, 0]}>
          <boxGeometry args={[(TILE_SIZE - roadW) / 2 + 0.02, 0.032, roadW]} />
          <meshStandardMaterial map={isPed ? textures.concrete : textures.asphalt} color={asphaltColor} roughness={0.86} />
        </mesh>
      )}
      {e && (
        <mesh receiveShadow position={[(TILE_SIZE / 2 + roadW / 2) / 2, yAsph, 0]}>
          <boxGeometry args={[(TILE_SIZE - roadW) / 2 + 0.02, 0.032, roadW]} />
          <meshStandardMaterial map={isPed ? textures.concrete : textures.asphalt} color={asphaltColor} roughness={0.86} />
        </mesh>
      )}

      {/* Boulevard landscaped median & tiny ornamental tree */}
      {isBoulevard && armCount <= 2 && (
        <group>
          <mesh position={[0, yMark + 0.04, 0]}>
            <boxGeometry args={[n || s ? 0.18 : 0.9, 0.08, n || s ? 0.9 : 0.18]} />
            <meshStandardMaterial color="#16a34a" roughness={0.9} />
          </mesh>
          <mesh castShadow position={[0, 0.34, 0]}>
            <sphereGeometry args={[0.16, 7, 7]} />
            <meshStandardMaterial color="#22c55e" roughness={0.85} />
          </mesh>
        </group>
      )}

      {/* Highway central concrete barrier */}
      {isHighway && armCount <= 2 && (
        <mesh position={[0, yMark + 0.07, 0]}>
          <boxGeometry args={[n || s ? 0.12 : TILE_SIZE, 0.14, n || s ? TILE_SIZE : 0.12]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.8} />
        </mesh>
      )}

      {/* Lane center markings */}
      {!isPed && !showCrosswalk && !isBoulevard && !isHighway && (
        <>
          {n && (
            <mesh position={[0, yMark, -0.62]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.07, 0.44]} />
              <meshBasicMaterial color={lineCol} />
            </mesh>
          )}
          {s && (
            <mesh position={[0, yMark, 0.62]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.07, 0.44]} />
              <meshBasicMaterial color={lineCol} />
            </mesh>
          )}
          {w && (
            <mesh position={[-0.62, yMark, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.44, 0.07]} />
              <meshBasicMaterial color={lineCol} />
            </mesh>
          )}
          {e && (
            <mesh position={[0.62, yMark, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.44, 0.07]} />
              <meshBasicMaterial color={lineCol} />
            </mesh>
          )}
        </>
      )}

      {/* One-way direction chevron */}
      {isOneWay && (
        <mesh
          position={[0, yMark + 0.005, 0]}
          rotation={[-Math.PI / 2, 0, (rotation * Math.PI) / 2]}
        >
          <coneGeometry args={[0.2, 0.42, 3]} />
          <meshBasicMaterial color="#e0f2fe" />
        </mesh>
      )}

      {/* Crosswalk zebra stripes */}
      {showCrosswalk &&
        [-0.36, -0.18, 0, 0.18, 0.36].map((offset) => (
          <React.Fragment key={offset}>
            {n && (
              <mesh position={[offset, yMark, -0.78]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.09, 0.28]} />
                <meshBasicMaterial color="#f1f5f9" />
              </mesh>
            )}
            {s && (
              <mesh position={[offset, yMark, 0.78]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.09, 0.28]} />
                <meshBasicMaterial color="#f1f5f9" />
              </mesh>
            )}
            {w && (
              <mesh position={[-0.78, yMark, offset]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.28, 0.09]} />
                <meshBasicMaterial color="#f1f5f9" />
              </mesh>
            )}
            {e && (
              <mesh position={[0.78, yMark, offset]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.28, 0.09]} />
                <meshBasicMaterial color="#f1f5f9" />
              </mesh>
            )}
          </React.Fragment>
        ))}

      {/* Streetlights */}
      {!isGrand && !isPed && (def.roadTier ?? 2) >= 2 && armCount <= 2 && (
        <group position={[0.82, ySide, -0.82]}>
          <mesh position={[0, 0.46, 0]}>
            <cylinderGeometry args={[0.028, 0.038, 0.92, 6]} />
            <meshStandardMaterial color="#475569" roughness={0.55} metalness={0.55} />
          </mesh>
          <mesh position={[-0.1, 0.92, 0.1]}>
            <boxGeometry args={[0.22, 0.05, 0.16]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#fde047"
              emissiveIntensity={lampGlow}
            />
          </mesh>
        </group>
      )}

      {/* Pedestrian planters */}
      {isPed && (
        <group>
          <mesh castShadow position={[-0.72, 0.18, -0.72]}>
            <boxGeometry args={[0.3, 0.24, 0.3]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.82} />
          </mesh>
          <mesh position={[-0.72, 0.42, -0.72]}>
            <sphereGeometry args={[0.16, 7, 7]} />
            <meshStandardMaterial color="#22c55e" roughness={0.88} />
          </mesh>
          <mesh position={[0.72, 0.56, 0.72]}>
            <cylinderGeometry args={[0.022, 0.03, 0.96, 6]} />
            <meshStandardMaterial color="#334155" metalness={0.5} />
          </mesh>
          <mesh position={[0.72, 1.08, 0.72]}>
            <sphereGeometry args={[0.08, 8, 8]} />
            <meshStandardMaterial color="#fef9c3" emissive="#fde047" emissiveIntensity={lampGlow} />
          </mesh>
        </group>
      )}

      {/* Grand Intersection traffic signals */}
      {isGrand &&
        [
          [-0.82, -0.82],
          [0.82, 0.82],
        ].map(([px, pz], idx) => (
          <group key={idx} position={[px, ySide, pz]}>
            <mesh position={[0, 0.58, 0]}>
              <cylinderGeometry args={[0.035, 0.045, 1.16, 6]} />
              <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.65} />
            </mesh>
            <mesh position={[0, 0.98, 0]}>
              <boxGeometry args={[0.15, 0.34, 0.15]} />
              <meshStandardMaterial color="#0f172a" roughness={0.5} />
            </mesh>
            <mesh position={[0, 1.08, 0.08]}>
              <sphereGeometry args={[0.035, 6, 6]} />
              <meshBasicMaterial color={idx === 0 ? '#ef4444' : '#22c55e'} />
            </mesh>
            <mesh position={[0, 0.98, 0.08]}>
              <sphereGeometry args={[0.035, 6, 6]} />
              <meshBasicMaterial color="#fbbf24" />
            </mesh>
            <mesh position={[0, 0.88, 0.08]}>
              <sphereGeometry args={[0.035, 6, 6]} />
              <meshBasicMaterial color={idx === 0 ? '#22c55e' : '#ef4444'} />
            </mesh>
            <mesh position={[0, 1.22, 0]}>
              <sphereGeometry args={[0.08, 8, 8]} />
              <meshStandardMaterial color="#fef9c3" emissive="#fde047" emissiveIntensity={lampGlow} />
            </mesh>
          </group>
        ))}
    </group>
  );
};
