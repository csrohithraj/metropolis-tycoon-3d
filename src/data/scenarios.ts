import { ScenarioDefinition } from '../types/game';

export const SCENARIOS: ScenarioDefinition[] = [
  {
    id: 'coastal_haven',
    name: 'Coastal Haven',
    subtitle: 'Turn a sleepy fishing village into a resort metropolis.',
    mapId: 'harbor_bay',
    difficulty: 'Normal',
    startingMoney: 85000,
    startingStage: 2,
    description:
      'Harbor Bay already has a waterfront boardwalk and a few cottages. Build out transit, hospitality, and housing while keeping happiness high.',
    goals: [
      { id: 'pop', label: 'Reach 350 residents', metric: 'population', target: 350 },
      { id: 'hap', label: 'Maintain 75%+ happiness', metric: 'happiness', target: 75 },
      { id: 'net', label: 'Earn +$2,000/day net', metric: 'netIncome', target: 2000 },
    ],
  },
  {
    id: 'gridlock_rescue',
    name: 'Gridlock Rescue',
    subtitle: 'Untangle a crowded downtown with boulevards & metro.',
    mapId: 'twin_rivers',
    difficulty: 'Hard',
    startingMoney: 95000,
    startingStage: 3,
    description:
      'A dense twin-river town is choking on narrow 2-lane roads. Upgrade avenues, connect river bridges, and deploy bus/metro transit to restore smooth flow.',
    goals: [
      { id: 'flow', label: 'Hit 85%+ traffic flow', metric: 'trafficFlow', target: 85 },
      { id: 'pop', label: 'Grow past 400 residents', metric: 'population', target: 400 },
      { id: 'hap', label: 'Happiness ≥ 70%', metric: 'happiness', target: 70 },
    ],
  },
  {
    id: 'green_renewal',
    name: 'Green Renewal',
    subtitle: 'Replace dirty heavy industry with clean renewable power.',
    mapId: 'highland_mesa',
    difficulty: 'Hard',
    startingMoney: 90000,
    startingStage: 3,
    description:
      'The plateau runs on aging thermal power and heavy factories. Shift to wind/solar, plant forests, add recycling, and turn the city green and profitable.',
    goals: [
      { id: 'green', label: '80%+ renewable power', metric: 'renewableShare', target: 80 },
      { id: 'hap', label: 'Happiness ≥ 78%', metric: 'happiness', target: 78 },
      { id: 'net', label: 'Earn +$1,500/day net', metric: 'netIncome', target: 1500 },
    ],
  },
  {
    id: 'skyline_boom',
    name: 'Skyline Boom',
    subtitle: 'Build a dazzling financial metropolis with huge treasury.',
    mapId: 'harbor_bay',
    difficulty: 'Expert',
    startingMoney: 160000,
    startingStage: 4,
    description:
      'With high-rises and offices unlocked from day one, engineer a thriving downtown skyline, strong cash reserves, and world-class services.',
    goals: [
      { id: 'pop', label: 'Reach 800 residents', metric: 'population', target: 800 },
      { id: 'cash', label: 'Hold $220,000 treasury', metric: 'money', target: 220000 },
      { id: 'hap', label: 'Happiness ≥ 75%', metric: 'happiness', target: 75 },
    ],
  },
];

export function getScenarioDefinition(id: string | null): ScenarioDefinition | null {
  if (!id) return null;
  return SCENARIOS.find((s) => s.id === id) ?? null;
}
