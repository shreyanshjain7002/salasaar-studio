import { useEffect, useMemo, useRef } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ROYAL_PALETTE } from './studioContent';


// Permanent, bundled public asset. No admin/profile URL or runtime URL prop is used.
const STUDIO_LOGO_ASSET = '/assets/salasar-studio-logo.jpg';

/**
 * Generates an elliptical horizontal TubeGeometry so the two golden rings
 * gracefully wrap around and behind the square logo plaque without obscuring it.
 */
function createEllipticalRingGeometry(
  rx: number,
  rz: number,
  tubeRadius: number,
  segments = 96,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(theta) * rx, 0, Math.sin(theta) * rz));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.TubeGeometry(curve, segments, tubeRadius, 12, true);
}

/**
 * Static ambient golden dust motes inside the royal palace spotlight.
 */
function GoldenDustParticles({ count }: { count: number }) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    let seed = 3197;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      const radius = 1.6 + rand() * 6.8;
      const angle = rand() * Math.PI * 2;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = 0.6 + rand() * 5.6;
      positions[i * 3 + 2] = Math.sin(angle) * radius - 0.5;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [count]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  return (
    <points geometry={geometry}>
      <pointsMaterial
        color={ROYAL_PALETTE.champagneGold}
        size={0.055}
        transparent
        opacity={0.72}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

interface CentralLogoStageProps {
  isCompact: boolean;
  isLowPerf: boolean;
  reducedMotion: boolean;
  onLogoLoaded?: () => void;
}

/**
 * Central Focal Stage of Container 01 — THE STUDIO:
 * - Raised 4-tier royal crimson & antique-gold circular platform with illuminated gold rims
 * - Large 1:1 square royal crimson plaque showcasing the exact original SALASAR STUDIO logo
 * - Two large glowing horizontal elliptical golden orbital rings passing around & behind the plaque
 * - Subtle light sweep across the logo plaque & warm floating golden particles
 */
export function CentralLogoStage({
  isCompact,
  isLowPerf,
  onLogoLoaded,
}: CentralLogoStageProps) {
  const { invalidate } = useThree();
  // Load only the permanent image stored in /public/assets.
  // No logoUrl prop, admin URL, API URL, or profile URL can activate or replace it.
  const logoTex = useLoader(THREE.TextureLoader, STUDIO_LOGO_ASSET);
  const onLogoLoadedRef = useRef(onLogoLoaded);
  onLogoLoadedRef.current = onLogoLoaded;

  useEffect(() => {
    logoTex.colorSpace = THREE.SRGBColorSpace;
    logoTex.generateMipmaps = false;
    logoTex.minFilter = THREE.LinearFilter;
    logoTex.magFilter = THREE.LinearFilter;
    logoTex.wrapS = THREE.ClampToEdgeWrapping;
    logoTex.wrapT = THREE.ClampToEdgeWrapping;
    logoTex.needsUpdate = true;
    invalidate();
    onLogoLoadedRef.current?.();
  }, [logoTex, invalidate]);

  const outerRingGeo = useMemo(() => createEllipticalRingGeometry(4.45, 2.35, 0.055, 84), []);
  const outerGlowGeo = useMemo(() => createEllipticalRingGeometry(4.45, 2.35, 0.088, 72), []);
  const innerRingGeo = useMemo(() => createEllipticalRingGeometry(3.68, 1.95, 0.044, 72), []);
  const innerGlowGeo = useMemo(() => createEllipticalRingGeometry(3.68, 1.95, 0.072, 64), []);

  useEffect(() => {
    return () => {
      outerRingGeo.dispose();
      outerGlowGeo.dispose();
      innerRingGeo.dispose();
      innerGlowGeo.dispose();
    };
  }, [outerRingGeo, outerGlowGeo, innerRingGeo, innerGlowGeo]);

  const stageScale = isCompact ? 0.8 : 1;
  const tiers = [
    { r: 3.35, h: 0.2, y: 0.1, crimson: '#3B0911' },
    { r: 2.75, h: 0.22, y: 0.31, crimson: ROYAL_PALETTE.deepCrimson },
    { r: 2.18, h: 0.22, y: 0.53, crimson: '#580D18' },
    { r: 1.65, h: 0.22, y: 0.75, crimson: ROYAL_PALETTE.royalBurgundy },
  ];

  return (
    <group position={[0, 0, -0.35]} scale={stageScale}>
      {/* ==================== RAISED MULTI-TIER CIRCULAR ROYAL PLATFORM ==================== */}
      <group>
        {tiers.map((tier, idx) => (
          <group key={`tier-${idx}`} position={[0, tier.y, 0]}>
            <mesh castShadow receiveShadow>
              <cylinderGeometry args={[tier.r, tier.r + 0.08, tier.h, 64]} />
              <meshStandardMaterial color={tier.crimson} roughness={0.42} metalness={0.22} />
            </mesh>
            {/* Illuminated Antique-Gold Tier Rim */}
            <mesh position={[0, tier.h / 2 - 0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[tier.r + 0.015, 0.026, 10, 64]} />
              <meshStandardMaterial
                color={ROYAL_PALETTE.champagneGold}
                metalness={0.92}
                roughness={0.18}
                emissive={ROYAL_PALETTE.champagneGold}
                emissiveIntensity={0.78 - idx * 0.08}
              />
            </mesh>
          </group>
        ))}

        {/* Warm golden uplight disc on top of the circular pedestal */}
        <mesh position={[0, 0.868, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.95, 1.56, 48]} />
          <meshStandardMaterial
            color={ROYAL_PALETTE.antiqueGold}
            metalness={0.88}
            roughness={0.22}
            emissive={ROYAL_PALETTE.champagneGold}
            emissiveIntensity={0.45}
          />
        </mesh>
      </group>

      {/* ==================== TWO STATIC GLOWING HORIZONTAL ELLIPTICAL GOLDEN RINGS ==================== */}
      <group position={[0, 2.88, -0.35]} rotation={[0.25, 0, 0.09]}>
        <mesh geometry={outerRingGeo}>
          <meshStandardMaterial
            color={ROYAL_PALETTE.champagneGold}
            metalness={0.94}
            roughness={0.16}
            emissive={ROYAL_PALETTE.antiqueGold}
            emissiveIntensity={0.82}
          />
        </mesh>
        <mesh geometry={outerGlowGeo}>
          <meshBasicMaterial
            color={ROYAL_PALETTE.champagneGold}
            transparent
            opacity={0.17}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      <group position={[0, 3.04, -0.46]} rotation={[0.2, 0, -0.11]}>
        <mesh geometry={innerRingGeo}>
          <meshStandardMaterial
            color={ROYAL_PALETTE.antiqueGold}
            metalness={0.92}
            roughness={0.18}
            emissive={ROYAL_PALETTE.champagneGold}
            emissiveIntensity={0.68}
          />
        </mesh>
        <mesh geometry={innerGlowGeo}>
          <meshBasicMaterial
            color={ROYAL_PALETTE.antiqueGold}
            transparent
            opacity={0.14}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* ==================== STATIC CENTRAL SQUARE ROYAL CRIMSON LOGO PLAQUE ==================== */}
      <group position={[0, 3.12, 0.14]}>
        {/* Pedestal mounting riser stem connecting platform to plaque */}
        <mesh position={[0, -1.78, -0.12]}>
          <cylinderGeometry args={[0.16, 0.25, 1.15, 16]} />
          <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.9} roughness={0.22} />
        </mesh>

        {/* Outer ornate antique-gold frame slab */}
        <mesh position={[0, 0, -0.06]} castShadow receiveShadow>
          <boxGeometry args={[2.56, 2.56, 0.16]} />
          <meshStandardMaterial
            color={ROYAL_PALETTE.antiqueGold}
            metalness={0.92}
            roughness={0.2}
            emissive={ROYAL_PALETTE.antiqueGold}
            emissiveIntensity={0.22}
          />
        </mesh>

        {/* Inner recessed deep-crimson backing plate */}
        <mesh position={[0, 0, 0.005]}>
          <boxGeometry args={[2.38, 2.38, 0.06]} />
          <meshStandardMaterial color={ROYAL_PALETTE.deepCrimson} roughness={0.48} metalness={0.18} />
        </mesh>

        {/* Exact Original SALASAR STUDIO Logo Artwork (Strict 1:1 Square, Unstretched, Uncropped) */}
        {/* Original SALASAR STUDIO artwork — deliberately placed in front of
            the backing, studs and orbital effects so the logo cannot be covered. */}
        <mesh position={[0, 0, 0.115]} renderOrder={100} frustumCulled={false}>
          <planeGeometry args={[2.3, 2.3]} />
          <meshBasicMaterial
            map={logoTex}
            color="#FFFFFF"
            side={THREE.DoubleSide}
            toneMapped={false}
            transparent={false}
            depthTest={false}
            depthWrite={false}
          />
        </mesh>

        {/* Four corner antique-gold filigree diamond studs */}
        {[
          [-1.25, 1.25],
          [1.25, 1.25],
          [-1.25, -1.25],
          [1.25, -1.25],
        ].map(([cx, cy], idx) => (
          <mesh key={`stud-${idx}`} position={[cx, cy, 0.04]} rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[0.14, 0.14, 0.08]} />
            <meshStandardMaterial
              color={ROYAL_PALETTE.champagneGold}
              metalness={0.95}
              roughness={0.14}
              emissive={ROYAL_PALETTE.champagneGold}
              emissiveIntensity={0.45}
            />
          </mesh>
        ))}

        {/* Soft warm golden halo backlight behind the square plaque */}
        <mesh position={[0, 0, -0.18]}>
          <planeGeometry args={[3.4, 3.4]} />
          <meshBasicMaterial
            color={ROYAL_PALETTE.champagneGold}
            transparent
            opacity={0.16}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Static Ambient Golden Dust Particles */}
      <GoldenDustParticles count={isLowPerf ? 40 : 90} />
    </group>
  );
}
