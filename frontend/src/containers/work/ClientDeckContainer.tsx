import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { Baked } from '@/three/Baked';
import type { ClientRow } from '@/lib/data';
import {
  CLIENT_CONTAINER_DIMS,
  MARITIME_CLIENT_PALETTE,
  getClientDeckLevel,
  getClientDisplayName,
  isBoxedBrand,
} from './workConfig';

const LIVE = { live: true };

export type ContainerAnimPhase = 'idle' | 'presenting' | 'open' | 'returning';

/**
 * Shared procedural corrugated steel bump map for all 10 primary client containers.
 */
let sharedCorrugationBump: THREE.CanvasTexture | null = null;
function getSharedCorrugationBump(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (sharedCorrugationBump) return sharedCorrugationBump;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#7E7E7E';
  ctx.fillRect(0, 0, 512, 256);

  // Crisp, deep industrial vertical corrugated steel ribs with realistic highlight/shadow ridges
  for (let x = 14; x < 498; x += 16) {
    const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, '#1C1C1C');
    grad.addColorStop(0.22, '#F0F0F0');
    grad.addColorStop(0.76, '#E4E4E4');
    grad.addColorStop(1, '#181818');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 16, 16, 224);
  }

  // Heavy top & bottom header box-beams
  ctx.fillStyle = '#F2F2F2';
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 240, 512, 16);
  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 16, 512, 3);
  ctx.fillRect(0, 237, 512, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  sharedCorrugationBump = tex;
  return tex;
}

// Shared static geometries & structural materials reused across all 10 ClientDeckContainer instances
// (reduces ~240 per-container GPU geometry/material allocations to 1 shared set)
const { length: CL, height: CH, width: CW } = CLIENT_CONTAINER_DIMS;
const DOOR_HALF_W = CW * 0.46;
const DOOR_H = CH - 0.16;

const SHARED_GEO = {
  floor: new THREE.BoxGeometry(CL, 0.11, CW),
  roof: new THREE.BoxGeometry(CL, 0.11, CW),
  sideWall: new THREE.BoxGeometry(CL, CH, 0.11),
  rearWall: new THREE.BoxGeometry(0.11, CH, CW),
  jamb: new THREE.BoxGeometry(0.12, CH, 0.12),
  topRail: new THREE.BoxGeometry(CL + 0.02, 0.07, 0.09),
  botRail: new THREE.BoxGeometry(CL + 0.02, 0.06, 0.08),
  corner: new THREE.BoxGeometry(0.18, 0.18, 0.18),
  door: new THREE.BoxGeometry(0.08, DOOR_H, DOOR_HALF_W),
  rod: new THREE.CylinderGeometry(0.018, 0.018, DOOR_H * 0.92, 8),
  handle: new THREE.BoxGeometry(0.02, 0.035, 0.12),
  hinge: new THREE.CylinderGeometry(0.026, 0.026, 0.095, 8),
  roofPlate: new THREE.PlaneGeometry(CL * 0.88, CW * 0.84),
  sidePlate: new THREE.PlaneGeometry(CL * 0.88, CH * 0.82),
};

const HINGE_YS: readonly number[] = [-0.58, -0.2, 0.2, 0.58];

const SHARED_MAT = {
  floor: new THREE.MeshStandardMaterial({ color: '#5C442C', roughness: 0.78, metalness: 0.1 }),
  botRail: new THREE.MeshStandardMaterial({ color: '#1F2730', metalness: 0.55, roughness: 0.42 }),
  corner: new THREE.MeshStandardMaterial({ color: '#252E38', metalness: 0.72, roughness: 0.32 }),
  rod: new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.85, roughness: 0.24 }),
  handle: new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.65, roughness: 0.35 }),
  railIdle: new THREE.MeshStandardMaterial({
    color: '#C99B3B',
    metalness: 0.78,
    roughness: 0.28,
    emissive: '#000000',
    emissiveIntensity: 0,
  }),
  railActive: new THREE.MeshStandardMaterial({
    color: '#F3CD75',
    metalness: 0.78,
    roughness: 0.28,
    emissive: '#D4A63D',
    emissiveIntensity: 0.35,
  }),
};

const CORNER_POSITIONS: ReadonlyArray<readonly [number, number, number]> = [
  [-CL / 2 + 0.08, -CH / 2 + 0.08, -CW / 2 + 0.08],
  [-CL / 2 + 0.08, -CH / 2 + 0.08, CW / 2 - 0.08],
  [-CL / 2 + 0.08, CH / 2 - 0.08, -CW / 2 + 0.08],
  [-CL / 2 + 0.08, CH / 2 - 0.08, CW / 2 - 0.08],
  [CL / 2 - 0.08, -CH / 2 + 0.08, -CW / 2 + 0.08],
  [CL / 2 - 0.08, -CH / 2 + 0.08, CW / 2 - 0.08],
  [CL / 2 - 0.08, CH / 2 - 0.08, -CW / 2 + 0.08],
  [CL / 2 - 0.08, CH / 2 - 0.08, CW / 2 - 0.08],
];

/**
 * High-contrast maritime container stencil plate (roof & side walls).
 * Preserves the signature double-framed gold box for Client #10 ("15 AD").
 */
function createClientStencilTexture(
  indexNum: number,
  displayName: string,
  boxed: boolean,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 340;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 768, 340);

  // Subtle dark-tinted contrast scrim so Warm Ivory & Antique Gold lettering stays crisp
  // on every vibrant paint finish (Golden Yellow, Turquoise, Sea Green, Burnt Orange, etc.)
  ctx.fillStyle = 'rgba(14, 12, 16, 0.52)';
  ctx.fillRect(24, 24, 720, 292);
  ctx.strokeStyle = 'rgba(243, 205, 117, 0.85)';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 720, 292);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = '700 40px "Anek Latin Variable", sans-serif';
  ctx.fillStyle = '#F5D576';
  ctx.fillText(String(indexNum).padStart(2, '0'), 54, 72);

  ctx.textAlign = 'right';
  ctx.font = '600 24px "Anek Latin Variable", sans-serif';
  ctx.fillStyle = 'rgba(255, 248, 235, 0.92)';
  ctx.fillText(`SLSU 03${String(indexNum).padStart(2, '0')}`, 714, 72);

  ctx.textAlign = 'center';

  if (boxed) {
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(14, 22, 36, 0.92)';
    ctx.fillRect(204, 112, 360, 164);
    ctx.strokeStyle = '#F5D576';
    ctx.lineWidth = 9;
    ctx.strokeRect(204, 112, 360, 164);
    ctx.strokeStyle = '#FFF8EB';
    ctx.lineWidth = 3;
    ctx.strokeRect(220, 128, 328, 132);

    ctx.font = '700 88px "Anek Latin Variable", sans-serif';
    ctx.fillStyle = '#FFF8EB';
    ctx.fillText('15 AD', 384, 198);
  } else {
    const words = displayName.toUpperCase().split(' ');
    let fontSize = 58;
    let lines: string[] = [];
    while (fontSize >= 38) {
      ctx.font = `700 ${fontSize}px "Anek Latin Variable", sans-serif`;
      lines = [];
      let cur = '';
      for (const w of words) {
        const next = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(next).width > 620 && cur) {
          lines.push(cur);
          cur = w;
        } else {
          cur = next;
        }
      }
      if (cur) lines.push(cur);
      if (lines.length <= 2) break;
      fontSize -= 5;
    }
    const lh = Math.round(fontSize * 1.18);
    const startY = 202 - ((lines.length - 1) * lh) / 2;
    ctx.fillStyle = '#FFF8EB';
    lines.forEach((line, i) => ctx.fillText(line, 384, startY + i * lh));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function easeInOutCubic(u: number): number {
  const c = Math.min(Math.max(u, 0), 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

interface ClientDeckContainerProps {
  client: ClientRow;
  index: number;
  deckPosition: readonly [number, number, number];
  phase: ContainerAnimPhase;
  selectionLocked: boolean;
  reducedMotion: boolean;
  presentationAnchorRef: React.MutableRefObject<THREE.Vector3>;
  onSelect: (client: ClientRow) => void;
  onDoorsOpened: (clientId: string) => void;
  onReturnedToDeck: (clientId: string) => void;
}

/**
 * Primary Interactive Client Shipping Container (1 of 10).
 *
 * Stability guarantees:
 * - World transform (position/rotation/scale) is owned exclusively by refs + useFrame,
 *   NEVER passed as a JSX `position` prop that resets on hover or parent re-renders.
 * - Shared geometries & structural materials eliminate redundant GPU allocations across the 10 bays.
 */
export const ClientDeckContainer = memo(function ClientDeckContainer({
  client,
  index,
  deckPosition,
  phase,
  selectionLocked,
  reducedMotion,
  presentationAnchorRef,
  onSelect,
  onDoorsOpened,
  onReturnedToDeck,
}: ClientDeckContainerProps) {
  const { camera } = useThree();
  const [hovered, setHovered] = useState(false);
  const hoveredRef = useRef(false);

  const rootRef = useRef<THREE.Group>(null);
  const leftDoorRef = useRef<THREE.Group>(null);
  const rightDoorRef = useRef<THREE.Group>(null);

  // Persistent animation state (zero React re-renders inside useFrame)
  const animRef = useRef({
    moveProgress: 0,
    doorProgress: 0,
    openSent: false,
    returnSent: false,
    hoverLift: 0,
    hoverScale: 0,
  });

  // Pre-allocated scratch vectors (zero per-frame allocations)
  const homeVec = useRef(new THREE.Vector3(deckPosition[0], deckPosition[1], deckPosition[2]));
  const tmpPos = useRef(new THREE.Vector3());

  // Set exact initial bay coordinates synchronously before first paint (never overwrites during animation)
  useLayoutEffect(() => {
    homeVec.current.set(deckPosition[0], deckPosition[1], deckPosition[2]);
    if (rootRef.current && phase === 'idle' && animRef.current.moveProgress === 0) {
      rootRef.current.position.copy(homeVec.current);
      rootRef.current.rotation.set(0, 0, 0);
      rootRef.current.scale.setScalar(1);
    }
  }, [deckPosition, phase]);

  // Reset completion guards on phase transitions
  useEffect(() => {
    if (phase === 'presenting') {
      animRef.current.openSent = false;
      animRef.current.returnSent = false;
    } else if (phase === 'returning') {
      animRef.current.returnSent = false;
    } else if (phase === 'idle') {
      animRef.current.openSent = false;
      animRef.current.returnSent = false;
    }
  }, [phase]);

  // Cleanup pointer cursor on unmount only if this container held hover
  useEffect(() => {
    return () => {
      if (hoveredRef.current) {
        hoveredRef.current = false;
        document.body.style.cursor = 'auto';
      }
    };
  }, []);

  const color = MARITIME_CLIENT_PALETTE[index % MARITIME_CLIENT_PALETTE.length];
  const boxed = isBoxedBrand(client.name, client.slug);
  const displayName = getClientDisplayName(client);
  const deckLevel = getClientDeckLevel(index);
  const bumpTex = useMemo(() => getSharedCorrugationBump(), []);
  const stencilTex = useMemo(
    () => createClientStencilTexture(index + 1, displayName, boxed),
    [index, displayName, boxed],
  );

  // Per-container painted-metal steel materials (realistic daylight specular & deep corrugation)
  const paintMats = useMemo(() => {
    const roof = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.44,
      metalness: 0.24,
      bumpMap: bumpTex ?? undefined,
      bumpScale: 0.06,
    });
    const wall = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.42,
      metalness: 0.26,
      bumpMap: bumpTex ?? undefined,
      bumpScale: 0.088,
    });
    const solid = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.44,
      metalness: 0.28,
    });
    return { roof, wall, solid };
  }, [color, bumpTex]);

  const stencilMat = useMemo(() => {
    if (!stencilTex) return null;
    return new THREE.MeshStandardMaterial({
      map: stencilTex,
      transparent: true,
      roughness: 0.36,
    });
  }, [stencilTex]);

  useEffect(() => {
    return () => {
      paintMats.roof.dispose();
      paintMats.wall.dispose();
      paintMats.solid.dispose();
    };
  }, [paintMats]);

  useEffect(() => {
    return () => {
      stencilMat?.dispose();
      stencilTex?.dispose();
    };
  }, [stencilMat, stencilTex]);

  const { length: L, height: H, width: W } = CLIENT_CONTAINER_DIMS;
  const isEngaged = phase !== 'idle';
  const showInterior = isEngaged;
  const canHover = !selectionLocked && phase === 'idle';
  const highlightActive = (hovered && canHover) || isEngaged;

  useFrame((_, rawDelta) => {
    const group = rootRef.current;
    if (!group) return;
    const dt = Math.min(rawDelta, 0.05);
    const anim = animRef.current;

    if (phase === 'presenting' || phase === 'open') {
      if (reducedMotion) {
        anim.moveProgress = 1;
        anim.doorProgress = 1;
        if (!anim.openSent) {
          anim.openSent = true;
          onDoorsOpened(client.id);
        }
      } else {
        anim.moveProgress = Math.min(1, anim.moveProgress + dt * 1.42);
        if (anim.moveProgress >= 0.68) {
          anim.doorProgress = Math.min(1, anim.doorProgress + dt * 1.9);
        }
        if (anim.moveProgress >= 0.99 && anim.doorProgress >= 0.92 && !anim.openSent) {
          anim.openSent = true;
          onDoorsOpened(client.id);
        }
      }
    } else if (phase === 'returning') {
      if (reducedMotion) {
        anim.doorProgress = 0;
        anim.moveProgress = 0;
        if (!anim.returnSent) {
          anim.returnSent = true;
          onReturnedToDeck(client.id);
        }
      } else {
        if (anim.doorProgress > 0) {
          anim.doorProgress = Math.max(0, anim.doorProgress - dt * 2.4);
        }
        if (anim.doorProgress <= 0.25) {
          anim.moveProgress = Math.max(0, anim.moveProgress - dt * 1.55);
        }
        if (anim.doorProgress <= 0.01 && anim.moveProgress <= 0.01 && !anim.returnSent) {
          anim.doorProgress = 0;
          anim.moveProgress = 0;
          anim.returnSent = true;
          onReturnedToDeck(client.id);
        }
      }
    } else {
      anim.moveProgress = 0;
      anim.doorProgress = 0;
    }

    // Smooth, damped hover elevation & scale (read from ref to prevent render-snap oscillation)
    const isHoveredNow = hoveredRef.current && canHover;
    const targetHoverLift = isHoveredNow ? 0.16 : 0;
    const targetHoverScale = isHoveredNow ? 0.025 : 0;
    const damp = Math.min(1, dt * 10);
    anim.hoverLift = THREE.MathUtils.lerp(anim.hoverLift, targetHoverLift, damp);
    anim.hoverScale = THREE.MathUtils.lerp(anim.hoverScale, targetHoverScale, damp);

    const moveEased = easeInOutCubic(anim.moveProgress);
    const targetAnchor = presentationAnchorRef.current;
    const liftArcHeight = deckLevel === 'lower' ? 2.85 : 2.35;
    tmpPos.current.lerpVectors(homeVec.current, targetAnchor, moveEased);
    tmpPos.current.y += Math.sin(moveEased * Math.PI) * liftArcHeight + anim.hoverLift;
    group.position.copy(tmpPos.current);

    if (moveEased > 0.0001) {
      const dx = camera.position.x - targetAnchor.x;
      const dz = camera.position.z - targetAnchor.z;
      const targetYaw = Math.atan2(-dz, dx) - 0.28;
      const targetPitch = 0.04 * moveEased;
      group.rotation.set(0, THREE.MathUtils.lerp(0, targetYaw, moveEased), targetPitch);
    } else {
      group.rotation.set(0, 0, 0);
    }

    const scale = THREE.MathUtils.lerp(1, 1.32, moveEased) + anim.hoverScale;
    group.scale.setScalar(scale);

    const doorEased = easeInOutCubic(anim.doorProgress);
    const swingAngle = doorEased * 2.05;
    if (leftDoorRef.current) leftDoorRef.current.rotation.y = swingAngle;
    if (rightDoorRef.current) rightDoorRef.current.rotation.y = -swingAngle;
  });

  const topRailMat = highlightActive ? SHARED_MAT.railActive : SHARED_MAT.railIdle;

  return (
    <group
      ref={rootRef}
      onClick={(e) => {
        e.stopPropagation();
        if (!selectionLocked && phase === 'idle') {
          onSelect(client);
        }
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (canHover) {
          hoveredRef.current = true;
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={() => {
        if (hoveredRef.current) {
          hoveredRef.current = false;
          setHovered(false);
          document.body.style.cursor = 'auto';
        }
      }}
    >
      <Baked bakeKey={color}>
      {/* ==================== HOLLOW STRUCTURAL SHELL (5 WALLS; +X OPEN FOR HINGED DOORS) ==================== */}
      <mesh
        position={[0, -H / 2 + 0.055, 0]}
        geometry={SHARED_GEO.floor}
        material={SHARED_MAT.floor}
        castShadow
        receiveShadow
      />
      <mesh
        position={[0, H / 2 - 0.055, 0]}
        geometry={SHARED_GEO.roof}
        material={paintMats.roof}
        castShadow
        receiveShadow
      />
      <mesh
        position={[0, 0, W / 2 - 0.055]}
        geometry={SHARED_GEO.sideWall}
        material={paintMats.wall}
        castShadow
        receiveShadow
      />
      <mesh
        position={[0, 0, -W / 2 + 0.055]}
        geometry={SHARED_GEO.sideWall}
        material={paintMats.wall}
        castShadow
        receiveShadow
      />
      <mesh
        position={[-L / 2 + 0.055, 0, 0]}
        geometry={SHARED_GEO.rearWall}
        material={paintMats.solid}
        castShadow
        receiveShadow
      />

      {/* Front Door Frame Jambs (+X) */}
      <mesh
        position={[L / 2 - 0.055, 0, -W / 2 + 0.06]}
        geometry={SHARED_GEO.jamb}
        material={paintMats.solid}
      />
      <mesh
        position={[L / 2 - 0.055, 0, W / 2 - 0.06]}
        geometry={SHARED_GEO.jamb}
        material={paintMats.solid}
      />

      {/* Top & Bottom Longitudinal Structural Steel Rails */}
      {[-W / 2 + 0.04, W / 2 - 0.04].map((rz, idx) => (
        <group key={`rails-${idx}`}>
          <mesh position={[0, H / 2 + 0.01, rz]} geometry={SHARED_GEO.topRail} material={topRailMat} userData={LIVE} />
          <mesh
            position={[0, -H / 2 - 0.005, rz]}
            geometry={SHARED_GEO.botRail}
            material={SHARED_MAT.botRail}
          />
        </group>
      ))}

      {/* 8 Industrial ISO Steel Corner Castings */}
      {CORNER_POSITIONS.map((pos, cIdx) => (
        <mesh
          key={`corner-${cIdx}`}
          position={[pos[0], pos[1], pos[2]]}
          geometry={SHARED_GEO.corner}
          material={SHARED_MAT.corner}
        />
      ))}

      </Baked>

      {/* ==================== HINGED DOUBLE CARGO DOORS (+X END) ==================== */}
      {/* Left Door (-Z Hinge Pivot) */}
      <group ref={leftDoorRef} position={[L / 2 - 0.03, 0, -W / 2 + 0.08]}>
        <Baked bakeKey={color}>
        <mesh
          position={[0, 0, DOOR_HALF_W / 2]}
          geometry={SHARED_GEO.door}
          material={paintMats.solid}
          castShadow
        />
        {HINGE_YS.map((hy, hIdx) => (
          <mesh
            key={`lhinge-${hIdx}`}
            position={[0.045, hy, 0.02]}
            geometry={SHARED_GEO.hinge}
            material={SHARED_MAT.corner}
          />
        ))}
        {[DOOR_HALF_W * 0.36, DOOR_HALF_W * 0.72].map((rz, rIdx) => (
          <group key={`lrod-${rIdx}`} position={[0.055, 0, rz]}>
            <mesh geometry={SHARED_GEO.rod} material={SHARED_MAT.rod} />
            <mesh position={[0.02, -0.22, 0.05]} geometry={SHARED_GEO.handle} material={SHARED_MAT.handle} />
          </group>
        ))}
        </Baked>
      </group>

      {/* Right Door (+Z Hinge Pivot) */}
      <group ref={rightDoorRef} position={[L / 2 - 0.03, 0, W / 2 - 0.08]}>
        <Baked bakeKey={color}>
        <mesh
          position={[0, 0, -DOOR_HALF_W / 2]}
          geometry={SHARED_GEO.door}
          material={paintMats.solid}
          castShadow
        />
        {HINGE_YS.map((hy, hIdx) => (
          <mesh
            key={`rhinge-${hIdx}`}
            position={[0.045, hy, -0.02]}
            geometry={SHARED_GEO.hinge}
            material={SHARED_MAT.corner}
          />
        ))}
        {[-DOOR_HALF_W * 0.36, -DOOR_HALF_W * 0.72].map((rz, rIdx) => (
          <group key={`rrod-${rIdx}`} position={[0.055, 0, rz]}>
            <mesh geometry={SHARED_GEO.rod} material={SHARED_MAT.rod} />
            <mesh position={[0.02, -0.22, -0.05]} geometry={SHARED_GEO.handle} material={SHARED_MAT.handle} />
          </group>
        ))}
        </Baked>
      </group>

      {/* ==================== LIT STUDIO CARGO INTERIOR (RENDERED WHEN OPENING/OPEN) ==================== */}
      {showInterior && (
        <group>
          <mesh position={[-L / 2 + 0.15, 0, 0]}>
            <boxGeometry args={[0.04, H - 0.24, W - 0.24]} />
            <meshStandardMaterial color="#4A0D16" emissive="#7A2A18" emissiveIntensity={0.5} roughness={0.55} />
          </mesh>
          <mesh position={[0.2, H / 2 - 0.14, 0]}>
            <boxGeometry args={[L * 0.65, 0.04, 0.2]} />
            <meshStandardMaterial color="#FFF3CC" emissive="#F3CD75" emissiveIntensity={3} />
          </mesh>
          <mesh position={[-0.75, -H / 2 + 0.42, -0.28]}>
            <boxGeometry args={[0.95, 0.62, 0.68]} />
            <meshStandardMaterial color="#C69C6D" roughness={0.76} />
          </mesh>
          <mesh position={[-0.45, -H / 2 + 0.36, 0.36]}>
            <boxGeometry args={[0.82, 0.5, 0.62]} />
            <meshStandardMaterial color="#232B35" metalness={0.45} roughness={0.38} />
          </mesh>
          <mesh position={[0.45, -H / 2 + 0.32, -0.24]}>
            <boxGeometry args={[0.66, 0.42, 0.56]} />
            <meshStandardMaterial color="#710F1B" roughness={0.48} />
          </mesh>
          <mesh position={[0.45, -H / 2 + 0.54, -0.24]}>
            <boxGeometry args={[0.68, 0.04, 0.58]} />
            <meshStandardMaterial color="#D4A63D" metalness={0.82} roughness={0.24} />
          </mesh>
        </group>
      )}

      {/* ==================== CLIENT IDENTIFICATION STENCILS (ROOF + BOTH LONG SIDES) ==================== */}
      {stencilMat && (
        <>
          <mesh
            position={[0, H / 2 + 0.015, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            geometry={SHARED_GEO.roofPlate}
            material={stencilMat}
          />
          <mesh
            position={[0, 0, W / 2 + 0.015]}
            geometry={SHARED_GEO.sidePlate}
            material={stencilMat}
          />
          <mesh
            position={[0, 0, -W / 2 - 0.015]}
            rotation={[0, Math.PI, 0]}
            geometry={SHARED_GEO.sidePlate}
            material={stencilMat}
          />
        </>
      )}

      {/* Subtle Royal Crimson & Antique Gold Hover Badge */}
      {hovered && canHover && (
        <Html center position={[0, H / 2 + 0.85, 0]} distanceFactor={18} style={{ pointerEvents: 'none' }}>
          <div className="pointer-events-none px-3.5 py-1.5 bg-[#180609]/95 border border-[#D4A63D] shadow-[0_10px_30px_rgba(0,0,0,0.65)] whitespace-nowrap text-[13px] uppercase tracking-[0.06em] text-[#F5EBDD] font-semibold flex items-center gap-2 rounded-sm">
            <span className="text-[#F3CD75]">{String(index + 1).padStart(2, '0')}</span>
            <span className={boxed ? 'px-1.5 py-0.5 border border-[#F3CD75]' : ''}>
              {displayName}
            </span>
            <span className="text-[13px] text-[#D4A63D]/90">
              · {deckLevel === 'upper' ? 'Upper' : 'Lower'}
            </span>
          </div>
        </Html>
      )}
    </group>
  );
});
