import React from 'react';
import {
  BarChart3,
  Briefcase,
  Calendar,
  Camera,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  Compass,
  DollarSign,
  Droplets,
  FastForward,
  Grid,
  HelpCircle,
  Layers,
  Maximize2,
  Menu,
  Moon,
  Pause,
  Play,
  Save,
  Settings,
  Smile,
  Sun,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useGame } from '../app/GameContext';
import { evaluateStageProgress } from '../systems/progression';
import { getCalendarDate } from '../systems/weather';
import { CameraPreset, OverlayMode, SimulationSpeed } from '../types/game';

function formatClock(hours: number): string {
  const n = ((hours % 24) + 24) % 24;
  return `${String(Math.floor(n)).padStart(2, '0')}:${String(Math.floor((n - Math.floor(n)) * 60)).padStart(2, '0')}`;
}

const OVERLAY_OPTIONS: Array<{ id: OverlayMode; label: string }> = [
  { id: 'none', label: 'Normal View' },
  { id: 'traffic', label: 'Traffic Flow' },
  { id: 'zoning', label: 'Zoning' },
  { id: 'districts', label: 'Districts' },
  { id: 'electricity', label: 'Electricity' },
  { id: 'water', label: 'Water Supply' },
  { id: 'pollution', label: 'Pollution' },
  { id: 'land_value', label: 'Land Value' },
  { id: 'services', label: 'Services' },
  { id: 'happiness', label: 'Happiness' },
  { id: 'transport', label: 'Transit' },
];

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'aerial', label: 'Aerial' },
  { id: 'district', label: 'District' },
  { id: 'street', label: 'Street' },
  { id: 'cinematic', label: 'Orbit' },
  { id: 'follow', label: 'Follow Car' },
];

export const TopHud: React.FC<{ onToggleImmersive: () => void }> = ({ onToggleImmersive }) => {
  const { state, dispatch, saveGame, setSpeed, updateSettings, resetCamera } = useGame();
  const { metrics } = state;
  const net = metrics.economy.netIncome;
  const stageInfo = evaluateStageProgress(state.currentStage, metrics, state.totalRevenue, state.money);
  const cal = getCalendarDate(state.day);
  const isNight = state.settings.timeOfDay < 6.5 || state.settings.timeOfDay >= 19.5;
  const isUnlimited = state.mode === 'sandbox' && state.sandboxOptions.unlimitedMoney;

  const speeds: Array<{ value: SimulationSpeed; label: string; icon: React.ReactNode }> = [
    { value: 0, label: 'Pause', icon: <Pause size={12} /> },
    { value: 1, label: '1x', icon: <Play size={12} /> },
    { value: 2, label: '2x', icon: <FastForward size={12} /> },
    { value: 4, label: '4x', icon: <span className="speed-txt">4x</span> },
  ];

  const weatherIcon =
    state.settings.weather === 'rain' ? (
      <CloudRain size={13} color="#7dd3fc" />
    ) : state.settings.weather === 'storm' ? (
      <CloudLightning size={13} color="#fde047" />
    ) : state.settings.weather === 'fog' ? (
      <CloudFog size={13} color="#cbd5e1" />
    ) : state.settings.weather === 'cloudy' ? (
      <Cloud size={13} color="#cbd5e1" />
    ) : isNight ? (
      <Moon size={13} color="#93c5fd" />
    ) : (
      <Sun size={13} color="#fde047" />
    );

  const hapClass = metrics.happiness >= 72 ? 'good' : metrics.happiness >= 48 ? 'warn' : 'bad';

  const demandBar = (label: string, val: number, color: string, reason: string) => {
    const pct = Math.max(8, Math.min(100, Math.round((val + 80) / 1.8)));
    return (
      <div className="demand-col" title={`${label} Demand: ${val > 0 ? '+' : ''}${val} — ${reason}`}>
        <div className="demand-track">
          <div className="demand-fill" style={{ height: `${pct}%`, background: color }} />
        </div>
        <span>{label}</span>
      </div>
    );
  };

  return (
    <header className="top-hud">
      {/* Left: City Name, Core Stats, RCI Demand */}
      <div className="hud-stats-group">
        <div className="hud-city-badge">
          <span className="hud-city-name">{state.cityName}</span>
          <span className="hud-mode-tag">{state.mode}</span>
        </div>

        <div className={`hud-stat ${state.money < 0 ? 'stat-danger' : ''}`} title="Treasury">
          <DollarSign size={15} className="stat-icon money" />
          <div className="stat-body">
            <span className="stat-value">
              {isUnlimited ? '∞' : `$${state.money.toLocaleString()}`}
            </span>
            <span className={`stat-sub ${net >= 0 ? 'pos' : 'neg'}`}>
              {net >= 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
              {net >= 0 ? '+' : ''}${net.toLocaleString()}/d
            </span>
          </div>
        </div>

        <div className="hud-stat" title="Population / Housing Capacity">
          <Users size={15} className="stat-icon pop" />
          <div className="stat-body">
            <span className="stat-value">{metrics.population.toLocaleString()}</span>
            <span className="stat-sub">/{metrics.housingCapacity}</span>
          </div>
        </div>

        <div className="hud-stat" title="Jobs & Traffic Flow">
          <Briefcase size={15} className="stat-icon jobs" />
          <div className="stat-body">
            <span className="stat-value">{metrics.jobs.toLocaleString()}</span>
            <span className="stat-sub">{metrics.traffic.avgFlow}% flow</span>
          </div>
        </div>

        <div className="hud-stat" title="Citizen Happiness">
          <Smile size={15} className={`stat-icon hap-${hapClass}`} />
          <div className="stat-body">
            <span className="stat-value">{metrics.happiness}%</span>
            <span className="stat-sub">{metrics.roadConnectedRatio}% rd</span>
          </div>
        </div>

        {/* RCI / Office Demand mini meter */}
        <div className="demand-bars" title="Zone Demand (R / C / I / O) — hover each bar for reason">
          {demandBar('R', metrics.demand.residential, '#4ade80', metrics.demand.reasons.residential)}
          {demandBar('C', metrics.demand.commercial, '#38bdf8', metrics.demand.reasons.commercial)}
          {demandBar('I', metrics.demand.industrial, '#fb923c', metrics.demand.reasons.industrial)}
          {demandBar('O', metrics.demand.office, '#818cf8', metrics.demand.reasons.office)}
        </div>

        {/* Utility warning icons */}
        <div className="utility-pills">
          <button
            className={`util-pill ${metrics.utilities.blackout ? 'alert' : 'ok'}`}
            onClick={() => dispatch({ type: 'TOGGLE_MANAGEMENT', open: true, tab: 'utilities' })}
            title={`Power: ${metrics.utilities.powerProduced}/${metrics.utilities.powerDemand} MW`}
          >
            <Zap size={12} />
            <span>{metrics.utilities.powerProduced}/{metrics.utilities.powerDemand}</span>
          </button>
          <button
            className={`util-pill ${metrics.utilities.waterShortage ? 'alert' : 'ok'}`}
            onClick={() => dispatch({ type: 'TOGGLE_MANAGEMENT', open: true, tab: 'utilities' })}
            title={`Water: ${metrics.utilities.waterProduced}/${metrics.utilities.waterDemand} m³`}
          >
            <Droplets size={12} />
            <span>{metrics.utilities.waterProduced}/{metrics.utilities.waterDemand}</span>
          </button>
        </div>

        <button
          className="hud-stage-btn"
          onClick={() => dispatch({ type: 'TOGGLE_MANAGEMENT', open: true, tab: 'missions' })}
          title="Stage progress & missions"
        >
          <Trophy size={14} className="stat-icon stage" />
          <div className="stage-btn-text">
            <div className="stage-btn-top">
              <span>Lv{state.currentStage}</span>
              <span className="stage-btn-name">{stageInfo.currentStage.name}</span>
            </div>
            <div className="mini-progress">
              <div className="mini-progress-fill" style={{ width: `${stageInfo.progressPercent}%` }} />
            </div>
          </div>
        </button>
      </div>

      {/* Right: Date/Weather, Speed, Overlays, Camera, Dashboard, Utilities */}
      <div className="hud-right-group">
        <div
          className="hud-clock"
          title={`${cal.label} (${cal.season}) • ${state.environment.temperatureC}°C • Wind ${state.environment.windSpeed.toFixed(1)}× • Event: ${state.environment.eventLabel}${state.environment.waterSurgeOffset !== 0 ? ` • Tide ${state.environment.waterSurgeOffset >= 0 ? '+' : ''}${state.environment.waterSurgeOffset.toFixed(2)}m` : ''}`}
        >
          <Calendar size={13} />
          <span>{cal.label}</span>
          <span className="clock-sep">|</span>
          {weatherIcon}
          <span>{formatClock(state.settings.timeOfDay)}</span>
          <span className="clock-sep">|</span>
          <span>{Math.round(state.environment.temperatureC)}°C</span>
          {state.environment.activeEvent !== 'none' && (
            <span className="env-event-pill">{state.environment.eventLabel}</span>
          )}
        </div>

        <div className="speed-controls" role="group" aria-label="Simulation speed">
          {speeds.map((s) => (
            <button
              key={s.value}
              className={`speed-btn ${state.speed === s.value ? 'active' : ''}`}
              onClick={() => setSpeed(s.value)}
              title={s.label}
              aria-label={s.label}
            >
              {s.icon}
            </button>
          ))}
        </div>

        {/* Info Overlay Selector */}
        <label className="hud-select-wrap" title="Information Overlay">
          <Layers size={13} />
          <select
            className="hud-select"
            value={state.overlayMode}
            onChange={(e) => dispatch({ type: 'SET_OVERLAY', overlay: e.target.value as OverlayMode })}
          >
            {OVERLAY_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        {/* Camera Preset Selector */}
        <label className="hud-select-wrap" title="Camera View Preset">
          <Camera size={13} />
          <select
            className="hud-select"
            value={state.cameraPreset}
            onChange={(e) => {
              const preset = e.target.value as CameraPreset;
              dispatch({
                type: 'SET_CAMERA_PRESET',
                preset,
                followVehicleId: preset === 'follow' ? 0 : null,
              });
            }}
          >
            {CAMERA_OPTIONS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <div className="hud-actions">
          <button
            className="icon-btn"
            onClick={onToggleImmersive}
            title="Hide interface (U)"
            aria-label="Hide interface"
            aria-keyshortcuts="U"
          >
            <Maximize2 size={15} />
          </button>
          <button
            className={`icon-btn ${state.managementOpen ? 'active' : ''}`}
            onClick={() => dispatch({ type: 'TOGGLE_MANAGEMENT' })}
            title="City Management Dashboard (M)"
            aria-label="Management dashboard"
          >
            <BarChart3 size={15} />
          </button>
          <button
            className={`icon-btn ${state.settings.showGrid ? 'active' : ''}`}
            onClick={() => updateSettings({ showGrid: !state.settings.showGrid })}
            title="Toggle Grid (G)"
            aria-label="Toggle grid"
          >
            <Grid size={15} />
          </button>
          <button className="icon-btn" onClick={resetCamera} title="Reset Camera (C)" aria-label="Reset camera">
            <Compass size={15} />
          </button>
          <button
            className="icon-btn"
            onClick={() => updateSettings({ soundEnabled: !state.settings.soundEnabled })}
            title="Toggle Audio"
            aria-label="Toggle audio"
          >
            {state.settings.soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>
          <button className="icon-btn" onClick={() => saveGame(false)} title="Save (Ctrl+S)" aria-label="Save">
            <Save size={15} />
          </button>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_SETTINGS', open: true })}
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={15} />
          </button>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_HELP', open: true })}
            title="How to Play"
            aria-label="How to play"
          >
            <HelpCircle size={15} />
          </button>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_PAUSE_MENU', open: true })}
            title="Menu (Esc)"
            aria-label="Menu"
          >
            <Menu size={15} />
          </button>
        </div>
      </div>
    </header>
  );
};
