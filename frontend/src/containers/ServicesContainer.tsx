import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Float, Lightformer, Text } from '@react-three/drei';
import { motion, AnimatePresence } from 'framer-motion';
import * as THREE from 'three';
import { X } from 'lucide-react';
import { CameraController, type CameraTarget } from '@/three/CameraController';
import { BrandLogo, STUDIO_LOGO_PATH } from '@/components/BrandLogo';
import { useStudio } from '@/state/studioState';
import { useIsMobileViewport } from '@/utils/mobilePerf';
import { getServiceDisplayAsset } from './services/serviceConfig';
import { ServiceDetailPage } from './services/ServiceDetailPage';
import {
  STATIC_SERVICE_CATEGORIES,
  STATIC_SERVICES,
  type Service,
  type ServiceCategory,
} from './services/staticServices';

function useDisplayImageTexture(primaryUrl: string, fallbackUrl?: string): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();

    const loadUrl = (url: string, allowFallback: boolean) => {
      loader.load(
        encodeURI(url),
        (loaded) => {
          if (!active) {
            loaded.dispose();
            return;
          }
          loaded.colorSpace = THREE.SRGBColorSpace;
          loaded.wrapS = THREE.ClampToEdgeWrapping;
          loaded.wrapT = THREE.ClampToEdgeWrapping;
          loaded.anisotropy = 8;
          // Preserve natural image proportions with centered cover crop on the 1:1 display panel
          const img = loaded.image as { width?: number; height?: number } | undefined;
          if (img?.width && img?.height && img.width !== img.height) {
            const aspect = img.width / img.height;
            if (aspect > 1) {
              loaded.repeat.set(1 / aspect, 1);
              loaded.offset.set((1 - 1 / aspect) / 2, 0);
            } else {
              loaded.repeat.set(1, aspect);
              loaded.offset.set(0, (1 - aspect) / 2);
            }
          }
          loaded.needsUpdate = true;
          setTex((prev) => {
            prev?.dispose();
            return loaded;
          });
        },
        undefined,
        () => {
          if (!active) return;
          if (allowFallback && fallbackUrl && url !== fallbackUrl) {
            loadUrl(fallbackUrl, false);
          } else {
            setTex(null);
          }
        },
      );
    };

    loadUrl(primaryUrl, true);
    return () => {
      active = false;
    };
  }, [primaryUrl, fallbackUrl]);

  useEffect(() => {
    return () => {
      tex?.dispose();
    };
  }, [tex]);

  return tex;
}

/** Distinct 3D sculptural gold crown emblem atop each of the 5 exhibition displays. */
function CategoryCrownSculpture({ index }: { index: number }) {
  switch (index % 5) {
    case 0:
      return (
        <group>
          <mesh castShadow>
            <octahedronGeometry args={[0.3, 0]} />
            <meshStandardMaterial color="#F0CB7E" metalness={0.88} roughness={0.18} />
          </mesh>
          <mesh rotation={[Math.PI / 3, 0, 0]}>
            <torusGeometry args={[0.42, 0.025, 12, 36]} />
            <meshStandardMaterial color="#D4AF6A" metalness={0.85} roughness={0.22} />
          </mesh>
        </group>
      );
    case 1:
      return (
        <mesh castShadow>
          <icosahedronGeometry args={[0.34, 1]} />
          <meshStandardMaterial color="#E8C274" metalness={0.86} roughness={0.2} wireframe />
        </mesh>
      );
    case 2:
      return (
        <mesh castShadow>
          <torusKnotGeometry args={[0.24, 0.075, 64, 10]} />
          <meshStandardMaterial color="#F0CB7E" metalness={0.88} roughness={0.18} />
        </mesh>
      );
    case 3:
      return (
        <group>
          <mesh castShadow>
            <dodecahedronGeometry args={[0.28, 0]} />
            <meshStandardMaterial color="#E5B96E" metalness={0.86} roughness={0.2} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0.3, 0]}>
            <torusGeometry args={[0.42, 0.022, 12, 36]} />
            <meshStandardMaterial color="#F5D58E" metalness={0.88} roughness={0.18} />
          </mesh>
        </group>
      );
    default:
      return (
        <group>
          <mesh position={[0, 0.06, 0]} castShadow>
            <coneGeometry args={[0.28, 0.56, 6]} />
            <meshStandardMaterial color="#F0CB7E" metalness={0.88} roughness={0.18} />
          </mesh>
          <mesh position={[0, -0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.32, 0.024, 10, 32]} />
            <meshStandardMaterial color="#D4AF6A" metalness={0.85} roughness={0.22} />
          </mesh>
        </group>
      );
  }
}

const ExhibitionDisplayBooth = memo(function ExhibitionDisplayBooth({
  index,
  category,
  position,
  rotationY,
  hovered,
  focused,
  dimmed,
  reducedMotion,
  onHover,
  onSelect,
}: {
  index: number;
  category: ServiceCategory;
  position: [number, number, number];
  rotationY: number;
  hovered: boolean;
  focused: boolean;
  dimmed: boolean;
  reducedMotion: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const boothRef = useRef<THREE.Group>(null);
  const group = useRef<THREE.Group>(null);
  const spotLight = useRef<THREE.PointLight>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const scaleTarget = useRef(new THREE.Vector3(1.7394, 1.7394, 1.7394));
  const hoveredLocalRef = useRef(false);

  const asset = getServiceDisplayAsset(index);
  const { accent } = asset;
  const displayTex = useDisplayImageTexture(asset.imagePath);
  const activeHighlight = hovered || focused;

  // Set base position/rotation synchronously without passing inline JSX rotation that fights useFrame sway
  useLayoutEffect(() => {
    if (boothRef.current) {
      boothRef.current.position.set(position[0], position[1], position[2]);
      if (reducedMotion) {
        boothRef.current.rotation.set(0, rotationY, 0);
      }
    }
  }, [position, rotationY, reducedMotion]);

  useEffect(() => {
    return () => {
      if (hoveredLocalRef.current) {
        hoveredLocalRef.current = false;
        document.body.style.cursor = 'auto';
      }
    };
  }, []);

  useFrame((state, rawDelta) => {
    if (!group.current) return;
    const dt = Math.min(rawDelta, 0.05);
    // Increase the existing display scale by approximately 25%, preserving hover/focus response.
    const s = 1.7394 * (focused ? 1.08 : hovered ? 1.05 : dimmed ? 0.96 : 1);
    scaleTarget.current.set(s, s, s);
    group.current.scale.lerp(scaleTarget.current, dt * 8);

    // Subtle independent yaw sway around each booth's fixed 3D-facing angle.
    if (boothRef.current && !reducedMotion) {
      const sway = Math.sin(state.clock.elapsedTime * 0.42 + index * 1.17) * THREE.MathUtils.degToRad(2);
      boothRef.current.rotation.y = rotationY + sway;
    }

    if (spotLight.current) {
      const pulse = Math.sin(state.clock.elapsedTime * 2.1 + index) * 0.15;
      const targetIntensity = focused ? 2.6 + pulse : hovered ? 2.0 + pulse : 0.85 + pulse * 0.4;
      spotLight.current.intensity = THREE.MathUtils.lerp(
        spotLight.current.intensity,
        targetIntensity,
        dt * 6,
      );
    }
    if (ringRef.current && !reducedMotion) {
      ringRef.current.rotation.z = state.clock.elapsedTime * 0.35 + index;
    }
  });

  return (
    <group ref={boothRef}>
      <group
        ref={group}
        position={[0, 1.32, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(category.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          hoveredLocalRef.current = true;
          onHover(category.id);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          if (hoveredLocalRef.current) {
            hoveredLocalRef.current = false;
            onHover(null);
            document.body.style.cursor = 'auto';
          }
        }}
      >
        {/* Tiered Royal Burgundy Pedestal Base */}
        <mesh position={[0, -1.72, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[1.65, 1.88, 0.32, 36]} />
          <meshStandardMaterial color="#24060B" metalness={0.42} roughness={0.36} />
        </mesh>
        <mesh position={[0, -1.52, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[1.48, 1.62, 0.16, 36]} />
          <meshStandardMaterial color={accent.plinth} metalness={0.32} roughness={0.4} />
        </mesh>
        {/* Glowing Brushed-Gold Floor Halo Ring */}
        <mesh ref={ringRef} position={[0, -1.865, -0.35]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.7, 0.014, 8, 48]} />
          <meshStandardMaterial
            color={accent.trim}
            emissive={activeHighlight ? '#F3CD75' : '#8A6420'}
            emissiveIntensity={activeHighlight ? 0.8 : 0.28}
            metalness={0.9}
            roughness={0.2}
          />
        </mesh>

        {/* Tall Architectural Exhibition Monolith — Rich Royal Burgundy */}
        <mesh position={[0, 0.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.46, 3.12, 1.35]} />
          <meshStandardMaterial color="#2E070E" metalness={0.34} roughness={0.34} />
        </mesh>

        {/* Deep Royal Burgundy Inner Backing Panel */}
        <mesh position={[0, 0.12, 0.685]}>
          <boxGeometry args={[2.22, 2.88, 0.04]} />
          <meshStandardMaterial color={accent.plinth} metalness={0.24} roughness={0.46} />
        </mesh>

        {/* Refined Metallic Antique-Gold Architectural Frame Mouldings */}
        {[1.58, -1.34].map((y, i) => (
          <mesh key={`hbar-${i}`} position={[0, y, 0.72]}>
            <boxGeometry args={[2.32, 0.06, 0.05]} />
            <meshStandardMaterial
              color={accent.trim}
              emissive="#8F6722"
              emissiveIntensity={activeHighlight ? 0.36 : 0.16}
              metalness={0.9}
              roughness={0.18}
            />
          </mesh>
        ))}
        {[-1.14, 1.14].map((x, i) => (
          <mesh key={`vbar-${i}`} position={[x, 0.12, 0.72]}>
            <boxGeometry args={[0.06, 2.96, 0.05]} />
            <meshStandardMaterial
              color={accent.trim}
              emissive="#8F6722"
              emissiveIntensity={activeHighlight ? 0.36 : 0.16}
              metalness={0.9}
              roughness={0.18}
            />
          </mesh>
        ))}

        {/* Upgrade Numeral Crest at Top of Display */}
        <Text
          position={[0, 1.28, 0.74]}
          fontSize={0.21}
          letterSpacing={0.2}
          color="#F3CD75"
          anchorX="center"
          anchorY="middle"
          fontWeight={700}
        >
          {`UPGRADE ${asset.displayNumber}`}
        </Text>

        {/* Mapped Local Service Visual Lightbox */}
        <group position={[0, 0.16, 0.73]}>
          <mesh>
            <boxGeometry args={[1.82, 1.82, 0.04]} />
            <meshStandardMaterial
              color="#E5BA63"
              emissive="#8A631E"
              emissiveIntensity={activeHighlight ? 0.34 : 0.14}
              metalness={0.9}
              roughness={0.18}
            />
          </mesh>
          <mesh position={[0, 0, 0.025]}>
            <planeGeometry args={[1.72, 1.72]} />
            {displayTex ? (
              <meshStandardMaterial
                key={displayTex.uuid}
                map={displayTex}
                color="#FFFFFF"
                roughness={0.22}
                metalness={0.04}
                emissive="#FFFFFF"
                emissiveMap={displayTex}
                emissiveIntensity={activeHighlight ? 0.42 : 0.28}
              />
            ) : (
              <meshStandardMaterial key="loading" color="#4A0D16" roughness={0.5} />
            )}
          </mesh>
        </group>

        {/* Small Crimson & Gold Service Nameplate Below the Image */}
        <mesh position={[0, -1.02, 0.735]} castShadow>
          <boxGeometry args={[2.02, 0.34, 0.045]} />
          <meshStandardMaterial color="#D4A63D" metalness={0.86} roughness={0.22} />
        </mesh>
        <mesh position={[0, -1.02, 0.765]}>
          <boxGeometry args={[1.98, 0.30, 0.018]} />
          <meshStandardMaterial color={accent.plinth} metalness={0.26} roughness={0.44} />
        </mesh>
        <Text
          position={[0, -1.02, 0.78]}
          fontSize={0.115}
          letterSpacing={0.025}
          color="#F3CD75"
          anchorX="center"
          anchorY="middle"
          maxWidth={1.88}
          textAlign="center"
          fontWeight={700}
        >
          {asset.shortTitle.toUpperCase()}
        </Text>

        {/* Floating Sculptural 3D Gold Crown Emblem */}
        <Float speed={1.6} floatIntensity={0.32} rotationIntensity={0.28}>
          <group position={[0, 2.25, 0.1]} scale={1 / 1.375}>
            <CategoryCrownSculpture index={index} />
          </group>
        </Float>

        {/* Animated Exhibition Spotlight */}
        <pointLight
          ref={spotLight}
          position={[0, 2.1, 2.1]}
          color={accent.halo}
          intensity={1.0}
          distance={7.5}
        />
      </group>

    </group>
  );
});

const DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aAlpha;
  uniform float uTime;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    // Very slow, understated luxury floating shimmer strictly behind the 5 displays
    pos.y += sin(uTime * 0.32 + aPhase) * 0.16;
    pos.x += cos(uTime * 0.22 + aPhase * 1.3) * 0.10;
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp(aSize * (220.0 / max(-mvPos.z, 1.0)), 1.2, 4.2);
    float twinkle = 0.72 + 0.28 * sin(uTime * 0.9 + aPhase * 2.1);
    vAlpha = aAlpha * twinkle;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  varying float vAlpha;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float r = length(c);
    if (r > 0.5) discard;
    // Soft warm-gold dust core with restrained luminous falloff
    float core = smoothstep(0.5, 0.04, r);
    vec3 goldCol = mix(vec3(0.83, 0.65, 0.24), vec3(0.98, 0.85, 0.52), core);
    gl_FragColor = vec4(goldCol, core * vAlpha);
  }
`;

const AURA_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURA_FRAGMENT_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - vec2(0.5)) * vec2(1.0, 1.25);
    float d = length(centered);
    // Soft atmospheric Royal Burgundy & subtle warm gold showroom depth wash (no hard edges)
    float burgundyGlow = smoothstep(0.75, 0.0, d);
    float goldGlimmer = smoothstep(0.42, 0.0, length((vUv - vec2(0.5, 0.58)) * vec2(1.1, 1.6)));
    vec3 col = vec3(0.44, 0.06, 0.11) * burgundyGlow * 0.52 + vec3(0.83, 0.65, 0.24) * goldGlimmer * 0.08;
    float alpha = clamp(burgundyGlow * 0.42 + goldGlimmer * 0.12, 0.0, 0.55);
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Tasteful golden dust, pinpoint light specks, and soft burgundy atmospheric glow positioned
 * strictly behind the five display blocks (z: -7.5 to -18.5) and above the golden floor rings.
 */
const ExhibitionBackgroundParticles = memo(function ExhibitionBackgroundParticles({
  isMobile,
  reducedMotion,
}: {
  isMobile: boolean;
  reducedMotion: boolean;
}) {
  const dustGeo = useMemo(() => {
    const count = isMobile ? 76 : 140;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const alphas = new Float32Array(count);

    let seed = 48271;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      // Strictly behind all five displays (displays sit z = -3.0..0) and above the floor rings (y = -2.065)
      positions[i * 3] = (rand() - 0.5) * 44;
      positions[i * 3 + 1] = -0.6 + rand() * 11.2;
      positions[i * 3 + 2] = -7.6 - rand() * 11.4;

      const mag = Math.pow(rand(), 2.2);
      sizes[i] = 0.24 + mag * 0.44;
      phases[i] = rand() * Math.PI * 2;
      alphas[i] = 0.24 + mag * 0.44;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    return geo;
  }, [isMobile]);

  const dustMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: DUST_VERTEX_SHADER,
        fragmentShader: DUST_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const auraMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: AURA_VERTEX_SHADER,
        fragmentShader: AURA_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      dustGeo.dispose();
      dustMat.dispose();
      auraMat.dispose();
    };
  }, [dustGeo, dustMat, auraMat]);

  useFrame((state) => {
    if (reducedMotion) return;
    dustMat.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <group>
      {/* Subtle Radial Royal Burgundy & Soft Gold Atmospheric Depth Behind Displays */}
      <mesh position={[0, 3.6, -17.5]} material={auraMat}>
        <planeGeometry args={[56, 28]} />
      </mesh>
      {/* Fine Floating Golden Dust & Warm-Gold Light Specks Behind Displays */}
      <points geometry={dustGeo} material={dustMat} frustumCulled={false} />
    </group>
  );
});

const OVERVIEW_CAMERA_DESKTOP: CameraTarget = { position: [0, 2.0, 21.5], lookAt: [0, -0.05, -0.5], fov: 42 };

function ExhibitionGalleryStage({
  categories,
  focusedCategoryId,
  reducedMotion,
  onSelectCategory,
}: {
  categories: ServiceCategory[];
  focusedCategoryId: string | null;
  reducedMotion: boolean;
  onSelectCategory: (id: string) => void;
}) {
  const { size } = useThree();
  const isMobile = size.width < 640;
  const aspect = size.width / Math.max(size.height, 1);
  const [hovered, setHovered] = useState<string | null>(null);

  // Layout C five-display gallery arc with 15% more spacing on desktop, compact span on mobile.
  const boothLayouts = useMemo(() => {
    const total = Math.max(categories.length, 1);
    const half = (total - 1) / 2;
    const spacing = isMobile ? 4.0 : 7.21;
    return categories.map((cat, i) => {
      const offset = i - half;
      const x = offset * spacing;
      const z = -Math.pow(Math.abs(offset), 1.35) * (isMobile ? 0.72 : 1.15);
      // Keep all five displays facing straight ahead; remove the previous strong side angles.
      const rotY = 0;
      return { cat, pos: [x, -0.12, z] as [number, number, number], rotY };
    });
  }, [categories, isMobile]);

  const cameraTarget: CameraTarget = useMemo(() => {
    if (isMobile) {
      const safeAspect = Math.max(aspect, 0.4);
      const mobileFov = 48;
      const halfTanV = Math.tan(THREE.MathUtils.degToRad(mobileFov / 2));
      const z = Math.max(24, 10.6 / (halfTanV * safeAspect));
      return { position: [0, 2.35, z], lookAt: [0, 0.35, -0.5], fov: mobileFov };
    }
    return OVERVIEW_CAMERA_DESKTOP;
  }, [isMobile, aspect]);

  const getCameraTarget = useCallback(() => cameraTarget, [cameraTarget]);

  return (
    <>
      {/* Continuous Edge-to-Edge Rich Royal Burgundy Exhibition Atmosphere */}
      <color attach="background" args={['#340810']} />
      <fog attach="fog" args={['#340810', 22, 54]} />
      <CameraController getTarget={getCameraTarget} />

      {/* Offline Royal Burgundy & Antique Gold Studio Reflections for Metallic Frames & Crowns */}
      <Environment resolution={isMobile ? 64 : 128} frames={1}>
        <Lightformer
          form="ring"
          intensity={2.4}
          color="#FFE6B0"
          position={[0, 12, 4]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={18}
        />
        <Lightformer
          form="rect"
          intensity={1.7}
          color="#F3CD75"
          position={[14, 6, 12]}
          scale={[12, 5, 1]}
          rotation={[0, -Math.PI / 4, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.5}
          color="#D4A63D"
          position={[-14, 6, 12]}
          scale={[12, 5, 1]}
          rotation={[0, Math.PI / 4, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#710F1B"
          position={[0, -4, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[28, 28, 1]}
        />
      </Environment>

      {/* Warm Royal Burgundy & Antique Gold Exhibition Hall Lighting (Zero Yellow-Brown Floor Cast) */}
      <ambientLight intensity={0.62} color="#FFF0F2" />
      <hemisphereLight args={['#8C1B2B', '#28050C', 0.55]} />
      <directionalLight
        position={[7, 13, 9]}
        intensity={1.45}
        color="#FFF7EA"
        castShadow={!isMobile}
        shadow-mapSize={[1024, 1024]}
      />
      <pointLight position={[0, 6, -5]} intensity={1.85} color="#710F1B" distance={36} />
      <pointLight position={[-11, 5, 6]} intensity={0.82} color="#F3CD75" distance={24} />
      <pointLight position={[11, 5, 6]} intensity={0.82} color="#F3CD75" distance={24} />

      {/* Tasteful Golden Background Particles & Soft Burgundy Atmospheric Depth Strictly Behind Displays */}
      <ExhibitionBackgroundParticles isMobile={isMobile} reducedMotion={reducedMotion} />

      {/* Floating Exhibition Title (No Dark Backdrop Plane — Continuous Royal Burgundy Edge-to-Edge) */}
      <Text
        font="/fonts/CormorantGaramond-Bold.ttf"
        position={[0, 8.1, -6.2]}
        fontSize={isMobile ? 0.76 : 1.12}
        letterSpacing={0.28}
        color="#F6D58A"
        anchorX="center"
        anchorY="middle"
      >
        SALASAR SERVICE EXHIBITION
        <meshStandardMaterial
          color="#F6D58A"
          emissive="#D4A63D"
          emissiveIntensity={1.25}
          metalness={0.78}
          roughness={0.2}
          toneMapped={false}
        />
      </Text>

      {/* Pure Rich Royal Burgundy Gallery Floor (Low Metalness / EnvMap Intensity Prevents Brown Cast) + Preserved Gold Rings */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.08, 0]} receiveShadow>
        <planeGeometry args={[64, 38]} />
        <meshStandardMaterial
          color="#3A0812"
          metalness={0.04}
          roughness={0.78}
          envMapIntensity={0.14}
        />
      </mesh>
      <group position={[0, -2.065, -6.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh>
          <torusGeometry args={[11.5, 0.018, 8, 128]} />
          <meshStandardMaterial color="#F0CB7E" emissive="#D4AF6A" emissiveIntensity={0.85} metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh>
          <torusGeometry args={[15.0, 0.024, 8, 160]} />
          <meshStandardMaterial color="#E8C274" emissive="#C99A45" emissiveIntensity={0.9} metalness={0.9} roughness={0.2} />
        </mesh>
      </group>

      {boothLayouts.map(({ cat, pos, rotY }, i) => (
        <ExhibitionDisplayBooth
          key={cat.id}
          index={i}
          category={cat}
          position={pos}
          rotationY={rotY}
          hovered={hovered === cat.id}
          focused={focusedCategoryId === cat.id}
          dimmed={focusedCategoryId !== null && focusedCategoryId !== cat.id}
          reducedMotion={reducedMotion}
          onHover={setHovered}
          onSelect={onSelectCategory}
        />
      ))}

      {!isMobile && (
        <ContactShadows
          position={[0, -2.06, 0]}
          opacity={0.42}
          scale={36}
          blur={2.2}
          far={5.5}
          frames={1}
          resolution={256}
          color="#180307"
        />
      )}
    </>
  );
}

export function ServicesExhibitionScene({
  categories,
  focusedCategoryId = null,
  reducedMotion = false,
  onSelect,
}: {
  categories: ServiceCategory[];
  focusedCategoryId?: string | null;
  reducedMotion?: boolean;
  onSelect: (id: string) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const isMobileViewport = useIsMobileViewport(768);

  // Enforce fixed-camera experience: block wheel zoom, trackpad pinch, and mobile pinch-to-zoom
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const blockZoom = (e: Event) => {
      e.preventDefault();
    };
    const blockPinchTouch = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    };

    el.addEventListener('wheel', blockZoom, { passive: false });
    el.addEventListener('gesturestart', blockZoom, { passive: false });
    el.addEventListener('gesturechange', blockZoom, { passive: false });
    el.addEventListener('touchmove', blockPinchTouch, { passive: false });

    return () => {
      el.removeEventListener('wheel', blockZoom);
      el.removeEventListener('gesturestart', blockZoom);
      el.removeEventListener('gesturechange', blockZoom);
      el.removeEventListener('touchmove', blockPinchTouch);
    };
  }, []);

  return (
    <div ref={stageRef} className="absolute inset-0 w-full h-full touch-none select-none bg-[#340810]">
      <Canvas
        camera={{ position: [0, 2.0, 21.5], fov: 42 }}
        frameloop={focusedCategoryId ? 'demand' : 'always'}
        dpr={isMobileViewport ? 1 : [1, 1.5]}
        shadows={!isMobileViewport}
        gl={{
          antialias: !isMobileViewport,
          powerPreference: isMobileViewport ? 'default' : 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
        className="!absolute inset-0"
      >
        <ExhibitionGalleryStage
          categories={categories}
          focusedCategoryId={focusedCategoryId}
          reducedMotion={reducedMotion}
          onSelectCategory={onSelect}
        />
      </Canvas>
    </div>
  );
}

/**
 * Container 02 — OUR SERVICES (Full-Screen 3D Exhibition + Dedicated Service Pages)
 * Uses the same full-screen portal architecture as Container 01:
 * - 100vw × 100dvh continuous rich Royal Burgundy & Antique Gold exhibition
 * - Five clickable 3D displays (UPGRADE 01–05) mapped via `getServiceDisplayAsset()`
 * - Fixed camera experience with wheel/pinch zoom disabled
 * - Clicking any display opens its dedicated full-screen burgundy-and-gold service page
 */
export function ServicesContainer() {
  const { revealed, setActive, reducedMotion } = useStudio();
  const categories = STATIC_SERVICE_CATEGORIES;
  const services = STATIC_SERVICES;

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const open = revealed === 'services';
  const logoUrl = STUDIO_LOGO_PATH;

  const handleClose = useCallback(() => {
    setSelectedCategoryId(null);
    setActive(null);
  }, [setActive]);

  // Reset selected service page whenever Container 02 closes or reopens
  useEffect(() => {
    if (!open) {
      setSelectedCategoryId(null);
      return;
    }
    closeBtnRef.current?.focus();
  }, [open]);

  // Escape returns from service page to exhibition first, then closes Container 02
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (selectedCategoryId) {
        setSelectedCategoryId(null);
      } else {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, selectedCategoryId, handleClose]);

  const servicesByCategory = useMemo(() => {
    const map = new Map<string, Service[]>();
    categories.forEach((c) => map.set(c.id, []));
    services.forEach((s) => {
      const list = map.get(s.category_id);
      if (list) list.push(s);
      else map.set(s.category_id, [s]);
    });
    return map;
  }, [categories, services]);

  const selectedIndex = useMemo(
    () => categories.findIndex((c) => c.id === selectedCategoryId),
    [categories, selectedCategoryId],
  );
  const selectedCategory = selectedIndex >= 0 ? categories[selectedIndex] : null;
  const selectedServices = selectedCategory ? servicesByCategory.get(selectedCategory.id) ?? [] : [];

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="container-02-services-exhibition"
          className="fixed inset-0 z-[70] w-screen h-[100dvh] overflow-hidden bg-[#340810] text-[#FAF3E6] flex flex-col"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          role="dialog"
          aria-modal="true"
          aria-label="Container 02 — Our Services Exhibition"
        >
          {/* Top Royal Exhibition Bar */}
          <header className="relative z-20 flex items-center justify-between gap-4 px-4 sm:px-7 py-3.5 border-b border-[#D4A63D]/35 bg-[#2B070E]/92 backdrop-blur-md">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 p-0.5 bg-gradient-to-b from-[#F3CD75] to-[#8C621E] flex-shrink-0">
                <BrandLogo logoUrl={logoUrl} variant="hero" className="!w-full !h-full" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.3em] text-[#F3CD75] truncate">
                  02 / OUR SERVICES
                </p>
                <h1 className="font-display text-xl sm:text-2xl text-[#FAF3E6] leading-tight truncate">
                  SALASAR Service Exhibition
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-shrink-0">
              <button
                ref={closeBtnRef}
                type="button"
                onClick={handleClose}
                aria-label="Close Our Services and return to container yard"
                className="inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F3CD75] border border-[#D4A63D]/65 bg-[#4A0D16]/85 hover:bg-[#710F1B] hover:border-[#F3CD75] transition-colors rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
              >
                <span>CLOSE</span>
                <X size={15} />
              </button>
            </div>
          </header>

          {/* Full-Screen 3D Exhibition Stage */}
          <div className="relative flex-1 w-full overflow-hidden bg-[#340810]">
            <ServicesExhibitionScene
              categories={categories}
              focusedCategoryId={selectedCategoryId}
              reducedMotion={reducedMotion}
              onSelect={(id) => setSelectedCategoryId(id)}
            />

            {/* Mobile Quick-Select Service Category Strip (Zero Squinting on Phones) */}
            {!selectedCategory && (
              <div className="sm:hidden absolute inset-x-0 bottom-0 z-20 px-2.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-[#180609]/92 via-[#180609]/65 to-transparent">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  {categories.map((cat, idx) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.15em] rounded-sm border border-[#D4A63D]/55 bg-[#4A0D16]/92 text-[#F5EBDD] active:bg-[#710F1B]"
                    >
                      <span className="text-[#F3CD75]">0{idx + 1}</span>
                      <span>{cat.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Dedicated Full-Screen Service Page Overlay */}
          <AnimatePresence>
            {selectedCategory && (
              <ServiceDetailPage
                category={selectedCategory}
                categoryIndex={selectedIndex}
                totalCategories={categories.length}
                services={selectedServices}
                reducedMotion={reducedMotion}
                onReturnToExhibition={() => setSelectedCategoryId(null)}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}