import type { BuildingCategory, BuildingTypeId, DemandState, ZoneType } from '../types/game';

export function getGrowthBuildingId(day: number, locationId: string): string {
  return `zg_${day}_${locationId}`;
}

export function zoneHasDemand(zone: ZoneType, demand: DemandState): boolean {
  if (zone === 'res_low' || zone === 'res_med' || zone === 'res_high') return demand.residential >= -5;
  if (zone === 'com_low' || zone === 'com_high' || zone === 'mixed_use') return demand.commercial >= -5;
  if (zone === 'office') return demand.office >= -5;
  if (zone === 'ind_light' || zone === 'ind_heavy' || zone === 'ind_logistics') return demand.industrial >= -5;
  return false;
}

export function buildingHasDemand(
  zone: ZoneType | undefined,
  category: BuildingCategory,
  demand: DemandState,
  buildingType?: BuildingTypeId
): boolean {
  if (zone && zone !== 'none') return zoneHasDemand(zone, demand);

  switch (category) {
    case 'residential':
      return demand.residential >= -5;
    case 'commercial':
      return buildingType === 'office_block' ||
        buildingType === 'office_tower' ||
        buildingType === 'corporate_skyscraper'
        ? demand.office >= -5
        : demand.commercial >= -5;
    case 'industrial':
      return demand.industrial >= -5;
    default:
      return false;
  }
}
