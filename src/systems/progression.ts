import { STAGES, getStageDefinition } from '../data/stages';
import { MISSIONS } from '../data/missions';
import { getScenarioDefinition } from '../data/scenarios';
import {
  CityMetrics,
  District,
  MissionStatus,
  PlacedEntity,
  StageProgressInfo,
  StageRequirement,
} from '../types/game';
import { BUILDING_CATALOG } from '../data/buildings';

export function evaluateStageProgress(
  currentStage: number,
  metrics: CityMetrics,
  totalRevenue: number,
  money: number
): StageProgressInfo {
  const currentDef = getStageDefinition(currentStage);
  const nextDef = currentStage < STAGES.length ? getStageDefinition(currentStage + 1) : null;

  if (!nextDef) {
    return {
      currentStage: currentDef,
      nextStage: null,
      progressPercent: 100,
      requirements: [],
      isMaxStage: true,
    };
  }

  const requirements: StageRequirement[] = [];
  if (nextDef.minPopulation > 0) {
    requirements.push({
      id: 'pop',
      label: 'Population',
      current: metrics.population,
      target: nextDef.minPopulation,
      met: metrics.population >= nextDef.minPopulation,
      format: 'number',
    });
  }
  if (nextDef.minBuildings > 0) {
    requirements.push({
      id: 'buildings',
      label: 'Buildings',
      current: metrics.totalBuildings,
      target: nextDef.minBuildings,
      met: metrics.totalBuildings >= nextDef.minBuildings,
      format: 'number',
    });
  }
  if (nextDef.minHappiness > 0) {
    requirements.push({
      id: 'happiness',
      label: 'Happiness',
      current: metrics.happiness,
      target: nextDef.minHappiness,
      met: metrics.happiness >= nextDef.minHappiness,
      format: 'percent',
    });
  }
  if (nextDef.minCashEarned > 0) {
    requirements.push({
      id: 'revenue',
      label: 'Total Revenue',
      current: Math.round(totalRevenue),
      target: nextDef.minCashEarned,
      met: totalRevenue >= nextDef.minCashEarned,
      format: 'currency',
    });
  }
  if (nextDef.minCashBalance > 0) {
    requirements.push({
      id: 'balance',
      label: 'Treasury',
      current: Math.round(money),
      target: nextDef.minCashBalance,
      met: money >= nextDef.minCashBalance,
      format: 'currency',
    });
  }

  const sum = requirements.reduce((acc, req) => acc + Math.min(1, req.current / Math.max(1, req.target)), 0);
  const progressPercent = requirements.length > 0 ? Math.round((sum / requirements.length) * 100) : 100;

  return {
    currentStage: currentDef,
    nextStage: nextDef,
    progressPercent,
    requirements,
    isMaxStage: false,
  };
}

export function checkNextStageUnlock(
  currentStage: number,
  metrics: CityMetrics,
  totalRevenue: number,
  money: number
): number | null {
  if (currentStage >= STAGES.length) return null;
  const info = evaluateStageProgress(currentStage, metrics, totalRevenue, money);
  if (info.nextStage && info.requirements.every((r) => r.met)) {
    return info.nextStage.stage;
  }
  return null;
}

export function evaluateMissions(
  metrics: CityMetrics,
  entities: PlacedEntity[],
  districts: District[],
  completedMissions: string[]
): MissionStatus[] {
  const transitCount = entities.filter((e) => {
    const st = BUILDING_CATALOG[e.type].serviceType;
    return st === 'transit_bus' || st === 'transit_metro' || st === 'transit_rail';
  }).length;

  const powerReady = metrics.utilities.powerProduced > 0 && !metrics.utilities.blackout;
  const waterReady = metrics.utilities.waterProduced > 0 && !metrics.utilities.waterShortage;

  return MISSIONS.map((m) => {
    let current = 0;
    switch (m.id) {
      case 'tut_roads':
        current = metrics.totalRoads;
        break;
      case 'tut_homes':
        current = metrics.population;
        break;
      case 'tut_utilities':
        current = (powerReady ? 1 : 0) + (waterReady ? 1 : 0);
        break;
      case 'car_jobs':
        current = metrics.jobs;
        break;
      case 'car_pop_250':
      case 'car_pop_750':
        current = metrics.population;
        break;
      case 'eco_profit_1500':
        current = Math.max(0, metrics.economy.netIncome);
        break;
      case 'eco_value_200k':
        current = metrics.cityValue;
        break;
      case 'tr_transit':
        current = transitCount;
        break;
      case 'tr_flow':
        current = metrics.totalRoads >= 12 ? metrics.traffic.avgFlow : 0;
        break;
      case 'env_green':
        current = metrics.utilities.powerProduced > 0 ? metrics.utilities.renewableShare : 0;
        break;
      case 'cre_district':
        current = districts.length;
        break;
      default:
        current = 0;
    }

    const claimed = completedMissions.includes(m.id);
    const completed = claimed || current >= m.target;
    return { id: m.id, current, target: m.target, completed, claimed };
  });
}

export function evaluateScenarioVictory(
  scenarioId: string | null,
  metrics: CityMetrics,
  money: number
): { completed: boolean; goals: Array<{ id: string; label: string; current: number; target: number; met: boolean }> } {
  const def = getScenarioDefinition(scenarioId);
  if (!def) return { completed: false, goals: [] };

  const goals = def.goals.map((g) => {
    let current = 0;
    if (g.metric === 'population') current = metrics.population;
    else if (g.metric === 'happiness') current = metrics.happiness;
    else if (g.metric === 'trafficFlow') current = metrics.traffic.avgFlow;
    else if (g.metric === 'money') current = money;
    else if (g.metric === 'renewableShare') current = metrics.utilities.renewableShare;
    else if (g.metric === 'netIncome') current = metrics.economy.netIncome;
    return { id: g.id, label: g.label, current, target: g.target, met: current >= g.target };
  });

  return {
    completed: goals.length > 0 && goals.every((g) => g.met),
    goals,
  };
}
