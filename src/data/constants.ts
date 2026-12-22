export const GRID_SIZE = 48; // Expanded 48x48 = 2,304 buildable tiles (4x area of v1!)
export const SECTOR_GRID_COUNT = 3; // 3 x 3 = 9 expansion sectors
export const SECTOR_SIZE = GRID_SIZE / SECTOR_GRID_COUNT; // 16 x 16 tiles per sector
export const TILE_SIZE = 2; // World units per grid tile (96x96 playable terrain)
export const WORLD_HALF = (GRID_SIZE * TILE_SIZE) / 2; // 48

export const STARTING_BALANCE = 65000;
export const SIMULATION_TICK_MS = 4500; // 1 in-game day every 4.5s at 1x speed
export const AUTO_SAVE_INTERVAL_MS = 25000;
export const MAX_HISTORY_POINTS = 48;
export const DEBT_LIMIT = -15000;
export const DEFAULT_REFUND_RATE = 0.5;

export const SECTOR_PRICES = [
  55000, // 0 NW
  40000, // 1 N
  60000, // 2 NE
  35000, // 3 W
  0,     // 4 CENTER (starting sector)
  35000, // 5 E
  50000, // 6 SW
  30000, // 7 S (highway connection)
  55000, // 8 SE
];

export const SECTOR_NAMES = [
  'Northridge Hills',
  'Northern Plains',
  'Eastview Bluff',
  'Westbrook Valley',
  'Central Harbor',
  'Sunrise Terrace',
  'Southbay Point',
  'Highway Approach',
  'Beacon Coast',
];

export const SAVE_STORAGE_KEY_V1 = 'metropolis_tycoon_3d_save_v1';
export const SAVE_STORAGE_KEY_PREFIX_V2 = 'metropolis_tycoon_3d_save_v2_slot_';
export const SAVE_STORAGE_KEY_PREFIX_V3 = 'metropolis_tycoon_3d_save_v3_slot_';
export const SAVE_STORAGE_KEY_PREFIX = 'metropolis_tycoon_3d_save_v4_slot_';
export const SAVE_VERSION = 4 as const;
export const NUM_SAVE_SLOTS = 3;

export const DISTRICT_COLORS = [
  '#38bdf8',
  '#4ade80',
  '#fbbf24',
  '#f472b6',
  '#a78bfa',
  '#fb923c',
  '#2dd4bf',
  '#f87171',
];

export const CATEGORY_LABELS = {
  roads: 'Roads',
  zoning: 'Zoning',
  residential: 'Residential',
  commercial: 'Commercial',
  industrial: 'Industrial',
  services: 'Services',
  utilities: 'Utilities',
  transport: 'Transport',
  landscaping: 'Parks & Decor',
} as const;

export const ZONE_META = {
  none: { label: 'De-zone', color: '#94a3b8', desc: 'Remove zone designation' },
  res_low: { label: 'Res. Low', color: '#4ade80', desc: 'Detached houses & suburban homes' },
  res_med: { label: 'Res. Med', color: '#22c55e', desc: 'Townhouses & mid-rise apartments' },
  res_high: { label: 'Res. High', color: '#15803d', desc: 'High-rise & luxury apartment towers' },
  com_low: { label: 'Com. Low', color: '#38bdf8', desc: 'Corner shops & restaurants' },
  com_high: { label: 'Com. High', color: '#0284c7', desc: 'Commercial blocks & shopping malls' },
  office: { label: 'Office', color: '#6366f1', desc: 'Office blocks & glass skyscrapers' },
  mixed_use: { label: 'Mixed Use', color: '#2dd4bf', desc: 'Retail ground floor + residences above' },
  ind_light: { label: 'Ind. Light', color: '#fbbf24', desc: 'Workshops & clean factories' },
  ind_heavy: { label: 'Ind. Heavy', color: '#ea580c', desc: 'Heavy manufacturing plants' },
  ind_logistics: { label: 'Logistics', color: '#f97316', desc: 'Warehouses & distribution hubs' },
} as const;

export const ZONE_COST: Record<string, number> = {
  none: 0,
  res_low: 60,
  res_med: 120,
  res_high: 220,
  com_low: 90,
  com_high: 180,
  office: 260,
  mixed_use: 210,
  ind_light: 100,
  ind_heavy: 175,
  ind_logistics: 140,
};
