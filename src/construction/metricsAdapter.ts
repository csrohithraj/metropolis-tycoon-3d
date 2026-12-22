import { BUILDING_CATALOG } from '../data/buildings';
import { getBuildingFootprint } from '../data/buildingFootprints';
import { getRoadProfile } from '../data/roadProfiles';
import {
  BuildingTypeId,
  CityMetrics,
  DemandState,
  District,
  Loan,
  MapId,
  PlacedEntity,
  ServiceBudgets,
  TaxRates,
  UtilityMetrics,
  WeatherKind,
  ZoneType,
} from '../types/game';
import { PlacedBuilding, RoadNetwork, UrbanPlot } from '../types/construction';
import { worldToGrid } from '../systems/grid';
import { calculateCityMetrics } from '../systems/population';
import { sampleTerrainWorld } from '../systems/terrain';
import { findNearestRoadForBuilding } from './footprintValidation';
import { EnvironmentState } from '../types/terrain';
import { getEnvironmentInfrastructureImpact } from '../terrain/environmentSim';

/**
 * Converts a PlacedBuilding[] + RoadNetwork into lightweight synthetic PlacedEntity[]
 * so existing economy, utilities, population, and progression modules work seamlessly
 * with real continuous road lengths and real building footprints.
 */
export function buildingsToSyntheticEntities(buildings: PlacedBuilding[]): PlacedEntity[] {
  return buildings.map((b) => {
    const cell = worldToGrid(b.x, b.z) ?? { gx: 24, gz: 24 };
    const gx = cell.gx;
    const gz = cell.gz;
    const rot = ((((Math.round(b.angle / (Math.PI / 2)) % 4) + 4) % 4) as 0 | 1 | 2 | 3);
    return {
      id: b.id,
      type: b.type,
      gx,
      gz,
      rotation: rot,
      variant: b.variant,
      level: b.level,
      builtDay: b.builtDay,
      builtAt: b.builtAt,
      zonedOrigin: b.zonedOrigin,
      isBridge: b.isBridge,
    };
  });
}

export interface FreeformMetricsInput {
  roadNetwork: RoadNetwork;
  buildings: PlacedBuilding[];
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
  environment?: EnvironmentState;
}

/**
 * Computes complete CityMetrics directly from Stage 1 freeform structures:
 * - Road count, capacity, maintenance, and per-segment congestion come from actual spline lengths
 * - Building road-access checks use real street-proximity (connectedRoadId / findNearestRoadForBuilding)
 * - Land value, utilities, happiness, population, economy, and demand remain 100% real
 */
export function calculateFreeformCityMetrics(input: FreeformMetricsInput): CityMetrics {
  const {
    roadNetwork,
    buildings,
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
    environment,
  } = input;

  const syntheticBuildings = buildingsToSyntheticEntities(buildings);
  const segList = Object.values(roadNetwork.segments).filter((s) => s.type !== 'rail_track');
  const railList = Object.values(roadNetwork.segments).filter((s) => s.type === 'rail_track');

  // Build exact freeform road-access map so population, happiness, and taxes
  // NEVER falsely penalize buildings connected to spline roads!
  const roadConnectedById: Record<string, boolean> = {};
  let roadReq = 0;
  let roadConn = 0;
  for (const b of buildings) {
    const def = BUILDING_CATALOG[b.type];
    const hasRoad =
      Boolean(b.connectedRoadId && roadNetwork.segments[b.connectedRoadId]) ||
      Boolean(findNearestRoadForBuilding(b.x, b.z, roadNetwork));
    roadConnectedById[b.id] = hasRoad;
    if (def?.requiresRoad) {
      roadReq += 1;
      if (hasRoad) roadConn += 1;
    }
  }
  const roadConnectedRatio = roadReq > 0 ? Math.round((roadConn / roadReq) * 100) : 100;

  const baseMetrics = calculateCityMetrics({
    entities: syntheticBuildings,
    districts,
    currentPopulation,
    currentStage,
    mapId,
    taxes,
    budgets,
    loans,
    weather,
    unlockedResearch,
    advancePopulation,
    roadConnectedById,
  });

  // Compute exact road upkeep, length-equivalent tile count, and demand-driven per-segment congestion
  let totalLength = 0;
  let totalRoadUpkeep = 0;
  let weightedFlowSum = 0;
  let congestedCount = 0;
  let roadValue = 0;
  const roadCongestion: Record<string, number> = {};

  const transportBudgetMult = 0.65 + (budgets.transport / 100) * 0.35;
  const envImpact = environment ? getEnvironmentInfrastructureImpact(environment) : null;
  const envTrafficMult = envImpact ? envImpact.trafficSpeedMult : 1.0;
  const transitRelief = Math.min(0.45, baseMetrics.traffic.transitCoverage / 180);
  const cityTripFactor = Math.max(0.15, (baseMetrics.population + baseMetrics.jobs * 0.75) / Math.max(1, segList.length * 14));

  for (const seg of segList) {
    const profile = getRoadProfile(seg.type);
    totalLength += seg.length;
    totalRoadUpkeep += seg.length * profile.upkeepPerUnit * (seg.isBridge ? 1.35 : 1.0);
    roadValue += Math.round(seg.length * profile.costPerUnit);

    // Sum actual trip generation from buildings served by this street segment
    let segTripWeight = 0;
    for (const b of buildings) {
      if (b.connectedRoadId !== seg.id) continue;
      const bDef = BUILDING_CATALOG[b.type];
      const lvl = 1 + (b.level - 1) * 0.45;
      segTripWeight += (bDef.housing * 0.16 + bDef.jobs * 0.22) * lvl;
    }
    const segLoad = cityTripFactor * 1.4 + segTripWeight;
    const capacity = Math.max(
      8,
      profile.baseCapacity * (seg.laneCount / Math.max(1, profile.defaultLanes)) * seg.widthScale * transportBudgetMult
    );
    const congestion = Math.max(0, Math.min(1, (segLoad * (1 - transitRelief)) / (capacity * envTrafficMult)));
    roadCongestion[seg.id] = Number(congestion.toFixed(2));
    if (congestion > 0.65) congestedCount += 1;
    weightedFlowSum += (1 - congestion * 0.85) * 100 * seg.length;
  }

  for (const rseg of railList) {
    const profile = getRoadProfile(rseg.type);
    totalRoadUpkeep += rseg.length * profile.upkeepPerUnit;
    roadValue += Math.round(rseg.length * profile.costPerUnit);
  }

  const roadMaint = Math.round(totalRoadUpkeep * (budgets.transport / 100));
  const roadDiff = roadMaint - baseMetrics.economy.roadMaintenance;
  const avgFlow = totalLength > 0 ? Math.round(weightedFlowSum / totalLength) : 100;
  const equivRoadTiles = Math.round(totalLength / 2);

  const adjustedUtilities = envImpact
    ? (() => {
        const powerDemand = Math.round(baseMetrics.utilities.powerDemand * envImpact.powerDemandMult);
        const waterDemand = Math.round(baseMetrics.utilities.waterDemand * envImpact.waterDemandMult);
        const waterProduced = Math.round(baseMetrics.utilities.waterProduced * envImpact.waterSupplyMult);
        return {
          ...baseMetrics.utilities,
          powerDemand,
          waterDemand,
          waterProduced,
          blackout: powerDemand > 0 && baseMetrics.utilities.powerProduced < powerDemand,
          waterShortage: waterDemand > 0 && waterProduced < waterDemand,
        };
      })()
    : baseMetrics.utilities;

  return {
    ...baseMetrics,
    totalRoads: Math.max(segList.length, equivRoadTiles),
    roadConnectedRatio,
    cityValue: baseMetrics.cityValue + roadValue,
    utilities: adjustedUtilities,
    economy: {
      ...baseMetrics.economy,
      roadMaintenance: roadMaint,
      maintenanceCost: baseMetrics.economy.maintenanceCost + roadDiff,
      netIncome: baseMetrics.economy.netIncome - roadDiff,
    },
    traffic: {
      ...baseMetrics.traffic,
      avgFlow,
      congestedRoads: congestedCount,
      roadCongestion,
    },
  };
}

export interface BuildingLocalStats {
  roadConnected: boolean;
  localHappinessBonus: number;
  localPollutionPenalty: number;
  localLandValue: number;
  effectiveRevenue: number;
  effectivePop: number;
  effectiveJobs: number;
}

export function getFreeformBuildingLocalStats(
  target: PlacedBuilding,
  buildings: PlacedBuilding[],
  network: RoadNetwork
): BuildingLocalStats {
  const def = BUILDING_CATALOG[target.type];
  const lvlScale = 1 + (target.level - 1) * 0.45;
  const roadConnected =
    !def.requiresRoad ||
    Boolean(target.connectedRoadId && network.segments[target.connectedRoadId]) ||
    Boolean(findNearestRoadForBuilding(target.x, target.z, network));

  let localHappinessBonus = 0;
  let localPollutionPenalty = 0;
  let localLandValue = 42;

  for (const other of buildings) {
    if (other.id === target.id) continue;
    const oDef = BUILDING_CATALOG[other.type];
    const radiusWorld = oDef.effectRadius * 2;
    if (radiusWorld <= 0) continue;
    const dist = Math.hypot(target.x - other.x, target.z - other.z);
    if (dist <= radiusWorld) {
      const falloff = 1 - dist / (radiusWorld + 2);
      if (oDef.happinessBonus > 0) localHappinessBonus += oDef.happinessBonus * falloff;
      else if (oDef.happinessBonus < 0) localPollutionPenalty += Math.abs(oDef.happinessBonus) * falloff;
      if (oDef.landValueBoost) localLandValue += oDef.landValueBoost * falloff;
      if (oDef.pollution && oDef.pollution > 0) localLandValue -= oDef.pollution * 0.25 * falloff;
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

function pickBuildingForZone(
  zone: ZoneType,
  stage: number,
  seed: number
): BuildingTypeId | null {
  switch (zone) {
    case 'res_low':
      return seed % 3 === 0 ? 'suburban_home' : 'house_small';
    case 'res_med':
      return stage >= 3 && seed % 2 === 0 ? 'apartment_complex' : 'res_medium';
    case 'res_high':
      return stage >= 5 && seed % 3 === 0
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
 * Grows footprint-matched, street-facing buildings on empty zoned UrbanPlots
 * and upgrades mature buildings Lv 1 -> 2 -> 3 when city utilities & happiness permit.
 */
export function runFreeformZoneGrowthTick(input: {
  plots: UrbanPlot[];
  buildings: PlacedBuilding[];
  roadNetwork: RoadNetwork;
  demand: DemandState;
  utilities: UtilityMetrics;
  stage: number;
  day: number;
  happiness: number;
  mapId: MapId;
  unlockedResearch: string[];
}): { plots: UrbanPlot[]; buildings: PlacedBuilding[]; spawned: number; upgraded: number } {
  const {
    plots,
    buildings,
    roadNetwork,
    demand,
    utilities,
    stage,
    day,
    happiness,
    mapId,
    unlockedResearch,
  } = input;

  const nextPlots = plots.map((p) => ({ ...p }));
  const nextBuildings = [...buildings];
  let spawned = 0;
  let upgraded = 0;

  if (!utilities.blackout && !utilities.waterShortage && nextPlots.length > 0) {
    const maxSpawn = unlockedResearch.includes('urban_renewal') ? 4 : 3;
    const startIdx = (day * 7) % nextPlots.length;

    for (let i = 0; i < nextPlots.length && spawned < maxSpawn; i++) {
      const plot = nextPlots[(startIdx + i) % nextPlots.length];
      if (plot.zone === 'none' || plot.buildingId) continue;
      if (!roadNetwork.segments[plot.roadSegmentId]) continue;
      if (!zoneMatchesDemand(plot.zone, demand)) continue;

      const picked = pickBuildingForZone(plot.zone, stage, day + i * 3);
      if (!picked) continue;

      const fp = getBuildingFootprint(picked);
      // Fit building footprint neatly inside the street-aligned plot
      const scaleW = Math.min(1, (plot.width - 0.14) / fp.width);
      const scaleD = Math.min(1, (plot.depth - 0.14) / fp.depth);
      const w = Number((fp.width * Math.max(0.7, scaleW)).toFixed(2));
      const d = Number((fp.depth * Math.max(0.7, scaleD)).toFixed(2));
      const groundY = Math.max(0.03, sampleTerrainWorld(plot.x, plot.z, mapId).height);

      const newBuilding: PlacedBuilding = {
        id: `zb_${day}_${spawned}_${Math.random().toString(36).slice(2, 6)}`,
        type: picked,
        x: plot.x,
        z: plot.z,
        y: Math.max(groundY, plot.y),
        angle: plot.angle,
        width: w,
        depth: d,
        footprintShape: fp.shape,
        variant: (day + i) % 4,
        level: 1,
        builtDay: day,
        builtAt: Date.now(),
        zonedOrigin: plot.zone,
        connectedRoadId: plot.roadSegmentId,
        plotId: plot.id,
      };
      nextBuildings.push(newBuilding);
      plot.buildingId = newBuilding.id;
      spawned += 1;
    }
  }

  // Upgrade mature well-served buildings up to Level 3
  if (!utilities.blackout && !utilities.waterShortage && happiness >= 60) {
    const threshold = happiness >= 76 ? 4 : 8;
    const maxUpgrades = 2;
    for (let i = 0; i < nextBuildings.length && upgraded < maxUpgrades; i++) {
      const b = nextBuildings[i];
      const def = BUILDING_CATALOG[b.type];
      if (!def?.isZoneGrowable) continue;
      if (b.level >= (def.maxLevel ?? 3)) continue;
      if (day - b.builtDay < threshold * b.level) continue;
      if (!b.connectedRoadId) continue;
      if ((i * 17 + day) % 10 !== 0 && (i * 17 + day) % 10 !== 3) continue;

      nextBuildings[i] = { ...b, level: (b.level + 1) as 1 | 2 | 3, builtAt: Date.now() };
      upgraded += 1;
    }
  }

  return { plots: nextPlots, buildings: nextBuildings, spawned, upgraded };
}
