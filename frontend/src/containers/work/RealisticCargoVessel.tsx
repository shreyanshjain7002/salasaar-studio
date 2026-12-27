import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { Baked } from '@/three/Baked';
import {
  BACKGROUND_CARGO_PALETTE,
  CLIENT_BAY_XS,
  LOWER_LEVEL_Y,
  UPPER_ROW_Z,
} from './workConfig';

/**
 * Generates a realistic naval hull planform Shape:
 * - Elongated parallel midbody
 * - Smoothly curved, pointed flared bow (+X)
 * - Authentic curved transom stern (-X)
 */
function createHullPlanformShape(
  halfLength: number,
  halfBeam: number,
  bowStart: number,
  sternStart: number,
  sternHalfWidth: number,
): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(halfLength, 0);
  shape.bezierCurveTo(
    halfLength - 1.8,
    halfBeam * 0.56,
    bowStart + 2.8,
    halfBeam * 0.98,
    bowStart,
    halfBeam,
  );
  shape.lineTo(sternStart, halfBeam);
  shape.bezierCurveTo(
    sternStart - 3.6,
    halfBeam * 0.96,
    -halfLength + 1.4,
    sternHalfWidth * 1.15,
    -halfLength,
    sternHalfWidth,
  );
  shape.lineTo(-halfLength, -sternHalfWidth);
  shape.bezierCurveTo(
    -halfLength + 1.4,
    -sternHalfWidth * 1.15,
    sternStart - 3.6,
    -halfBeam * 0.96,
    sternStart,
    -halfBeam,
  );
  shape.lineTo(bowStart, -halfBeam);
  shape.bezierCurveTo(
    bowStart + 2.8,
    -halfBeam * 0.98,
    halfLength - 1.8,
    -halfBeam * 0.56,
    halfLength,
    0,
  );
  return shape;
}

/**
 * Procedural welded marine hull-plating bump texture for subtle painted-steel realism.
 */
function createMarineHullPlateBump(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle horizontal & vertical welded hull plate seams
  ctx.strokeStyle = '#6A6A6A';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < 128; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural corrugated steel bump texture for instanced background cargo containers.
 */
function createCargoCorrugationBump(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 128);

  for (let x = 0; x < 256; x += 12) {
    const grad = ctx.createLinearGradient(x, 0, x + 12, 0);
    grad.addColorStop(0, '#2A2A2A');
    grad.addColorStop(0.24, '#EAEAEA');
    grad.addColorStop(0.76, '#E0E0E0');
    grad.addColorStop(1, '#242424');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 8, 12, 112);
  }
  ctx.fillStyle = '#F2F2F2';
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillRect(0, 120, 256, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

interface CargoSlot {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  colorIdx: number;
}

/**
 * Generates realistic non-interactive cargo containers via a single InstancedMesh (1 draw call):
 * - Complete supporting layer of 5 ordinary cargo containers DIRECTLY underneath Upper-Level
 *   Clients 01–05 (at Y = 1.13, Z = -1.75) so Clients 01–05 rest flush on top at Y = 2.75.
 * - Keeps Lower-Level bays (Clients 06–10 at Y = 1.13, Z = +1.75) and the central walkway
 *   completely unobstructed from all 360 degrees.
 * - Authentic flanking outer-port, bow, and aft cargo bays for realistic ocean-vessel density.
 */
function buildBackgroundCargoLayout(): CargoSlot[] {
  const slots: CargoSlot[] = [];
  let idx = 0;

  // 1. COMPLETE SUPPORTING LAYER DIRECTLY UNDERNEATH UPPER-LEVEL CLIENTS 01–05 (5 ordinary containers)
  for (let b = 0; b < CLIENT_BAY_XS.length; b++) {
    slots.push({
      x: CLIENT_BAY_XS[b],
      y: LOWER_LEVEL_Y,
      z: UPPER_ROW_Z,
      sx: 4.2,
      sy: 1.62,
      sz: 1.82,
      colorIdx: (idx++ * 3 + b) % BACKGROUND_CARGO_PALETTE.length,
    });
  }

  // 2. Low-profile outer-port flank containers (Tier 1 only, Z = -3.85) so Clients 01–05 remain
  // completely visible from the port side during 360-degree exploration
  for (let b = 0; b < 4; b++) {
    slots.push({
      x: CLIENT_BAY_XS[b],
      y: LOWER_LEVEL_Y,
      z: -3.85,
      sx: 4.18,
      sy: 1.62,
      sz: 1.72,
      colorIdx: (idx++ * 5 + 2) % BACKGROUND_CARGO_PALETTE.length,
    });
  }

  // 3. Forward bow bay (X = 18.45, narrow 2-wide stack stepping cleanly toward forecastle)
  for (const z of [-1.05, 1.05]) {
    slots.push({
      x: 18.45,
      y: LOWER_LEVEL_Y,
      z,
      sx: 3.7,
      sy: 1.62,
      sz: 1.72,
      colorIdx: (idx++ * 3) % BACKGROUND_CARGO_PALETTE.length,
    });
  }
  slots.push({
    x: 18.45,
    y: LOWER_LEVEL_Y + 1.62,
    z: -1.05,
    sx: 3.65,
    sy: 1.62,
    sz: 1.72,
    colorIdx: (idx++ * 4) % BACKGROUND_CARGO_PALETTE.length,
  });

  // 4. Aft cargo bays behind the navigation bridge (X = -16.6 & -20.6) for 360° Post-Panamax silhouette
  for (const bx of [-16.6, -20.6]) {
    for (const bz of [-3.2, -1.1, 1.1, 3.2]) {
      if (bx === -20.6 && Math.abs(bz) > 2.5) continue;
      slots.push({
        x: bx,
        y: LOWER_LEVEL_Y,
        z: bz,
        sx: 3.65,
        sy: 1.62,
        sz: 1.72,
        colorIdx: (idx++ * 3 + 2) % BACKGROUND_CARGO_PALETTE.length,
      });
      slots.push({
        x: bx,
        y: LOWER_LEVEL_Y + 1.62,
        z: bz,
        sx: 3.65,
        sy: 1.62,
        sz: 1.72,
        colorIdx: (idx++ * 5 + 4) % BACKGROUND_CARGO_PALETTE.length,
      });
      if (bx === -16.6 && Math.abs(bz) < 2.0) {
        slots.push({
          x: bx,
          y: LOWER_LEVEL_Y + 3.24,
          z: bz,
          sx: 3.62,
          sy: 1.62,
          sz: 1.72,
          colorIdx: (idx++ * 2 + 1) % BACKGROUND_CARGO_PALETTE.length,
        });
      }
    }
  }

  return slots;
}

/**
 * Instanced background shipping containers (purely non-interactive cargo-ship density).
 */
function BackgroundCargoStacks() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const slots = useMemo(() => buildBackgroundCargoLayout(), []);
  const bumpTex = useMemo(() => createCargoCorrugationBump(), []);

  useEffect(() => {
    return () => {
      bumpTex?.dispose();
    };
  }, [bumpTex]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    slots.forEach((slot, i) => {
      dummy.position.set(slot.x, slot.y, slot.z);
      dummy.scale.set(slot.sx, slot.sy, slot.sz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(BACKGROUND_CARGO_PALETTE[slot.colorIdx]);
      mesh.setColorAt(i, color);
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [slots]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, slots.length]}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        roughness={0.48}
        metalness={0.24}
        bumpMap={bumpTex ?? undefined}
        bumpScale={0.07}
      />
    </instancedMesh>
  );
}

/**
 * Multi-level Realistic White Navigation Bridge Superstructure (-10.6 X):
 * - Clean painted white/warm-ivory multi-tier accommodation decks with crimson accent strips
 * - Panoramic dark reflective bridge windows with vertical structural mullions
 * - Exterior stepped deck balconies with white stanchion railings
 * - Orange free-fall lifeboats in white davit cradles
 * - Royal Crimson funnel with Antique Gold band & twin exhaust stacks
 * - Communications mast, rotating X/S-band radar scanners, VHF whip antennas, satcom domes & nav lights
 */
function NavigationBridgeSuperstructure({ reducedMotion }: { reducedMotion: boolean }) {
  const radarUpperRef = useRef<THREE.Mesh>(null);
  const radarLowerRef = useRef<THREE.Mesh>(null);

  useFrame((_, rawDelta) => {
    if (reducedMotion) return;
    const dt = Math.min(rawDelta, 0.05);
    if (radarUpperRef.current) radarUpperRef.current.rotation.y += dt * 1.45;
    if (radarLowerRef.current) radarLowerRef.current.rotation.y -= dt * 1.1;
  });

  const bridgeMullionZs = [-4.6, -3.45, -2.3, -1.15, 0, 1.15, 2.3, 3.45, 4.6];
  const deckLevels = [
    { y: 1.5, xFwd: 2.72, xAft: -2.72, width: 8.6, railWidth: 9.8 },
    { y: 2.8, xFwd: 2.72, xAft: -2.72, width: 8.6, railWidth: 9.8 },
    { y: 4.1, xFwd: 2.72, xAft: -2.72, width: 8.6, railWidth: 9.8 },
    { y: 5.45, xFwd: 1.97, xAft: -2.47, width: 7.8, railWidth: 8.9 },
    { y: 6.3, xFwd: 1.97, xAft: -2.47, width: 7.8, railWidth: 8.9 },
  ];

  return (
    <group position={[-10.6, 0.22, 0]}>
      {/* Deck 1–3 Main Clean White Accommodation Tower */}
      <mesh position={[0, 2.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[5.4, 4.8, 9.6]} />
        <meshStandardMaterial color="#F2EFE8" roughness={0.44} metalness={0.1} />
      </mesh>

      {/* Deck 4–5 Upper Stepped White Quarters */}
      <mesh position={[-0.25, 5.75, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.4, 2.0, 8.8]} />
        <meshStandardMaterial color="#F6F4EE" roughness={0.4} metalness={0.1} />
      </mesh>

      {/* Restrained Royal Crimson Horizontal Architectural Trim Strips on White Superstructure */}
      {[2.15, 3.5].map((sy, idx) => (
        <group key={`bridge-crimson-trim-${idx}`}>
          <mesh position={[2.72, sy, 0]}>
            <boxGeometry args={[0.04, 0.16, 4.8]} />
            <meshStandardMaterial color="#8B1220" roughness={0.42} metalness={0.16} />
          </mesh>
          <mesh position={[0, sy, 4.82]}>
            <boxGeometry args={[3.4, 0.16, 0.04]} />
            <meshStandardMaterial color="#8B1220" roughness={0.42} metalness={0.16} />
          </mesh>
          <mesh position={[0, sy, -4.82]}>
            <boxGeometry args={[3.4, 0.16, 0.04]} />
            <meshStandardMaterial color="#8B1220" roughness={0.42} metalness={0.16} />
          </mesh>
        </group>
      ))}

      {/* Deck 6 Panoramic Navigation Bridge with Full-Beam Enclosed Bridge Wings */}
      <mesh position={[0.35, 7.25, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.25, 1.18, 11.9]} />
        <meshStandardMaterial color="#FAF8F4" roughness={0.36} metalness={0.1} />
      </mesh>

      {/* Bridge Roof Overhang, Weather Visor & Safety Coaming */}
      <mesh position={[0.55, 7.9, 0]} castShadow>
        <boxGeometry args={[3.7, 0.16, 12.25]} />
        <meshStandardMaterial color="#EAE6DD" roughness={0.46} metalness={0.12} />
      </mesh>
      {/* Bridge Roof Perimeter Safety Railing */}
      <mesh position={[0.55, 8.32, 5.95]}>
        <boxGeometry args={[3.55, 0.05, 0.05]} />
        <meshStandardMaterial color="#F4F2EC" roughness={0.4} metalness={0.25} />
      </mesh>
      <mesh position={[0.55, 8.32, -5.95]}>
        <boxGeometry args={[3.55, 0.05, 0.05]} />
        <meshStandardMaterial color="#F4F2EC" roughness={0.4} metalness={0.25} />
      </mesh>
      <mesh position={[2.25, 8.32, 0]}>
        <boxGeometry args={[0.05, 0.05, 11.9]} />
        <meshStandardMaterial color="#F4F2EC" roughness={0.4} metalness={0.25} />
      </mesh>

      {/* Dark Reflective Panoramic Bridge Glazing (Forward, Aft, Port & Starboard Wings) */}
      <mesh position={[1.99, 7.34, 0]}>
        <boxGeometry args={[0.08, 0.5, 11.3]} />
        <meshStandardMaterial color="#0A1826" metalness={0.92} roughness={0.09} />
      </mesh>
      <mesh position={[-1.29, 7.34, 0]}>
        <boxGeometry args={[0.08, 0.44, 10.7]} />
        <meshStandardMaterial color="#0A1826" metalness={0.92} roughness={0.09} />
      </mesh>
      <mesh position={[0.35, 7.34, 5.96]}>
        <boxGeometry args={[2.85, 0.46, 0.06]} />
        <meshStandardMaterial color="#0A1826" metalness={0.92} roughness={0.09} />
      </mesh>
      <mesh position={[0.35, 7.34, -5.96]}>
        <boxGeometry args={[2.85, 0.46, 0.06]} />
        <meshStandardMaterial color="#0A1826" metalness={0.92} roughness={0.09} />
      </mesh>

      {/* Individual White Vertical Bridge Window Mullions (Forward & Aft) */}
      {bridgeMullionZs.map((mz, idx) => (
        <group key={`mullion-${idx}`}>
          <mesh position={[2.03, 7.34, mz]}>
            <boxGeometry args={[0.04, 0.52, 0.08]} />
            <meshStandardMaterial color="#ECE9E0" roughness={0.4} />
          </mesh>
          <mesh position={[-1.33, 7.34, mz]}>
            <boxGeometry args={[0.04, 0.46, 0.08]} />
            <meshStandardMaterial color="#ECE9E0" roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Bridge Wing Cantilever Support Struts (Port & Starboard) */}
      {[-5.25, 5.25].map((wz, idx) => (
        <mesh
          key={`wing-strut-${idx}`}
          position={[0.35, 6.32, wz]}
          rotation={[wz > 0 ? -0.42 : 0.42, 0, 0]}
        >
          <boxGeometry args={[0.28, 1.45, 0.24]} />
          <meshStandardMaterial color="#E2DDD2" roughness={0.48} />
        </mesh>
      ))}

      {/* Realistic Dark Reflective Cabin Windows, Exterior Deck Walkways & White Safety Railings */}
      {deckLevels.map((lvl, idx) => (
        <group key={`deck-lvl-${idx}`}>
          {/* Forward & Aft Cabin Window Strips (realistic dark marine glass) */}
          <mesh position={[lvl.xFwd, lvl.y, 0]}>
            <boxGeometry args={[0.05, 0.24, lvl.width]} />
            <meshStandardMaterial color="#102133" metalness={0.86} roughness={0.14} />
          </mesh>
          <mesh position={[lvl.xAft, lvl.y, 0]}>
            <boxGeometry args={[0.05, 0.24, lvl.width - 0.4]} />
            <meshStandardMaterial color="#102133" metalness={0.86} roughness={0.14} />
          </mesh>
          {/* Exterior Balcony Deck Plate */}
          <mesh position={[lvl.xFwd + 0.18, lvl.y - 0.34, 0]}>
            <boxGeometry args={[0.46, 0.08, lvl.railWidth]} />
            <meshStandardMaterial color="#E4E0D7" roughness={0.5} />
          </mesh>
          {/* Exterior Top Safety Rail & Mid-Rail */}
          <mesh position={[lvl.xFwd + 0.39, lvl.y - 0.04, 0]}>
            <boxGeometry args={[0.035, 0.035, lvl.railWidth]} />
            <meshStandardMaterial color="#F8F7F2" roughness={0.38} metalness={0.25} />
          </mesh>
          <mesh position={[lvl.xFwd + 0.39, lvl.y - 0.19, 0]}>
            <boxGeometry args={[0.025, 0.025, lvl.railWidth]} />
            <meshStandardMaterial color="#E6E3DC" roughness={0.42} metalness={0.22} />
          </mesh>
          {/* Aft Balcony Walkway & Rail */}
          <mesh position={[lvl.xAft - 0.18, lvl.y - 0.34, 0]}>
            <boxGeometry args={[0.44, 0.08, lvl.railWidth - 0.4]} />
            <meshStandardMaterial color="#E4E0D7" roughness={0.5} />
          </mesh>
          <mesh position={[lvl.xAft - 0.38, lvl.y - 0.04, 0]}>
            <boxGeometry args={[0.035, 0.035, lvl.railWidth - 0.4]} />
            <meshStandardMaterial color="#F8F7F2" roughness={0.38} metalness={0.25} />
          </mesh>
        </group>
      ))}

      {/* Orange Free-Fall Lifeboats Mounted in White Davit Cradles (Port & Starboard) */}
      {[-5.05, 5.05].map((lz, i) => (
        <group key={`lifeboat-${i}`} position={[-0.75, 2.25, lz]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <capsuleGeometry args={[0.35, 1.4, 8, 12]} />
            <meshStandardMaterial color="#E3551A" roughness={0.38} metalness={0.14} />
          </mesh>
          {/* White Davit Arms */}
          {[-0.68, 0.68].map((dx, dIdx) => (
            <mesh key={`davit-${dIdx}`} position={[dx, -0.22, lz > 0 ? -0.18 : 0.18]}>
              <boxGeometry args={[0.1, 0.85, 0.12]} />
              <meshStandardMaterial color="#EFECE5" roughness={0.45} metalness={0.25} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Maritime Funnel Stack (Deep Royal Crimson with Antique Gold Band & Twin Exhausts) */}
      <group position={[-2.15, 7.9, 0]}>
        <mesh castShadow>
          <boxGeometry args={[2.15, 3.15, 2.35]} />
          <meshStandardMaterial color="#8B1220" roughness={0.42} metalness={0.18} />
        </mesh>
        {/* Crisp Antique Gold Funnel Band */}
        <mesh position={[0, 0.72, 0]}>
          <boxGeometry args={[2.22, 0.38, 2.42]} />
          <meshStandardMaterial color="#D4A63D" metalness={0.82} roughness={0.24} />
        </mesh>
        {/* Dark Casing Cap */}
        <mesh position={[0, 1.68, 0]}>
          <boxGeometry args={[2.18, 0.24, 2.38]} />
          <meshStandardMaterial color="#1A222C" roughness={0.48} metalness={0.35} />
        </mesh>
        {[-0.46, 0.46].map((ez, idx) => (
          <mesh key={`exhaust-${idx}`} position={[-0.1, 2.02, ez]}>
            <cylinderGeometry args={[0.18, 0.2, 0.78, 12]} />
            <meshStandardMaterial color="#27303C" metalness={0.65} roughness={0.36} />
          </mesh>
        ))}
      </group>

      {/* Main Radar, Satcom & Communications Mast */}
      <group position={[0.6, 8.0, 0]}>
        <mesh position={[0, 2.15, 0]} castShadow>
          <cylinderGeometry args={[0.1, 0.22, 4.3, 12]} />
          <meshStandardMaterial color="#F2F4F7" metalness={0.35} roughness={0.34} />
        </mesh>
        {/* Cross-tree Yardarms */}
        <mesh position={[0, 2.75, 0]}>
          <boxGeometry args={[0.12, 0.12, 3.6]} />
          <meshStandardMaterial color="#E6EBF0" metalness={0.45} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.55, 0]}>
          <boxGeometry args={[0.12, 0.12, 2.5]} />
          <meshStandardMaterial color="#E6EBF0" metalness={0.45} roughness={0.3} />
        </mesh>
        {/* Twin VHF Communication Whip Antennas on Yardarm Tips */}
        {[-1.72, 1.72].map((az, idx) => (
          <mesh key={`vhf-${idx}`} position={[0, 3.65, az]}>
            <cylinderGeometry args={[0.015, 0.025, 1.85, 6]} />
            <meshStandardMaterial color="#F8FAFC" metalness={0.5} roughness={0.28} />
          </mesh>
        ))}
        {/* Rotating X-band & S-band Radar Scanners */}
        <mesh ref={radarUpperRef} userData={{ live: true }} position={[0, 3.4, 0]}>
          <boxGeometry args={[0.16, 0.14, 1.85]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.26} metalness={0.25} />
        </mesh>
        <mesh ref={radarLowerRef} userData={{ live: true }} position={[0.42, 2.15, 0]}>
          <boxGeometry args={[0.14, 0.12, 1.3]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.26} metalness={0.25} />
        </mesh>
        {/* Twin White Marine Satcom Radomes on Pedestals */}
        {[-1.65, 1.65].map((dz, idx) => (
          <group key={`satcom-${idx}`} position={[-0.45, 0.28, dz]}>
            <mesh position={[0, -0.18, 0]}>
              <cylinderGeometry args={[0.12, 0.16, 0.36, 10]} />
              <meshStandardMaterial color="#E5E7EB" roughness={0.4} metalness={0.25} />
            </mesh>
            <mesh position={[0, 0.22, 0]}>
              <sphereGeometry args={[0.38, 16, 14]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.24} metalness={0.1} />
            </mesh>
          </group>
        ))}
        {/* Masthead White Navigation Light */}
        <mesh position={[0, 4.38, 0]}>
          <sphereGeometry args={[0.1, 10, 10]} />
          <meshStandardMaterial color="#FFFFFF" emissive="#E8F4FF" emissiveIntensity={1.6} />
        </mesh>
      </group>

      {/* Port (Red) & Starboard (Green) Bridge Wing Navigation Lights */}
      <mesh position={[1.75, 7.68, -5.98]}>
        <sphereGeometry args={[0.11, 8, 8]} />
        <meshStandardMaterial color="#FF4D4D" emissive="#FF2E2E" emissiveIntensity={2.0} />
      </mesh>
      <mesh position={[1.75, 7.68, 5.98]}>
        <sphereGeometry args={[0.11, 8, 8]} />
        <meshStandardMaterial color="#3EE88A" emissive="#1ED760" emissiveIntensity={2.0} />
      </mesh>
    </group>
  );
}

/**
 * Photorealistic Modern White & Royal Crimson Ocean-Going Cargo Vessel (~48m scaled length):
 * - Clean premium white / warm-ivory painted marine-steel upper hull with subtle hull plate seams
 * - Deep Royal Crimson lower waterline hull & bulbous bow
 * - Thin Antique Gold waterline trim + twin gold hull rules flanking crimson SALASAR · CLIENT FLEET lettering
 * - Crimson weather deck, container twist-lock pedestals, lashing bridges, walkways, white perimeter rails
 * - Multi-level white navigation bridge with mullioned dark glass, railings, radar, antennas & crimson/gold funnel
 * - Instanced non-interactive supporting & aft/bow cargo stacks (exact 2-level arrangement preserved)
 */
export const RealisticCargoVessel = memo(function RealisticCargoVessel({
  reducedMotion,
}: {
  reducedMotion: boolean;
}) {
  const hullPlateBump = useMemo(() => createMarineHullPlateBump(), []);

  const { lowerHullGeo, upperHullGeo, deckPlateGeo, forecastleGeo, forecastleDeckGeo } =
    useMemo(() => {
      const lowerShape = createHullPlanformShape(24.0, 5.52, 14.2, -16.5, 4.15);
      const upperShape = createHullPlanformShape(24.8, 5.8, 14.0, -16.5, 4.45);
      const deckShape = createHullPlanformShape(24.3, 5.45, 14.0, -16.5, 4.2);

      // Forecastle raised sheer bulwark at bow (+X)
      const foreShape = new THREE.Shape();
      foreShape.moveTo(24.75, 0);
      foreShape.bezierCurveTo(23.1, 2.9, 21.4, 4.4, 19.8, 4.95);
      foreShape.lineTo(19.8, -4.95);
      foreShape.bezierCurveTo(21.4, -4.4, 23.1, -2.9, 24.75, 0);

      // Inner recessed crimson forecastle floor deck
      const foreInner = new THREE.Shape();
      foreInner.moveTo(24.25, 0);
      foreInner.bezierCurveTo(22.75, 2.62, 21.2, 4.05, 19.9, 4.55);
      foreInner.lineTo(19.9, -4.55);
      foreInner.bezierCurveTo(21.2, -4.05, 22.75, -2.62, 24.25, 0);

      const makeExtrude = (shape: THREE.Shape, depth: number, bevel = 0.08) => {
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth,
          bevelEnabled: bevel > 0,
          bevelSegments: 2,
          steps: 1,
          bevelSize: bevel,
          bevelThickness: bevel,
          curveSegments: 28,
        });
        geo.rotateX(-Math.PI / 2);
        geo.computeVertexNormals();
        return geo;
      };

      return {
        lowerHullGeo: makeExtrude(lowerShape, 1.62, 0.06),
        upperHullGeo: makeExtrude(upperShape, 2.25, 0.08),
        deckPlateGeo: makeExtrude(deckShape, 0.16, 0),
        forecastleGeo: makeExtrude(foreShape, 0.92, 0.06),
        forecastleDeckGeo: makeExtrude(foreInner, 0.08, 0),
      };
    }, []);

  useEffect(() => {
    return () => {
      hullPlateBump?.dispose();
      lowerHullGeo.dispose();
      upperHullGeo.dispose();
      deckPlateGeo.dispose();
      forecastleGeo.dispose();
      forecastleDeckGeo.dispose();
    };
  }, [hullPlateBump, lowerHullGeo, upperHullGeo, deckPlateGeo, forecastleGeo, forecastleDeckGeo]);

  // White safety stanchion X posts running cleanly along the cargo deck gunwales
  const stanchionXs = useMemo(() => {
    const xs: number[] = [];
    for (let x = -15.5; x <= 18.8; x += 2.45) xs.push(x);
    return xs;
  }, []);

  return (
    <Baked>
      {/* Deep Royal Crimson Lower Waterline Hull */}
      <mesh geometry={lowerHullGeo} position={[0, -3.58, 0]} receiveShadow>
        <meshStandardMaterial
          color="#8B1220"
          roughness={0.44}
          metalness={0.18}
          bumpMap={hullPlateBump ?? undefined}
          bumpScale={0.015}
        />
      </mesh>

      {/* Matching Royal Crimson Bulbous Bow (+X) */}
      <mesh position={[24.35, -2.42, 0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.74, 1.45, 8, 14]} />
        <meshStandardMaterial color="#8B1220" roughness={0.44} metalness={0.18} />
      </mesh>

      {/* Thin Antique Gold Waterline Boot-Top Accent Stripe */}
      <mesh geometry={lowerHullGeo} position={[0, -2.01, 0]} scale={[1.008, 0.065, 1.008]}>
        <meshStandardMaterial color="#D4A63D" roughness={0.28} metalness={0.78} />
      </mesh>

      {/* Approved Clean Premium White / Warm-Ivory Painted-Metal Upper Hull */}
      <mesh geometry={upperHullGeo} position={[0, -2.0, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color="#F4F1EA"
          roughness={0.38}
          metalness={0.14}
          bumpMap={hullPlateBump ?? undefined}
          bumpScale={0.018}
        />
      </mesh>

      {/* Deep Crimson Non-Slip Marine Steel Cargo Deck Floor (top surface exact at Y = 0.32) */}
      <mesh geometry={deckPlateGeo} position={[0, 0.16, 0]} receiveShadow>
        <meshStandardMaterial color="#862127" roughness={0.68} metalness={0.18} />
      </mesh>

      {/* Clean White Gunwale Coamings, Safety Railings & Subtle Antique Gold Top Cap */}
      {[-5.56, 5.56].map((rz, idx) => (
        <group key={`gunwale-${idx}`}>
          {/* Lower white steel bulwark coaming */}
          <mesh position={[1.4, 0.42, rz]} castShadow>
            <boxGeometry args={[35.5, 0.42, 0.22]} />
            <meshStandardMaterial color="#F1EEE7" roughness={0.42} metalness={0.14} />
          </mesh>
          {/* Thin Antique Gold architectural cap trim */}
          <mesh position={[1.4, 0.64, rz]}>
            <boxGeometry args={[35.5, 0.045, 0.25]} />
            <meshStandardMaterial color="#D4A63D" metalness={0.8} roughness={0.26} />
          </mesh>
          {/* Upper & mid horizontal white safety rail bars */}
          <mesh position={[1.4, 1.02, rz]}>
            <boxGeometry args={[34.5, 0.04, 0.04]} />
            <meshStandardMaterial color="#F8F7F2" roughness={0.35} metalness={0.28} />
          </mesh>
          <mesh position={[1.4, 0.84, rz]}>
            <boxGeometry args={[34.5, 0.03, 0.03]} />
            <meshStandardMaterial color="#EAE7DF" roughness={0.4} metalness={0.24} />
          </mesh>
          {/* Vertical safety railing stanchion posts */}
          {stanchionXs.map((sx, sIdx) => (
            <mesh key={`stanchion-${idx}-${sIdx}`} position={[sx, 0.84, rz]}>
              <boxGeometry args={[0.04, 0.38, 0.04]} />
              <meshStandardMaterial color="#ECEAE2" roughness={0.4} metalness={0.26} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Structural Bay Lashing Bridges, Hatch Coamings & Container Twist-Lock Securing Sockets */}
      {[-6.7, -2.08, 2.58, 7.22, 11.88, 16.5].map((bx, idx) => (
        <group key={`lashing-bridge-${idx}`} position={[bx, 0.34, 0]}>
          <mesh receiveShadow>
            <boxGeometry args={[0.26, 0.22, 10.6]} />
            <meshStandardMaterial color="#3A4450" roughness={0.58} metalness={0.36} />
          </mesh>
          <mesh position={[0, 0.13, 0]}>
            <boxGeometry args={[0.09, 0.04, 10.4]} />
            <meshStandardMaterial color="#D4A63D" roughness={0.34} metalness={0.72} />
          </mesh>
        </group>
      ))}

      {/* Steel Container Deck Securing Pedestals & Twist-Lock Guides Beneath Primary Bays */}
      {CLIENT_BAY_XS.map((cx, idx) => (
        <group key={`bay-sockets-${idx}`} position={[cx, 0.33, 0]}>
          {[-1.75, 1.75].map((bz, bIdx) => (
            <mesh key={`pad-${bIdx}`} position={[0, 0, bz]} receiveShadow>
              <boxGeometry args={[4.28, 0.04, 1.9]} />
              <meshStandardMaterial color="#343D48" roughness={0.62} metalness={0.42} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Raised Bow Forecastle (+X): White Bulwark + Crimson Weather Deck + Mooring Equipment */}
      <mesh geometry={forecastleGeo} position={[0, 0.22, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#F4F1EA" roughness={0.4} metalness={0.14} />
      </mesh>
      <mesh geometry={forecastleDeckGeo} position={[0, 1.15, 0]} receiveShadow>
        <meshStandardMaterial color="#862127" roughness={0.65} metalness={0.16} />
      </mesh>

      {/* Bow Breakwater Wave Shield */}
      <mesh position={[19.95, 1.54, 0]} castShadow>
        <boxGeometry args={[0.24, 0.72, 6.6]} />
        <meshStandardMaterial color="#EDEAE2" roughness={0.45} metalness={0.18} />
      </mesh>

      {/* Twin Heavy Industrial Anchor Windlass Winches & Drum Spools */}
      {[-1.35, 1.35].map((wz, idx) => (
        <group key={`windlass-${idx}`} position={[21.55, 1.44, wz]}>
          <mesh castShadow>
            <boxGeometry args={[1.05, 0.48, 0.76]} />
            <meshStandardMaterial color="#2A323C" roughness={0.48} metalness={0.58} />
          </mesh>
          <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.26, 0.26, 0.92, 12]} />
            <meshStandardMaterial color="#3B4552" roughness={0.42} metalness={0.68} />
          </mesh>
        </group>
      ))}

      {/* Twin Bow Mooring Bollards (Gold-Capped Steel Bitt Posts) */}
      {[
        [20.6, 3.25],
        [20.6, -3.25],
        [22.4, 2.05],
        [22.4, -2.05],
      ].map(([bx, bz], idx) => (
        <group key={`bollard-${idx}`} position={[bx, 1.38, bz]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.14, 0.16, 0.38, 10]} />
            <meshStandardMaterial color="#252D37" roughness={0.45} metalness={0.62} />
          </mesh>
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.17, 0.17, 0.05, 10]} />
            <meshStandardMaterial color="#D4A63D" roughness={0.28} metalness={0.8} />
          </mesh>
        </group>
      ))}

      {/* Forward White Jackstaff Mast, Cross-Tree Yardarm & Anchor Light */}
      <group position={[23.35, 1.25, 0]}>
        <mesh position={[0, 1.7, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.11, 3.4, 10]} />
          <meshStandardMaterial color="#F6F7F9" metalness={0.32} roughness={0.32} />
        </mesh>
        <mesh position={[0, 2.55, 0]}>
          <boxGeometry args={[0.07, 0.07, 1.25]} />
          <meshStandardMaterial color="#ECEFF3" metalness={0.38} roughness={0.32} />
        </mesh>
        <mesh position={[0, 3.48, 0]}>
          <sphereGeometry args={[0.095, 10, 10]} />
          <meshStandardMaterial color="#FFFFFF" emissive="#E8F4FF" emissiveIntensity={1.6} />
        </mesh>
      </group>

      {/* Bow Anchor Hawsepipes & Golden Bow Crest Accents (Starboard & Port) */}
      {[-1, 1].map((side, i) => (
        <group key={`bow-detail-${i}`}>
          {/* Hawsepipe anchor recess */}
          <mesh position={[20.8, -0.65, side * 3.72]} rotation={[0, side * -0.52, 0]}>
            <boxGeometry args={[0.58, 0.36, 0.08]} />
            <meshStandardMaterial color="#232B34" roughness={0.45} metalness={0.6} />
          </mesh>
          {/* Restrained Antique Gold bow chevron emblem on flared bow */}
          <mesh position={[21.85, -1.2, side * 2.95]} rotation={[0, side * -0.58, 0]}>
            <boxGeometry args={[1.35, 0.14, 0.06]} />
            <meshStandardMaterial color="#D4A63D" roughness={0.26} metalness={0.82} />
          </mesh>
        </group>
      ))}

      {/* Crisp White Bow & Midship Draft / Plimsoll Markings */}
      {[-5.84, 5.84].map((hz, i) => (
        <group key={`plimsoll-${i}`} position={[4.5, -1.52, hz]}>
          <mesh>
            <boxGeometry args={[0.72, 0.055, 0.03]} />
            <meshStandardMaterial color="#8B1220" roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.22, 0]}>
            <boxGeometry args={[0.48, 0.045, 0.03]} />
            <meshStandardMaterial color="#8B1220" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Royal Crimson Hull Side Vessel Lettering Flanked by Antique Gold Accent Rules (Starboard, Port & Stern) */}
      {[
        { z: 5.9, rotY: 0 },
        { z: -5.9, rotY: Math.PI },
      ].map(({ z, rotY }, idx) => (
        <group key={`hull-brand-${idx}`} position={[3.6, -0.86, z]} rotation={[0, rotY, 0]}>
          <Text
            font="/fonts/CormorantGaramond-Bold.ttf"
            fontSize={0.68}
            letterSpacing={0.22}
            color="#7A111D"
            anchorX="center"
            anchorY="middle"
            fontWeight={700}
          >
            SALASAR · CLIENT FLEET
          </Text>
          {/* Restrained Antique Gold accent rules flanking the vessel name */}
          <mesh position={[-7.6, 0, -0.02]}>
            <boxGeometry args={[2.8, 0.075, 0.03]} />
            <meshStandardMaterial color="#D4A63D" roughness={0.26} metalness={0.82} />
          </mesh>
          <mesh position={[7.6, 0, -0.02]}>
            <boxGeometry args={[2.8, 0.075, 0.03]} />
            <meshStandardMaterial color="#D4A63D" roughness={0.26} metalness={0.82} />
          </mesh>
        </group>
      ))}

      {/* Stern Transom Vessel Name (Visible During 360° Aft Exploration) */}
      <Text
        font="/fonts/CormorantGaramond-Bold.ttf"
        position={[-24.9, -0.82, 0]}
        rotation={[0, -Math.PI / 2, 0]}
        fontSize={0.52}
        letterSpacing={0.2}
        color="#7A111D"
        anchorX="center"
        anchorY="middle"
        fontWeight={700}
      >
        SALASAR STUDIO
      </Text>

      {/* Multi-Level White Navigation Bridge Superstructure (-X) */}
      <NavigationBridgeSuperstructure reducedMotion={reducedMotion} />

      {/* Realistic Stacked Background Cargo Containers (Non-Interactive InstancedMesh) */}
      <BackgroundCargoStacks />
    </Baked>
  );
});
