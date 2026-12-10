import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { MotionValue } from 'framer-motion';
import * as THREE from 'three';

type DoorPhase = 'closed' | 'opening' | 'open';

/** Sliding container doors in Luxury Pastel champagne-cream and gold. */
export function IntroDoors({
  progress,
  phase,
}: {
  progress: MotionValue<number>;
  phase: DoorPhase;
}) {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);

  useFrame(() => {
    const t = progress.get();
    const open = Math.min(Math.max(t, 0), 1);
    const travel = open * 4.2;
    if (left.current) left.current.position.x = -2.1 - travel;
    if (right.current) right.current.position.x = 2.1 + travel;
  });

  const [reduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const hidden = phase === 'open';

  return (
    <group position={[0, 2.2, 0.9]}>
      <group ref={reduced ? undefined : left} position={reduced ? [-6.3, 0, 0] : [-2.1, 0, 0]}>
        <DoorPanel side="left" hidden={hidden} />
      </group>
      <group ref={reduced ? undefined : right} position={reduced ? [6.3, 0, 0] : [2.1, 0, 0]}>
        <DoorPanel side="right" hidden={hidden} />
      </group>
    </group>
  );
}

function DoorPanel({ side, hidden }: { side: 'left' | 'right'; hidden: boolean }) {
  const [w, h, d] = [4.2, 4.4, 0.25];
  if (hidden) return null;
  const ribs = 10;
  return (
    <group>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#E9E1D2" metalness={0.25} roughness={0.42} />
      </mesh>
      {Array.from({ length: ribs }).map((_, i) => (
        <mesh key={i} position={[0, -h / 2 + ((i + 0.5) / ribs) * h, d / 2 + 0.03]} castShadow>
          <boxGeometry args={[w * 0.96, h / ribs / 3.2, 0.06]} />
          <meshStandardMaterial color="#DFD4C2" metalness={0.28} roughness={0.45} />
        </mesh>
      ))}
      <mesh position={[0, h / 2 - 0.3, d / 2 + 0.05]}>
        <boxGeometry args={[w * 0.9, 0.07, 0.03]} />
        <meshStandardMaterial color="#B99A6A" metalness={0.78} roughness={0.28} />
      </mesh>
      <mesh position={[0, -h / 2 + 0.3, d / 2 + 0.05]}>
        <boxGeometry args={[w * 0.9, 0.07, 0.03]} />
        <meshStandardMaterial color="#B99A6A" metalness={0.78} roughness={0.28} />
      </mesh>
      <mesh position={[side === 'left' ? w / 2 - 0.35 : -w / 2 + 0.35, 0, d / 2 + 0.06]}>
        <boxGeometry args={[0.09, h * 0.5, 0.05]} />
        <meshStandardMaterial color="#B99A6A" metalness={0.8} roughness={0.26} />
      </mesh>
    </group>
  );
}

/** Warm champagne spotlight that intensifies as the doors part. */
export function GoldenGlow({ progress }: { progress: MotionValue<number> }) {
  const light = useRef<THREE.PointLight>(null);
  useFrame(() => {
    if (light.current) light.current.intensity = 0.5 + progress.get() * 1.4;
  });
  return <pointLight ref={light} position={[0, 2.2, 3]} color="#F2E7C8" intensity={0.5} distance={14} />;
}
