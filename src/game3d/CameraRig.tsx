import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { ScreenMode, ToolMode } from '../types/game';
import { WORLD_HALF } from '../data/constants';

interface CameraRigProps {
  screen: ScreenMode;
  toolMode: ToolMode;
  resetTrigger: number;
}

const DEFAULT_POS = new THREE.Vector3(24, 24, 28);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);

export const CameraRig: React.FC<CameraRigProps> = ({ screen, toolMode, resetTrigger }) => {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const keysRef = useRef<Set<string>>(new Set());
  const resettingRef = useRef(false);
  const forwardRef = useRef(new THREE.Vector3());
  const rightRef = useRef(new THREE.Vector3());
  const moveRef = useRef(new THREE.Vector3());

  // Reset camera when trigger increments
  useEffect(() => {
    if (resetTrigger > 0) {
      resettingRef.current = true;
    }
  }, [resetTrigger]);

  // Smooth jump to play camera when entering gameplay
  useEffect(() => {
    if (screen === 'playing') {
      resettingRef.current = true;
    }
  }, [screen]);

  // WASD / Arrow keyboard panning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysRef.current.add(k);
        resettingRef.current = false;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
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

    // Gentle cinematic showcase orbit on the Main Menu
    if (screen === 'menu') {
      const t = clock.elapsedTime * 0.14;
      const radius = 34;
      camera.position.x = Math.cos(t) * radius;
      camera.position.z = Math.sin(t) * radius;
      camera.position.y = 20 + Math.sin(t * 0.7) * 2.5;
      controls.target.set(0, 1.5, 0);
      controls.update();
      return;
    }

    if (resettingRef.current) {
      const alpha = Math.min(1, delta * 5.5);
      camera.position.lerp(DEFAULT_POS, alpha);
      controls.target.lerp(DEFAULT_TARGET, alpha);
      if (
        camera.position.distanceTo(DEFAULT_POS) < 0.25 &&
        controls.target.distanceTo(DEFAULT_TARGET) < 0.15
      ) {
        resettingRef.current = false;
      }
    }

    // Keyboard pan
    const keys = keysRef.current;
    if (keys.size > 0) {
      const speed = 26 * delta;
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

    // Clamp pan target inside reasonable bounds around the city
    const limit = WORLD_HALF + 8;
    const clampedX = THREE.MathUtils.clamp(controls.target.x, -limit, limit);
    const clampedZ = THREE.MathUtils.clamp(controls.target.z, -limit, limit);
    const dx = clampedX - controls.target.x;
    const dz = clampedZ - controls.target.z;
    if (dx !== 0 || dz !== 0) {
      controls.target.x = clampedX;
      controls.target.z = clampedZ;
      camera.position.x += dx;
      camera.position.z += dz;
    }

    controls.update();
  });

  // In build/bulldoze mode, keep LEFT click strictly for placing/removing while RIGHT drag orbits & MIDDLE drag pans.
  // In select mode, LEFT drag orbits cleanly without interfering with building clicks (click vs drag guarded).
  const mouseButtons =
    toolMode === 'select'
      ? {
          LEFT: THREE.MOUSE.ROTATE,
          MIDDLE: THREE.MOUSE.PAN,
          RIGHT: THREE.MOUSE.PAN,
        }
      : {
          LEFT: undefined as unknown as THREE.MOUSE,
          MIDDLE: THREE.MOUSE.PAN,
          RIGHT: THREE.MOUSE.ROTATE,
        };

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={screen === 'playing'}
      enableDamping
      dampingFactor={0.08}
      minDistance={10}
      maxDistance={68}
      minPolarAngle={0.28}
      maxPolarAngle={Math.PI / 2 - 0.14}
      screenSpacePanning={false}
      mouseButtons={mouseButtons}
      onStart={() => {
        resettingRef.current = false;
      }}
    />
  );
};
