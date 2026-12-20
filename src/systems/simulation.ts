import { BuildingTypeId, PlacedEntity } from '../types/game';
import { getStageDefinition } from '../data/stages';
import { BUILDING_CATALOG } from '../data/buildings';

export function getUnlockedBuildingNames(stage: number): string[] {
  return Object.values(BUILDING_CATALOG)
    .filter((b) => b.unlockStage === stage)
    .map((b) => b.name);
}

export function getStageUnlockMessage(stage: number): string {
  const def = getStageDefinition(stage);
  const items = getUnlockedBuildingNames(stage);
  const itemText = items.length > 0 ? ` Unlocked: ${items.join(', ')}.` : '';
  const bonusText = def.bonusGrant > 0 ? ` Grant: +$${def.bonusGrant.toLocaleString()}!` : '';
  return `Your city is now a ${def.name}!${bonusText}${itemText}`;
}

/**
 * Generates an attractive showcase city ONLY for the Main Menu background scene.
 * New Game always starts with an empty buildable grid and $50,000.
 */
export function createShowcaseCityEntities(): PlacedEntity[] {
  const items: Array<{ type: BuildingTypeId; gx: number; gz: number; rot?: 0 | 1 | 2 | 3 }> = [];
  const used = new Set<string>();

  const add = (type: BuildingTypeId, gx: number, gz: number, rot: 0 | 1 | 2 | 3 = 0) => {
    const key = `${gx},${gz}`;
    if (used.has(key)) return;
    used.add(key);
    items.push({ type, gx, gz, rot });
  };

  // Main avenues forming a neat downtown grid
  for (let i = 5; i <= 18; i++) {
    add('road_straight', i, 8);
    add('road_straight', i, 13);
    add('road_straight', i, 17);
  }
  for (let j = 5; j <= 17; j++) {
    add('road_straight', 8, j);
    add('road_straight', 12, j);
    add('road_straight', 16, j);
  }

  // Upgrade central junctions
  const junctions: Array<[number, number]> = [
    [8, 8],
    [12, 8],
    [16, 8],
    [8, 13],
    [12, 13],
    [16, 13],
  ];
  for (const [gx, gz] of junctions) {
    const idx = items.findIndex((x) => x.gx === gx && x.gz === gz);
    if (idx !== -1) items[idx].type = 'road_intersection';
  }

  // Central landmark & plaza
  add('landmark_tower', 10, 10, 0);
  add('street_decor', 11, 10, 0);
  add('park', 10, 11, 0);
  add('park', 11, 11, 0);
  add('park', 13, 10, 0);

  // Downtown skyline (office & commercial)
  add('office_tower', 14, 10, 0);
  add('office_tower', 14, 11, 1);
  add('commercial_block', 15, 10, 2);
  add('commercial_block', 13, 11, 0);
  add('office_tower', 13, 9, 3);
  add('shop_small', 14, 9, 0);
  add('shop_small', 15, 11, 1);
  add('commercial_block', 10, 12, 0);
  add('shop_small', 11, 12, 0);
  add('clinic', 9, 11, 0);
  add('fire_station', 9, 12, 2);

  // Residential district (west & south)
  add('apartment_large', 9, 9, 0);
  add('apartment_large', 10, 9, 1);
  add('res_medium', 6, 9, 1);
  add('res_medium', 7, 9, 1);
  add('res_medium', 6, 10, 0);
  add('res_medium', 7, 10, 2);
  add('house_small', 6, 11, 0);
  add('house_small', 7, 11, 1);
  add('house_small', 6, 12, 2);
  add('house_small', 7, 12, 3);
  add('park', 7, 14, 0);
  add('house_small', 9, 14, 0);
  add('house_small', 10, 14, 1);
  add('house_small', 11, 14, 2);
  add('res_medium', 9, 15, 0);
  add('res_medium', 10, 15, 0);
  add('house_small', 11, 15, 3);
  add('house_small', 9, 16, 0);
  add('house_small', 10, 16, 1);
  add('trees', 6, 14, 0);
  add('trees', 6, 15, 1);
  add('trees', 7, 15, 2);

  // Commercial strip south-east
  add('commercial_block', 13, 14, 0);
  add('shop_small', 14, 14, 1);
  add('shop_small', 15, 14, 0);
  add('street_decor', 14, 15, 0);

  // North industrial district
  add('factory_small', 17, 6, 1);
  add('warehouse', 17, 7, 0);
  add('industrial_plant', 14, 6, 0);
  add('warehouse', 15, 6, 2);
  add('factory_small', 13, 6, 0);
  add('factory_small', 13, 7, 1);
  add('warehouse', 15, 7, 3);

  // North residential & greenery buffer
  add('res_medium', 9, 6, 0);
  add('res_medium', 10, 6, 1);
  add('house_small', 9, 7, 0);
  add('house_small', 10, 7, 2);
  add('house_small', 11, 7, 0);
  add('trees', 11, 6, 1);
  add('trees', 7, 7, 0);
  add('trees', 7, 6, 2);
  add('trees', 17, 9, 0);
  add('trees', 17, 10, 1);
  add('trees', 17, 11, 2);
  add('trees', 17, 12, 3);
  add('trees', 17, 14, 0);
  add('trees', 17, 15, 1);
  add('trees', 18, 9, 2);
  add('trees', 5, 11, 0);
  add('trees', 5, 12, 1);
  add('park', 11, 16, 0);

  return items.map((item, i) => ({
    id: `showcase_${i}`,
    type: item.type,
    gx: item.gx,
    gz: item.gz,
    rotation: item.rot ?? 0,
    variant: i % 4,
    builtDay: 1,
    builtAt: 0,
  }));
}
