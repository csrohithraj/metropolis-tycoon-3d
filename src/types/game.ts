export type BuildingCategory =
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'roads'
  | 'infrastructure';

export type BuildingTypeId =
  // Residential
  | 'house_small'
  | 'res_medium'
  | 'apartment_large'
  // Commercial
  | 'shop_small'
  | 'commercial_block'
  | 'office_tower'
  // Industrial
  | 'factory_small'
  | 'warehouse'
  | 'industrial_plant'
  // Roads
  | 'road_straight'
  | 'road_intersection'
  // Infrastructure & Decor
  | 'park'
  | 'trees'
  | 'street_decor'
  | 'clinic'
  | 'fire_station'
  | 'landmark_tower';

export type ToolMode = 'select' | 'build' | 'bulldoze';

export type QualityLevel = 'low' | 'medium' | 'high';

export type ScreenMode = 'menu' | 'playing';

export type SimulationSpeed = 0 | 1 | 2 | 4;

export interface BuildingDefinition {
  id: BuildingTypeId;
  name: string;
  shortName: string;
  category: BuildingCategory;
  description: string;
  cost: number;
  upkeep: number; // Per simulation day (tick)
  housing: number; // Residential capacity
  jobs: number; // Commercial / Industrial / Service jobs
  taxIncome: number; // Base income per resident (for Res) or base revenue (for Com/Ind/Landmark)
  happinessBonus: number; // Positive = boost, Negative = pollution/nuisance
  effectRadius: number; // Grid radius for happiness / pollution / service influence
  unlockStage: number; // 1..5
  requiresRoad: boolean; // Whether optimal operation needs adjacent road
  color: string; // Accent swatch color for UI
  heightHint: number; // Approximate visual height for preview
  allowOnRoad?: boolean;
  isRoad?: boolean;
  isDecor?: boolean;
  serviceType?: 'park' | 'clinic' | 'fire' | 'landmark' | 'decor';
  refundRate?: number; // Default 0.5 on demolish
}

export interface PlacedEntity {
  id: string;
  type: BuildingTypeId;
  gx: number; // Grid X coordinate (0 .. GRID_SIZE - 1)
  gz: number; // Grid Z coordinate (0 .. GRID_SIZE - 1)
  rotation: 0 | 1 | 2 | 3; // Quarter turns (0, 90, 180, 270 deg)
  variant: number; // Deterministic visual variation seed (0..3)
  builtDay: number;
  builtAt: number; // timestamp for construction animation
}

export interface EconomyBreakdown {
  residentialTax: number;
  commercialIncome: number;
  industrialIncome: number;
  landmarkIncome: number;
  totalIncome: number;
  maintenanceCost: number;
  netIncome: number;
  taxEfficiency: number; // 0.5 .. 1.25 modifier from happiness & road connectivity
}

export interface CityMetrics {
  population: number;
  housingCapacity: number;
  jobs: number;
  employed: number;
  employmentRate: number; // 0..100
  happiness: number; // 0..100
  roadConnectedRatio: number; // 0..100
  pollutionImpact: number;
  serviceCoverage: number; // 0..100
  totalBuildings: number;
  totalRoads: number;
  cityValue: number;
  economy: EconomyBreakdown;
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
  stage: number; // 1..5
  name: string;
  subtitle: string;
  minPopulation: number;
  minBuildings: number;
  minHappiness: number;
  minCashEarned: number; // Total cumulative money OR current balance threshold
  minCashBalance: number;
  bonusGrant: number; // Cash milestone reward on unlock
  unlockSummary: string;
}

export interface StageProgressInfo {
  currentStage: StageDefinition;
  nextStage: StageDefinition | null;
  progressPercent: number;
  requirements: StageRequirement[];
  isMaxStage: boolean;
}

export interface GameSettings {
  soundEnabled: boolean;
  soundVolume: number; // 0..1
  autoDayNight: boolean;
  timeOfDay: number; // 0..24 hours (12 = noon, 22 = night)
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
}

export interface GameState {
  screen: ScreenMode;
  day: number;
  tickProgress: number; // 0..1 within current simulation day (purely visual/loop)
  money: number;
  peakMoney: number;
  totalRevenue: number;
  totalExpenses: number;
  population: number;
  currentStage: number; // 1..5
  unlockedStages: number[];
  entities: PlacedEntity[];
  metrics: CityMetrics;
  history: CityHistoryPoint[];
  // UI / interactive state (not all persisted)
  toolMode: ToolMode;
  selectedBuildType: BuildingTypeId | null;
  buildRotation: 0 | 1 | 2 | 3;
  selectedEntityId: string | null;
  hoveredCell: { gx: number; gz: number } | null;
  speed: SimulationSpeed;
  lastSavedAt: number | null;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  cameraResetTrigger: number;
  pausedMenuOpen: boolean;
  settingsOpen: boolean;
  helpOpen: boolean;
  milestonesOpen: boolean;
  settings: GameSettings;
  notifications: NotificationItem[];
  debtDays: number;
  hasSave: boolean;
  cityName: string;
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
  entities: PlacedEntity[];
  history: CityHistoryPoint[];
  settings: GameSettings;
}
