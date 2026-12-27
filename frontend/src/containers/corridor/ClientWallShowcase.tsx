import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { Baked } from '@/three/Baked';
import type { ClientRow } from '@/lib/data';
import { ROYAL_PALETTE } from '@/containers/studio/studioContent';
import { resolveLocalClientLogoCandidates } from './clientLogos';

function isBoxed15Ad(name: string, slug?: string): boolean {
  const upper = name.trim().toUpperCase();
  return upper === '15 AD' || upper === 'IS AD' || slug === '15-ad' || slug === 'is-ad';
}

function getBrandInitials(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'S';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/**
 * Refined royal crimson & antique-gold architectural monogram crest rendered ONLY
 * when a client record does not yet have an uploaded `logo_url`.
 * Never renders procedural "CLIENT 01" text as a logo substitute.
 */
function createFallbackCrestTexture(client: ClientRow): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep royal crimson velvet mat
  const bg = ctx.createRadialGradient(256, 220, 24, 256, 256, 320);
  bg.addColorStop(0, '#5E0E1A');
  bg.addColorStop(0.62, '#34070E');
  bg.addColorStop(1, '#180609');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Delicate double antique-gold hairline border
  ctx.strokeStyle = 'rgba(212, 166, 61, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, size - 48, size - 48);
  ctx.strokeStyle = 'rgba(243, 205, 117, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(38, 38, size - 76, size - 76);

  // Subtle concentric golden crest halo
  ctx.strokeStyle = 'rgba(212, 166, 61, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(256, 256, 148, 0, Math.PI * 2);
  ctx.stroke();

  if (isBoxed15Ad(client.name, client.slug)) {
    // Official boxed "15 AD" emblem treatment
    ctx.fillStyle = 'rgba(24, 6, 9, 0.85)';
    ctx.fillRect(108, 178, 296, 156);
    ctx.strokeStyle = '#F3CD75';
    ctx.lineWidth = 7;
    ctx.strokeRect(108, 178, 296, 156);
    ctx.strokeStyle = 'rgba(245, 235, 221, 0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(122, 192, 268, 128);

    ctx.font = '700 84px "Cormorant Garamond", serif';
    ctx.fillStyle = '#F3CD75';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('15 AD', 256, 258);
  } else {
    // Architectural antique-gold monogram medallion
    ctx.strokeStyle = '#D4A63D';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(256, 256, 116, 0, Math.PI * 2);
    ctx.stroke();

    const initials = getBrandInitials(client.name);
    const goldGrad = ctx.createLinearGradient(0, 170, 0, 340);
    goldGrad.addColorStop(0, '#FFF4D0');
    goldGrad.addColorStop(0.5, '#F3CD75');
    goldGrad.addColorStop(1, '#B88424');
    ctx.fillStyle = goldGrad;
    ctx.font = '700 124px "Cormorant Garamond", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, 256, 262);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Loads the client's permanent local logo asset from `public/assets/clients/` onto a square
 * midnight-maroon padded canvas so any logo aspect ratio (wide, tall, or square) renders crisply
 * inside the 3D showcase frame with zero stretching or cropping, loaded purely from local assets.
 * Gracefully returns `null` (triggering the royal crest fallback) if no local file is present yet.
 */
function useLocalClientLogoTexture(
  candidatePaths: readonly string[],
): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const candidateKey = candidatePaths.join('|');

  useEffect(() => {
    const paths = candidateKey ? candidateKey.split('|') : [];
    if (paths.length === 0) {
      setTex((prev) => {
        prev?.dispose();
        return null;
      });
      return;
    }

    let active = true;

    const tryLoad = (index: number) => {
      if (!active) return;
      if (index >= paths.length) {
        setTex((prev) => {
          prev?.dispose();
          return null;
        });
        return;
      }

      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!active) return;
        const naturalW = img.naturalWidth || img.width;
        const naturalH = img.naturalHeight || img.height;
        if (naturalW <= 0 || naturalH <= 0) {
          tryLoad(index + 1);
          return;
        }

        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Rich midnight-maroon mat behind the official local client logo
        const bg = ctx.createRadialGradient(256, 240, 20, 256, 256, 320);
        bg.addColorStop(0, '#3D0912');
        bg.addColorStop(1, '#180609');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, size, size);

        // Strictly preserve logo aspect ratio with consistent gallery padding (object-fit: contain)
        const maxDim = size - 88;
        const scale = Math.min(maxDim / naturalW, maxDim / naturalH);
        const drawW = naturalW * scale;
        const drawH = naturalH * scale;
        ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);

        const loaded = new THREE.CanvasTexture(canvas);
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = 16;
        loaded.needsUpdate = true;

        setTex((prev) => {
          prev?.dispose();
          return loaded;
        });
      };
      img.onerror = () => {
        if (!active) return;
        tryLoad(index + 1);
      };
      img.src = paths[index];
    };

    tryLoad(0);

    return () => {
      active = false;
    };
  }, [candidateKey]);

  useEffect(() => {
    return () => {
      tex?.dispose();
    };
  }, [tex]);

  return tex;
}

let cachedWashAlpha: THREE.CanvasTexture | null = null;
function getSoftWashTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedWashAlpha) return cachedWashAlpha;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size * 0.28, 4, size / 2, size * 0.45, size * 0.5);
  grad.addColorStop(0, 'rgba(255, 226, 160, 0.95)');
  grad.addColorStop(0.5, 'rgba(212, 166, 61, 0.35)');
  grad.addColorStop(1, 'rgba(212, 166, 61, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  cachedWashAlpha = new THREE.CanvasTexture(canvas);
  cachedWashAlpha.colorSpace = THREE.SRGBColorSpace;
  return cachedWashAlpha;
}

export interface ClientWallShowcaseProps {
  client: ClientRow;
  side: 'left' | 'right';
  z: number;
  wallHalfWidth: number;
  reducedMotion: boolean;
  onSelect: (clientId: string) => void;
}

/**
 * Integrated architectural five-star hotel wall display for one client:
 * - Beveled antique-gold frame recessed against the royal crimson wall
 * - Brass gallery picture light bar mounted above the frame
 * - Actual client logo (`client.logo_url`) with aspect-ratio preservation, or refined royal crest fallback
 * - Client name displayed directly below the logo on an architectural brass-trimmed nameplate
 * - Directly clickable with smooth hover elevation & golden illumination (zero floating HTML buttons)
 */
export function ClientWallShowcase({
  client,
  side,
  z,
  wallHalfWidth,
  reducedMotion,
  onSelect,
}: ClientWallShowcaseProps) {
  const [hovered, setHovered] = useState(false);
  const frameRef = useRef<THREE.Group>(null);
  const washMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const localLogoCandidates = useMemo(
    () => resolveLocalClientLogoCandidates(client),
    [client],
  );
  const logoTex = useLocalClientLogoTexture(localLogoCandidates);
  const fallbackTex = useMemo(() => createFallbackCrestTexture(client), [client]);
  const washTex = useMemo(() => getSoftWashTexture(), []);

  useEffect(() => {
    return () => {
      fallbackTex?.dispose();
    };
  }, [fallbackTex]);

  const activeTex = logoTex ?? fallbackTex;

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (frameRef.current) {
      const targetZ = hovered && !reducedMotion ? 0.075 : 0;
      const targetScale = hovered && !reducedMotion ? 1.032 : 1;
      frameRef.current.position.z = THREE.MathUtils.lerp(frameRef.current.position.z, targetZ, dt * 8);
      const s = THREE.MathUtils.lerp(frameRef.current.scale.x, targetScale, dt * 8);
      frameRef.current.scale.setScalar(s);
    }
    if (washMatRef.current) {
      const targetOpacity = hovered ? 0.28 : 0.12;
      washMatRef.current.opacity = THREE.MathUtils.lerp(washMatRef.current.opacity, targetOpacity, dt * 7);
    }
  });

  const wallX = side === 'left' ? -wallHalfWidth + 0.06 : wallHalfWidth - 0.06;
  const rotY = side === 'left' ? Math.PI / 2 : -Math.PI / 2;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(client.id);
  };

  return (
    <group position={[wallX, 2.38, z]} rotation={[0, rotY, 0]}>
      {/* Brass Gallery Picture Light Bar Mounted Above the Architectural Frame */}
      <Baked>
      <group position={[0, 1.48, 0.24]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.032, 0.032, 1.38, 12]} />
          <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.92} roughness={0.2} />
        </mesh>
        {[-0.42, 0.42].map((ax, i) => (
          <mesh key={`arm-${i}`} position={[ax, 0, -0.14]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.016, 0.016, 0.28, 8]} />
            <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.9} roughness={0.22} />
          </mesh>
        ))}
        {/* Glowing warm gallery LED strip facing downward onto the client display */}
        <mesh position={[0, -0.035, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.24, 0.04]} />
          <meshBasicMaterial color="#FFF3D2" />
        </mesh>
      </group>
      </Baked>

      {/* Interactive Architectural Showcase Frame + Logo + Integrated Nameplate Below Logo */}
      <group
        ref={frameRef}
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
      >
        {/* Outer Recessed Crimson Architectural Molding Backing */}
        <mesh position={[0, -0.14, 0.02]} castShadow receiveShadow>
          <boxGeometry args={[2.68, 3.04, 0.09]} />
          <meshStandardMaterial color={ROYAL_PALETTE.midnightMaroon} roughness={0.44} metalness={0.25} />
        </mesh>

        {/* Outer Beveled Antique-Gold Picture Frame Surrounding Logo */}
        <mesh position={[0, 0.14, 0.07]} castShadow>
          <boxGeometry args={[2.32, 2.32, 0.1]} />
          <meshStandardMaterial
            color={hovered ? ROYAL_PALETTE.champagneGold : ROYAL_PALETTE.antiqueGold}
            metalness={0.92}
            roughness={0.2}
            emissive={ROYAL_PALETTE.antiqueGold}
            emissiveIntensity={hovered ? 0.55 : 0.16}
          />
        </mesh>

        {/* Client Logo Display Surface (Actual `logo_url` or Refined Royal Crest Fallback) */}
        <mesh position={[0, 0.14, 0.13]}>
          <planeGeometry args={[2.12, 2.12]} />
          <meshStandardMaterial
            key={activeTex ? activeTex.uuid : 'empty-client-slot'}
            map={activeTex ?? undefined}
            color="#FFFFFF"
            roughness={0.3}
            metalness={0.08}
            emissive="#FFFFFF"
            emissiveMap={activeTex ?? undefined}
            emissiveIntensity={hovered ? 0.24 : 0.12}
          />
        </mesh>

        {/* Architectural Brass-Trimmed Nameplate Directly Below the Logo */}
        <group position={[0, -1.32, 0.09]}>
          <mesh>
            <boxGeometry args={[2.32, 0.46, 0.06]} />
            <meshStandardMaterial
              color={hovered ? ROYAL_PALETTE.champagneGold : ROYAL_PALETTE.antiqueGold}
              metalness={0.9}
              roughness={0.22}
              emissive={ROYAL_PALETTE.antiqueGold}
              emissiveIntensity={hovered ? 0.4 : 0.12}
            />
          </mesh>
          <mesh position={[0, 0, 0.032]}>
            <planeGeometry args={[2.22, 0.38]} />
            <meshStandardMaterial color="#1D0509" roughness={0.5} metalness={0.18} />
          </mesh>
          <Text
            font="/fonts/CormorantGaramond-Bold.ttf"
            position={[0, 0.01, 0.042]}
            fontSize={0.21}
            letterSpacing={0.08}
            color={hovered ? ROYAL_PALETTE.champagneGold : ROYAL_PALETTE.warmIvory}
            anchorX="center"
            anchorY="middle"
            maxWidth={2.08}
            textAlign="center"
          >
            {client.name}
          </Text>
        </group>

        {/* Soft Feathered Gallery Picture-Light Halo Wash on the Wall */}
        <mesh position={[0, 1.05, 0.008]}>
          <planeGeometry args={[3.1, 1.85]} />
          <meshBasicMaterial
            ref={washMatRef}
            map={washTex ?? undefined}
            color="#FFE09A"
            transparent
            opacity={0.14}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  );
}
