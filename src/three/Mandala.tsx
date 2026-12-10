import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function MandalaRing({
  radius,
  segments,
  thickness,
  color,
}: {
  radius: number;
  segments: number;
  thickness: number;
  color: string;
}) {
  const geometry = useMemo(
    () => new THREE.TorusGeometry(radius, thickness, 8, segments),
    [radius, segments, thickness],
  );
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color={color} metalness={0.72} roughness={0.34} />
    </mesh>
  );
}

function MandalaPetal({ angle, radius, color }: { angle: number; radius: number; color: string }) {
  return (
    <group rotation={[0, 0, angle]}>
      <mesh position={[radius * 0.62, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.08, radius * 0.56, 4, 8]} />
        <meshStandardMaterial color={color} metalness={0.58} roughness={0.38} />
      </mesh>
    </group>
  );
}

/** Ornamental mandala built procedurally in Luxury Pastel champagne gold & warm ivory. */
export function Mandala({ color = '#B99A6A' }: { color?: string }) {
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (group.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      group.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.12) * 0.06;
    }
  });

  const petals = 16;
  const innerPetals = 12;

  return (
    <group ref={group} position={[0, 0, -0.2]}>
      <MandalaRing radius={3.4} segments={64} thickness={0.035} color={color} />
      <MandalaRing radius={2.9} segments={48} thickness={0.022} color="#D6BE96" />
      <MandalaRing radius={2.0} segments={48} thickness={0.016} color="#E9E1D2" />
      {Array.from({ length: petals }).map((_, i) => (
        <MandalaPetal key={i} angle={(i / petals) * Math.PI * 2} radius={3.15} color={color} />
      ))}
      {Array.from({ length: innerPetals }).map((_, i) => (
        <MandalaPetal
          key={`in${i}`}
          angle={(i / innerPetals) * Math.PI * 2 + 0.13}
          radius={2.45}
          color="#D6BE96"
        />
      ))}
      <MandalaRing radius={1.2} segments={32} thickness={0.045} color={color} />
    </group>
  );
}
