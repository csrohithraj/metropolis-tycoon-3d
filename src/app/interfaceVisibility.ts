import type { ScreenMode } from '../types/game';

export function shouldToggleInterface(
  screen: ScreenMode,
  key: string,
  repeated: boolean,
  target: { tagName?: string; isContentEditable?: boolean } | null
): boolean {
  const tagName = target?.tagName?.toUpperCase();
  const isTextEntry = tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT';
  return (
    screen === 'playing' &&
    key.toLowerCase() === 'u' &&
    !repeated &&
    !isTextEntry &&
    !target?.isContentEditable
  );
}

export function getInterfaceVisibility(screen: ScreenMode, uiHidden: boolean) {
  return {
    showGameControls: screen === 'playing' && !uiHidden,
    showGlobalOverlays: !uiHidden,
    showRestoreButton: screen === 'playing' && uiHidden,
  };
}
