import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AdaptiveResolution, ShadowsOnChange } from '@/three/SceneQuality';
import { RoyalPalaceArchitecture } from './RoyalPalaceArchitecture';
import { CentralLogoStage } from './CentralLogoStage';
import { StudioCreativeProps } from './StudioCreativeProps';
import { ROYAL_PALETTE } from './studioContent';

interface PointerOffset {
  x: number;
  y: number;
}

/**
 * Controlled cinematic camera rig combining gentle autonomous breathing
 * with damped mouse / touch parallax. Never shakes or rotates aggressively.
 */
function RoyalStudioCameraRig({
  pointerRef,
  isCompact,
  reducedMotion,
}: {
  pointerRef: React.MutableRefObject<PointerOffset>;
  isCompact: boolean;
  reducedMotion: boolean;
}) {
  const { camera } = useThree();
  const smoothed = useRef({ x: 0, y: 0 });
  const lookTarget = useRef(new THREE.Vector3(0, 1.55, -0.35));

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    const baseZ = isCompact ? 13.4 : 11.2;
    const baseY = isCompact ? 2.45 : 2.35;

    const damp = 1 - Math.exp(-dt * 3.4);
    smoothed.current.x += (pointerRef.current.x - smoothed.current.x) * damp;
    smoothed.current.y += (pointerRef.current.y - smoothed.current.y) * damp;

    const driftX = reducedMotion ? 0 : Math.sin(t * 0.24) * 0.16;
    const driftY = reducedMotion ? 0 : Math.cos(t * 0.31) * 0.06;

    const parallaxX = reducedMotion ? 0 : smoothed.current.x * (isCompact ? 0.38 : 0.65);
    const parallaxY = reducedMotion ? 0 : smoothed.current.y * (isCompact ? 0.18 : 0.32);

    camera.position.set(driftX + parallaxX, baseY + driftY + parallaxY, baseZ);
    lookTarget.current.set(parallaxX * 0.25, isCompact ? 1.48 : 1.55, -0.35);
    camera.lookAt(lookTarget.current);
  });

  return null;
}

interface RoyalStudioSceneProps {
  pointerRef: React.MutableRefObject<PointerOffset>;
  isCompact: boolean;
  /** Stops rendering while a panel covers the scene. */
  paused: boolean;
  isLowPerf: boolean;
  reducedMotion: boolean;
  onReady: () => void;
}

/**
 * Complete full-screen 3D Royal Creative Studio canvas for Container 01 — THE STUDIO.
 */
export function RoyalStudioScene({
  pointerRef,
  isCompact,
  paused,
  isLowPerf,
  reducedMotion,
  onReady,
}: RoyalStudioSceneProps) {
  const readyCalled = useRef(false);

  const handleReady = () => {
    if (readyCalled.current) return;
    readyCalled.current = true;
    onReady();
  };

  // Fallback safeguard so loading overlay always clears cleanly even if texture takes longer
  useEffect(() => {
    const timer = window.setTimeout(() => {
      handleReady();
    }, 1800);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Canvas
      frameloop={paused ? 'demand' : 'always'}
      shadows={!isLowPerf}
      dpr={isLowPerf ? [1, 1.25] : [1, 1.5]}
      camera={{ position: [0, isCompact ? 2.45 : 2.35, isCompact ? 13.4 : 11.2], fov: isCompact ? 50 : 46, near: 0.2, far: 60 }}
      gl={{
        antialias: !isLowPerf,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
        powerPreference: 'high-performance',
      }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <AdaptiveResolution />
      <ShadowsOnChange />
      <color attach="background" args={[ROYAL_PALETTE.midnightMaroon]} />
      <fog attach="fog" args={[ROYAL_PALETTE.midnightMaroon, 11.5, 24]} />

      {/* Royal Palace Cinematic Lighting Rig */}
      <ambientLight intensity={0.55} color="#FFDDC2" />
      <hemisphereLight args={['#F8D99B', '#3E0A12', 0.65]} />

      {/* Overhead Chandelier & Ceiling Mandala Key Light */}
      <directionalLight
        position={[3.5, 9.2, 6.2]}
        intensity={1.55}
        color="#FFE8BD"
        castShadow={!isLowPerf}
        shadow-mapSize={[1024, 1024]}
      />

      {/* Focused Golden Stage Spotlight Illuminating the Central Logo Plaque */}
      <pointLight position={[0, 4.6, 3.6]} intensity={2.2} distance={14} decay={1.6} color="#FFE5AA" />

      {/* Warm Sunset Rim Light Pouring Through the Back Palace Arches */}
      <pointLight position={[0, 3.8, -6.4]} intensity={2.6} distance={16} decay={1.5} color="#F2994A" />

      {/* Subtle Crimson-Gold Side Fill Lights for Creative Props */}
      <pointLight position={[-5.4, 3.2, 2.2]} intensity={1.15} distance={11} color="#F3CD75" />
      <pointLight position={[5.4, 3.6, 1.4]} intensity={1.35} distance={11} color="#FFE7B3" />

      <RoyalStudioCameraRig pointerRef={pointerRef} isCompact={isCompact} reducedMotion={reducedMotion} />

      <RoyalPalaceArchitecture reducedMotion={reducedMotion} />
      <CentralLogoStage
        isCompact={isCompact}
        isLowPerf={isLowPerf}
        reducedMotion={reducedMotion}
        onLogoLoaded={handleReady}
      />
      <StudioCreativeProps isCompact={isCompact} reducedMotion={reducedMotion} />
    </Canvas>
  );
}
