export const GRID_SIZE = 24; // 24 x 24 = 576 buildable tiles
export const TILE_SIZE = 2; // World units per grid tile (total 48x48 build area)
export const WORLD_HALF = (GRID_SIZE * TILE_SIZE) / 2; // 24

export const STARTING_BALANCE = 50000;
export const SIMULATION_TICK_MS = 5000; // 1 in-game day every 5 seconds at 1x speed
export const AUTO_SAVE_INTERVAL_MS = 25000; // Autosave every 25s during play
export const MAX_HISTORY_POINTS = 30;
export const DEBT_LIMIT = -5000;
export const DEFAULT_REFUND_RATE = 0.5;

export const SAVE_STORAGE_KEY = 'metropolis_tycoon_3d_save_v1';
export const SAVE_VERSION = 1 as const;

export const CATEGORY_LABELS = {
  residential: 'Residential',
  commercial: 'Commercial',
  industrial: 'Industrial',
  roads: 'Roads',
  infrastructure: 'Infrastructure',
} as const;
