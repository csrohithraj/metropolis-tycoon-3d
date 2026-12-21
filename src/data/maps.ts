import { MapDefinition, MapId } from '../types/game';

export const MAPS: MapDefinition[] = [
  {
    id: 'harbor_bay',
    name: 'Harbor Bay',
    subtitle: 'Sunlit coastal valley with sandy coves & green hills',
    difficulty: 'Easy',
    waterCoverage: '24%',
    seed: 101,
    accentColor: '#38bdf8',
    description:
      'A sweeping horseshoe bay framed by gentle pine ridges and an incoming southern highway. Ideal for waterfront boulevards and scenic downtown skylines.',
  },
  {
    id: 'twin_rivers',
    name: 'Twin Rivers',
    subtitle: 'Two winding rivers meeting around a fertile delta',
    difficulty: 'Balanced',
    waterCoverage: '20%',
    seed: 207,
    accentColor: '#2dd4bf',
    description:
      'Bridge across meandering rivers to link industrial riverbanks, bustling commercial islands, and leafy hillside neighborhoods.',
  },
  {
    id: 'highland_mesa',
    name: 'Highland Mesa',
    subtitle: 'Dramatic terraced plateau overlooking an alpine lake',
    difficulty: 'Challenging',
    waterCoverage: '12%',
    seed: 319,
    accentColor: '#fbbf24',
    description:
      'Build across varied elevations with windswept bluffs perfect for renewable wind power and commanding views above the crater lake.',
  },
];

export function getMapDefinition(id: MapId): MapDefinition {
  return MAPS.find((m) => m.id === id) ?? MAPS[0];
}
