import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Text, Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  Video,
  Palette,
  Scissors,
  Share2,
  Megaphone,
  Layout,
  Briefcase,
  Globe,
  Code2,
  Monitor,
  Bot,
  Boxes,
  CalendarCheck,
  Workflow,
  Users,
  Search,
  Compass,
  Target,
  Lightbulb,
  BarChart3,
  TrendingUp,
  Map as MapIcon,
  Settings2,
  LineChart,
  Layers,
} from 'lucide-react';
import {
  useServiceCategories,
  useServices,
  type ServiceCategory,
  type Service,
} from '@/lib/data';
import { CameraController, type CameraTarget } from '@/three/CameraController';
import { OverlayShell } from '@/components/OverlayShell';
import { useStudio } from '@/state/studioState';

const PASTEL_CARGO_COLORS = ['#E9E1D2', '#D8E8DF', '#F0DCD4', '#DCE6F3', '#E8DFF0'];

function labelTexture(text: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 512, 256);
  ctx.font = 'bold 34px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#45413D';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 450 && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  const startY = 128 - ((lines.length - 1) * 42) / 2;
  lines.forEach((l, i) => ctx.fillText(l, 256, startY + i * 42));
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function FleetCargoBox({
  category,
  count,
  index,
  selected,
  onSelect,
}: {
  category: ServiceCategory;
  count: number;
  index: number;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const group = useRef<THREE.Group>(null);
  const scaleTarget = useRef(new THREE.Vector3(1, 1, 1));
  const tex = useMemo(() => labelTexture(category.name), [category.name]);
  const color = PASTEL_CARGO_COLORS[index % PASTEL_CARGO_COLORS.length];

  useEffect(() => {
    return () => {
      tex?.dispose();
    };
  }, [tex]);

  useFrame((_, delta) => {
    if (!group.current) return;
    const s = hovered || selected ? 1.08 : 1;
    scaleTarget.current.set(s, s, s);
    group.current.scale.lerp(scaleTarget.current, delta * 8);
    group.current.position.y = THREE.MathUtils.lerp(
      group.current.position.y,
      hovered || selected ? 0.25 : 0,
      delta * 8,
    );
  });

  return (
    <group
      ref={group}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(category.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      <mesh castShadow receiveShadow>
        <boxGeometry args={[2.7, 1.75, 1.8]} />
        <meshStandardMaterial color={color} metalness={0.22} roughness={0.42} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0, -0.66 + i * 0.44, 0.91]} castShadow>
          <boxGeometry args={[2.5, 0.07, 0.025]} />
          <meshStandardMaterial color="#B99A6A" metalness={0.75} roughness={0.3} />
        </mesh>
      ))}
      {tex && (
        <mesh position={[0, 0.08, 0.92]}>
          <planeGeometry args={[2.3, 1.15]} />
          <meshStandardMaterial map={tex} transparent />
        </mesh>
      )}
      <Html center position={[0, -1.18, 0.95]} distanceFactor={8} transform>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelect(category.id);
          }}
          className={`text-[9px] uppercase tracking-widest border px-2.5 py-0.5 transition-colors whitespace-nowrap ${
            selected
              ? 'bg-champagne text-pearl border-champagne'
              : 'bg-pearl/90 text-charcoal border-champagne/60 hover:bg-champagne hover:text-pearl'
          }`}
        >
          {count} Services
        </button>
      </Html>
    </group>
  );
}

function Crane({ phase }: { phase: 'idle' | 'lifting' }) {
  const cable = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!cable.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = phase === 'lifting' ? Math.sin(state.clock.elapsedTime * 0.5) * 0.5 + 0.5 : 0;
    cable.current.position.y = 6.2 - t * 2.2;
  });
  return (
    <group position={[-8.8, 0, -2.1]}>
      <mesh position={[0, 4.6, 0]} castShadow>
        <boxGeometry args={[0.45, 9.2, 0.45]} />
        <meshStandardMaterial color="#FAF6F0" metalness={0.3} roughness={0.38} />
      </mesh>
      <mesh position={[2.6, 9.0, 0]} castShadow>
        <boxGeometry args={[6.4, 0.34, 0.34]} />
        <meshStandardMaterial color="#B99A6A" metalness={0.78} roughness={0.28} />
      </mesh>
      <group ref={cable} position={[4.8, 6.2, 0]}>
        <mesh position={[0, 1.4, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 2.8, 8]} />
          <meshStandardMaterial color="#B99A6A" metalness={0.8} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[0.45, 0.24, 0.45]} />
          <meshStandardMaterial color="#45413D" metalness={0.6} roughness={0.35} />
        </mesh>
      </group>
      <mesh position={[0.3, 8.7, 0.4]} castShadow>
        <boxGeometry args={[0.6, 0.6, 0.6]} />
        <meshStandardMaterial color="#E9E1D2" metalness={0.3} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Ship() {
  return (
    <group position={[0, 0, 0]}>
      <mesh position={[0, -1.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[24, 2.5, 6.6]} />
        <meshStandardMaterial color="#FAF6F0" metalness={0.25} roughness={0.42} />
      </mesh>
      <mesh position={[0, -0.35, 0]}>
        <boxGeometry args={[24.1, 0.32, 6.7]} />
        <meshStandardMaterial color="#B99A6A" metalness={0.75} roughness={0.28} />
      </mesh>
      <mesh position={[13.2, -1.35, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
        <coneGeometry args={[3.3, 2.8, 4]} />
        <meshStandardMaterial color="#E9E1D2" metalness={0.25} roughness={0.45} />
      </mesh>
      <mesh position={[-10.2, 0.6, 0]} castShadow>
        <boxGeometry args={[2.8, 2.5, 5.6]} />
        <meshStandardMaterial color="#FAF6F0" metalness={0.2} roughness={0.48} />
      </mesh>
      <mesh position={[-10.2, 2.35, 0]} castShadow>
        <boxGeometry args={[2.0, 1.1, 3.8]} />
        <meshStandardMaterial color="#E9E1D2" metalness={0.2} roughness={0.48} />
      </mesh>
      <mesh position={[-10.2, 3.5, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.18, 1.5, 10]} />
        <meshStandardMaterial color="#B99A6A" metalness={0.78} roughness={0.28} />
      </mesh>
      <Text position={[0, 0.35, 3.45]} fontSize={0.5} color="#B99A6A" anchorX="center" fontWeight={700}>
        SALASAR CREATIVE FLEET
      </Text>
    </group>
  );
}

function Sea() {
  const sea = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (sea.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const mat = sea.current.material as THREE.MeshStandardMaterial;
      mat.opacity = 0.82 + Math.sin(state.clock.elapsedTime * 0.7) * 0.04;
    }
  });
  return (
    <mesh ref={sea} rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.65, 0]}>
      <planeGeometry args={[180, 180]} />
      <meshStandardMaterial color="#DCE6F3" metalness={0.35} roughness={0.3} transparent opacity={0.84} />
    </mesh>
  );
}

const DEFAULT_WORK_CAMERA: CameraTarget = { position: [9, 6.2, 18.5], lookAt: [0, 0.4, 0] };

export function CargoShipScene({
  categories,
  serviceCounts,
  selectedCategoryId,
  cranePhase = 'lifting',
  cameraTarget = DEFAULT_WORK_CAMERA,
  onSelectCategory,
}: {
  categories: ServiceCategory[];
  serviceCounts: Map<string, number>;
  selectedCategoryId: string | null;
  cranePhase?: 'idle' | 'lifting';
  cameraTarget?: CameraTarget;
  onSelectCategory: (id: string) => void;
}) {
  return (
    <Canvas camera={{ position: [9, 6.2, 18.5], fov: 42 }} dpr={[1, 1.8]} shadows className="!absolute inset-0">
      <color attach="background" args={['#F7F1E8']} />
      <fog attach="fog" args={['#F7F1E8', 26, 76]} />
      <CameraController getTarget={() => cameraTarget} />
      <ambientLight intensity={0.85} color="#fff9f0" />
      <directionalLight position={[12, 18, 10]} intensity={1.05} color="#fff4e2" castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[-12, 6, 8]} intensity={0.4} color="#F0DCD4" distance={36} />

      <Sea />
      <Ship />
      <Crane phase={cranePhase} />

      {categories.map((cat, i) => {
        const row = Math.floor(i / 3);
        const col = i % 3;
        const x = row === 0 ? -4.8 + col * 4.2 : -2.7 + col * 4.2;
        const z = row === 0 ? -1.4 : 1.5;
        return (
          <group key={cat.id} position={[x, 0.88, z]}>
            <FleetCargoBox
              category={cat}
              count={serviceCounts.get(cat.id) ?? 0}
              index={i}
              selected={selectedCategoryId === cat.id}
              onSelect={onSelectCategory}
            />
          </group>
        );
      })}
    </Canvas>
  );
}

const SERVICE_ICONS: Record<string, typeof Layers> = {
  video: Video,
  palette: Palette,
  scissors: Scissors,
  share2: Share2,
  megaphone: Megaphone,
  layout: Layout,
  briefcase: Briefcase,
  globe: Globe,
  code2: Code2,
  monitor: Monitor,
  bot: Bot,
  boxes: Boxes,
  calendarcheck: CalendarCheck,
  workflow: Workflow,
  users: Users,
  search: Search,
  compass: Compass,
  target: Target,
  lightbulb: Lightbulb,
  barchart3: BarChart3,
  trendingup: TrendingUp,
  map: MapIcon,
  settings2: Settings2,
  linechart: LineChart,
};

const CAT_BADGE_COLORS = [
  'bg-champagnecream/70',
  'bg-sagemint/70',
  'bg-dustypeach/70',
  'bg-powderblue/70',
  'bg-lavender/70',
];

/**
 * Container 02 — Our Work & Services
 * Reveals the 3D creative fleet ship environment + all 24 approved services inside one unified container.
 */
export function WorkServicesContainer() {
  const { revealed, setActive } = useStudio();
  const { data: categories } = useServiceCategories();
  const { data: services, loading } = useServices();
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  const open = revealed === 'services';

  const categoryNameMap = useMemo(() => {
    const m = new Map<string, { name: string; index: number }>();
    categories.forEach((c, idx) => m.set(c.id, { name: c.name, index: idx }));
    return m;
  }, [categories]);

  const serviceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    services.forEach((s: Service) => {
      counts.set(s.category_id, (counts.get(s.category_id) ?? 0) + 1);
    });
    return counts;
  }, [services]);

  const filteredServices = useMemo(() => {
    if (!selectedCategoryId) return services;
    return services.filter((s) => s.category_id === selectedCategoryId);
  }, [services, selectedCategoryId]);

  return (
    <OverlayShell
      open={open}
      onClose={() => setActive(null)}
      title="Our Work & 24 Services"
      eyebrow="02 / OUR WORK & SERVICES"
      fullStage
    >
      <div className="space-y-6">
        {/* 3D Cargo Fleet Showcase */}
        <div className="relative h-[260px] sm:h-[320px] border border-champagne/35 overflow-hidden bg-ivory">
          <CargoShipScene
            categories={categories}
            serviceCounts={serviceCounts}
            selectedCategoryId={selectedCategoryId}
            onSelectCategory={(id) => setSelectedCategoryId((prev) => (prev === id ? null : id))}
          />
          <div className="pointer-events-none absolute top-3 left-3 bg-pearl/90 border border-champagne/35 px-3 py-1.5">
            <p className="text-[10px] uppercase tracking-[0.22em] text-champagneDeep">
              Creative Service Fleet · Click a cargo unit to filter
            </p>
          </div>
        </div>

        {/* Category Filter Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSelectedCategoryId(null)}
            className={`px-3.5 py-2 text-[11px] uppercase tracking-[0.18em] border transition-colors ${
              selectedCategoryId === null
                ? 'bg-champagne text-pearl border-champagne'
                : 'bg-pearl border-champagne/35 text-charcoal hover:border-champagne'
            }`}
          >
            All Services ({services.length})
          </button>
          {categories.map((cat, idx) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategoryId((prev) => (prev === cat.id ? null : cat.id))}
              className={`px-3.5 py-2 text-[11px] uppercase tracking-[0.16em] border transition-colors ${
                selectedCategoryId === cat.id
                  ? 'bg-champagne text-pearl border-champagne'
                  : `${CAT_BADGE_COLORS[idx % CAT_BADGE_COLORS.length]} border-champagne/30 text-charcoal hover:border-champagne`
              }`}
            >
              {cat.name} ({serviceCounts.get(cat.id) ?? 0})
            </button>
          ))}
        </div>

        {/* 24 Services Card Grid */}
        {loading && services.length === 0 ? (
          <p className="text-sm text-charcoalMuted">Loading studio services…</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredServices.map((s, i) => {
              const catInfo = categoryNameMap.get(s.category_id);
              const Icon = SERVICE_ICONS[(s.icon ?? '').toLowerCase()] ?? Layers;
              const badgeBg = CAT_BADGE_COLORS[(catInfo?.index ?? 0) % CAT_BADGE_COLORS.length];
              return (
                <article
                  key={s.id}
                  className="group border border-champagne/30 bg-pearl/90 p-5 flex flex-col justify-between transition-all duration-300 hover:-translate-y-0.5 hover:border-champagne hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <span
                        className={`w-9 h-9 flex items-center justify-center border border-champagne/35 ${badgeBg} text-champagneDeep`}
                      >
                        <Icon size={16} />
                      </span>
                      <span className="font-display text-xl text-champagne/80 group-hover:text-champagneDeep">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-champagneDeep mb-1">
                      {catInfo?.name || s.category || 'Studio Service'}
                    </p>
                    <h3 className="font-display text-xl text-charcoal leading-snug">{s.name}</h3>
                    <p className="text-xs text-charcoal/75 mt-2 leading-relaxed">
                      {s.description ||
                        'Service overview editable in Studio Admin — structured around strategy, craft, and business growth.'}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </OverlayShell>
  );
}
