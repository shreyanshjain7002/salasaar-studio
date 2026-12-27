import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { CameraController, type CameraTarget } from '@/three/CameraController';
import { DaytimeOceanEnvironment } from './connect/DaytimeOceanEnvironment';
import { AppCubeBlock } from './connect/AppCubeBlock';
import type { ConnectBlockConfig, ConnectBlockId } from './connect/connectConfig';
import { useIsMobileViewport } from '@/utils/mobilePerf';

interface ConnectSceneContentProps {
  blocks: ConnectBlockConfig[];
  dropped: boolean;
  reducedMotion: boolean;
  onActivateBlock: (block: ConnectBlockConfig) => void;
}

function ConnectSceneContent({
  blocks,
  dropped,
  reducedMotion,
  onActivateBlock,
}: ConnectSceneContentProps) {
  const { size } = useThree();
  const width = size.width;
  const aspect = width / Math.max(size.height, 1);
  const isMobile = width < 640;
  const isTablet = width >= 640 && width < 1024;

  // Bake contact shadows ONCE after the 5 blocks have landed (eliminates 60fps double offscreen passes)
  const [shadowsBakedReady, setShadowsBakedReady] = useState(false);

  useEffect(() => {
    if (!dropped) {
      setShadowsBakedReady(false);
      return;
    }
    if (reducedMotion) {
      setShadowsBakedReady(true);
      return;
    }
    // Last block starts at 4 * 170ms = 680ms and settles within ~1.45s
    const timer = window.setTimeout(() => setShadowsBakedReady(true), 2150);
    return () => window.clearTimeout(timer);
  }, [dropped, reducedMotion]);

  // Responsive camera framing so all 5 large 3D app blocks fit cleanly without horizontal clipping
  const cameraTarget: CameraTarget = useMemo(() => {
    if (isMobile) {
      const safeAspect = Math.max(aspect, 0.4);
      const mobileFov = 46;
      const halfTanV = Math.tan(THREE.MathUtils.degToRad(mobileFov / 2));
      const z = Math.max(19.5, 5.2 / (halfTanV * safeAspect));
      return { position: [0, 2.1, z], lookAt: [0, 0.3, 0], fov: mobileFov };
    }
    if (isTablet) {
      return { position: [0, 2.2, 15.2], lookAt: [0, 0.42, 0], fov: 42 };
    }
    return { position: [0, 2.15, 12.1], lookAt: [0, 0.48, 0], fov: 40 };
  }, [isMobile, isTablet, aspect]);

  const getCameraTarget = useCallback(() => cameraTarget, [cameraTarget]);

  // Stable activation callback by block ID so AppCubeBlock never re-renders due to inline closures
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const onActivateRef = useRef(onActivateBlock);
  onActivateRef.current = onActivateBlock;

  const handleActivateById = useCallback((id: ConnectBlockId) => {
    const found = blocksRef.current.find((b) => b.id === id);
    if (found) onActivateRef.current(found);
  }, []);

  // Original exact 5-block lineup spacing and elevation above the daytime ocean wave
  const blockSlots = useMemo(() => {
    const spacing = isMobile ? 1.92 : 2.55;
    const half = (blocks.length - 1) / 2;
    return blocks.map((block, index) => {
      const offset = index - half;
      const x = offset * spacing;
      const z = Math.abs(offset) * 0.14;
      return { block, x, z, delayMs: index * 170 };
    });
  }, [blocks, isMobile]);

  return (
    <>
      <color attach="background" args={['#A6D6F4']} />
      <fog attach="fog" args={['#C4E5F9', 38, 108]} />
      <CameraController getTarget={getCameraTarget} />

      {/* Balanced Natural Daylight Coastal Sky Reflection Map (Zero Sunset Hues) */}
      <Environment resolution={isMobile ? 64 : 128} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.9}
          color="#FFFFFF"
          position={[0, 10, 6]}
          scale={[20, 6, 1]}
          rotation={[Math.PI / 3, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.3}
          color="#D8F0FF"
          position={[0, 4, -12]}
          scale={[22, 8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.15}
          color="#EDF7FF"
          position={[-12, 4, 5]}
          scale={[10, 6, 1]}
          rotation={[0, Math.PI / 3, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.15}
          color="#E4F4FF"
          position={[12, 4, 5]}
          scale={[10, 6, 1]}
          rotation={[0, -Math.PI / 3, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.85}
          color="#1D8BB0"
          position={[0, -5, 2]}
          scale={[22, 12, 1]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </Environment>

      {/* Natural Clear Daytime Illumination Rig (Zero Sunset / Orange Tints) */}
      <ambientLight intensity={0.66} color="#F2F8FF" />
      <hemisphereLight args={['#DCF2FF', '#0D4D78', 0.78]} />

      {/* Main Natural Overhead Daylight Key Light */}
      <directionalLight
        position={[5.0, 10.5, 9.5]}
        intensity={1.72}
        color="#FFFFFF"
        castShadow={!isMobile}
        shadow-mapSize={[1024, 1024]}
      />

      {/* Soft Cool Sky Horizon Rim Light */}
      <directionalLight position={[-3.0, 5.2, -11]} intensity={1.0} color="#D4EEFF" />

      {/* Balanced Soft Daylight Side Fills */}
      <pointLight position={[-9, 4.2, 6]} intensity={0.85} distance={26} color="#EDF7FF" />
      <pointLight position={[9, 4.2, 6]} intensity={0.85} distance={26} color="#E8F5FF" />

      {/* Restrained Ocean Bounce Light From Below */}
      <pointLight position={[0, -1.8, 5]} intensity={0.75} distance={18} color="#4AB5D6" />

      <DaytimeOceanEnvironment reducedMotion={reducedMotion} />

      {/* Original Five Physical Rounded-Bevel Glossy 3D App Blocks Restored */}
      {blockSlots.map(({ block, x, z, delayMs }) => (
        <AppCubeBlock
          key={block.id}
          id={block.id}
          label={block.label}
          positionX={x}
          positionZ={z}
          restRotY={-0.24}
          delayMs={delayMs}
          dropped={dropped}
          reducedMotion={reducedMotion}
          onActivate={handleActivateById}
        />
      ))}

      {/* Single-frame baked ContactShadows on desktop/tablet once the 5 blocks have landed */}
      {!isMobile && shadowsBakedReady && (
        <ContactShadows
          position={[0, -1.24, 0]}
          opacity={0.35}
          scale={22}
          blur={2.2}
          far={4}
          frames={1}
          resolution={256}
          color="#062742"
        />
      )}
    </>
  );
}

export interface ConnectSceneProps {
  blocks: ConnectBlockConfig[];
  dropped: boolean;
  paused?: boolean;
  reducedMotion: boolean;
  onActivateBlock: (block: ConnectBlockConfig) => void;
}

/**
 * Full-bleed 3D clear sunny-day blue ocean scene for Container 07 — CONNECT WITH US.
 */
export function ConnectScene({
  blocks,
  dropped,
  paused = false,
  reducedMotion,
  onActivateBlock,
}: ConnectSceneProps) {
  const isMobileViewport = useIsMobileViewport(768);

  return (
    <Canvas
      shadows={!isMobileViewport}
      frameloop={paused ? 'demand' : 'always'}
      dpr={isMobileViewport ? 1 : [1, 1.5]}
      camera={{ position: [0, 2.15, 12.1], fov: 40, near: 0.2, far: 165 }}
      gl={{
        antialias: !isMobileViewport,
        powerPreference: isMobileViewport ? 'default' : 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.02,
      }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <ConnectSceneContent
        blocks={blocks}
        dropped={dropped}
        reducedMotion={reducedMotion}
        onActivateBlock={onActivateBlock}
      />
    </Canvas>
  );
}
