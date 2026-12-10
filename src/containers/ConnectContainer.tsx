import { useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Html } from '@react-three/drei';
import * as THREE from 'three';
import { Instagram, Youtube, Facebook, MessageCircle } from 'lucide-react';
import { useSocialLinks } from '@/lib/data';
import { CameraController, type CameraTarget } from '@/three/CameraController';

const PLATFORM_COLORS: Record<string, string> = {
  instagram: '#F0DCD4', // Dusty Peach
  whatsapp: '#D8E8DF',  // Sage Mint
  facebook: '#DCE6F3',  // Powder Blue (soft pastel, never navy/bright blue)
  youtube: '#E7D9DD',   // Muted Rose
};

/** Physics-inspired falling block: gravity drop, gentle bounce, settle onto the pastel cushion. */
function SocialBlock({
  url,
  label,
  color,
  icon: Icon,
  delay,
  dropped,
  positionX,
  positionZ,
}: {
  url: string | null;
  label: string;
  color: string;
  icon: typeof Instagram;
  delay: number;
  dropped: boolean;
  positionX: number;
  positionZ: number;
}) {
  const group = useRef<THREE.Group>(null);
  const state = useRef({ vy: 0, y: 6, settled: false, started: false });

  useEffect(() => {
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced && dropped) {
      state.current.started = true;
      state.current.settled = true;
      state.current.y = 0.88;
      return;
    }
    if (dropped && !state.current.started) {
      const id = window.setTimeout(() => {
        state.current.started = true;
      }, delay);
      return () => window.clearTimeout(id);
    }
  }, [dropped, delay]);

  useFrame((clockState, delta) => {
    const g = group.current;
    if (!g) return;
    const s = state.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!s.started) {
      g.position.set(positionX, 6, positionZ);
      return;
    }
    if (!s.settled) {
      const dt = Math.min(delta, 0.05);
      s.vy -= 14 * dt;
      s.y += s.vy * dt;
      if (s.y <= 0.88) {
        s.y = 0.88;
        if (Math.abs(s.vy) > 1.1) {
          s.vy = -s.vy * 0.42;
        } else {
          s.vy = 0;
          s.settled = true;
        }
      }
      g.position.set(positionX, s.y, positionZ);
    } else {
      const bob = reduced ? 0 : Math.sin(clockState.clock.elapsedTime * 1.4 + positionX) * 0.015;
      g.position.set(positionX, 0.88 + bob, positionZ);
    }
  });

  return (
    <group ref={group} position={[positionX, 6, positionZ]}>
      <mesh
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          if (url) window.open(url, '_blank', 'noopener,noreferrer');
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = url ? 'pointer' : 'not-allowed';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        <boxGeometry args={[1.75, 1.15, 1.75]} />
        <meshStandardMaterial color={color} metalness={0.2} roughness={0.42} />
      </mesh>
      {/* Champagne gold top trim */}
      <mesh position={[0, 0.59, 0]}>
        <boxGeometry args={[1.77, 0.05, 1.77]} />
        <meshStandardMaterial color="#B99A6A" metalness={0.78} roughness={0.28} />
      </mesh>
      <Html center position={[0, 0.05, 0.92]} distanceFactor={7} transform>
        <button
          onClick={() => url && window.open(url, '_blank', 'noopener,noreferrer')}
          className="flex flex-col items-center gap-1 text-charcoal focus:outline-none"
          aria-label={`Open SALASAR STUDIO on ${label}`}
        >
          <Icon size={26} className="text-champagneDeep" />
          <span className="text-[10px] uppercase tracking-[0.22em] font-medium text-charcoal">
            {label}
          </span>
        </button>
      </Html>
    </group>
  );
}

function PastelCushion() {
  return (
    <group>
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <boxGeometry args={[10.4, 0.62, 5.4]} />
        <meshStandardMaterial color="#E9E1D2" roughness={0.78} metalness={0.05} />
      </mesh>
      {[-2.3, 0, 2.3].map((x, i) => (
        <mesh key={i} position={[x, 0.54, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.04, 5.1, 4, 8]} />
          <meshStandardMaterial color="#D6C6AE" roughness={0.7} />
        </mesh>
      ))}
      {[-3.6, 3.6].map((x, i) => (
        <mesh key={`b${i}`} position={[x, 0.22, 0]}>
          <sphereGeometry args={[0.4, 20, 20]} />
          <meshStandardMaterial color="#FAF6F0" roughness={0.75} />
        </mesh>
      ))}
    </group>
  );
}

const CONNECT_CAMERA: CameraTarget = { position: [0, 4.4, 10.2], lookAt: [0, 0.6, 0] };

export function ConnectScene({ dropped }: { dropped: boolean }) {
  const { data: links } = useSocialLinks();
  const order = ['instagram', 'whatsapp', 'facebook', 'youtube'];
  const icons: Record<string, typeof Instagram> = {
    instagram: Instagram,
    whatsapp: MessageCircle,
    facebook: Facebook,
    youtube: Youtube,
  };

  const arranged = order
    .map((p, i) => {
      const link = links.find((l) => l.platform === p);
      return { platform: p, link, slot: i };
    })
    .filter((a) => a.link);

  const slots: [number, number][] = [
    [-3.3, -0.7],
    [-1.1, 0.8],
    [1.1, -0.7],
    [3.3, 0.8],
  ];

  return (
    <Canvas camera={{ position: [0, 4.4, 10.2], fov: 42 }} dpr={[1, 1.8]} shadows className="!absolute inset-0">
      <color attach="background" args={['#F7F1E8']} />
      <CameraController getTarget={() => CONNECT_CAMERA} />
      <ambientLight intensity={0.9} color="#fff9f0" />
      <directionalLight position={[4, 9, 6]} intensity={0.95} color="#fff4e2" castShadow shadow-mapSize={[1024, 1024]} />

      <PastelCushion />

      {arranged.map(({ platform, link, slot }) => {
        const Icon = icons[platform] ?? Instagram;
        const [x, z] = slots[slot % slots.length];
        return (
          <SocialBlock
            key={platform}
            url={link?.url ?? null}
            label={link?.label ?? platform}
            color={PLATFORM_COLORS[platform] ?? '#E9E1D2'}
            icon={Icon}
            delay={slot * 380}
            dropped={dropped}
            positionX={x}
            positionZ={z}
          />
        );
      })}

      <ContactShadows position={[0, 0.54, 0]} opacity={0.25} scale={14} blur={2.2} far={3} color="#8E7147" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#F3EBDF" metalness={0.05} roughness={0.85} />
      </mesh>
    </Canvas>
  );
}
