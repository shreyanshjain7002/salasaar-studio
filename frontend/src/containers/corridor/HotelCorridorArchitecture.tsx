import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { getGlowTexture } from '@/three/glowTexture';
import { Baked } from '@/three/Baked';
import { STUDIO_LOGO_PATH } from '@/components/BrandLogo';
import { ROYAL_PALETTE } from '@/containers/studio/studioContent';
import { CORRIDOR_WALL_END_Z, CORRIDOR_WALL_START_Z } from './corridorConfig';

/**
 * Procedural polished royal burgundy-and-gold veined marble floor texture
 * matching Container 1's RoyalPalaceArchitecture material language.
 */
function createCorridorMarbleTextures(): {
  map: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
} {
  if (typeof document === 'undefined') return { map: null, roughnessMap: null };

  const size = 512;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dCtx = diff.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d');

  if (!dCtx || !rCtx) return { map: null, roughnessMap: null };

  const baseGrad = dCtx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, '#27070C');
  baseGrad.addColorStop(0.5, '#3A0A12');
  baseGrad.addColorStop(1, '#1E0509');
  dCtx.fillStyle = baseGrad;
  dCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#2A2A2A';
  rCtx.fillRect(0, 0, size, size);

  let seed = 9157;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 72;
    const g = dCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(113, 15, 27, 0.28)');
    g.addColorStop(1, 'rgba(24, 6, 9, 0)');
    dCtx.fillStyle = g;
    dCtx.beginPath();
    dCtx.arc(x, y, r, 0, Math.PI * 2);
    dCtx.fill();
  }

  for (let v = 0; v < 20; v++) {
    let x = rand() * size;
    let y = rand() * size;
    const isGold = v % 3 !== 0;
    dCtx.strokeStyle = isGold ? 'rgba(212, 166, 61, 0.24)' : 'rgba(245, 235, 221, 0.14)';
    dCtx.lineWidth = 0.7 + rand() * 1.4;
    dCtx.beginPath();
    dCtx.moveTo(x, y);
    for (let step = 0; step < 12; step++) {
      x += (rand() - 0.35) * 44;
      y += (rand() - 0.35) * 44;
      dCtx.lineTo(x, y);
    }
    dCtx.stroke();

    rCtx.strokeStyle = 'rgba(72, 72, 72, 0.35)';
    rCtx.lineWidth = 2;
    rCtx.stroke();
  }

  dCtx.strokeStyle = 'rgba(212, 166, 61, 0.16)';
  dCtx.lineWidth = 1.2;
  for (let g = 0; g <= size; g += 128) {
    dCtx.beginPath();
    dCtx.moveTo(g, 0);
    dCtx.lineTo(g, size);
    dCtx.stroke();
    dCtx.beginPath();
    dCtx.moveTo(0, g);
    dCtx.lineTo(size, g);
    dCtx.stroke();
  }

  const map = new THREE.CanvasTexture(diff);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 18);
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 18);

  return { map, roughnessMap };
}

/**
 * Procedural luxury woven royal-crimson hotel corridor runner carpet with antique-gold Greek-key/border trim.
 */
function createCarpetRunnerTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, '#3D0912');
  bg.addColorStop(0.5, '#5E0E1A');
  bg.addColorStop(1, '#3D0912');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven diamond damask pattern in center
  ctx.strokeStyle = 'rgba(212, 166, 61, 0.13)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(128, y);
    ctx.lineTo(192, y + 32);
    ctx.lineTo(128, y + 64);
    ctx.lineTo(64, y + 32);
    ctx.closePath();
    ctx.stroke();
  }

  // Twin antique-gold woven borders along left and right edges of runner
  ctx.fillStyle = '#D4A63D';
  ctx.fillRect(10, 0, 7, h);
  ctx.fillRect(w - 17, 0, 7, h);

  ctx.fillStyle = 'rgba(243, 205, 117, 0.75)';
  ctx.fillRect(23, 0, 2.5, h);
  ctx.fillRect(w - 25.5, 0, 2.5, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 16);
  tex.anisotropy = 8;
  return tex;
}

/**
 * Warm brass & frosted-amber luxury hotel architectural wall sconce.
 */
function HotelWallSconce({
  position,
  side,
}: {
  position: [number, number, number];
  side: 'left' | 'right';
}) {
  const dir = side === 'left' ? 1 : -1;
  return (
    <group position={position}>
      {/* Antique gold backplate */}
      <mesh position={[dir * 0.04, 0, 0]}>
        <boxGeometry args={[0.06, 0.52, 0.16]} />
        <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.9} roughness={0.22} />
      </mesh>
      {/* Brass arm */}
      <mesh position={[dir * 0.13, -0.04, 0]}>
        <boxGeometry args={[0.14, 0.04, 0.05]} />
        <meshStandardMaterial color={ROYAL_PALETTE.champagneGold} metalness={0.92} roughness={0.2} />
      </mesh>
      {/* Frosted warm-amber alabaster glass cylinder */}
      <mesh position={[dir * 0.19, 0.08, 0]}>
        <cylinderGeometry args={[0.075, 0.06, 0.36, 14]} />
        <meshStandardMaterial
          color="#FFF3D6"
          emissive="#F6C86E"
          emissiveIntensity={1.25}
          roughness={0.25}
        />
      </mesh>
      {/* Top & bottom brass shade rings */}
      {[0.26, -0.1].map((ry, i) => (
        <mesh key={i} position={[dir * 0.19, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.072, 0.012, 8, 16]} />
          <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Architectural fluted wall pilaster separating hotel corridor bays.
 */
function CorridorPilaster({
  z,
  side,
  wallX,
  ceilingY,
}: {
  z: number;
  side: 'left' | 'right';
  wallX: number;
  ceilingY: number;
}) {
  const dir = side === 'left' ? 1 : -1;
  const x = side === 'left' ? -wallX + 0.14 : wallX - 0.14;
  return (
    <group position={[x, 0, z]}>
      {/* Baseboard plinth */}
      <mesh position={[0, 0.24, 0]} receiveShadow>
        <boxGeometry args={[0.34, 0.48, 0.46]} />
        <meshStandardMaterial color={ROYAL_PALETTE.midnightMaroon} roughness={0.42} metalness={0.22} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[0.38, 0.06, 0.5]} />
        <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.88} roughness={0.22} />
      </mesh>
      {/* Main pilaster shaft */}
      <mesh position={[0, ceilingY * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.26, ceilingY - 0.96, 0.36]} />
        <meshStandardMaterial color={ROYAL_PALETTE.deepCrimson} roughness={0.45} metalness={0.2} />
      </mesh>
      {/* Vertical inset gold trim strip */}
      <mesh position={[dir * 0.135, ceilingY * 0.5, 0]}>
        <boxGeometry args={[0.02, ceilingY - 1.35, 0.05]} />
        <meshStandardMaterial
          color={ROYAL_PALETTE.champagneGold}
          metalness={0.9}
          roughness={0.22}
          emissive={ROYAL_PALETTE.antiqueGold}
          emissiveIntensity={0.2}
        />
      </mesh>
      {/* Ornate gold capital */}
      <mesh position={[0, ceilingY - 0.42, 0]}>
        <boxGeometry args={[0.4, 0.16, 0.52]} />
        <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.9} roughness={0.2} />
      </mesh>
    </group>
  );
}

/**
 * Grand five-star hotel sanctuary wall at the far end of the corridor
 * displaying the original SALASAR STUDIO square logo inside an illuminated royal arch.
 */
function FarEndSanctuaryWall({
  z,
  width,
  height,
  logoUrl,
}: {
  z: number;
  width: number;
  height: number;
  logoUrl?: string | null;
}) {
  const [logoTex, setLogoTex] = useState<THREE.Texture | null>(null);
  const resolvedSrc = logoUrl?.trim() || STUDIO_LOGO_PATH;

  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();
    const load = (src: string, allowFallback: boolean) => {
      loader.load(
        src,
        (tex) => {
          if (!active) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 16;
          tex.needsUpdate = true;
          setLogoTex((prev) => {
            prev?.dispose();
            return tex;
          });
        },
        undefined,
        () => {
          if (!active) return;
          if (allowFallback && src !== STUDIO_LOGO_PATH) {
            load(STUDIO_LOGO_PATH, false);
          }
        },
      );
    };
    load(resolvedSrc, true);
    return () => {
      active = false;
    };
  }, [resolvedSrc]);

  useEffect(() => {
    return () => {
      logoTex?.dispose();
    };
  }, [logoTex]);

  return (
    <group position={[0, 0, z]}>
      {/* Deep crimson velvet end wall */}
      <mesh position={[0, height / 2, 0]} receiveShadow>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial color={ROYAL_PALETTE.deepCrimson} roughness={0.62} metalness={0.14} />
      </mesh>

      {/* Recessed golden royal arch framing the SALASAR logo */}
      <mesh position={[0, 2.75, 0.08]}>
        <torusGeometry args={[2.1, 0.1, 12, 48, Math.PI]} />
        <meshStandardMaterial
          color={ROYAL_PALETTE.antiqueGold}
          metalness={0.92}
          roughness={0.2}
          emissive={ROYAL_PALETTE.antiqueGold}
          emissiveIntensity={0.35}
        />
      </mesh>

      {/* Draped burgundy velvet side curtains framing the sanctuary arch without overlapping text */}
      {[-2.85, 2.85].map((cx, i) => (
        <group key={`end-curtain-${i}`} position={[cx, height * 0.48, 0.18]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.36, 0.45, height * 0.9, 14]} />
            <meshStandardMaterial color={ROYAL_PALETTE.royalBurgundy} roughness={0.82} metalness={0.08} />
          </mesh>
          <mesh position={[0, -0.5, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.41, 0.036, 8, 20]} />
            <meshStandardMaterial color={ROYAL_PALETTE.champagneGold} metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      ))}

      {/* Official Original SALASAR STUDIO Square Logo Plaque */}
      <group position={[0, 2.95, 0.16]}>
        <mesh>
          <boxGeometry args={[2.06, 2.06, 0.1]} />
          <meshStandardMaterial
            color={ROYAL_PALETTE.antiqueGold}
            metalness={0.92}
            roughness={0.2}
            emissive={ROYAL_PALETTE.antiqueGold}
            emissiveIntensity={0.25}
          />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[1.9, 1.9]} />
          <meshStandardMaterial
            key={logoTex ? logoTex.uuid : 'loading-logo'}
            map={logoTex ?? undefined}
            color={logoTex ? '#FFFFFF' : ROYAL_PALETTE.royalBurgundy}
            roughness={0.32}
            metalness={0.1}
            emissive="#FFFFFF"
            emissiveMap={logoTex ?? undefined}
            emissiveIntensity={0.24}
          />
        </mesh>
      </group>

      {/* Subtle Architectural Engraving Below Logo — Centered Cleanly Between Side Curtains */}
      <Text
       font="/fonts/RozhaOne-Regular.woff"
        position={[0, 1.44, 0.24]}
        fontSize={0.27}
        letterSpacing={0.16}
        color={ROYAL_PALETTE.champagneGold}
        anchorX="center"
        anchorY="middle"
      >
        THE CLIENT CORRIDOR
      </Text>
      <Text
        font="/fonts/RozhaOne-Regular.woff"
        position={[0, 1.06, 0.24]}
        fontSize={0.11}
        letterSpacing={0.22}
        color={ROYAL_PALETTE.warmIvory}
        anchorX="center"
        anchorY="middle"
      >
        TEN PARTNER BRANDS · SALASAR STUDIO
      </Text>

      {/* Warm Sanctuary Accent Light */}
      <pointLight position={[0, 3.8, 2.4]} intensity={2.2} distance={14} color="#FFE4A8" />
    </group>
  );
}

/**
 * Warm floating golden dust motes spanning the hotel corridor length,
 * matching Container 1's royal atmosphere and accentuating depth parallax as the visitor scrolls.
 */
function CorridorGoldenMotes({
  startZ,
  endZ,
  width,
  height,
  reducedMotion,
}: {
  startZ: number;
  endZ: number;
  width: number;
  height: number;
  reducedMotion: boolean;
}) {
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const count = 90;
    const arr = new Float32Array(count * 3);
    let seed = 4321;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const spanZ = startZ - endZ;
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (rand() - 0.5) * (width - 1.2);
      arr[i * 3 + 1] = 0.65 + rand() * (height - 1.3);
      arr[i * 3 + 2] = startZ - 1.5 - rand() * (spanZ - 3);
    }
    return arr;
  }, [startZ, endZ, width, height]);

  useFrame((state) => {
    if (!pointsRef.current || reducedMotion) return;
    pointsRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.45) * 0.08;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={getGlowTexture()}
        color={ROYAL_PALETTE.champagneGold}
        size={0.09}
        transparent
        opacity={0.42}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
}

export interface HotelCorridorArchitectureProps {
  bayZs: readonly number[];
  corridorWidth: number;
  ceilingHeight: number;
  reducedMotion: boolean;
  logoUrl?: string | null;
}

/**
 * Five-star luxury royal hotel corridor built strictly from Container 1's Royal Crimson,
 * Burgundy, Midnight Maroon, Antique Gold & Warm Ivory architectural design language.
 */
export function HotelCorridorArchitecture({
  bayZs,
  corridorWidth,
  ceilingHeight,
  reducedMotion,
  logoUrl,
}: HotelCorridorArchitectureProps) {
  const { map: marbleMap, roughnessMap: marbleRoughMap } = useMemo(
    () => createCorridorMarbleTextures(),
    [],
  );
  const carpetTex = useMemo(() => createCarpetRunnerTexture(), []);

  useEffect(() => {
    return () => {
      marbleMap?.dispose();
      marbleRoughMap?.dispose();
      carpetTex?.dispose();
    };
  }, [marbleMap, marbleRoughMap, carpetTex]);

  const halfW = corridorWidth / 2;
  const startZ = CORRIDOR_WALL_START_Z;
  const endZ = CORRIDOR_WALL_END_Z;
  const length = startZ - endZ;
  const centerZ = (startZ + endZ) / 2;

  // Architectural pilaster positions framing the entrance vestibule and every single client showcase bay
  const pilasterZs = useMemo(() => {
    const zs: number[] = [];
    for (let z = 8; z >= -40; z -= 8) {
      zs.push(z);
    }
    return zs;
  }, []);

  return (
    <Baked>
      {/* ==================== POLISHED ROYAL MARBLE FLOOR & WOVEN RUNNER ==================== */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, centerZ]} receiveShadow>
        <planeGeometry args={[corridorWidth, length]} />
        <meshStandardMaterial
          color="#5A1520"
          map={marbleMap ?? undefined}
          roughnessMap={marbleRoughMap ?? undefined}
          roughness={0.18}
          metalness={0.34}
        />
      </mesh>

      {/* Luxury Royal Burgundy & Gold Woven Center Runner Carpet extending cleanly to the sanctuary wall */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, centerZ]} receiveShadow>
        <planeGeometry args={[2.55, length - 1.0]} />
        <meshStandardMaterial
          map={carpetTex ?? undefined}
          color="#FFFFFF"
          roughness={0.86}
          metalness={0.04}
        />
      </mesh>

      {/* Recessed Brass Floor Inlay Lines Flanking the Runner */}
      {[-halfW + 0.52, halfW - 0.52].map((fx, i) => (
        <mesh key={`floor-inlay-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[fx, 0.006, centerZ]}>
          <planeGeometry args={[0.06, length]} />
          <meshStandardMaterial
            color={ROYAL_PALETTE.antiqueGold}
            metalness={0.9}
            roughness={0.22}
            emissive={ROYAL_PALETTE.antiqueGold}
            emissiveIntensity={0.22}
          />
        </mesh>
      ))}

      {/* ==================== ARCHITECTURAL SIDE WALLS WITH WAINSCOTING & GOLD TRIMS ==================== */}
      {(['left', 'right'] as const).map((side) => {
        const dir = side === 'left' ? 1 : -1;
        const wallX = side === 'left' ? -halfW : halfW;
        const rotY = side === 'left' ? Math.PI / 2 : -Math.PI / 2;

        return (
          <group key={`wall-${side}`}>
            {/* Primary Deep Crimson Wall Surface */}
            <mesh position={[wallX, ceilingHeight / 2, centerZ]} rotation={[0, rotY, 0]} receiveShadow>
              <planeGeometry args={[length, ceilingHeight]} />
              <meshStandardMaterial color={ROYAL_PALETTE.deepCrimson} roughness={0.62} metalness={0.14} />
            </mesh>

            {/* Lower Midnight-Maroon Baseboard & Wainscoting Dado */}
            <mesh position={[wallX + dir * 0.04, 0.45, centerZ]}>
              <boxGeometry args={[0.08, 0.9, length]} />
              <meshStandardMaterial color="#27060C" roughness={0.5} metalness={0.2} />
            </mesh>

            {/* Continuous Antique-Gold Chair Rail Molding */}
            <mesh position={[wallX + dir * 0.08, 0.92, centerZ]}>
              <boxGeometry args={[0.08, 0.07, length]} />
              <meshStandardMaterial
                color={ROYAL_PALETTE.antiqueGold}
                metalness={0.9}
                roughness={0.22}
                emissive={ROYAL_PALETTE.antiqueGold}
                emissiveIntensity={0.18}
              />
            </mesh>

            {/* Continuous Crown Cornice Molding Near Ceiling */}
            <mesh position={[wallX + dir * 0.14, ceilingHeight - 0.18, centerZ]}>
              <boxGeometry args={[0.28, 0.28, length]} />
              <meshStandardMaterial color={ROYAL_PALETTE.midnightMaroon} roughness={0.48} />
            </mesh>
            <mesh position={[wallX + dir * 0.18, ceilingHeight - 0.34, centerZ]}>
              <boxGeometry args={[0.1, 0.07, length]} />
              <meshStandardMaterial
                color={ROYAL_PALETTE.champagneGold}
                metalness={0.92}
                roughness={0.2}
                emissive={ROYAL_PALETTE.antiqueGold}
                emissiveIntensity={0.28}
              />
            </mesh>

            {/* Fluted Pilasters Separating Every Bay */}
            {pilasterZs.map((pz, idx) => (
              <CorridorPilaster
                key={`pil-${side}-${idx}`}
                z={pz}
                side={side}
                wallX={halfW}
                ceilingY={ceilingHeight}
              />
            ))}

            {/* Warm Brass Architectural Wall Sconces Flanking Each Client Showcase Bay */}
            {bayZs.map((bz, idx) => (
              <group key={`sconces-${side}-${idx}`}>
                <HotelWallSconce position={[wallX, 2.28, bz + 2.25]} side={side} />
                <HotelWallSconce position={[wallX, 2.28, bz - 2.25]} side={side} />
              </group>
            ))}
          </group>
        );
      })}

      {/* ==================== COFFERED LUXURY HOTEL CEILING & RECESSED DOWNLIGHTS ==================== */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, ceilingHeight, centerZ]}>
        <planeGeometry args={[corridorWidth, length]} />
        <meshStandardMaterial color={ROYAL_PALETTE.midnightMaroon} roughness={0.68} metalness={0.16} />
      </mesh>

      {/* Architectural Cross Beams & Recessed Illuminated Ceiling Coffers Above Every Bay */}
      {pilasterZs.map((bz, idx) => (
        <group key={`beam-${idx}`} position={[0, ceilingHeight - 0.16, bz]}>
          <mesh>
            <boxGeometry args={[corridorWidth, 0.32, 0.38]} />
            <meshStandardMaterial color="#25060C" roughness={0.52} metalness={0.2} />
          </mesh>
          <mesh position={[0, -0.17, 0]}>
            <boxGeometry args={[corridorWidth - 0.6, 0.04, 0.12]} />
            <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      ))}

      {/* Entrance vestibule ceiling coffer medallion (visual continuity for tablet/mobile start) */}
      <group position={[0, ceilingHeight - 0.04, 4]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.72, 0.045, 10, 40]} />
          <meshStandardMaterial
            color={ROYAL_PALETTE.champagneGold}
            metalness={0.92}
            roughness={0.18}
            emissive={ROYAL_PALETTE.antiqueGold}
            emissiveIntensity={0.48}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
          <circleGeometry args={[0.64, 32]} />
          <meshBasicMaterial color="#FFF3D4" />
        </mesh>
      </group>

      {bayZs.map((bz, idx) => (
        <group key={`coffer-${idx}`} position={[0, ceilingHeight - 0.04, bz]}>
          {/* Gold-framed recessed ceiling medallion */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.72, 0.045, 10, 40]} />
            <meshStandardMaterial
              color={ROYAL_PALETTE.champagneGold}
              metalness={0.92}
              roughness={0.18}
              emissive={ROYAL_PALETTE.antiqueGold}
              emissiveIntensity={0.48}
            />
          </mesh>
          {/* Warm recessed luminaire lens */}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
            <circleGeometry args={[0.64, 32]} />
            <meshBasicMaterial color="#FFF3D4" />
          </mesh>
          {/* Real warm downlight illuminating the bay, carpet runner & both opposite client displays */}
          <pointLight
            position={[0, -0.45, 0]}
            intensity={2.6}
            distance={12.5}
            decay={1.65}
            color="#FFE2A8"
          />
        </group>
      ))}

      {/* Back entrance enclosure behind camera so no void is ever visible */}
      <mesh position={[0, ceilingHeight / 2, startZ]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[corridorWidth, ceilingHeight]} />
        <meshStandardMaterial color={ROYAL_PALETTE.midnightMaroon} roughness={0.75} />
      </mesh>

      {/* Ambient Floating Golden Motes Accenting Corridor Depth */}
      <CorridorGoldenMotes
        startZ={startZ}
        endZ={endZ}
        width={corridorWidth}
        height={ceilingHeight}
        reducedMotion={reducedMotion}
      />

      {/* ==================== GRAND FAR-END ROYAL SANCTUARY WALL ==================== */}
      <FarEndSanctuaryWall
        z={endZ}
        width={corridorWidth}
        height={ceilingHeight}
        logoUrl={logoUrl}
      />
    </Baked>
  );
}
