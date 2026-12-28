import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ROYAL_PALETTE } from './studioContent';

/**
 * Procedural polished royal burgundy-and-gold veined marble texture for the palace floor.
 */
function createRoyalMarbleTextures(): {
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

  // Rich midnight-maroon / dark crimson marble base
  const baseGrad = dCtx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, '#27070C');
  baseGrad.addColorStop(0.5, '#3A0A12');
  baseGrad.addColorStop(1, '#1E0509');
  dCtx.fillStyle = baseGrad;
  dCtx.fillRect(0, 0, size, size);

  // Polished reflective low roughness with subtle variation
  rCtx.fillStyle = '#2B2B2B';
  rCtx.fillRect(0, 0, size, size);

  let seed = 8831;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Subtle crimson stone clouds
  for (let i = 0; i < 48; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 75;
    const g = dCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(113, 15, 27, 0.28)');
    g.addColorStop(1, 'rgba(24, 6, 9, 0)');
    dCtx.fillStyle = g;
    dCtx.beginPath();
    dCtx.arc(x, y, r, 0, Math.PI * 2);
    dCtx.fill();
  }

  // Delicate antique-gold and ivory marble veins
  for (let v = 0; v < 22; v++) {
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

  // Subtle royal tile seam grid
  dCtx.strokeStyle = 'rgba(212, 166, 61, 0.14)';
  dCtx.lineWidth = 1;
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
  map.repeat.set(6, 6);
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 6);

  return { map, roughnessMap };
}

/**
 * Warm royal sunset sky backdrop visible through the tall palace arches.
 */
function createSunsetBackdropTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#3C121D');
  sky.addColorStop(0.28, '#7A2426');
  sky.addColorStop(0.54, '#C8642E');
  sky.addColorStop(0.74, '#F0AE54');
  sky.addColorStop(0.88, '#FAD99B');
  sky.addColorStop(1, '#4A181B');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 512);

  // Soft golden sun glow near horizon
  const sun = ctx.createRadialGradient(256, 368, 12, 256, 368, 185);
  sun.addColorStop(0, 'rgba(255, 245, 214, 0.95)');
  sun.addColorStop(0.32, 'rgba(248, 198, 108, 0.65)');
  sun.addColorStop(0.72, 'rgba(216, 118, 48, 0.22)');
  sun.addColorStop(1, 'rgba(122, 36, 38, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 512, 512);

  // Distant silhouettes of palatial domes & hills along horizon
  ctx.fillStyle = 'rgba(54, 14, 20, 0.65)';
  ctx.beginPath();
  ctx.moveTo(0, 440);
  ctx.quadraticCurveTo(96, 398, 186, 428);
  ctx.quadraticCurveTo(256, 412, 336, 426);
  ctx.quadraticCurveTo(426, 396, 512, 434);
  ctx.lineTo(512, 512);
  ctx.lineTo(0, 512);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

type BannerIconKind = 'camera' | 'film' | 'code' | 'growth';

/**
 * Crimson velvet royal banner with antique-gold border & crisp creative icon.
 */
function createBannerTexture(kind: BannerIconKind): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#6B0E1A');
  bg.addColorStop(0.5, '#4A0D16');
  bg.addColorStop(1, '#2D070D');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 512);

  // Double ornate antique-gold frame
  ctx.strokeStyle = '#D4A63D';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 228, 464);
  ctx.strokeStyle = 'rgba(243, 205, 117, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 208, 444);

  // Decorative diamond crest at top
  ctx.fillStyle = '#F3CD75';
  ctx.beginPath();
  ctx.moveTo(128, 52);
  ctx.lineTo(146, 72);
  ctx.lineTo(128, 92);
  ctx.lineTo(110, 72);
  ctx.closePath();
  ctx.fill();

  // Golden icon medallion in center
  ctx.strokeStyle = '#F3CD75';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 226, 62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#F3CD75';
  ctx.fillStyle = '#F3CD75';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'camera') {
    ctx.strokeRect(86, 202, 84, 52);
    ctx.beginPath();
    ctx.arc(128, 228, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillRect(108, 190, 40, 10);
  } else if (kind === 'film') {
    ctx.strokeRect(88, 194, 80, 64);
    ctx.beginPath();
    ctx.moveTo(88, 214);
    ctx.lineTo(168, 214);
    ctx.moveTo(106, 194);
    ctx.lineTo(116, 214);
    ctx.moveTo(132, 194);
    ctx.lineTo(142, 214);
    ctx.stroke();
  } else if (kind === 'code') {
    ctx.beginPath();
    ctx.moveTo(106, 204);
    ctx.lineTo(84, 226);
    ctx.lineTo(106, 248);
    ctx.moveTo(150, 204);
    ctx.lineTo(172, 226);
    ctx.lineTo(150, 248);
    ctx.moveTo(136, 196);
    ctx.lineTo(120, 256);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(88, 252);
    ctx.lineTo(114, 228);
    ctx.lineTo(132, 238);
    ctx.lineTo(166, 198);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(148, 198);
    ctx.lineTo(166, 198);
    ctx.lineTo(166, 216);
    ctx.stroke();
  }

  // Caption label
  const labels: Record<BannerIconKind, string> = {
    camera: 'CINEMA',
    film: 'STORY',
    code: 'DIGITAL',
    growth: 'GROWTH',
  };
  ctx.font = '600 22px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F3CD75';
  ctx.fillText(labels[kind], 128, 344);

  // Ornamental bottom filigree chevron
  ctx.strokeStyle = 'rgba(243, 205, 117, 0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(86, 402);
  ctx.lineTo(128, 434);
  ctx.lineTo(170, 402);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Large illuminated ornamental golden mandala mounted in the royal dome ceiling.
 */
function CeilingMandala({ reducedMotion }: { reducedMotion: boolean }) {
  const mandalaRef = useRef<THREE.Group>(null);
  const outerPetals = 16;
  const innerPetals = 12;

  useFrame((_, delta) => {
    if (!mandalaRef.current || reducedMotion) return;
    mandalaRef.current.rotation.y += Math.min(delta, 0.05) * 0.14;
  });

  return (
    <group position={[0, 5.95, -1.25]} rotation={[0.14, 0, 0]}>
      {/* Coffered architectural ceiling dome rings */}
      {[7.6, 6.2, 4.9, 3.6].map((r, idx) => (
        <mesh key={`dome-ring-${idx}`} position={[0, idx * 0.24 - 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[r, 0.22 - idx * 0.025, 12, 64]} />
          <meshStandardMaterial
            color={idx % 2 === 0 ? ROYAL_PALETTE.deepCrimson : ROYAL_PALETTE.antiqueGold}
            metalness={idx % 2 === 0 ? 0.2 : 0.85}
            roughness={idx % 2 === 0 ? 0.65 : 0.25}
            emissive={idx % 2 === 1 ? ROYAL_PALETTE.antiqueGold : '#1A0408'}
            emissiveIntensity={idx % 2 === 1 ? 0.35 : 0.08}
          />
        </mesh>
      ))}

      {/* Warm dome skylight glow disc above mandala */}
      <mesh position={[0, 0.85, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[5.4, 48]} />
        <meshBasicMaterial color="#F8D891" transparent opacity={0.18} />
      </mesh>

      {/* Smoothly rotating illuminated golden mandala filigree */}
      <group ref={mandalaRef} position={[0, 0.28, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[4.55, 0.075, 16, 84]} />
          <meshStandardMaterial
            color={ROYAL_PALETTE.champagneGold}
            metalness={0.92}
            roughness={0.18}
            emissive={ROYAL_PALETTE.antiqueGold}
            emissiveIntensity={0.62}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[3.15, 0.055, 14, 72]} />
          <meshStandardMaterial
            color={ROYAL_PALETTE.antiqueGold}
            metalness={0.9}
            roughness={0.2}
            emissive={ROYAL_PALETTE.champagneGold}
            emissiveIntensity={0.5}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.65, 0.065, 14, 56]} />
          <meshStandardMaterial
            color={ROYAL_PALETTE.champagneGold}
            metalness={0.92}
            roughness={0.18}
            emissive={ROYAL_PALETTE.champagneGold}
            emissiveIntensity={0.75}
          />
        </mesh>

        {/* Outer mandala lotus rays */}
        {Array.from({ length: outerPetals }).map((_, i) => {
          const angle = (i / outerPetals) * Math.PI * 2;
          return (
            <group key={`op-${i}`} rotation={[0, angle, 0]}>
              <mesh position={[3.8, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <capsuleGeometry args={[0.075, 1.15, 6, 10]} />
                <meshStandardMaterial
                  color={ROYAL_PALETTE.champagneGold}
                  metalness={0.88}
                  roughness={0.24}
                  emissive={ROYAL_PALETTE.antiqueGold}
                  emissiveIntensity={0.55}
                />
              </mesh>
              <mesh position={[4.55, -0.05, 0]}>
                <octahedronGeometry args={[0.14, 0]} />
                <meshStandardMaterial
                  color="#FFF2CC"
                  metalness={0.9}
                  roughness={0.15}
                  emissive={ROYAL_PALETTE.champagneGold}
                  emissiveIntensity={0.85}
                />
              </mesh>
            </group>
          );
        })}

        {/* Inner mandala petals */}
        {Array.from({ length: innerPetals }).map((_, i) => {
          const angle = (i / innerPetals) * Math.PI * 2 + Math.PI / innerPetals;
          return (
            <group key={`ip-${i}`} rotation={[0, angle, 0]}>
              <mesh position={[2.35, -0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
                <capsuleGeometry args={[0.065, 0.95, 6, 10]} />
                <meshStandardMaterial
                  color={ROYAL_PALETTE.antiqueGold}
                  metalness={0.86}
                  roughness={0.26}
                  emissive={ROYAL_PALETTE.antiqueGold}
                  emissiveIntensity={0.5}
                />
              </mesh>
            </group>
          );
        })}

        {/* Smooth glowing chandelier centerpiece globe */}
        <mesh position={[0, -0.22, 0]}>
          <sphereGeometry args={[0.35, 32, 32]} />
          <meshStandardMaterial
            color="#FFF5D6"
            metalness={0.35}
            roughness={0.14}
            emissive={ROYAL_PALETTE.champagneGold}
            emissiveIntensity={0.95}
          />
        </mesh>
        <mesh position={[0, -0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.42, 0.03, 12, 48]} />
          <meshStandardMaterial
            color={ROYAL_PALETTE.antiqueGold}
            metalness={0.94}
            roughness={0.16}
            emissive={ROYAL_PALETTE.antiqueGold}
            emissiveIntensity={0.45}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Ornate fluted royal golden pillar with sculpted base and capital.
 */
function RoyalPillar({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Plinth base */}
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.5, 0.92]} />
        <meshStandardMaterial color={ROYAL_PALETTE.deepCrimson} roughness={0.45} metalness={0.22} />
      </mesh>
      <mesh position={[0, 0.56, 0]}>
        <cylinderGeometry args={[0.36, 0.44, 0.16, 16]} />
        <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.86} roughness={0.24} />
      </mesh>
      {/* Main shaft */}
      <mesh position={[0, 3.65, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.32, 6.1, 16]} />
        <meshStandardMaterial color={ROYAL_PALETTE.royalBurgundy} roughness={0.38} metalness={0.25} />
      </mesh>
      {/* Mid decorative gold bands */}
      {[1.8, 3.6, 5.4].map((by, idx) => (
        <mesh key={idx} position={[0, by, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.31, 0.035, 8, 20]} />
          <meshStandardMaterial
            color={ROYAL_PALETTE.champagneGold}
            metalness={0.9}
            roughness={0.2}
            emissive={ROYAL_PALETTE.antiqueGold}
            emissiveIntensity={0.22}
          />
        </mesh>
      ))}
      {/* Ornate capital */}
      <mesh position={[0, 6.75, 0]}>
        <cylinderGeometry args={[0.48, 0.3, 0.34, 16]} />
        <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.88} roughness={0.22} />
      </mesh>
      <mesh position={[0, 7.0, 0]}>
        <boxGeometry args={[1.0, 0.2, 1.0]} />
        <meshStandardMaterial color={ROYAL_PALETTE.champagneGold} metalness={0.86} roughness={0.24} />
      </mesh>
    </group>
  );
}

/**
 * Tall royal palace arch with crimson velvet curtains & sunset view behind it.
 */
function PalaceArchBay({
  position,
  rotationY = 0,
  sunsetTex,
  isCenter = false,
}: {
  position: [number, number, number];
  rotationY?: number;
  sunsetTex: THREE.CanvasTexture | null;
  isCenter?: boolean;
}) {
  const width = isCenter ? 4.8 : 3.7;
  const height = isCenter ? 6.4 : 5.8;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Warm sunset vista behind arch opening */}
      <mesh position={[0, height * 0.5, -0.55]}>
        <planeGeometry args={[width - 0.15, height - 0.1]} />
        <meshBasicMaterial map={sunsetTex ?? undefined} color="#FFCF86" />
      </mesh>

      {/* Ornate golden arch molding */}
      <mesh position={[0, height - 1.45, 0.05]}>
        <torusGeometry args={[width * 0.48, 0.14, 12, 32, Math.PI]} />
        <meshStandardMaterial
          color={ROYAL_PALETTE.antiqueGold}
          metalness={0.88}
          roughness={0.24}
          emissive={ROYAL_PALETTE.antiqueGold}
          emissiveIntensity={0.28}
        />
      </mesh>

      {/* Rich draped crimson velvet curtains on left & right sides of arch */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (width * 0.36), height * 0.46, 0.02]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.42, 0.54, height * 0.88, 12]} />
            <meshStandardMaterial color={ROYAL_PALETTE.royalBurgundy} roughness={0.82} metalness={0.08} />
          </mesh>
          {/* Golden curtain tie-back band */}
          <mesh position={[0, -0.45, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.48, 0.045, 8, 20]} />
            <meshStandardMaterial
              color={ROYAL_PALETTE.champagneGold}
              metalness={0.9}
              roughness={0.22}
              emissive={ROYAL_PALETTE.antiqueGold}
              emissiveIntensity={0.3}
            />
          </mesh>
        </group>
      ))}

      {/* Upper wall spandrel frame */}
      <mesh position={[0, height + 0.5, -0.05]}>
        <boxGeometry args={[width + 1.2, 1.4, 0.45]} />
        <meshStandardMaterial color={ROYAL_PALETTE.deepCrimson} roughness={0.62} />
      </mesh>
    </group>
  );
}

/**
 * Full-viewport 3D Royal Palace Rotunda enclosing Container 01:
 * deep crimson/burgundy walls, golden pillars, grand arches with sunset views,
 * rich velvet curtains, creative side banners, polished marble floor, and rotating ceiling mandala.
 */
export function RoyalPalaceArchitecture({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const { map: marbleMap, roughnessMap: marbleRoughMap } = useMemo(() => createRoyalMarbleTextures(), []);
  const sunsetTex = useMemo(() => createSunsetBackdropTexture(), []);
  const bannerTextures = useMemo(
    () => ({
      camera: createBannerTexture('camera'),
      film: createBannerTexture('film'),
      code: createBannerTexture('code'),
      growth: createBannerTexture('growth'),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      marbleMap?.dispose();
      marbleRoughMap?.dispose();
      sunsetTex?.dispose();
      bannerTextures.camera?.dispose();
      bannerTextures.film?.dispose();
      bannerTextures.code?.dispose();
      bannerTextures.growth?.dispose();
    };
  }, [marbleMap, marbleRoughMap, sunsetTex, bannerTextures]);

  const pillarCoords: [number, number, number][] = [
    [-7.6, 0, -4.8],
    [-4.3, 0, -7.2],
    [-2.5, 0, -7.8],
    [2.5, 0, -7.8],
    [4.3, 0, -7.2],
    [7.6, 0, -4.8],
    [-9.2, 0, -0.8],
    [9.2, 0, -0.8],
  ];

  const banners: {
    pos: [number, number, number];
    rotY: number;
    tex: THREE.CanvasTexture | null;
  }[] = [
    { pos: [-7.25, 3.65, -3.5], rotY: 0.62, tex: bannerTextures.camera },
    { pos: [-8.55, 3.65, -0.4], rotY: 0.98, tex: bannerTextures.film },
    { pos: [7.25, 3.65, -3.5], rotY: -0.62, tex: bannerTextures.code },
    { pos: [8.55, 3.65, -0.4], rotY: -0.98, tex: bannerTextures.growth },
  ];

  return (
    <group>
      {/* Enclosing Midnight-Maroon & Deep-Crimson Rotunda Shell so no harbour ever shows */}
      <mesh position={[0, 4.5, -1.0]}>
        <cylinderGeometry args={[14.5, 14.5, 13.5, 32, 1, true]} />
        <meshStandardMaterial color={ROYAL_PALETTE.deepCrimson} roughness={0.75} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, 8.2, -1.0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[14.6, 32]} />
        <meshStandardMaterial color={ROYAL_PALETTE.midnightMaroon} roughness={0.8} />
      </mesh>

      {/* Reflective Polished Royal Marble Flooring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[15.5, 64]} />
        <meshStandardMaterial
          color="#5A1520"
          map={marbleMap ?? undefined}
          roughnessMap={marbleRoughMap ?? undefined}
          roughness={0.18}
          metalness={0.36}
        />
      </mesh>

      {/* Floor Decorative Antique-Gold Circular Inlay Rings */}
      {[3.85, 5.4, 7.6].map((r, idx) => (
        <mesh key={`floor-ring-${idx}`} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, -0.3]}>
          <ringGeometry args={[r - 0.055, r, 64]} />
          <meshStandardMaterial
            color={ROYAL_PALETTE.antiqueGold}
            metalness={0.88}
            roughness={0.22}
            emissive={ROYAL_PALETTE.antiqueGold}
            emissiveIntensity={0.25}
          />
        </mesh>
      ))}

      {/* Grand Arched Palace Bays with Warm Sunset Views & Crimson Curtains */}
      <PalaceArchBay position={[0, 0, -8.3]} rotationY={0} sunsetTex={sunsetTex} isCenter />
      <PalaceArchBay position={[-5.9, 0, -6.2]} rotationY={0.48} sunsetTex={sunsetTex} />
      <PalaceArchBay position={[5.9, 0, -6.2]} rotationY={-0.48} sunsetTex={sunsetTex} />

      {/* Upper Palace Cornice Gallery Ring */}
      <mesh position={[0, 6.25, -1.0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[9.4, 0.22, 10, 48]} />
        <meshStandardMaterial
          color={ROYAL_PALETTE.antiqueGold}
          metalness={0.86}
          roughness={0.24}
          emissive={ROYAL_PALETTE.antiqueGold}
          emissiveIntensity={0.2}
        />
      </mesh>

      {/* Ornate Golden Palace Pillars */}
      {pillarCoords.map((pos, idx) => (
        <RoyalPillar key={`pillar-${idx}`} position={pos} />
      ))}

      {/* Crimson Creative Banners with Gold Icons along Side Architecture */}
      {banners.map((b, idx) => (
        <group key={`banner-${idx}`} position={b.pos} rotation={[0, b.rotY, 0]}>
          {/* Top gilded crossbar */}
          <mesh position={[0, 1.18, 0.02]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.045, 0.045, 1.32, 10]} />
            <meshStandardMaterial color={ROYAL_PALETTE.champagneGold} metalness={0.9} roughness={0.2} />
          </mesh>
          <mesh castShadow>
            <planeGeometry args={[1.08, 2.2]} />
            <meshStandardMaterial
              map={b.tex ?? undefined}
              color="#FFFFFF"
              roughness={0.62}
              metalness={0.14}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}

      {/* Smoothly Rotating Illuminated Ceiling Mandala */}
      <CeilingMandala reducedMotion={reducedMotion} />
    </group>
  );
}
