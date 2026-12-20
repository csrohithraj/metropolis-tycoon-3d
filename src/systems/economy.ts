import { BUILDING_CATALOG } from '../data/buildings';
import { EconomyBreakdown, PlacedEntity } from '../types/game';
import { buildEntityMap, hasAdjacentRoad } from './grid';

export interface EconomyInputs {
  entities: PlacedEntity[];
  population: number;
  housingCapacity: number;
  jobs: number;
  happiness: number;
}

export function computeEconomyBreakdown(input: EconomyInputs): EconomyBreakdown {
  const { entities, population, housingCapacity, jobs, happiness } = input;
  const entityMap = buildEntityMap(entities);

  // Happiness scales tax/revenue efficiency smoothly (0.6x at 0%, 1.0x at 65%, 1.25x at 100%)
  const happinessFactor = Math.max(0.6, Math.min(1.25, 0.6 + (happiness / 100) * 0.65));

  // Labor factor ensures commercial/industrial buildings earn more when workers exist
  const workerRatio = jobs > 0 ? Math.min(1, population / Math.max(1, jobs)) : 0;
  const laborFactor = 0.45 + 0.55 * workerRatio;

  let residentialTaxWeight = 0;
  let totalResCapacity = 0;
  let commercialIncome = 0;
  let industrialIncome = 0;
  let landmarkIncome = 0;
  let maintenanceCost = 0;

  for (const entity of entities) {
    const def = BUILDING_CATALOG[entity.type];
    maintenanceCost += def.upkeep;

    const connected = !def.requiresRoad || hasAdjacentRoad(entity.gx, entity.gz, entityMap);
    const roadFactor = connected ? 1.0 : 0.4;

    if (def.category === 'residential') {
      totalResCapacity += def.housing;
      residentialTaxWeight += def.housing * def.taxIncome * roadFactor;
    } else if (def.category === 'commercial') {
      commercialIncome += def.taxIncome * roadFactor * laborFactor * happinessFactor;
    } else if (def.category === 'industrial') {
      industrialIncome += def.taxIncome * roadFactor * (0.5 + 0.5 * workerRatio);
    } else if (def.serviceType === 'landmark') {
      landmarkIncome += def.taxIncome * roadFactor * happinessFactor;
    }
  }

  const occupancyRatio = totalResCapacity > 0 ? Math.min(1, population / totalResCapacity) : 0;
  // Also factor housingCapacity sanity check
  const effectivePopFactor = housingCapacity > 0 ? occupancyRatio : 0;
  const residentialTax = Math.round(residentialTaxWeight * effectivePopFactor * happinessFactor);

  const roundedCom = Math.round(commercialIncome);
  const roundedInd = Math.round(industrialIncome);
  const roundedLandmark = Math.round(landmarkIncome);
  const roundedMaint = Math.round(maintenanceCost);

  const totalIncome = residentialTax + roundedCom + roundedInd + roundedLandmark;
  const netIncome = totalIncome - roundedMaint;

  return {
    residentialTax,
    commercialIncome: roundedCom,
    industrialIncome: roundedInd,
    landmarkIncome: roundedLandmark,
    totalIncome,
    maintenanceCost: roundedMaint,
    netIncome,
    taxEfficiency: Number(happinessFactor.toFixed(2)),
  };
}
