import { BUILDING_CATALOG } from '../data/buildings';
import {
  BuildingTypeId,
  DemandState,
  District,
  PlacedEntity,
  TaxRates,
  UtilityMetrics,
  ZoneType,
} from '../types/game';
import { buildEntityMap, cellKey, hasAdjacentRoad, parseCellKey } from './grid';

export function computeCityDemand(input: {
  population: number;
  housingCapacity: number;
  jobs: number;
  happiness: number;
  taxes: TaxRates;
  education: number;
  utilities: UtilityMetrics;
  commercialJobs: number;
  industrialJobs: number;
  officeJobs: number;
}): DemandState {
  const {
    population,
    housingCapacity,
    jobs,
    happiness,
    taxes,
    education,
    utilities,
    commercialJobs,
    industrialJobs,
    officeJobs,
  } = input;

  const utilPenalty = (utilities.blackout ? -22 : 0) + (utilities.waterShortage ? -18 : 0);

  // Residential demand: fueled by open jobs, happiness, reasonable taxes
  const jobSurplus = jobs - population * 0.72;
  const freeHousing = Math.max(0, housingCapacity - population);
  const resTaxEffect = (9 - taxes.residential) * 5;
  let residential = Math.round(
    36 + jobSurplus * 0.65 - freeHousing * 0.3 + (happiness - 55) * 0.7 + resTaxEffect + utilPenalty
  );
  residential = Math.max(-80, Math.min(100, residential));

  // Commercial demand: fueled by residents wanting shops/dining
  const comTarget = population * 0.34;
  const comTaxEffect = (9 - taxes.commercial) * 5;
  let commercial = Math.round(
    28 + (comTarget - commercialJobs) * 1.15 + (happiness - 50) * 0.4 + comTaxEffect + utilPenalty * 0.7
  );
  commercial = Math.max(-80, Math.min(100, commercial));

  // Industrial demand: baseline manufacturing/logistics need
  const indTarget = Math.max(20, population * 0.28 + commercialJobs * 0.25);
  const indTaxEffect = (9 - taxes.industrial) * 5;
  let industrial = Math.round(
    26 + (indTarget - industrialJobs) * 0.95 + indTaxEffect + utilPenalty * 0.5
  );
  industrial = Math.max(-80, Math.min(100, industrial));

  // Office demand: rises strongly with educated workforce
  const offTarget = Math.max(0, (population - 30) * 0.22 * (0.4 + education / 100));
  const offTaxEffect = (9 - taxes.office) * 5;
  let office = Math.round(
    (population >= 25 ? 18 : -10) +
      (offTarget - officeJobs) * 1.1 +
      (education - 40) * 0.45 +
      offTaxEffect +
      utilPenalty * 0.8
  );
  office = Math.max(-80, Math.min(100, office));

  const resReason =
    utilities.blackout || utilities.waterShortage
      ? 'Expand power & water supply'
      : taxes.residential > 12
        ? 'High residential taxes'
        : jobSurplus > 10
          ? 'Strong job openings'
          : 'Balanced housing market';

  const comReason =
    taxes.commercial > 12
      ? 'High commercial taxes'
      : comTarget > commercialJobs
        ? 'Shoppers need retail & cafes'
        : 'Retail demand satisfied';

  const indReason =
    taxes.industrial > 12
      ? 'High industrial taxes'
      : indTarget > industrialJobs
        ? 'Factories & logistics needed'
        : 'Industrial output balanced';

  const offReason =
    population < 25
      ? 'Grow town population first'
      : education < 45
        ? 'Build schools for white-collar talent'
        : offTarget > officeJobs
          ? 'Educated workforce attracts offices'
          : 'Office sector balanced';

  return {
    residential,
    commercial,
    industrial,
    office,
    reasons: {
      residential: resReason,
      commercial: comReason,
      industrial: indReason,
      office: offReason,
    },
  };
}

function pickBuildingForZone(
  zone: ZoneType,
  stage: number,
  districtHighDensity: boolean,
  seed: number
): BuildingTypeId | null {
  const highOk = districtHighDensity && stage >= 3;
  switch (zone) {
    case 'res_low':
      return seed % 3 === 0 ? 'suburban_home' : 'house_small';
    case 'res_med':
      return stage >= 3 && seed % 2 === 0 ? 'apartment_complex' : 'res_medium';
    case 'res_high':
      return highOk && stage >= 5 && seed % 3 === 0
        ? 'luxury_tower'
        : stage >= 4
          ? 'apartment_large'
          : 'apartment_complex';
    case 'com_low':
      return seed % 2 === 0 ? 'restaurant' : 'shop_small';
    case 'com_high':
      return stage >= 3 && seed % 3 === 0 ? 'shopping_mall' : 'commercial_block';
    case 'office':
      return stage >= 5 && seed % 4 === 0
        ? 'corporate_skyscraper'
        : stage >= 4
          ? 'office_tower'
          : 'office_block';
    case 'mixed_use':
      return 'mixed_use';
    case 'ind_light':
      return 'factory_small';
    case 'ind_heavy':
      return stage >= 3 ? 'industrial_plant' : 'factory_small';
    case 'ind_logistics':
      return stage >= 2 ? 'logistics_hub' : 'warehouse';
    default:
      return null;
  }
}

function zoneMatchesDemand(zone: ZoneType, demand: DemandState): boolean {
  if (zone === 'res_low' || zone === 'res_med' || zone === 'res_high') return demand.residential >= -5;
  if (zone === 'com_low' || zone === 'com_high' || zone === 'mixed_use') return demand.commercial >= -5;
  if (zone === 'office') return demand.office >= -5;
  if (zone === 'ind_light' || zone === 'ind_heavy' || zone === 'ind_logistics') return demand.industrial >= -5;
  return false;
}

/**
 * Grows new buildings on empty road-connected zoned tiles AND upgrades mature
 * buildings from Level 1 -> Level 2 -> Level 3 as city land value & demand rise.
 */
export function runZoneDevelopmentTick(input: {
  entities: PlacedEntity[];
  zones: Record<string, ZoneType>;
  districts: District[];
  demand: DemandState;
  utilities: UtilityMetrics;
  stage: number;
  day: number;
  happiness: number;
  unlockedResearch: string[];
}): { entities: PlacedEntity[]; spawned: number; upgraded: number } {
  const { entities, zones, districts, demand, utilities, stage, day, happiness, unlockedResearch } = input;
  const entityMap = buildEntityMap(entities);
  const nextEntities = [...entities];

  const zoneKeys = Object.keys(zones);
  const maxSpawn = unlockedResearch.includes('urban_renewal') ? 4 : 3;
  let spawned = 0;
  let upgraded = 0;

  if (!utilities.blackout && !utilities.waterShortage && zoneKeys.length > 0) {
    // Rotate starting index deterministically by day so development spreads smoothly
    const startIdx = (day * 7) % zoneKeys.length;
    for (let i = 0; i < zoneKeys.length && spawned < maxSpawn; i++) {
      const k = zoneKeys[(startIdx + i) % zoneKeys.length];
      const zone = zones[k];
      if (!zone || zone === 'none') continue;
      if (entityMap.has(k)) continue;
      if (!zoneMatchesDemand(zone, demand)) continue;

      const [gx, gz] = parseCellKey(k);
      if (!hasAdjacentRoad(gx, gz, entityMap)) continue;

      const district = districts.find((d) => d.cells.includes(k));
      const highOk = district ? district.policies.highDensityAllowed : true;
      const picked = pickBuildingForZone(zone, stage, highOk, day + gx * 3 + gz * 5);
      if (!picked) continue;

      const newEntity: PlacedEntity = {
        id: `z_${day}_${gx}_${gz}_${Math.random().toString(36).slice(2, 5)}`,
        type: picked,
        gx,
        gz,
        rotation: ((gx + gz) % 4) as 0 | 1 | 2 | 3,
        variant: (gx * 5 + gz * 11 + day) % 4,
        level: 1,
        builtDay: day,
        builtAt: Date.now(),
        zonedOrigin: zone,
      };
      nextEntities.push(newEntity);
      entityMap.set(k, newEntity);
      spawned += 1;
    }
  }

  // Upgrade mature well-served buildings up to Level 3
  if (!utilities.blackout && !utilities.waterShortage && happiness >= 60) {
    const upgradeChanceThreshold = happiness >= 76 ? 4 : 8; // days between upgrade opportunities
    const maxUpgrades = 2;
    for (let i = 0; i < nextEntities.length && upgraded < maxUpgrades; i++) {
      const e = nextEntities[i];
      const def = BUILDING_CATALOG[e.type];
      if (!def.isZoneGrowable) continue;
      const maxLvl = def.maxLevel ?? 3;
      if (e.level >= maxLvl) continue;
      if (day - e.builtDay < upgradeChanceThreshold * e.level) continue;
      if (!hasAdjacentRoad(e.gx, e.gz, entityMap)) continue;

      // Only upgrade if deterministic hash picks it this tick
      const h = (e.gx * 17 + e.gz * 31 + day) % 10;
      if (h !== 0 && h !== 3) continue;

      nextEntities[i] = {
        ...e,
        level: (e.level + 1) as 1 | 2 | 3,
        builtAt: Date.now(),
      };
      upgraded += 1;
    }
  }

  // Cleanup key helper reference usage
  void cellKey;
  return { entities: nextEntities, spawned, upgraded };
}
