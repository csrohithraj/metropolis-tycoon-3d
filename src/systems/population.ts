import { BUILDING_CATALOG } from '../data/buildings';
import { CityMetrics, PlacedEntity } from '../types/game';
import { buildEntityMap, gridDistance, hasAdjacentRoad } from './grid';
import { computeEconomyBreakdown } from './economy';

export interface EntityLocalStats {
  roadConnected: boolean;
  localHappinessBonus: number;
  localPollutionPenalty: number;
  effectiveRevenue: number;
  effectivePop: number;
}

export function getEntityLocalStats(
  target: PlacedEntity,
  entities: PlacedEntity[],
  entityMap: Map<string, PlacedEntity>
): EntityLocalStats {
  const def = BUILDING_CATALOG[target.type];
  const roadConnected = !def.requiresRoad || hasAdjacentRoad(target.gx, target.gz, entityMap);

  let localHappinessBonus = 0;
  let localPollutionPenalty = 0;

  for (const other of entities) {
    if (other.id === target.id) continue;
    const oDef = BUILDING_CATALOG[other.type];
    if (oDef.effectRadius <= 0 || oDef.happinessBonus === 0) continue;

    const dist = gridDistance(target.gx, target.gz, other.gx, other.gz);
    if (dist <= oDef.effectRadius) {
      const falloff = 1 - dist / (oDef.effectRadius + 1);
      const impact = oDef.happinessBonus * falloff;
      if (impact > 0) {
        localHappinessBonus += impact;
      } else {
        localPollutionPenalty += Math.abs(impact);
      }
    }
  }

  const roadFactor = roadConnected ? 1 : 0.4;
  const effectivePop = def.housing > 0 ? Math.round(def.housing * (roadConnected ? 1 : 0.5)) : 0;
  const effectiveRevenue =
    def.category === 'residential'
      ? Math.round(effectivePop * def.taxIncome * roadFactor)
      : Math.round(def.taxIncome * roadFactor);

  return {
    roadConnected,
    localHappinessBonus: Math.round(localHappinessBonus),
    localPollutionPenalty: Math.round(localPollutionPenalty),
    effectiveRevenue,
    effectivePop,
  };
}

export function calculateCityMetrics(
  entities: PlacedEntity[],
  currentPopulation: number,
  currentStage: number,
  advancePopulation = false
): CityMetrics {
  const entityMap = buildEntityMap(entities);

  let housingCapacity = 0;
  let jobs = 0;
  let totalBuildings = 0;
  let totalRoads = 0;
  let roadRequiredCount = 0;
  let roadConnectedCount = 0;
  let cityValue = 0;

  const residentialEntities: PlacedEntity[] = [];
  const serviceEntities: PlacedEntity[] = [];
  const industrialEntities: PlacedEntity[] = [];

  for (const entity of entities) {
    const def = BUILDING_CATALOG[entity.type];
    cityValue += def.cost;

    if (def.isRoad) {
      totalRoads += 1;
      continue;
    }

    if (!def.isDecor) {
      totalBuildings += 1;
    }

    housingCapacity += def.housing;
    jobs += def.jobs;

    if (def.requiresRoad) {
      roadRequiredCount += 1;
      if (hasAdjacentRoad(entity.gx, entity.gz, entityMap)) {
        roadConnectedCount += 1;
      }
    }

    if (def.category === 'residential') {
      residentialEntities.push(entity);
    } else if (def.category === 'industrial') {
      industrialEntities.push(entity);
    }

    if (
      def.serviceType === 'park' ||
      def.serviceType === 'clinic' ||
      def.serviceType === 'fire' ||
      def.serviceType === 'landmark' ||
      def.serviceType === 'decor'
    ) {
      serviceEntities.push(entity);
    }
  }

  // Service & pollution influence across residential homes
  let serviceBonusTotal = 0;
  let pollutionTotal = 0;
  let homesCoveredByServices = 0;

  for (const home of residentialEntities) {
    let homeService = 0;
    let homePollution = 0;

    for (const s of serviceEntities) {
      const sDef = BUILDING_CATALOG[s.type];
      const dist = gridDistance(home.gx, home.gz, s.gx, s.gz);
      if (dist <= sDef.effectRadius) {
        const falloff = 1 - dist / (sDef.effectRadius + 1);
        homeService += sDef.happinessBonus * falloff;
      }
    }

    for (const ind of industrialEntities) {
      const iDef = BUILDING_CATALOG[ind.type];
      const dist = gridDistance(home.gx, home.gz, ind.gx, ind.gz);
      if (dist <= iDef.effectRadius) {
        const falloff = 1 - dist / (iDef.effectRadius + 1);
        homePollution += Math.abs(iDef.happinessBonus) * falloff;
      }
    }

    if (homeService >= 2.5) homesCoveredByServices += 1;
    serviceBonusTotal += Math.min(28, homeService);
    pollutionTotal += Math.min(26, homePollution);
  }

  const avgServiceBonus =
    residentialEntities.length > 0 ? serviceBonusTotal / residentialEntities.length : serviceEntities.length * 2;
  const avgPollution =
    residentialEntities.length > 0 ? pollutionTotal / residentialEntities.length : 0;

  const roadConnectedRatio =
    roadRequiredCount > 0 ? Math.round((roadConnectedCount / roadRequiredCount) * 100) : 100;

  const serviceCoverage =
    residentialEntities.length > 0
      ? Math.round((homesCoveredByServices / residentialEntities.length) * 100)
      : serviceEntities.length > 0
        ? 100
        : 0;

  const prelimEmployed = Math.min(currentPopulation, jobs);
  const employmentRate =
    currentPopulation > 0 ? Math.round((prelimEmployed / currentPopulation) * 100) : jobs > 0 ? 100 : 0;

  // Base happiness 58%, modified by services, pollution, road connectivity, employment, and stage pride
  const roadPenalty = roadRequiredCount > 0 ? (1 - roadConnectedRatio / 100) * 20 : 0;
  const unemploymentPenalty =
    currentPopulation > 15 && employmentRate < 65 ? (65 - employmentRate) * 0.25 : 0;
  const stagePride = (currentStage - 1) * 2.5;
  const globalServiceLift = Math.min(10, serviceEntities.length * 1.4);

  const rawHappiness =
    58 + avgServiceBonus + globalServiceLift + stagePride - avgPollution - roadPenalty - unemploymentPenalty;
  const happiness = Math.round(Math.max(15, Math.min(100, rawHappiness)));

  // Population growth / shrinkage
  let population = Math.min(currentPopulation, housingCapacity);
  if (advancePopulation) {
    // Target population depends on housing, jobs attractiveness, happiness, and road access
    const jobPull = jobs > 0 ? Math.min(1, (jobs + 10) / Math.max(1, housingCapacity)) : 0.45;
    const happinessPull = Math.max(0.35, Math.min(1, happiness / 68));
    const roadPull = Math.max(0.45, roadConnectedRatio / 100);
    const targetPop = Math.round(housingCapacity * Math.min(1, 0.35 + jobPull * 0.65) * happinessPull * roadPull);

    if (targetPop > population) {
      const gap = targetPop - population;
      const step = Math.max(1, Math.ceil(gap * 0.35));
      population = Math.min(housingCapacity, population + step);
    } else if (targetPop < population) {
      const gap = population - targetPop;
      const step = Math.max(1, Math.ceil(gap * 0.25));
      population = Math.max(0, population - step);
    }
  }

  const employed = Math.min(population, jobs);
  const finalEmploymentRate =
    population > 0 ? Math.round((employed / population) * 100) : jobs > 0 ? 100 : 0;

  const economy = computeEconomyBreakdown({
    entities,
    population,
    housingCapacity,
    jobs,
    happiness,
  });

  return {
    population,
    housingCapacity,
    jobs,
    employed,
    employmentRate: finalEmploymentRate,
    happiness,
    roadConnectedRatio,
    pollutionImpact: Math.round(avgPollution),
    serviceCoverage,
    totalBuildings,
    totalRoads,
    cityValue,
    economy,
  };
}
