import { BUILDING_CATALOG } from '../data/buildings';
import { getStageDefinition } from '../data/stages';
import { BuildingTypeId, MapId, PlacedEntity } from '../types/game';
import { sampleTileTerrain } from './terrain';

export function getUnlockedBuildingNames(stage: number): string[] {
  return Object.values(BUILDING_CATALOG)
    .filter((b) => b.unlockStage === stage)
    .map((b) => b.name);
}

export function getStageUnlockMessage(stage: number): string {
  const def = getStageDefinition(stage);
  const items = getUnlockedBuildingNames(stage);
  const shortItems = items.slice(0, 5).join(', ') + (items.length > 5 ? ` +${items.length - 5} more` : '');
  const bonusText = def.bonusGrant > 0 ? ` Grant: +$${def.bonusGrant.toLocaleString()}!` : '';
  return `Your city is now a ${def.name}!${bonusText}${shortItems ? ` Unlocked: ${shortItems}.` : ''}`;
}

function makeBuilder(mapId: MapId) {
  const items: PlacedEntity[] = [];
  const used = new Set<string>();
  let idx = 0;

  const add = (
    type: BuildingTypeId,
    gx: number,
    gz: number,
    rot: 0 | 1 | 2 | 3 = 0,
    level: 1 | 2 | 3 = 1
  ) => {
    const key = `${gx},${gz}`;
    if (used.has(key)) return;
    const def = BUILDING_CATALOG[type];
    const t = sampleTileTerrain(gx, gz, mapId);
    if (t.isWater && !def.isBridgeCapable) return;
    used.add(key);
    items.push({
      id: `pre_${idx++}`,
      type,
      gx,
      gz,
      rotation: rot,
      variant: idx % 4,
      level,
      builtDay: 1,
      builtAt: 0,
      isBridge: t.isWater && Boolean(def.isBridgeCapable),
    });
  };

  return { items, add };
}

/**
 * Stunning, thriving metropolis backdrop for the Main Menu.
 * Centered in the 48x48 Harbor Bay world (tiles 16..31).
 */
export function createShowcaseCityEntities(): PlacedEntity[] {
  const { items, add } = makeBuilder('harbor_bay');

  // Grand boulevard & avenue grid
  for (let x = 14; x <= 32; x++) {
    add('road_boulevard', x, 20);
    add('road_avenue', x, 25);
    add('road_straight', x, 30);
    add('road_straight', x, 16);
  }
  for (let z = 14; z <= 32; z++) {
    add('road_avenue', 17, z);
    add('road_boulevard', 22, z);
    add('road_avenue', 27, z);
    add('road_straight', 31, z);
  }

  // Signalized junctions
  const junc: Array<[number, number]> = [
    [17, 20], [22, 20], [27, 20],
    [17, 25], [22, 25], [27, 25],
    [22, 30], [27, 30],
  ];
  for (const [gx, gz] of junc) {
    const existing = items.find((i) => i.gx === gx && i.gz === gz);
    if (existing) existing.type = 'road_intersection';
  }

  // Iconic Downtown Financial Skyline
  add('landmark_tower', 23, 21, 0, 3);
  add('corporate_skyscraper', 24, 21, 0, 3);
  add('corporate_skyscraper', 23, 22, 1, 2);
  add('office_tower', 25, 21, 0, 3);
  add('office_tower', 24, 22, 2, 2);
  add('office_tower', 26, 21, 1, 2);
  add('office_tower', 25, 23, 3, 2);
  add('office_block', 26, 22, 0, 2);
  add('office_block', 23, 23, 0, 2);
  add('shopping_mall', 24, 24, 0, 2);
  add('mixed_use', 25, 24, 0, 2);
  add('mixed_use', 26, 23, 1, 2);
  add('commercial_block', 26, 24, 2, 2);
  add('street_decor', 24, 23, 0, 1);

  // Civic & Cultural Core
  add('city_hall', 20, 22, 0, 1);
  add('park', 21, 22, 0, 1);
  add('park', 21, 23, 0, 1);
  add('street_decor', 20, 23, 0, 1);
  add('museum', 19, 22, 1, 1);
  add('library', 19, 23, 0, 1);
  add('university', 18, 21, 0, 1);
  add('hospital', 19, 21, 0, 1);
  add('metro_station', 21, 21, 0, 1);
  add('fire_station', 18, 24, 2, 1);
  add('police_station', 19, 24, 2, 1);
  add('stadium', 20, 24, 0, 1);

  // Luxury & High-Rise Residential District
  add('luxury_tower', 21, 19, 0, 3);
  add('luxury_tower', 20, 19, 1, 2);
  add('apartment_large', 19, 19, 0, 2);
  add('apartment_large', 18, 19, 2, 2);
  add('apartment_complex', 23, 19, 0, 2);
  add('apartment_complex', 24, 19, 1, 2);
  add('apartment_complex', 25, 19, 0, 2);
  add('apartment_complex', 26, 19, 2, 1);
  add('res_medium', 15, 21, 0, 2);
  add('res_medium', 16, 21, 1, 2);
  add('res_medium', 15, 22, 2, 2);
  add('res_medium', 16, 22, 0, 1);
  add('suburban_home', 15, 23, 0, 2);
  add('suburban_home', 16, 23, 1, 1);
  add('house_small', 15, 24, 0, 2);
  add('house_small', 16, 24, 2, 1);
  add('school', 16, 26, 0, 1);
  add('playground', 15, 26, 0, 1);

  // South Commercial & Neighborhood
  add('commercial_block', 23, 26, 0, 2);
  add('restaurant', 24, 26, 0, 2);
  add('shop_small', 25, 26, 1, 2);
  add('commercial_block', 26, 26, 0, 1);
  add('mixed_use', 23, 27, 0, 2);
  add('res_medium', 24, 27, 0, 2);
  add('res_medium', 25, 27, 1, 2);
  add('park', 26, 27, 0, 1);
  add('house_small', 19, 26, 0, 2);
  add('suburban_home', 20, 26, 1, 2);
  add('suburban_home', 21, 26, 0, 1);
  add('house_small', 19, 27, 2, 1);
  add('house_small', 20, 27, 0, 2);
  add('park', 21, 27, 0, 1);
  add('house_small', 19, 28, 1, 2);
  add('house_small', 20, 28, 0, 1);
  add('waterfront_plaza', 28, 26, 1, 1);
  add('waterfront_plaza', 28, 27, 1, 1);
  add('sports_field', 28, 21, 0, 1);

  // North Industrial & Clean Energy Park
  add('logistics_hub', 28, 17, 0, 2);
  add('warehouse', 29, 17, 1, 1);
  add('industrial_plant', 28, 18, 0, 2);
  add('factory_small', 29, 18, 1, 1);
  add('recycling_center', 26, 17, 0, 1);
  add('solar_farm', 18, 17, 0, 1);
  add('solar_farm', 19, 17, 0, 1);
  add('wind_turbine', 15, 17, 0, 1);
  add('wind_turbine', 16, 17, 0, 1);
  add('water_pump', 24, 17, 0, 1);
  add('bus_depot', 23, 17, 0, 1);
  add('rail_station', 29, 22, 1, 1);
  for (let z = 14; z <= 31; z++) {
    add('rail_track', 30, z);
  }
  add('trees', 21, 17, 0, 1);
  add('trees', 20, 17, 1, 1);
  add('trees', 15, 27, 0, 1);
  add('trees', 16, 27, 2, 1);

  return items;
}

export function createScenarioStarterCity(scenarioId: string, mapId: MapId): PlacedEntity[] {
  const { items, add } = makeBuilder(mapId);

  if (scenarioId === 'coastal_haven') {
    for (let x = 19; x <= 28; x++) add('road_straight', x, 24);
    for (let z = 20; z <= 28; z++) add('road_straight', 23, z);
    add('wind_turbine', 19, 20);
    add('water_tower', 19, 21);
    add('house_small', 21, 23, 0, 1);
    add('suburban_home', 22, 23, 0, 1);
    add('house_small', 21, 25, 2, 1);
    add('restaurant', 24, 23, 0, 1);
    add('shop_small', 25, 23, 0, 1);
    add('waterfront_plaza', 26, 25, 0, 1);
    add('park', 22, 25, 0, 1);
    add('bus_stop', 24, 25, 0, 1);
  } else if (scenarioId === 'gridlock_rescue') {
    for (let x = 18; x <= 29; x++) {
      add('road_small', x, 22);
      add('road_small', x, 25);
    }
    for (let z = 19; z <= 28; z++) {
      add('road_small', 21, z);
      add('road_small', 25, z);
    }
    add('power_plant', 18, 19);
    add('water_pump', 18, 20);
    add('recycling_center', 18, 21);
    add('apartment_complex', 22, 23, 0, 2);
    add('apartment_complex', 23, 23, 1, 2);
    add('res_medium', 24, 23, 0, 2);
    add('commercial_block', 22, 24, 0, 2);
    add('commercial_block', 23, 24, 2, 2);
    add('office_block', 24, 24, 0, 2);
    add('factory_small', 26, 23, 0, 1);
    add('warehouse', 27, 23, 0, 1);
    add('factory_small', 26, 24, 1, 1);
    add('school', 20, 23, 0, 1);
    add('clinic', 20, 24, 0, 1);
  } else if (scenarioId === 'green_renewal') {
    for (let x = 19; x <= 28; x++) add('road_straight', x, 24);
    for (let z = 20; z <= 28; z++) add('road_straight', 23, z);
    add('power_plant', 20, 21);
    add('water_tower', 21, 21);
    add('industrial_plant', 26, 22);
    add('factory_small', 27, 22);
    add('factory_small', 26, 23);
    add('res_medium', 21, 23);
    add('house_small', 22, 23);
    add('house_small', 21, 25);
    add('shop_small', 24, 23);
    add('commercial_block', 25, 25);
    add('clinic', 22, 25);
    add('park', 24, 25);
  } else if (scenarioId === 'skyline_boom') {
    for (let x = 18; x <= 29; x++) {
      add('road_avenue', x, 22);
      add('road_avenue', x, 26);
    }
    for (let z = 19; z <= 29; z++) {
      add('road_avenue', 21, z);
      add('road_avenue', 26, z);
    }
    add('solar_farm', 18, 19);
    add('wind_turbine', 19, 19);
    add('water_pump', 20, 19);
    add('recycling_center', 18, 20);
    add('city_hall', 22, 23);
    add('park', 23, 23);
    add('office_tower', 24, 23, 0, 1);
    add('apartment_large', 22, 25, 0, 1);
    add('mixed_use', 23, 25, 0, 1);
    add('hospital', 25, 23, 0, 1);
    add('metro_station', 24, 25, 0, 1);
  }

  return items;
}
