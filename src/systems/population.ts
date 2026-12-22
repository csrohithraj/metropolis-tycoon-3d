import { BUILDING_CATALOG } from '../data/buildings';
import {
  CityMetrics,
  District,
  Loan,
  MapId,
  PlacedEntity,
  ServiceBudgets,
  TaxRates,
  WeatherKind,
} from '../types/game';
import { buildEntityMap, gridDistance, hasAdjacentRoad } from './grid';
import { computeEconomyBreakdown } from './economy';
import { computeUtilityMetrics } from './utilities';
import { computeTrafficMetrics } from './roadGraph';
import { computeCityDemand } from './zoning';
import { getWeatherModifiers } from './weather';
import { getDistrictForCell } from './districts';

export interface EntityLocalStats {
  roadConnected: boolean;
  localHappinessBonus: number;
  localPollutionPenalty: number;
  localLandValue: number;
  effectiveRevenue: number;
  effectivePop: number;
  effectiveJobs: number;
}

export function getEntityLocalStats(
  target: PlacedEntity,
  entities: PlacedEntity[],
  entityMap: Map<string, PlacedEntity>
): EntityLocalStats {
  const def = BUILDING_CATALOG[target.type];
  const lvlScale = 1 + (target.level - 1) * 0.45;
  const roadConnected = !def.requiresRoad || hasAdjacentRoad(target.gx, target.gz, entityMap);

  let localHappinessBonus = 0;
  let localPollutionPenalty = 0;
  let localLandValue = 40;

  for (const other of entities) {
    if (other.id === target.id) continue;
    const oDef = BUILDING_CATALOG[other.type];
    const radius = oDef.effectRadius;
    if (radius <= 0) continue;

    const dist = gridDistance(target.gx, target.gz, other.gx, other.gz);
    if (dist <= radius) {
      const falloff = 1 - dist / (radius + 1);
      if (oDef.happinessBonus > 0) {
        localHappinessBonus += oDef.happinessBonus * falloff;
      } else if (oDef.happinessBonus < 0) {
        localPollutionPenalty += Math.abs(oDef.happinessBonus) * falloff;
      }
      if (oDef.landValueBoost) {
        localLandValue += oDef.landValueBoost * falloff;
      }
      if (oDef.pollution && oDef.pollution > 0) {
        localLandValue -= oDef.pollution * 0.25 * falloff;
      }
    }
  }

  const roadFactor = roadConnected ? 1 : 0.4;
  const effectivePop = def.housing > 0 ? Math.round(def.housing * lvlScale * (roadConnected ? 1 : 0.5)) : 0;
  const effectiveJobs = def.jobs > 0 ? Math.round(def.jobs * lvlScale * (roadConnected ? 1 : 0.5)) : 0;
  const effectiveRevenue =
    def.category === 'residential'
      ? Math.round(effectivePop * def.taxIncome * roadFactor)
      : Math.round(def.taxIncome * lvlScale * roadFactor);

  return {
    roadConnected,
    localHappinessBonus: Math.round(localHappinessBonus),
    localPollutionPenalty: Math.round(localPollutionPenalty),
    localLandValue: Math.round(Math.max(10, Math.min(100, localLandValue))),
    effectiveRevenue,
    effectivePop,
    effectiveJobs,
  };
}

export interface MetricsInputs {
  entities: PlacedEntity[];
  districts: District[];
  currentPopulation: number;
  currentStage: number;
  mapId: MapId;
  taxes: TaxRates;
  budgets: ServiceBudgets;
  loans: Loan[];
  weather: WeatherKind;
  unlockedResearch: string[];
  advancePopulation?: boolean;
  /** Optional freeform road-access override keyed by entity.id */
  roadConnectedById?: Record<string, boolean>;
}

export function calculateCityMetrics(input: MetricsInputs): CityMetrics {
  const {
    entities,
    districts,
    currentPopulation,
    currentStage,
    mapId,
    taxes,
    budgets,
    loans,
    weather,
    unlockedResearch,
    advancePopulation = false,
    roadConnectedById,
  } = input;

  const entityMap = buildEntityMap(entities);
  const weatherMods = getWeatherModifiers(weather);
  const greenResearchMult = unlockedResearch.includes('green_building') ? 0.82 : 1.0;
  const fiberLandBonus = unlockedResearch.includes('civic_fiber') ? 6 : 0;

  let housingCapacity = 0;
  let jobs = 0;
  let commercialJobs = 0;
  let industrialJobs = 0;
  let officeJobs = 0;
  let totalBuildings = 0;
  let totalRoads = 0;
  let roadRequiredCount = 0;
  let roadConnectedCount = 0;
  let cityValue = 0;

  const residentialEntities: PlacedEntity[] = [];
  const serviceEntities: PlacedEntity[] = [];
  const industrialEntities: PlacedEntity[] = [];
  const healthEntities: PlacedEntity[] = [];
  const eduEntities: PlacedEntity[] = [];
  const safetyEntities: PlacedEntity[] = [];
  const landValueBoosters: PlacedEntity[] = [];

  for (const entity of entities) {
    const def = BUILDING_CATALOG[entity.type];
    const lvlScale = 1 + (entity.level - 1) * 0.45;
    cityValue += Math.round(def.cost * (1 + (entity.level - 1) * 0.5));

    if (def.isRoad) {
      totalRoads += 1;
      if (def.landValueBoost) landValueBoosters.push(entity);
      continue;
    }

    if (def.isRail) continue;

    if (!def.isDecor) {
      totalBuildings += 1;
    }

    housingCapacity += Math.round(def.housing * lvlScale);
    const eJobs = Math.round(def.jobs * lvlScale);
    jobs += eJobs;

    if (def.category === 'commercial') {
      if (entity.type.startsWith('office') || entity.type === 'corporate_skyscraper') {
        officeJobs += eJobs;
      } else {
        commercialJobs += eJobs;
      }
    } else if (def.category === 'industrial') {
      industrialJobs += eJobs;
    }

    if (def.requiresRoad) {
      roadRequiredCount += 1;
      const connected = roadConnectedById
        ? Boolean(roadConnectedById[entity.id])
        : hasAdjacentRoad(entity.gx, entity.gz, entityMap);
      if (connected) {
        roadConnectedCount += 1;
      }
    }

    if (def.category === 'residential') residentialEntities.push(entity);
    if (def.category === 'industrial' || (def.pollution && def.pollution > 0)) {
      industrialEntities.push(entity);
    }
    if (def.happinessBonus > 0 && def.effectRadius > 0) serviceEntities.push(entity);
    if (def.healthcareBoost) healthEntities.push(entity);
    if (def.educationBoost) eduEntities.push(entity);
    if (def.safetyBoost) safetyEntities.push(entity);
    if (def.landValueBoost) landValueBoosters.push(entity);
  }

  // Utilities & Traffic
  const utilities = computeUtilityMetrics(entities, mapId, budgets, weather, unlockedResearch);
  const traffic = computeTrafficMetrics(
    entities,
    currentPopulation,
    unlockedResearch,
    weatherMods.trafficSpeedMultiplier
  );

  // Per-home coverage & environmental quality
  let serviceBonusTotal = 0;
  let pollutionTotal = 0;
  let homesCoveredByServices = 0;
  let healthSum = 0;
  let eduSum = 0;
  let safetySum = 0;
  let landValueSum = 0;

  const healthBudgetMult = 0.55 + (budgets.healthcare / 100) * 0.45;
  const eduBudgetMult = 0.55 + (budgets.education / 100) * 0.45;
  const safetyBudgetMult = 0.55 + (budgets.safety / 100) * 0.45;

  for (const home of residentialEntities) {
    let homeService = 0;
    let homePollution = 0;
    let homeHealth = 32;
    let homeEdu = 22;
    let homeSafety = 36;
    let homeLV = 42 + fiberLandBonus;

    const district = getDistrictForCell(home.gx, home.gz, districts);
    const ecoMult = district?.policies.ecoFriendly ? 0.72 : 1.0;

    for (const s of serviceEntities) {
      const sDef = BUILDING_CATALOG[s.type];
      const dist = gridDistance(home.gx, home.gz, s.gx, s.gz);
      if (dist <= sDef.effectRadius) {
        homeService += sDef.happinessBonus * (1 - dist / (sDef.effectRadius + 1));
      }
    }

    for (const ind of industrialEntities) {
      const iDef = BUILDING_CATALOG[ind.type];
      const rad = iDef.effectRadius || 3;
      const dist = gridDistance(home.gx, home.gz, ind.gx, ind.gz);
      if (dist <= rad) {
        const raw = Math.abs(iDef.pollution ?? iDef.happinessBonus * 4);
        homePollution += raw * 0.22 * (1 - dist / (rad + 1)) * greenResearchMult * ecoMult;
      }
    }

    for (const h of healthEntities) {
      const hDef = BUILDING_CATALOG[h.type];
      const dist = gridDistance(home.gx, home.gz, h.gx, h.gz);
      if (dist <= hDef.effectRadius) {
        homeHealth += (hDef.healthcareBoost ?? 0) * (1 - dist / (hDef.effectRadius + 1)) * healthBudgetMult;
      }
    }

    for (const ed of eduEntities) {
      const eDef = BUILDING_CATALOG[ed.type];
      const dist = gridDistance(home.gx, home.gz, ed.gx, ed.gz);
      if (dist <= eDef.effectRadius) {
        homeEdu += (eDef.educationBoost ?? 0) * (1 - dist / (eDef.effectRadius + 1)) * eduBudgetMult;
      }
    }

    for (const sf of safetyEntities) {
      const sDef = BUILDING_CATALOG[sf.type];
      const dist = gridDistance(home.gx, home.gz, sf.gx, sf.gz);
      if (dist <= sDef.effectRadius) {
        homeSafety += (sDef.safetyBoost ?? 0) * (1 - dist / (sDef.effectRadius + 1)) * safetyBudgetMult;
      }
    }

    for (const lv of landValueBoosters) {
      const lDef = BUILDING_CATALOG[lv.type];
      const dist = gridDistance(home.gx, home.gz, lv.gx, lv.gz);
      if (dist <= Math.max(2, lDef.effectRadius)) {
        homeLV += (lDef.landValueBoost ?? 0) * (1 - dist / (Math.max(2, lDef.effectRadius) + 1));
      }
    }

    homeLV -= homePollution * 1.4;
    if (homeService >= 3.0) homesCoveredByServices += 1;

    serviceBonusTotal += Math.min(30, homeService);
    pollutionTotal += Math.min(28, homePollution);
    healthSum += Math.min(100, Math.max(15, homeHealth - homePollution * 0.9));
    eduSum += Math.min(100, Math.max(12, homeEdu));
    safetySum += Math.min(100, Math.max(20, homeSafety));
    landValueSum += Math.min(100, Math.max(12, homeLV));
  }

  const resCount = residentialEntities.length;
  const avgServiceBonus = resCount > 0 ? serviceBonusTotal / resCount : serviceEntities.length * 2;
  const avgPollution = resCount > 0 ? pollutionTotal / resCount : 0;
  const health = resCount > 0 ? Math.round(healthSum / resCount) : healthEntities.length > 0 ? 75 : 50;
  const education = resCount > 0 ? Math.round(eduSum / resCount) : eduEntities.length > 0 ? 60 : 25;
  const safety = resCount > 0 ? Math.round(safetySum / resCount) : safetyEntities.length > 0 ? 75 : 50;
  const avgLandValue = resCount > 0 ? Math.round(landValueSum / resCount) : 45 + fiberLandBonus;

  const roadConnectedRatio =
    roadRequiredCount > 0 ? Math.round((roadConnectedCount / roadRequiredCount) * 100) : 100;

  const serviceCoverage =
    resCount > 0
      ? Math.round((homesCoveredByServices / resCount) * 100)
      : serviceEntities.length > 0
        ? 100
        : 0;

  const prelimEmployed = Math.min(currentPopulation, jobs);
  const employmentRate =
    currentPopulation > 0 ? Math.round((prelimEmployed / currentPopulation) * 100) : jobs > 0 ? 100 : 0;

  // Tax & utility happiness impacts
  const avgTax = (taxes.residential + taxes.commercial + taxes.industrial + taxes.office) / 4;
  const taxHappinessMod = (9 - avgTax) * 2.2;
  const utilityPenalty =
    (utilities.blackout ? 18 : 0) +
    (utilities.waterShortage ? 15 : 0) +
    (utilities.wasteOverflow ? 10 : 0);
  const trafficHappinessMod = totalRoads >= 6 ? (traffic.avgFlow - 72) * 0.14 : 0;
  const roadPenalty = roadRequiredCount > 0 ? (1 - roadConnectedRatio / 100) * 18 : 0;
  const unemploymentPenalty =
    currentPopulation > 20 && employmentRate < 65 ? (65 - employmentRate) * 0.25 : 0;
  const stagePride = (currentStage - 1) * 2.4;
  const globalServiceLift = Math.min(10, serviceEntities.length * 1.1);

  const rawHappiness =
    58 +
    avgServiceBonus +
    globalServiceLift +
    stagePride +
    taxHappinessMod +
    trafficHappinessMod +
    weatherMods.happinessDelta -
    avgPollution -
    utilityPenalty -
    roadPenalty -
    unemploymentPenalty;
  const happiness = Math.round(Math.max(12, Math.min(100, rawHappiness)));

  // Population growth / shrinkage
  let population = Math.min(currentPopulation, housingCapacity);
  let birthsToday = 0;
  let netMigrationToday = 0;

  if (advancePopulation) {
    const jobPull = jobs > 0 ? Math.min(1, (jobs + 14) / Math.max(1, housingCapacity)) : 0.5;
    const happinessPull = Math.max(0.32, Math.min(1.05, happiness / 66));
    const roadPull = Math.max(0.45, roadConnectedRatio / 100);
    const utilPull = utilities.blackout || utilities.waterShortage ? 0.6 : 1.0;

    const targetPop = Math.round(
      housingCapacity * Math.min(1, 0.38 + jobPull * 0.62) * happinessPull * roadPull * utilPull
    );

    if (targetPop > population) {
      const gap = targetPop - population;
      const growth = Math.max(1, Math.ceil(gap * 0.36));
      birthsToday = Math.max(0, Math.round(growth * 0.25));
      netMigrationToday = growth - birthsToday;
      population = Math.min(housingCapacity, population + growth);
    } else if (targetPop < population) {
      const gap = population - targetPop;
      const drop = Math.max(1, Math.ceil(gap * 0.25));
      netMigrationToday = -drop;
      population = Math.max(0, population - drop);
    }
  }

  const employed = Math.min(population, jobs);
  const finalEmploymentRate =
    population > 0 ? Math.round((employed / population) * 100) : jobs > 0 ? 100 : 0;

  const demand = computeCityDemand({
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
  });

  const economy = computeEconomyBreakdown({
    entities,
    districts,
    population,
    housingCapacity,
    jobs,
    happiness,
    trafficFlow: traffic.avgFlow,
    taxes,
    budgets,
    loans,
    utilities,
    unlockedResearch,
    stage: currentStage,
    roadConnectedById,
  });

  const children = Math.round(population * 0.17);
  const students = Math.round(population * (0.1 + (education / 100) * 0.08));
  const seniors = Math.round(population * 0.14);
  const workers = Math.max(0, population - children - students - seniors);
  const avgHouseholdIncome = Math.round(32000 + education * 340 + avgLandValue * 280);

  return {
    population,
    housingCapacity,
    jobs,
    employed,
    employmentRate: finalEmploymentRate,
    happiness,
    health,
    education,
    safety,
    avgLandValue,
    roadConnectedRatio,
    pollutionImpact: Math.round(avgPollution),
    serviceCoverage,
    totalBuildings,
    totalRoads,
    cityValue,
    economy,
    demand,
    utilities,
    traffic,
    groups: {
      children,
      students,
      workers,
      seniors,
      educatedRatio: education,
      avgHouseholdIncome,
      birthsToday,
      netMigrationToday,
    },
  };
}
