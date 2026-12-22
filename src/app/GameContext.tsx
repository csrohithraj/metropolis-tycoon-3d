import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { AUTO_SAVE_INTERVAL_MS, SIMULATION_TICK_MS } from '../data/constants';
import {
  deleteSavedGame,
  hasSavedGame,
  listSaveSlots,
  loadGameFromStorage,
  saveGameToStorage,
} from '../storage/saveManager';
import { gameAudio } from '../systems/audio';
import { ConstructionToolOptions, Vec2 } from '../types/construction';
import {
  BuildingTypeId,
  GameMode,
  GameSettings,
  GameState,
  MapId,
  SandboxOptions,
  SaveSlotSummary,
  SimulationSpeed,
  ToolMode,
  ZoneType,
} from '../types/game';
import { GameAction, gameReducer } from './gameReducer';
import { createInitialGameState, makeNotification } from './initialState';

interface NewGameConfig {
  mode?: GameMode;
  mapId?: MapId;
  scenarioId?: string | null;
  cityName?: string;
  sandboxOptions?: SandboxOptions;
  activeSlot?: number;
}

interface GameContextValue {
  state: GameState;
  dispatch: React.Dispatch<GameAction>;
  startNewGame: (config?: NewGameConfig) => void;
  continueGame: (slot?: number) => boolean;
  saveGame: (silent?: boolean, slot?: number) => boolean;
  loadGame: (slot?: number) => boolean;
  deleteSlot: (slot: number) => void;
  getSaveSlots: () => SaveSlotSummary[];
  addFreeformRoad: (start: Vec2, end: Vec2, controlPoint: Vec2 | null) => void;
  updateFreeformRoad: (
    segmentId: string,
    patch: { type?: BuildingTypeId; widthScale?: number; laneCount?: number }
  ) => void;
  deleteFreeformRoad: (segmentId: string) => void;
  placeFreeformBuilding: (point: Vec2) => void;
  demolishFreeformAt: (point: Vec2) => void;
  demolishEntity: (entityId: string) => void;
  upgradeEntity: (entityId: string) => void;
  setPlotZone: (plotId: string) => void;
  setConstructionOptions: (patch: Partial<ConstructionToolOptions>) => void;
  selectBuildType: (type: BuildingTypeId | null) => void;
  selectZoneType: (zone: ZoneType) => void;
  setToolMode: (mode: ToolMode) => void;
  setSpeed: (speed: SimulationSpeed) => void;
  updateSettings: (patch: Partial<GameSettings>) => void;
  rotateBuild: (deltaRad?: number) => void;
  resetCamera: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(gameReducer, undefined, () => createInitialGameState());
  const stateRef = useRef(state);
  stateRef.current = state;
  const prevStageRef = useRef(state.currentStage);

  useEffect(() => {
    gameAudio.configure(
      state.settings.soundEnabled,
      state.settings.soundVolume,
      state.settings.sfxVolume,
      state.settings.ambientVolume,
      state.settings.weather
    );
  }, [
    state.settings.soundEnabled,
    state.settings.soundVolume,
    state.settings.sfxVolume,
    state.settings.ambientVolume,
    state.settings.weather,
  ]);

  useEffect(() => {
    if (state.currentStage > prevStageRef.current && state.screen === 'playing') {
      gameAudio.playMilestone();
    }
    prevStageRef.current = state.currentStage;
  }, [state.currentStage, state.screen]);

  useEffect(() => {
    dispatch({ type: 'SET_HAS_SAVE', hasSave: hasSavedGame() });
  }, []);

  // Main simulation loop
  useEffect(() => {
    if (state.screen !== 'playing' || state.speed === 0 || state.pausedMenuOpen) return;
    const intervalMs = Math.max(700, Math.round(SIMULATION_TICK_MS / state.speed));
    const timer = window.setInterval(() => {
      dispatch({ type: 'SIMULATION_TICK' });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [state.screen, state.speed, state.pausedMenuOpen]);

  // Smooth day/night clock progression
  useEffect(() => {
    if (state.screen !== 'playing' || !state.settings.autoDayNight || state.pausedMenuOpen || state.speed === 0) {
      return;
    }
    const timer = window.setInterval(() => {
      const delta = 0.085 * Math.min(2.2, state.speed);
      dispatch({ type: 'SET_TIME_OF_DAY', timeOfDay: stateRef.current.settings.timeOfDay + delta });
    }, 900);
    return () => window.clearInterval(timer);
  }, [state.screen, state.settings.autoDayNight, state.pausedMenuOpen, state.speed]);

  // Autosave
  useEffect(() => {
    if (state.screen !== 'playing' || !state.settings.autoSave) return;
    const timer = window.setInterval(() => {
      const cur = stateRef.current;
      const hasContent =
        cur.buildings.length > 0 ||
        Object.keys(cur.roadNetwork.segments).length > 0 ||
        cur.plots.some((p) => p.zone !== 'none');
      if (cur.screen !== 'playing' || !hasContent) return;
      const res = saveGameToStorage(cur, cur.activeSlot);
      dispatch({ type: 'SET_SAVE_RESULT', ok: res.ok, savedAt: res.savedAt, silent: true, error: res.error, slot: cur.activeSlot });
    }, AUTO_SAVE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [state.screen, state.settings.autoSave]);

  // Auto-dismiss toasts
  useEffect(() => {
    if (state.notifications.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      for (const n of stateRef.current.notifications) {
        const ttl = n.type === 'milestone' ? 7800 : 4800;
        if (now - n.createdAt > ttl) {
          dispatch({ type: 'DISMISS_NOTIFICATION', id: n.id });
        }
      }
    }, 700);
    return () => window.clearInterval(timer);
  }, [state.notifications.length]);

  const startNewGame = useCallback((config?: NewGameConfig) => {
    gameAudio.playClick();
    gameAudio.startAmbient();
    prevStageRef.current = config?.mode === 'sandbox' ? 6 : 1;
    dispatch({ type: 'START_NEW_GAME', config });
  }, []);

  const saveGame = useCallback((silent = false, slot?: number) => {
    const targetSlot = slot ?? stateRef.current.activeSlot;
    const res = saveGameToStorage(stateRef.current, targetSlot);
    if (!silent) {
      if (res.ok) gameAudio.playSave();
      else gameAudio.playError();
    }
    dispatch({ type: 'SET_SAVE_RESULT', ok: res.ok, savedAt: res.savedAt, silent, error: res.error, slot: targetSlot });
    return res.ok;
  }, []);

  const loadGame = useCallback((slot?: number) => {
    const { data, corrupted, migrated, slot: loadedSlot, fromVersion } = loadGameFromStorage(slot);
    if (corrupted) {
      gameAudio.playError();
      dispatch({
        type: 'ADD_NOTIFICATION',
        notification: makeNotification('error', 'Corrupted Save', 'Saved data could not be read safely.'),
      });
      return false;
    }
    if (!data) {
      dispatch({
        type: 'ADD_NOTIFICATION',
        notification: makeNotification('warning', 'No Save Found', 'No saved city exists in this slot.'),
      });
      return false;
    }
    gameAudio.playSave();
    gameAudio.startAmbient();
    prevStageRef.current = data.currentStage;
    dispatch({ type: 'LOAD_SAVE', save: data, slot: loadedSlot, migrated, fromVersion });
    return true;
  }, []);

  const continueGame = useCallback((slot?: number) => loadGame(slot), [loadGame]);

  const deleteSlot = useCallback((slot: number) => {
    deleteSavedGame(slot);
    dispatch({ type: 'SET_HAS_SAVE', hasSave: hasSavedGame() });
  }, []);

  const getSaveSlots = useCallback(() => listSaveSlots(), []);

  const addFreeformRoad = useCallback((start: Vec2, end: Vec2, controlPoint: Vec2 | null) => {
    gameAudio.playPlace(true);
    dispatch({ type: 'ADD_FREEFORM_ROAD', start, end, controlPoint });
  }, []);

  const updateFreeformRoad = useCallback(
    (segmentId: string, patch: { type?: BuildingTypeId; widthScale?: number; laneCount?: number }) => {
      gameAudio.playClick();
      dispatch({ type: 'UPDATE_FREEFORM_ROAD', segmentId, patch });
    },
    []
  );

  const deleteFreeformRoad = useCallback((segmentId: string) => {
    gameAudio.playDemolish();
    dispatch({ type: 'DELETE_FREEFORM_ROAD', segmentId });
  }, []);

  const placeFreeformBuilding = useCallback((point: Vec2) => {
    gameAudio.playPlace(false);
    dispatch({ type: 'PLACE_FREEFORM_BUILDING', point });
  }, []);

  const demolishFreeformAt = useCallback((point: Vec2) => {
    gameAudio.playDemolish();
    dispatch({ type: 'DEMOLISH_FREEFORM_AT', point });
  }, []);

  const demolishEntity = useCallback((entityId: string) => {
    gameAudio.playDemolish();
    dispatch({ type: 'DEMOLISH_ENTITY', entityId });
  }, []);

  const upgradeEntity = useCallback((entityId: string) => {
    gameAudio.playUpgrade();
    dispatch({ type: 'UPGRADE_ENTITY', entityId });
  }, []);

  const setPlotZone = useCallback((plotId: string) => {
    gameAudio.playZone();
    dispatch({ type: 'SET_PLOT_ZONE', plotId });
  }, []);

  const setConstructionOptions = useCallback((patch: Partial<ConstructionToolOptions>) => {
    gameAudio.playClick();
    dispatch({ type: 'SET_CONSTRUCTION_OPTIONS', patch });
  }, []);

  const selectBuildType = useCallback((type: BuildingTypeId | null) => {
    gameAudio.playClick();
    dispatch({ type: 'SELECT_BUILD_TYPE', buildType: type });
  }, []);

  const selectZoneType = useCallback((zone: ZoneType) => {
    gameAudio.playClick();
    dispatch({ type: 'SELECT_ZONE_TYPE', zoneType: zone });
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

  const rotateBuild = useCallback((deltaRad?: number) => {
    gameAudio.playClick();
    dispatch({ type: 'ROTATE_BUILD', deltaRad });
  }, []);

  const resetCamera = useCallback(() => {
    gameAudio.playClick();
    dispatch({ type: 'RESET_CAMERA' });
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      const cur = stateRef.current;
      if (cur.screen !== 'playing') return;

      if (e.key === 'Escape') {
        if (cur.settingsOpen) dispatch({ type: 'TOGGLE_SETTINGS', open: false });
        else if (cur.helpOpen) dispatch({ type: 'TOGGLE_HELP', open: false });
        else if (cur.creditsOpen) dispatch({ type: 'TOGGLE_CREDITS', open: false });
        else if (cur.managementOpen) dispatch({ type: 'TOGGLE_MANAGEMENT', open: false });
        else if (cur.roadDrawStart) dispatch({ type: 'SET_ROAD_DRAW', start: null, control: null });
        else if (cur.toolMode !== 'select') dispatch({ type: 'SET_TOOL_MODE', mode: 'select' });
        else if (cur.selectedEntityId || cur.selectedRoadSegmentId) {
          dispatch({ type: 'SELECT_ENTITY', entityId: null });
        } else dispatch({ type: 'TOGGLE_PAUSE_MENU' });
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'r' && cur.toolMode === 'build') {
        e.preventDefault();
        rotateBuild(Math.PI / 4);
      } else if (k === 'q' && cur.toolMode === 'build') {
        e.preventDefault();
        rotateBuild(-Math.PI / 12);
      } else if (k === 'e' && cur.toolMode === 'build') {
        e.preventDefault();
        rotateBuild(Math.PI / 12);
      } else if (k === 'b') setToolMode('bulldoze');
      else if (k === 'v') setToolMode('select');
      else if (k === 'g') updateSettings({ showGrid: !cur.settings.showGrid });
      else if (e.key === ' ') {
        e.preventDefault();
        setSpeed(cur.speed === 0 ? 1 : 0);
      } else if (e.key === '1') setSpeed(1);
      else if (e.key === '2') setSpeed(2);
      else if (e.key === '3') setSpeed(4);
      else if ((e.ctrlKey || e.metaKey) && k === 's') {
        e.preventDefault();
        saveGame(false);
      } else if (k === 'c') resetCamera();
      else if (k === 'm') dispatch({ type: 'TOGGLE_MANAGEMENT' });
      else if (k === 't') dispatch({ type: 'SET_OVERLAY', overlay: cur.overlayMode === 'traffic' ? 'none' : 'traffic' });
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
      deleteSlot,
      getSaveSlots,
      addFreeformRoad,
      updateFreeformRoad,
      deleteFreeformRoad,
      placeFreeformBuilding,
      demolishFreeformAt,
      demolishEntity,
      upgradeEntity,
      setPlotZone,
      setConstructionOptions,
      selectBuildType,
      selectZoneType,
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
      deleteSlot,
      getSaveSlots,
      addFreeformRoad,
      updateFreeformRoad,
      deleteFreeformRoad,
      placeFreeformBuilding,
      demolishFreeformAt,
      demolishEntity,
      upgradeEntity,
      setPlotZone,
      setConstructionOptions,
      selectBuildType,
      selectZoneType,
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
