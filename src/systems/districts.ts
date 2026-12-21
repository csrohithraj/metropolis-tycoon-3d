import { BUILDING_CATALOG } from '../data/buildings';
import { District, PlacedEntity } from '../types/game';
import { cellKey } from './grid';

export interface DistrictSummary {
  district: District;
  cellCount: number;
  buildings: number;
  population: number;
  jobs: number;
  avgLevel: number;
}

export function getDistrictForCell(gx: number, gz: number, districts: District[]): District | undefined {
  const k = cellKey(gx, gz);
  return districts.find((d) => d.cells.includes(k));
}

export function computeDistrictSummaries(
  districts: District[],
  entities: PlacedEntity[]
): DistrictSummary[] {
  return districts.map((district) => {
    const cellSet = new Set(district.cells);
    let buildings = 0;
    let population = 0;
    let jobs = 0;
    let levelSum = 0;

    for (const e of entities) {
      if (!cellSet.has(cellKey(e.gx, e.gz))) continue;
      const def = BUILDING_CATALOG[e.type];
      if (def.isRoad || def.isRail || def.isDecor) continue;
      const lvlMult = 1 + (e.level - 1) * 0.45;
      buildings += 1;
      population += Math.round(def.housing * lvlMult);
      jobs += Math.round(def.jobs * lvlMult);
      levelSum += e.level;
    }

    return {
      district,
      cellCount: district.cells.length,
      buildings,
      population,
      jobs,
      avgLevel: buildings > 0 ? Number((levelSum / buildings).toFixed(1)) : 1,
    };
  });
}
