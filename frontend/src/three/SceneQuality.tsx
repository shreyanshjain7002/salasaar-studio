import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';

/** True on phones and machines with few cores: skip antialiasing and real-time shadows there. */
export const LOW_POWER_DEVICE =
  typeof window !== 'undefined' &&
  (window.innerWidth < 640 || (navigator.hardwareConcurrency ?? 8) <= 4);

const MIN_DPR = 0.75;

/** Lowers render resolution step by step when a device can't hold its frame rate. */
export function AdaptiveResolution() {
  const setDpr = useThree((s) => s.setDpr);
  const initialDpr = useThree((s) => s.viewport.initialDpr);
  const [dpr, setLocalDpr] = useState(initialDpr);

  useEffect(() => {
    if (dpr !== initialDpr) setDpr(dpr);
  }, [dpr, initialDpr, setDpr]);

  return (
    <PerformanceMonitor
      ms={300}
      iterations={6}
      bounds={() => [38, 58]}
      onDecline={() => setLocalDpr((current) => Math.max(MIN_DPR, current - 0.25))}
    />
  );
}

/**
 * Re-renders the shadow map only for a short window after mount and whenever `trigger` changes.
 * Use in scenes whose shadow casters are still most of the time.
 */
export function ShadowsOnChange({ trigger = '', seconds = 1 }: { trigger?: string; seconds?: number }) {
  const gl = useThree((s) => s.gl);
  const remaining = useRef(seconds);

  useEffect(() => {
    remaining.current = seconds;
  }, [trigger, seconds]);

  useFrame((_, delta) => {
    gl.shadowMap.autoUpdate = false;
    if (remaining.current <= 0) return;
    remaining.current -= Math.min(delta, 0.05);
    gl.shadowMap.needsUpdate = true;
  });

  return null;
}
