import { useEffect, useRef } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface CameraTarget {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov?: number;
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Smoothly interpolates the camera toward a target position/lookAt each frame.
 * Mounted once inside Canvas; reads the ref-like target via props getter.
 */
export function CameraController({ getTarget }: { getTarget: () => CameraTarget }) {
  const { camera } = useThree();
  const desiredPos = useRef(new THREE.Vector3());
  const desiredLook = useRef(new THREE.Vector3());
  const currentLook = useRef(new THREE.Vector3(0, 0, 0));
  const initialized = useRef(false);

  useFrame((_, delta) => {
    const target = getTarget();
    desiredPos.current.set(...target.position);
    desiredLook.current.set(...target.lookAt);

    if (!initialized.current) {
      camera.position.copy(desiredPos.current);
      currentLook.current.copy(desiredLook.current);
      initialized.current = true;
      return;
    }

    const t = 1 - Math.pow(0.001, delta); // frame-rate independent smoothing
    const eased = easeInOutCubic(Math.min(t * 1.6, 1));
    camera.position.lerp(desiredPos.current, eased);
    currentLook.current.lerp(desiredLook.current, eased);
    camera.lookAt(currentLook.current);

    if (target.fov) {
      const cam = camera as THREE.PerspectiveCamera;
      if (Math.abs(cam.fov - target.fov) > 0.01) {
        cam.fov += (target.fov - cam.fov) * eased;
        cam.updateProjectionMatrix();
      }
    }
  });

  useEffect(() => {
    const target = getTarget();
    camera.position.set(...target.position);
    camera.lookAt(...target.lookAt);
    initialized.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
