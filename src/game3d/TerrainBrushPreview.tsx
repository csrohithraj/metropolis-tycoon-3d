import React from 'react';
import * as THREE from 'three';
import { Vec2 } from '../types/construction';
import { TerrainBrushOptions } from '../types/terrain';
import { TerrainField, sampleFieldHeight } from '../terrain/heightfield';

interface TerrainBrushPreviewProps {
  visible: boolean;
  point: Vec2 | null;
  brush: TerrainBrushOptions;
  field: TerrainField;
}

const BRUSH_COLORS: Record<TerrainBrushOptions['mode'], string> = {
  raise: '#4ade80',
  lower: '#f87171',
  smooth: '#38bdf8',
  flatten: '#fbbf24',
  level: '#a78bfa',
};

export const TerrainBrushPreview: React.FC<TerrainBrushPreviewProps> = ({
  visible,
  point,
  brush,
  field,
}) => {
  if (!visible || !point) return null;
  const groundY = sampleFieldHeight(point.x, point.z, field);
  const color = BRUSH_COLORS[brush.mode];

  return (
    <group position={[point.x, groundY + 0.16, point.z]}>
      {/* Outer brush falloff ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[brush.radius - 0.32, brush.radius, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.88} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* Inner core strength disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[brush.radius * 0.48, 32]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.14 + brush.strength * 0.16}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {/* Target height indicator ring for Level brush */}
      {brush.mode === 'level' && (
        <mesh position={[0, brush.targetHeight - groundY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[brush.radius * 0.72, brush.radius * 0.78, 36]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.75} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
