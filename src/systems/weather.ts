import { SeasonKind, WeatherKind } from '../types/game';

const SEASONS: SeasonKind[] = ['spring', 'summer', 'autumn', 'winter'];
const WEATHER_POOL: Record<SeasonKind, WeatherKind[]> = {
  spring: ['clear', 'clear', 'cloudy', 'rain', 'fog'],
  summer: ['clear', 'clear', 'clear', 'cloudy', 'storm'],
  autumn: ['clear', 'cloudy', 'cloudy', 'rain', 'fog'],
  winter: ['cloudy', 'clear', 'fog', 'rain', 'storm'],
};

export function getCalendarDate(day: number): { month: number; year: number; season: SeasonKind; label: string } {
  const daysPerMonth = 30;
  const totalMonths = Math.floor((day - 1) / daysPerMonth);
  const year = 2026 + Math.floor(totalMonths / 12);
  const month = (totalMonths % 12) + 1;
  const seasonIdx = Math.floor((month - 1) / 3);
  const season = SEASONS[seasonIdx];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dom = ((day - 1) % daysPerMonth) + 1;
  return {
    month,
    year,
    season,
    label: `${monthNames[month - 1]} ${dom}, ${year}`,
  };
}

export function pickNextWeather(current: WeatherKind, season: SeasonKind, day: number): WeatherKind {
  // Deterministic gentle weather transitions every ~6-10 days
  const hash = Math.abs(Math.sin(day * 12.9898) * 43758.5453) % 1;
  if (hash < 0.65) return current;
  const pool = WEATHER_POOL[season];
  const idx = Math.floor(hash * pool.length * 10) % pool.length;
  return pool[idx];
}

export interface WeatherModifiers {
  solarMultiplier: number;
  windMultiplier: number;
  trafficSpeedMultiplier: number;
  happinessDelta: number;
  fogNear: number;
  fogFar: number;
  skyDarken: number; // 0..0.55
  rainIntensity: number; // 0..1
  label: string;
}

export function getWeatherModifiers(weather: WeatherKind): WeatherModifiers {
  switch (weather) {
    case 'cloudy':
      return {
        solarMultiplier: 0.72,
        windMultiplier: 1.12,
        trafficSpeedMultiplier: 0.96,
        happinessDelta: 0,
        fogNear: 95,
        fogFar: 250,
        skyDarken: 0.2,
        rainIntensity: 0,
        label: 'Cloudy',
      };
    case 'rain':
      return {
        solarMultiplier: 0.42,
        windMultiplier: 1.25,
        trafficSpeedMultiplier: 0.84,
        happinessDelta: -1,
        fogNear: 70,
        fogFar: 200,
        skyDarken: 0.36,
        rainIntensity: 0.65,
        label: 'Rain',
      };
    case 'storm':
      return {
        solarMultiplier: 0.25,
        windMultiplier: 1.55,
        trafficSpeedMultiplier: 0.72,
        happinessDelta: -3,
        fogNear: 55,
        fogFar: 175,
        skyDarken: 0.52,
        rainIntensity: 1.0,
        label: 'Storm',
      };
    case 'fog':
      return {
        solarMultiplier: 0.58,
        windMultiplier: 0.85,
        trafficSpeedMultiplier: 0.86,
        happinessDelta: 0,
        fogNear: 42,
        fogFar: 140,
        skyDarken: 0.22,
        rainIntensity: 0,
        label: 'Coastal Fog',
      };
    case 'clear':
    default:
      return {
        solarMultiplier: 1.0,
        windMultiplier: 1.0,
        trafficSpeedMultiplier: 1.0,
        happinessDelta: 1,
        fogNear: 120,
        fogFar: 280,
        skyDarken: 0,
        rainIntensity: 0,
        label: 'Clear',
      };
  }
}

export function getSeasonFoliagePalette(season: SeasonKind): string[] {
  switch (season) {
    case 'autumn':
      return ['#d97706', '#ea580c', '#b45309', '#4d7c0f'];
    case 'winter':
      return ['#476b6b', '#52796f', '#64748b', '#354f52'];
    case 'spring':
      return ['#4ade80', '#22c55e', '#16a34a', '#86efac'];
    case 'summer':
    default:
      return ['#2d6a4f', '#40916c', '#1b4332', '#3a7d44'];
  }
}
