import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Text, Html } from '@react-three/drei';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useProcessStages, type ProcessStage } from '@/lib/data';
import { CameraController, type CameraTarget } from '@/three/CameraController';
import { OverlayShell } from '@/components/OverlayShell';
import { useStudio } from '@/state/studioState';

const ISLAND_COLORS = ['#D8E8DF', '#DCE6F3', '#F0DCD4', '#E8DFF0', '#F2E7C8'];

function Bridge({ a, b }: { a: THREE.Vector3; b: THREE.Vector3 }) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const len = a.distanceTo(b);
  const angle = Math.atan2(b.x - a.x, b.z - a.z);
  return (
    <group position={[mid.x, -0.22, mid.z]} rotation={[0, angle, 0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.9, 0.12, len]} />
        <meshStandardMaterial color="#E9E1D2" metalness={0.2} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[0.68, 0.035, len]} />
        <meshStandardMaterial color="#B99A6A" metalness={0.78} roughness={0.28} />
      </mesh>
    </group>
  );
}

function Island({
  stage,
  index,
  position,
  hovered,
  focused,
  onHover,
  onSelect,
}: {
  stage: ProcessStage;
  index: number;
  position: [number, number, number];
  hovered: string | null;
  focused: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const emblem = useRef<THREE.Mesh>(null);
  const beacon = useRef<THREE.PointLight>(null);
  const scaleTarget = useRef(new THREE.Vector3(1, 1, 1));
  const isHovered = hovered === stage.id || focused;
  const color = ISLAND_COLORS[index % ISLAND_COLORS.length];

  useFrame((state, delta) => {
    if (!group.current) return;
    const s = isHovered ? 1.07 : 1;
    scaleTarget.current.set(s, s, s);
    group.current.scale.lerp(scaleTarget.current, delta * 8);
    if (beacon.current) {
      const t = isHovered ? 1.5 : 0.45;
      beacon.current.intensity += (t - beacon.current.intensity) * delta * 6;
    }
    if (emblem.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      emblem.current.rotation.y = state.clock.elapsedTime * 0.45;
    }
  });

  return (
    <group position={position}>
      <group
        ref={group}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(stage.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(stage.id);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          onHover(null);
          document.body.style.cursor = 'auto';
        }}
      >
        {/* Sculpted pastel rocky base */}
        <mesh position={[0, -0.95, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.9, 2.35, 1.3, 10]} />
          <meshStandardMaterial color="#E5D9C7" metalness={0.15} roughness={0.78} />
        </mesh>
        {/* Pastel island plateau */}
        <mesh position={[0, -0.32, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[2.05, 1.9, 0.38, 24]} />
          <meshStandardMaterial color={color} metalness={0.18} roughness={0.48} />
        </mesh>
        {/* Champagne gold ring */}
        <mesh position={[0, -0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.55, 1.75, 32]} />
          <meshStandardMaterial color="#B99A6A" metalness={0.78} roughness={0.28} />
        </mesh>
        {/* Rotating champagne gold emblem */}
        <mesh ref={emblem} position={[0, 0.78, 0]} castShadow>
          <torusKnotGeometry args={[0.38, 0.11, 64, 8]} />
          <meshStandardMaterial color="#B99A6A" metalness={0.82} roughness={0.24} />
        </mesh>
        {/* Stage number marker */}
        <mesh position={[0, 0.05, 1.3]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.42, 24]} />
          <meshStandardMaterial color="#FAF6F0" metalness={0.2} roughness={0.4} />
        </mesh>
        <Text
          position={[0, 0.08, 1.3]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={0.38}
          color="#45413D"
          anchorX="center"
          anchorY="middle"
          fontWeight={700}
        >
          {String(stage.stage_number).padStart(2, '0')}
        </Text>
        <pointLight ref={beacon} position={[0, 1.6, 0]} color="#F2E7C8" intensity={0.45} distance={7} />
      </group>

      <Text
        position={[0, 0.02, 2.58]}
        fontSize={0.28}
        color="#45413D"
        anchorX="center"
        maxWidth={3.6}
        textAlign="center"
        fontWeight={600}
      >
        {stage.title}
      </Text>

      <Html center position={[0, -0.45, 2.58]} distanceFactor={9} transform>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelect(stage.id);
          }}
          className={`text-[9px] uppercase tracking-widest border px-2.5 py-0.5 transition-colors whitespace-nowrap ${
            focused
              ? 'bg-champagne text-pearl border-champagne'
              : 'bg-pearl/95 text-charcoal border-champagne/60 hover:bg-champagne hover:text-pearl'
          }`}
        >
          Stage {String(stage.stage_number).padStart(2, '0')}
        </button>
      </Html>
    </group>
  );
}

const DEFAULT_WORKFLOW_CAMERA: CameraTarget = { position: [0, 12.8, 16.5], lookAt: [0, -0.6, 0] };

export function WorkflowHarborScene({
  stages,
  focusedId,
  onSelect,
}: {
  stages: ProcessStage[];
  focusedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const R = 8.2;
  const positions = useMemo(
    () =>
      stages.map((_, i) => {
        const angle = (i / Math.max(stages.length, 1)) * Math.PI * 2 + Math.PI / 2;
        return new THREE.Vector3(Math.cos(angle) * R, 0, Math.sin(angle) * R);
      }),
    [stages],
  );

  const cameraTarget: CameraTarget = useMemo(() => {
    if (!focusedId) return DEFAULT_WORKFLOW_CAMERA;
    const idx = stages.findIndex((s) => s.id === focusedId);
    if (idx === -1 || !positions[idx]) return DEFAULT_WORKFLOW_CAMERA;
    const p = positions[idx];
    const dir = p.clone().normalize();
    return {
      position: [p.x + dir.x * 5.2, 6.2, p.z + dir.z * 5.2 + 3.2],
      lookAt: [p.x, 0.2, p.z],
    };
  }, [focusedId, stages, positions]);

  return (
    <Canvas camera={{ position: [0, 12.8, 16.5], fov: 42 }} dpr={[1, 1.8]} shadows className="!absolute inset-0">
      <color attach="background" args={['#F7F1E8']} />
      <fog attach="fog" args={['#F7F1E8', 26, 65]} />
      <CameraController getTarget={() => cameraTarget} />
      <ambientLight intensity={0.88} color="#fff9f0" />
      <directionalLight position={[8, 16, 8]} intensity={1.0} color="#fff4e2" castShadow shadow-mapSize={[1024, 1024]} />

      {/* Pastel coastal water */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.65, 0]}>
        <circleGeometry args={[48, 48]} />
        <meshStandardMaterial color="#DCE6F3" metalness={0.28} roughness={0.35} />
      </mesh>
      {/* Central harbor plaza */}
      <mesh position={[0, -0.65, 0]} receiveShadow>
        <cylinderGeometry args={[3.9, 4.3, 0.85, 32]} />
        <meshStandardMaterial color="#FAF6F0" metalness={0.2} roughness={0.48} />
      </mesh>
      <mesh position={[0, -0.21, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.2, 3.55, 48]} />
        <meshStandardMaterial color="#B99A6A" metalness={0.78} roughness={0.28} />
      </mesh>

      {/* Champagne bridges between consecutive islands */}
      {positions.map((p, i) => {
        const next = positions[(i + 1) % positions.length];
        return <Bridge key={i} a={p} b={next} />;
      })}
      {/* Bridges anchored cleanly to central plaza perimeter */}
      {positions.map((p, i) => (
        <Bridge key={`c${i}`} a={p.clone().normalize().multiplyScalar(3.5)} b={p.clone().normalize().multiplyScalar(6.3)} />
      ))}

      {stages.map((stage, i) => (
        <Island
          key={stage.id}
          stage={stage}
          index={i}
          position={[positions[i].x, 0, positions[i].z]}
          hovered={hovered}
          focused={focusedId === stage.id}
          onHover={setHovered}
          onSelect={onSelect}
        />
      ))}
    </Canvas>
  );
}

/**
 * Container 04 — Our Process (Option A: Five-Island Harbour)
 * Scroll-based & click exploration across the 5 circular workflow islands.
 */
export function ProcessHarbourContainer() {
  const { revealed, setActive, openProcessStage } = useStudio();
  const { data: stages } = useProcessStages();
  const [focusedIndex, setFocusedIndex] = useState<number>(0);

  const open = revealed === 'workflow';
  const currentStage = stages[focusedIndex] ?? stages[0];

  const stepStage = (dir: number) => {
    if (stages.length === 0) return;
    setFocusedIndex((prev) => (prev + dir + stages.length) % stages.length);
  };

  return (
    <OverlayShell
      open={open}
      onClose={() => setActive(null)}
      title="Our Process — Five-Island Harbour"
      eyebrow="04 / OUR PROCESS · OPTION A"
      fullStage
    >
      <div
        className="space-y-5"
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > 25) {
            stepStage(e.deltaY > 0 ? 1 : -1);
          }
        }}
      >
        {/* Interactive 3D 5-Island Harbour */}
        <div className="relative h-[320px] sm:h-[400px] border border-champagne/35 overflow-hidden bg-ivory">
          <WorkflowHarborScene
            stages={stages}
            focusedId={currentStage?.id ?? null}
            onSelect={(id) => {
              const idx = stages.findIndex((s) => s.id === id);
              if (idx !== -1) setFocusedIndex(idx);
              openProcessStage(id);
            }}
          />
          <div className="pointer-events-none absolute top-3 left-3 bg-pearl/92 border border-champagne/35 px-3 py-1.5">
            <p className="text-[10px] uppercase tracking-[0.22em] text-champagneDeep">
              Scroll or click an island to transition camera
            </p>
          </div>
          <div className="absolute bottom-3 right-3 flex items-center gap-2">
            <button
              onClick={() => stepStage(-1)}
              aria-label="Previous process island"
              className="p-2 bg-pearl/95 border border-champagne/45 text-charcoal hover:bg-champagne hover:text-pearl transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => stepStage(1)}
              aria-label="Next process island"
              className="p-2 bg-pearl/95 border border-champagne/45 text-charcoal hover:bg-champagne hover:text-pearl transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* Island Stage Selector Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {stages.map((s, i) => {
            const active = i === focusedIndex;
            return (
              <button
                key={s.id}
                onClick={() => setFocusedIndex(i)}
                className={`text-left p-3 border transition-all ${
                  active
                    ? 'border-champagne bg-softbutter/60 shadow-sm'
                    : 'border-champagne/25 bg-pearl/85 hover:border-champagne/60'
                }`}
              >
                <span className="block text-[10px] uppercase tracking-[0.25em] text-champagneDeep">
                  Island {String(s.stage_number).padStart(2, '0')}
                </span>
                <span className="block font-display text-lg text-charcoal mt-0.5">{s.title}</span>
              </button>
            );
          })}
        </div>

        {/* Active Stage Details */}
        {currentStage && (
          <div className="border border-champagne/35 bg-pearl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-[0.28em] text-champagneDeep">
                Stage {String(currentStage.stage_number).padStart(2, '0')} of{' '}
                {String(stages.length).padStart(2, '0')}
              </p>
              <h3 className="font-display text-2xl sm:text-3xl text-charcoal mt-1">{currentStage.title}</h3>
              <p className="text-sm text-charcoal/80 mt-2 max-w-2xl leading-relaxed">
                {currentStage.description}
              </p>
            </div>
            <button
              onClick={() => openProcessStage(currentStage.id)}
              className="btn-gold self-start sm:self-center flex-shrink-0"
            >
              Inspect Stage {String(currentStage.stage_number).padStart(2, '0')}
            </button>
          </div>
        )}
      </div>
    </OverlayShell>
  );
}
