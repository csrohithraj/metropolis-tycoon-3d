import { MissionDefinition } from '../types/game';

export const MISSIONS: MissionDefinition[] = [
  // Tutorial / Early
  {
    id: 'tut_roads',
    category: 'tutorial',
    title: 'First Road Network',
    description: 'Lay at least 6 connected road tiles to anchor your starter neighborhood.',
    target: 6,
    rewardCash: 2500,
  },
  {
    id: 'tut_homes',
    category: 'tutorial',
    title: 'Welcome New Residents',
    description: 'Zone residential lots or place houses to reach 35 residents.',
    target: 35,
    rewardCash: 4000,
  },
  {
    id: 'tut_utilities',
    category: 'tutorial',
    title: 'Power & Water Online',
    description: 'Provide both electricity and clean water so your city operates at full power.',
    target: 2,
    rewardCash: 4500,
  },
  // Career
  {
    id: 'car_jobs',
    category: 'career',
    title: 'Thriving Local Economy',
    description: 'Create 80 jobs across commercial, office, industrial, or civic buildings.',
    target: 80,
    rewardCash: 8000,
  },
  {
    id: 'car_pop_250',
    category: 'career',
    title: 'Bustling Town',
    description: 'Grow your city population to 250 residents.',
    target: 250,
    rewardCash: 14000,
  },
  {
    id: 'car_pop_750',
    category: 'career',
    title: 'Rising Skyline',
    description: 'Expand residential density and services to reach 750 residents.',
    target: 750,
    rewardCash: 32000,
  },
  // Economy
  {
    id: 'eco_profit_1500',
    category: 'economy',
    title: 'Profitable Administration',
    description: 'Reach a daily net budget surplus of at least +$1,500/day.',
    target: 1500,
    rewardCash: 10000,
  },
  {
    id: 'eco_value_200k',
    category: 'economy',
    title: 'Prosperous City',
    description: 'Build total city asset value above $200,000.',
    target: 200000,
    rewardCash: 22000,
  },
  // Transport
  {
    id: 'tr_transit',
    category: 'transport',
    title: 'Public Transit Pioneer',
    description: 'Build at least 2 public transport stations or stops (Bus, Metro, or Rail).',
    target: 2,
    rewardCash: 9000,
  },
  {
    id: 'tr_flow',
    category: 'transport',
    title: 'Smooth Commute',
    description: 'Maintain average traffic flow above 85% with at least 12 road tiles.',
    target: 85,
    rewardCash: 12000,
  },
  // Environment
  {
    id: 'env_green',
    category: 'environment',
    title: 'Clean Energy Leader',
    description: 'Generate at least 60% of your power from Wind or Solar renewables.',
    target: 60,
    rewardCash: 15000,
  },
  // Creative
  {
    id: 'cre_district',
    category: 'creative',
    title: 'District Planner',
    description: 'Create and name at least 1 custom city district.',
    target: 1,
    rewardCash: 6000,
  },
];
