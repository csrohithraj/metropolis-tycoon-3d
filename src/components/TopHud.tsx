import React from 'react';
import {
  Briefcase,
  Calendar,
  Compass,
  DollarSign,
  FastForward,
  Grid,
  HelpCircle,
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
} from 'lucide-react';
import { useGame } from '../app/GameContext';
import { evaluateStageProgress } from '../systems/progression';
import { SimulationSpeed } from '../types/game';

function formatClock(hours: number): string {
  const normalized = ((hours % 24) + 24) % 24;
  const h = Math.floor(normalized);
  const m = Math.floor((normalized - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const TopHud: React.FC = () => {
  const { state, dispatch, saveGame, setSpeed, updateSettings, resetCamera } = useGame();
  const { metrics } = state;
  const net = metrics.economy.netIncome;
  const stageInfo = evaluateStageProgress(state.currentStage, metrics, state.totalRevenue, state.money);
  const isNight = state.settings.timeOfDay < 6.5 || state.settings.timeOfDay >= 19.5;

  const speeds: Array<{ value: SimulationSpeed; label: string; icon: React.ReactNode }> = [
    { value: 0, label: 'Pause', icon: <Pause size={13} /> },
    { value: 1, label: '1x', icon: <Play size={13} /> },
    { value: 2, label: '2x', icon: <FastForward size={13} /> },
    { value: 4, label: '4x', icon: <span className="speed-txt">4x</span> },
  ];

  const happinessClass =
    metrics.happiness >= 70 ? 'good' : metrics.happiness >= 48 ? 'warn' : 'bad';

  return (
    <header className="top-hud">
      {/* Core stats */}
      <div className="hud-stats-group">
        <div className={`hud-stat ${state.money < 0 ? 'stat-danger' : ''}`} title="City Treasury">
          <DollarSign size={16} className="stat-icon money" />
          <div className="stat-body">
            <span className="stat-value">${state.money.toLocaleString()}</span>
            <span className={`stat-sub ${net >= 0 ? 'pos' : 'neg'}`}>
              {net >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
              {net >= 0 ? '+' : ''}${net.toLocaleString()}/day
            </span>
          </div>
        </div>

        <div className="hud-stat" title="Population / Housing Capacity">
          <Users size={16} className="stat-icon pop" />
          <div className="stat-body">
            <span className="stat-value">{metrics.population.toLocaleString()}</span>
            <span className="stat-sub">/ {metrics.housingCapacity} cap</span>
          </div>
        </div>

        <div className="hud-stat" title="Jobs & Employment Rate">
          <Briefcase size={16} className="stat-icon jobs" />
          <div className="stat-body">
            <span className="stat-value">{metrics.jobs.toLocaleString()}</span>
            <span className="stat-sub">{metrics.employmentRate}% emp</span>
          </div>
        </div>

        <div className="hud-stat" title="Citizen Happiness">
          <Smile size={16} className={`stat-icon hap-${happinessClass}`} />
          <div className="stat-body">
            <span className="stat-value">{metrics.happiness}%</span>
            <span className="stat-sub">{metrics.roadConnectedRatio}% roads</span>
          </div>
        </div>

        {/* Clickable Stage & Progress button */}
        <button
          className="hud-stage-btn"
          onClick={() => dispatch({ type: 'TOGGLE_MILESTONES', open: true })}
          title="View city stages & milestones"
        >
          <Trophy size={15} className="stat-icon stage" />
          <div className="stage-btn-text">
            <div className="stage-btn-top">
              <span>Lv {state.currentStage}</span>
              <span className="stage-btn-name">{stageInfo.currentStage.name}</span>
            </div>
            <div className="mini-progress">
              <div className="mini-progress-fill" style={{ width: `${stageInfo.progressPercent}%` }} />
            </div>
          </div>
        </button>
      </div>

      {/* Right side: Day/Clock, Speed controls, Utilities */}
      <div className="hud-right-group">
        <div className="hud-clock" title="Simulation Day & Time of Day">
          <Calendar size={14} />
          <span>Day {state.day}</span>
          <span className="clock-sep">|</span>
          {isNight ? <Moon size={13} color="#93c5fd" /> : <Sun size={13} color="#fde047" />}
          <span>{formatClock(state.settings.timeOfDay)}</span>
        </div>

        <div className="speed-controls" role="group" aria-label="Simulation speed">
          {speeds.map((s) => (
            <button
              key={s.value}
              className={`speed-btn ${state.speed === s.value ? 'active' : ''}`}
              onClick={() => setSpeed(s.value)}
              title={s.value === 0 ? 'Pause (Space)' : `Speed ${s.label}`}
              aria-label={s.label}
            >
              {s.icon}
            </button>
          ))}
        </div>

        <div className="hud-actions">
          <button
            className={`icon-btn ${state.settings.showGrid ? 'active' : ''}`}
            onClick={() => updateSettings({ showGrid: !state.settings.showGrid })}
            title="Toggle Grid (G)"
            aria-label="Toggle grid"
          >
            <Grid size={16} />
          </button>
          <button
            className="icon-btn"
            onClick={resetCamera}
            title="Reset Camera (C)"
            aria-label="Reset camera"
          >
            <Compass size={16} />
          </button>
          <button
            className="icon-btn"
            onClick={() => updateSettings({ soundEnabled: !state.settings.soundEnabled })}
            title={state.settings.soundEnabled ? 'Mute Audio' : 'Unmute Audio'}
            aria-label="Toggle audio"
          >
            {state.settings.soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button
            className="icon-btn"
            onClick={() => saveGame(false)}
            title="Save City (Ctrl+S)"
            aria-label="Save city"
          >
            <Save size={16} />
          </button>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_SETTINGS', open: true })}
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={16} />
          </button>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_HELP', open: true })}
            title="How to Play"
            aria-label="How to play"
          >
            <HelpCircle size={16} />
          </button>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_PAUSE_MENU', open: true })}
            title="Menu (Esc)"
            aria-label="Open menu"
          >
            <Menu size={16} />
          </button>
        </div>
      </div>
    </header>
  );
};
