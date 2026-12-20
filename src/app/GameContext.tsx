import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { BUILDING_CATALOG } from '../data/buildings';
import { AUTO_SAVE_INTERVAL_MS, SIMULATION_TICK_MS } from '../data/constants';
import { deleteSavedGame, hasSavedGame, loadGameFromStorage, saveGameToStorage } from '../storage/saveManager';
import { gameAudio } from '../systems/audio';
import { canPlaceAt } from '../systems/grid';
import { BuildingTypeId, GameSettings, GameState, SimulationSpeed, ToolMode } from '../types/game';
import { GameAction, gameReducer } from './gameReducer';
import { createInitialGameState, makeNotification } from './initialState';

interface GameContextValue {
  state: GameState;
  dispatch: React.Dispatch<GameAction>;
  startNewGame: () => void;
  continueGame: () => boolean;
  saveGame: (silent?: boolean) => boolean;
  loadGame: () => boolean;
  resetAndDeleteSave: () => void;
  placeAt: (gx: number, gz: number) => void;
  demolishAt: (gx: number, gz: number) => void;
  demolishEntity: (entityId: string) => void;
  selectBuildType: (type: BuildingTypeId | null) => void;
  setToolMode: (mode: ToolMode) => void;
  setSpeed: (speed: SimulationSpeed) => void;
  updateSettings: (patch: Partial<GameSettings>) => void;
  rotateBuild: () => void;
  resetCamera: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(gameReducer, undefined, () => createInitialGameState());
  const stateRef = useRef(state);
  stateRef.current = state;

  const prevStageRef = useRef(state.currentStage);

  // Sync audio preferences
  useEffect(() => {
    gameAudio.configure(state.settings.soundEnabled, state.settings.soundVolume);
  }, [state.settings.soundEnabled, state.settings.soundVolume]);

  // Play celebratory fanfare when stage increases
  useEffect(() => {
    if (state.currentStage > prevStageRef.current && state.screen === 'playing') {
      gameAudio.playMilestone();
    }
    prevStageRef.current = state.currentStage;
  }, [state.currentStage, state.screen]);

  // Check if a valid save exists on mount
  useEffect(() => {
    dispatch({ type: 'SET_HAS_SAVE', hasSave: hasSavedGame() });
  }, []);

  // Simulation loop (no duplicate timers; cleanly restarts on speed/screen/pause changes)
  useEffect(() => {
    if (state.screen !== 'playing' || state.speed === 0 || state.pausedMenuOpen) {
      return;
    }

    const intervalMs = Math.max(800, Math.round(SIMULATION_TICK_MS / state.speed));
    const timer = window.setInterval(() => {
      dispatch({ type: 'SIMULATION_TICK' });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [state.screen, state.speed, state.pausedMenuOpen]);

  // Gentle day/night clock advancement (does not cause rapid React churn)
  useEffect(() => {
    if (state.screen !== 'playing' || !state.settings.autoDayNight || state.pausedMenuOpen || state.speed === 0) {
      return;
    }
    const timer = window.setInterval(() => {
      // Full 24h cycle takes ~240s at 1x speed
      const deltaHours = 0.08 * Math.min(2, state.speed);
      dispatch({ type: 'SET_TIME_OF_DAY', timeOfDay: stateRef.current.settings.timeOfDay + deltaHours });
    }, 800);
    return () => window.clearInterval(timer);
  }, [state.screen, state.settings.autoDayNight, state.pausedMenuOpen, state.speed]);

  // Autosave loop
  useEffect(() => {
    if (state.screen !== 'playing' || !state.settings.autoSave) return;
    const timer = window.setInterval(() => {
      const current = stateRef.current;
      if (current.screen !== 'playing' || current.entities.length === 0) return;
      const result = saveGameToStorage(current);
      dispatch({ type: 'SET_SAVE_RESULT', ok: result.ok, savedAt: result.savedAt, silent: true, error: result.error });
    }, AUTO_SAVE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [state.screen, state.settings.autoSave]);

  // Auto-dismiss transient notifications after 5.5s
  useEffect(() => {
    if (state.notifications.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      for (const n of stateRef.current.notifications) {
        const ttl = n.type === 'milestone' ? 8500 : 5200;
        if (now - n.createdAt > ttl) {
          dispatch({ type: 'DISMISS_NOTIFICATION', id: n.id });
        }
      }
    }, 700);
    return () => window.clearInterval(timer);
  }, [state.notifications.length]);

  const startNewGame = useCallback(() => {
    gameAudio.playClick();
    gameAudio.startAmbient();
    prevStageRef.current = 1;
    dispatch({ type: 'START_NEW_GAME' });
  }, []);

  const saveGame = useCallback((silent = false) => {
    const result = saveGameToStorage(stateRef.current);
    if (!silent) {
      if (result.ok) gameAudio.playSave();
      else gameAudio.playError();
    }
    dispatch({ type: 'SET_SAVE_RESULT', ok: result.ok, savedAt: result.savedAt, silent, error: result.error });
    return result.ok;
  }, []);

  const loadGame = useCallback(() => {
    const { data, corrupted } = loadGameFromStorage();
    if (corrupted) {
      gameAudio.playError();
      dispatch({
        type: 'ADD_NOTIFICATION',
        notification: makeNotification(
          'error',
          'Corrupted Save',
          'The saved city data could not be read safely. Starting fresh is recommended.'
        ),
      });
      dispatch({ type: 'SET_HAS_SAVE', hasSave: false });
      return false;
    }
    if (!data) {
      dispatch({
        type: 'ADD_NOTIFICATION',
        notification: makeNotification('warning', 'No Save Found', 'No saved city was found in browser storage.'),
      });
      dispatch({ type: 'SET_HAS_SAVE', hasSave: false });
      return false;
    }
    gameAudio.playSave();
    gameAudio.startAmbient();
    prevStageRef.current = data.currentStage;
    dispatch({ type: 'LOAD_SAVE', save: data });
    return true;
  }, []);

  const continueGame = useCallback(() => loadGame(), [loadGame]);

  const resetAndDeleteSave = useCallback(() => {
    deleteSavedGame();
    prevStageRef.current = 1;
    dispatch({ type: 'SET_HAS_SAVE', hasSave: false });
    dispatch({ type: 'START_NEW_GAME' });
  }, []);

  const placeAt = useCallback((gx: number, gz: number) => {
    const current = stateRef.current;
    if (!current.selectedBuildType) return;
    const def = BUILDING_CATALOG[current.selectedBuildType];
    const check = canPlaceAt(gx, gz, current.entities);
    const unlocked = current.unlockedStages.includes(def.unlockStage);
    const canAfford = current.money >= def.cost;

    if (!check.valid || !unlocked || !canAfford) {
      gameAudio.playError();
    } else {
      gameAudio.playPlace(Boolean(def.isRoad));
    }
    dispatch({ type: 'PLACE_ENTITY', gx, gz });
  }, []);

  const demolishAt = useCallback((gx: number, gz: number) => {
    const target = stateRef.current.entities.find((e) => e.gx === gx && e.gz === gz);
    if (!target) {
      gameAudio.playError();
      return;
    }
    gameAudio.playDemolish();
    dispatch({ type: 'DEMOLISH_ENTITY', entityId: target.id });
  }, []);

  const demolishEntity = useCallback((entityId: string) => {
    gameAudio.playDemolish();
    dispatch({ type: 'DEMOLISH_ENTITY', entityId });
  }, []);

  const selectBuildType = useCallback((type: BuildingTypeId | null) => {
    gameAudio.playClick();
    dispatch({ type: 'SELECT_BUILD_TYPE', buildType: type });
  }, []);

  const setToolMode = useCallback((mode: ToolMode) => {
    gameAudio.playClick();
    dispatch({ type: 'SET_TOOL_MODE', mode });
  }, []);

  const setSpeed = useCallback((speed: SimulationSpeed) => {
    gameAudio.playClick();
    dispatch({ type: 'SET_SPEED', speed });
  }, []);

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    dispatch({ type: 'UPDATE_SETTINGS', patch });
  }, []);

  const rotateBuild = useCallback(() => {
    gameAudio.playClick();
    dispatch({ type: 'ROTATE_BUILD' });
  }, []);

  const resetCamera = useCallback(() => {
    gameAudio.playClick();
    dispatch({ type: 'RESET_CAMERA' });
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const current = stateRef.current;

      if (current.screen !== 'playing') return;

      if (e.key === 'Escape') {
        if (current.settingsOpen) {
          dispatch({ type: 'TOGGLE_SETTINGS', open: false });
        } else if (current.helpOpen) {
          dispatch({ type: 'TOGGLE_HELP', open: false });
        } else if (current.milestonesOpen) {
          dispatch({ type: 'TOGGLE_MILESTONES', open: false });
        } else if (current.toolMode === 'build' || current.toolMode === 'bulldoze') {
          dispatch({ type: 'SET_TOOL_MODE', mode: 'select' });
        } else if (current.selectedEntityId) {
          dispatch({ type: 'SELECT_ENTITY', entityId: null });
        } else {
          dispatch({ type: 'TOGGLE_PAUSE_MENU' });
        }
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        if (current.toolMode === 'build') {
          e.preventDefault();
          rotateBuild();
        }
      } else if (e.key === 'b' || e.key === 'B') {
        setToolMode('bulldoze');
      } else if (e.key === 'v' || e.key === 'V') {
        setToolMode('select');
      } else if (e.key === 'g' || e.key === 'G') {
        updateSettings({ showGrid: !current.settings.showGrid });
      } else if (e.key === ' ') {
        e.preventDefault();
        setSpeed(current.speed === 0 ? 1 : 0);
      } else if (e.key === '1') {
        setSpeed(1);
      } else if (e.key === '2') {
        setSpeed(2);
      } else if (e.key === '3') {
        setSpeed(4);
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        saveGame(false);
      } else if (e.key === 'c' || e.key === 'C') {
        resetCamera();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resetCamera, rotateBuild, saveGame, setSpeed, setToolMode, updateSettings]);

  const value = useMemo<GameContextValue>(
    () => ({
      state,
      dispatch,
      startNewGame,
      continueGame,
      saveGame,
      loadGame,
      resetAndDeleteSave,
      placeAt,
      demolishAt,
      demolishEntity,
      selectBuildType,
      setToolMode,
      setSpeed,
      updateSettings,
      rotateBuild,
      resetCamera,
    }),
    [
      state,
      startNewGame,
      continueGame,
      saveGame,
      loadGame,
      resetAndDeleteSave,
      placeAt,
      demolishAt,
      demolishEntity,
      selectBuildType,
      setToolMode,
      setSpeed,
      updateSettings,
      rotateBuild,
      resetCamera,
    ]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
};

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
