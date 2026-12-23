import { BuildingTypeId, ZoneType } from './game';

export interface Vec2 {
  x: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type RoadDrawMode = 'straight' | 'curve' | 'angle';

export type RoadCategoryKind =
  | 'street'
  | 'two_lane'
  | 'one_way'
  | 'avenue'
  | 'boulevard'
  | 'highway'
  | 'ramp'
  | 'pedestrian';

export interface RoadProfile {
  typeId: BuildingTypeId;
  kind: RoadCategoryKind;
  name: string;
  defaultLanes: number;
  minLanes: number;
  maxLanes: number;
  laneWidth: number;
  carriagewayWidth: number; // default carriageway width (excluding median)
  medianWidth: number;
  sidewalkWidth: number;
  curbHeight: number;
  roadThickness: number;
  hasCenterDoubleYellow: boolean;
  hasMedianTrees: boolean;
  hasMedianBarrier: boolean;
  hasStreetlights: boolean;
  streetlightSpacing: number;
  isPedestrian: boolean;
  isOneWay: boolean;
  costPerUnit: number;
  upkeepPerUnit: number;
  baseCapacity: number;
  baseSpeed: number;
  asphaltColor: string;
  sidewalkColor: string;
  // Capabilities used by road elevation validation and construction controls.
  supportsElevation?: boolean;
  supportsBridge?: boolean;
  supportsTunnel?: boolean;
  highwayRampDirection?: 'merge' | 'exit';
}

export interface RoadNode {
  id: string;
  x: number;
  z: number;
  y: number;
  elevationOffset: number; // Height offset from the terrain at this junction.
  segmentIds: string[];
  isIntersection: boolean;
  hasTrafficSignal: boolean;
}

export interface RoadSegment {
  id: string;
  type: BuildingTypeId;
  nodeA: string;
  nodeB: string;
  /** Quadratic Bézier control point in XZ; null means straight segment */
  controlPoint: Vec2 | null;
  laneCount: number;
  widthScale: number; // 0.75 .. 1.5
  totalWidth: number;
  carriagewayWidth: number;
  medianWidth: number;
  sidewalkWidth: number;
  length: number;
  /** Cached sampled centerline points in world space (terrain-following) */
  samples: Vec3[];
  /** Unit forward tangents in XZ for each sample */
  tangents: Vec2[];
  /** Cumulative arc length at each sample */
  arcLengths: number[];
  isBridge: boolean;
  elevationHeight: number; // Positive = elevated span; negative = tunnel depth.
  terrainHeights: number[]; // Ground samples used to place bridge and viaduct supports.
  elevationStart: number;
  elevationEnd: number;
  builtDay: number;
  builtAt: number;
}

export interface RoadNetwork {
  nodes: Record<string, RoadNode>;
  segments: Record<string, RoadSegment>;
}

export type FootprintShape =
  | 'rect'
  | 'l_shape'
  | 'courtyard'
  | 'stepped'
  | 'tower_podium'
  | 'octagonal'
  | 'oval'
  | 'industrial_hall';

export type FacadeStyle =
  | 'stucco'
  | 'siding'
  | 'brick'
  | 'modern_panel'
  | 'glass_curtain'
  | 'glass_dark'
  | 'concrete_industrial'
  | 'stone_civic'
  | 'retail_glass'
  | 'landscape';

export interface BuildingFootprintSpec {
  typeId: BuildingTypeId;
  width: number; // local X width (parallel to road frontage)
  depth: number; // local Z depth (perpendicular to road frontage)
  height: number; // base height at Lv1
  shape: FootprintShape;
  facadeStyle: FacadeStyle;
  frontSetback: number; // visual setback from curb inside lot
  sideSetback: number;
  foundationExtraDepth: number;
  minPlotWidth: number;
  minPlotDepth: number;
  hasDriveway?: boolean;
  hasBalconies?: boolean;
  hasRooftopMechanical?: boolean;
  hasAwning?: boolean;
  hasHelipad?: boolean;
  hasLandscaping?: boolean;
}

export interface PlacedBuilding {
  id: string;
  type: BuildingTypeId;
  /** World-space center coordinate */
  x: number;
  z: number;
  /** Foundation deck Y elevation (matches max terrain under footprint so never floats) */
  y: number;
  /** Radians around Y axis; local +Z faces toward the street */
  angle: number;
  width: number;
  depth: number;
  footprintShape: FootprintShape;
  variant: number; // 0..3 deterministic architectural variation
  level: 1 | 2 | 3;
  builtDay: number;
  builtAt: number;
  zonedOrigin?: ZoneType;
  connectedRoadId?: string | null;
  plotId?: string | null;
  isBridge?: boolean;
  /** Legacy origin grid cell if migrated from v1/v2 */
  legacyGx?: number;
  legacyGz?: number;
}

export interface UrbanPlot {
  id: string;
  roadSegmentId: string;
  side: -1 | 1; // -1 = left of segment tangent, 1 = right
  tAlongRoad: number; // 0..1 parametric position along curve
  x: number;
  z: number;
  y: number;
  angle: number; // local +Z faces toward street
  width: number; // frontage width along road
  depth: number; // plot depth back from sidewalk
  zone: ZoneType;
  buildingId: string | null;
}

export interface SnapResult {
  point: Vec2;
  kind: 'none' | 'node' | 'segment' | 'angle' | 'grid';
  nodeId?: string;
  segmentId?: string;
  segmentT?: number;
  angleRad?: number;
}

export interface RoadValidationResult {
  valid: boolean;
  reason?: string;
  warning?: string;
  cost: number;
  length: number;
  maxSlope: number;
  isBridge: boolean;
  splitSegmentIds: string[];
}

export interface BuildingValidationResult {
  valid: boolean;
  reason?: string;
  warning?: string;
  foundationY: number;
  minGroundY: number;
  maxGroundY: number;
  slopeDelta: number;
  connectedRoadId: string | null;
  suggestedAngle: number;
}

export interface ConstructionToolOptions {
  roadDrawMode: RoadDrawMode;
  roadWidthScale: number; // 0.75 .. 1.5
  roadLaneOverride: number | null; // null = profile default
  roadElevation: number; // Positive = elevated span; negative = tunnel depth.
  snapToAngles: boolean;
  snapToGrid: boolean;
  snapToRoadFrontage: boolean;
  showPlots: boolean;
}
