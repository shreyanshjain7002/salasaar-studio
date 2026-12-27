import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { AdaptiveResolution, LOW_POWER_DEVICE, ShadowsOnChange } from '@/three/SceneQuality';
import { CameraController, type CameraTarget } from '@/three/CameraController';
import { FarShore } from '@/three/HarbourBackdrop';
import { DuskOceanEnvironment } from './connect/DuskOceanEnvironment';
import { AppCubeBlock } from './connect/AppCubeBlock';
import type { ConnectBlockConfig, ConnectBlockId } from './connect/connectConfig';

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
      return { position: [0, 2.25, 20.6], lookAt: [0, 0.35, 0], fov: 44 };
    }
    if (isTablet) {
      return { position: [0, 2.2, 15.2], lookAt: [0, 0.42, 0], fov: 42 };
    }
    return { position: [0, 2.15, 12.1], lookAt: [0, 0.48, 0], fov: 40 };
  }, [isMobile, isTablet]);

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

  // Original exact 5-block lineup spacing and elevation above the water
  const blockSlots = useMemo(() => {
    const spacing = isMobile ? 2.28 : 2.55;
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
      <color attach="background" args={['#5E141B']} />
      <fog attach="fog" args={['#A83C22', 45, 120]} />
      <CameraController getTarget={getCameraTarget} />

      {/* Dusk reflections */}
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.2}
          color="#FFE2B4"
          position={[0, 10, 6]}
          scale={[20, 6, 1]}
          rotation={[Math.PI / 3, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.3}
          color="#FF8A45"
          position={[0, 4, -12]}
          scale={[22, 8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.15}
          color="#FFC58A"
          position={[-12, 4, 5]}
          scale={[10, 6, 1]}
          rotation={[0, Math.PI / 3, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.15}
          color="#E8606A"
          position={[12, 4, 5]}
          scale={[10, 6, 1]}
          rotation={[0, -Math.PI / 3, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.85}
          color="#4A0D16"
          position={[0, -5, 2]}
          scale={[22, 12, 1]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </Environment>

      {/* Dusk lighting */}
      <ambientLight intensity={0.5} color="#FFE3D0" />
      <hemisphereLight args={['#F0A080', '#2A0810', 0.7]} />

      {/* Key light */}
      <directionalLight
        position={[5.0, 10.5, 9.5]}
        intensity={1.9}
        color="#FFE8C8"
        castShadow
        shadow-mapSize={[1024, 1024]}
      />

      {/* Sunset rim from the horizon */}
      <directionalLight position={[-3.0, 5.2, -11]} intensity={2} color="#FF7A3C" />

      {/* Side fills */}
      <pointLight position={[-9, 4.2, 6]} intensity={0.85} distance={26} color="#FFC58A" />
      <pointLight position={[9, 4.2, 6]} intensity={0.85} distance={26} color="#FFB080" />

      {/* Bounce from the water */}
      <pointLight position={[0, -1.8, 5]} intensity={0.75} distance={18} color="#FF8A4A" />

      <DuskOceanEnvironment reducedMotion={reducedMotion} />
      <FarShore y={-1.6} z={-80} width={150} />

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

      {/* Single-frame baked ContactShadows once the 5 blocks have landed (0 per-frame GPU cost) */}
      {shadowsBakedReady && (
        <ContactShadows
          position={[0, -1.24, 0]}
          opacity={0.35}
          scale={22}
          blur={2.2}
          far={4}
          frames={1}
          resolution={256}
          color="#080204"
        />
      )}
    </>
  );
}

export interface ConnectSceneProps {
  blocks: ConnectBlockConfig[];
  dropped: boolean;
  /** Stops rendering while a dialog covers the scene. */
  paused?: boolean;
  reducedMotion: boolean;
  onActivateBlock: (block: ConnectBlockConfig) => void;
}

/**
 * Full-bleed dusk harbour scene for Container 07 — CONNECT WITH US.
 */
export function ConnectScene({
  blocks,
  dropped,
  paused = false,
  reducedMotion,
  onActivateBlock,
}: ConnectSceneProps) {
  return (
    <Canvas
      frameloop={paused ? 'demand' : 'always'}
      shadows={!LOW_POWER_DEVICE}
      dpr={[1, 1.5]}
      camera={{ position: [0, 2.15, 12.1], fov: 40, near: 0.2, far: 165 }}
      gl={{
        antialias: !LOW_POWER_DEVICE,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.02,
      }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <AdaptiveResolution />
      <ShadowsOnChange trigger={String(dropped)} seconds={3} />
      <ConnectSceneContent
        blocks={blocks}
        dropped={dropped}
        reducedMotion={reducedMotion}
        onActivateBlock={onActivateBlock}
      />
    </Canvas>
  );
}
