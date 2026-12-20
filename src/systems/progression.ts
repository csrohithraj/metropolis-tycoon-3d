import { STAGES, getStageDefinition } from '../data/stages';
import { CityMetrics, StageProgressInfo, StageRequirement } from '../types/game';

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

  const progressSum = requirements.reduce((acc, req) => {
    return acc + Math.min(1, req.current / Math.max(1, req.target));
  }, 0);

  const progressPercent =
    requirements.length > 0 ? Math.round((progressSum / requirements.length) * 100) : 100;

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
