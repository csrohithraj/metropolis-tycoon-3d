import { BUILDING_CATALOG } from '../data/buildings';
import {
  District,
  EconomyBreakdown,
  Loan,
  PlacedEntity,
  ServiceBudgets,
  TaxRates,
  UtilityMetrics,
} from '../types/game';
import { buildEntityMap, hasAdjacentRoad } from './grid';
import { getDistrictForCell } from './districts';

export interface EconomyInputs {
  entities: PlacedEntity[];
  districts: District[];
  population: number;
  housingCapacity: number;
  jobs: number;
  happiness: number;
  trafficFlow: number;
  taxes: TaxRates;
  budgets: ServiceBudgets;
  loans: Loan[];
  utilities: UtilityMetrics;
  unlockedResearch: string[];
  stage: number;
  /** Optional freeform road-access override keyed by entity.id */
  roadConnectedById?: Record<string, boolean>;
}

export function computeEconomyBreakdown(input: EconomyInputs): EconomyBreakdown {
  const {
    entities,
    districts,
    population,
    housingCapacity,
    jobs,
    happiness,
    trafficFlow,
    taxes,
    budgets,
    loans,
    utilities,
    unlockedResearch,
    stage,
    roadConnectedById,
  } = input;

  const entityMap = buildEntityMap(entities);

  const happinessFactor = Math.max(0.55, Math.min(1.28, 0.58 + (happiness / 100) * 0.68));
  const stageBonus = stage >= 6 ? 1.1 : 1.0;
  const renewalBonus = unlockedResearch.includes('urban_renewal') ? 1.08 : 1.0;
  const tourismResearch = unlockedResearch.includes('eco_tourism') ? 1.45 : 1.0;
  const officeResearch = unlockedResearch.includes('civic_fiber') ? 1.15 : 1.0;
  const comTrafficResearch = unlockedResearch.includes('smart_traffic') ? 1.08 : 1.0;

  const workerRatio = jobs > 0 ? Math.min(1, population / Math.max(1, jobs)) : 0;
  const laborFactor = 0.48 + 0.52 * workerRatio;
  const trafficPenalty = 0.72 + (trafficFlow / 100) * 0.28;
  const utilityPenalty =
    (utilities.blackout ? 0.68 : 1.0) * (utilities.waterShortage ? 0.75 : 1.0);

  let residentialTaxWeight = 0;
  let totalResCapacity = 0;
  let commercialIncome = 0;
  let industrialIncome = 0;
  let officeIncome = 0;
  let tourismIncome = 0;

  let buildingUpkeep = 0;
  let roadMaintenance = 0;
  let utilityExpenses = 0;
  let serviceExpenses = 0;
  let transportExpenses = 0;

  for (const entity of entities) {
    const def = BUILDING_CATALOG[entity.type];
    const lvlScale = 1 + (entity.level - 1) * 0.45;
    const district = getDistrictForCell(entity.gx, entity.gz, districts);
    const districtTaxMod = district ? district.policies.taxDelta : 0;

    // Expense categorization scaled by active service budgets
    if (def.isRoad || def.isRail) {
      roadMaintenance += def.upkeep;
    } else if (
      def.serviceType === 'utility_power' ||
      def.serviceType === 'utility_water' ||
      def.serviceType === 'utility_waste'
    ) {
      utilityExpenses += def.upkeep * (budgets.utilities / 100);
    } else if (
      def.serviceType === 'transit_bus' ||
      def.serviceType === 'transit_metro' ||
      def.serviceType === 'transit_rail'
    ) {
      const freeTransitMult = district?.policies.freeTransit ? 1.25 : 1.0;
      transportExpenses += def.upkeep * (budgets.transport / 100) * freeTransitMult;
    } else if (def.serviceType === 'clinic' || def.serviceType === 'hospital') {
      serviceExpenses += def.upkeep * (budgets.healthcare / 100);
    } else if (def.serviceType === 'school' || def.serviceType === 'university' || def.serviceType === 'culture') {
      serviceExpenses += def.upkeep * (budgets.education / 100);
    } else if (def.serviceType === 'police' || def.serviceType === 'fire' || def.serviceType === 'city_hall') {
      serviceExpenses += def.upkeep * (budgets.safety / 100);
    } else {
      buildingUpkeep += def.upkeep * (1 + (entity.level - 1) * 0.25);
    }

    const connected =
      !def.requiresRoad ||
      (roadConnectedById ? Boolean(roadConnectedById[entity.id]) : hasAdjacentRoad(entity.gx, entity.gz, entityMap));
    const roadFactor = connected ? 1.0 : 0.4;

    if (def.category === 'residential') {
      const taxRate = Math.max(4, Math.min(24, taxes.residential + districtTaxMod)) / 9;
      totalResCapacity += def.housing * lvlScale;
      residentialTaxWeight += def.housing * lvlScale * def.taxIncome * roadFactor * taxRate;
    } else if (def.category === 'commercial') {
      const isOffice = entity.type.startsWith('office') || entity.type === 'corporate_skyscraper';
      if (isOffice) {
        const taxRate = Math.max(4, Math.min(24, taxes.office + districtTaxMod)) / 9;
        officeIncome +=
          def.taxIncome * lvlScale * roadFactor * laborFactor * happinessFactor * officeResearch * taxRate;
      } else {
        const taxRate = Math.max(4, Math.min(24, taxes.commercial + districtTaxMod)) / 9;
        commercialIncome +=
          def.taxIncome *
          lvlScale *
          roadFactor *
          laborFactor *
          happinessFactor *
          trafficPenalty *
          comTrafficResearch *
          taxRate;
      }
    } else if (def.category === 'industrial') {
      const taxRate = Math.max(4, Math.min(24, taxes.industrial + districtTaxMod)) / 9;
      industrialIncome +=
        def.taxIncome * lvlScale * roadFactor * (0.5 + 0.5 * workerRatio) * trafficPenalty * taxRate;
    } else if (def.taxIncome > 0) {
      tourismIncome += def.taxIncome * roadFactor * happinessFactor;
    }

    if (def.tourismValue) {
      const distTour = district?.policies.tourismFocus ? 1.35 : 1.0;
      tourismIncome += def.tourismValue * 2.4 * happinessFactor * distTour;
    }
  }

  const occupancyRatio = totalResCapacity > 0 ? Math.min(1, population / totalResCapacity) : 0;
  const effPopFactor = housingCapacity > 0 ? occupancyRatio : 0;

  const residentialTax = Math.round(
    residentialTaxWeight * effPopFactor * happinessFactor * utilityPenalty * renewalBonus * stageBonus
  );
  const roundedCom = Math.round(commercialIncome * utilityPenalty * renewalBonus * stageBonus);
  const roundedInd = Math.round(industrialIncome * utilityPenalty * renewalBonus);
  const roundedOff = Math.round(officeIncome * utilityPenalty * renewalBonus * stageBonus);
  const roundedTour = Math.round(tourismIncome * tourismResearch * stageBonus);

  const rBuild = Math.round(buildingUpkeep);
  const rRoad = Math.round(roadMaintenance);
  const rUtil = Math.round(utilityExpenses);
  const rServ = Math.round(serviceExpenses);
  const rTran = Math.round(transportExpenses);
  const rLoan = Math.round(loans.reduce((sum, l) => sum + l.dailyPayment, 0));

  const totalIncome = residentialTax + roundedCom + roundedInd + roundedOff + roundedTour;
  const maintenanceCost = rBuild + rRoad + rUtil + rServ + rTran + rLoan;
  const netIncome = totalIncome - maintenanceCost;

  return {
    residentialTax,
    commercialIncome: roundedCom,
    industrialIncome: roundedInd,
    officeIncome: roundedOff,
    tourismIncome: roundedTour,
    totalIncome,
    buildingUpkeep: rBuild,
    roadMaintenance: rRoad,
    utilityExpenses: rUtil,
    serviceExpenses: rServ,
    transportExpenses: rTran,
    loanPayments: rLoan,
    maintenanceCost,
    netIncome,
    taxEfficiency: Number((happinessFactor * renewalBonus * stageBonus).toFixed(2)),
  };
}
