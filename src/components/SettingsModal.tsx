import React from 'react';
import { Settings, X } from 'lucide-react';
import { useGame } from '../app/GameContext';
import { QualityLevel } from '../types/game';

export const SettingsModal: React.FC = () => {
  const { state, dispatch, updateSettings } = useGame();
  if (!state.settingsOpen) return null;

  const { settings } = state;

  return (
    <div
      className="modal-backdrop"
      onClick={() => dispatch({ type: 'TOGGLE_SETTINGS', open: false })}
    >
      <div className="modal-card modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <Settings size={18} color="#38bdf8" />
            <h3>Settings</h3>
          </div>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_SETTINGS', open: false })}
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        <div className="settings-list">
          <label className="setting-row">
            <span>Sound Effects & Ambience</span>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => updateSettings({ soundEnabled: e.target.checked })}
            />
          </label>

          <label className="setting-col">
            <div className="setting-label-row">
              <span>Master Volume</span>
              <span>{Math.round(settings.soundVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.soundVolume}
              disabled={!settings.soundEnabled}
              onChange={(e) => updateSettings({ soundVolume: parseFloat(e.target.value) })}
            />
          </label>

          <label className="setting-row">
            <span>Auto Day / Night Cycle</span>
            <input
              type="checkbox"
              checked={settings.autoDayNight}
              onChange={(e) => updateSettings({ autoDayNight: e.target.checked })}
            />
          </label>

          <label className="setting-col">
            <div className="setting-label-row">
              <span>Time of Day</span>
              <span>{Math.floor(settings.timeOfDay).toString().padStart(2, '0')}:00</span>
            </div>
            <input
              type="range"
              min={0}
              max={23.9}
              step={0.25}
              value={settings.timeOfDay}
              onChange={(e) =>
                updateSettings({ timeOfDay: parseFloat(e.target.value), autoDayNight: false })
              }
            />
            <div className="preset-times">
              <button className="chip-btn" onClick={() => updateSettings({ timeOfDay: 7.2, autoDayNight: false })}>
                Dawn
              </button>
              <button className="chip-btn" onClick={() => updateSettings({ timeOfDay: 12, autoDayNight: false })}>
                Noon
              </button>
              <button className="chip-btn" onClick={() => updateSettings({ timeOfDay: 17.6, autoDayNight: false })}>
                Sunset
              </button>
              <button className="chip-btn" onClick={() => updateSettings({ timeOfDay: 22.5, autoDayNight: false })}>
                Night
              </button>
            </div>
          </label>

          <label className="setting-row">
            <span>Show Construction Grid</span>
            <input
              type="checkbox"
              checked={settings.showGrid}
              onChange={(e) => updateSettings({ showGrid: e.target.checked })}
            />
          </label>

          <label className="setting-row">
            <span>Auto-Save (Every 25s)</span>
            <input
              type="checkbox"
              checked={settings.autoSave}
              onChange={(e) => updateSettings({ autoSave: e.target.checked })}
            />
          </label>

          <div className="setting-col">
            <div className="setting-label-row">
              <span>Graphics Quality</span>
              <span style={{ textTransform: 'capitalize' }}>{settings.quality}</span>
            </div>
            <div className="segmented-control">
              {(['low', 'medium', 'high'] as QualityLevel[]).map((q) => (
                <button
                  key={q}
                  className={settings.quality === q ? 'active' : ''}
                  onClick={() => updateSettings({ quality: q })}
                >
                  {q.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button
            className="btn btn-primary"
            onClick={() => dispatch({ type: 'TOGGLE_SETTINGS', open: false })}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
