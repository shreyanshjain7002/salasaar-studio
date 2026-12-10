import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Html, Text } from '@react-three/drei';
import * as THREE from 'three';
import { CONTAINERS, type ContainerId, useStudio } from '@/state/studioState';
import { CameraController, type CameraTarget } from '@/three/CameraController';
import { ShippingContainerMesh, StudioLighting } from '@/three/materials';

interface SlotLayout {
  id: ContainerId;
  pos: [number, number, number];
  rotY: number;
}

/**
 * Irregular, realistic industrial stack of all 7 containers in the foreground.
 * Container base height is 2.25, so y=1.125 sits flush on the floor and y=3.375 sits flush atop tier 1.
 */
const DEPOT_LAYOUT: SlotLayout[] = [
  { id: 'studio', pos: [-6.15, 1.125, 0.75], rotY: 0.14 },
  { id: 'services', pos: [-2.05, 1.125, -0.35], rotY: -0.06 },
  { id: 'about', pos: [2.05, 1.125, 0.45], rotY: 0.08 },
  { id: 'workflow', pos: [6.15, 1.125, -0.45], rotY: -0.14 },
  { id: 'journey', pos: [-4.1, 3.375, 0.25], rotY: -0.08 },
  { id: 'inside', pos: [0.0, 3.375, -0.15], rotY: 0.04 },
  { id: 'connect', pos: [4.1, 3.375, 0.15], rotY: -0.1 },
];

const CENTER_DISPLAY_POS = new THREE.Vector3(0, 2.25, 4.1);
const RAIL_Y = 7.6;
const CLEAR_TRAVEL_Y = 5.05;

function easeInOutCubic(t: number): number {
  const c = Math.min(Math.max(t, 0), 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

type CraneStep =
  | 'idle'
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

interface CraneControllerProps {
  active: ContainerId | null;
  reducedMotion: boolean;
  onRevealed: (id: ContainerId | null) => void;
  onSelect: (id: ContainerId) => void;
}

function DepotStage({ active, reducedMotion, onRevealed, onSelect }: CraneControllerProps) {
  const { size } = useThree();
  const isMobile = size.width < 640;
  const isTablet = size.width >= 640 && size.width < 1024;
  const layoutScale = isMobile ? 0.68 : isTablet ? 0.85 : 1;
  const centerScale = isMobile ? 1.16 : 1.38;

  const [hoveredId, setHoveredId] = useState<ContainerId | null>(null);

  // Refs for each of the 7 container root groups & door groups
  const containerRefs = useRef<Record<string, THREE.Group | null>>({});
  const leftDoorRefs = useRef<Record<string, THREE.Group | null>>({});
  const rightDoorRefs = useRef<Record<string, THREE.Group | null>>({});

  // Refs for overhead mechanical crane parts
  const carriageRef = useRef<THREE.Group>(null);
  const rodRef = useRef<THREE.Mesh>(null);
  const gripHeadRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);

  // Deterministic crane animation state machine
  const anim = useRef({
    step: 'idle' as CraneStep,
    t: 0,
    heldId: null as ContainerId | null,
    targetId: null as ContainerId | null,
    craneX: 0,
    craneZ: 0.4,
    gripY: 6.4,
    armOpen: 1, // 1 = open, 0 = gripped
    doorOpen: 0, // 0 = closed, 1 = open
    fromPos: new THREE.Vector3(),
    fromRotY: 0,
    fromScale: 1,
    revealedSent: false,
  });

  // React to external selection changes cleanly without corrupting current grip
  useEffect(() => {
    const a = anim.current;
    a.targetId = active;

    if (reducedMotion) {
      // Snap cleanly under reduced motion
      DEPOT_LAYOUT.forEach((slot) => {
        const grp = containerRefs.current[slot.id];
        const lDoor = leftDoorRefs.current[slot.id];
        const rDoor = rightDoorRefs.current[slot.id];
        if (!grp) return;
        if (slot.id === active) {
          grp.position.copy(CENTER_DISPLAY_POS);
          grp.rotation.set(0, 0, 0);
          grp.scale.setScalar(centerScale);
          if (lDoor) lDoor.rotation.y = -2.0;
          if (rDoor) rDoor.rotation.y = 2.0;
        } else {
          grp.position.set(slot.pos[0] * layoutScale, slot.pos[1], slot.pos[2]);
          grp.rotation.set(0, slot.rotY, 0);
          grp.scale.setScalar(layoutScale);
          if (lDoor) lDoor.rotation.y = 0;
          if (rDoor) rDoor.rotation.y = 0;
        }
      });
      a.heldId = active;
      a.step = active ? 'open' : 'idle';
      a.craneX = active ? CENTER_DISPLAY_POS.x : 0;
      a.craneZ = active ? CENTER_DISPLAY_POS.z : 0.4;
      a.gripY = active ? CENTER_DISPLAY_POS.y + 1.125 * centerScale : 6.4;
      a.armOpen = active ? 0 : 1;
      a.doorOpen = active ? 1 : 0;
      if (active) onRevealed(active);
      return;
    }

    a.revealedSent = false;
    if (a.heldId && a.heldId !== active) {
      // Return currently held container before picking next (or going idle)
      if (a.step === 'open' || a.step === 'opening') {
        a.step = 'closing_doors';
        a.t = 0;
      } else if (a.step === 'centering' || a.step === 'lifting') {
        const heldGrp = containerRefs.current[a.heldId];
        if (heldGrp) {
          a.fromPos.copy(heldGrp.position);
          a.fromRotY = heldGrp.rotation.y;
          a.fromScale = heldGrp.scale.x;
        }
        a.step = 'returning_traverse';
        a.t = 0;
      }
    } else if (!a.heldId && active) {
      if (a.step === 'idle' || a.step === 'moving_to_target') {
        a.fromPos.set(a.craneX, a.gripY, a.craneZ);
        a.step = 'moving_to_target';
        a.t = 0;
      }
    }
  }, [active, reducedMotion, centerScale, layoutScale, onRevealed]);

  const slotMap = useMemo(() => {
    const m = new Map<ContainerId, SlotLayout>();
    DEPOT_LAYOUT.forEach((s) => m.set(s.id, s));
    return m;
  }, []);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const a = anim.current;

    const getSlotWorld = (id: ContainerId) => {
      const s = slotMap.get(id)!;
      return {
        x: s.pos[0] * layoutScale,
        y: s.pos[1],
        z: s.pos[2],
        rotY: s.rotY,
      };
    };

    const advance = (duration: number) => {
      a.t = Math.min(a.t + delta / duration, 1);
      return easeInOutCubic(a.t);
    };

    if (!reducedMotion) {
      switch (a.step) {
        case 'idle': {
          // Gentle hover scale for non-held containers
          DEPOT_LAYOUT.forEach((slot) => {
            const grp = containerRefs.current[slot.id];
            if (!grp) return;
            const targetY = slot.pos[1] + (hoveredId === slot.id ? 0.14 : 0);
            grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetY, delta * 8);
            const targetS = layoutScale * (hoveredId === slot.id ? 1.035 : 1);
            grp.scale.x = THREE.MathUtils.lerp(grp.scale.x, targetS, delta * 8);
            grp.scale.y = grp.scale.x;
            grp.scale.z = grp.scale.x;
          });
          break;
        }

        case 'closing_doors': {
          const e = advance(0.38);
          a.doorOpen = 1 - e;
          if (a.t >= 1 && a.heldId) {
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
          const e = advance(0.6);
          const home = getSlotWorld(a.heldId);
          const grp = containerRefs.current[a.heldId];
          if (grp) {
            grp.position.x = THREE.MathUtils.lerp(a.fromPos.x, home.x, e);
            grp.position.z = THREE.MathUtils.lerp(a.fromPos.z, home.z, e);
            grp.position.y = THREE.MathUtils.lerp(a.fromPos.y, CLEAR_TRAVEL_Y, e);
            grp.rotation.y = THREE.MathUtils.lerp(a.fromRotY, home.rotY, e);
            const sc = THREE.MathUtils.lerp(a.fromScale, layoutScale, e);
            grp.scale.setScalar(sc);
            a.craneX = grp.position.x;
            a.craneZ = grp.position.z;
            a.gripY = grp.position.y + 1.125 * sc;
          }
          if (a.t >= 1) {
            a.step = 'returning_lower';
            a.t = 0;
          }
          break;
        }

        case 'returning_lower': {
          if (!a.heldId) break;
          const e = advance(0.36);
          const home = getSlotWorld(a.heldId);
          const grp = containerRefs.current[a.heldId];
          if (grp) {
            grp.position.y = THREE.MathUtils.lerp(CLEAR_TRAVEL_Y, home.y, e);
            grp.scale.setScalar(layoutScale);
            a.craneX = home.x;
            a.craneZ = home.z;
            a.gripY = grp.position.y + 1.125 * layoutScale;
          }
          if (a.t >= 1) {
            a.step = 'releasing';
            a.t = 0;
          }
          break;
        }

        case 'releasing': {
          const e = advance(0.28);
          a.armOpen = e;
          if (a.heldId) {
            const home = getSlotWorld(a.heldId);
            a.gripY = THREE.MathUtils.lerp(home.y + 1.125 * layoutScale, 6.3, e);
          }
          if (a.t >= 1) {
            a.heldId = null;
            if (a.targetId) {
              a.fromPos.set(a.craneX, a.gripY, a.craneZ);
              a.step = 'moving_to_target';
              a.t = 0;
            } else {
              a.step = 'idle';
              a.t = 0;
            }
          }
          break;
        }

        case 'moving_to_target': {
          if (!a.targetId) {
            a.step = 'idle';
            break;
          }
          const e = advance(0.5);
          const dest = getSlotWorld(a.targetId);
          a.craneX = THREE.MathUtils.lerp(a.fromPos.x, dest.x, e);
          a.craneZ = THREE.MathUtils.lerp(a.fromPos.z, dest.z, e);
          a.gripY = THREE.MathUtils.lerp(a.fromPos.y, 6.25, e);
          a.armOpen = 1;
          if (a.t >= 1) {
            a.step = 'lowering';
            a.t = 0;
          }
          break;
        }

        case 'lowering': {
          if (!a.targetId) break;
          const e = advance(0.32);
          const dest = getSlotWorld(a.targetId);
          a.craneX = dest.x;
          a.craneZ = dest.z;
          a.gripY = THREE.MathUtils.lerp(6.25, dest.y + 1.125 * layoutScale, e);
          if (a.t >= 1) {
            a.heldId = a.targetId;
            a.step = 'gripping';
            a.t = 0;
          }
          break;
        }

        case 'gripping': {
          const e = advance(0.2);
          a.armOpen = 1 - e;
          if (a.t >= 1 && a.heldId) {
            const dest = getSlotWorld(a.heldId);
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
          const e = advance(0.38);
          const dest = getSlotWorld(a.heldId);
          const grp = containerRefs.current[a.heldId];
          if (grp) {
            grp.position.y = THREE.MathUtils.lerp(dest.y, CLEAR_TRAVEL_Y, e);
            grp.rotation.y = THREE.MathUtils.lerp(dest.rotY, 0, e * 0.6);
            a.craneX = grp.position.x;
            a.craneZ = grp.position.z;
            a.gripY = grp.position.y + 1.125 * grp.scale.x;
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
          const e = advance(0.58);
          const grp = containerRefs.current[a.heldId];
          if (grp) {
            grp.position.lerpVectors(a.fromPos, CENTER_DISPLAY_POS, e);
            grp.rotation.y = THREE.MathUtils.lerp(a.fromRotY, 0, e);
            const sc = THREE.MathUtils.lerp(a.fromScale, centerScale, e);
            grp.scale.setScalar(sc);
            a.craneX = grp.position.x;
            a.craneZ = grp.position.z;
            a.gripY = grp.position.y + 1.125 * sc;
          }
          if (a.t >= 1) {
            a.step = 'opening';
            a.t = 0;
          }
          break;
        }

        case 'opening': {
          const e = advance(0.5);
          a.doorOpen = e;
          if (!a.revealedSent && a.t >= 0.85 && a.heldId) {
            a.revealedSent = true;
            onRevealed(a.heldId);
          }
          if (a.t >= 1) {
            a.step = 'open';
          }
          break;
        }

        case 'open': {
          // Keep doors open & crane docked on top
          a.doorOpen = 1;
          break;
        }
      }

      // Apply door rotation to currently held container
      if (a.heldId) {
        const lDoor = leftDoorRefs.current[a.heldId];
        const rDoor = rightDoorRefs.current[a.heldId];
        const swing = a.doorOpen * 1.98; // ~113 deg outward
        if (lDoor) lDoor.rotation.y = -swing;
        if (rDoor) rDoor.rotation.y = swing;
      }
    }

    // Update mechanical crane transforms
    if (carriageRef.current) {
      carriageRef.current.position.set(a.craneX, RAIL_Y, a.craneZ);
    }
    if (gripHeadRef.current) {
      gripHeadRef.current.position.set(a.craneX, a.gripY, a.craneZ);
    }
    if (rodRef.current) {
      const rodLength = Math.max(0.3, RAIL_Y - a.gripY);
      rodRef.current.position.set(a.craneX, a.gripY + rodLength / 2, a.craneZ);
      rodRef.current.scale.set(1, rodLength, 1);
    }
    const armOffset = 1.65 + a.armOpen * 0.42;
    if (leftArmRef.current) leftArmRef.current.position.x = -armOffset;
    if (rightArmRef.current) rightArmRef.current.position.x = armOffset;
  });

  // Camera framing adapts cleanly across desktop, laptop, tablet, and mobile
  const cameraTarget: CameraTarget = useMemo(() => {
    if (isMobile) return { position: [0, 3.8, 22.5], lookAt: [0, 2.2, 0], fov: 44 };
    if (isTablet) return { position: [0, 3.6, 18.8], lookAt: [0, 2.2, 0], fov: 42 };
    return { position: [0, 3.5, 16.5], lookAt: [0, 2.2, 0], fov: 40 };
  }, [isMobile, isTablet]);

  const portfolioFontSize = isMobile ? 2.15 : isTablet ? 3.1 : 3.85;

  return (
    <>
      <color attach="background" args={['#F7F1E8']} />
      <fog attach="fog" args={['#F7F1E8', 24, 52]} />
      <CameraController getTarget={() => cameraTarget} />
      <StudioLighting intensity={1} />

      {/* Enormous PORTFOLIO typography behind the seven containers */}
      <Text
        position={[0, 3.15, -6.2]}
        fontSize={portfolioFontSize}
        color="#DFD3BF"
        letterSpacing={0.14}
        anchorX="center"
        anchorY="middle"
        fontWeight={700}
      >
        PORTFOLIO
      </Text>

      {/* Architectural warm-ivory depot floor + faint technical grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[80, 50]} />
        <meshStandardMaterial color="#F3EBDF" roughness={0.92} metalness={0.04} />
      </mesh>
      <gridHelper args={[36, 36, '#D6C6AE', '#EAE0D0']} position={[0, 0.002, 0]} />
      <ContactShadows position={[0, 0.004, 0]} opacity={0.32} scale={28} blur={2.4} far={7} color="#7A6A55" />

      {/* Pearl-white & champagne-gold gantry frame + horizontal overhead rail */}
      <group>
        {/* Horizontal overhead twin rail */}
        <mesh position={[0, RAIL_Y + 0.16, 0]} castShadow>
          <boxGeometry args={[18.8, 0.24, 0.38]} />
          <meshStandardMaterial color="#FAF6F0" metalness={0.35} roughness={0.35} />
        </mesh>
        <mesh position={[0, RAIL_Y + 0.02, 0]}>
          <boxGeometry args={[18.8, 0.06, 0.44]} />
          <meshStandardMaterial color="#B99A6A" metalness={0.78} roughness={0.28} />
        </mesh>
        {/* Left & right A-frame gantry columns */}
        {[-9.3, 9.3].map((x, i) => (
          <group key={`gantry-col-${i}`} position={[x, 0, 0]}>
            <mesh position={[0, RAIL_Y / 2, -0.45]} rotation={[0.05, 0, 0]} castShadow>
              <boxGeometry args={[0.24, RAIL_Y + 0.3, 0.24]} />
              <meshStandardMaterial color="#FAF6F0" metalness={0.3} roughness={0.4} />
            </mesh>
            <mesh position={[0, RAIL_Y / 2, 0.45]} rotation={[-0.05, 0, 0]} castShadow>
              <boxGeometry args={[0.24, RAIL_Y + 0.3, 0.24]} />
              <meshStandardMaterial color="#FAF6F0" metalness={0.3} roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.12, 0]} castShadow>
              <boxGeometry args={[0.7, 0.24, 1.4]} />
              <meshStandardMaterial color="#B99A6A" metalness={0.75} roughness={0.3} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Moving crane carriage + wheels */}
      <group ref={carriageRef} position={[0, RAIL_Y, 0.4]}>
        <mesh castShadow>
          <boxGeometry args={[1.6, 0.34, 0.86]} />
          <meshStandardMaterial color="#FAF6F0" metalness={0.38} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[1.2, 0.08, 0.6]} />
          <meshStandardMaterial color="#B99A6A" metalness={0.8} roughness={0.26} />
        </mesh>
        {/* 4 Industrial wheels */}
        {[
          [-0.6, 0.22, 0.32],
          [0.6, 0.22, 0.32],
          [-0.6, 0.22, -0.32],
          [0.6, 0.22, -0.32],
        ].map(([wx, wy, wz], idx) => (
          <mesh key={`wheel-${idx}`} position={[wx, wy, wz]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.13, 0.13, 0.08, 16]} />
            <meshStandardMaterial color="#45413D" metalness={0.7} roughness={0.35} />
          </mesh>
        ))}
      </group>

      {/* Telescoping suspension rod */}
      <mesh ref={rodRef} position={[0, 7, 0.4]} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 1, 14]} />
        <meshStandardMaterial color="#B99A6A" metalness={0.82} roughness={0.24} />
      </mesh>

      {/* Mechanical grip head & two articulated gripping arms */}
      <group ref={gripHeadRef} position={[0, 6.4, 0.4]}>
        {/* Spreader beam */}
        <mesh position={[0, 0.16, 0]} castShadow>
          <boxGeometry args={[3.5, 0.18, 0.55]} />
          <meshStandardMaterial color="#FAF6F0" metalness={0.35} roughness={0.34} />
        </mesh>
        <mesh position={[0, 0.27, 0]}>
          <boxGeometry args={[1.1, 0.12, 0.42]} />
          <meshStandardMaterial color="#B99A6A" metalness={0.8} roughness={0.26} />
        </mesh>
        {/* Left grip arm */}
        <group ref={leftArmRef} position={[-2.07, -0.02, 0]}>
          <mesh position={[0, 0, 0]} castShadow>
            <boxGeometry args={[0.14, 0.42, 0.52]} />
            <meshStandardMaterial color="#B99A6A" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0.12, -0.18, 0]}>
            <boxGeometry args={[0.24, 0.08, 0.48]} />
            <meshStandardMaterial color="#45413D" metalness={0.65} roughness={0.38} />
          </mesh>
        </group>
        {/* Right grip arm */}
        <group ref={rightArmRef} position={[2.07, -0.02, 0]}>
          <mesh position={[0, 0, 0]} castShadow>
            <boxGeometry args={[0.14, 0.42, 0.52]} />
            <meshStandardMaterial color="#B99A6A" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[-0.12, -0.18, 0]}>
            <boxGeometry args={[0.24, 0.08, 0.48]} />
            <meshStandardMaterial color="#45413D" metalness={0.65} roughness={0.38} />
          </mesh>
        </group>
      </group>

      {/* Exactly seven foreground shipping containers */}
      {DEPOT_LAYOUT.map((slot) => {
        const meta = CONTAINERS.find((c) => c.id === slot.id)!;
        const isHovered = hoveredId === slot.id;
        const isSelected = active === slot.id;

        return (
          <group
            key={slot.id}
            ref={(el) => {
              containerRefs.current[slot.id] = el;
            }}
            position={[slot.pos[0] * layoutScale, slot.pos[1], slot.pos[2]]}
            rotation={[0, slot.rotY, 0]}
            scale={layoutScale}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(slot.id);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredId(slot.id);
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              setHoveredId((prev) => (prev === slot.id ? null : prev));
              document.body.style.cursor = 'auto';
            }}
          >
            <ShippingContainerMesh
              color={meta.color}
              indexLabel={meta.index}
              title={meta.label}
              hovered={isHovered}
              selected={isSelected}
              leftDoorRef={(el) => {
                leftDoorRefs.current[slot.id] = el;
              }}
              rightDoorRef={(el) => {
                rightDoorRefs.current[slot.id] = el;
              }}
            />
            {isHovered && !isSelected && (
              <Html center position={[0, 1.48, 0]} distanceFactor={14}>
                <div className="pointer-events-none px-3 py-1 bg-pearl/95 border border-champagne/60 shadow-sm whitespace-nowrap text-[10px] uppercase tracking-[0.22em] text-charcoal">
                  {meta.index} · Open {meta.label}
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </>
  );
}

export function PortfolioDepotScene() {
  const { active, revealed, setActive, markRevealed, reducedMotion } = useStudio();

  return (
    <div className="fixed inset-0 bg-[#F7F1E8]">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 3.5, 16.5], fov: 40 }}
        className="!absolute inset-0"
      >
        <DepotStage
          active={active}
          reducedMotion={reducedMotion}
          onRevealed={markRevealed}
          onSelect={(id) => setActive(id)}
        />
      </Canvas>

      {/* Bottom contextual bar on main deck */}
      {!active && !revealed && (
        <div className="fixed bottom-5 inset-x-0 z-20 flex flex-col items-center gap-2 pointer-events-none px-4">
          <p className="text-[10px] sm:text-xs uppercase tracking-[0.28em] text-charcoal bg-pearl/90 border border-champagne/40 px-4 py-2 shadow-sm text-center">
            Select any of the 7 shipping containers to engage the overhead crane
          </p>
        </div>
      )}
    </div>
  );
}
