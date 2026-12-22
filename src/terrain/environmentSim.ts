import { SeasonKind, WeatherKind } from '../types/game';
import { EnvironmentState, NaturalEventKind } from '../types/terrain';
import { TerrainField } from './heightfield';

export function createInitialEnvironmentState(): EnvironmentState {
  return {
    temperatureC: 18,
    windAngleRad: 0.45,
    windSpeed: 0.9,
    rainIntensity: 0,
    snowIntensity: 0,
    wetness: 0,
    snowCover: 0,
    cloudCover: 0.25,
    runoffLevel: 0,
    waterSurgeOffset: 0,
    riverFlowSpeed: 1.0,
    floodedSampleRatio: 0,
    activeEvent: 'none',
    eventDaysLeft: 0,
    eventLabel: 'Normal Conditions',
  };
}

const EVENT_LABELS: Record<NaturalEventKind, string> = {
  none: 'Normal Conditions',
  heavy_storm: 'Heavy Storm',
  flood: 'Lowland Flood Watch',
  drought: 'Regional Drought',
  heatwave: 'Summer Heatwave',
  storm_surge: 'Coastal Storm Surge',
};

/**
 * Deterministic seasonal/diurnal environment & simplified hydrology physics step.
 * Explicitly separates physical approximation (runoff/surge/wetness/snow) from visual particles.
 */
export function stepEnvironmentPhysics(input: {
  prev: EnvironmentState;
  day: number;
  timeOfDay: number;
  season: SeasonKind;
  weather: WeatherKind;
  autoEvents: boolean;
  field?: TerrainField | null;
}): EnvironmentState {
  const { prev, day, timeOfDay, season, weather, autoEvents, field } = input;

  // Deterministic wind direction drift
  const windAngleRad = (prev.windAngleRad + Math.sin(day * 0.31) * 0.14 + Math.PI * 2) % (Math.PI * 2);

  // Natural event state machine (rare, clear, deterministic by day hash)
  let activeEvent = prev.activeEvent;
  let eventDaysLeft = Math.max(0, prev.eventDaysLeft - 1);
  if (eventDaysLeft === 0) activeEvent = 'none';

  if (autoEvents && activeEvent === 'none' && day > 12 && day % 14 === 0) {
    const h = Math.abs(Math.sin(day * 7.31 + 19.7) * 43758.5453) % 1;
    if (season === 'summer' && h > 0.72) {
      activeEvent = 'heatwave';
      eventDaysLeft = 4;
    } else if ((season === 'summer' || season === 'autumn') && h < 0.16) {
      activeEvent = 'drought';
      eventDaysLeft = 5;
    } else if ((weather === 'storm' || weather === 'rain') && h > 0.35 && h < 0.52) {
      activeEvent = 'flood';
      eventDaysLeft = 3;
    } else if (weather === 'storm' && h >= 0.52 && h < 0.68) {
      activeEvent = 'storm_surge';
      eventDaysLeft = 3;
    } else if (weather === 'storm') {
      activeEvent = 'heavy_storm';
      eventDaysLeft = 2;
    }
  }

  // Seasonal baseline temperature + daily solar cycle
  const baseTemp =
    season === 'winter' ? -1.5 : season === 'spring' ? 14 : season === 'summer' ? 27 : 12;
  const diurnal = Math.sin(((timeOfDay - 8) / 24) * Math.PI * 2) * 4.5;
  const weatherTempDelta =
    weather === 'storm' ? -4 : weather === 'rain' ? -2.5 : weather === 'cloudy' ? -1.5 : weather === 'fog' ? -1 : 1.5;
  const eventTempDelta =
    activeEvent === 'heatwave' ? 9 : activeEvent === 'drought' ? 5 : activeEvent === 'heavy_storm' ? -4 : 0;
  const temperatureC = Number((baseTemp + diurnal + weatherTempDelta + eventTempDelta).toFixed(1));

  // Precipitation splits cleanly between rain & snow at freezing threshold
  const rawPrecip =
    activeEvent === 'heavy_storm' || activeEvent === 'storm_surge'
      ? 1.0
      : activeEvent === 'flood'
        ? 0.85
        : activeEvent === 'drought'
          ? 0
          : weather === 'storm'
            ? 0.95
            : weather === 'rain'
              ? 0.62
              : 0;
  const isFreezing = temperatureC <= 1.2;
  const rainIntensity = isFreezing ? 0 : rawPrecip;
  const snowIntensity = isFreezing ? rawPrecip : 0;

  const cloudCover =
    activeEvent === 'drought' || activeEvent === 'heatwave'
      ? 0.08
      : weather === 'storm' || activeEvent === 'heavy_storm'
        ? 0.96
        : weather === 'rain'
          ? 0.8
          : weather === 'cloudy' || weather === 'fog'
            ? 0.62
            : 0.22;

  const windSpeed = Number(
    (
      activeEvent === 'heavy_storm' || activeEvent === 'storm_surge'
        ? 2.05
        : weather === 'storm'
          ? 1.65
          : weather === 'rain'
            ? 1.25
            : weather === 'fog'
              ? 0.55
              : 0.85 + Math.abs(Math.sin(day * 0.43)) * 0.35
    ).toFixed(2)
  );

  // Surface wetness & snow accumulation / melt (simplified bucket model)
  const nextWetness =
    rainIntensity > 0
      ? Math.min(1, prev.wetness + rainIntensity * 0.45)
      : Math.max(0, prev.wetness - (activeEvent === 'heatwave' || activeEvent === 'drought' ? 0.35 : 0.16));

  const nextSnowCover =
    snowIntensity > 0
      ? Math.min(1, prev.snowCover + snowIntensity * 0.28)
      : temperatureC > 3
        ? Math.max(0, prev.snowCover - Math.min(0.32, (temperatureC - 2) * 0.03))
        : prev.snowCover;

  // Simplified hydrology: surface runoff -> river flow speed -> lowland flood surge
  const runoffLevel =
    rainIntensity > 0
      ? Math.min(1, prev.runoffLevel * 0.55 + rainIntensity * 0.55)
      : Math.max(0, prev.runoffLevel * 0.72 - 0.06);

  let targetSurge = runoffLevel * 0.16;
  if (activeEvent === 'flood') targetSurge = Math.max(targetSurge, 0.44);
  if (activeEvent === 'storm_surge') targetSurge = Math.max(targetSurge, 0.68);
  if (activeEvent === 'drought') targetSurge = -0.14;
  const waterSurgeOffset = Number((prev.waterSurgeOffset * 0.5 + targetSurge * 0.5).toFixed(3));
  const riverFlowSpeed = Number((0.75 + runoffLevel * 1.65 + (activeEvent === 'flood' ? 0.55 : 0)).toFixed(2));

  // Sample actual heightfield to estimate fraction of low-lying land inundated
  let floodedSampleRatio = 0;
  if (field && waterSurgeOffset > 0.08) {
    const base = field.baseWaterLevel;
    const eff = base + waterSurgeOffset;
    let lowDry = 0;
    let flooded = 0;
    for (let i = 0; i < field.heights.length; i += 16) {
      const h = field.heights[i];
      if (h > base && h <= base + 0.95) {
        lowDry += 1;
        if (h < eff) flooded += 1;
      }
    }
    floodedSampleRatio = lowDry > 0 ? Number((flooded / lowDry).toFixed(3)) : 0;
  }

  return {
    temperatureC,
    windAngleRad,
    windSpeed,
    rainIntensity,
    snowIntensity,
    wetness: Number(nextWetness.toFixed(2)),
    snowCover: Number(nextSnowCover.toFixed(2)),
    cloudCover,
    runoffLevel: Number(runoffLevel.toFixed(2)),
    waterSurgeOffset,
    riverFlowSpeed,
    floodedSampleRatio,
    activeEvent,
    eventDaysLeft,
    eventLabel: EVENT_LABELS[activeEvent],
  };
}

export interface EnvironmentInfrastructureImpact {
  powerDemandMult: number; // HVAC heating / cooling load
  waterDemandMult: number; // Drought & heatwave spikes
  solarMult: number;
  windMult: number;
  waterSupplyMult: number; // Drought reduces pumps
  trafficSpeedMult: number; // Wet / snow / storm slowdown
}

export function getEnvironmentInfrastructureImpact(env: EnvironmentState): EnvironmentInfrastructureImpact {
  const heating = env.temperatureC < 5 ? (5 - env.temperatureC) * 0.025 : 0;
  const cooling = env.temperatureC > 26 ? (env.temperatureC - 26) * 0.032 : 0;
  const powerDemandMult = Math.max(0.95, Math.min(1.45, 1 + heating + cooling));

  const waterDemandMult =
    env.activeEvent === 'drought'
      ? 1.32
      : env.activeEvent === 'heatwave'
        ? 1.24
        : env.rainIntensity > 0.4
          ? 0.92
          : 1.0;

  const waterSupplyMult = env.activeEvent === 'drought' ? 0.72 : env.activeEvent === 'flood' ? 0.9 : 1.0;
  const solarMult = Math.max(0.18, 1 - env.cloudCover * 0.72);
  const windMult = Math.max(0.45, Math.min(1.85, env.windSpeed));
  const trafficSpeedMult = Math.max(
    0.58,
    1 - env.wetness * 0.14 - env.snowCover * 0.18 - env.rainIntensity * 0.12 - (env.activeEvent === 'heavy_storm' ? 0.12 : 0)
  );

  return {
    powerDemandMult,
    waterDemandMult,
    solarMult,
    windMult,
    waterSupplyMult,
    trafficSpeedMult,
  };
}
