import {
  ConstructionToolOptions,
  PlacedBuilding,
  RoadNetwork,
  UrbanPlot,
  Vec2,
} from './construction';
import {
  EnvironmentState,
  SerializableTerrainData,
  TerrainBrushOptions,
  TerrainEditOp,
  WorldGenConfig,
} from './terrain';

export type BuildingCategory =
  | 'roads'
  | 'zoning'
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'services'
  | 'utilities'
  | 'transport'
  | 'landscaping';

export type BuildingTypeId =
  // === ROADS ===
  | 'road_small'
  | 'road_straight'
  | 'road_avenue'
  | 'road_boulevard'
  | 'road_oneway'
  | 'road_highway'
  | 'road_pedestrian'
  | 'road_intersection'
  | 'road_onramp'
  | 'road_offramp'
  // === RESIDENTIAL (Ploppable & Zoned growth) ===
  | 'house_small'
  | 'suburban_home'
  | 'res_medium'
  | 'apartment_complex'
  | 'apartment_large'
  | 'luxury_tower'
  // === COMMERCIAL ===
  | 'shop_small'
  | 'restaurant'
  | 'commercial_block'
  | 'shopping_mall'
  | 'mixed_use'
  | 'office_block'
  | 'office_tower'
  | 'corporate_skyscraper'
  // === INDUSTRIAL ===
  | 'warehouse'
  | 'factory_small'
  | 'logistics_hub'
  | 'industrial_plant'
  // === CIVIC SERVICES ===
  | 'clinic'
  | 'hospital'
  | 'school'
  | 'university'
  | 'police_station'
  | 'fire_station'
  | 'city_hall'
  | 'library'
  | 'museum'
  | 'stadium'
  // === UTILITIES ===
  | 'wind_turbine'
  | 'solar_farm'
  | 'power_plant'
  | 'water_tower'
  | 'water_pump'
  | 'recycling_center'
  // === PUBLIC TRANSPORT ===
  | 'bus_stop'
  | 'bus_depot'
  | 'metro_station'
  | 'rail_station'
  | 'rail_track'
  // === LANDSCAPING & LANDMARKS ===
  | 'trees'
  | 'park'
  | 'playground'
  | 'sports_field'
  | 'street_decor'
  | 'waterfront_plaza'
  | 'landmark_tower';

export type ZoneType =
  | 'none'
  | 'res_low'
  | 'res_med'
  | 'res_high'
  | 'com_low'
  | 'com_high'
  | 'office'
  | 'mixed_use'
  | 'ind_light'
  | 'ind_heavy'
  | 'ind_logistics';

export type MapId = 'harbor_bay' | 'twin_rivers' | 'highland_mesa';
export type GameMode = 'career' | 'sandbox' | 'scenario';
export type ToolMode = 'select' | 'build' | 'bulldoze' | 'zone' | 'district' | 'road_drag' | 'terrain';
export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
export type ScreenMode = 'menu' | 'playing';
export type SimulationSpeed = 0 | 1 | 2 | 4;
export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog';
export type SeasonKind = 'spring' | 'summer' | 'autumn' | 'winter';
export type CameraPreset = 'aerial' | 'district' | 'street' | 'cinematic' | 'focus' | 'follow';

export type OverlayMode =
  | 'none'
  | 'traffic'
  | 'land_value'
  | 'happiness'
  | 'electricity'
  | 'water'
  | 'pollution'
  | 'services'
  | 'zoning'
  | 'districts'
  | 'transport';

export type ManagementTab =
  | 'economy'
  | 'population'
  | 'utilities'
  | 'transport'
  | 'districts'
  | 'missions'
  | 'research';

export interface BuildingDefinition {
  id: BuildingTypeId;
  name: string;
  shortName: string;
  category: BuildingCategory;
  description: string;
  cost: number;
  upkeep: number; // Per simulation day (tick)
  housing: number; // Residential capacity (at Lv1)
  jobs: number; // Jobs (at Lv1)
  taxIncome: number; // Base daily revenue / per-resident tax
  happinessBonus: number; // Positive = boost, Negative = pollution/nuisance
  effectRadius: number; // Grid radius for service/pollution influence
  unlockStage: number; // 1..6
  requiresRoad: boolean;
  color: string;
  heightHint: number;
  // Enhanced systems
  powerProduction?: number; // MW
  powerDemand?: number; // MW
  waterProduction?: number; // m3
  waterDemand?: number; // m3
  wasteProduction?: number; // tons/day
  wasteCapacity?: number; // tons/day
  pollution?: number; // 0..100 raw emission
  landValueBoost?: number; // +$/score in radius
  transitBonus?: number; // traffic reduction radius power
  educationBoost?: number;
  healthcareBoost?: number;
  safetyBoost?: number;
  tourismValue?: number;
  roadTier?: 1 | 2 | 3 | 4 | 5; // pedestrian=1, small=1, 2L=2, 4L=3, 6L=4, highway=5
  roadCapacity?: number;
  roadSpeed?: number; // multiplier 0.6..2.2
  isRoad?: boolean;
  isRail?: boolean;
  isOneWay?: boolean;
  isBridgeCapable?: boolean;
  isDecor?: boolean;
  isZoneGrowable?: boolean;
  maxLevel?: 1 | 2 | 3;
  researchRequired?: string;
  serviceType?:
    | 'park'
    | 'clinic'
    | 'hospital'
    | 'school'
    | 'university'
    | 'police'
    | 'fire'
    | 'city_hall'
    | 'culture'
    | 'stadium'
    | 'landmark'
    | 'decor'
    | 'utility_power'
    | 'utility_water'
    | 'utility_waste'
    | 'transit_bus'
    | 'transit_metro'
    | 'transit_rail';
  refundRate?: number;
}

export interface PlacedEntity {
  id: string;
  type: BuildingTypeId;
  gx: number;
  gz: number;
  rotation: 0 | 1 | 2 | 3;
  variant: number; // 0..3 deterministic visual variation
  level: 1 | 2 | 3; // Architectural development level
  builtDay: number;
  builtAt: number; // Timestamp for pop-in/upgrade animation
  zonedOrigin?: ZoneType;
  isBridge?: boolean;
}

export interface ZoneCell {
  gx: number;
  gz: number;
  zone: ZoneType;
}

export interface DistrictPolicies {
  taxDelta: number; // -4..+4 percentage modifier
  ecoFriendly: boolean;
  freeTransit: boolean;
  highDensityAllowed: boolean;
  tourismFocus: boolean;
}

export interface District {
  id: string;
  name: string;
  color: string;
  cells: string[]; // "gx,gz"
  policies: DistrictPolicies;
}

export interface Loan {
  id: string;
  label: string;
  principal: number;
  remaining: number;
  dailyPayment: number;
  interestRate: number; // annual %
  daysLeft: number;
}

export interface TaxRates {
  residential: number; // 5..20%
  commercial: number;
  industrial: number;
  office: number;
}

export interface ServiceBudgets {
  utilities: number; // 50..150%
  healthcare: number;
  education: number;
  safety: number;
  transport: number;
}

export interface EconomyBreakdown {
  residentialTax: number;
  commercialIncome: number;
  industrialIncome: number;
  officeIncome: number;
  tourismIncome: number;
  totalIncome: number;
  buildingUpkeep: number;
  roadMaintenance: number;
  utilityExpenses: number;
  serviceExpenses: number;
  transportExpenses: number;
  loanPayments: number;
  maintenanceCost: number;
  netIncome: number;
  taxEfficiency: number;
}

export interface DemandState {
  residential: number; // -100..100
  commercial: number;
  industrial: number;
  office: number;
  reasons: {
    residential: string;
    commercial: string;
    industrial: string;
    office: string;
  };
}

export interface UtilityMetrics {
  powerProduced: number;
  powerDemand: number;
  powerRatio: number; // 0..2
  renewableShare: number; // 0..100
  waterProduced: number;
  waterDemand: number;
  waterRatio: number; // 0..2
  wasteProduced: number;
  wasteCapacity: number;
  wasteRatio: number; // 0..2
  blackout: boolean;
  waterShortage: boolean;
  wasteOverflow: boolean;
}

export interface TrafficMetrics {
  avgFlow: number; // 0..100 (100 = free flowing)
  congestedRoads: number;
  transitCoverage: number; // 0..100
  activeVehicles: number;
  busRoutes: number;
  metroStations: number;
  railStations: number;
  roadCongestion: Record<string, number>; // Road segment ID -> 0..1
}

export interface PopulationGroups {
  children: number;
  students: number;
  workers: number;
  seniors: number;
  educatedRatio: number; // 0..100
  avgHouseholdIncome: number;
  birthsToday: number;
  netMigrationToday: number;
}

export interface CityMetrics {
  population: number;
  housingCapacity: number;
  jobs: number;
  employed: number;
  employmentRate: number;
  happiness: number;
  health: number;
  education: number;
  safety: number;
  avgLandValue: number;
  roadConnectedRatio: number;
  pollutionImpact: number;
  serviceCoverage: number;
  totalBuildings: number;
  totalRoads: number;
  cityValue: number;
  economy: EconomyBreakdown;
  demand: DemandState;
  utilities: UtilityMetrics;
  traffic: TrafficMetrics;
  groups: PopulationGroups;
}

export interface StageRequirement {
  id: string;
  label: string;
  current: number;
  target: number;
  met: boolean;
  format?: 'number' | 'currency' | 'percent';
}

export interface StageDefinition {
  stage: number; // 1..6
  name: string;
  subtitle: string;
  minPopulation: number;
  minBuildings: number;
  minHappiness: number;
  minCashEarned: number;
  minCashBalance: number;
  bonusGrant: number;
  unlockSummary: string;
}

export interface StageProgressInfo {
  currentStage: StageDefinition;
  nextStage: StageDefinition | null;
  progressPercent: number;
  requirements: StageRequirement[];
  isMaxStage: boolean;
}

export interface MissionDefinition {
  id: string;
  category: 'tutorial' | 'career' | 'economy' | 'transport' | 'environment' | 'creative';
  title: string;
  description: string;
  target: number;
  rewardCash: number;
  unlockNote?: string;
}

export interface MissionStatus {
  id: string;
  current: number;
  target: number;
  completed: boolean;
  claimed: boolean;
}

export interface ResearchNode {
  id: string;
  name: string;
  category: 'energy' | 'transit' | 'civic' | 'economy';
  description: string;
  cost: number;
  minStage: number;
  effectLabel: string;
  requires?: string;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  difficulty: 'Easy' | 'Balanced' | 'Challenging';
  waterCoverage: string;
  seed: number;
  accentColor: string;
  description: string;
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  subtitle: string;
  mapId: MapId;
  difficulty: 'Normal' | 'Hard' | 'Expert';
  startingMoney: number;
  startingStage: number;
  description: string;
  goals: Array<{
    id: string;
    label: string;
    metric: 'population' | 'happiness' | 'trafficFlow' | 'money' | 'renewableShare' | 'netIncome';
    target: number;
  }>;
}

export interface SandboxOptions {
  startingMoney: number;
  unlimitedMoney: boolean;
  unlockAllBuildings: boolean;
  unlockAllSectors: boolean;
}

export interface GameSettings {
  soundEnabled: boolean;
  soundVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  autoDayNight: boolean;
  timeOfDay: number;
  autoWeather: boolean;
  autoEvents?: boolean;
  weather: WeatherKind;
  season: SeasonKind;
  showGrid: boolean;
  quality: QualityLevel;
  autoSave: boolean;
}

export interface NotificationItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'milestone';
  title: string;
  message: string;
  createdAt: number;
}

export interface CityHistoryPoint {
  day: number;
  money: number;
  population: number;
  happiness: number;
  netIncome: number;
  trafficFlow: number;
  landValue: number;
}

export interface GameState {
  screen: ScreenMode;
  mode: GameMode;
  mapId: MapId;
  scenarioId: string | null;
  scenarioCompleted: boolean;
  sandboxOptions: SandboxOptions;
  cityName: string;
  day: number;
  month: number;
  year: number;
  tickProgress: number;
  money: number;
  peakMoney: number;
  totalRevenue: number;
  totalExpenses: number;
  population: number;
  currentStage: number; // 1..6
  unlockedStages: number[];
  unlockedSectors: number[]; // indices 0..8 (3x3 expansion grid of 16x16 tiles)
  entities: PlacedEntity[];
  zones: Record<string, ZoneType>; // "gx,gz" -> ZoneType
  // Stage 1 Freeform Construction State
  roadNetwork: RoadNetwork;
  buildings: PlacedBuilding[];
  plots: UrbanPlot[];
  // Stage 2 Terrain, Water, Islands & Environment State
  worldConfig: WorldGenConfig;
  terrainVersion: number;
  terrainBrush: TerrainBrushOptions;
  terrainUndoStack: TerrainEditOp[];
  terrainRedoStack: TerrainEditOp[];
  environment: EnvironmentState;
  districts: District[];
  activeDistrictId: string | null;
  loans: Loan[];
  taxes: TaxRates;
  budgets: ServiceBudgets;
  unlockedResearch: string[];
  completedMissions: string[];
  tutorialDismissed: boolean;
  tutorialStep: number;
  metrics: CityMetrics;
  history: CityHistoryPoint[];
  // UI / interactive state
  toolMode: ToolMode;
  selectedBuildType: BuildingTypeId | null;
  selectedZoneType: ZoneType;
  buildRotation: 0 | 1 | 2 | 3;
  buildingAngle: number; // Smooth rotation in radians (local +Z faces street)
  selectedEntityId: string | null;
  selectedRoadSegmentId: string | null;
  hoveredCell: { gx: number; gz: number } | null;
  dragStartCell: { gx: number; gz: number } | null;
  roadDrawStart: Vec2 | null;
  roadDrawControl: Vec2 | null;
  hoveredWorldPoint: Vec2 | null;
  hoveredPlotId: string | null;
  constructionOptions: ConstructionToolOptions;
  overlayMode: OverlayMode;
  cameraPreset: CameraPreset;
  cameraPresetTrigger: number;
  followVehicleId: number | null;
  speed: SimulationSpeed;
  lastSavedAt: number | null;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  activeSlot: number;
  cameraResetTrigger: number;
  pausedMenuOpen: boolean;
  settingsOpen: boolean;
  helpOpen: boolean;
  creditsOpen: boolean;
  newGameModalOpen: boolean;
  managementOpen: boolean;
  managementTab: ManagementTab;
  milestonesOpen: boolean;
  settings: GameSettings;
  notifications: NotificationItem[];
  debtDays: number;
  hasSave: boolean;
}

export interface SaveDataV1 {
  version: 1;
  savedAt: number;
  cityName: string;
  day: number;
  money: number;
  peakMoney: number;
  totalRevenue: number;
  totalExpenses: number;
  population: number;
  currentStage: number;
  unlockedStages: number[];
  debtDays: number;
  entities: Array<{
    id: string;
    type: BuildingTypeId;
    gx: number;
    gz: number;
    rotation: 0 | 1 | 2 | 3;
    variant: number;
    builtDay: number;
    builtAt: number;
  }>;
  history: Array<{
    day: number;
    money: number;
    population: number;
    happiness: number;
    netIncome: number;
  }>;
  settings: Partial<GameSettings>;
}

export interface SaveDataV2 {
  version: 2;
  savedAt: number;
  mode: GameMode;
  mapId: MapId;
  scenarioId: string | null;
  scenarioCompleted: boolean;
  sandboxOptions: SandboxOptions;
  cityName: string;
  day: number;
  month: number;
  year: number;
  money: number;
  peakMoney: number;
  totalRevenue: number;
  totalExpenses: number;
  population: number;
  currentStage: number;
  unlockedStages: number[];
  unlockedSectors: number[];
  debtDays: number;
  entities: PlacedEntity[];
  zones: Record<string, ZoneType>;
  districts: District[];
  loans: Loan[];
  taxes: TaxRates;
  budgets: ServiceBudgets;
  unlockedResearch: string[];
  completedMissions: string[];
  tutorialDismissed: boolean;
  tutorialStep: number;
  history: CityHistoryPoint[];
  settings: GameSettings;
}

export interface SaveDataV3 {
  version: 3;
  savedAt: number;
  mode: GameMode;
  mapId: MapId;
  scenarioId: string | null;
  scenarioCompleted: boolean;
  sandboxOptions: SandboxOptions;
  cityName: string;
  day: number;
  month: number;
  year: number;
  money: number;
  peakMoney: number;
  totalRevenue: number;
  totalExpenses: number;
  population: number;
  currentStage: number;
  unlockedStages: number[];
  unlockedSectors: number[];
  debtDays: number;
  roadNetwork: RoadNetwork;
  buildings: PlacedBuilding[];
  plots: UrbanPlot[];
  districts: District[];
  loans: Loan[];
  taxes: TaxRates;
  budgets: ServiceBudgets;
  unlockedResearch: string[];
  completedMissions: string[];
  tutorialDismissed: boolean;
  tutorialStep: number;
  history: CityHistoryPoint[];
  settings: GameSettings;
}

export interface SaveDataV4 extends Omit<SaveDataV3, 'version'> {
  version: 4;
  terrain: SerializableTerrainData;
  environment: EnvironmentState;
}

export interface SaveSlotSummary {
  slot: number;
  exists: boolean;
  cityName?: string;
  day?: number;
  population?: number;
  money?: number;
  stage?: number;
  mode?: GameMode;
  mapId?: MapId;
  savedAt?: number;
  version?: number;
}
