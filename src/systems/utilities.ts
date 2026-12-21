import { BUILDING_CATALOG } from '../data/buildings';
import { MapId, PlacedEntity, ServiceBudgets, UtilityMetrics, WeatherKind } from '../types/game';
import { sampleTileTerrain } from './terrain';
import { getWeatherModifiers } from './weather';

export function computeUtilityMetrics(
  entities: PlacedEntity[],
  mapId: MapId,
  budgets: ServiceBudgets,
  weather: WeatherKind,
  unlockedResearch: string[]
): UtilityMetrics {
  const weatherMods = getWeatherModifiers(weather);
  const utilityEfficiency = 0.55 + (budgets.utilities / 100) * 0.45; // 50% budget -> 0.775, 100% -> 1.0, 150% -> 1.225
  const powerDemandMult = unlockedResearch.includes('smart_grid') ? 0.82 : 1.0;
  const waterDemandMult = unlockedResearch.includes('green_building') ? 0.88 : 1.0;
  const renewableBoost = unlockedResearch.includes('solar_subsidy') ? 1.3 : 1.0;

  let renewablePower = 0;
  let fossilPower = 0;
  let powerDemand = 0;
  let waterProduced = 0;
  let waterDemand = 0;
  let wasteProduced = 0;
  let wasteCapacity = 0;

  for (const e of entities) {
    const def = BUILDING_CATALOG[e.type];
    const lvlScale = 1 + (e.level - 1) * 0.35;

    if (def.powerProduction) {
      if (e.type === 'wind_turbine') {
        const elev = sampleTileTerrain(e.gx, e.gz, mapId).height;
        const heightBonus = 1 + Math.max(0, elev) * 0.08;
        renewablePower += def.powerProduction * heightBonus * weatherMods.windMultiplier * renewableBoost * utilityEfficiency;
      } else if (e.type === 'solar_farm') {
        renewablePower += def.powerProduction * weatherMods.solarMultiplier * renewableBoost * utilityEfficiency;
      } else {
        fossilPower += def.powerProduction * utilityEfficiency;
      }
    }

    if (def.powerDemand) {
      powerDemand += def.powerDemand * lvlScale * powerDemandMult;
    }

    if (def.waterProduction) {
      waterProduced += def.waterProduction * utilityEfficiency;
    }
    if (def.waterDemand) {
      waterDemand += def.waterDemand * lvlScale * waterDemandMult;
    }

    if (def.wasteCapacity) {
      wasteCapacity += def.wasteCapacity * utilityEfficiency;
    }
    if (def.wasteProduction) {
      wasteProduced += def.wasteProduction * lvlScale;
    }
  }

  const powerProduced = Math.round(renewablePower + fossilPower);
  const roundedPowerDemand = Math.round(powerDemand);
  const roundedWaterProd = Math.round(waterProduced);
  const roundedWaterDem = Math.round(waterDemand);
  const roundedWasteProd = Math.round(wasteProduced);
  const roundedWasteCap = Math.round(wasteCapacity);

  const renewableShare = powerProduced > 0 ? Math.round((renewablePower / powerProduced) * 100) : 0;
  const powerRatio = roundedPowerDemand > 0 ? powerProduced / roundedPowerDemand : powerProduced > 0 ? 2 : 1;
  const waterRatio = roundedWaterDem > 0 ? roundedWaterProd / roundedWaterDem : roundedWaterProd > 0 ? 2 : 1;
  const wasteRatio = roundedWasteProd > 0 ? roundedWasteCap / roundedWasteProd : roundedWasteCap > 0 ? 2 : 1;

  return {
    powerProduced,
    powerDemand: roundedPowerDemand,
    powerRatio: Number(Math.min(2, powerRatio).toFixed(2)),
    renewableShare,
    waterProduced: roundedWaterProd,
    waterDemand: roundedWaterDem,
    waterRatio: Number(Math.min(2, waterRatio).toFixed(2)),
    wasteProduced: roundedWasteProd,
    wasteCapacity: roundedWasteCap,
    wasteRatio: Number(Math.min(2, wasteRatio).toFixed(2)),
    blackout: roundedPowerDemand > 0 && powerProduced < roundedPowerDemand,
    waterShortage: roundedWaterDem > 0 && roundedWaterProd < roundedWaterDem,
    wasteOverflow: roundedWasteProd > 8 && roundedWasteCap < roundedWasteProd,
  };
}
