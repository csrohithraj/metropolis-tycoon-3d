import { StageDefinition } from '../types/game';

export const STAGES: StageDefinition[] = [
  {
    stage: 1,
    name: 'Small Settlement',
    subtitle: 'Plan your starter roads and neighborhood.',
    minPopulation: 0,
    minBuildings: 0,
    minHappiness: 0,
    minCashEarned: 0,
    minCashBalance: 0,
    bonusGrant: 0,
    unlockSummary: 'Roads, Small Houses, Shops, Small Factories, Parks & Trees',
  },
  {
    stage: 2,
    name: 'Growing Town',
    subtitle: 'Expand housing density and commerce.',
    minPopulation: 40,
    minBuildings: 6,
    minHappiness: 52,
    minCashEarned: 0,
    minCashBalance: 0,
    bonusGrant: 5000,
    unlockSummary: 'Townhouses, Commercial Blocks, Warehouses & Fountain Plazas',
  },
  {
    stage: 3,
    name: 'Developed Town',
    subtitle: 'Invest in health, safety, and industry.',
    minPopulation: 120,
    minBuildings: 14,
    minHappiness: 60,
    minCashEarned: 2000,
    minCashBalance: 0,
    bonusGrant: 10000,
    unlockSummary: 'Health Clinics, Fire Stations & Industrial Complexes',
  },
  {
    stage: 4,
    name: 'Modern City',
    subtitle: 'Rise skyward with towers and offices.',
    minPopulation: 260,
    minBuildings: 24,
    minHappiness: 66,
    minCashEarned: 8000,
    minCashBalance: 0,
    bonusGrant: 20000,
    unlockSummary: 'Large Apartment Towers & Corporate Office Towers',
  },
  {
    stage: 5,
    name: 'Metropolis',
    subtitle: 'Build an iconic skyline for the ages.',
    minPopulation: 500,
    minBuildings: 36,
    minHappiness: 72,
    minCashEarned: 25000,
    minCashBalance: 0,
    bonusGrant: 40000,
    unlockSummary: 'Metropolis Spire Civic Landmark & Master Mayor Status',
  },
];

export function getStageDefinition(stage: number): StageDefinition {
  return STAGES[Math.max(0, Math.min(STAGES.length - 1, stage - 1))];
}
