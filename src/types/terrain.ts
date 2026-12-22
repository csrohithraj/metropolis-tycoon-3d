import { MapId } from './game';

export type WorldLayoutType =
  | 'large_mainland'
  | 'coastal_mainland'
  | 'island_chain'
  | 'central_island'
  | 'archipelago';

export type TerrainBrushMode = 'raise' | 'lower' | 'smooth' | 'flatten' | 'level';

export type NaturalEventKind =
  | 'none'
  | 'heavy_storm'
  | 'flood'
  | 'drought'
  | 'heatwave'
  | 'storm_surge';

export interface WorldGenConfig {
  layout: WorldLayoutType;
  worldSize: 96 | 128 | 160; // Playable span in world units
  seed: number;
  terrainVariation: number; // 0.2 .. 1.6
  islandCount: number; // 1 .. 8 (used for island_chain & archipelago)
  waterCoverage: number; // 0.15 .. 0.78
  elevationScale: number; // 0.5 .. 1.8
  legacyMapId?: MapId; // Keeps exact Stage 1 map presets compatible
}

export interface WaterBody {
  id: string;
  kind: 'ocean' | 'lake' | 'river';
  name: string;
  waterLevel: number;
  centerX: number;
  centerZ: number;
  radius: number;
  flowDirX: number;
  flowDirZ: number;
}

export interface IslandInfo {
  id: string;
  name: string;
  centerX: number;
  centerZ: number;
  areaUnits: number;
  maxElevation: number;
  buildableRatio: number; // 0..1 gentle dry land fraction
}

export interface TerrainCellDelta {
  idx: number;
  prev: number;
  next: number;
}

export interface TerrainEditOp {
  mode: TerrainBrushMode;
  deltas: TerrainCellDelta[];
}

export interface TerrainBrushOptions {
  mode: TerrainBrushMode;
  radius: number; // world units (3..22)
  strength: number; // 0.1..1.0
  targetHeight: number; // used by 'level' brush
}

export interface EnvironmentState {
  temperatureC: number;
  windAngleRad: number;
  windSpeed: number; // 0..2.2 normalized multiplier (1.0 = breeze)
  rainIntensity: number; // 0..1
  snowIntensity: number; // 0..1
  wetness: number; // 0..1 (wet road sheen & soil darkening)
  snowCover: number; // 0..1 (alpine & winter snow blanket)
  cloudCover: number; // 0..1
  runoffLevel: number; // 0..1 surface runoff load
  waterSurgeOffset: number; // meters added to base water level during flood/storm surge
  riverFlowSpeed: number; // 0.4..2.8
  floodedSampleRatio: number; // 0..1 fraction of low-lying land temporarily inundated
  activeEvent: NaturalEventKind;
  eventDaysLeft: number;
  eventLabel: string;
}

export interface SerializableTerrainData {
  config: WorldGenConfig;
  baseWaterLevel: number;
  /** Compact sparse edits: [vertexIndex, height] */
  deltas: Array<[number, number]>;
}
