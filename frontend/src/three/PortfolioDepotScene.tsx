import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Html, Text } from '@react-three/drei';
import * as THREE from 'three';
import {
  DEFAULT_PORTFOLIO_HEADING_COLOR,
  useMainPageAppearance,
} from '@/lib/data';
import { CONTAINERS, type ContainerId, useStudio } from '@/state/studioState';
import { CameraController, type CameraTarget } from '@/three/CameraController';
import {
  CONTAINER_DIMS,
  ShippingContainerMesh,
  StudioLighting,
  type AjarDoorSide,
  type CargoVariant,
} from '@/three/materials';
import { Baked } from '@/three/Baked';
import { getGlowTexture } from '@/three/glowTexture';
import { HarbourBackdrop } from '@/three/HarbourBackdrop';
import { PortEnvironment } from '@/three/PortEnvironment';
import { LOW_POWER_DEVICE } from '@/three/SceneQuality';

interface SlotLayout {
  id: ContainerId;
  pos: [number, number, number];
  rotY: number;
  cargoVariant: CargoVariant;
  ajarDoor?: AjarDoorSide;
}

const CONTAINER_W = CONTAINER_DIMS[0]; // 3.38
const CONTAINER_H = CONTAINER_DIMS[1]; // 2.54
const HALF_W = CONTAINER_W / 2; // 1.69
const HALF_H = CONTAINER_H / 2; // 1.27
const RISER_H = 0.2; // Structural ISO twist-lock bolsters between Tier 1 and Tier 2
const TIER_1_Y = HALF_H; // 1.27 — rests flush on y = 0 concrete dock
const TIER_2_Y = CONTAINER_H + RISER_H + HALF_H; // 4.01 — rests flush atop y = 2.74 bolsters
const AJAR_LEFT_ANGLE = -1.36; // ~78° open left door on Container 01 at rest
const AJAR_RIGHT_ANGLE = 1.36; // ~78° open right door on Containers 03 & 07 at rest

/**
 * Cohesive three-quarter 4 + 3 container terminal stack.
 * Container 01 rests with its left door open; Containers 03 & 07 rest with their right doors open.
 */
const DEPOT_LAYOUT: SlotLayout[] = [
  { id: 'studio', pos: [-6.84, TIER_1_Y, 0.26], rotY: 0.23, cargoVariant: 'studio', ajarDoor: 'left' },
  { id: 'services', pos: [-2.28, TIER_1_Y, 0.08], rotY: 0.195, cargoVariant: 'packages' },
  { id: 'work', pos: [2.28, TIER_1_Y, -0.08], rotY: 0.16, cargoVariant: 'minimal', ajarDoor: 'right' },
  { id: 'workflow', pos: [6.84, TIER_1_Y, -0.24], rotY: 0.12, cargoVariant: 'minimal' },
  { id: 'journey', pos: [-4.56, TIER_2_Y, 0.17], rotY: 0.21, cargoVariant: 'packages' },
  { id: 'inside', pos: [0.0, TIER_2_Y, 0.0], rotY: 0.175, cargoVariant: 'minimal' },
  { id: 'connect', pos: [4.56, TIER_2_Y, -0.16], rotY: 0.14, cargoVariant: 'minimal', ajarDoor: 'right' },
];

const TIER_2_SLOTS = DEPOT_LAYOUT.slice(4);

const CENTER_DISPLAY_POS = new THREE.Vector3(0, 2.56, 4.35);
const RAIL_Y = 8.95;
const PARK_GRIP_Y = 7.35;
const CLEAR_TRAVEL_Y = 6.25;
const GANTRY_HALF_SPAN = 10.55;
/** Crane choreography speed. 1 = original (~2.7s from click to reveal). */
const CRANE_SPEED = 1.9;
const LIVE = { live: true };
/** A closed container's right door cracks open under the pointer. */
const PEEK_ANGLE = 0.62;
const INTRO_SECONDS = 2.6;
const DROP_SECONDS = 0.95;
const DROP_HEIGHT = 11;
/** Bottom row lands first, then the top row. */
const INTRO_ORDER: ContainerId[] = ['services', 'work', 'studio', 'workflow', 'inside', 'journey', 'connect'];
const DISPLAY_FONT = '/fonts/RozhaOne-Regular.woff';

function easeInOutQuint(t: number): number {
  const c = Math.min(Math.max(t, 0), 1);
  return c < 0.5 ? 16 * c * c * c * c * c : 1 - Math.pow(-2 * c + 2, 5) / 2;
}

function easeOutCubic(t: number): number {
  const c = Math.min(Math.max(t, 0), 1);
  return 1 - Math.pow(1 - c, 3);
}

type CraneStep =
  | 'idle'
  | 'retracting_empty'
  | 'closing_doors'
  | 'returning_traverse'
  | 'returning_lower'
  | 'releasing'
  | 'moving_to_target'
  | 'lowering'
  | 'gripping'
  | 'lifting'
  | 'centering'
  | 'opening'
  | 'open';

interface DepotStageProps {
  active: ContainerId | null;
  reducedMotion: boolean;
  headingColor: string;
  /** False when the studio has published its own backdrop photo. */
  showHarbour: boolean;
  onRevealed: (id: ContainerId | null) => void;
  onIdle: () => void;
  onSelect: (id: ContainerId) => void;
}

/**
 * GPU-composited native HTML backdrop layer sitting strictly BEHIND the transparent 3D WebGL
 * canvas (`gl={{ alpha: true }}`):
 * - Eliminates multi-second WebGL 4K–8K texture upload/mipmap freezes and per-frame transform lag.
 * - Pre-decodes incoming background images off the render path (`img.decode()`) before smoothly
 *   crossfading so switching/updating backgrounds never drops 3D frames or flashes blank.
 * - Covers 100vw × 100vh/100svh seamlessly with `object-cover` (or `object-contain` when chosen)
 *   without stretching, distortion, mouse-lag jitter, or uncovered side strips.
 * - Defaults to the CSS dusk sky (`.yard-sky`) on the parent wrapper when no custom background is published.
 */
const MainPageBackdropLayer = memo(function MainPageBackdropLayer({
  imageUrl,
  fit,
}: {
  imageUrl: string | null;
  fit: 'cover' | 'contain';
}) {
  const [displayedUrl, setDisplayedUrl] = useState<string | null>(imageUrl);
  const [visible, setVisible] = useState<boolean>(Boolean(imageUrl));

  useEffect(() => {
    if (!imageUrl) {
      setVisible(false);
      setDisplayedUrl(null);
      return;
    }

    let cancelled = false;
    const preloader = new Image();
    preloader.decoding = 'async';
    preloader.src = imageUrl;

    const commit = () => {
      if (cancelled) return;
      setDisplayedUrl(imageUrl);
      setVisible(true);
    };

    if (typeof preloader.decode === 'function') {
      preloader.decode().then(commit).catch(() => {
        if (cancelled) return;
        // Fallback for browsers where decode() rejects before load completes
        preloader.onload = commit;
        preloader.onerror = () => {
          if (!cancelled) {
            setVisible(false);
            setDisplayedUrl(null);
          }
        };
      });
    } else {
      preloader.onload = commit;
      preloader.onerror = () => {
        if (!cancelled) {
          setVisible(false);
          setDisplayedUrl(null);
        }
      };
    }

    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  if (!displayedUrl) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-0 w-full h-full overflow-hidden"
    >
      <img
        src={displayedUrl}
        alt=""
        decoding="async"
        loading="eager"
        draggable={false}
        onError={() => {
          setVisible(false);
          setDisplayedUrl(null);
        }}
        className={`w-full h-full object-center transition-opacity duration-200 ease-out will-change-[opacity] ${
          fit === 'contain' ? 'object-contain' : 'object-cover'
        } ${visible ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
});

function deriveHeadingPalette(hexColor: string) {
  const normalized = /^#[0-9A-Fa-f]{6}$/.test(hexColor)
    ? hexColor.toUpperCase()
    : DEFAULT_PORTFOLIO_HEADING_COLOR;

  // Preserve exact pixel-identical original champagne-gold palette when default is active
  if (normalized === DEFAULT_PORTFOLIO_HEADING_COLOR) {
    return {
      front: '#FFE2A0',
      emissive: '#FFB347',
      emissiveIntensity: 0.85,
      mid: '#B88E3D',
      shadow: '#5C4318',
      outline: '#422F0F',
      frontOutline: '#9C752C',
    };
  }

  const base = new THREE.Color(normalized);
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);

  const mid = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.04), Math.max(0.06, hsl.l * 0.72));
  const shadow = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.05), Math.max(0.03, hsl.l * 0.36));
  const outline = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.05), Math.max(0.02, hsl.l * 0.24));
  const frontOutline = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.02), Math.max(0.04, hsl.l * 0.56));

  return {
    front: `#${base.getHexString()}`,
    emissive: `#${base.getHexString()}`,
    emissiveIntensity: hsl.l < 0.25 ? 0.28 : 0.16,
    mid: `#${mid.getHexString()}`,
    shadow: `#${shadow.getHexString()}`,
    outline: `#${outline.getHexString()}`,
    frontOutline: `#${frontOutline.getHexString()}`,
  };
}

/**
 * Dimensional 3D PORTFOLIO monument framed behind the upper containers
 * with admin-controlled full-spectrum heading colour and derived relief layers.
 */
const ArchitecturalPortfolioText = memo(function ArchitecturalPortfolioText({
  fontSize,
  posY,
  headingColor,
}: {
  fontSize: number;
  posY: number;
  headingColor: string;
}) {
  const palette = useMemo(() => deriveHeadingPalette(headingColor), [headingColor]);

  return (
    <group position={[0, posY, -4.65]}>
      {/* Deep shadow relief */}
      <Text
        font={DISPLAY_FONT}
        position={[0.045, -0.035, -0.11]}
        fontSize={fontSize}
        letterSpacing={0.1}
        anchorX="center"
        anchorY="middle"
        color={palette.shadow}
        outlineWidth={0.014}
        outlineColor={palette.outline}
      >
        PORTFOLIO
      </Text>
      {/* Mid extrusion */}
      <Text
        font={DISPLAY_FONT}
        position={[0.022, -0.018, -0.055]}
        fontSize={fontSize}
        letterSpacing={0.1}
        anchorX="center"
        anchorY="middle"
        color={palette.mid}
      >
        PORTFOLIO
      </Text>
      {/* Luminous front face */}
      <Text
        font={DISPLAY_FONT}
        position={[0, 0, 0]}
        fontSize={fontSize}
        letterSpacing={0.1}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.01}
        outlineColor={palette.frontOutline}
      >
        PORTFOLIO
        <meshStandardMaterial
          color={palette.front}
          emissive={palette.emissive}
          emissiveIntensity={palette.emissiveIntensity}
          metalness={0.42}
          roughness={0.28}
        />
      </Text>

    </group>
  );
});

type GroupRefMap = React.MutableRefObject<Record<string, THREE.Group | null>>;

/** One clickable container. Owns its hover label so the rest of the yard never re-renders. */
const ContainerSlot = memo(function ContainerSlot({
  slot,
  selected,
  groupRefs,
  leftDoorRefs,
  rightDoorRefs,
  onHover,
  onSelect,
}: {
  slot: SlotLayout;
  selected: boolean;
  groupRefs: GroupRefMap;
  leftDoorRefs: GroupRefMap;
  rightDoorRefs: GroupRefMap;
  onHover: (id: ContainerId, over: boolean) => void;
  onSelect: (id: ContainerId) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const meta = CONTAINERS.find((c) => c.id === slot.id)!;
  const setLeftDoor = useCallback(
    (el: THREE.Group | null) => {
      leftDoorRefs.current[slot.id] = el;
    },
    [leftDoorRefs, slot.id],
  );
  const setRightDoor = useCallback(
    (el: THREE.Group | null) => {
      rightDoorRefs.current[slot.id] = el;
    },
    [rightDoorRefs, slot.id],
  );

  return (
    <group
      ref={(el) => {
        groupRefs.current[slot.id] = el;
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(slot.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        onHover(slot.id, true);
      }}
      onPointerOut={() => {
        setHovered(false);
        onHover(slot.id, false);
      }}
    >
      <ShippingContainerMesh
        color={meta.color}
        indexLabel={meta.index}
        title={meta.label}
        shortTitle={meta.shortLabel}
        cargoVariant={slot.cargoVariant}
        ajarDoor={slot.ajarDoor}
        leftDoorRef={setLeftDoor}
        rightDoorRef={setRightDoor}
      />
      {hovered && !selected && (
        <Html center position={[0, 1.66, 0.4]} distanceFactor={14}>
          <div className="pointer-events-none whitespace-nowrap rounded-sm bg-[#F3CD75] px-3 py-1 text-sm font-semibold text-[#180609] shadow-xl">
            Open {meta.label}
          </div>
        </Html>
      )}
    </group>
  );
});

function DepotStage({
  active,
  reducedMotion,
  headingColor,
  showHarbour,
  onRevealed,
  onIdle,
  onSelect,
}: DepotStageProps) {
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const isMobile = size.width < 640;
  const isTablet = size.width >= 640 && size.width < 1024;
  const layoutScale = isMobile ? 0.56 : isTablet ? 0.8 : 1;
  const centerScale = isMobile ? 0.94 : isTablet ? 1.1 : 1.22;

  // Hover lives in a ref (label state is local to each slot) so hovering never re-renders the yard.
  const hoveredIdRef = useRef<ContainerId | null>(null);
  const handleHover = useCallback(
    (id: ContainerId, over: boolean) => {
      if (over) hoveredIdRef.current = id;
      else if (hoveredIdRef.current === id) hoveredIdRef.current = null;
      document.body.style.cursor = hoveredIdRef.current ? 'pointer' : 'auto';
      invalidate();
    },
    [invalidate],
  );

  const containerRefs = useRef<Record<string, THREE.Group | null>>({});
  const leftDoorRefs = useRef<Record<string, THREE.Group | null>>({});
  const rightDoorRefs = useRef<Record<string, THREE.Group | null>>({});

  const bridgeRef = useRef<THREE.Group>(null);
  const carriageRef = useRef<THREE.Group>(null);
  const mastRef = useRef<THREE.Mesh>(null);
  const cableRefs = useRef<(THREE.Mesh | null)[]>([]);
  const gripHeadRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const lockLedRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);

  // The canvas renders on demand: wake it for state changes; useFrame keeps it awake while moving.
  const warmupFrames = useRef(0);
  useEffect(() => {
    warmupFrames.current = 0;
    invalidate();
  }, [active, layoutScale, headingColor, invalidate]);

  const pointerRef = useRef({ x: 0, y: 0 });
  const signGlowRef = useRef<THREE.MeshBasicMaterial>(null);
  const doorLightRefs = useRef<Record<string, THREE.Mesh | null>>({});
  const glowTexture = getGlowTexture();
  // Once stacked, the yard keeps breathing at ~30fps, but only where the opening ran smoothly
  const frameTimeRef = useRef(1 / 60);
  const breathTimerRef = useRef(0);
  const breathRef = useRef(0);
  useEffect(() => () => window.clearTimeout(breathTimerRef.current), []);
  const introRef = useRef(reducedMotion ? INTRO_SECONDS : 0);
  const desiredRef = useRef<ContainerId | null>(active);
  desiredRef.current = active;

  const slotMap = useMemo(() => {
    const m = new Map<ContainerId, SlotLayout>();
    DEPOT_LAYOUT.forEach((s) => m.set(s.id, s));
    return m;
  }, []);

  const anim = useRef({
    step: 'idle' as CraneStep,
    t: 0,
    heldId: null as ContainerId | null,
    lockedTargetId: null as ContainerId | null,
    craneX: 0,
    craneZ: 0.1,
    gripY: PARK_GRIP_Y,
    spreaderScale: 1,
    spreaderRotY: 0,
    armOpen: 1,
    doorOpen: 0,
    fromPos: new THREE.Vector3(),
    fromRotY: 0,
    fromScale: 1,
    fromGripY: PARK_GRIP_Y,
    fromArmOpen: 1,
    fromDoorOpen: 0,
    releaseStartLeftRot: 0,
    releaseStartRightRot: 0,
    prevCraneX: 0,
    prevCraneZ: 0.1,
    swayZ: 0,
    swayVelZ: 0,
    swayX: 0,
    swayVelX: 0,
    revealedSent: false,
  });

  // Initialize crane, spreader, container positions & resting ajar doors synchronously before first paint
  // (never passed as inline JSX props so hover re-renders never snap lifted containers or crane back to rest)
  useLayoutEffect(() => {
    const a = anim.current;
    if (bridgeRef.current) bridgeRef.current.position.set(0, RAIL_Y, a.craneZ);
    if (carriageRef.current) carriageRef.current.position.set(a.craneX, RAIL_Y + 0.36, a.craneZ);
    if (mastRef.current) mastRef.current.position.set(a.craneX, 8.2, a.craneZ);
    cableRefs.current.forEach((cMesh) => {
      if (cMesh) cMesh.position.set(a.craneX, 8.2, a.craneZ);
    });
    if (gripHeadRef.current) gripHeadRef.current.position.set(a.craneX, a.gripY, a.craneZ);
    if (leftArmRef.current) leftArmRef.current.position.set(-(HALF_W + 0.36), 0.02, 0);
    if (rightArmRef.current) rightArmRef.current.position.set(HALF_W + 0.36, 0.02, 0);

    DEPOT_LAYOUT.forEach((slot) => {
      if (slot.id === a.heldId) return;
      const grp = containerRefs.current[slot.id];
      if (grp) {
        grp.position.set(
          slot.pos[0] * layoutScale,
          slot.pos[1] * layoutScale,
          slot.pos[2] * layoutScale,
        );
        grp.rotation.set(0, slot.rotY, 0);
        grp.scale.setScalar(layoutScale);
      }
      const lDoor = leftDoorRefs.current[slot.id];
      const rDoor = rightDoorRefs.current[slot.id];
      if (lDoor) lDoor.rotation.y = slot.ajarDoor === 'left' ? AJAR_LEFT_ANGLE : 0;
      if (rDoor) rDoor.rotation.y = slot.ajarDoor === 'right' ? AJAR_RIGHT_ANGLE : 0;
    });
  }, [layoutScale]);

  // Clean up pointer cursor on unmount
  useEffect(() => {
    return () => {
      if (hoveredIdRef.current) {
        document.body.style.cursor = 'auto';
      }
    };
  }, []);

  // Reduced-motion instant placement
  useEffect(() => {
    if (!reducedMotion) return;
    const a = anim.current;
    DEPOT_LAYOUT.forEach((slot) => {
      const grp = containerRefs.current[slot.id];
      const lDoor = leftDoorRefs.current[slot.id];
      const rDoor = rightDoorRefs.current[slot.id];
      if (!grp) return;
      if (slot.id === active) {
        grp.position.copy(CENTER_DISPLAY_POS);
        grp.rotation.set(0, 0, 0);
        grp.scale.setScalar(centerScale);
        if (lDoor) lDoor.rotation.y = -1.96;
        if (rDoor) rDoor.rotation.y = 1.96;
      } else {
        grp.position.set(
          slot.pos[0] * layoutScale,
          slot.pos[1] * layoutScale,
          slot.pos[2] * layoutScale,
        );
        grp.rotation.set(0, slot.rotY, 0);
        grp.scale.setScalar(layoutScale);
        if (lDoor) lDoor.rotation.y = slot.ajarDoor === 'left' ? AJAR_LEFT_ANGLE : 0;
        if (rDoor) rDoor.rotation.y = slot.ajarDoor === 'right' ? AJAR_RIGHT_ANGLE : 0;
      }
    });
    a.heldId = active;
    a.lockedTargetId = active;
    a.step = active ? 'open' : 'idle';
    a.craneX = active ? CENTER_DISPLAY_POS.x : 0;
    a.craneZ = active ? CENTER_DISPLAY_POS.z : 0.1;
    a.gripY = active ? CENTER_DISPLAY_POS.y + HALF_H * centerScale : PARK_GRIP_Y;
    a.spreaderScale = active ? centerScale : layoutScale;
    a.spreaderRotY = 0;
    a.armOpen = active ? 0 : 1;
    a.doorOpen = active ? 1 : 0;
    if (active) onRevealed(active);
    else onIdle();
  }, [active, reducedMotion, centerScale, layoutScale, onRevealed, onIdle]);

  // Keep stationary containers aligned on viewport resize
  useEffect(() => {
    const a = anim.current;
    a.spreaderScale = a.heldId ? (a.step === 'open' ? centerScale : layoutScale) : layoutScale;
    DEPOT_LAYOUT.forEach((slot) => {
      if (slot.id === a.heldId) return;
      const grp = containerRefs.current[slot.id];
      if (!grp) return;
      grp.position.set(
        slot.pos[0] * layoutScale,
        slot.pos[1] * layoutScale,
        slot.pos[2] * layoutScale,
      );
      grp.scale.setScalar(layoutScale);
    });
  }, [layoutScale, centerScale]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const a = anim.current;
    const desired = desiredRef.current;

    const getSlotWorld = (id: ContainerId) => {
      const s = slotMap.get(id)!;
      return {
        x: s.pos[0] * layoutScale,
        y: s.pos[1] * layoutScale,
        z: s.pos[2] * layoutScale,
        rotY: s.rotY,
        ajarDoor: s.ajarDoor,
      };
    };

    const advance = (duration: number, easeFn = easeInOutQuint) => {
      a.t = Math.min(a.t + (delta * CRANE_SPEED) / duration, 1);
      return easeFn(a.t);
    };

    let moving = a.step !== 'idle' && a.step !== 'open';

    // Opening sequence: the crane yard is stacked in front of the visitor. A click skips it.
    if (introRef.current < INTRO_SECONDS) {
      introRef.current = desired ? INTRO_SECONDS : introRef.current + Math.min(rawDelta, 0.25);
      frameTimeRef.current = THREE.MathUtils.lerp(frameTimeRef.current, rawDelta, 0.08);
      moving = true;
    }
    const dropOffset = (id: ContainerId) => {
      const t = (introRef.current - INTRO_ORDER.indexOf(id) * 0.2) / DROP_SECONDS;
      if (introRef.current >= INTRO_SECONDS || t >= 1) return 0;
      if (t <= 0) return DROP_HEIGHT;
      // Fall, touch down, one small settle
      return t < 0.72
        ? DROP_HEIGHT * (1 - Math.pow(t / 0.72, 2))
        : Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.16;
    };

    if (!reducedMotion) {
      // Settle non-held containers smoothly onto the dock & maintain resting ajar door pose on Container 01
      DEPOT_LAYOUT.forEach((slot) => {
        if (slot.id === a.heldId) return;
        const grp = containerRefs.current[slot.id];
        if (!grp) return;
        const baseX = slot.pos[0] * layoutScale;
        const baseY = slot.pos[1] * layoutScale;
        const baseZ = slot.pos[2] * layoutScale;
        const canHover = a.step === 'idle' && hoveredIdRef.current === slot.id;
        const drop = dropOffset(slot.id);
        const targetY = baseY + (canHover ? 0.1 * layoutScale : 0);
        const targetS = layoutScale * (canHover ? 1.025 : 1);
        if (Math.abs(grp.position.y - targetY) > 5e-4 || Math.abs(grp.scale.x - targetS) > 5e-4) {
          moving = true;
        }

        grp.position.x = THREE.MathUtils.lerp(grp.position.x, baseX, delta * 10);
        grp.position.y =
          introRef.current < INTRO_SECONDS
            ? baseY + drop * layoutScale
            : THREE.MathUtils.lerp(grp.position.y, targetY, delta * 10);
        grp.position.z = THREE.MathUtils.lerp(grp.position.z, baseZ, delta * 10);
        grp.rotation.x = THREE.MathUtils.lerp(grp.rotation.x, 0, delta * 10);
        grp.rotation.z = THREE.MathUtils.lerp(grp.rotation.z, 0, delta * 10);
        grp.rotation.y = THREE.MathUtils.lerp(grp.rotation.y, slot.rotY, delta * 10);
        const nextScale = THREE.MathUtils.lerp(grp.scale.x, targetS, delta * 10);
        grp.scale.setScalar(nextScale);

        const lDoor = leftDoorRefs.current[slot.id];
        const rDoor = rightDoorRefs.current[slot.id];
        const restLeftAngle = slot.ajarDoor === 'left' ? AJAR_LEFT_ANGLE : 0;
        const restRightAngle = slot.ajarDoor === 'right' ? AJAR_RIGHT_ANGLE : canHover && !slot.ajarDoor ? PEEK_ANGLE : 0;
        if (rDoor && Math.abs(rDoor.rotation.y - restRightAngle) > 2e-3) moving = true;
        if (lDoor) lDoor.rotation.y = THREE.MathUtils.lerp(lDoor.rotation.y, restLeftAngle, delta * 7);
        if (rDoor) rDoor.rotation.y = THREE.MathUtils.lerp(rDoor.rotation.y, restRightAngle, delta * 7);
      });

      switch (a.step) {
        case 'idle': {
          a.spreaderScale = THREE.MathUtils.lerp(a.spreaderScale, layoutScale, delta * 8);
          a.spreaderRotY = THREE.MathUtils.lerp(a.spreaderRotY, 0, delta * 6);
          a.armOpen = THREE.MathUtils.lerp(a.armOpen, 1, delta * 8);
          if (desired) {
            a.lockedTargetId = desired;
            a.revealedSent = false;
            a.fromPos.set(a.craneX, a.gripY, a.craneZ);
            a.fromRotY = a.spreaderRotY;
            a.step = 'moving_to_target';
            a.t = 0;
          }
          break;
        }

        case 'retracting_empty': {
          const e = advance(0.32, easeOutCubic);
          a.gripY = THREE.MathUtils.lerp(a.fromGripY, PARK_GRIP_Y, e);
          a.armOpen = THREE.MathUtils.lerp(a.armOpen, 1, delta * 10);
          if (a.t >= 1) {
            if (desired) {
              a.lockedTargetId = desired;
              a.revealedSent = false;
              a.fromPos.set(a.craneX, a.gripY, a.craneZ);
              a.fromRotY = a.spreaderRotY;
              a.step = 'moving_to_target';
              a.t = 0;
            } else {
              a.step = 'idle';
              a.t = 0;
              onIdle();
            }
          }
          break;
        }

        case 'moving_to_target': {
          if (desired !== a.lockedTargetId) {
            if (!desired) {
              a.lockedTargetId = null;
              a.fromGripY = a.gripY;
              a.step = 'retracting_empty';
              a.t = 0;
              break;
            }
            a.lockedTargetId = desired;
            a.fromPos.set(a.craneX, a.gripY, a.craneZ);
            a.fromRotY = a.spreaderRotY;
            a.t = 0;
          }
          if (!a.lockedTargetId) {
            a.step = 'idle';
            break;
          }
          const e = advance(0.56);
          const dest = getSlotWorld(a.lockedTargetId);
          const approachY = Math.max(PARK_GRIP_Y, dest.y + HALF_H * layoutScale + 1.5);
          a.craneX = THREE.MathUtils.lerp(a.fromPos.x, dest.x, e);
          a.craneZ = THREE.MathUtils.lerp(a.fromPos.z, dest.z, e);
          a.gripY = THREE.MathUtils.lerp(a.fromPos.y, approachY, e);
          a.spreaderScale = THREE.MathUtils.lerp(a.spreaderScale, layoutScale, e);
          a.spreaderRotY = THREE.MathUtils.lerp(a.fromRotY, dest.rotY, e);
          a.armOpen = 1;
          if (a.t >= 1) {
            a.fromGripY = a.gripY;
            a.step = 'lowering';
            a.t = 0;
          }
          break;
        }

        case 'lowering': {
          if (desired !== a.lockedTargetId || !a.lockedTargetId) {
            a.lockedTargetId = null;
            a.fromGripY = a.gripY;
            a.step = 'retracting_empty';
            a.t = 0;
            break;
          }
          const e = advance(0.36);
          const dest = getSlotWorld(a.lockedTargetId);
          const grp = containerRefs.current[a.lockedTargetId];
          if (grp) {
            grp.position.set(dest.x, dest.y, dest.z);
            grp.rotation.set(0, dest.rotY, 0);
            grp.scale.setScalar(layoutScale);
          }
          a.craneX = dest.x;
          a.craneZ = dest.z;
          a.spreaderScale = layoutScale;
          a.spreaderRotY = dest.rotY;
          a.gripY = THREE.MathUtils.lerp(a.fromGripY, dest.y + HALF_H * layoutScale, e);
          if (a.t >= 1) {
            a.heldId = a.lockedTargetId;
            a.doorOpen = 0;
            a.step = 'gripping';
            a.t = 0;
          }
          break;
        }

        case 'gripping': {
          if (desired !== a.heldId) {
            a.fromArmOpen = a.armOpen;
            a.fromGripY = a.gripY;
            a.releaseStartLeftRot = a.heldId ? (leftDoorRefs.current[a.heldId]?.rotation.y ?? 0) : 0;
            a.releaseStartRightRot = a.heldId ? (rightDoorRefs.current[a.heldId]?.rotation.y ?? 0) : 0;
            a.step = 'releasing';
            a.t = 0;
            break;
          }
          const e = advance(0.24, easeOutCubic);
          a.armOpen = 1 - e;
          // Latch any resting ajar door (left on 01, right on 03 & 07) cleanly shut before hoisting
          if (a.heldId) {
            const dest = getSlotWorld(a.heldId);
            const lDoor = leftDoorRefs.current[a.heldId];
            const rDoor = rightDoorRefs.current[a.heldId];
            if (lDoor) lDoor.rotation.y = dest.ajarDoor === 'left' ? AJAR_LEFT_ANGLE * (1 - e) : 0;
            if (rDoor) rDoor.rotation.y *= 1 - e;
          }
          if (a.t >= 1 && a.heldId) {
            const dest = getSlotWorld(a.heldId);
            const lDoor = leftDoorRefs.current[a.heldId];
            const rDoor = rightDoorRefs.current[a.heldId];
            if (lDoor) lDoor.rotation.y = 0;
            if (rDoor) rDoor.rotation.y = 0;
            a.fromPos.set(dest.x, dest.y, dest.z);
            a.fromRotY = dest.rotY;
            a.fromScale = layoutScale;
            a.step = 'lifting';
            a.t = 0;
          }
          break;
        }

        case 'lifting': {
          if (!a.heldId) break;
          if (desired !== a.heldId) {
            const heldGrp = containerRefs.current[a.heldId];
            if (heldGrp) {
              a.fromPos.copy(heldGrp.position);
              a.fromRotY = heldGrp.rotation.y;
              a.fromScale = heldGrp.scale.x;
            }
            a.step = 'returning_traverse';
            a.t = 0;
            break;
          }
          const e = advance(0.46);
          const dest = getSlotWorld(a.heldId);
          const clearY = Math.max(CLEAR_TRAVEL_Y * layoutScale + 0.65, dest.y + 1.9);
          const tensionDip = Math.sin(Math.min(a.t * 4, 1) * Math.PI) * -0.038;
          const grp = containerRefs.current[a.heldId];
          if (grp) {
            grp.position.x = dest.x;
            grp.position.z = dest.z;
            grp.position.y = Math.max(dest.y, THREE.MathUtils.lerp(dest.y, clearY, e) + tensionDip);
            grp.rotation.y = THREE.MathUtils.lerp(dest.rotY, 0, e * 0.55);
            a.craneX = grp.position.x;
            a.craneZ = grp.position.z;
            a.spreaderScale = grp.scale.x;
            a.spreaderRotY = grp.rotation.y;
            a.gripY = grp.position.y + HALF_H * grp.scale.x;
          }
          if (a.t >= 1 && grp) {
            a.fromPos.copy(grp.position);
            a.fromRotY = grp.rotation.y;
            a.fromScale = grp.scale.x;
            a.step = 'centering';
            a.t = 0;
          }
          break;
        }

        case 'centering': {
          if (!a.heldId) break;
          if (desired !== a.heldId) {
            const heldGrp = containerRefs.current[a.heldId];
            if (heldGrp) {
              a.fromPos.copy(heldGrp.position);
              a.fromRotY = heldGrp.rotation.y;
              a.fromScale = heldGrp.scale.x;
            }
            a.step = 'returning_traverse';
            a.t = 0;
            break;
          }
          const e = advance(0.64);
          const grp = containerRefs.current[a.heldId];
          if (grp) {
            grp.position.lerpVectors(a.fromPos, CENTER_DISPLAY_POS, e);
            grp.position.y += Math.sin(e * Math.PI) * 0.34;
            grp.rotation.y = THREE.MathUtils.lerp(a.fromRotY, 0, e);
            const sc = THREE.MathUtils.lerp(a.fromScale, centerScale, e);
            grp.scale.setScalar(sc);
            a.craneX = grp.position.x;
            a.craneZ = grp.position.z;
            a.spreaderScale = sc;
            a.spreaderRotY = grp.rotation.y;
            a.gripY = grp.position.y + HALF_H * sc;
          }
          if (a.t >= 1) {
            a.step = 'opening';
            a.t = 0;
          }
          break;
        }

        case 'opening': {
          if (desired !== a.heldId) {
            a.fromDoorOpen = a.doorOpen;
            a.step = 'closing_doors';
            a.t = 0;
            break;
          }
          const e = advance(0.52);
          a.doorOpen = e;
          if (!a.revealedSent && a.t >= 0.84 && a.heldId) {
            a.revealedSent = true;
            onRevealed(a.heldId);
          }
          if (a.t >= 1) {
            a.step = 'open';
          }
          break;
        }

        case 'open': {
          a.doorOpen = 1;
          if (desired !== a.heldId) {
            a.fromDoorOpen = 1;
            a.step = 'closing_doors';
            a.t = 0;
          }
          break;
        }

        case 'closing_doors': {
          const e = advance(0.36);
          a.doorOpen = a.fromDoorOpen * (1 - e);
          if (a.t >= 1 && a.heldId) {
            a.doorOpen = 0;
            const heldGrp = containerRefs.current[a.heldId];
            if (heldGrp) {
              a.fromPos.copy(heldGrp.position);
              a.fromRotY = heldGrp.rotation.y;
              a.fromScale = heldGrp.scale.x;
            }
            a.step = 'returning_traverse';
            a.t = 0;
          }
          break;
        }

        case 'returning_traverse': {
          if (!a.heldId) break;
          const e = advance(0.62);
          const home = getSlotWorld(a.heldId);
          const safeReturnY = Math.max(CLEAR_TRAVEL_Y * layoutScale + 0.65, home.y + 1.9);
          const grp = containerRefs.current[a.heldId];
          if (grp) {
            grp.position.x = THREE.MathUtils.lerp(a.fromPos.x, home.x, e);
            grp.position.z = THREE.MathUtils.lerp(a.fromPos.z, home.z, e);
            grp.position.y = THREE.MathUtils.lerp(a.fromPos.y, safeReturnY, e);
            grp.rotation.y = THREE.MathUtils.lerp(a.fromRotY, home.rotY, e);
            const sc = THREE.MathUtils.lerp(a.fromScale, layoutScale, e);
            grp.scale.setScalar(sc);
            a.craneX = grp.position.x;
            a.craneZ = grp.position.z;
            a.spreaderScale = sc;
            a.spreaderRotY = grp.rotation.y;
            a.gripY = grp.position.y + HALF_H * sc;
          }
          if (a.t >= 1) {
            a.fromGripY = safeReturnY;
            a.step = 'returning_lower';
            a.t = 0;
          }
          break;
        }

        case 'returning_lower': {
          if (!a.heldId) break;
          const e = advance(0.38);
          const home = getSlotWorld(a.heldId);
          const grp = containerRefs.current[a.heldId];
          if (grp) {
            grp.position.x = home.x;
            grp.position.z = home.z;
            grp.position.y = THREE.MathUtils.lerp(a.fromGripY, home.y, e);
            grp.rotation.set(0, home.rotY, 0);
            grp.scale.setScalar(layoutScale);
            a.craneX = home.x;
            a.craneZ = home.z;
            a.spreaderScale = layoutScale;
            a.spreaderRotY = home.rotY;
            a.gripY = grp.position.y + HALF_H * layoutScale;
          }
          if (a.t >= 1) {
            a.fromArmOpen = 0;
            a.fromGripY = home.y + HALF_H * layoutScale;
            a.releaseStartLeftRot = 0;
            a.releaseStartRightRot = 0;
            a.step = 'releasing';
            a.t = 0;
          }
          break;
        }

        case 'releasing': {
          const e = advance(0.28, easeOutCubic);
          a.armOpen = THREE.MathUtils.lerp(a.fromArmOpen, 1, e);
          a.gripY = THREE.MathUtils.lerp(a.fromGripY, PARK_GRIP_Y, e);
          if (a.heldId) {
            const home = getSlotWorld(a.heldId);
            const lDoor = leftDoorRefs.current[a.heldId];
            const rDoor = rightDoorRefs.current[a.heldId];
            const targetL = home.ajarDoor === 'left' ? AJAR_LEFT_ANGLE : 0;
            const targetR = home.ajarDoor === 'right' ? AJAR_RIGHT_ANGLE : 0;
            if (lDoor) lDoor.rotation.y = THREE.MathUtils.lerp(a.releaseStartLeftRot, targetL, e);
            if (rDoor) rDoor.rotation.y = THREE.MathUtils.lerp(a.releaseStartRightRot, targetR, e);
          }
          if (a.t >= 1) {
            a.heldId = null;
            if (desired) {
              a.lockedTargetId = desired;
              a.revealedSent = false;
              a.fromPos.set(a.craneX, a.gripY, a.craneZ);
              a.fromRotY = a.spreaderRotY;
              a.step = 'moving_to_target';
              a.t = 0;
            } else {
              a.lockedTargetId = null;
              a.step = 'idle';
              a.t = 0;
              onIdle();
            }
          }
          break;
        }
      }

      // Critically-damped physical pendulum micro-sway
      const vx = (a.craneX - a.prevCraneX) / Math.max(delta, 0.008);
      const vz = (a.craneZ - a.prevCraneZ) / Math.max(delta, 0.008);
      a.prevCraneX = a.craneX;
      a.prevCraneZ = a.craneZ;

      const airborne =
        a.step === 'lifting' ||
        a.step === 'centering' ||
        a.step === 'returning_traverse' ||
        a.step === 'moving_to_target';

      const targetSwayZ = airborne ? THREE.MathUtils.clamp(-vx * 0.008, -0.05, 0.05) : 0;
      const targetSwayX = airborne ? THREE.MathUtils.clamp(vz * 0.007, -0.04, 0.04) : 0;

      a.swayVelZ += (targetSwayZ - a.swayZ) * 42 * delta;
      a.swayVelZ *= Math.exp(-9.5 * delta);
      a.swayZ += a.swayVelZ * delta;

      a.swayVelX += (targetSwayX - a.swayX) * 42 * delta;
      a.swayVelX *= Math.exp(-9.5 * delta);
      a.swayX += a.swayVelX * delta;

      if (a.heldId && a.step !== 'gripping' && a.step !== 'releasing') {
        const heldGrp = containerRefs.current[a.heldId];
        if (heldGrp) {
          heldGrp.rotation.z = airborne ? a.swayZ : THREE.MathUtils.lerp(heldGrp.rotation.z, 0, delta * 14);
          heldGrp.rotation.x = airborne ? a.swayX : THREE.MathUtils.lerp(heldGrp.rotation.x, 0, delta * 14);
        }
        const lDoor = leftDoorRefs.current[a.heldId];
        const rDoor = rightDoorRefs.current[a.heldId];
        const swing = a.doorOpen * 1.96;
        if (lDoor) lDoor.rotation.y = -swing;
        if (rDoor) rDoor.rotation.y = swing;
      }
    }

    // A click that arrives while idle/open advances the state machine on this frame.
    if (a.step !== 'idle' && a.step !== 'open') moving = true;
    if (Math.abs(a.swayVelX) + Math.abs(a.swayVelZ) > 1e-3) moving = true;
    if (warmupFrames.current < 12) {
      warmupFrames.current += 1;
      moving = true;
    }
    const breathing =
      a.step === 'idle' && !moving && !reducedMotion && !LOW_POWER_DEVICE && frameTimeRef.current < 0.024;
    if (breathing) {
      breathRef.current += delta;
      window.clearTimeout(breathTimerRef.current);
      breathTimerRef.current = window.setTimeout(invalidate, 30);
    }
    const hang = Math.sin(breathRef.current * 0.9) * 0.05;

    // Shadows only change when something moves, not when the camera drifts.
    gl.shadowMap.autoUpdate = false;
    if (moving) {
      gl.shadowMap.needsUpdate = true;
      invalidate();
    }

    // Lamps: the sign stutters on during the opening, and a lifted container takes its light with it
    const lit = THREE.MathUtils.clamp((introRef.current - 1.1) / 1.1, 0, 1);
    const stutter = lit > 0 && lit < 0.7 && Math.sin(introRef.current * 46) < -0.1 ? 0.35 : 1;
    if (signGlowRef.current) signGlowRef.current.opacity = 0.34 * lit * stutter;
    for (const [id, pool] of Object.entries(doorLightRefs.current)) {
      if (pool) pool.visible = a.heldId !== id && introRef.current > 1.5;
    }

    if (bridgeRef.current) {
      bridgeRef.current.position.set(0, RAIL_Y, a.craneZ);
    }
    if (carriageRef.current) {
      carriageRef.current.position.set(a.craneX, RAIL_Y + 0.36, a.craneZ);
    }

    const spreaderTopY = a.gripY + 0.25;
    const hoistDrop = Math.max(0.25, RAIL_Y + 0.16 - spreaderTopY);
    const midY = spreaderTopY + hoistDrop / 2;

    if (mastRef.current) {
      mastRef.current.position.set(a.craneX, midY, a.craneZ);
      mastRef.current.scale.set(1, hoistDrop, 1);
    }

    const cableSpreadX = 1.24 * a.spreaderScale;
    const cableSpreadZ = 1.32 * a.spreaderScale;
    const cosR = Math.cos(a.spreaderRotY);
    const sinR = Math.sin(a.spreaderRotY);
    const cableOffsets: [number, number][] = [
      [-cableSpreadX, -cableSpreadZ],
      [cableSpreadX, -cableSpreadZ],
      [-cableSpreadX, cableSpreadZ],
      [cableSpreadX, cableSpreadZ],
    ];
    cableOffsets.forEach(([lx, lz], idx) => {
      const cMesh = cableRefs.current[idx];
      if (cMesh) {
        const rx = lx * cosR + lz * sinR;
        const rz = -lx * sinR + lz * cosR;
        cMesh.position.set(a.craneX + rx, midY, a.craneZ + rz);
        cMesh.scale.set(1, hoistDrop, 1);
      }
    });

    if (gripHeadRef.current) {
      gripHeadRef.current.position.set(a.craneX, a.gripY, a.craneZ);
      gripHeadRef.current.scale.set(a.spreaderScale, 1, a.spreaderScale);
      gripHeadRef.current.rotation.set(
        a.swayX * 0.75,
        a.spreaderRotY + (a.step === 'idle' ? hang : 0),
        a.swayZ * 0.75,
      );
    }

    const armX = HALF_W + 0.02 + a.armOpen * 0.36;
    if (leftArmRef.current) leftArmRef.current.position.x = -armX;
    if (rightArmRef.current) rightArmRef.current.position.x = armX;

    const isLocked = a.armOpen < 0.15;
    lockLedRefs.current.forEach((mat) => {
      if (!mat) return;
      mat.color.set(isLocked ? '#10B981' : '#F59E0B');
      mat.emissive.set(isLocked ? '#10B981' : '#F59E0B');
      mat.emissiveIntensity = isLocked ? 1.8 : 1.1;
    });
  });

  // Three-quarter architectural camera framing across desktop, tablet, and mobile
  const aspect = size.width / Math.max(size.height, 1);
  const baseTarget = useMemo(() => {
    if (isMobile) {
      const z = Math.max(22.5, 14.0 / Math.max(aspect, 0.42));
      return {
        pos: [-1.35, 3.85, z] as [number, number, number],
        look: [0.05, -0.2, 0] as [number, number, number],
        fov: 44,
      };
    }
    if (isTablet) {
      const z = Math.max(20.4, 22.6 / Math.max(aspect, 0.65));
      return {
        pos: [-2.1, 4.25, z] as [number, number, number],
        look: [0.1, 2.0, 0] as [number, number, number],
        fov: 42,
      };
    }
    const z = 18.6 * Math.max(1, 1.56 / Math.max(aspect, 0.9));
    return {
      pos: [-2.65, 4.42, z] as [number, number, number],
      look: [0.12, 2.7, 0] as [number, number, number],
      fov: 42,
    };
  }, [isMobile, isTablet, aspect]);

  const getCameraTarget = useCallback((): CameraTarget => {
    const { step, doorOpen, craneX } = anim.current;
    if (!reducedMotion) {
      // Follow the lift, then fly in through the opening doors
      if (step === 'lifting' || step === 'centering') {
        return {
          position: [baseTarget.pos[0] * 0.45, baseTarget.pos[1] - 0.4, baseTarget.pos[2] - 1.6],
          lookAt: [craneX * 0.18, baseTarget.look[1] + 0.35, 0],
          fov: baseTarget.fov,
          speed: 2.4,
        };
      }
      if (step === 'opening' || step === 'open') {
        return {
          position: [0, CENTER_DISPLAY_POS.y + 0.15, THREE.MathUtils.lerp(baseTarget.pos[2] - 1.6, 9.4, doorOpen)],
          lookAt: [0, CENTER_DISPLAY_POS.y, 0],
          fov: baseTarget.fov,
          speed: 9,
        };
      }
      const intro = Math.min(introRef.current / INTRO_SECONDS, 1);
      if (intro < 1) {
        const rest = 1 - easeOutCubic(intro);
        return {
          position: [baseTarget.pos[0] - 4.5 * rest, baseTarget.pos[1] - 2.2 * rest, baseTarget.pos[2] + 3.5 * rest],
          lookAt: [baseTarget.look[0], baseTarget.look[1] + 0.8 * rest, baseTarget.look[2]],
          fov: baseTarget.fov,
          speed: 40,
        };
      }
    }
    const drift = Math.sin(breathRef.current * 0.22) * 0.45;
    const px = !isMobile && !reducedMotion ? pointerRef.current.x * 0.75 + drift : 0;
    const py = !isMobile && !reducedMotion ? pointerRef.current.y * 0.3 : 0;
    return {
      position: [baseTarget.pos[0] + px, baseTarget.pos[1] + py, baseTarget.pos[2]],
      lookAt: baseTarget.look,
      fov: baseTarget.fov,
      speed: 2.6,
    };
  }, [baseTarget, isMobile, reducedMotion]);

  const portfolioFontSize = isMobile ? 1.35 : isTablet ? 1.9 : 2.35;
  const portfolioPosY = isMobile ? 4.3 : isTablet ? 5.6 : 6.7;
  const gantrySpan = GANTRY_HALF_SPAN * (isMobile ? 0.58 : isTablet ? 0.82 : 1);

  return (
    <group
      onPointerMove={(e) => {
        pointerRef.current.x = e.pointer.x ?? 0;
        pointerRef.current.y = e.pointer.y ?? 0;
        if (!isMobile && !reducedMotion) invalidate();
      }}
    >
      <CameraController getTarget={getCameraTarget} />
      <StudioLighting isMobile={isMobile} />
      {showHarbour && <HarbourBackdrop />}

      {/* Foreground 3D Concrete Dock Floor, Markings, Bollards, Workers & Forklift */}
      <PortEnvironment
        layoutScale={layoutScale}
        isMobile={isMobile}
        tier2Slots={TIER_2_SLOTS}
        containerDims={CONTAINER_DIMS}
        riserHeight={RISER_H}
        reflective={!LOW_POWER_DEVICE}
      />

      {/* Strong Grounded Contact Shadows Directly Beneath Every Container (baked once for 60fps) */}
      <ContactShadows
        position={[0, 0.01, 0.35]}
        opacity={0.56}
        scale={34}
        blur={1.75}
        far={7.5}
        frames={1}
        resolution={256}
        color="#050102"
      />

      {/* Dimensional 3D PORTFOLIO Typography Behind Containers (Admin-Controlled Colour) */}
      <ArchitecturalPortfolioText
        fontSize={portfolioFontSize}
        posY={portfolioPosY}
        headingColor={headingColor}
      />

      <mesh position={[0, portfolioPosY, -5]}>
        <planeGeometry args={[portfolioFontSize * 11, portfolioFontSize * 3.4]} />
        <meshBasicMaterial
          ref={signGlowRef}
          map={glowTexture}
          color="#FF8A2E"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {DEPOT_LAYOUT.filter((slot) => slot.ajarDoor && slot.pos[1] === TIER_1_Y).map((slot) => (
        <mesh
          key={slot.id}
          ref={(el) => {
            doorLightRefs.current[slot.id] = el;
          }}
          position={[
            (slot.pos[0] + (slot.ajarDoor === 'left' ? -0.35 : 1.25)) * layoutScale,
            0.02,
            (slot.pos[2] + 3.1) * layoutScale,
          ]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[4.6 * layoutScale, 5 * layoutScale]} />
          <meshBasicMaterial
            map={glowTexture}
            color="#FF9B3D"
            transparent
            opacity={0.5}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* ==================== INDUSTRIAL PORT-YELLOW GANTRY PORTAL & RUNWAYS ==================== */}
      <Baked bakeKey={gantrySpan}>
        {[-gantrySpan, gantrySpan].map((x, sideIdx) => (
          <group key={`gantry-portal-${sideIdx}`} position={[x, 0, 0]}>
            {/* Longitudinal overhead runway I-beam */}
            <mesh position={[0, RAIL_Y - 0.16, 1.2]} castShadow receiveShadow>
              <boxGeometry args={[0.42, 0.36, 8.7]} />
              <meshStandardMaterial color="#B5761A" metalness={0.38} roughness={0.36} />
            </mesh>
            {/* Dark steel rail track */}
            <mesh position={[0, RAIL_Y + 0.04, 1.2]}>
              <boxGeometry args={[0.16, 0.055, 8.72]} />
              <meshStandardMaterial color="#273244" metalness={0.72} roughness={0.28} />
            </mesh>
            {/* Front & Rear Runway End-Stop Buffers */}
            {[-3.15, 5.55].map((bz, bIdx) => (
              <mesh key={`buffer-${bIdx}`} position={[0, RAIL_Y + 0.14, bz]}>
                <boxGeometry args={[0.44, 0.24, 0.16]} />
                <meshStandardMaterial color="#1E2532" metalness={0.6} roughness={0.36} />
              </mesh>
            ))}

            {/* Rear & Front Industrial Yellow Steel Gantry Legs */}
            {[-2.65, 4.95].map((cz, cIdx) => (
              <group key={`col-${cIdx}`} position={[0, 0, cz]}>
                <mesh position={[0, (RAIL_Y - 0.3) / 2, 0]} castShadow receiveShadow>
                  <boxGeometry args={[0.38, RAIL_Y - 0.3, 0.38]} />
                  <meshStandardMaterial color="#B5761A" metalness={0.36} roughness={0.38} />
                </mesh>
                {/* Structural flange web */}
                <mesh position={[sideIdx === 0 ? 0.195 : -0.195, (RAIL_Y - 0.3) / 2, 0]}>
                  <boxGeometry args={[0.03, RAIL_Y - 0.9, 0.12]} />
                  <meshStandardMaterial color="#8A560C" metalness={0.42} roughness={0.36} />
                </mesh>
                {/* Bolted Dark Steel & Yellow Anchor Plinth */}
                <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
                  <boxGeometry args={[0.88, 0.3, 0.88]} />
                  <meshStandardMaterial color="#222B3A" metalness={0.52} roughness={0.4} />
                </mesh>
                <mesh position={[0, 0.32, 0]}>
                  <boxGeometry args={[0.66, 0.06, 0.66]} />
                  <meshStandardMaterial color="#C2801C" metalness={0.42} roughness={0.34} />
                </mesh>
              </group>
            ))}

            {/* High-level tie beam & diagonal knee braces */}
            <mesh position={[0, RAIL_Y - 1.75, 1.15]} castShadow>
              <boxGeometry args={[0.22, 0.22, 7.6]} />
              <meshStandardMaterial color="#A66A14" metalness={0.38} roughness={0.38} />
            </mesh>
            <mesh position={[0, RAIL_Y - 0.95, -1.85]} rotation={[0.72, 0, 0]}>
              <boxGeometry args={[0.16, 0.16, 2.05]} />
              <meshStandardMaterial color="#A66A14" metalness={0.38} roughness={0.38} />
            </mesh>
            <mesh position={[0, RAIL_Y - 0.95, 4.15]} rotation={[-0.72, 0, 0]}>
              <boxGeometry args={[0.16, 0.16, 2.05]} />
              <meshStandardMaterial color="#A66A14" metalness={0.38} roughness={0.38} />
            </mesh>
          </group>
        ))}
      </Baked>

      {/* ==================== MOVING OVERHEAD YELLOW BOX-GIRDER BRIDGE ==================== */}
      <group ref={bridgeRef}>
        <Baked bakeKey={gantrySpan}>
        {[-0.38, 0.38].map((gz, gIdx) => (
          <group key={`girder-${gIdx}`} position={[0, 0.26, gz]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[gantrySpan * 2 + 0.6, 0.42, 0.28]} />
              <meshStandardMaterial color="#C2801C" metalness={0.38} roughness={0.35} />
            </mesh>
            <mesh position={[0, -0.22, 0]}>
              <boxGeometry args={[gantrySpan * 2 + 0.3, 0.055, 0.3]} />
              <meshStandardMaterial color="#8A560C" metalness={0.45} roughness={0.35} />
            </mesh>
          </group>
        ))}
        {/* Stencil brand mark on front crane girder */}
        <Text
          font={DISPLAY_FONT}
          position={[2.4, 0.26, 0.53]}
          fontSize={0.22}
          letterSpacing={0.18}
          color="#FFF8E7"
          anchorX="center"
          anchorY="middle"
          fontWeight={700}
        >
          SALASAR
        </Text>
        {/* Under-bridge glowing industrial LED floodlight fixtures (Reference Image 2!) */}
        {[-4.5, 0, 4.5].map((lx, idx) => (
          <group key={`flood-${idx}`} position={[lx * (gantrySpan / GANTRY_HALF_SPAN), -0.02, 0]}>
            <mesh>
              <boxGeometry args={[0.42, 0.1, 0.48]} />
              <meshStandardMaterial color="#1E2532" metalness={0.6} roughness={0.35} />
            </mesh>
            <mesh position={[0, -0.055, 0]}>
              <boxGeometry args={[0.34, 0.025, 0.38]} />
              <meshStandardMaterial color="#FFFBEB" emissive="#FFE59E" emissiveIntensity={1.6} />
            </mesh>
          </group>
        ))}
        {/* Top cross-ties & dark bogie end-trucks */}
        {[-7.6, -3.8, 0, 3.8, 7.6].map((tx, tIdx) => (
          <mesh key={`tie-${tIdx}`} position={[tx * (gantrySpan / GANTRY_HALF_SPAN), 0.44, 0]}>
            <boxGeometry args={[0.24, 0.09, 1.02]} />
            <meshStandardMaterial color="#A66A14" metalness={0.4} roughness={0.36} />
          </mesh>
        ))}
        {[-gantrySpan, gantrySpan].map((bx, bIdx) => (
          <group key={`bogie-${bIdx}`} position={[bx, 0.15, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.54, 0.26, 1.48]} />
              <meshStandardMaterial color="#202836" metalness={0.62} roughness={0.34} />
            </mesh>
          </group>
        ))}
        </Baked>
      </group>

      {/* ==================== MOVING HOIST TROLLEY CARRIAGE ==================== */}
      <group ref={carriageRef}>
        <Baked>
        <mesh position={[0, 0.2, 0]} castShadow>
          <boxGeometry args={[2.28, 0.36, 1.34]} />
          <meshStandardMaterial color="#222B3A" metalness={0.6} roughness={0.34} />
        </mesh>
        <mesh position={[0, 0.44, 0]} castShadow>
          <boxGeometry args={[1.5, 0.2, 0.9]} />
          <meshStandardMaterial color="#C2801C" metalness={0.42} roughness={0.34} />
        </mesh>
        {[-0.48, 0.48].map((dz, dIdx) => (
          <mesh key={`drum-${dIdx}`} position={[0, 0.12, dz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.15, 0.15, 1.6, 16]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.82} roughness={0.24} />
          </mesh>
        ))}
        {[
          [-0.82, 0.02, 0.38],
          [0.82, 0.02, 0.38],
          [-0.82, 0.02, -0.38],
          [0.82, 0.02, -0.38],
        ].map(([wx, wy, wz], idx) => (
          <mesh key={`twheel-${idx}`} position={[wx, wy, wz]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.135, 0.135, 0.1, 16]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.85} roughness={0.22} />
          </mesh>
        ))}
        </Baked>
      </group>

      {/* Central Telescoping Stabilizer Mast + 4 Taut Steel Hoist Wire Ropes */}
      <mesh ref={mastRef} castShadow>
        <cylinderGeometry args={[0.055, 0.055, 1, 14]} />
        <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.28} />
      </mesh>
      {[0, 1, 2, 3].map((idx) => (
        <mesh
          key={`hoist-cable-${idx}`}
          ref={(el) => {
            cableRefs.current[idx] = el;
          }}
        >
          <cylinderGeometry args={[0.018, 0.018, 1, 8]} />
          <meshStandardMaterial color="#1E293B" metalness={0.82} roughness={0.26} />
        </mesh>
      ))}

      {/* ==================== SWIVEL-ALIGNED YELLOW & GUNMETAL ISO SPREADER ==================== */}
      <group ref={gripHeadRef}>
        <Baked>
        <mesh position={[0, 0.17, 0]} castShadow>
          <boxGeometry args={[CONTAINER_W + 0.04, 0.22, 0.62]} />
          <meshStandardMaterial color="#C2801C" metalness={0.4} roughness={0.34} />
        </mesh>
        <mesh position={[0, 0.33, 0]} castShadow>
          <cylinderGeometry args={[0.46, 0.52, 0.16, 20]} />
          <meshStandardMaterial color="#202836" metalness={0.65} roughness={0.32} />
        </mesh>
        {[-1.44, 1.44].map((sz, sIdx) => (
          <mesh key={`spreader-cross-${sIdx}`} position={[0, 0.15, sz]} castShadow>
            <boxGeometry args={[CONTAINER_W + 0.02, 0.16, 0.26]} />
            <meshStandardMaterial color="#C2801C" metalness={0.4} roughness={0.34} />
          </mesh>
        ))}
        {[-1.24, 1.24].map((sx, sIdx) => (
          <mesh key={`spreader-tie-${sIdx}`} position={[sx, 0.16, 0]} castShadow>
            <boxGeometry args={[0.15, 0.13, 3.0]} />
            <meshStandardMaterial color="#222B3A" metalness={0.6} roughness={0.34} />
          </mesh>
        ))}
        </Baked>

        {/* Left Articulated Twist-Lock Clamp Assembly */}
        <group ref={leftArmRef}>
          <Baked>
          <mesh position={[0, 0.04, 0]} castShadow>
            <boxGeometry args={[0.13, 0.26, 3.2]} />
            <meshStandardMaterial color="#C2801C" metalness={0.42} roughness={0.34} />
          </mesh>
          {[-1.58, 1.58].map((cz, cIdx) => (
            <group key={`l-claw-${cIdx}`} position={[0, -0.1, cz]}>
              <mesh castShadow>
                <boxGeometry args={[0.17, 0.28, 0.34]} />
                <meshStandardMaterial color="#1E2532" metalness={0.64} roughness={0.3} />
              </mesh>
              <mesh position={[0.11, -0.11, 0]}>
                <boxGeometry args={[0.23, 0.075, 0.3]} />
                <meshStandardMaterial color="#C2801C" metalness={0.45} roughness={0.32} />
              </mesh>
              <mesh position={[-0.09, 0.06, 0]} userData={LIVE}>
                <sphereGeometry args={[0.035, 10, 10]} />
                <meshStandardMaterial
                  ref={(el) => {
                    lockLedRefs.current[cIdx] = el;
                  }}
                  color="#F59E0B"
                  emissive="#F59E0B"
                  emissiveIntensity={1.2}
                />
              </mesh>
            </group>
          ))}
          </Baked>
        </group>

        {/* Right Articulated Twist-Lock Clamp Assembly */}
        <group ref={rightArmRef}>
          <Baked>
          <mesh position={[0, 0.04, 0]} castShadow>
            <boxGeometry args={[0.13, 0.26, 3.2]} />
            <meshStandardMaterial color="#C2801C" metalness={0.42} roughness={0.34} />
          </mesh>
          {[-1.58, 1.58].map((cz, cIdx) => (
            <group key={`r-claw-${cIdx}`} position={[0, -0.1, cz]}>
              <mesh castShadow>
                <boxGeometry args={[0.17, 0.28, 0.34]} />
                <meshStandardMaterial color="#1E2532" metalness={0.64} roughness={0.3} />
              </mesh>
              <mesh position={[-0.11, -0.11, 0]}>
                <boxGeometry args={[0.23, 0.075, 0.3]} />
                <meshStandardMaterial color="#C2801C" metalness={0.45} roughness={0.32} />
              </mesh>
              <mesh position={[0.09, 0.06, 0]} userData={LIVE}>
                <sphereGeometry args={[0.035, 10, 10]} />
                <meshStandardMaterial
                  ref={(el) => {
                    lockLedRefs.current[2 + cIdx] = el;
                  }}
                  color="#F59E0B"
                  emissive="#F59E0B"
                  emissiveIntensity={1.2}
                />
              </mesh>
            </group>
          ))}
          </Baked>
        </group>
      </group>

      {/* ==================== SEVEN REALISTIC 3D ISO SHIPPING CONTAINERS ==================== */}
      {DEPOT_LAYOUT.map((slot) => (
        <ContainerSlot
          key={slot.id}
          slot={slot}
          selected={active === slot.id}
          groupRefs={containerRefs}
          leftDoorRefs={leftDoorRefs}
          rightDoorRefs={rightDoorRefs}
          onHover={handleHover}
          onSelect={onSelect}
        />
      ))}
    </group>
  );
}

export function PortfolioDepotScene() {
  const { active, setActive, markRevealed, setTransitioning, reducedMotion } = useStudio();
  const appearance = useMainPageAppearance();
  const handleIdle = useCallback(() => setTransitioning(false), [setTransitioning]);
  const handleSelect = useCallback((id: ContainerId) => setActive(id), [setActive]);

  return (
    <div className="fixed inset-0 w-screen h-screen h-[100svh] overflow-hidden yard-sky">
      {/* Zero-Lag GPU-Composited Main Background Behind Transparent 3D Foreground (Defaults to the CSS Dusk Sky) */}
      <MainPageBackdropLayer
        imageUrl={appearance.background?.url ?? null}
        fit={appearance.backgroundFit}
      />

      <Canvas
        shadows
        frameloop="demand"
        dpr={[1, 1.5]}
        resize={{ scroll: false, debounce: { scroll: 0, resize: 0 } }}
        gl={{
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
        camera={{ position: [-2.65, 4.42, 18.6], fov: 42 }}
        style={{ position: 'relative', zIndex: 1, width: '100%', height: '100%', display: 'block' }}
        className="!absolute inset-0 w-full h-full"
      >
        <DepotStage
          active={active}
          reducedMotion={reducedMotion}
          headingColor={appearance.portfolioHeadingColor}
          showHarbour={!appearance.background?.url}
          onRevealed={markRevealed}
          onIdle={handleIdle}
          onSelect={handleSelect}
        />
      </Canvas>
    </div>
  );
}
