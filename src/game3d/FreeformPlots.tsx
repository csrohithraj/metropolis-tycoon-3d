import React from 'react';
import { ZONE_META } from '../data/constants';
import { OverlayMode, ToolMode } from '../types/game';
import { UrbanPlot } from '../types/construction';

interface FreeformPlotsProps {
  plots: UrbanPlot[];
  toolMode: ToolMode;
  overlayMode: OverlayMode;
  hoveredPlotId: string | null;
  showPlots: boolean;
}

export const FreeformPlots: React.FC<FreeformPlotsProps> = ({
  plots,
  toolMode,
  overlayMode,
  hoveredPlotId,
  showPlots,
}) => {
  const showAll = toolMode === 'zone' || overlayMode === 'zoning' || showPlots;

  return (
    <group>
      {plots.map((plot) => {
        const isHovered = plot.id === hoveredPlotId;
        const isZonedEmpty = plot.zone !== 'none' && !plot.buildingId;

        if (!showAll && !isZonedEmpty && !isHovered) return null;
        if (plot.buildingId && overlayMode !== 'zoning' && !isHovered) return null;

        const meta = ZONE_META[plot.zone];
        const fill =
          plot.zone !== 'none'
            ? meta.color
            : isHovered
              ? '#38bdf8'
              : '#e2e8f0';
        const opacity =
          isHovered
            ? 0.58
            : plot.zone !== 'none'
              ? plot.buildingId
                ? 0.28
                : 0.48
              : 0.14;

        return (
          <group
            key={plot.id}
            position={[plot.x, plot.y + 0.045, plot.z]}
            rotation={[0, plot.angle, 0]}
          >
            {/* Street-aligned Plot Pad */}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[plot.width - 0.1, plot.depth - 0.1]} />
              <meshBasicMaterial
                color={fill}
                transparent
                opacity={opacity}
                depthWrite={false}
              />
            </mesh>
            {/* Subtle Frontage Line Facing the Road */}
            <mesh position={[0, 0.01, plot.depth * 0.5 - 0.09]}>
              <boxGeometry args={[plot.width - 0.14, 0.02, 0.06]} />
              <meshBasicMaterial
                color={plot.zone !== 'none' ? meta.color : isHovered ? '#38bdf8' : '#94a3b8'}
                transparent
                opacity={isHovered ? 0.95 : 0.65}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};
