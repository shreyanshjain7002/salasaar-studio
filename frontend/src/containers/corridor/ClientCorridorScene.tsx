import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { AdaptiveResolution, ShadowsOnChange } from '@/three/SceneQuality';
import type { ClientRow } from '@/lib/data';
import { ROYAL_PALETTE } from '@/containers/studio/studioContent';
import { HotelCorridorArchitecture } from './HotelCorridorArchitecture';
import { ClientWallShowcase } from './ClientWallShowcase';
import {
  computeCorridorCameraBounds,
  CORRIDOR_BAY_ZS,
  CORRIDOR_HEIGHT,
  CORRIDOR_WIDTH,
  type CorridorCameraBounds,
} from './corridorConfig';

/**
 * Pure scroll-controlled architectural camera (Option B).
 * - Maps normalized `scrollProgressRef` (`0` -> `1`) directly across `[bounds.startZ, bounds.endZ]`.
 * - Smoothly damps toward the target Z with zero auto-drift, zero premature stopping,
 *   and zero abrupt looping or teleportation.
 * - Updates the non-interactive progress hairline DOM element directly in `useFrame` (0 React re-renders).
 */
function ScrollCorridorCamera({
  scrollProgressRef,
  bounds,
  reducedMotion,
  followLightRef,
  progressBarRef,
}: {
  scrollProgressRef: React.MutableRefObject<number>;
  bounds: CorridorCameraBounds;
  reducedMotion: boolean;
  followLightRef: React.RefObject<THREE.PointLight>;
  progressBarRef: React.RefObject<HTMLDivElement>;
}) {
  const { camera } = useThree();
  const initialized = useRef(false);
  const stridePhaseRef = useRef(0);

  // Sync responsive FOV without recreating the WebGL context
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    if (!('fov' in persp)) return;
    if (persp.fov !== bounds.fov) {
      persp.fov = bounds.fov;
      persp.updateProjectionMatrix();
    }
  }, [camera, bounds.fov]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const progress = THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1);
    const targetZ = THREE.MathUtils.lerp(bounds.startZ, bounds.endZ, progress);

    if (!initialized.current) {
      camera.position.set(0, 2.05, targetZ);
      camera.lookAt(0, 2.12, targetZ - 12);
      initialized.current = true;
    } else {
      const prevZ = camera.position.z;
      let nextZ = THREE.MathUtils.damp(
        prevZ,
        targetZ,
        reducedMotion ? 16 : 6.0,
        dt,
      );
      if (Math.abs(targetZ - nextZ) < 0.002) {
        nextZ = targetZ;
      }
      const distanceMoved = Math.abs(nextZ - prevZ);
      let strideLift = 0;
      if (!reducedMotion && distanceMoved > 0.0005) {
        stridePhaseRef.current += distanceMoved * 1.25;
        const speedWeight = Math.min(distanceMoved / Math.max(dt * 4, 0.001), 1);
        strideLift = Math.sin(stridePhaseRef.current) * 0.016 * speedWeight;
      }

      const eyeY = THREE.MathUtils.damp(camera.position.y, 2.05 + strideLift, 10, dt);
      camera.position.set(0, eyeY, nextZ);
      camera.lookAt(0, 2.12, nextZ - 12);
    }

    if (followLightRef.current) {
      followLightRef.current.position.set(0, 2.85, camera.position.z - 3.6);
    }

    if (progressBarRef.current) {
      const span = bounds.startZ - bounds.endZ;
      const visualProgress =
        span > 0.001
          ? THREE.MathUtils.clamp((bounds.startZ - camera.position.z) / span, 0, 1)
          : 0;
      progressBarRef.current.style.transform = `scaleX(${visualProgress.toFixed(4)})`;
    }
  });

  return null;
}

export interface ClientCorridorSceneProps {
  clients: ClientRow[];
  scrollProgressRef: React.MutableRefObject<number>;
  viewportWidth: number;
  /** Stops rendering while a panel covers the scene. */
  paused: boolean;
  isLowPerf: boolean;
  reducedMotion: boolean;
  logoUrl?: string | null;
  progressBarRef: React.RefObject<HTMLDivElement>;
  onSelectClient: (clientId: string) => void;
  onReady?: () => void;
}

/**
 * Full-screen 3D Five-Star Luxury Hotel Client Corridor for Container 05.
 * Inherits Container 1's Royal Crimson, Burgundy, Midnight Maroon, Antique Gold & Warm Ivory theme.
 */
export function ClientCorridorScene({
  clients,
  scrollProgressRef,
  viewportWidth,
  paused,
  isLowPerf,
  reducedMotion,
  logoUrl,
  progressBarRef,
  onSelectClient,
  onReady,
}: ClientCorridorSceneProps) {
  const followLightRef = useRef<THREE.PointLight>(null);
  const readyFired = useRef(false);

  const bounds = useMemo(
    () => computeCorridorCameraBounds(viewportWidth),
    [viewportWidth],
  );

  const tenClients = clients.slice(0, 10);
  const leftClients = tenClients.filter((_, i) => i % 2 === 0);
  const rightClients = tenClients.filter((_, i) => i % 2 === 1);

  // Reset pointer cursor safely on unmount
  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  // Safeguard so entrance loader clears promptly
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!readyFired.current) {
        readyFired.current = true;
        onReady?.();
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [onReady]);

  return (
    <Canvas
      frameloop={paused ? 'demand' : 'always'}
      shadows={!isLowPerf}
      dpr={isLowPerf ? [1, 1.25] : [1, 1.5]}
      camera={{ position: [0, 2.05, bounds.startZ], fov: bounds.fov, near: 0.2, far: 80 }}
      gl={{
        antialias: !isLowPerf,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
        powerPreference: 'high-performance',
      }}
      onCreated={() => {
        if (!readyFired.current) {
          readyFired.current = true;
          onReady?.();
        }
      }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <AdaptiveResolution />
      <ShadowsOnChange />
      <color attach="background" args={[ROYAL_PALETTE.midnightMaroon]} />
      <fog attach="fog" args={[ROYAL_PALETTE.midnightMaroon, 26, 64]} />

      {/* Offline Royal Architectural Environment Reflections (Zero External HDRI Fetches) */}
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.5}
          color="#FFE7B3"
          position={[0, 6, -10]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[6, 40, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          color="#F3CD75"
          position={[-6, 2.5, -14]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[36, 3, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          color="#F3CD75"
          position={[6, 2.5, -14]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[36, 3, 1]}
        />
      </Environment>

      {/* Container 1 Master Lighting Palette */}
      <ambientLight intensity={0.58} color="#FFDDC2" />
      <hemisphereLight args={['#F8D99B', '#3E0A12', 0.65]} />
      <directionalLight
        position={[2.5, 8.5, 6]}
        intensity={1.15}
        color="#FFE8BD"
        castShadow={!isLowPerf}
        shadow-mapSize={[1024, 1024]}
      />

      {/* Camera-Following Warm Gallery Accent Light for Rich Specular Gold Highlights */}
      <pointLight
        ref={followLightRef}
        position={[0, 2.85, bounds.startZ - 3.6]}
        intensity={1.65}
        distance={13}
        decay={1.7}
        color="#FFE5AE"
      />

      <ScrollCorridorCamera
        scrollProgressRef={scrollProgressRef}
        bounds={bounds}
        reducedMotion={reducedMotion}
        followLightRef={followLightRef}
        progressBarRef={progressBarRef}
      />

      <HotelCorridorArchitecture
        bayZs={CORRIDOR_BAY_ZS}
        corridorWidth={CORRIDOR_WIDTH}
        ceilingHeight={CORRIDOR_HEIGHT}
        reducedMotion={reducedMotion}
        logoUrl={logoUrl}
      />

      {/* Left Wall: 5 Integrated Client Showcases (Clients 1, 3, 5, 7, 9) */}
      {leftClients.map((client, i) => (
        <ClientWallShowcase
          key={client.id}
          client={client}
          side="left"
          z={CORRIDOR_BAY_ZS[i]}
          wallHalfWidth={CORRIDOR_WIDTH / 2}
          reducedMotion={reducedMotion}
          onSelect={onSelectClient}
        />
      ))}

      {/* Right Wall: 5 Integrated Client Showcases (Clients 2, 4, 6, 8, 10) */}
      {rightClients.map((client, i) => (
        <ClientWallShowcase
          key={client.id}
          client={client}
          side="right"
          z={CORRIDOR_BAY_ZS[i]}
          wallHalfWidth={CORRIDOR_WIDTH / 2}
          reducedMotion={reducedMotion}
          onSelect={onSelectClient}
        />
      ))}
    </Canvas>
  );
}
