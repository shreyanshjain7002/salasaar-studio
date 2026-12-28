import { useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoyalPalaceArchitecture } from './RoyalPalaceArchitecture';
import { CentralLogoStage } from './CentralLogoStage';
import { StudioCreativeProps } from './StudioCreativeProps';
import { ROYAL_PALETTE } from './studioContent';

interface PointerOffset {
  x: number;
  y: number;
}

/**
 * Static framed camera rig (zero per-frame loop / zero GPU churn in Container 01).
 */
function RoyalStudioCameraRig({ isCompact }: { isCompact: boolean }) {
  const { camera, invalidate } = useThree();

  useEffect(() => {
    const baseZ = isCompact ? 13.4 : 11.2;
    const baseY = isCompact ? 2.45 : 2.35;
    camera.position.set(0, baseY, baseZ);
    camera.lookAt(0, isCompact ? 1.48 : 1.55, -0.35);
    invalidate();
  }, [camera, isCompact, invalidate]);

  return null;
}

interface RoyalStudioSceneProps {
  pointerRef: React.MutableRefObject<PointerOffset>;
  isCompact: boolean;
  isLowPerf: boolean;
  paused?: boolean;
  reducedMotion: boolean;
  onReady: () => void;
}

/**
 * Complete full-screen static Royal Creative Studio canvas for Container 01 — THE STUDIO.
 * Uses `frameloop="demand"` so GPU/CPU load drops to 0% once rendered.
 */
export function RoyalStudioScene({
  isCompact,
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
      shadows={!isLowPerf}
      frameloop="demand"
      dpr={isLowPerf ? 1 : [1, 1.5]}
      camera={{ position: [0, isCompact ? 2.45 : 2.35, isCompact ? 13.4 : 11.2], fov: isCompact ? 50 : 46, near: 0.2, far: 60 }}
      gl={{
        antialias: !isLowPerf,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
        powerPreference: isLowPerf ? 'default' : 'high-performance',
      }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <color attach="background" args={[ROYAL_PALETTE.midnightMaroon]} />
      <fog attach="fog" args={[ROYAL_PALETTE.midnightMaroon, 11.5, 24]} />

      {/* Streamlined Royal Palace Lighting Rig */}
      <ambientLight intensity={0.62} color="#FFDDC2" />
      <hemisphereLight args={['#F8D99B', '#3E0A12', 0.7]} />

      {/* Overhead Chandelier & Ceiling Mandala Key Light */}
      <directionalLight
        position={[3.5, 9.2, 6.2]}
        intensity={1.6}
        color="#FFE8BD"
        castShadow={!isLowPerf}
        shadow-mapSize={[1024, 1024]}
      />

      {/* Focused Golden Stage Spotlight Illuminating the Central Logo Plaque */}
      <pointLight position={[0, 4.6, 3.6]} intensity={2.2} distance={14} decay={1.6} color="#FFE5AA" />

      {/* Warm Rim Light Pouring Through the Back Palace Arches */}
      <pointLight position={[0, 3.8, -6.4]} intensity={2.4} distance={16} decay={1.5} color="#F2994A" />

      <RoyalStudioCameraRig isCompact={isCompact} />

      <RoyalPalaceArchitecture />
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
