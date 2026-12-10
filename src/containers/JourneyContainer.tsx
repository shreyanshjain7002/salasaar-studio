import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Text, Html } from '@react-three/drei';
import * as THREE from 'three';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import { useClients, type ClientRow } from '@/lib/data';
import { OverlayShell } from '@/components/OverlayShell';
import { useStudio } from '@/state/studioState';

const WALL = '#F2EBE0';
const TRIM = '#B99A6A';

function labelTexture(text: string, indexLabel: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FAF6F0';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#B99A6A';
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, 464, 464);

  ctx.font = '600 28px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#B99A6A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`CLIENT ${indexLabel}`, 256, 118);

  ctx.font = 'bold 40px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#45413D';
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 390 && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  const startY = 278 - ((lines.length - 1) * 52) / 2;
  lines.forEach((l, i) => ctx.fillText(l, 256, startY + i * 52));

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function Showcase({
  client,
  side,
  pairIndex,
  displayNumber,
  onSelect,
}: {
  client: ClientRow;
  side: 'left' | 'right';
  pairIndex: number;
  displayNumber: number;
  onSelect: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const group = useRef<THREE.Group>(null);
  const scaleTarget = useRef(new THREE.Vector3(1, 1, 1));
  const tex = useMemo(
    () => labelTexture(client.name, String(displayNumber).padStart(2, '0')),
    [client.name, displayNumber],
  );

  useEffect(() => {
    return () => {
      tex?.dispose();
    };
  }, [tex]);

  useFrame((_, delta) => {
    if (!group.current) return;
    const s = hovered ? 1.06 : 1;
    scaleTarget.current.set(s, s, s);
    group.current.scale.lerp(scaleTarget.current, delta * 8);
  });

  const x = side === 'left' ? -3.55 : 3.55;
  const z = -pairIndex * 8.2;
  const rotY = side === 'left' ? Math.PI / 2 : -Math.PI / 2;

  return (
    <group position={[x, 1.55, z]} rotation={[0, rotY, 0]}>
      <group
        ref={group}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(client.id);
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
        <mesh castShadow>
          <boxGeometry args={[2.75, 2.75, 0.16]} />
          <meshStandardMaterial color="#E9E1D2" metalness={0.25} roughness={0.42} />
        </mesh>
        <mesh position={[0, 0.08, 0.1]}>
          <planeGeometry args={[2.35, 2.35]} />
          {tex ? (
            <meshStandardMaterial
              map={tex}
              emissive={hovered ? '#B99A6A' : '#000000'}
              emissiveIntensity={hovered ? 0.12 : 0}
            />
          ) : (
            <meshStandardMaterial color="#FAF6F0" />
          )}
        </mesh>
        <mesh position={[0, 1.46, 0.1]}>
          <boxGeometry args={[2.45, 0.07, 0.04]} />
          <meshStandardMaterial color={TRIM} metalness={0.78} roughness={0.26} />
        </mesh>
        <pointLight position={[0, 0.8, 1.5]} color="#F2E7C8" intensity={hovered ? 1.0 : 0.35} distance={5} />
      </group>
      <Html center position={[0, -1.62, 0.2]} distanceFactor={7} transform>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelect(client.id);
          }}
          className="text-[9px] uppercase tracking-widest text-charcoal border border-champagne/60 bg-pearl/95 px-2.5 py-0.5 hover:bg-champagne hover:text-pearl transition-colors whitespace-nowrap"
        >
          View {client.name}
        </button>
      </Html>
    </group>
  );
}

/** Camera moves smoothly down the 10-client corridor via auto-drift or user scroll/offset. */
function CorridorCamera({
  speed,
  targetZRef,
  paused,
}: {
  speed: number;
  targetZRef: React.MutableRefObject<number>;
  paused: boolean;
}) {
  const { camera } = useThree();
  useFrame((state, delta) => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!paused && !reduced) {
      targetZRef.current -= delta * speed;
      if (targetZRef.current < -36) targetZRef.current = 7.5;
    }
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZRef.current, Math.min(delta * 5, 1));
    camera.position.y = 1.65 + (reduced ? 0 : Math.sin(state.clock.elapsedTime * 1.1) * 0.03);
    camera.lookAt(0, 1.55, camera.position.z - 10);
  });
  return null;
}

function CorridorShell({ length }: { length: number }) {
  const ceilLights = Math.floor(length / 6);
  const centerZ = -length / 2 + 11;
  return (
    <group>
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, centerZ]} receiveShadow>
        <planeGeometry args={[8.8, length]} />
        <meshStandardMaterial color="#EFE6D8" metalness={0.12} roughness={0.75} />
      </mesh>
      {/* Champagne center runner */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, centerZ]}>
        <planeGeometry args={[0.9, length]} />
        <meshStandardMaterial color="#DFD1BA" metalness={0.35} roughness={0.45} />
      </mesh>
      {/* Side walls — DoubleSide so interior faces never cull */}
      {[-4.4, 4.4].map((x, i) => (
        <mesh key={i} position={[x, 2.6, centerZ]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[length, 5.2]} />
          <meshStandardMaterial color={WALL} metalness={0.08} roughness={0.78} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* Ceiling */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 5.2, centerZ]}>
        <planeGeometry args={[8.8, length]} />
        <meshStandardMaterial color="#FAF6F0" metalness={0.08} roughness={0.78} side={THREE.DoubleSide} />
      </mesh>
      {/* Warm architectural light strips */}
      {Array.from({ length: ceilLights }).map((_, i) => (
        <mesh key={i} position={[0, 5.14, 7 - i * 6]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.3, 0.28]} />
          <meshStandardMaterial color="#F2E7C8" emissive="#F2E7C8" emissiveIntensity={0.65} />
        </mesh>
      ))}
      {/* Far-end brand wall */}
      <mesh position={[0, 2.6, -length + 11]}>
        <planeGeometry args={[8.8, 5.2]} />
        <meshStandardMaterial color="#E9E1D2" metalness={0.15} roughness={0.65} side={THREE.DoubleSide} />
      </mesh>
      <Text position={[0, 3.3, -length + 11.2]} fontSize={0.5} color={TRIM} anchorX="center" fontWeight={700}>
        SALASAAR STUDIO
      </Text>
      <Text position={[0, 2.65, -length + 11.2]} fontSize={0.22} color="#45413D" anchorX="center">
        Client Corridor · 10 Partner Brands
      </Text>
    </group>
  );
}

export function CorridorScene({
  clients,
  targetZRef,
  paused,
  onSelect,
}: {
  clients: ClientRow[];
  targetZRef: React.MutableRefObject<number>;
  paused: boolean;
  onSelect: (id: string) => void;
}) {
  const ten = clients.slice(0, 10);
  const left = ten.filter((_, i) => i % 2 === 0);
  const right = ten.filter((_, i) => i % 2 === 1);
  const length = 54;

  return (
    <Canvas camera={{ position: [0, 1.65, 7.5], fov: 56 }} dpr={[1, 1.8]} className="!absolute inset-0">
      <color attach="background" args={['#F7F1E8']} />
      <fog attach="fog" args={['#F7F1E8', 12, 42]} />
      <ambientLight intensity={0.9} color="#fff9f0" />
      <directionalLight position={[0, 8, 6]} intensity={0.8} color="#fff4e2" />
      <CorridorCamera speed={1.5} targetZRef={targetZRef} paused={paused} />
      <CorridorShell length={length} />
      {left.map((c, i) => (
        <Showcase
          key={c.id}
          client={c}
          side="left"
          pairIndex={i}
          displayNumber={i * 2 + 1}
          onSelect={onSelect}
        />
      ))}
      {right.map((c, i) => (
        <Showcase
          key={c.id}
          client={c}
          side="right"
          pairIndex={i}
          displayNumber={i * 2 + 2}
          onSelect={onSelect}
        />
      ))}
    </Canvas>
  );
}

/**
 * Container 05 — Our Clients (Option B: Moving Corridor with 10 Clients)
 */
export function ClientsCorridorContainer() {
  const { revealed, setActive, openClient } = useStudio();
  const { data: clients } = useClients();
  const [paused, setPaused] = useState(false);
  const targetZRef = useRef(7.5);
  const touchY = useRef<number | null>(null);

  const open = revealed === 'journey';
  const tenClients = clients.slice(0, 10);

  const moveCorridor = (deltaZ: number) => {
    targetZRef.current = THREE.MathUtils.clamp(targetZRef.current + deltaZ, -34, 8);
  };

  return (
    <OverlayShell
      open={open}
      onClose={() => setActive(null)}
      title="Our Clients — Moving Brand Corridor"
      eyebrow="05 / OUR CLIENTS · OPTION B"
      fullStage
    >
      <div className="space-y-5">
        {/* Moving 3D Corridor */}
        <div
          className="relative h-[340px] sm:h-[420px] border border-champagne/35 overflow-hidden bg-ivory"
          onWheel={(e) => {
            setPaused(true);
            moveCorridor(-e.deltaY * 0.025);
          }}
          onTouchStart={(e) => {
            touchY.current = e.touches[0]?.clientY ?? null;
          }}
          onTouchMove={(e) => {
            if (touchY.current === null) return;
            const currentY = e.touches[0]?.clientY ?? touchY.current;
            const diff = touchY.current - currentY;
            touchY.current = currentY;
            setPaused(true);
            moveCorridor(-diff * 0.06);
          }}
        >
          <CorridorScene
            clients={tenClients}
            targetZRef={targetZRef}
            paused={paused}
            onSelect={(id) => openClient(id, 'journey')}
          />

          <div className="pointer-events-none absolute top-3 left-3 bg-pearl/92 border border-champagne/35 px-3 py-1.5">
            <p className="text-[10px] uppercase tracking-[0.22em] text-champagneDeep">
              Scroll, swipe, or click any client showcase to inspect their brand journey
            </p>
          </div>

          <div className="absolute bottom-3 right-3 flex items-center gap-2">
            <button
              onClick={() => {
                setPaused(true);
                moveCorridor(5);
              }}
              aria-label="Move backward in corridor"
              className="p-2 bg-pearl/95 border border-champagne/45 text-charcoal hover:bg-champagne hover:text-pearl transition-colors"
            >
              <ArrowLeft size={15} />
            </button>
            <button
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Resume corridor drift' : 'Pause corridor drift'}
              className="px-3 py-2 bg-pearl/95 border border-champagne/45 text-charcoal hover:bg-champagne hover:text-pearl transition-colors inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest"
            >
              {paused ? <Play size={13} /> : <Pause size={13} />}
              {paused ? 'Drift' : 'Pause'}
            </button>
            <button
              onClick={() => {
                setPaused(true);
                moveCorridor(-5);
              }}
              aria-label="Move forward in corridor"
              className="p-2 bg-pearl/95 border border-champagne/45 text-charcoal hover:bg-champagne hover:text-pearl transition-colors"
            >
              <ArrowRight size={15} />
            </button>
          </div>
        </div>

        {/* Direct 10-Client Directory Bar (accessible on desktop & mobile touch) */}
        <div>
          <p className="text-[10px] uppercase tracking-[0.25em] text-champagneDeep mb-2.5">
            All {tenClients.length} Featured Clients
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {tenClients.map((c, idx) => (
              <button
                key={c.id}
                onClick={() => openClient(c.id, 'journey')}
                className="group border border-champagne/30 bg-pearl hover:border-champagne hover:bg-champagnecream/45 p-3 text-left transition-all flex items-center gap-2.5"
              >
                {c.logo_url ? (
                  <img
                    src={c.logo_url}
                    alt={`${c.name} logo`}
                    className="w-8 h-8 object-contain border border-champagne/25 bg-ivory flex-shrink-0"
                    loading="lazy"
                  />
                ) : (
                  <span className="w-8 h-8 flex items-center justify-center border border-champagne/35 bg-softbutter/50 font-display text-sm text-champagneDeep flex-shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-charcoal truncate group-hover:text-champagneDeep">
                    {c.name}
                  </p>
                  <p className="text-[10px] text-charcoalMuted truncate">
                    {c.industry || 'Client Case Study'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </OverlayShell>
  );
}
