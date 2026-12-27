import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import {
  PROCESS_PALETTE,
  type IslandShapeKind,
  type ProcessIslandSpec,
} from './processContent';

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

/**
 * Generates crisp royal burgundy & gold holographic interface textures for island screens.
 */
function createInterfaceScreenTexture(kind: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1C0509';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#D4A63D';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 152);

  // Header bar
  ctx.fillStyle = '#4A0D16';
  ctx.fillRect(10, 10, 236, 22);
  ctx.fillStyle = '#F3CD75';
  ctx.fillRect(18, 17, 64, 8);

  if (kind === 0) {
    // Requirement interface: structured brief lines & check nodes
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#F3CD75';
      ctx.fillRect(20, 48 + i * 24, 12, 12);
      ctx.fillStyle = 'rgba(245,235,221,0.75)';
      ctx.fillRect(42, 51 + i * 24, 150 - i * 16, 6);
    }
  } else if (kind === 1) {
    // Strategy dashboard & roadmap curve
    ctx.strokeStyle = '#F3CD75';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(22, 126);
    ctx.quadraticCurveTo(95, 110, 130, 80);
    ctx.quadraticCurveTo(175, 52, 232, 46);
    ctx.stroke();
    [22, 96, 166, 232].forEach((x, idx) => {
      ctx.fillStyle = '#FFF2CC';
      ctx.beginPath();
      ctx.arc(x, 126 - idx * 26, 6, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (kind === 2) {
    // Website UI preview layout
    ctx.fillStyle = '#710F1B';
    ctx.fillRect(18, 42, 220, 44);
    ctx.strokeStyle = '#F3CD75';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 42, 220, 44);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#380911';
      ctx.fillRect(18 + i * 76, 96, 66, 46);
      ctx.strokeStyle = 'rgba(212,166,61,0.65)';
      ctx.strokeRect(18 + i * 76, 96, 66, 46);
    }
  } else if (kind === 3) {
    // QA inspection checklist + performance bars
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#F3CD75';
      ctx.fillRect(20, 46 + i * 24, 14, 14);
      ctx.fillStyle = 'rgba(245,235,221,0.8)';
      ctx.fillRect(42, 50 + i * 24, 86, 6);
    }
    for (let b = 0; b < 4; b++) {
      const bh = 32 + b * 18;
      ctx.fillStyle = b === 3 ? '#F3CD75' : '#D4A63D';
      ctx.fillRect(148 + b * 22, 140 - bh, 14, bh);
    }
  } else {
    // Growth analytics soaring chart
    for (let b = 0; b < 6; b++) {
      const bh = 22 + b * 17;
      ctx.fillStyle = b >= 4 ? '#F3CD75' : '#D4A63D';
      ctx.fillRect(24 + b * 36, 142 - bh, 22, bh);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Five distinct architectural platform silhouettes matching Section 3 verbatim.
 */
function IslandPlatformBase({
  shape,
  hovered,
}: {
  shape: IslandShapeKind;
  hovered: boolean;
}) {
  const roundedRectGeo = useMemo(() => {
    if (shape !== 'roundedRect') return null;
    const s = createRoundedRectShape(3.9, 3.1, 0.56);
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.06,
      bevelSegments: 4,
    });
    geo.rotateX(-Math.PI / 2);
    geo.center();
    return geo;
  }, [shape]);

  const roundedRectRimGeo = useMemo(() => {
    if (shape !== 'roundedRect') return null;
    const s = createRoundedRectShape(4.02, 3.22, 0.6);
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.06,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);
    geo.center();
    return geo;
  }, [shape]);

  useEffect(() => {
    return () => {
      roundedRectGeo?.dispose();
      roundedRectRimGeo?.dispose();
    };
  }, [roundedRectGeo, roundedRectRimGeo]);

  const goldEmissive = hovered ? 0.92 : 0.36;
  const crimsonDeck = hovered ? '#63101D' : PROCESS_PALETTE.deepCrimson;
  const burgundyDeck = hovered ? '#861524' : PROCESS_PALETTE.royalBurgundy;

  if (shape === 'circle') {
    // ISLAND 01 — DISCOVERY: Circular Royal Crimson platform with Antique Gold borders & Warm Ivory accents
    return (
      <group>
        <mesh position={[0, -0.78, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.95, 0.72, 1.05, 40]} />
          <meshStandardMaterial color={PROCESS_PALETTE.midnightMaroon} roughness={0.52} metalness={0.32} />
        </mesh>
        <mesh position={[0, -0.1, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.16, 1.98, 0.42, 48]} />
          <meshStandardMaterial color={crimsonDeck} roughness={0.36} metalness={0.28} />
        </mesh>
        {/* Warm Ivory architectural circular inlay trim */}
        <mesh position={[0, 0.115, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.68, 1.84, 48]} />
          <meshStandardMaterial color={PROCESS_PALETTE.warmIvory} roughness={0.44} metalness={0.14} />
        </mesh>
        <mesh position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.14, 0.06, 12, 56]} />
          <meshStandardMaterial
            color={PROCESS_PALETTE.champagneGold}
            metalness={0.92}
            roughness={0.18}
            emissive={PROCESS_PALETTE.antiqueGold}
            emissiveIntensity={goldEmissive}
          />
        </mesh>
      </group>
    );
  }

  if (shape === 'octagon') {
    // ISLAND 02 — STRATEGY & PLANNING: Octagonal Deep Burgundy platform with Antique Gold detailing
    return (
      <group>
        <mesh position={[0, -0.78, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.0, 0.78, 1.05, 8]} />
          <meshStandardMaterial color={PROCESS_PALETTE.midnightMaroon} roughness={0.5} metalness={0.34} />
        </mesh>
        <mesh position={[0, -0.1, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.24, 2.02, 0.42, 8]} />
          <meshStandardMaterial color={burgundyDeck} roughness={0.36} metalness={0.28} />
        </mesh>
        <mesh position={[0, 0.125, 0]} rotation={[Math.PI / 2, 0, Math.PI / 8]}>
          <torusGeometry args={[2.18, 0.06, 8, 8]} />
          <meshStandardMaterial
            color={PROCESS_PALETTE.champagneGold}
            metalness={0.92}
            roughness={0.18}
            emissive={PROCESS_PALETTE.antiqueGold}
            emissiveIntensity={goldEmissive}
          />
        </mesh>
      </group>
    );
  }

  if (shape === 'roundedRect' && roundedRectGeo && roundedRectRimGeo) {
    // ISLAND 03 — DESIGN & DEVELOPMENT: Rounded rectangular Royal Crimson with Warm Ivory top surface & gold frame
    return (
      <group>
        <mesh position={[0, -0.78, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.9, 0.92, 2.2]} />
          <meshStandardMaterial color={PROCESS_PALETTE.midnightMaroon} roughness={0.52} metalness={0.32} />
        </mesh>
        <mesh geometry={roundedRectGeo} position={[0, -0.1, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={crimsonDeck} roughness={0.36} metalness={0.28} />
        </mesh>
        {/* Warm Ivory recessed architectural studio surface */}
        <mesh position={[0, 0.132, 0]} receiveShadow>
          <boxGeometry args={[3.15, 0.025, 2.38]} />
          <meshStandardMaterial color={PROCESS_PALETTE.warmIvory} roughness={0.46} metalness={0.12} />
        </mesh>
        <mesh geometry={roundedRectRimGeo} position={[0, 0.13, 0]}>
          <meshStandardMaterial
            color={PROCESS_PALETTE.champagneGold}
            metalness={0.92}
            roughness={0.18}
            emissive={PROCESS_PALETTE.antiqueGold}
            emissiveIntensity={goldEmissive}
          />
        </mesh>
      </group>
    );
  }

  if (shape === 'hexagon') {
    // ISLAND 04 — TESTING & REFINEMENT: Hexagonal Deep Burgundy & Royal Crimson platform with Antique Gold outline
    return (
      <group>
        <mesh position={[0, -0.78, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.02, 0.78, 1.05, 6]} />
          <meshStandardMaterial color={PROCESS_PALETTE.midnightMaroon} roughness={0.5} metalness={0.34} />
        </mesh>
        <mesh position={[0, -0.1, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.28, 2.04, 0.42, 6]} />
          <meshStandardMaterial color={burgundyDeck} roughness={0.36} metalness={0.28} />
        </mesh>
        <mesh position={[0, 0.12, 0]} receiveShadow>
          <cylinderGeometry args={[1.65, 1.72, 0.05, 6]} />
          <meshStandardMaterial color={crimsonDeck} roughness={0.38} metalness={0.26} />
        </mesh>
        <mesh position={[0, 0.125, 0]} rotation={[Math.PI / 2, 0, Math.PI / 6]}>
          <torusGeometry args={[2.22, 0.062, 8, 6]} />
          <meshStandardMaterial
            color={PROCESS_PALETTE.champagneGold}
            metalness={0.92}
            roughness={0.18}
            emissive={PROCESS_PALETTE.antiqueGold}
            emissiveIntensity={goldEmissive}
          />
        </mesh>
      </group>
    );
  }

  // ISLAND 05 — LAUNCH & GROWTH: Multi-level circular Royal Crimson platform with prominent Antique Gold details
  return (
    <group>
      <mesh position={[0, -0.82, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.05, 0.75, 1.05, 40]} />
        <meshStandardMaterial color={PROCESS_PALETTE.midnightMaroon} roughness={0.52} metalness={0.32} />
      </mesh>
      <mesh position={[0, -0.14, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.25, 2.06, 0.34, 48]} />
        <meshStandardMaterial color={crimsonDeck} roughness={0.38} metalness={0.28} />
      </mesh>
      <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.68, 1.82, 0.24, 48]} />
        <meshStandardMaterial color={burgundyDeck} roughness={0.34} metalness={0.26} />
      </mesh>
      <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.1, 1.24, 0.2, 48]} />
        <meshStandardMaterial color="#580C17" roughness={0.32} metalness={0.28} />
      </mesh>
      {[
        { r: 2.24, y: 0.04 },
        { r: 1.68, y: 0.26 },
        { r: 1.1, y: 0.46 },
      ].map((ring, idx) => (
        <mesh key={`ml-ring-${idx}`} position={[0, ring.y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[ring.r, 0.05, 10, 56]} />
          <meshStandardMaterial
            color={PROCESS_PALETTE.champagneGold}
            metalness={0.92}
            roughness={0.18}
            emissive={PROCESS_PALETTE.antiqueGold}
            emissiveIntensity={goldEmissive}
          />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Bespoke 3D visual elements atop each of the 5 workflow islands (matching Section 8 verbatim).
 */
function IslandSignatureSculpture({
  stageIndex,
  screenTex,
}: {
  stageIndex: number;
  screenTex: THREE.CanvasTexture | null;
}) {
  if (stageIndex === 0) {
    // 01 DISCOVERY: Glowing golden lightbulb, client brief documents, floating idea orbs, requirement interface
    return (
      <group position={[0, 0.14, 0]}>
        {/* Glowing Golden Lightbulb Sculpture */}
        <group position={[0, 0.92, 0]}>
          <mesh position={[0, -0.58, 0]}>
            <cylinderGeometry args={[0.24, 0.3, 0.32, 16]} />
            <meshStandardMaterial color={PROCESS_PALETTE.antiqueGold} metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh position={[0, -0.34, 0]}>
            <cylinderGeometry args={[0.2, 0.2, 0.18, 16]} />
            <meshStandardMaterial color="#B5872C" metalness={0.88} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.12, 0]} castShadow>
            <sphereGeometry args={[0.42, 24, 24]} />
            <meshStandardMaterial
              color="#FFF4CE"
              emissive={PROCESS_PALETTE.champagneGold}
              emissiveIntensity={1.15}
              roughness={0.16}
              metalness={0.2}
            />
          </mesh>
          <mesh position={[0, 0.12, 0]} rotation={[Math.PI / 3, 0.4, 0]}>
            <torusGeometry args={[0.62, 0.022, 8, 40]} />
            <meshStandardMaterial
              color={PROCESS_PALETTE.champagneGold}
              emissive={PROCESS_PALETTE.antiqueGold}
              emissiveIntensity={0.8}
              metalness={0.9}
            />
          </mesh>
        </group>

        {/* Client Brief Documents Stack on Left */}
        <group position={[-1.08, 0.22, 0.42]} rotation={[0, 0.35, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.62, 0.38, 0.5]} />
            <meshStandardMaterial color={PROCESS_PALETTE.royalBurgundy} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.22, 0]} rotation={[-0.22, 0, 0]}>
            <boxGeometry args={[0.56, 0.04, 0.44]} />
            <meshStandardMaterial color={PROCESS_PALETTE.warmIvory} roughness={0.5} />
          </mesh>
        </group>

        {/* Project Requirement Interface Screen on Right */}
        <group position={[1.02, 0.62, -0.25]} rotation={[0, -0.45, 0]}>
          <mesh>
            <boxGeometry args={[0.98, 0.66, 0.06]} />
            <meshStandardMaterial color={PROCESS_PALETTE.antiqueGold} metalness={0.88} roughness={0.24} />
          </mesh>
          <mesh position={[0, 0, 0.036]}>
            <planeGeometry args={[0.88, 0.56]} />
            <meshStandardMaterial
              map={screenTex ?? undefined}
              emissive="#FFFFFF"
              emissiveMap={screenTex ?? undefined}
              emissiveIntensity={0.65}
            />
          </mesh>
        </group>

        {/* Floating Idea Spheres */}
        {[
          [-0.78, 1.28, -0.52],
          [0.74, 1.44, 0.42],
          [-0.45, 1.62, 0.55],
        ].map(([x, y, z], i) => (
          <mesh key={`idea-${i}`} position={[x, y, z]}>
            <octahedronGeometry args={[0.11, 0]} />
            <meshStandardMaterial
              color={PROCESS_PALETTE.champagneGold}
              emissive={PROCESS_PALETTE.champagneGold}
              emissiveIntensity={0.9}
              metalness={0.9}
            />
          </mesh>
        ))}
      </group>
    );
  }

  if (stageIndex === 1) {
    // 02 STRATEGY & PLANNING: Chess-inspired strategy sculpture, planning dashboard, roadmap hologram
    return (
      <group position={[0, 0.14, 0]}>
        {/* Chess-Inspired Golden King Strategy Sculpture */}
        <group position={[-0.15, 0.05, 0.1]}>
          <mesh position={[0, 0.12, 0]} castShadow>
            <cylinderGeometry args={[0.42, 0.48, 0.22, 20]} />
            <meshStandardMaterial color={PROCESS_PALETTE.antiqueGold} metalness={0.92} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.58, 0]} castShadow>
            <cylinderGeometry args={[0.19, 0.34, 0.72, 20]} />
            <meshStandardMaterial color={PROCESS_PALETTE.champagneGold} metalness={0.92} roughness={0.18} />
          </mesh>
          <mesh position={[0, 1.04, 0]} castShadow>
            <cylinderGeometry args={[0.3, 0.18, 0.26, 16]} />
            <meshStandardMaterial color={PROCESS_PALETTE.antiqueGold} metalness={0.94} roughness={0.16} />
          </mesh>
          {/* Crown Cross */}
          <mesh position={[0, 1.32, 0]}>
            <boxGeometry args={[0.08, 0.32, 0.08]} />
            <meshStandardMaterial
              color={PROCESS_PALETTE.champagneGold}
              emissive={PROCESS_PALETTE.antiqueGold}
              emissiveIntensity={0.55}
              metalness={0.95}
            />
          </mesh>
          <mesh position={[0, 1.36, 0]}>
            <boxGeometry args={[0.24, 0.08, 0.08]} />
            <meshStandardMaterial
              color={PROCESS_PALETTE.champagneGold}
              emissive={PROCESS_PALETTE.antiqueGold}
              emissiveIntensity={0.55}
              metalness={0.95}
            />
          </mesh>
        </group>

        {/* Planning Dashboard Screen */}
        <group position={[0.96, 0.68, -0.35]} rotation={[0, -0.45, 0]}>
          <mesh>
            <boxGeometry args={[1.08, 0.72, 0.06]} />
            <meshStandardMaterial color={PROCESS_PALETTE.antiqueGold} metalness={0.88} roughness={0.24} />
          </mesh>
          <mesh position={[0, 0, 0.036]}>
            <planeGeometry args={[0.98, 0.62]} />
            <meshStandardMaterial
              map={screenTex ?? undefined}
              emissive="#FFFFFF"
              emissiveMap={screenTex ?? undefined}
              emissiveIntensity={0.68}
            />
          </mesh>
        </group>

        {/* Ascending Research & Analytics Pillars on Left */}
        {[0.38, 0.62, 0.88].map((h, i) => (
          <mesh key={`strat-bar-${i}`} position={[-1.12 + i * 0.24, h / 2, -0.45]} castShadow>
            <boxGeometry args={[0.16, h, 0.16]} />
            <meshStandardMaterial
              color={i === 2 ? PROCESS_PALETTE.champagneGold : PROCESS_PALETTE.antiqueGold}
              metalness={0.88}
              roughness={0.22}
              emissive={PROCESS_PALETTE.antiqueGold}
              emissiveIntensity={0.35}
            />
          </mesh>
        ))}

        {/* Golden Roadmap Hologram Arc */}
        <mesh position={[0, 0.65, 0]} rotation={[0.15, 0.6, 0]}>
          <torusGeometry args={[1.38, 0.02, 8, 48, Math.PI]} />
          <meshStandardMaterial
            color={PROCESS_PALETTE.champagneGold}
            emissive={PROCESS_PALETTE.champagneGold}
            emissiveIntensity={0.85}
          />
        </mesh>
      </group>
    );
  }

  if (stageIndex === 2) {
    // 03 DESIGN & DEVELOPMENT: Premium workstation, website previews, creative displays
    return (
      <group position={[0, 0.14, 0]}>
        {/* Sculpted Studio Workstation Desk */}
        <mesh position={[0, 0.42, -0.05]} castShadow receiveShadow>
          <boxGeometry args={[1.72, 0.1, 0.88]} />
          <meshStandardMaterial color={PROCESS_PALETTE.royalBurgundy} roughness={0.38} metalness={0.26} />
        </mesh>
        {[-0.72, 0.72].map((lx, i) => (
          <mesh key={`desk-leg-${i}`} position={[lx, 0.21, -0.05]}>
            <boxGeometry args={[0.1, 0.42, 0.72]} />
            <meshStandardMaterial color={PROCESS_PALETTE.antiqueGold} metalness={0.9} roughness={0.22} />
          </mesh>
        ))}

        {/* Central Wide Website Interface Display */}
        <group position={[0, 0.92, -0.18]}>
          <mesh position={[0, -0.34, 0]}>
            <boxGeometry args={[0.14, 0.26, 0.12]} />
            <meshStandardMaterial color={PROCESS_PALETTE.antiqueGold} metalness={0.9} />
          </mesh>
          <mesh castShadow>
            <boxGeometry args={[1.28, 0.76, 0.06]} />
            <meshStandardMaterial color="#180609" metalness={0.75} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0, 0.036]}>
            <planeGeometry args={[1.18, 0.66]} />
            <meshStandardMaterial
              map={screenTex ?? undefined}
              emissive="#FFFFFF"
              emissiveMap={screenTex ?? undefined}
              emissiveIntensity={0.72}
            />
          </mesh>
        </group>

        {/* Twin Angled Creative Design & Development Side Screens */}
        {[-1.12, 1.12].map((sx, idx) => (
          <group
            key={`side-scr-${idx}`}
            position={[sx, 0.9, 0.08]}
            rotation={[0, sx < 0 ? 0.42 : -0.42, 0]}
          >
            <mesh>
              <boxGeometry args={[0.78, 0.56, 0.05]} />
              <meshStandardMaterial color={PROCESS_PALETTE.antiqueGold} metalness={0.88} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0, 0.03]}>
              <planeGeometry args={[0.7, 0.48]} />
              <meshStandardMaterial
                map={screenTex ?? undefined}
                emissive="#FFFFFF"
                emissiveMap={screenTex ?? undefined}
                emissiveIntensity={0.58}
              />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (stageIndex === 3) {
    // 04 TESTING & REFINEMENT: Golden quality-control shield, inspection interface, performance charts
    return (
      <group position={[0, 0.14, 0]}>
        {/* Golden Quality-Control Shield Emblem */}
        <group position={[0, 0.88, 0.12]}>
          <mesh position={[0, -0.62, 0]}>
            <cylinderGeometry args={[0.32, 0.42, 0.24, 6]} />
            <meshStandardMaterial color={PROCESS_PALETTE.antiqueGold} metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh castShadow>
            <cylinderGeometry args={[0.56, 0.22, 0.96, 6]} />
            <meshStandardMaterial
              color={PROCESS_PALETTE.champagneGold}
              metalness={0.92}
              roughness={0.18}
              emissive={PROCESS_PALETTE.antiqueGold}
              emissiveIntensity={0.42}
            />
          </mesh>
          {/* Checkmark Crest on Shield Front */}
          <mesh position={[-0.08, 0.02, 0.42]} rotation={[0, 0, -0.7]}>
            <boxGeometry args={[0.09, 0.26, 0.06]} />
            <meshStandardMaterial color={PROCESS_PALETTE.deepCrimson} roughness={0.35} />
          </mesh>
          <mesh position={[0.1, 0.1, 0.42]} rotation={[0, 0, 0.72]}>
            <boxGeometry args={[0.09, 0.44, 0.06]} />
            <meshStandardMaterial color={PROCESS_PALETTE.deepCrimson} roughness={0.35} />
          </mesh>
        </group>

        {/* Quality Inspection & Checklist Screen on Left */}
        <group position={[-1.06, 0.68, -0.25]} rotation={[0, 0.46, 0]}>
          <mesh>
            <boxGeometry args={[1.02, 0.68, 0.06]} />
            <meshStandardMaterial color={PROCESS_PALETTE.antiqueGold} metalness={0.88} roughness={0.24} />
          </mesh>
          <mesh position={[0, 0, 0.036]}>
            <planeGeometry args={[0.92, 0.58]} />
            <meshStandardMaterial
              map={screenTex ?? undefined}
              emissive="#FFFFFF"
              emissiveMap={screenTex ?? undefined}
              emissiveIntensity={0.68}
            />
          </mesh>
        </group>

        {/* Performance Check Chart Columns on Right */}
        {[0.44, 0.72, 0.98, 1.2].map((h, i) => (
          <mesh key={`qa-bar-${i}`} position={[0.78 + i * 0.22, h / 2, -0.35]} castShadow>
            <boxGeometry args={[0.14, h, 0.14]} />
            <meshStandardMaterial
              color={i === 3 ? PROCESS_PALETTE.champagneGold : PROCESS_PALETTE.antiqueGold}
              metalness={0.9}
              roughness={0.2}
              emissive={PROCESS_PALETTE.antiqueGold}
              emissiveIntensity={0.38}
            />
          </mesh>
        ))}
      </group>
    );
  }

  // 05 LAUNCH & GROWTH: Golden rocket sculpture, growth analytics, launch visualisation
  return (
    <group position={[0, 0.48, 0]}>
      {/* Sculpted Golden Rocket Sculpture */}
      <group position={[0, 0.85, 0]}>
        {/* Rocket Body */}
        <mesh castShadow>
          <cylinderGeometry args={[0.24, 0.3, 1.05, 20]} />
          <meshStandardMaterial
            color={PROCESS_PALETTE.champagneGold}
            metalness={0.94}
            roughness={0.16}
            emissive={PROCESS_PALETTE.antiqueGold}
            emissiveIntensity={0.35}
          />
        </mesh>
        {/* Nose Cone */}
        <mesh position={[0, 0.8, 0]} castShadow>
          <coneGeometry args={[0.24, 0.56, 20]} />
          <meshStandardMaterial
            color="#FFF2CC"
            metalness={0.92}
            roughness={0.14}
            emissive={PROCESS_PALETTE.champagneGold}
            emissiveIntensity={0.55}
          />
        </mesh>
        {/* Crimson Porthole Ring */}
        <mesh position={[0, 0.18, 0.245]}>
          <torusGeometry args={[0.11, 0.025, 10, 24]} />
          <meshStandardMaterial color={PROCESS_PALETTE.royalBurgundy} roughness={0.35} />
        </mesh>
        {/* Three Sculpted Launch Fins */}
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, i) => (
          <mesh
            key={`fin-${i}`}
            position={[Math.cos(ang) * 0.32, -0.36, Math.sin(ang) * 0.32]}
            rotation={[0, -ang, 0]}
            castShadow
          >
            <boxGeometry args={[0.26, 0.42, 0.06]} />
            <meshStandardMaterial color={PROCESS_PALETTE.royalBurgundy} metalness={0.45} roughness={0.35} />
          </mesh>
        ))}
        {/* Warm Thruster Launch Glow */}
        <mesh position={[0, -0.68, 0]}>
          <coneGeometry args={[0.22, 0.36, 16]} />
          <meshBasicMaterial color="#FFE599" transparent opacity={0.85} />
        </mesh>
      </group>

      {/* Growth Analytics Display Panel */}
      <group position={[0.98, 0.32, 0.42]} rotation={[0, -0.52, 0]}>
        <mesh>
          <boxGeometry args={[0.94, 0.62, 0.06]} />
          <meshStandardMaterial color={PROCESS_PALETTE.antiqueGold} metalness={0.88} roughness={0.24} />
        </mesh>
        <mesh position={[0, 0, 0.036]}>
          <planeGeometry args={[0.84, 0.52]} />
          <meshStandardMaterial
            map={screenTex ?? undefined}
            emissive="#FFFFFF"
            emissiveMap={screenTex ?? undefined}
            emissiveIntensity={0.72}
          />
        </mesh>
      </group>

      {/* Rising Digital Success Indicators on Left */}
      {[0.32, 0.56, 0.84].map((h, i) => (
        <mesh key={`growth-bar-${i}`} position={[-1.08 + i * 0.22, h / 2 - 0.18, 0.36]} castShadow>
          <boxGeometry args={[0.15, h, 0.15]} />
          <meshStandardMaterial
            color={PROCESS_PALETTE.champagneGold}
            metalness={0.92}
            roughness={0.18}
            emissive={PROCESS_PALETTE.antiqueGold}
            emissiveIntensity={0.45}
          />
        </mesh>
      ))}
    </group>
  );
}

interface FloatingWorkflowIslandProps {
  spec: ProcessIslandSpec;
  index: number;
  angle: number;
  orbitRadius: number;
  isHovered: boolean;
  isDragActiveRef: React.MutableRefObject<boolean>;
  onHover: (id: string | null) => void;
  onSelect: (index: number) => void;
}

/**
 * Individual clickable floating architectural workflow island.
 * Positioned along the orbital ring; moves cleanly with the parent rotating ecosystem
 * (never spins independently on its own axis).
 */
export function FloatingWorkflowIsland({
  spec,
  index,
  angle,
  orbitRadius,
  isHovered,
  isDragActiveRef,
  onHover,
  onSelect,
}: FloatingWorkflowIslandProps) {
  const hoverGroupRef = useRef<THREE.Group>(null);
  const beaconRef = useRef<THREE.PointLight>(null);
  const hoveredLocalRef = useRef(false);
  const screenTex = useMemo(() => createInterfaceScreenTexture(index), [index]);

  useEffect(() => {
    return () => {
      screenTex?.dispose();
      if (hoveredLocalRef.current) {
        hoveredLocalRef.current = false;
        document.body.style.cursor = 'auto';
      }
    };
  }, [screenTex]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (hoverGroupRef.current) {
      const targetY = isHovered ? 0.32 : 0;
      const targetScale = isHovered ? 1.06 : 1;
      hoverGroupRef.current.position.y = THREE.MathUtils.lerp(
        hoverGroupRef.current.position.y,
        targetY,
        dt * 8,
      );
      const nextScale = THREE.MathUtils.lerp(hoverGroupRef.current.scale.x, targetScale, dt * 8);
      hoverGroupRef.current.scale.setScalar(nextScale);
    }
    if (beaconRef.current) {
      const targetInt = isHovered ? 2.6 : 0.95;
      beaconRef.current.intensity = THREE.MathUtils.lerp(beaconRef.current.intensity, targetInt, dt * 7);
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (isDragActiveRef.current) return;
    onSelect(index);
  };

  return (
    <group rotation={[0, angle, 0]}>
      <group position={[0, 0, orbitRadius]}>
        <group
          ref={hoverGroupRef}
          onClick={handleClick}
          onPointerOver={(e) => {
            e.stopPropagation();
            hoveredLocalRef.current = true;
            onHover(spec.id);
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            hoveredLocalRef.current = false;
            onHover(null);
            document.body.style.cursor = 'auto';
          }}
        >
          <IslandPlatformBase shape={spec.shape} hovered={isHovered} />
          <IslandSignatureSculpture stageIndex={index} screenTex={screenTex} />

          {/* Subtle Golden Outer Hover Outline Halo */}
          {isHovered && (
            <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[2.56, 0.045, 10, 56]} />
              <meshBasicMaterial color={PROCESS_PALETTE.champagneGold} transparent opacity={0.88} />
            </mesh>
          )}

          {/* Crisp Double-Sided 3D Island Stage Marker & Title (readable from any orbital angle) */}
          <group position={[0, 0.5, 2.48]}>
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[2.94, 0.86, 0.06]} />
              <meshStandardMaterial color="#180609" roughness={0.45} metalness={0.3} />
            </mesh>
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[3.04, 0.96, 0.036]} />
              <meshStandardMaterial
                color={isHovered ? PROCESS_PALETTE.champagneGold : PROCESS_PALETTE.antiqueGold}
                metalness={0.92}
                roughness={0.2}
                emissive={PROCESS_PALETTE.antiqueGold}
                emissiveIntensity={isHovered ? 0.78 : 0.32}
              />
            </mesh>
            {[0.036, -0.036].map((zFace, faceIdx) => (
              <group
                key={`plaque-face-${faceIdx}`}
                position={[0, 0, zFace]}
                rotation={[0, zFace < 0 ? Math.PI : 0, 0]}
              >
                <Text
                  font="/fonts/CormorantGaramond-Bold.ttf"
                  position={[0, 0.2, 0]}
                  fontSize={0.165}
                  letterSpacing={0.26}
                  color="#F3CD75"
                  anchorX="center"
                  anchorY="middle"
                  fontWeight={700}
                >
                  {`ZONE ${spec.numberLabel}`}
                </Text>
                <Text
                 font="/fonts/CormorantGaramond-Bold.ttf"
                  position={[0, -0.12, 0]}
                  fontSize={0.265}
                  letterSpacing={0.07}
                  color="#F5EBDD"
                  anchorX="center"
                  anchorY="middle"
                  maxWidth={2.74}
                >
                  {spec.title}
                </Text>
              </group>
            ))}
          </group>

          {/* Subtle Golden Hover Beacon Light */}
          <pointLight
            ref={beaconRef}
            position={[0, 2.1, 0.6]}
            intensity={0.9}
            distance={8.5}
            color="#FFE29E"
          />
        </group>
      </group>
    </group>
  );
}
