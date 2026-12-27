import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { PROCESS_ISLANDS, type ProcessIslandSpec } from './processContent';
import { EarthSpaceBackdrop, StaticDeepSpaceStarfield } from './EarthSpaceBackdrop';
import { StationaryCentralMoon } from './CentralMoon3D';
import { FloatingWorkflowIsland } from './WorkflowIslands3D';
import { useIsMobileViewport } from '@/utils/mobilePerf';

export interface EcosystemInteractionRefs {
  targetRotY: number;
  targetPitchOffset: number;
  isDragging: boolean;
  lastInteractionTime: number;
  dragExceededThreshold: boolean;
}

interface EcosystemRigProps {
  islands: readonly ProcessIslandSpec[];
  paused: boolean;
  reducedMotion: boolean;
  interactionRef: React.MutableRefObject<EcosystemInteractionRefs>;
  dragClickGuardRef: React.MutableRefObject<boolean>;
  onSelectIsland: (index: number) => void;
}

const ORBIT_RADIUS = 8.4;
const ECOSYSTEM_SCALE = 1.12;
const ECOSYSTEM_ELEVATION_Y = 1.35;
const AUTO_ROTATE_SPEED = 0.11; // Slow, smooth, continuous orbital rotation (rad/sec)
const IDLE_RESUME_DELAY_MS = 1600;
const LOOK_AT_Y = 0.35;

function WorkflowEcosystemRig({
  islands,
  paused,
  reducedMotion,
  interactionRef,
  dragClickGuardRef,
  onSelectIsland,
}: EcosystemRigProps) {
  const { camera, size } = useThree();
  const ecosystemRef = useRef<THREE.Group>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const entranceProgressRef = useRef(reducedMotion ? 1 : 0);
  const currentRotYRef = useRef(interactionRef.current.targetRotY);
  const currentPitchOffsetRef = useRef(0);
  const lookAtVec = useRef(new THREE.Vector3(0, LOOK_AT_Y, 0));

  const isMobile = size.width < 640;
  const aspect = size.width / Math.max(size.height, 1);

  // ~40% closer fixed camera framing + 1.12x ecosystem scale so all five islands,
  // central hub, golden bridges, and large Earth globe dominate the viewport without clipping.
  // Responsive aspect compensation ensures narrow 4:3 tablets and portrait mobiles stay unclipped.
  const aspectCompensation =
    aspect < 1.52 ? Math.min(2.75, 1.52 / Math.max(aspect, 0.4)) : 1;
  const fixedCamY = 10.6 * (1 + (aspectCompensation - 1) * 0.72);
  const fixedCamZ = 21.6 * aspectCompensation;

  // Constant orbital radius & base elevation angle so camera distance NEVER changes (no zoom)
  const relY = fixedCamY - LOOK_AT_Y;
  const fixedRadius = Math.hypot(relY, fixedCamZ);
  const basePitchAngle = Math.atan2(relY, fixedCamZ);

  // Clean up cursor on unmount
  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const inter = interactionRef.current;

    // 1. Smooth cinematic entrance pull-back into the fixed final framing
    if (entranceProgressRef.current < 1) {
      entranceProgressRef.current = Math.min(1, entranceProgressRef.current + dt * 0.72);
    }
    const easeOut = 1 - Math.pow(1 - entranceProgressRef.current, 3);

    // 2. Keep camera at its fixed distance (zoom completely disabled),
    //    allowing only subtle constant-radius vertical viewing-angle adjustment
    const damp = 1 - Math.exp(-dt * 6.2);
    currentPitchOffsetRef.current +=
      (inter.targetPitchOffset - currentPitchOffsetRef.current) * damp;

    const pitch = THREE.MathUtils.clamp(
      basePitchAngle + currentPitchOffsetRef.current,
      basePitchAngle - 0.08,
      basePitchAngle + 0.08,
    );
    const activeRadius = THREE.MathUtils.lerp(fixedRadius * 0.84, fixedRadius, easeOut);
    const camY = LOOK_AT_Y + Math.sin(pitch) * activeRadius;
    const camZ = Math.cos(pitch) * activeRadius;

    camera.position.set(0, camY, camZ);
    camera.lookAt(lookAtVec.current);

    // 3. Coordinated Automatic + Manual Orbital Rotation around the Stationary Central Hub
    //    (Earth and deep-space starfield remain completely static outside ecosystemRef)
    const now = performance.now();
    const idleLongEnough = now - inter.lastInteractionTime > IDLE_RESUME_DELAY_MS;

    if (
      !paused &&
      !reducedMotion &&
      !inter.isDragging &&
      idleLongEnough &&
      entranceProgressRef.current > 0.65
    ) {
      inter.targetRotY += AUTO_ROTATE_SPEED * dt;
    }

    currentRotYRef.current += (inter.targetRotY - currentRotYRef.current) * damp;

    if (ecosystemRef.current) {
      ecosystemRef.current.rotation.y = currentRotYRef.current;
    }
  });

  const islandAngles = useMemo(
    () => islands.map((_, i) => (i / Math.max(islands.length, 1)) * Math.PI * 2),
    [islands],
  );

  return (
    <>
      {/* Offline Royal Crimson & Antique Gold Studio Reflections for Metallic Gold & Crimson Surfaces */}
      <Environment resolution={isMobile ? 64 : 128} frames={1}>
        <Lightformer
          form="ring"
          intensity={2.6}
          color="#FFE8B5"
          position={[0, 14, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={18}
        />
        <Lightformer
          form="rect"
          intensity={1.9}
          color="#F3CD75"
          position={[14, 7, 14]}
          scale={[10, 5, 1]}
          rotation={[0, -Math.PI / 4, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#D4A63D"
          position={[-14, 7, 12]}
          scale={[10, 5, 1]}
          rotation={[0, Math.PI / 4, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.95}
          color="#710F1B"
          position={[0, -6, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[24, 24, 1]}
        />
      </Environment>

      {/* Luxury Royal Crimson & Antique Gold Architectural Lighting Rig */}
      <ambientLight intensity={0.62} color="#FFE7CC" />
      <hemisphereLight args={['#F8D99B', '#180609', 0.7]} />
      <directionalLight
        position={[11, 22, 16]}
        intensity={1.82}
        color="#FFF2D6"
        castShadow={!isMobile}
        shadow-mapSize={[1024, 1024]}
      />
      <pointLight position={[-14, 10, -12]} intensity={1.35} distance={45} color="#9E1622" />
      <pointLight position={[14, 9, 14]} intensity={1.3} distance={45} color="#F3CD75" />

      {/* COMPLETELY STATIC UPPER-SKY STARFIELD — NEVER ROTATES */}
      <StaticDeepSpaceStarfield isCompact={isMobile} />

      {/* PROMINENT FLOATING-ISLAND ECOSYSTEM SUSPENDED IN FRONT OF STATIC EARTH */}
      <group position={[0, ECOSYSTEM_ELEVATION_Y, 0]} scale={ECOSYSTEM_SCALE}>
        {/* STATIONARY CENTRAL 3D MOON WITH EMBOSSED BORDERLESS SALASAR LOGO — NEVER ROTATES */}
        <StationaryCentralMoon isCompact={isMobile} />

        {/* ROTATING CIRCULAR ECOSYSTEM: FIVE INDEPENDENT FLOATING ISLANDS ORBIT AROUND THE MOON */}
        <group ref={ecosystemRef}>
          {islands.map((spec, idx) => {
            const angle = islandAngles[idx];
            return (
              <FloatingWorkflowIsland
                key={spec.id}
                spec={spec}
                index={idx}
                angle={angle}
                orbitRadius={ORBIT_RADIUS}
                isHovered={hoveredId === spec.id}
                isDragActiveRef={dragClickGuardRef}
                onHover={setHoveredId}
                onSelect={onSelectIsland}
              />
            );
          })}
        </group>
      </group>
    </>
  );
}

interface WorkflowEcosystemSceneProps {
  paused: boolean;
  reducedMotion: boolean;
  onSelectIsland: (index: number) => void;
}

/**
 * Full-screen interactive 3D Floating Workflow Islands canvas suspended in front of
 * a large static photographic Earth (India at night, no blue halo) & deep-black starfield:
 * - Fixed camera distance — ALL zoom (wheel, dolly, pinch-to-zoom) is strictly disabled
 * - Automatic slow orbital rotation around the stationary central SALASAR Studio hub
 * - Smooth click-and-drag (mouse & single-finger touch) ecosystem rotation
 * - Automatic pause during drag & panel inspection, smooth resume after idle
 */
export function WorkflowEcosystemScene({
  paused,
  reducedMotion,
  onSelectIsland,
}: WorkflowEcosystemSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const isMobileViewport = useIsMobileViewport(768);
  const interactionRef = useRef<EcosystemInteractionRefs>({
    targetRotY: -0.24,
    targetPitchOffset: 0,
    isDragging: false,
    lastInteractionTime: 0,
    dragExceededThreshold: false,
  });
  const dragClickGuardRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointersRef = useRef<Set<number>>(new Set());
  const lastPointerRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(
    null,
  );
  const [draggingCursor, setDraggingCursor] = useState(false);

  // Explicitly block wheel zoom, trackpad pinch-zoom, and Safari gesture zoom on the 3D viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const blockZoom = (e: Event) => {
      e.preventDefault();
    };

    el.addEventListener('wheel', blockZoom, { passive: false });
    el.addEventListener('gesturestart', blockZoom, { passive: false });
    el.addEventListener('gesturechange', blockZoom, { passive: false });
    return () => {
      el.removeEventListener('wheel', blockZoom);
      el.removeEventListener('gesturestart', blockZoom);
      el.removeEventListener('gesturechange', blockZoom);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (paused) return;
    activePointersRef.current.add(e.pointerId);

    // Disable pinch-to-zoom: if more than one touch pointer is active, cancel drag cleanly
    if (activePointersRef.current.size > 1) {
      interactionRef.current.isDragging = false;
      activePointerIdRef.current = null;
      lastPointerRef.current = null;
      setDraggingCursor(false);
      return;
    }

    activePointerIdRef.current = e.pointerId;
    lastPointerRef.current = {
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
    };
    interactionRef.current.isDragging = true;
    interactionRef.current.dragExceededThreshold = false;
    dragClickGuardRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      paused ||
      !interactionRef.current.isDragging ||
      !lastPointerRef.current ||
      activePointerIdRef.current !== e.pointerId ||
      activePointersRef.current.size > 1
    ) {
      return;
    }

    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    const totalDist = Math.hypot(
      e.clientX - lastPointerRef.current.startX,
      e.clientY - lastPointerRef.current.startY,
    );

    if (totalDist > 6) {
      interactionRef.current.dragExceededThreshold = true;
      dragClickGuardRef.current = true;
      if (!draggingCursor) setDraggingCursor(true);
    }

    // Horizontal drag rotates the complete 5-island ecosystem smoothly around the central hub
    interactionRef.current.targetRotY += dx * 0.0064;
    // Controlled vertical viewing-angle adjustment on a strictly constant camera radius (no zoom)
    interactionRef.current.targetPitchOffset = THREE.MathUtils.clamp(
      interactionRef.current.targetPitchOffset + dy * 0.0008,
      -0.08,
      0.08,
    );
    interactionRef.current.lastInteractionTime = performance.now();

    lastPointerRef.current.x = e.clientX;
    lastPointerRef.current.y = e.clientY;
  };

  const endDrag = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (e) {
      activePointersRef.current.delete(e.pointerId);
      if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) {
        return;
      }
    } else {
      activePointersRef.current.clear();
    }

    activePointerIdRef.current = null;
    if (!interactionRef.current.isDragging) return;
    interactionRef.current.isDragging = false;
    interactionRef.current.lastInteractionTime = performance.now();
    lastPointerRef.current = null;
    setDraggingCursor(false);

    // Clear click-guard right after pointer-up so subsequent direct clicks register cleanly
    window.setTimeout(() => {
      dragClickGuardRef.current = false;
    }, 60);
  };

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 w-full h-full touch-none select-none bg-[#020308] ${
        draggingCursor ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => endDrag()}
    >
      {/* Completely Static High-Resolution Local Earth Image Behind Transparent 3D Scene */}
      <EarthSpaceBackdrop />

      <Canvas
        shadows={!isMobileViewport}
        frameloop={paused ? 'demand' : 'always'}
        dpr={isMobileViewport ? 1 : [1, 1.5]}
        camera={{ position: [0, 8.9, 18.1], fov: 42, near: 0.25, far: 320 }}
        gl={{
          alpha: true,
          antialias: !isMobileViewport,
          powerPreference: isMobileViewport ? 'default' : 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        style={{ position: 'relative', zIndex: 1, width: '100%', height: '100%', display: 'block' }}
      >
        <WorkflowEcosystemRig
          islands={PROCESS_ISLANDS}
          paused={paused}
          reducedMotion={reducedMotion}
          interactionRef={interactionRef}
          dragClickGuardRef={dragClickGuardRef}
          onSelectIsland={onSelectIsland}
        />
      </Canvas>
    </div>
  );
}
