import { useEffect, useRef } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface CameraTarget {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov?: number;
  /** Higher follows the target faster. Omit for the default slow drift. */
  speed?: number;
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Smoothly interpolates the camera toward a target position/lookAt each frame.
 * Clamps frame delta to prevent tab-switch spikes and skips redundant matrix work once settled.
 */
export function CameraController({ getTarget }: { getTarget: () => CameraTarget }) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const getTargetRef = useRef(getTarget);
  getTargetRef.current = getTarget;

  const desiredPos = useRef(new THREE.Vector3());
  const desiredLook = useRef(new THREE.Vector3());
  const currentLook = useRef(new THREE.Vector3(0, 0, 0));
  const initialized = useRef(false);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const target = getTargetRef.current();
    desiredPos.current.set(...target.position);
    desiredLook.current.set(...target.lookAt);

    if (!initialized.current) {
      camera.position.copy(desiredPos.current);
      currentLook.current.copy(desiredLook.current);
      camera.lookAt(currentLook.current);
      initialized.current = true;
      return;
    }

    const posDistSq = camera.position.distanceToSquared(desiredPos.current);
    const lookDistSq = currentLook.current.distanceToSquared(desiredLook.current);
    const cam = camera as THREE.PerspectiveCamera;
    const fovDiff = target.fov ? Math.abs(cam.fov - target.fov) : 0;

    if (posDistSq < 1e-5 && lookDistSq < 1e-5 && fovDiff <= 0.01) {
      return;
    }

    // Keeps on-demand canvases rendering until the camera has settled.
    invalidate();

    const t = 1 - Math.pow(0.001, dt);
    const eased = target.speed ? 1 - Math.exp(-target.speed * dt) : easeInOutCubic(Math.min(t * 1.6, 1));
    camera.position.lerp(desiredPos.current, eased);
    currentLook.current.lerp(desiredLook.current, eased);
    camera.lookAt(currentLook.current);

    if (target.fov && fovDiff > 0.01) {
      cam.fov += (target.fov - cam.fov) * eased;
      cam.updateProjectionMatrix();
    }
  });

  // A new framing (resize, breakpoint) must wake an on-demand canvas.
  useEffect(() => invalidate(), [getTarget, invalidate]);

  useEffect(() => {
    const target = getTargetRef.current();
    camera.position.set(...target.position);
    currentLook.current.set(...target.lookAt);
    camera.lookAt(currentLook.current);
    initialized.current = true;
  }, [camera]);

  return null;
}
