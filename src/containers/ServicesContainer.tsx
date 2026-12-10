import { useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Text, Float } from '@react-three/drei';
import * as THREE from 'three';
import type { ServiceCategory, Service } from '@/lib/data';
import { CameraController, type CameraTarget } from '@/three/CameraController';

const CAT_COLORS = ['#E9E1D2', '#D8E8DF', '#F0DCD4', '#DCE6F3', '#E8DFF0'];

function Pedestal({
  index,
  category,
  services,
  hovered,
  onHover,
  onSelect,
}: {
  index: number;
  category: ServiceCategory;
  services: Service[];
  hovered: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const glow = useRef<THREE.PointLight>(null);
  const scaleTarget = useRef(new THREE.Vector3(1, 1, 1));
  const isHovered = hovered === category.id;
  const color = CAT_COLORS[index % CAT_COLORS.length];

  useFrame((state, delta) => {
    if (!group.current) return;
    const s = isHovered ? 1.06 : 1;
    scaleTarget.current.set(s, s, s);
    group.current.scale.lerp(scaleTarget.current, delta * 8);
    if (glow.current) {
      const t = isHovered ? 1.4 : 0.45;
      glow.current.intensity += (t - glow.current.intensity) * delta * 6;
    }
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.3 + index) * 0.04;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      <group
        ref={group}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(category.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(category.id);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          onHover(null);
          document.body.style.cursor = 'auto';
        }}
      >
        <mesh position={[0, -1.5, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[1.7, 1.9, 0.35, 32]} />
          <meshStandardMaterial color="#FAF6F0" metalness={0.25} roughness={0.5} />
        </mesh>
        <mesh position={[0, -1.34, 0]}>
          <torusGeometry args={[1.72, 0.03, 12, 48]} />
          <meshStandardMaterial color="#B99A6A" metalness={0.78} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.1, 0]} castShadow>
          <boxGeometry args={[2.2, 2.6, 2.2]} />
          <meshStandardMaterial color={color} metalness={0.22} roughness={0.42} />
        </mesh>
        <mesh position={[0, 0.1, 1.12]}>
          <planeGeometry args={[2.0, 2.4]} />
          <meshStandardMaterial color="#FAF6F0" metalness={0.15} roughness={0.5} />
        </mesh>
        {[1.25, -1.05].map((y, i) => (
          <mesh key={i} position={[0, y, 1.14]}>
            <boxGeometry args={[2.0, 0.05, 0.03]} />
            <meshStandardMaterial color="#B99A6A" metalness={0.78} roughness={0.28} />
          </mesh>
        ))}
        <Float speed={1.4} floatIntensity={0.35} rotationIntensity={0.2}>
          <mesh position={[0, 1.95, 0]} castShadow>
            <octahedronGeometry args={[0.34]} />
            <meshStandardMaterial color="#B99A6A" metalness={0.82} roughness={0.24} />
          </mesh>
        </Float>
        <pointLight ref={glow} position={[0, 1.4, 1.6]} color="#F2E7C8" intensity={0.5} distance={6} />
      </group>

      <group position={[0, -2.35, 0.4]}>
        <Text fontSize={0.22} color="#45413D" anchorX="center" anchorY="middle" maxWidth={4.4} fontWeight={600}>
          {category.name}
        </Text>
        <Text fontSize={0.15} color="#8E7147" anchorX="center" anchorY="middle" position={[0, -0.32, 0]}>
          {`${services.length} services`}
        </Text>
      </group>
    </group>
  );
}

const DEFAULT_SERVICES_CAMERA: CameraTarget = { position: [0, 2.4, 13.5], lookAt: [0, 0.5, 0] };

export function ServicesExhibitionScene({
  categories,
  servicesByCategory,
  cameraTarget = DEFAULT_SERVICES_CAMERA,
  onSelect,
}: {
  categories: ServiceCategory[];
  servicesByCategory: Map<string, Service[]>;
  cameraTarget?: CameraTarget;
  onSelect: (id: string) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const spacing = 5.4;
  const total = categories.length;
  const half = Math.floor(total / 2);

  return (
    <Canvas camera={{ position: [0, 2.4, 13.5], fov: 42 }} dpr={[1, 1.8]} shadows className="!absolute inset-0">
      <color attach="background" args={['#F7F1E8']} />
      <fog attach="fog" args={['#F7F1E8', 16, 38]} />
      <CameraController getTarget={() => cameraTarget} />
      <ambientLight intensity={0.85} color="#fff9f0" />
      <directionalLight position={[6, 10, 6]} intensity={1.0} color="#fff4e2" castShadow shadow-mapSize={[1024, 1024]} />

      {categories.map((cat, i) => {
        const offset = i - half;
        const x = offset * spacing + (total % 2 === 0 && offset >= 0 ? spacing / 2 : 0);
        const z = -Math.abs(offset) * 1.6;
        return (
          <group key={cat.id} position={[x, 0, z]}>
            <Pedestal
              index={i}
              category={cat}
              services={servicesByCategory.get(cat.id) ?? []}
              hovered={hovered}
              onHover={setHovered}
              onSelect={onSelect}
            />
          </group>
        );
      })}

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.52, 0]} receiveShadow>
        <planeGeometry args={[80, 40]} />
        <meshStandardMaterial color="#EFE6D8" metalness={0.1} roughness={0.8} />
      </mesh>
      <ContactShadows position={[0, -2.5, 0]} opacity={0.28} scale={40} blur={2.2} far={5} color="#8E7147" />
    </Canvas>
  );
}
