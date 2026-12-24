import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CameraPreset, ScreenMode, ToolMode } from '../types/game';
import { PlacedBuilding } from '../types/construction';

interface CameraRigProps {
  screen: ScreenMode;
  toolMode: ToolMode;
  worldHalf: number;
  cameraPreset: CameraPreset;
  presetTrigger: number;
  resetTrigger: number;
  selectedBuilding: PlacedBuilding | null;
  followPoseRef: React.MutableRefObject<{ pos: THREE.Vector3; dir: THREE.Vector3 } | null>;
}

const AERIAL_POS = new THREE.Vector3(38, 36, 46);
const AERIAL_TARGET = new THREE.Vector3(0, 0, 0);

export const CameraRig: React.FC<CameraRigProps> = ({
  screen,
  toolMode,
  worldHalf,
  cameraPreset,
  presetTrigger,
  resetTrigger,
  selectedBuilding,
  followPoseRef,
}) => {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const keysRef = useRef<Set<string>>(new Set());
  const desiredPosRef = useRef<THREE.Vector3 | null>(null);
  const desiredTargetRef = useRef<THREE.Vector3 | null>(null);
  const forwardRef = useRef(new THREE.Vector3());
  const rightRef = useRef(new THREE.Vector3());
  const moveRef = useRef(new THREE.Vector3());

  useEffect(() => {
    if (resetTrigger > 0 || screen === 'playing') {
      desiredPosRef.current = AERIAL_POS.clone();
      desiredTargetRef.current = AERIAL_TARGET.clone();
    }
  }, [resetTrigger, screen]);

  useEffect(() => {
    if (presetTrigger === 0 || screen !== 'playing') return;
    if (cameraPreset === 'aerial') {
      desiredPosRef.current = new THREE.Vector3(38, 36, 46);
      desiredTargetRef.current = new THREE.Vector3(0, 0, 0);
    } else if (cameraPreset === 'district') {
      desiredPosRef.current = new THREE.Vector3(14, 15, 18);
      desiredTargetRef.current = new THREE.Vector3(0, 1, 0);
    } else if (cameraPreset === 'street') {
      desiredPosRef.current = new THREE.Vector3(6, 3.8, 12);
      desiredTargetRef.current = new THREE.Vector3(0, 1.5, 0);
    } else if (cameraPreset === 'focus' && selectedBuilding) {
      desiredPosRef.current = new THREE.Vector3(selectedBuilding.x + 10, selectedBuilding.y + 9.5, selectedBuilding.z + 12);
      desiredTargetRef.current = new THREE.Vector3(selectedBuilding.x, selectedBuilding.y + 1.5, selectedBuilding.z);
    }
  }, [cameraPreset, presetTrigger, screen, selectedBuilding]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysRef.current.add(k);
        desiredPosRef.current = null;
        desiredTargetRef.current = null;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    const onBlur = () => keysRef.current.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useFrame(({ clock }, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    // Cinematic Menu Orbit pulled back nicely so the entire curved metropolis sits right of menu card
    if (screen === 'menu') {
      const t = clock.elapsedTime * 0.11;
      const r = 48;
      camera.position.set(Math.cos(t) * r + 4, 24 + Math.sin(t * 0.6) * 3.0, Math.sin(t) * r + 4);
      controls.target.set(-5, 3.0, -2);
      controls.update();
      return;
    }

    // In-game Cinematic Orbit preset
    if (cameraPreset === 'cinematic') {
      const t = clock.elapsedTime * 0.18;
      const r = 32;
      camera.position.lerp(
        new THREE.Vector3(Math.cos(t) * r, 16 + Math.sin(t * 0.8) * 3, Math.sin(t) * r),
        Math.min(1, delta * 2.5)
      );
      controls.target.lerp(new THREE.Vector3(0, 2, 0), Math.min(1, delta * 2.5));
      controls.update();
      return;
    }

    // Vehicle Follow Camera
    if (cameraPreset === 'follow' && followPoseRef.current) {
      const { pos, dir } = followPoseRef.current;
      const behind = pos.clone().sub(dir.clone().multiplyScalar(5.5)).add(new THREE.Vector3(0, 3.2, 0));
      camera.position.lerp(behind, Math.min(1, delta * 4.5));
      controls.target.lerp(pos, Math.min(1, delta * 6));
      controls.update();
      return;
    }

    // Smooth camera preset / reset glide
    if (desiredPosRef.current && desiredTargetRef.current) {
      const a = Math.min(1, delta * 5.2);
      camera.position.lerp(desiredPosRef.current, a);
      controls.target.lerp(desiredTargetRef.current, a);
      if (
        camera.position.distanceTo(desiredPosRef.current) < 0.25 &&
        controls.target.distanceTo(desiredTargetRef.current) < 0.2
      ) {
        desiredPosRef.current = null;
        desiredTargetRef.current = null;
      }
    }

    // Keyboard WASD / Arrow pan
    const keys = keysRef.current;
    if (keys.size > 0) {
      const speed = 34 * delta;
      forwardRef.current.set(0, 0, -1).applyQuaternion(camera.quaternion);
      forwardRef.current.y = 0;
      forwardRef.current.normalize();
      rightRef.current.set(1, 0, 0).applyQuaternion(camera.quaternion);
      rightRef.current.y = 0;
      rightRef.current.normalize();

      moveRef.current.set(0, 0, 0);
      if (keys.has('w') || keys.has('arrowup')) moveRef.current.add(forwardRef.current);
      if (keys.has('s') || keys.has('arrowdown')) moveRef.current.sub(forwardRef.current);
      if (keys.has('d') || keys.has('arrowright')) moveRef.current.add(rightRef.current);
      if (keys.has('a') || keys.has('arrowleft')) moveRef.current.sub(rightRef.current);

      if (moveRef.current.lengthSq() > 0) {
        moveRef.current.normalize().multiplyScalar(speed);
        camera.position.add(moveRef.current);
        controls.target.add(moveRef.current);
      }
    }

    const limit = worldHalf + 16;
    const cx = THREE.MathUtils.clamp(controls.target.x, -limit, limit);
    const cz = THREE.MathUtils.clamp(controls.target.z, -limit, limit);
    const dx = cx - controls.target.x;
    const dz = cz - controls.target.z;
    if (dx !== 0 || dz !== 0) {
      controls.target.x = cx;
      controls.target.z = cz;
      camera.position.x += dx;
      camera.position.z += dz;
    }

    controls.update();
  });

  const interactiveTool = toolMode !== 'select';
  const mouseButtons = interactiveTool
    ? {
        LEFT: undefined as unknown as THREE.MOUSE,
        MIDDLE: THREE.MOUSE.PAN,
        RIGHT: THREE.MOUSE.ROTATE,
      }
    : {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.PAN,
        RIGHT: THREE.MOUSE.PAN,
      };

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={screen === 'playing' && cameraPreset !== 'cinematic'}
      enableDamping
      dampingFactor={0.08}
      minDistance={6}
      maxDistance={155}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI / 2 - 0.1}
      screenSpacePanning={false}
      mouseButtons={mouseButtons}
      onStart={() => {
        desiredPosRef.current = null;
        desiredTargetRef.current = null;
      }}
    />
  );
};
