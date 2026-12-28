import { useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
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
 * Static framed camera rig (zero camera shake/drift in Container 01).
 */
function RoyalStudioCameraRig({ isCompact }: { isCompact: boolean }) {
  const { camera, invalidate } = useThree();

  useEffect(() => {
    const baseZ = isCompact ? 13.8 : 11.2;
    const baseY = isCompact ? 2.48 : 2.35;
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
 * Complete full-screen high-clarity Royal Creative Studio canvas for Container 01 — THE STUDIO.
 * - Crisp Retina DPR (`[1, 2]`) + `antialias: true` eliminates jagged/pixelated edges on mobile & desktop
 * - Single-frame baked `<Environment frames={1}>` adds realistic warm gold reflections at 0 per-frame cost
 * - Only the top Ceiling Mandala rotates smoothly while rings, filmstrip & props stay static
 */
export function RoyalStudioScene({
  isCompact,
  isLowPerf,
  paused = false,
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
      frameloop={paused || reducedMotion ? 'demand' : 'always'}
      dpr={[1, 2]}
      camera={{ position: [0, isCompact ? 2.48 : 2.35, isCompact ? 13.8 : 11.2], fov: isCompact ? 50 : 46, near: 0.2, far: 60 }}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.1,
        powerPreference: isLowPerf ? 'default' : 'high-performance',
      }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <color attach="background" args={[ROYAL_PALETTE.midnightMaroon]} />
      <fog attach="fog" args={[ROYAL_PALETTE.midnightMaroon, 12.5, 26]} />

      {/* Baked Studio Reflection Map (renders ONCE — gives realistic metallic gold gleam with 0 per-frame lag) */}
      <Environment resolution={64} frames={1}>
        <Lightformer
          form="ring"
          intensity={2.4}
          color="#FFE6B0"
          position={[0, 10, 2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={14}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#F3CD75"
          position={[10, 5, 8]}
          scale={[8, 4, 1]}
          rotation={[0, -Math.PI / 4, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.4}
          color="#D4A63D"
          position={[-10, 5, 8]}
          scale={[8, 4, 1]}
          rotation={[0, Math.PI / 4, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          color="#710F1B"
          position={[0, -4, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[20, 20, 1]}
        />
      </Environment>

      {/* Streamlined Royal Palace Lighting Rig */}
      <ambientLight intensity={0.62} color="#FFDDC2" />
      <hemisphereLight args={['#F8D99B', '#3E0A12', 0.72]} />

      {/* Overhead Chandelier & Ceiling Mandala Key Light */}
      <directionalLight
        position={[3.5, 9.2, 6.2]}
        intensity={1.65}
        color="#FFE8BD"
        castShadow={!isLowPerf}
        shadow-mapSize={[1024, 1024]}
      />

      {/* Focused Golden Stage Spotlight Illuminating the Central Logo Plaque */}
      <pointLight position={[0, 4.6, 3.6]} intensity={2.25} distance={14} decay={1.6} color="#FFE5AA" />

      {/* Warm Rim Light Pouring Through the Back Palace Arches */}
      <pointLight position={[0, 3.8, -6.4]} intensity={2.4} distance={16} decay={1.5} color="#F2994A" />

      <RoyalStudioCameraRig isCompact={isCompact} />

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
