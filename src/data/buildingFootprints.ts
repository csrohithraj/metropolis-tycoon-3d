import { BuildingTypeId } from '../types/game';
import { BuildingFootprintSpec } from '../types/construction';

export const BUILDING_FOOTPRINTS: Record<BuildingTypeId, BuildingFootprintSpec> = {
  // Roads / rail (fallback entries; handled by roadProfiles)
  road_small: { typeId: 'road_small', width: 2, depth: 2, height: 0.14, shape: 'rect', facadeStyle: 'landscape', frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.3, minPlotWidth: 2, minPlotDepth: 2 },
  road_straight: { typeId: 'road_straight', width: 2, depth: 2, height: 0.15, shape: 'rect', facadeStyle: 'landscape', frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.3, minPlotWidth: 2, minPlotDepth: 2 },
  road_avenue: { typeId: 'road_avenue', width: 2, depth: 2, height: 0.16, shape: 'rect', facadeStyle: 'landscape', frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.3, minPlotWidth: 2, minPlotDepth: 2 },
  road_boulevard: { typeId: 'road_boulevard', width: 2, depth: 2, height: 0.17, shape: 'rect', facadeStyle: 'landscape', frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.3, minPlotWidth: 2, minPlotDepth: 2 },
  road_oneway: { typeId: 'road_oneway', width: 2, depth: 2, height: 0.15, shape: 'rect', facadeStyle: 'landscape', frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.3, minPlotWidth: 2, minPlotDepth: 2 },
  road_highway: { typeId: 'road_highway', width: 2, depth: 2, height: 0.22, shape: 'rect', facadeStyle: 'landscape', frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.4, minPlotWidth: 2, minPlotDepth: 2 },
  road_onramp: { typeId: 'road_onramp', width: 2, depth: 2, height: 0.18, shape: 'rect', facadeStyle: 'landscape', frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.4, minPlotWidth: 2, minPlotDepth: 2 },
  road_offramp: { typeId: 'road_offramp', width: 2, depth: 2, height: 0.18, shape: 'rect', facadeStyle: 'landscape', frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.4, minPlotWidth: 2, minPlotDepth: 2 },
  road_pedestrian: { typeId: 'road_pedestrian', width: 2, depth: 2, height: 0.14, shape: 'rect', facadeStyle: 'landscape', frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.3, minPlotWidth: 2, minPlotDepth: 2 },
  road_intersection: { typeId: 'road_intersection', width: 2, depth: 2, height: 0.16, shape: 'rect', facadeStyle: 'landscape', frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.3, minPlotWidth: 2, minPlotDepth: 2 },
  rail_track: { typeId: 'rail_track', width: 2, depth: 2, height: 0.16, shape: 'rect', facadeStyle: 'landscape', frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.3, minPlotWidth: 2, minPlotDepth: 2 },

  // === RESIDENTIAL ===
  house_small: {
    typeId: 'house_small', width: 2.1, depth: 2.55, height: 1.55, shape: 'rect', facadeStyle: 'siding',
    frontSetback: 0.42, sideSetback: 0.28, foundationExtraDepth: 0.8, minPlotWidth: 2.2, minPlotDepth: 2.6,
    hasDriveway: true, hasLandscaping: true,
  },
  suburban_home: {
    typeId: 'suburban_home', width: 2.75, depth: 2.85, height: 2.05, shape: 'l_shape', facadeStyle: 'stucco',
    frontSetback: 0.45, sideSetback: 0.3, foundationExtraDepth: 0.9, minPlotWidth: 2.8, minPlotDepth: 3.0,
    hasDriveway: true, hasLandscaping: true, hasBalconies: true,
  },
  res_medium: {
    typeId: 'res_medium', width: 3.45, depth: 2.35, height: 3.3, shape: 'rect', facadeStyle: 'brick',
    frontSetback: 0.22, sideSetback: 0.1, foundationExtraDepth: 1.0, minPlotWidth: 3.4, minPlotDepth: 2.5,
    hasBalconies: true, hasRooftopMechanical: true,
  },
  apartment_complex: {
    typeId: 'apartment_complex', width: 3.8, depth: 3.25, height: 4.8, shape: 'courtyard', facadeStyle: 'modern_panel',
    frontSetback: 0.26, sideSetback: 0.18, foundationExtraDepth: 1.2, minPlotWidth: 3.8, minPlotDepth: 3.3,
    hasBalconies: true, hasRooftopMechanical: true, hasLandscaping: true,
  },
  apartment_large: {
    typeId: 'apartment_large', width: 2.95, depth: 2.75, height: 7.4, shape: 'tower_podium', facadeStyle: 'modern_panel',
    frontSetback: 0.28, sideSetback: 0.22, foundationExtraDepth: 1.4, minPlotWidth: 3.1, minPlotDepth: 2.9,
    hasBalconies: true, hasRooftopMechanical: true,
  },
  luxury_tower: {
    typeId: 'luxury_tower', width: 3.3, depth: 3.3, height: 10.8, shape: 'octagonal', facadeStyle: 'glass_curtain',
    frontSetback: 0.35, sideSetback: 0.25, foundationExtraDepth: 1.6, minPlotWidth: 3.4, minPlotDepth: 3.4,
    hasBalconies: true, hasRooftopMechanical: true, hasLandscaping: true,
  },

  // === COMMERCIAL ===
  shop_small: {
    typeId: 'shop_small', width: 2.2, depth: 1.95, height: 1.95, shape: 'rect', facadeStyle: 'retail_glass',
    frontSetback: 0.12, sideSetback: 0.08, foundationExtraDepth: 0.85, minPlotWidth: 2.2, minPlotDepth: 2.1,
    hasAwning: true, hasRooftopMechanical: true,
  },
  restaurant: {
    typeId: 'restaurant', width: 2.65, depth: 2.35, height: 2.1, shape: 'l_shape', facadeStyle: 'brick',
    frontSetback: 0.42, sideSetback: 0.16, foundationExtraDepth: 0.9, minPlotWidth: 2.7, minPlotDepth: 2.5,
    hasAwning: true, hasLandscaping: true,
  },
  commercial_block: {
    typeId: 'commercial_block', width: 3.9, depth: 2.7, height: 3.85, shape: 'stepped', facadeStyle: 'retail_glass',
    frontSetback: 0.16, sideSetback: 0.12, foundationExtraDepth: 1.1, minPlotWidth: 3.8, minPlotDepth: 2.8,
    hasAwning: true, hasRooftopMechanical: true,
  },
  mixed_use: {
    typeId: 'mixed_use', width: 3.65, depth: 2.95, height: 5.5, shape: 'tower_podium', facadeStyle: 'modern_panel',
    frontSetback: 0.18, sideSetback: 0.12, foundationExtraDepth: 1.2, minPlotWidth: 3.7, minPlotDepth: 3.0,
    hasAwning: true, hasBalconies: true, hasRooftopMechanical: true,
  },
  shopping_mall: {
    typeId: 'shopping_mall', width: 5.8, depth: 4.1, height: 3.8, shape: 'stepped', facadeStyle: 'retail_glass',
    frontSetback: 0.36, sideSetback: 0.28, foundationExtraDepth: 1.4, minPlotWidth: 5.6, minPlotDepth: 4.1,
    hasRooftopMechanical: true, hasLandscaping: true,
  },
  office_block: {
    typeId: 'office_block', width: 3.45, depth: 2.8, height: 5.9, shape: 'rect', facadeStyle: 'glass_curtain',
    frontSetback: 0.24, sideSetback: 0.18, foundationExtraDepth: 1.3, minPlotWidth: 3.5, minPlotDepth: 2.9,
    hasRooftopMechanical: true,
  },
  office_tower: {
    typeId: 'office_tower', width: 3.3, depth: 3.1, height: 9.4, shape: 'tower_podium', facadeStyle: 'glass_curtain',
    frontSetback: 0.32, sideSetback: 0.24, foundationExtraDepth: 1.6, minPlotWidth: 3.4, minPlotDepth: 3.2,
    hasRooftopMechanical: true,
  },
  corporate_skyscraper: {
    typeId: 'corporate_skyscraper', width: 4.1, depth: 3.8, height: 14.6, shape: 'stepped', facadeStyle: 'glass_dark',
    frontSetback: 0.4, sideSetback: 0.3, foundationExtraDepth: 2.0, minPlotWidth: 4.2, minPlotDepth: 4.0,
    hasHelipad: true, hasRooftopMechanical: true,
  },

  // === INDUSTRIAL ===
  warehouse: {
    typeId: 'warehouse', width: 4.6, depth: 2.9, height: 2.55, shape: 'industrial_hall', facadeStyle: 'concrete_industrial',
    frontSetback: 0.35, sideSetback: 0.22, foundationExtraDepth: 1.2, minPlotWidth: 4.6, minPlotDepth: 3.0,
    hasRooftopMechanical: true,
  },
  factory_small: {
    typeId: 'factory_small', width: 3.7, depth: 3.1, height: 2.85, shape: 'industrial_hall', facadeStyle: 'brick',
    frontSetback: 0.28, sideSetback: 0.22, foundationExtraDepth: 1.2, minPlotWidth: 3.7, minPlotDepth: 3.2,
  },
  logistics_hub: {
    typeId: 'logistics_hub', width: 5.5, depth: 3.65, height: 3.4, shape: 'industrial_hall', facadeStyle: 'concrete_industrial',
    frontSetback: 0.4, sideSetback: 0.25, foundationExtraDepth: 1.3, minPlotWidth: 5.4, minPlotDepth: 3.7,
  },
  industrial_plant: {
    typeId: 'industrial_plant', width: 5.2, depth: 4.5, height: 5.1, shape: 'industrial_hall', facadeStyle: 'concrete_industrial',
    frontSetback: 0.4, sideSetback: 0.3, foundationExtraDepth: 1.5, minPlotWidth: 5.2, minPlotDepth: 4.5,
  },

  // === CIVIC SERVICES ===
  clinic: {
    typeId: 'clinic', width: 3.15, depth: 2.45, height: 3.0, shape: 'l_shape', facadeStyle: 'modern_panel',
    frontSetback: 0.28, sideSetback: 0.2, foundationExtraDepth: 1.1, minPlotWidth: 3.2, minPlotDepth: 2.5,
    hasLandscaping: true, hasRooftopMechanical: true,
  },
  hospital: {
    typeId: 'hospital', width: 5.1, depth: 3.85, height: 5.4, shape: 'tower_podium', facadeStyle: 'modern_panel',
    frontSetback: 0.4, sideSetback: 0.28, foundationExtraDepth: 1.5, minPlotWidth: 5.1, minPlotDepth: 3.9,
    hasHelipad: true, hasLandscaping: true,
  },
  school: {
    typeId: 'school', width: 4.4, depth: 3.0, height: 2.6, shape: 'courtyard', facadeStyle: 'brick',
    frontSetback: 0.36, sideSetback: 0.25, foundationExtraDepth: 1.1, minPlotWidth: 4.4, minPlotDepth: 3.0,
    hasLandscaping: true,
  },
  university: {
    typeId: 'university', width: 6.0, depth: 4.6, height: 5.8, shape: 'courtyard', facadeStyle: 'stone_civic',
    frontSetback: 0.45, sideSetback: 0.35, foundationExtraDepth: 1.5, minPlotWidth: 6.0, minPlotDepth: 4.6,
    hasLandscaping: true,
  },
  police_station: {
    typeId: 'police_station', width: 3.1, depth: 2.65, height: 3.05, shape: 'rect', facadeStyle: 'stone_civic',
    frontSetback: 0.28, sideSetback: 0.2, foundationExtraDepth: 1.1, minPlotWidth: 3.1, minPlotDepth: 2.7,
    hasDriveway: true,
  },
  fire_station: {
    typeId: 'fire_station', width: 3.35, depth: 2.9, height: 4.1, shape: 'l_shape', facadeStyle: 'brick',
    frontSetback: 0.34, sideSetback: 0.18, foundationExtraDepth: 1.1, minPlotWidth: 3.4, minPlotDepth: 3.0,
    hasDriveway: true,
  },
  city_hall: {
    typeId: 'city_hall', width: 4.9, depth: 3.85, height: 5.2, shape: 'stepped', facadeStyle: 'stone_civic',
    frontSetback: 0.5, sideSetback: 0.35, foundationExtraDepth: 1.4, minPlotWidth: 5.0, minPlotDepth: 4.0,
    hasLandscaping: true,
  },
  library: {
    typeId: 'library', width: 3.55, depth: 2.65, height: 2.9, shape: 'rect', facadeStyle: 'stone_civic',
    frontSetback: 0.32, sideSetback: 0.22, foundationExtraDepth: 1.1, minPlotWidth: 3.6, minPlotDepth: 2.7,
    hasLandscaping: true,
  },
  museum: {
    typeId: 'museum', width: 4.6, depth: 3.7, height: 4.0, shape: 'stepped', facadeStyle: 'stone_civic',
    frontSetback: 0.45, sideSetback: 0.32, foundationExtraDepth: 1.3, minPlotWidth: 4.6, minPlotDepth: 3.8,
    hasLandscaping: true,
  },
  stadium: {
    typeId: 'stadium', width: 7.4, depth: 6.0, height: 4.5, shape: 'oval', facadeStyle: 'modern_panel',
    frontSetback: 0.45, sideSetback: 0.35, foundationExtraDepth: 1.8, minPlotWidth: 7.4, minPlotDepth: 6.0,
  },

  // === UTILITIES ===
  wind_turbine: {
    typeId: 'wind_turbine', width: 1.8, depth: 1.8, height: 7.2, shape: 'octagonal', facadeStyle: 'landscape',
    frontSetback: 0.2, sideSetback: 0.2, foundationExtraDepth: 1.2, minPlotWidth: 2.0, minPlotDepth: 2.0,
  },
  solar_farm: {
    typeId: 'solar_farm', width: 3.8, depth: 2.8, height: 1.1, shape: 'rect', facadeStyle: 'landscape',
    frontSetback: 0.2, sideSetback: 0.2, foundationExtraDepth: 0.9, minPlotWidth: 3.8, minPlotDepth: 2.8,
  },
  power_plant: {
    typeId: 'power_plant', width: 5.0, depth: 4.1, height: 5.6, shape: 'industrial_hall', facadeStyle: 'concrete_industrial',
    frontSetback: 0.3, sideSetback: 0.25, foundationExtraDepth: 1.4, minPlotWidth: 5.0, minPlotDepth: 4.1,
  },
  water_tower: {
    typeId: 'water_tower', width: 2.0, depth: 2.0, height: 4.6, shape: 'octagonal', facadeStyle: 'landscape',
    frontSetback: 0.2, sideSetback: 0.2, foundationExtraDepth: 1.1, minPlotWidth: 2.0, minPlotDepth: 2.0,
  },
  water_pump: {
    typeId: 'water_pump', width: 4.2, depth: 3.3, height: 2.6, shape: 'industrial_hall', facadeStyle: 'concrete_industrial',
    frontSetback: 0.25, sideSetback: 0.2, foundationExtraDepth: 1.2, minPlotWidth: 4.2, minPlotDepth: 3.3,
  },
  recycling_center: {
    typeId: 'recycling_center', width: 4.0, depth: 3.0, height: 2.6, shape: 'industrial_hall', facadeStyle: 'modern_panel',
    frontSetback: 0.25, sideSetback: 0.2, foundationExtraDepth: 1.1, minPlotWidth: 4.0, minPlotDepth: 3.0,
  },

  // === TRANSPORT ===
  bus_stop: {
    typeId: 'bus_stop', width: 1.75, depth: 1.05, height: 1.3, shape: 'rect', facadeStyle: 'retail_glass',
    frontSetback: 0.08, sideSetback: 0.08, foundationExtraDepth: 0.6, minPlotWidth: 1.8, minPlotDepth: 1.2,
  },
  bus_depot: {
    typeId: 'bus_depot', width: 4.3, depth: 3.0, height: 2.6, shape: 'industrial_hall', facadeStyle: 'modern_panel',
    frontSetback: 0.25, sideSetback: 0.18, foundationExtraDepth: 1.1, minPlotWidth: 4.3, minPlotDepth: 3.0,
  },
  metro_station: {
    typeId: 'metro_station', width: 3.2, depth: 2.2, height: 2.6, shape: 'rect', facadeStyle: 'glass_curtain',
    frontSetback: 0.2, sideSetback: 0.16, foundationExtraDepth: 1.2, minPlotWidth: 3.2, minPlotDepth: 2.2,
  },
  rail_station: {
    typeId: 'rail_station', width: 6.2, depth: 3.2, height: 4.2, shape: 'stepped', facadeStyle: 'stone_civic',
    frontSetback: 0.24, sideSetback: 0.2, foundationExtraDepth: 1.4, minPlotWidth: 6.2, minPlotDepth: 3.2,
  },

  // === LANDSCAPING & LANDMARKS ===
  trees: {
    typeId: 'trees', width: 2.4, depth: 2.4, height: 2.1, shape: 'rect', facadeStyle: 'landscape',
    frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.6, minPlotWidth: 2.4, minPlotDepth: 2.4, hasLandscaping: true,
  },
  park: {
    typeId: 'park', width: 3.6, depth: 3.2, height: 1.8, shape: 'rect', facadeStyle: 'landscape',
    frontSetback: 0, sideSetback: 0, foundationExtraDepth: 0.7, minPlotWidth: 3.6, minPlotDepth: 3.2, hasLandscaping: true,
  },
  playground: {
    typeId: 'playground', width: 2.8, depth: 2.6, height: 1.4, shape: 'rect', facadeStyle: 'landscape',
    frontSetback: 0.1, sideSetback: 0.1, foundationExtraDepth: 0.7, minPlotWidth: 2.8, minPlotDepth: 2.6, hasLandscaping: true,
  },
  sports_field: {
    typeId: 'sports_field', width: 5.2, depth: 3.8, height: 1.8, shape: 'rect', facadeStyle: 'landscape',
    frontSetback: 0.15, sideSetback: 0.15, foundationExtraDepth: 0.9, minPlotWidth: 5.2, minPlotDepth: 3.8,
  },
  street_decor: {
    typeId: 'street_decor', width: 3.2, depth: 3.2, height: 1.6, shape: 'octagonal', facadeStyle: 'stone_civic',
    frontSetback: 0.1, sideSetback: 0.1, foundationExtraDepth: 0.8, minPlotWidth: 3.2, minPlotDepth: 3.2, hasLandscaping: true,
  },
  waterfront_plaza: {
    typeId: 'waterfront_plaza', width: 4.4, depth: 2.6, height: 1.4, shape: 'rect', facadeStyle: 'landscape',
    frontSetback: 0.05, sideSetback: 0.05, foundationExtraDepth: 1.2, minPlotWidth: 4.4, minPlotDepth: 2.6,
  },
  landmark_tower: {
    typeId: 'landmark_tower', width: 4.4, depth: 4.4, height: 15.6, shape: 'octagonal', facadeStyle: 'glass_dark',
    frontSetback: 0.4, sideSetback: 0.4, foundationExtraDepth: 2.0, minPlotWidth: 4.4, minPlotDepth: 4.4,
    hasLandscaping: true,
  },
};

export function getBuildingFootprint(typeId: BuildingTypeId): BuildingFootprintSpec {
  return BUILDING_FOOTPRINTS[typeId];
}
