import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Procedural weathered concrete dock diffuse + roughness textures so natural daylight
 * and vibrant container colors cast realistic soft reflections across the dock pavement.
 */
function createConcreteDockTextures(): {
  map: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
} {
  if (typeof document === 'undefined') return { map: null, roughnessMap: null };

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = 512;
  diffCanvas.height = 512;
  const dCtx = diffCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d');

  if (!dCtx || !rCtx) return { map: null, roughnessMap: null };

  // Base sun-warmed industrial concrete
  dCtx.fillStyle = '#C5BFB4';
  dCtx.fillRect(0, 0, 512, 512);

  // Base concrete roughness (mid-high, with smoother damp-sheen pockets)
  rCtx.fillStyle = '#B8B8B8';
  rCtx.fillRect(0, 0, 512, 512);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1600; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 4 + rand() * 26;
    const dark = rand() > 0.48;
    dCtx.fillStyle = dark ? 'rgba(138, 132, 122, 0.08)' : 'rgba(222, 216, 206, 0.08)';
    dCtx.beginPath();
    dCtx.arc(x, y, r, 0, Math.PI * 2);
    dCtx.fill();
  }

  for (let i = 0; i < 26; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rx = 28 + rand() * 75;
    const ry = 14 + rand() * 36;
    const grad = rCtx.createRadialGradient(x, y, 4, x, y, rx);
    grad.addColorStop(0, 'rgba(62, 62, 62, 0.65)');
    grad.addColorStop(1, 'rgba(184, 184, 184, 0)');
    rCtx.fillStyle = grad;
    rCtx.save();
    rCtx.translate(x, y);
    rCtx.scale(1, ry / rx);
    rCtx.beginPath();
    rCtx.arc(0, 0, rx, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  }

  for (let i = 0; i < 14; i++) {
    const y = rand() * 512;
    const x1 = rand() * 320;
    const w = 80 + rand() * 160;
    dCtx.strokeStyle = 'rgba(92, 86, 78, 0.06)';
    dCtx.lineWidth = 3 + rand() * 5;
    dCtx.beginPath();
    dCtx.moveTo(x1, y);
    dCtx.lineTo(x1 + w, y + (rand() - 0.5) * 14);
    dCtx.stroke();
  }

  // Concrete slab expansion joints (4x4 slabs per tile)
  dCtx.strokeStyle = 'rgba(110, 104, 95, 0.52)';
  dCtx.lineWidth = 2;
  for (let g = 0; g <= 512; g += 128) {
    dCtx.beginPath();
    dCtx.moveTo(g, 0);
    dCtx.lineTo(g, 512);
    dCtx.stroke();

    dCtx.beginPath();
    dCtx.moveTo(0, g);
    dCtx.lineTo(512, g);
    dCtx.stroke();
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(10, 4);
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(10, 4);

  return { map, roughnessMap };
}

/** Painted yellow industrial bay designation stencil (`A - 01`) on the concrete dock. */
function createDockBayStencilTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 512, 192);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 104px "Space Grotesk", sans-serif';
  ctx.fillStyle = 'rgba(228, 168, 34, 0.72)';
  ctx.fillText('A - 01', 256, 102);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Anatomically proportioned architectural scale port worker (non-cartoon, ~1.40m relative scale):
 * white safety hardhat, high-visibility orange reflective vest, work shirt, dark trousers, boots.
 */
const PortWorker = memo(function PortWorker({
  position,
  rotationY = 0,
  withClipboard = false,
  phaseOffset = 0,
  reducedMotion = false,
}: {
  position: [number, number, number];
  rotationY?: number;
  withClipboard?: boolean;
  phaseOffset?: number;
  reducedMotion?: boolean;
}) {
  const headRef = useRef<THREE.Group>(null);
  const armRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime + phaseOffset;
    if (headRef.current) {
      headRef.current.rotation.y = Math.sin(t * 0.7) * 0.14;
      headRef.current.rotation.x = withClipboard
        ? 0.14 + Math.sin(t * 0.9) * 0.05
        : Math.sin(t * 0.5) * 0.03;
    }
    if (armRef.current && withClipboard) {
      armRef.current.rotation.x = -0.58 + Math.sin(t * 0.9) * 0.04;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={0.94}>
      {/* Rounded Industrial Work Boots */}
      {[-0.095, 0.095].map((lx, idx) => (
        <group key={`boot-${idx}`} position={[lx, 0, 0]}>
          <mesh position={[0, 0.055, 0.015]} castShadow>
            <capsuleGeometry args={[0.052, 0.08, 8, 16]} />
            <meshStandardMaterial color="#181C23" roughness={0.72} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.042, 0.072]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <capsuleGeometry args={[0.046, 0.06, 8, 16]} />
            <meshStandardMaterial color="#181C23" roughness={0.72} metalness={0.08} />
          </mesh>
        </group>
      ))}
      {/* Smooth Tapered Navy Work Trousers */}
      {[-0.095, 0.095].map((lx, idx) => (
        <mesh key={`leg-${idx}`} position={[lx, 0.41, 0]} castShadow>
          <cylinderGeometry args={[0.072, 0.058, 0.64, 20]} />
          <meshStandardMaterial color="#1E2F46" roughness={0.76} />
        </mesh>
      ))}
      {/* Rounded Pelvis & Utility Belt */}
      <mesh position={[0, 0.74, 0]} castShadow>
        <cylinderGeometry args={[0.155, 0.152, 0.12, 24]} />
        <meshStandardMaterial color="#182436" roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.785, 0]}>
        <cylinderGeometry args={[0.16, 0.16, 0.03, 24]} />
        <meshStandardMaterial color="#11161F" roughness={0.55} metalness={0.25} />
      </mesh>
      {/* Smooth Sculpted Torso + High-Visibility Orange Safety Vest */}
      <mesh position={[0, 1.02, 0]} castShadow>
        <cylinderGeometry args={[0.172, 0.148, 0.45, 24]} />
        <meshStandardMaterial color="#EA580C" roughness={0.58} />
      </mesh>
      {/* Rounded Collar & Shoulder Cap */}
      <mesh position={[0, 1.24, 0]} castShadow>
        <sphereGeometry args={[0.165, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.45]} />
        <meshStandardMaterial color="#334155" roughness={0.68} />
      </mesh>
      {/* Dual Smooth Silver Retroreflective Safety Vest Bands */}
      {[0.92, 1.06].map((vy, idx) => (
        <mesh key={`vest-band-${idx}`} position={[0, vy, 0]}>
          <cylinderGeometry args={[0.176, 0.166, 0.036, 24]} />
          <meshStandardMaterial color="#E2E8F0" metalness={0.5} roughness={0.26} />
        </mesh>
      ))}

      {/* Left Arm with Smooth Shoulder, Sleeve & Hand */}
      <group position={[-0.205, 1.18, 0]} rotation={[0.08, 0, 0.1]}>
        <mesh castShadow>
          <sphereGeometry args={[0.056, 16, 16]} />
          <meshStandardMaterial color="#334155" roughness={0.68} />
        </mesh>
        <mesh position={[0, -0.2, 0]} castShadow>
          <cylinderGeometry args={[0.048, 0.04, 0.4, 16]} />
          <meshStandardMaterial color="#3B4D63" roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.42, 0]} castShadow>
          <sphereGeometry args={[0.036, 14, 14]} />
          <meshStandardMaterial color="#C89570" roughness={0.66} />
        </mesh>
      </group>

      {/* Right Arm with Smooth Shoulder, Sleeve, Hand & Optional Clipboard */}
      <group
        ref={armRef}
        position={[0.205, 1.18, 0]}
        rotation={[withClipboard ? -0.58 : -0.06, 0, -0.1]}
      >
        <mesh castShadow>
          <sphereGeometry args={[0.056, 16, 16]} />
          <meshStandardMaterial color="#334155" roughness={0.68} />
        </mesh>
        <mesh position={[0, -0.2, 0]} castShadow>
          <cylinderGeometry args={[0.048, 0.04, 0.4, 16]} />
          <meshStandardMaterial color="#3B4D63" roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.42, 0]} castShadow>
          <sphereGeometry args={[0.036, 14, 14]} />
          <meshStandardMaterial color="#C89570" roughness={0.66} />
        </mesh>
        {withClipboard && (
          <group position={[-0.04, -0.42, 0.1]} rotation={[0.45, 0, 0.2]}>
            <mesh castShadow>
              <boxGeometry args={[0.18, 0.24, 0.016]} />
              <meshStandardMaterial color="#334155" roughness={0.48} />
            </mesh>
            <mesh position={[0, 0, 0.01]}>
              <planeGeometry args={[0.15, 0.2]} />
              <meshStandardMaterial color="#F8FAFC" roughness={0.58} />
            </mesh>
          </group>
        )}
      </group>

      {/* Smooth Neck, Head & Polished White Industrial Safety Hardhat */}
      <mesh position={[0, 1.28, 0]} castShadow>
        <cylinderGeometry args={[0.044, 0.05, 0.08, 16]} />
        <meshStandardMaterial color="#C6926E" roughness={0.68} />
      </mesh>
      <group ref={headRef} position={[0, 1.35, 0]}>
        <mesh position={[0, 0.025, 0]} castShadow>
          <sphereGeometry args={[0.095, 24, 24]} />
          <meshStandardMaterial color="#C89570" roughness={0.65} />
        </mesh>
        {/* Smooth Hardhat Dome + Top Structural Ridge */}
        <mesh position={[0, 0.075, 0]} castShadow>
          <sphereGeometry args={[0.114, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.28} metalness={0.12} />
        </mesh>
        <mesh position={[0, 0.165, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.02, 0.08, 6, 12]} />
          <meshStandardMaterial color="#F1F5F9" roughness={0.28} metalness={0.12} />
        </mesh>
        {/* Hardhat Front Visor Brim */}
        <mesh position={[0, 0.068, 0.03]} rotation={[0.08, 0, 0]}>
          <cylinderGeometry args={[0.126, 0.13, 0.016, 24]} />
          <meshStandardMaterial color="#F1F5F9" roughness={0.32} />
        </mesh>
      </group>
    </group>
  );
});

/** Yellow-and-black industrial counterbalance forklift parked beside wooden cargo pallets on right dock. */
const DockForkliftAndCrates = memo(function DockForkliftAndCrates({
  position,
}: {
  position: [number, number, number];
}) {
  return (
    <group position={position} rotation={[0, -0.62, 0]} scale={0.95}>
      {/* Yellow steel chassis & rear counterweight */}
      <mesh position={[0, 0.46, -0.1]} castShadow receiveShadow>
        <boxGeometry args={[1.08, 0.62, 1.65]} />
        <meshStandardMaterial color="#E09A18" metalness={0.32} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.54, -0.78]} castShadow>
        <boxGeometry args={[1.06, 0.72, 0.44]} />
        <meshStandardMaterial color="#D18D12" metalness={0.35} roughness={0.4} />
      </mesh>
      {/* Black lower chassis skirt & operator seat */}
      <mesh position={[0, 0.22, 0]} castShadow>
        <boxGeometry args={[1.0, 0.18, 1.7]} />
        <meshStandardMaterial color="#1A202C" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.88, -0.15]} castShadow>
        <boxGeometry args={[0.48, 0.36, 0.44]} />
        <meshStandardMaterial color="#1E2430" roughness={0.7} />
      </mesh>

      {/* Black ROPS Overhead Safety Cage */}
      {[
        [-0.46, 0.46],
        [0.46, 0.46],
        [-0.46, -0.58],
        [0.46, -0.58],
      ].map(([px, pz], idx) => (
        <mesh key={`rops-${idx}`} position={[px, 1.24, pz]} castShadow>
          <cylinderGeometry args={[0.032, 0.032, 1.05, 8]} />
          <meshStandardMaterial color="#171C26" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 1.76, -0.06]} castShadow>
        <boxGeometry args={[0.98, 0.06, 1.12]} />
        <meshStandardMaterial color="#171C26" metalness={0.5} roughness={0.4} />
      </mesh>

      {/* Front Twin Vertical Hydraulic Mast Channels & Steel Forks */}
      {[-0.32, 0.32].map((mx, idx) => (
        <mesh key={`fmast-${idx}`} position={[mx, 1.08, 0.82]} castShadow>
          <boxGeometry args={[0.09, 1.95, 0.1]} />
          <meshStandardMaterial color="#1E2532" metalness={0.62} roughness={0.34} />
        </mesh>
      ))}
      <mesh position={[0, 0.44, 0.88]} castShadow>
        <boxGeometry args={[0.92, 0.48, 0.07]} />
        <meshStandardMaterial color="#252E3E" metalness={0.6} roughness={0.36} />
      </mesh>
      {[-0.28, 0.28].map((fx, idx) => (
        <mesh key={`fork-tine-${idx}`} position={[fx, 0.11, 1.38]} castShadow>
          <boxGeometry args={[0.1, 0.04, 0.96]} />
          <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.3} />
        </mesh>
      ))}

      {/* 4 Pneumatic Rubber Tires with Yellow Wheel Hubs */}
      {[
        [-0.54, 0.26, 0.52, 0.26],
        [0.54, 0.26, 0.52, 0.26],
        [-0.52, 0.22, -0.58, 0.22],
        [0.52, 0.22, -0.58, 0.22],
      ].map(([wx, wy, wz, rad], idx) => (
        <group key={`fwheel-${idx}`} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <mesh castShadow>
            <cylinderGeometry args={[rad, rad, 0.2, 28]} />
            <meshStandardMaterial color="#171A21" roughness={0.85} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[rad * 0.52, rad * 0.52, 0.21, 20]} />
            <meshStandardMaterial color="#E09A18" metalness={0.4} roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Stacked Timber Cargo Crates next to Forklift */}
      <group position={[1.65, 0, 0.45]} rotation={[0, 0.42, 0]}>
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.15, 0.9, 1.05]} />
          <meshStandardMaterial color="#C89E68" roughness={0.78} />
        </mesh>
        <mesh position={[0.06, 1.25, -0.04]} castShadow receiveShadow>
          <boxGeometry args={[0.96, 0.72, 0.92]} />
          <meshStandardMaterial color="#D4AC76" roughness={0.76} />
        </mesh>
      </group>
    </group>
  );
});

export interface PortEnvironmentProps {
  layoutScale: number;
  isMobile: boolean;
  reducedMotion: boolean;
  tier2Slots: { id: string; pos: [number, number, number]; rotY: number }[];
  containerDims: [number, number, number];
  riserHeight: number;
}

/**
 * Foreground 3D Concrete Dock Apron & Operational Details:
 * Preserves the weathered concrete floor, yellow safety markings, `A - 01` bay stencil,
 * bollards, drainage grates, Tier-2 twist-lock bolsters, scale dock workers, and forklift.
 * All distant blue port scenery (sky dome, clouds, ocean, cargo ship, distant cranes/buildings)
 * has been removed so the background region renders clean plain white (#FFFFFF) or an
 * admin-published high-resolution backdrop image.
 */
export const PortEnvironment = memo(function PortEnvironment({
  layoutScale,
  isMobile,
  reducedMotion,
  tier2Slots,
  containerDims,
  riserHeight,
}: PortEnvironmentProps) {
  const [cW, cH, cD] = containerDims;
  const halfW = cW / 2;

  const { map: dockMap, roughnessMap: dockRoughMap } = useMemo(() => createConcreteDockTextures(), []);
  const bayStencilTex = useMemo(() => createDockBayStencilTexture(), []);

  useEffect(() => {
    return () => {
      dockMap?.dispose();
      dockRoughMap?.dispose();
      bayStencilTex?.dispose();
    };
  }, [dockMap, dockRoughMap, bayStencilTex]);

  return (
    <group>
      {/* ==================== CONCRETE SHIPPING DOCK FLOOR (z = -6.2 to +24, y = 0) ==================== */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.004, 8.9]} receiveShadow>
        <planeGeometry args={[110, 30.2]} />
        <meshStandardMaterial
          color="#CCC6BB"
          map={dockMap ?? undefined}
          roughnessMap={dockRoughMap ?? undefined}
          roughness={0.72}
          metalness={0.08}
        />
      </mesh>

      {/* Concrete Quay Edge Apron & Heavy Bullrail Curb at z = -6.05 */}
      <mesh position={[0, -0.45, -6.2]} receiveShadow>
        <boxGeometry args={[110, 0.9, 0.44]} />
        <meshStandardMaterial color="#8E887E" roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.12, -6.05]} castShadow receiveShadow>
        <boxGeometry args={[76, 0.24, 0.42]} />
        <meshStandardMaterial color="#BEB7AB" roughness={0.74} />
      </mesh>
      {/* Yellow safety edge line atop quay bullrail */}
      <mesh position={[0, 0.245, -6.05]}>
        <boxGeometry args={[76, 0.02, 0.28]} />
        <meshStandardMaterial color="#E5A822" roughness={0.5} />
      </mesh>

      {/* Recessed stormwater trench drain grates along quay apron */}
      {[-12, -4, 4, 12].map((dx, idx) => (
        <mesh key={`quay-drain-${idx}`} rotation={[-Math.PI / 2, 0, 0]} position={[dx, 0.004, -5.25]}>
          <planeGeometry args={[2.2, 0.24]} />
          <meshStandardMaterial color="#3A404A" metalness={0.5} roughness={0.65} />
        </mesh>
      ))}

      {/* Cast-iron marine mooring bollards, coiled hawser ropes & dock fenders along quay edge */}
      {[-16.5, -11, -5.5, 0, 5.5, 11, 16.5].map((bx, idx) => (
        <group key={`quay-bollard-${idx}`} position={[bx, 0, -6.05]}>
          <mesh position={[0, 0.25, 0]} receiveShadow>
            <boxGeometry args={[0.42, 0.04, 0.42]} />
            <meshStandardMaterial color="#333B48" metalness={0.5} roughness={0.48} />
          </mesh>
          <mesh position={[0, 0.4, 0]} castShadow>
            <cylinderGeometry args={[0.13, 0.16, 0.3, 14]} />
            <meshStandardMaterial color="#1F2735" metalness={0.55} roughness={0.38} />
          </mesh>
          <mesh position={[0, 0.56, 0]}>
            <cylinderGeometry args={[0.17, 0.14, 0.06, 14]} />
            <meshStandardMaterial color="#E5A822" roughness={0.42} metalness={0.3} />
          </mesh>
          {idx % 2 === 1 && (
            <mesh position={[0, 0.31, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.17, 0.032, 8, 16]} />
              <meshStandardMaterial color="#C8A97E" roughness={0.88} />
            </mesh>
          )}
          <mesh position={[2.75, -0.22, -0.24]}>
            <boxGeometry args={[1.1, 0.36, 0.16]} />
            <meshStandardMaterial color="#171A21" roughness={0.9} />
          </mesh>
        </group>
      ))}

      {/* Yellow Industrial Dock Safety Markings & Staging Bay Boundaries */}
      {[
        {
          pos: [0, 0.005, -2.95] as [number, number, number],
          size: [19.8 * layoutScale, 0.09] as [number, number],
        },
        {
          pos: [0, 0.005, 2.95] as [number, number, number],
          size: [19.8 * layoutScale, 0.09] as [number, number],
        },
        {
          pos: [-9.9 * layoutScale, 0.005, 0] as [number, number, number],
          size: [0.09, 5.98] as [number, number],
        },
        {
          pos: [9.9 * layoutScale, 0.005, 0] as [number, number, number],
          size: [0.09, 5.98] as [number, number],
        },
        {
          pos: [0, 0.005, 4.15] as [number, number, number],
          size: [26 * layoutScale, 0.075] as [number, number],
        },
      ].map((line, idx) => (
        <mesh key={`dock-yline-${idx}`} rotation={[-Math.PI / 2, 0, 0]} position={line.pos}>
          <planeGeometry args={line.size} />
          <meshStandardMaterial color="#E6A922" roughness={0.52} metalness={0.12} />
        </mesh>
      ))}

      {/* Painted concrete dock bay stencil (`A - 01`) */}
      {bayStencilTex && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.4, 0.006, 3.55]}>
          <planeGeometry args={[2.6 * layoutScale, 0.96 * layoutScale]} />
          <meshStandardMaterial map={bayStencilTex} transparent depthWrite={false} roughness={0.65} />
        </mesh>
      )}

      {/* Structural ISO Twist-Lock Stacking Bolsters supporting Tier 2 cleanly above Tier 1 */}
      {tier2Slots.map((slot) => {
        const bx = slot.pos[0] * layoutScale;
        const by = (cH + riserHeight / 2) * layoutScale;
        const bz = slot.pos[2] * layoutScale;
        return (
          <group
            key={`bolster-${slot.id}`}
            position={[bx, by, bz]}
            rotation={[0, slot.rotY, 0]}
            scale={layoutScale}
          >
            {[-cD * 0.38, cD * 0.38].map((oz, zIdx) => (
              <group key={`bolster-beam-${zIdx}`} position={[0, 0, oz]}>
                <mesh castShadow receiveShadow>
                  <boxGeometry args={[cW * 0.92, riserHeight, 0.26]} />
                  <meshStandardMaterial color="#202938" metalness={0.58} roughness={0.36} />
                </mesh>
                {[-halfW + 0.14, halfW - 0.14].map((ox, xIdx) => (
                  <mesh key={`twist-cone-${xIdx}`} position={[ox, 0, 0]}>
                    <boxGeometry args={[0.24, riserHeight + 0.01, 0.28]} />
                    <meshStandardMaterial color="#E09A18" metalness={0.5} roughness={0.34} />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        );
      })}

      {/* ==================== SCALE PORT ACTIVITY (SMOOTH DOCK WORKERS & FORKLIFT) ==================== */}
      <group>
        <PortWorker
          position={[(isMobile ? -7.6 : -9.55) * layoutScale, 0, isMobile ? 2.15 : 2.05]}
          rotationY={2.75}
          phaseOffset={0.4}
          reducedMotion={reducedMotion}
        />
        <PortWorker
          position={[(isMobile ? 7.6 : 9.55) * layoutScale, 0, isMobile ? 2.25 : 2.35]}
          rotationY={-0.85}
          withClipboard
          phaseOffset={1.2}
          reducedMotion={reducedMotion}
        />
        {!isMobile && (
          <>
            <PortWorker
              position={[-8.75 * layoutScale, 0, 1.55]}
              rotationY={2.95}
              phaseOffset={2.1}
              reducedMotion={reducedMotion}
            />
            <DockForkliftAndCrates position={[10.35 * layoutScale, 0, -1.65]} />

            {/* Foreground slatted wooden shipping crates framing dock corners */}
            <mesh
              position={[-11.8 * layoutScale, 0.46, 5.4]}
              rotation={[0, 0.28, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[1.15, 0.92, 1.05]} />
              <meshStandardMaterial color="#BA8D55" roughness={0.8} />
            </mesh>
            <mesh
              position={[11.6 * layoutScale, 0.42, 5.2]}
              rotation={[0, -0.34, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[1.1, 0.84, 1.0]} />
              <meshStandardMaterial color="#C2965E" roughness={0.8} />
            </mesh>
          </>
        )}
      </group>
    </group>
  );
});
