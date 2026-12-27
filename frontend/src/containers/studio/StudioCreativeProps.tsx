import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Baked } from '@/three/Baked';
import { ROYAL_PALETTE } from './studioContent';

/**
 * Procedural cinematic 35mm filmstrip texture with sprocket holes and warm production frames.
 */
function createFilmstripTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const width = 1024;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Dark film stock base with subtle golden sheen
  ctx.fillStyle = '#140608';
  ctx.fillRect(0, 0, width, height);

  // Gold edge trim lines
  ctx.fillStyle = 'rgba(212, 166, 61, 0.55)';
  ctx.fillRect(0, 4, width, 3);
  ctx.fillRect(0, height - 7, width, 3);

  // Top & bottom sprocket perforations
  ctx.fillStyle = '#F3CD75';
  for (let x = 14; x < width; x += 32) {
    ctx.fillRect(x, 14, 16, 18);
    ctx.fillRect(x, height - 32, 16, 18);
  }

  // 5 distinct visual production frames along the strip
  const frameW = 186;
  const frameH = 166;
  const gap = 18;
  const palette = [
    ['#6B131E', '#D4A63D'],
    ['#2A1424', '#F3CD75'],
    ['#4E121A', '#E29E45'],
    ['#241118', '#D4A63D'],
    ['#5B1420', '#F0C066'],
  ];

  for (let i = 0; i < 5; i++) {
    const fx = 12 + i * (frameW + gap);
    const fy = 45;
    const [c1, c2] = palette[i];

    const grad = ctx.createLinearGradient(fx, fy, fx + frameW, fy + frameH);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(fx, fy, frameW, frameH);

    // Subtle production silhouettes inside each frame (camera lens, clapper, waveform, studio lights)
    ctx.strokeStyle = 'rgba(255, 245, 220, 0.72)';
    ctx.lineWidth = 3;
    ctx.strokeRect(fx + 6, fy + 6, frameW - 12, frameH - 12);

    ctx.fillStyle = 'rgba(24, 6, 9, 0.42)';
    if (i % 3 === 0) {
      // Camera lens aperture frame
      ctx.beginPath();
      ctx.arc(fx + frameW * 0.5, fy + frameH * 0.5, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F3CD75';
      ctx.beginPath();
      ctx.arc(fx + frameW * 0.5, fy + frameH * 0.5, 24, 0, Math.PI * 2);
      ctx.stroke();
    } else if (i % 3 === 1) {
      // Cinematography framing grid + horizon
      ctx.fillRect(fx + 18, fy + 98, frameW - 36, 44);
      ctx.strokeStyle = 'rgba(245, 235, 221, 0.65)';
      ctx.beginPath();
      ctx.moveTo(fx + frameW * 0.35, fy + 20);
      ctx.lineTo(fx + frameW * 0.35, fy + frameH - 20);
      ctx.moveTo(fx + frameW * 0.65, fy + 20);
      ctx.lineTo(fx + frameW * 0.65, fy + frameH - 20);
      ctx.stroke();
    } else {
      // Audio / editing timeline bars
      for (let b = 0; b < 7; b++) {
        const bh = 24 + ((b * 19) % 58);
        ctx.fillStyle = 'rgba(255, 234, 178, 0.75)';
        ctx.fillRect(fx + 24 + b * 20, fy + frameH - 28 - bh, 12, bh);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(1.6, 1);
  return tex;
}

/**
 * Procedural NLE video-editing interface displayed on the right-side editing laptop screen.
 */
function createEditingScreenTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Dark pro-NLE workspace
  ctx.fillStyle = '#12080B';
  ctx.fillRect(0, 0, 512, 320);

  // Top menu bar
  ctx.fillStyle = '#220C12';
  ctx.fillRect(0, 0, 512, 22);
  ctx.fillStyle = '#F3CD75';
  ctx.fillRect(10, 7, 42, 8);
  ctx.fillStyle = 'rgba(245, 235, 221, 0.45)';
  ctx.fillRect(62, 8, 28, 6);
  ctx.fillRect(98, 8, 28, 6);

  // Main program monitor preview (center-left)
  const monGrad = ctx.createLinearGradient(14, 30, 316, 176);
  monGrad.addColorStop(0, '#5E0E1A');
  monGrad.addColorStop(0.55, '#9A252D');
  monGrad.addColorStop(1, '#D4A63D');
  ctx.fillStyle = monGrad;
  ctx.fillRect(14, 30, 304, 146);
  ctx.strokeStyle = '#D4A63D';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 30, 304, 146);

  // Golden center preview emblem
  ctx.strokeStyle = 'rgba(255, 240, 198, 0.85)';
  ctx.beginPath();
  ctx.arc(166, 103, 28, 0, Math.PI * 2);
  ctx.stroke();

  // Color grading & inspector panel (right)
  ctx.fillStyle = '#1C0A10';
  ctx.fillRect(328, 30, 170, 146);
  ctx.strokeStyle = 'rgba(212, 166, 61, 0.35)';
  ctx.strokeRect(328, 30, 170, 146);

  // Color wheels
  [364, 414, 464].forEach((cx, idx) => {
    ctx.strokeStyle = idx === 1 ? '#F3CD75' : '#C98A3A';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, 72, 18, 0, Math.PI * 2);
    ctx.stroke();
  });
  // Waveform scopes
  for (let i = 0; i < 24; i++) {
    const h = 14 + ((i * 17) % 42);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(243, 205, 117, 0.72)' : 'rgba(186, 54, 72, 0.75)';
    ctx.fillRect(340 + i * 6, 164 - h, 4, h);
  }

  // Multi-track timeline (bottom)
  ctx.fillStyle = '#19080D';
  ctx.fillRect(14, 186, 484, 120);
  const tracks = [
    { y: 196, color: '#D4A63D', segments: [[24, 110], [142, 148], [298, 174]] },
    { y: 224, color: '#9E1F32', segments: [[48, 164], [220, 120], [348, 130]] },
    { y: 252, color: '#C87E34', segments: [[24, 210], [244, 232]] },
    { y: 280, color: '#4B8E78', segments: [[24, 452]] },
  ];
  tracks.forEach((tr) => {
    tr.segments.forEach(([sx, sw]) => {
      ctx.fillStyle = tr.color;
      ctx.fillRect(sx, tr.y, sw, 20);
    });
  });

  // Playhead cursor line
  ctx.fillStyle = '#FFF3CC';
  ctx.fillRect(212, 186, 2.5, 120);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Curved floating cinematic filmstrip positioned in the upper-left behind the central logo stage.
 */
function CurvedFilmstrip({
  position,
  reducedMotion,
}: {
  position: [number, number, number];
  reducedMotion: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const filmTex = useMemo(() => createFilmstripTexture(), []);

  // Build an elegant S-curved ribbon geometry arcing gently behind the left side of the stage
  const ribbonGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(5.6, 1.05, 42, 4);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const zCurve = Math.sin(x * 0.52) * 0.72 - x * x * 0.045;
      const yWave = Math.cos(x * 0.45) * 0.34;
      pos.setXYZ(i, x, y + yWave, zCurve);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      filmTex?.dispose();
      ribbonGeo.dispose();
    };
  }, [filmTex, ribbonGeo]);

  useFrame((state, delta) => {
    if (reducedMotion) return;
    if (groupRef.current) {
      const t = state.clock.elapsedTime;
      groupRef.current.position.y = position[1] + Math.sin(t * 0.75) * 0.14;
      groupRef.current.rotation.z = 0.24 + Math.sin(t * 0.5) * 0.03;
    }
    if (filmTex) {
      filmTex.offset.x = (filmTex.offset.x + delta * 0.045) % 1;
    }
  });

  return (
    <group ref={groupRef} userData={{ live: true }} position={position} rotation={[0.08, 0.36, 0.24]}>
      <mesh geometry={ribbonGeo}>
        <meshStandardMaterial
          map={filmTex ?? undefined}
          color="#FFFFFF"
          roughness={0.34}
          metalness={0.3}
          emissive="#D4A63D"
          emissiveMap={filmTex ?? undefined}
          emissiveIntensity={0.42}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/**
 * Left-side professional cinema camera mounted on a sturdy studio tripod.
 */
function CinemaCameraOnTripod({
  position,
  reducedMotion,
}: {
  position: [number, number, number];
  reducedMotion: boolean;
}) {
  const headRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!headRef.current || reducedMotion) return;
    headRef.current.rotation.y = 0.42 + Math.sin(state.clock.elapsedTime * 0.48) * 0.09;
  });

  const tripodLegs: [number, number, number, number][] = [
    [0.34, 0.92, 0.28, -0.22],
    [-0.36, 0.92, 0.24, 0.22],
    [0.02, 0.92, -0.38, 0.02],
  ];

  return (
    <group position={position}>
      {/* Splayed 3-leg studio tripod */}
      {tripodLegs.map(([lx, ly, lz, rz], idx) => (
        <mesh
          key={`leg-${idx}`}
          position={[lx, ly, lz]}
          rotation={[lz > 0 ? -0.22 : 0.25, 0, rz]}
          castShadow
        >
          <cylinderGeometry args={[0.032, 0.026, 1.98, 10]} />
          <meshStandardMaterial color="#231D20" metalness={0.72} roughness={0.35} />
        </mesh>
      ))}
      {/* Center tripod spreader collar & gold trim */}
      <mesh position={[0, 1.84, 0]}>
        <cylinderGeometry args={[0.16, 0.19, 0.18, 16]} />
        <meshStandardMaterial color="#1B1619" metalness={0.75} roughness={0.32} />
      </mesh>
      <mesh position={[0, 1.93, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.15, 0.018, 8, 20]} />
        <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.9} roughness={0.22} />
      </mesh>

      {/* Swiveling Fluid Head + Cinema Camera Body */}
      <group ref={headRef} userData={{ live: true }} position={[0, 2.22, 0]} rotation={[0.04, 0.42, 0]}>
        <Baked>
        {/* Main cinema camera body */}
        <mesh castShadow>
          <boxGeometry args={[0.52, 0.48, 0.78]} />
          <meshStandardMaterial color="#1E191D" metalness={0.62} roughness={0.36} />
        </mesh>
        {/* Top handle */}
        <mesh position={[0, 0.34, -0.02]}>
          <boxGeometry args={[0.1, 0.07, 0.56]} />
          <meshStandardMaterial color="#2B2428" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.28, 0.18]}>
          <boxGeometry args={[0.08, 0.14, 0.08]} />
          <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.85} roughness={0.25} />
        </mesh>
        {/* Prime Cinema Lens Barrel + Gold Focus Ring */}
        <mesh position={[0, 0.02, 0.56]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.18, 0.42, 20]} />
          <meshStandardMaterial color="#181417" metalness={0.78} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.02, 0.58]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.175, 0.018, 8, 24]} />
          <meshStandardMaterial color={ROYAL_PALETTE.champagneGold} metalness={0.92} roughness={0.2} />
        </mesh>
        {/* Matte box hood */}
        <mesh position={[0, 0.02, 0.82]}>
          <boxGeometry args={[0.48, 0.36, 0.18]} />
          <meshStandardMaterial color="#120F12" roughness={0.5} metalness={0.4} />
        </mesh>
        {/* Optical front lens glass */}
        <mesh position={[0, 0.02, 0.78]}>
          <circleGeometry args={[0.13, 20]} />
          <meshStandardMaterial
            color="#29487A"
            metalness={0.95}
            roughness={0.08}
            emissive="#4A74B8"
            emissiveIntensity={0.35}
          />
        </mesh>
        {/* Side director monitor */}
        <mesh position={[0.36, 0.04, -0.04]} rotation={[0, -0.35, 0]}>
          <boxGeometry args={[0.04, 0.24, 0.36]} />
          <meshStandardMaterial
            color="#2A1218"
            emissive={ROYAL_PALETTE.antiqueGold}
            emissiveIntensity={0.32}
          />
        </mesh>
        {/* Recording red tally LED */}
        <mesh position={[0.2, 0.21, 0.36]}>
          <sphereGeometry args={[0.026, 8, 8]} />
          <meshBasicMaterial color="#FF3B30" />
        </mesh>
        </Baked>
      </group>
    </group>
  );
}

/**
 * Upper-right hovering cinema quadcopter drone with spinning rotors and camera gimbal.
 */
function HoveringDrone({
  position,
  reducedMotion,
}: {
  position: [number, number, number];
  reducedMotion: boolean;
}) {
  const droneRef = useRef<THREE.Group>(null);
  const rotorRefs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame((state, delta) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    if (droneRef.current) {
      droneRef.current.position.y = position[1] + Math.sin(t * 1.9) * 0.14;
      droneRef.current.rotation.z = Math.sin(t * 1.2) * 0.055;
      droneRef.current.rotation.x = 0.08 + Math.cos(t * 1.05) * 0.04;
    }
    rotorRefs.current.forEach((mesh, idx) => {
      if (mesh) {
        mesh.rotation.y += delta * (idx % 2 === 0 ? 22 : -22);
      }
    });
  });

  const arms: [number, number][] = [
    [-0.46, 0.38],
    [0.46, 0.38],
    [-0.46, -0.38],
    [0.46, -0.38],
  ];

  return (
    <group ref={droneRef} userData={{ live: true }} position={position} rotation={[0.08, -0.45, 0]}>
      {/* Central fuselage */}
      <mesh castShadow>
        <boxGeometry args={[0.46, 0.14, 0.56]} />
        <meshStandardMaterial color="#1C181C" metalness={0.72} roughness={0.28} />
      </mesh>
      {/* Golden crest accent strip */}
      <mesh position={[0, 0.075, 0]}>
        <boxGeometry args={[0.22, 0.02, 0.42]} />
        <meshStandardMaterial color={ROYAL_PALETTE.champagneGold} metalness={0.92} roughness={0.2} />
      </mesh>
      {/* Under-slung gimbal camera */}
      <mesh position={[0, -0.14, 0.14]}>
        <sphereGeometry args={[0.095, 14, 14]} />
        <meshStandardMaterial color="#181518" metalness={0.8} roughness={0.2} />
      </mesh>
      <mesh position={[0, -0.14, 0.23]}>
        <circleGeometry args={[0.045, 12]} />
        <meshStandardMaterial color="#3B6AA8" metalness={0.95} roughness={0.08} />
      </mesh>

      {/* Four rotor arms, motors, spinning blades & gold status LEDs */}
      {arms.map(([ax, az], idx) => (
        <group key={`arm-${idx}`}>
          <mesh
            position={[ax * 0.52, 0.02, az * 0.52]}
            rotation={[0, Math.atan2(ax, az), Math.PI / 2]}
          >
            <cylinderGeometry args={[0.022, 0.026, 0.62, 8]} />
            <meshStandardMaterial color="#272226" metalness={0.75} roughness={0.32} />
          </mesh>
          <mesh position={[ax, 0.05, az]}>
            <cylinderGeometry args={[0.055, 0.055, 0.07, 12]} />
            <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.88} roughness={0.24} />
          </mesh>
          {/* Spinning rotor blade bar */}
          <mesh
            ref={(el) => {
              rotorRefs.current[idx] = el;
            }}
            position={[ax, 0.1, az]}
          >
            <boxGeometry args={[0.48, 0.012, 0.045]} />
            <meshStandardMaterial color="#E2E8F0" transparent opacity={0.68} />
          </mesh>
          {/* Soft motion blur disc */}
          <mesh position={[ax, 0.098, az]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.06, 0.24, 24]} />
            <meshBasicMaterial
              color={ROYAL_PALETTE.champagneGold}
              transparent
              opacity={0.18}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Status LED */}
          <mesh position={[ax, 0.0, az]}>
            <sphereGeometry args={[0.024, 8, 8]} />
            <meshBasicMaterial color={ROYAL_PALETTE.champagneGold} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Right-side editing laptop displaying a glowing NLE video-editing interface on a studio pedestal.
 */
function EditingLaptopStation({
  position,
  reducedMotion,
}: {
  position: [number, number, number];
  reducedMotion: boolean;
}) {
  const screenTex = useMemo(() => createEditingScreenTexture(), []);
  const floatRef = useRef<THREE.Group>(null);

  useEffect(() => {
    return () => {
      screenTex?.dispose();
    };
  }, [screenTex]);

  useFrame((state) => {
    if (!floatRef.current || reducedMotion) return;
    floatRef.current.rotation.y = -0.52 + Math.sin(state.clock.elapsedTime * 0.42) * 0.04;
  });

  return (
    <group position={position}>
      {/* Royal crimson & antique-gold studio pedestal stand */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <cylinderGeometry args={[0.52, 0.58, 0.12, 24]} />
        <meshStandardMaterial color={ROYAL_PALETTE.deepCrimson} roughness={0.4} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.84, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.09, 1.48, 14]} />
        <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.88} roughness={0.24} />
      </mesh>
      <mesh position={[0, 1.58, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.18, 0.07, 0.86]} />
        <meshStandardMaterial color={ROYAL_PALETTE.deepCrimson} roughness={0.38} metalness={0.28} />
      </mesh>
      <mesh position={[0, 1.58, 0]}>
        <boxGeometry args={[1.22, 0.04, 0.9]} />
        <meshStandardMaterial color={ROYAL_PALETTE.antiqueGold} metalness={0.86} roughness={0.25} />
      </mesh>

      {/* Sleek Laptop */}
      <group ref={floatRef} userData={{ live: true }} position={[0, 1.64, 0]} rotation={[0, -0.52, 0]}>
        <Baked>
        {/* Keyboard deck */}
        <mesh position={[0, 0.02, 0.08]} castShadow>
          <boxGeometry args={[0.92, 0.036, 0.64]} />
          <meshStandardMaterial color="#231D21" metalness={0.82} roughness={0.25} />
        </mesh>
        {/* Subtle backlit keyboard */}
        <mesh position={[0, 0.042, 0.04]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.78, 0.34]} />
          <meshBasicMaterial color={ROYAL_PALETTE.antiqueGold} transparent opacity={0.22} />
        </mesh>
        {/* Hinged open display lid */}
        <group position={[0, 0.04, -0.23]} rotation={[-0.24, 0, 0]}>
          <mesh position={[0, 0.32, 0]} castShadow>
            <boxGeometry args={[0.92, 0.62, 0.028]} />
            <meshStandardMaterial color="#1A1518" metalness={0.82} roughness={0.24} />
          </mesh>
          {/* Illuminated Video Editing Screen */}
          <mesh position={[0, 0.32, 0.018]}>
            <planeGeometry args={[0.85, 0.54]} />
            <meshStandardMaterial
              map={screenTex ?? undefined}
              color="#FFFFFF"
              emissive="#FFFFFF"
              emissiveMap={screenTex ?? undefined}
              emissiveIntensity={0.85}
              roughness={0.2}
            />
          </mesh>
        </group>
        </Baked>
      </group>
    </group>
  );
}

/**
 * Right-side professional studio softbox key light mounted on a tall tripod stand.
 */

function createFounderCrestTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep royal crimson background
  const bg = ctx.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#710F1B');
  bg.addColorStop(0.5, '#4A0D16');
  bg.addColorStop(1, '#24060B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Ornate double gold border
  ctx.strokeStyle = '#D4A63D';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 476, 476);

  ctx.strokeStyle = '#F3CD75';
  ctx.lineWidth = 2;
  ctx.strokeRect(31, 31, 450, 450);

  // Decorative corner details
  ctx.lineWidth = 4;
  [[48, 48], [464, 48], [48, 464], [464, 464]].forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Crown
  ctx.save();
  ctx.translate(256, 105);
  ctx.strokeStyle = '#F3CD75';
  ctx.fillStyle = '#D4A63D';
  ctx.lineWidth = 7;

  ctx.beginPath();
  ctx.moveTo(-72, 30);
  ctx.lineTo(-82, -22);
  ctx.lineTo(-36, 5);
  ctx.lineTo(0, -48);
  ctx.lineTo(36, 5);
  ctx.lineTo(82, -22);
  ctx.lineTo(72, 30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillRect(-72, 36, 144, 12);
  ctx.restore();

  // Laurel branches
  ctx.strokeStyle = '#D4A63D';
  ctx.lineWidth = 5;

  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.moveTo(256 + side * 115, 365);
    ctx.quadraticCurveTo(
      256 + side * 175,
      255,
      256 + side * 105,
      190
    );
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const y = 220 + i * 23;
      const x = 256 + side * (145 - i * 5);

      ctx.beginPath();
      ctx.ellipse(
        x,
        y,
        12,
        25,
        side * -0.65,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = '#D4A63D';
      ctx.fill();
    }
  });

  // HS monogram
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(243, 205, 117, 0.65)';
  ctx.shadowBlur = 18;

  ctx.font = 'bold 142px Georgia, serif';
  ctx.fillStyle = '#F3CD75';
  ctx.fillText('HS', 256, 285);

  ctx.shadowBlur = 0;

  // Founder label
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillStyle = '#F5EBDD';
  ctx.fillText('FOUNDER', 256, 420);

  ctx.strokeStyle = '#D4A63D';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(145, 447);
  ctx.lineTo(367, 447);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Royal floating founder crest replacing the right-side softbox.
 */
function StudioKeyLight({
  position,
}: {
  position: [number, number, number];
}) {
  const crestRef = useRef<THREE.Group>(null);
  const crestTexture = useMemo(() => createFounderCrestTexture(), []);

  useEffect(() => {
    return () => {
      crestTexture?.dispose();
    };
  }, [crestTexture]);

  useFrame((state) => {
    if (!crestRef.current) return;

    const t = state.clock.elapsedTime;
    crestRef.current.position.y =
      3.15 + Math.sin(t * 0.75) * 0.07;

    crestRef.current.rotation.y =
      -0.78 + Math.sin(t * 0.42) * 0.035;
  });

  return (
    <group position={position}>
      {/* Existing elegant tripod base */}
      {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((angle, idx) => (
        <mesh
          key={idx}
          position={[
            Math.cos(angle) * 0.34,
            0.34,
            Math.sin(angle) * 0.34,
          ]}
          rotation={[
            Math.sin(angle) * 0.72,
            0,
            -Math.cos(angle) * 0.72,
          ]}
        >
          <cylinderGeometry args={[0.022, 0.022, 0.92, 8]} />
          <meshStandardMaterial
            color="#231D20"
            metalness={0.75}
            roughness={0.34}
          />
        </mesh>
      ))}

      {/* Gold support pole */}
      <mesh position={[0, 1.85, 0]}>
        <cylinderGeometry args={[0.026, 0.036, 3.4, 10]} />
        <meshStandardMaterial
          color="#1E191C"
          metalness={0.78}
          roughness={0.3}
        />
      </mesh>

      {/* Floating royal founder plaque */}
      <group ref={crestRef} userData={{ live: true }} position={[0, 3.15, 0]} rotation={[0, -0.78, 0]}>
        <Baked>
        {/* Outer dimensional gold frame */}
        <mesh castShadow>
          <boxGeometry args={[1.65, 1.85, 0.18]} />
          <meshStandardMaterial
            color="#D4A63D"
            metalness={0.95}
            roughness={0.18}
            emissive="#D4A63D"
            emissiveIntensity={0.3}
          />
        </mesh>

        {/* Crimson plaque backing */}
        <mesh position={[0, 0, 0.105]}>
          <boxGeometry args={[1.53, 1.73, 0.055]} />
          <meshStandardMaterial
            color="#4A0D16"
            roughness={0.35}
            metalness={0.25}
          />
        </mesh>

        {/* Founder crest artwork */}
        <mesh position={[0, 0, 0.14]}>
          <planeGeometry args={[1.48, 1.68]} />
          <meshBasicMaterial
            map={crestTexture ?? undefined}
            color="#FFFFFF"
            toneMapped={false}
          />
        </mesh>

        {/* Warm golden halo */}
        <mesh position={[0, 0, -0.12]}>
          <planeGeometry args={[2.0, 2.2]} />
          <meshBasicMaterial
            color="#F3CD75"
            transparent
            opacity={0.13}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        </Baked>
      </group>
    </group>
  );
}


interface StudioCreativePropsProps {
  isCompact: boolean;
  reducedMotion: boolean;
}

/**
 * Curated creative production props placed around the royal stage matching the visual reference:
 * - Upper-Left behind logo: Curved floating cinematic filmstrip
 * - Left Side: Professional cinema camera on tripod
 * - Upper-Right: Hovering cinema drone
 * - Right Side: Editing laptop station + professional studio key light on tripod
 */
export function StudioCreativeProps({ isCompact, reducedMotion }: StudioCreativePropsProps) {
  const xSpread = isCompact ? 0.78 : 1;

  return (
    <Baked bakeKey={xSpread}>
      {/* Upper-Left Behind Logo: Curved Floating Filmstrip */}
      <CurvedFilmstrip position={[-3.65 * xSpread, 4.45, -2.55]} reducedMotion={reducedMotion} />

      {/* Left Side: Professional Cinema Camera on Tripod */}
      <CinemaCameraOnTripod position={[-4.85 * xSpread, 0, 0.85]} reducedMotion={reducedMotion} />

      {/* Upper-Right: Hovering Drone */}
      <HoveringDrone position={[4.25 * xSpread, 4.55, -1.15]} reducedMotion={reducedMotion} />

      {/* Right Side: Editing Laptop on Royal Studio Stand */}
      <EditingLaptopStation position={[4.35 * xSpread, 0, 1.05]} reducedMotion={reducedMotion} />

      {/* Right Side: Professional Studio Key Light on Tall Stand */}
      <StudioKeyLight position={[5.65 * xSpread, 0, -0.45]} />
    </Baked>
  );
}
