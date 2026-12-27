import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';

export const CONTAINER_DIMS: [number, number, number] = [3.38, 2.54, 3.9];

const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);

interface BoxInstanceTransform {
  pos: [number, number, number];
  scale: [number, number, number];
}

/**
 * Renders an array of axis-aligned structural ribs in a single GPU InstancedMesh draw call.
 */
const InstancedRibs = memo(function InstancedRibs({
  instances,
  color,
  roughness,
  metalness,
  emissive,
  emissiveIntensity = 0,
  castShadow = false,
  receiveShadow = false,
}: {
  instances: BoxInstanceTransform[];
  color: string;
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    instances.forEach((inst, i) => {
      dummy.position.set(inst.pos[0], inst.pos[1], inst.pos[2]);
      dummy.scale.set(inst.scale[0], inst.scale[1], inst.scale[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [instances]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[UNIT_BOX_GEO, undefined, instances.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        metalness={metalness}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={emissiveIntensity}
      />
    </instancedMesh>
  );
});

/**
 * Natural golden-daylight international cargo port lighting + procedural sky/ocean reflection environment.
 */
export const StudioLighting = memo(function StudioLighting({
  intensity = 1,
  isMobile = false,
}: {
  intensity?: number;
  isMobile?: boolean;
}) {
  return (
    <>
      <Environment resolution={128} frames={1}>
        {/* Clean neutral studio overhead bounce (no blue tint) */}
        <Lightformer
          form="rect"
          intensity={2.0}
          color="#FFFFFF"
          scale={[38, 20, 1]}
          position={[0, 17, 2]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        {/* Warm natural key light reflection */}
        <Lightformer
          form="rect"
          intensity={2.5}
          color="#FFF7E6"
          scale={[14, 13, 1]}
          position={[18, 12, 9]}
          rotation={[0, -Math.PI / 2.5, 0]}
        />
        {/* Neutral clean left fill bounce */}
        <Lightformer
          form="rect"
          intensity={1.45}
          color="#F5F5F5"
          scale={[16, 10, 1]}
          position={[-17, 7, -4]}
          rotation={[0, Math.PI / 2.3, 0]}
        />
        {/* Concrete dock apron bounce */}
        <Lightformer
          form="rect"
          intensity={1.05}
          color="#F2ECE2"
          scale={[26, 6, 1]}
          position={[0, 2, 18]}
          rotation={[0, Math.PI, 0]}
        />
      </Environment>

      <ambientLight intensity={0.6 * intensity} color="#FFFFFF" />
      <hemisphereLight intensity={0.82 * intensity} color="#FFFFFF" groundColor="#C6BCB0" />

      {/* Warm natural sunlight casting crisp angled shadows across corrugated ribs and concrete dock */}
      <directionalLight
        position={[14, 18, 13]}
        intensity={2.25 * intensity}
        color="#FFF6E8"
        castShadow
        shadow-mapSize={isMobile ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-17}
        shadow-camera-right={17}
        shadow-camera-top={13}
        shadow-camera-bottom={-3}
        shadow-camera-near={2}
        shadow-camera-far={48}
        shadow-bias={-0.00025}
        shadow-normalBias={0.022}
      />

      {/* Clean neutral left-front fill so 3/4 side corrugations show crisp highlight-to-shadow relief */}
      <directionalLight position={[-13, 11, 9]} intensity={0.82 * intensity} color="#F7F7F7" />

      {/* Soft warm rim light from behind */}
      <directionalLight position={[-6, 7, -14]} intensity={0.62 * intensity} color="#FFF0D6" />
    </>
  );
});

function deriveShades(hex: string) {
  const base = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);

  const rib = new THREE.Color().setHSL(
    hsl.h,
    Math.min(1, hsl.s * 1.04),
    Math.min(0.64, hsl.l * 1.06),
  );
  const valley = new THREE.Color().setHSL(
    hsl.h,
    Math.min(1, hsl.s * 1.06),
    Math.max(0.11, hsl.l * 0.66),
  );
  const frame = new THREE.Color().setHSL(
    hsl.h,
    Math.min(1, hsl.s * 0.96),
    Math.max(0.1, hsl.l * 0.78),
  );
  const casting = new THREE.Color().setHSL(
    hsl.h,
    Math.min(1, hsl.s * 0.94),
    Math.max(0.09, hsl.l * 0.7),
  );

  return {
    rib: `#${rib.getHexString()}`,
    valley: `#${valley.getHexString()}`,
    frame: `#${frame.getHexString()}`,
    casting: `#${casting.getHexString()}`,
  };
}

function drawCrispStencilText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill = '#FFFFFF',
  condensedScaleX = 1,
) {
  ctx.save();
  ctx.translate(x, y);
  if (condensedScaleX !== 1) {
    ctx.scale(condensedScaleX, 1);
  }
  ctx.shadowColor = 'rgba(8, 13, 24, 0.72)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 4;
  ctx.strokeStyle = 'rgba(8, 13, 24, 0.42)';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

const INTENTIONAL_DOOR_TITLE_LINES: Record<string, [string, string]> = {
  'THE STUDIO': ['THE', 'STUDIO'],
  'OUR SERVICES': ['OUR', 'SERVICES'],
  'OUR WORK': ['OUR', 'WORK'],
  'OUR PROCESS': ['OUR', 'PROCESS'],
  'OUR CLIENTS': ['OUR', 'CLIENTS'],
  'STUDIO HUB': ['STUDIO', 'HUB'],
  'CONNECT WITH US': ['CONNECT', 'WITH US'],
};

function resolveTwoLineDoorTitle(
  ctx: CanvasRenderingContext2D,
  title: string,
  maxSafeWidth: number,
  preferredFontSize: number,
  minFontSize: number,
  condensedScaleX = 0.88,
): { fontSize: number; lines: string[]; condensedScaleX: number } {
  const normalized = title.trim().toUpperCase();
  const preset = INTENTIONAL_DOOR_TITLE_LINES[normalized];
  let lines: string[];

  if (preset) {
    lines = [preset[0], preset[1]];
  } else {
    const words = normalized.split(/\s+/);
    if (words.length <= 1) {
      lines = [normalized];
    } else if (words.length === 2) {
      lines = [words[0], words[1]];
    } else {
      const mid = Math.ceil(words.length / 2);
      lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
    }
  }

  let fontSize = preferredFontSize;
  while (fontSize > minFontSize) {
    ctx.font = `700 ${fontSize}px "Space Grotesk", sans-serif`;
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width * condensedScaleX));
    if (widest <= maxSafeWidth) break;
    fontSize -= 3;
  }

  return { fontSize, lines, condensedScaleX };
}

export type AjarDoorSide = 'left' | 'right';

/**
 * Direct-painted transparent ISO stencil for the LEFT cargo door.
 * Note on hardware clearance: leftDoorRods sit at x ≈ 208px and 656px on the 768px canvas,
 * leaving a clean, unobstructed 390px central bay centered at x = 431px (236px..626px).
 * - Standard closed containers (02, 04, 05, 06): renders large numeral + SLSU code.
 * - Left-ajar container (01): renders exterior ISO technical spec on the open left door.
 * - Right-ajar containers (03, 07): renders full numeral + SLSU code + 2-line title on the closed left door!
 */
function createLeftDoorStencilTexture(
  indexLabel: string,
  title: string,
  ajarDoor?: AjarDoorSide,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 768, 1024);

  const bayCenterX = 431;
  const bayMaxWidth = 364;

  // Industrial yellow safety chevrons positioned cleanly inside the rod-free upper bay
  ctx.fillStyle = '#F5B82E';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(256 + i * 38, 52);
    ctx.lineTo(280 + i * 38, 52);
    ctx.lineTo(264 + i * 38, 82);
    ctx.lineTo(240 + i * 38, 82);
    ctx.closePath();
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (ajarDoor === 'left') {
    // Exterior technical stencil on Container 01's open left door
    ctx.font = '700 44px "Space Grotesk", sans-serif';
    drawCrispStencilText(ctx, `SLSU 00${indexLabel}`, bayCenterX, 244, 'rgba(255,255,255,0.94)', 0.92);
    ctx.font = '600 32px "Space Grotesk", sans-serif';
    drawCrispStencilText(ctx, '22G1 · SALASAR', bayCenterX, 304, 'rgba(255,255,255,0.86)', 0.92);
  } else if (ajarDoor === 'right') {
    // Full `03/07` + `SLSU` + 2-line title on the closed left door when right door is open
    ctx.font = '700 228px "Space Grotesk", sans-serif';
    drawCrispStencilText(ctx, indexLabel, bayCenterX, 298, '#FFFFFF', 0.92);

    ctx.font = '700 40px "Space Grotesk", sans-serif';
    drawCrispStencilText(ctx, `SLSU 00${indexLabel}`, bayCenterX, 452, 'rgba(255,255,255,0.95)', 0.94);

    const { fontSize, lines, condensedScaleX } = resolveTwoLineDoorTitle(
      ctx,
      title,
      bayMaxWidth,
      100,
      72,
      0.88,
    );
    ctx.font = `700 ${fontSize}px "Space Grotesk", sans-serif`;
    const lh = Math.round(fontSize * 1.14);
    const startY = 612 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) =>
      drawCrispStencilText(ctx, l, bayCenterX, startY + i * lh, '#FFFFFF', condensedScaleX),
    );
  } else {
    // Standard closed containers (02, 04, 05, 06): bold numeral + ISO code in the rod-free bay
    ctx.font = '700 256px "Space Grotesk", sans-serif';
    drawCrispStencilText(ctx, indexLabel, bayCenterX, 368, '#FFFFFF', 0.92);

    ctx.font = '700 44px "Space Grotesk", sans-serif';
    drawCrispStencilText(ctx, `SLSU 00${indexLabel}`, bayCenterX, 546, 'rgba(255,255,255,0.95)', 0.94);
  }

  // Bottom safety bar inside rod-free bay
  ctx.fillStyle = '#F5B82E';
  ctx.fillRect(256, 942, 152, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Direct-painted transparent ISO stencil for the RIGHT cargo door.
 * Note on hardware clearance: rightDoorRods sit at x ≈ 112px and 560px on the 768px canvas,
 * leaving a clean, unobstructed 390px central bay centered at x = 337px (142px..532px).
 * - Left-ajar container (01): renders full `01` + `SLSU 0001` + `THE / STUDIO` on closed right door.
 * - Right-ajar containers (03, 07): renders exterior ISO technical spec on the open right door.
 * - Standard closed containers (02, 04, 05, 06): renders larger 2-line title cleanly in the rod-free bay.
 */
function createRightDoorStencilTexture(
  indexLabel: string,
  title: string,
  ajarDoor?: AjarDoorSide,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 768, 1024);

  const bayCenterX = 337;
  const bayMaxWidth = 364;

  // Top ISO code & yellow hazard chevrons positioned cleanly inside the rod-free upper bay (148px..522px)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 32px "Space Grotesk", sans-serif';
  drawCrispStencilText(ctx, `SLSU 00${indexLabel}`, 152, 86, 'rgba(255,255,255,0.92)', 0.92);

  ctx.fillStyle = '#F5B82E';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(408 + i * 38, 66);
    ctx.lineTo(432 + i * 38, 66);
    ctx.lineTo(416 + i * 38, 100);
    ctx.lineTo(392 + i * 38, 100);
    ctx.closePath();
    ctx.fill();
  }

  ctx.textAlign = 'center';

  if (ajarDoor === 'right') {
    // Exterior technical stencil on Containers 03 & 07 open right door
    ctx.font = '700 44px "Space Grotesk", sans-serif';
    drawCrispStencilText(ctx, `SLSU 00${indexLabel}`, bayCenterX, 244, 'rgba(255,255,255,0.94)', 0.92);
    ctx.font = '600 32px "Space Grotesk", sans-serif';
    drawCrispStencilText(ctx, '22G1 · SALASAR', bayCenterX, 304, 'rgba(255,255,255,0.86)', 0.92);
  } else if (ajarDoor === 'left') {
    // Full `01` + `SLSU 0001` + `THE / STUDIO` stack on closed right door of Container 01
    ctx.font = '700 228px "Space Grotesk", sans-serif';
    drawCrispStencilText(ctx, indexLabel, bayCenterX, 298, '#FFFFFF', 0.92);

    ctx.font = '700 40px "Space Grotesk", sans-serif';
    drawCrispStencilText(ctx, `SLSU 00${indexLabel}`, bayCenterX, 452, 'rgba(255,255,255,0.95)', 0.94);

    const { fontSize, lines, condensedScaleX } = resolveTwoLineDoorTitle(
      ctx,
      title,
      bayMaxWidth,
      100,
      74,
      0.88,
    );
    ctx.font = `700 ${fontSize}px "Space Grotesk", sans-serif`;
    const lh = Math.round(fontSize * 1.14);
    const startY = 612 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) =>
      drawCrispStencilText(ctx, l, bayCenterX, startY + i * lh, '#FFFFFF', condensedScaleX),
    );
  } else {
    // Larger two-line balanced industrial stencil title on right door (Containers 02, 04, 05, 06)
    const { fontSize, lines, condensedScaleX } = resolveTwoLineDoorTitle(
      ctx,
      title,
      bayMaxWidth,
      110,
      82,
      0.88,
    );
    ctx.font = `700 ${fontSize}px "Space Grotesk", sans-serif`;
    const lh = Math.round(fontSize * 1.18);
    const startY = 486 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) =>
      drawCrispStencilText(ctx, l, bayCenterX, startY + i * lh, '#FFFFFF', condensedScaleX),
    );
  }

  // Bottom safety stripe inside rod-free bay
  ctx.fillStyle = '#F5B82E';
  ctx.fillRect(366, 942, 152, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Painted white ISO stencil along the visible 3-quarter corrugated side wall.
 */
function createSideStencilTexture(indexLabel: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 512, 256);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.font = '700 46px "Space Grotesk", sans-serif';
  drawCrispStencilText(ctx, `SLSU 00${indexLabel}`, 28, 78, 'rgba(255,255,255,0.92)');

  ctx.font = '600 32px "Space Grotesk", sans-serif';
  drawCrispStencilText(ctx, '22G1  ·  SALASAR', 28, 136, 'rgba(255,255,255,0.82)');

  ctx.fillStyle = '#F5B82E';
  ctx.fillRect(28, 182, 130, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export type CargoVariant = 'studio' | 'packages' | 'minimal';

/**
 * Realistic cargo boxes & studio flight case inside open containers (Reference Image 1 & 2).
 * Only selective containers carry box stacks so containers never look uniformly stuffed.
 */
const ContainerCargoInterior = memo(function ContainerCargoInterior({
  variant,
  w,
  h,
  d,
  lit,
}: {
  variant: CargoVariant;
  w: number;
  h: number;
  d: number;
  lit: boolean;
}) {
  const floorY = -h / 2 + 0.16;

  // Batch all 30 interior corrugated liner ribs into 1 InstancedMesh draw call
  const innerRibInstances = useMemo<BoxInstanceTransform[]>(() => {
    const list: BoxInstanceTransform[] = [];
    const innerBackRibs = 8;
    const backSpan = w - 0.56;
    for (let i = 0; i < innerBackRibs; i++) {
      const rx = -backSpan / 2 + (i / (innerBackRibs - 1)) * backSpan;
      list.push({ pos: [rx, 0, -d / 2 + 0.175], scale: [0.14, h - 0.28, 0.04] });
    }
    const innerSideRibs = 11;
    const sideSpan = d - 0.68;
    for (const dir of [-1, 1]) {
      for (let i = 0; i < innerSideRibs; i++) {
        const rz = -sideSpan / 2 + (i / (innerSideRibs - 1)) * sideSpan;
        list.push({ pos: [dir * (w / 2 - 0.165), 0, rz], scale: [0.045, h - 0.28, 0.13] });
      }
    }
    return list;
  }, [w, h, d]);

  return (
    <group>
      {/* Light industrial grey-white corrugated interior liner (matches Reference Image 1!) */}
      <mesh position={[0, 0, -d / 2 + 0.15]} receiveShadow>
        <planeGeometry args={[w - 0.24, h - 0.24]} />
        <meshStandardMaterial color="#CFD6E0" roughness={0.56} metalness={0.15} />
      </mesh>
      {[-1, 1].map((dir) => (
        <mesh
          key={`in-side-wall-${dir}`}
          position={[dir * (w / 2 - 0.14), 0, 0]}
          rotation={[0, -dir * (Math.PI / 2), 0]}
          receiveShadow
        >
          <planeGeometry args={[d - 0.28, h - 0.24]} />
          <meshStandardMaterial color="#CFD6E0" roughness={0.56} metalness={0.15} />
        </mesh>
      ))}
      <InstancedRibs
        instances={innerRibInstances}
        color="#E3E8EF"
        roughness={0.49}
        metalness={0.18}
        receiveShadow
      />

      {/* Interior ceiling panel + glowing warm LED workshop strip light */}
      <mesh position={[0, h / 2 - 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w - 0.24, d - 0.28]} />
        <meshStandardMaterial color="#D8DFE8" roughness={0.6} metalness={0.15} />
      </mesh>
      <group position={[-0.22, h / 2 - 0.16, 0.35]}>
        <mesh>
          <boxGeometry args={[1.45, 0.045, 0.14]} />
          <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.028, 0]}>
          <boxGeometry args={[1.36, 0.025, 0.09]} />
          <meshStandardMaterial
            color="#FFF4D2"
            emissive="#FFCA64"
            emissiveIntensity={lit ? 2.4 : 0.6}
          />
        </mesh>
      </group>

      {/* Marine timber deck floor planks */}
      <mesh position={[0, floorY - 0.03, 0]} receiveShadow>
        <boxGeometry args={[w - 0.24, 0.06, d - 0.26]} />
        <meshStandardMaterial color="#9E7442" roughness={0.68} metalness={0.08} />
      </mesh>

      {lit && (
        <pointLight
          position={[-0.15, h / 2 - 0.42, 0.45]}
          color="#FFD384"
          intensity={2.35}
          distance={5.5}
          decay={1.6}
        />
      )}

      {/* VARIANT A: Container 01 ('studio') — Cinema flight case + stacked kraft boxes (matches Ref Image 2!) */}
      {variant === 'studio' && (
        <group>
          {/* Black & aluminum studio road/flight case near front-left opening */}
          <group position={[-0.78, floorY + 0.38, 0.86]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.84, 0.68, 0.76]} />
              <meshStandardMaterial color="#1C212B" roughness={0.48} metalness={0.32} />
            </mesh>
            {/* Silver aluminum extrusion frame edges */}
            {[
              [-0.42, 0.34, 0.38],
              [0.42, 0.34, 0.38],
              [-0.42, -0.34, 0.38],
              [0.42, -0.34, 0.38],
            ].map(([cx, cy, cz], idx) => (
              <mesh key={`fc-corner-${idx}`} position={[cx, cy, cz]}>
                <boxGeometry args={[0.075, 0.075, 0.075]} />
                <meshStandardMaterial color="#DCE3EC" metalness={0.88} roughness={0.2} />
              </mesh>
            ))}
            <mesh position={[0, 0.06, 0.385]}>
              <boxGeometry args={[0.85, 0.04, 0.02]} />
              <meshStandardMaterial color="#CBD5E1" metalness={0.86} roughness={0.22} />
            </mesh>
            {/* Butterfly latches */}
            {[-0.22, 0.22].map((lx, idx) => (
              <mesh key={`latch-${idx}`} position={[lx, 0.06, 0.395]}>
                <boxGeometry args={[0.08, 0.11, 0.02]} />
                <meshStandardMaterial color="#E2E8F0" metalness={0.9} roughness={0.18} />
              </mesh>
            ))}
          </group>

          {/* Stacked kraft cardboard cargo boxes behind & beside flight case */}
          {[
            { pos: [0.22, floorY + 0.36, 0.72] as [number, number, number], size: [0.86, 0.72, 0.78] as [number, number, number], c: '#C79A5E' },
            { pos: [0.18, floorY + 1.03, 0.68] as [number, number, number], size: [0.78, 0.62, 0.72] as [number, number, number], c: '#D5AA70' },
            { pos: [-0.76, floorY + 0.36, -0.15] as [number, number, number], size: [0.82, 0.72, 0.82] as [number, number, number], c: '#BA8C52' },
            { pos: [-0.74, floorY + 1.0, -0.18] as [number, number, number], size: [0.74, 0.56, 0.74] as [number, number, number], c: '#CFA368' },
            { pos: [0.26, floorY + 0.42, -0.28] as [number, number, number], size: [0.92, 0.84, 0.88] as [number, number, number], c: '#B8894E' },
            { pos: [0.95, floorY + 0.38, 0.25] as [number, number, number], size: [0.58, 0.76, 0.82] as [number, number, number], c: '#CCA066' },
          ].map((box, idx) => (
            <group key={`s-box-${idx}`} position={box.pos}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={box.size} />
                <meshStandardMaterial color={box.c} roughness={0.78} metalness={0.04} />
              </mesh>
              {/* Packing tape seam across top & front */}
              <mesh position={[0, box.size[1] / 2 + 0.002, 0]}>
                <boxGeometry args={[0.07, 0.004, box.size[2] * 0.98]} />
                <meshStandardMaterial color="#9E733E" roughness={0.55} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* VARIANT B: Stepped kraft cardboard cargo stack (matches Reference Image 1!) */}
      {variant === 'packages' && (
        <group>
          {/* Timber Euro-pallet base */}
          <mesh position={[0, floorY + 0.05, 0.15]} castShadow receiveShadow>
            <boxGeometry args={[2.35, 0.1, 2.2]} />
            <meshStandardMaterial color="#8B6538" roughness={0.8} />
          </mesh>
          {[
            { pos: [-0.68, floorY + 0.46, 0.62] as [number, number, number], size: [0.86, 0.72, 0.78] as [number, number, number], c: '#D6AD74' },
            { pos: [0.16, floorY + 0.46, 0.66] as [number, number, number], size: [0.8, 0.72, 0.74] as [number, number, number], c: '#C99D62' },
            { pos: [0.88, floorY + 0.4, 0.68] as [number, number, number], size: [0.62, 0.6, 0.7] as [number, number, number], c: '#DFB882' },
            { pos: [-0.58, floorY + 1.15, 0.48] as [number, number, number], size: [0.84, 0.66, 0.76] as [number, number, number], c: '#CCA066' },
            { pos: [0.28, floorY + 1.08, 0.52] as [number, number, number], size: [0.74, 0.52, 0.68] as [number, number, number], c: '#E0BA84' },
            { pos: [-0.42, floorY + 0.52, -0.35] as [number, number, number], size: [1.05, 0.84, 0.88] as [number, number, number], c: '#B98B50' },
            { pos: [0.58, floorY + 0.52, -0.32] as [number, number, number], size: [0.92, 0.84, 0.86] as [number, number, number], c: '#C6995E' },
            { pos: [-0.25, floorY + 1.28, -0.38] as [number, number, number], size: [0.88, 0.68, 0.8] as [number, number, number], c: '#D2A76E' },
          ].map((box, idx) => (
            <mesh key={`p-box-${idx}`} position={box.pos} castShadow receiveShadow>
              <boxGeometry args={box.size} />
              <meshStandardMaterial color={box.c} roughness={0.78} metalness={0.04} />
            </mesh>
          ))}
        </group>
      )}

      {/* VARIANT C: Clean corrugated cargo bay with rear timber skid (avoids stuffing every container) */}
      {variant === 'minimal' && (
        <group>
          <mesh position={[0.35, floorY + 0.05, -0.55]} receiveShadow>
            <boxGeometry args={[1.4, 0.09, 1.2]} />
            <meshStandardMaterial color="#8B6538" roughness={0.82} />
          </mesh>
          <mesh position={[0.35, floorY + 0.42, -0.55]} castShadow receiveShadow>
            <boxGeometry args={[1.15, 0.65, 0.95]} />
            <meshStandardMaterial color="#C89B60" roughness={0.78} />
          </mesh>
        </group>
      )}
    </group>
  );
});

export interface ShippingContainerMeshProps {
  size?: [number, number, number];
  color: string;
  indexLabel: string;
  title: string;
  shortTitle?: string;
  cargoVariant?: CargoVariant;
  ajarDoor?: AjarDoorSide;
  hovered?: boolean;
  selected?: boolean;
  leftDoorRef?: React.Ref<THREE.Group>;
  rightDoorRef?: React.Ref<THREE.Group>;
}

/**
 * Photorealistic 3D ISO shipping container modeled after Reference Images 1 & 2:
 * body-colored corner castings with dark oval twist-lock slots, thick perimeter door frame
 * with 8 galvanized cam-keeper lugs, deep corrugated steel walls & embossed door cushions,
 * 4 galvanized vertical locking rods with black D-ring handles, direct-painted white ISO
 * stencil markings, and a bright corrugated cargo interior with warm LED strip lighting.
 */
export const ShippingContainerMesh = memo(function ShippingContainerMesh({
  size = CONTAINER_DIMS,
  color,
  indexLabel,
  title,
  shortTitle,
  cargoVariant = 'minimal',
  ajarDoor,
  hovered = false,
  selected = false,
  leftDoorRef,
  rightDoorRef,
}: ShippingContainerMeshProps) {
  const [w, h, d] = size;
  const postT = 0.13;
  const doorRibCount = 5;

  // Batch all 49 exterior corrugated ribs (28 side + 12 roof + 9 back) into 1 InstancedMesh draw call!
  const exteriorRibInstances = useMemo<BoxInstanceTransform[]>(() => {
    const list: BoxInstanceTransform[] = [];
    const sideRibCount = 14;
    const sideSpan = d - 0.58;
    for (const dir of [-1, 1]) {
      for (let i = 0; i < sideRibCount; i++) {
        const z = -sideSpan / 2 + (i / (sideRibCount - 1)) * sideSpan;
        list.push({ pos: [dir * (w / 2 - 0.014), 0, z], scale: [0.062, h - 0.26, 0.145] });
      }
    }
    const roofRibCount = 12;
    const roofSpan = d - 0.62;
    for (let i = 0; i < roofRibCount; i++) {
      const z = -roofSpan / 2 + (i / (roofRibCount - 1)) * roofSpan;
      list.push({ pos: [0, h / 2 - 0.008, z], scale: [w - 0.26, 0.052, 0.165] });
    }
    const backRibCount = 9;
    const backSpan = w - 0.54;
    for (let i = 0; i < backRibCount; i++) {
      const x = -backSpan / 2 + (i / (backRibCount - 1)) * backSpan;
      list.push({ pos: [x, 0, -d / 2 + 0.008], scale: [0.16, h - 0.26, 0.05] });
    }
    return list;
  }, [w, h, d]);

  const displayTitle = shortTitle || title;
  const shades = useMemo(() => deriveShades(color), [color]);
  const leftStencilTex = useMemo(
    () => createLeftDoorStencilTexture(indexLabel, displayTitle, ajarDoor),
    [indexLabel, displayTitle, ajarDoor],
  );
  const rightStencilTex = useMemo(
    () => createRightDoorStencilTexture(indexLabel, displayTitle, ajarDoor),
    [indexLabel, displayTitle, ajarDoor],
  );
  const sideStencilTex = useMemo(() => createSideStencilTexture(indexLabel), [indexLabel]);

  useEffect(() => {
    return () => {
      leftStencilTex?.dispose();
      rightStencilTex?.dispose();
      sideStencilTex?.dispose();
    };
  }, [leftStencilTex, rightStencilTex, sideStencilTex]);

  const cornerX = w / 2 - 0.115;
  const cornerY = h / 2 - 0.115;
  const cornerZ = d / 2 - 0.115;

  const cornerPositions: [number, number, number][] = [
    [-cornerX, -cornerY, -cornerZ],
    [cornerX, -cornerY, -cornerZ],
    [-cornerX, cornerY, -cornerZ],
    [cornerX, cornerY, -cornerZ],
    [-cornerX, -cornerY, cornerZ],
    [cornerX, -cornerY, cornerZ],
    [-cornerX, cornerY, cornerZ],
    [cornerX, cornerY, cornerZ],
  ];

  const innerOpeningW = w - postT * 2;
  const halfDoorW = innerOpeningW / 2;
  const doorH = h - postT * 2;

  const coatRoughness = hovered || selected ? 0.28 : 0.35;
  const coatMetalness = 0.24;
  const emissiveBoost = hovered ? 0.06 : selected ? 0.03 : 0;

  // Positions of the 4 vertical cam-locking rods across the front opening
  const leftDoorRods = [-halfDoorW * 0.22, halfDoorW * 0.34];
  const rightDoorRods = [-halfDoorW * 0.34, halfDoorW * 0.22];

  return (
    <group>
      {/* Realistic Lit Corrugated Cargo Interior + Selective Cargo Boxes */}
      <ContainerCargoInterior
        variant={cargoVariant}
        w={w}
        h={h}
        d={d}
        lit={Boolean(ajarDoor) || selected}
      />

      {/* Recessed Exterior Steel Shell Panels */}
      <mesh position={[0, -h / 2 + 0.055, 0]} castShadow receiveShadow>
        <boxGeometry args={[w - 0.06, 0.11, d - 0.06]} />
        <meshStandardMaterial color="#1B222E" roughness={0.6} metalness={0.4} />
      </mesh>
      <mesh position={[0, h / 2 - 0.06, 0]} castShadow receiveShadow>
        <boxGeometry args={[w - 0.14, 0.07, d - 0.14]} />
        <meshStandardMaterial color={shades.valley} roughness={0.44} metalness={0.22} />
      </mesh>
      <mesh position={[0, 0, -d / 2 + 0.06]} castShadow receiveShadow>
        <boxGeometry args={[w - 0.14, h - 0.14, 0.07]} />
        <meshStandardMaterial color={shades.valley} roughness={0.44} metalness={0.22} />
      </mesh>
      {[-1, 1].map((dir) => (
        <mesh
          key={`valley-side-${dir}`}
          position={[dir * (w / 2 - 0.072), 0, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.075, h - 0.18, d - 0.2]} />
          <meshStandardMaterial color={shades.valley} roughness={0.44} metalness={0.22} />
        </mesh>
      ))}

      {/* Deep Trapezoidal Corrugated Ribs — Side Walls, Roof & Rear Wall (1 InstancedMesh draw call!) */}
      <InstancedRibs
        instances={exteriorRibInstances}
        color={shades.rib}
        roughness={coatRoughness}
        metalness={coatMetalness}
        emissive={shades.rib}
        emissiveIntensity={emissiveBoost}
        castShadow
        receiveShadow
      />

      {/* Painted White ISO Stencil Marking on Side Wall */}
      {sideStencilTex && (
        <mesh
          position={[-(w / 2 + 0.02), h * 0.24, d * 0.22]}
          rotation={[0, -Math.PI / 2, 0]}
        >
          <planeGeometry args={[1.25, 0.62]} />
          <meshStandardMaterial map={sideStencilTex} transparent depthWrite={false} roughness={0.4} />
        </mesh>
      )}

      {/* Thick Extruded Perimeter Structural Steel Beams (Header, Sill, Longitudinal Rails) */}
      {[h / 2 - 0.065, -h / 2 + 0.065].map((y, idx) => (
        <group key={`rail-tier-${idx}`}>
          <mesh position={[0, y, d / 2 - 0.065]} castShadow receiveShadow>
            <boxGeometry args={[w - 0.22, 0.13, 0.13]} />
            <meshStandardMaterial color={shades.frame} metalness={0.32} roughness={0.34} />
          </mesh>
          <mesh position={[0, y, -d / 2 + 0.065]} castShadow receiveShadow>
            <boxGeometry args={[w - 0.22, 0.13, 0.13]} />
            <meshStandardMaterial color={shades.frame} metalness={0.32} roughness={0.34} />
          </mesh>
          {[-w / 2 + 0.065, w / 2 - 0.065].map((x, j) => (
            <mesh key={`lrail-${j}`} position={[x, y, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.13, 0.13, d - 0.22]} />
              <meshStandardMaterial color={shades.frame} metalness={0.32} roughness={0.34} />
            </mesh>
          ))}
        </group>
      ))}

      {/* 8 Galvanized Silver Cam-Keeper Lugs Welded to Top Header & Bottom Sill (Reference Image 1!) */}
      {[
        -w / 2 + postT + halfDoorW / 2 + leftDoorRods[0],
        -w / 2 + postT + halfDoorW / 2 + leftDoorRods[1],
        w / 2 - postT - halfDoorW / 2 + rightDoorRods[0],
        w / 2 - postT - halfDoorW / 2 + rightDoorRods[1],
      ].map((kx, idx) => (
        <group key={`keeper-pair-${idx}`}>
          <mesh position={[kx, h / 2 - 0.095, d / 2 + 0.024]} castShadow>
            <boxGeometry args={[0.075, 0.085, 0.055]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.86} roughness={0.24} />
          </mesh>
          <mesh position={[kx, -h / 2 + 0.095, d / 2 + 0.024]} castShadow>
            <boxGeometry args={[0.075, 0.085, 0.055]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.86} roughness={0.24} />
          </mesh>
        </group>
      ))}

      {/* Forklift Pocket Slots in Bottom Front & Side Sills */}
      {[-0.62, 0.62].map((x, idx) => (
        <mesh key={`fork-front-${idx}`} position={[x, -h / 2 + 0.062, d / 2 + 0.005]}>
          <boxGeometry args={[0.36, 0.058, 0.024]} />
          <meshStandardMaterial color="#0F141D" roughness={0.9} />
        </mesh>
      ))}
      {[-0.68, 0.68].map((z, idx) => (
        <mesh key={`fork-side-${idx}`} position={[-w / 2 + 0.002, -h / 2 + 0.062, z]}>
          <boxGeometry args={[0.026, 0.058, 0.38]} />
          <meshStandardMaterial color="#0F141D" roughness={0.9} />
        </mesh>
      ))}

      {/* 4 Heavy Vertical Corner Posts */}
      {[
        [-w / 2 + 0.065, d / 2 - 0.065],
        [w / 2 - 0.065, d / 2 - 0.065],
        [-w / 2 + 0.065, -d / 2 + 0.065],
        [w / 2 - 0.065, -d / 2 + 0.065],
      ].map(([x, z], idx) => (
        <mesh key={`cpost-${idx}`} position={[x, 0, z]} castShadow receiveShadow>
          <boxGeometry args={[0.13, h - 0.22, 0.13]} />
          <meshStandardMaterial color={shades.frame} metalness={0.34} roughness={0.32} />
        </mesh>
      ))}

      {/* 8 Body-Colored ISO Corner Castings with Dark Oval Twist-Lock Apertures (Reference Image 1 & 2!) */}
      {cornerPositions.map(([cx, cy, cz], idx) => {
        const sx = cx > 0 ? 1 : -1;
        const sy = cy > 0 ? 1 : -1;
        const sz = cz > 0 ? 1 : -1;
        return (
          <group key={`casting-${idx}`} position={[cx, cy, cz]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.24, 0.24, 0.24]} />
              <meshStandardMaterial color={shades.casting} metalness={0.36} roughness={0.32} />
            </mesh>
            <mesh position={[0, sy * 0.122, 0]}>
              <boxGeometry args={[0.09, 0.01, 0.12]} />
              <meshStandardMaterial color="#111620" roughness={0.9} />
            </mesh>
            <mesh position={[0, 0, sz * 0.122]}>
              <boxGeometry args={[0.1, 0.072, 0.01]} />
              <meshStandardMaterial color="#111620" roughness={0.9} />
            </mesh>
            <mesh position={[sx * 0.122, 0, 0]}>
              <boxGeometry args={[0.01, 0.072, 0.1]} />
              <meshStandardMaterial color="#111620" roughness={0.9} />
            </mesh>
          </group>
        );
      })}

      {/* ==================== LEFT FRONT CARGO DOOR ==================== */}
      <group ref={leftDoorRef} position={[-w / 2 + postT, 0, d / 2 - 0.052]}>
        <group position={[halfDoorW / 2, 0, 0]}>
          {/* Black EPDM rubber perimeter weather seal */}
          <mesh position={[0, 0, -0.004]}>
            <boxGeometry args={[halfDoorW - 0.008, doorH - 0.008, 0.068]} />
            <meshStandardMaterial color="#141820" roughness={0.88} metalness={0.04} />
          </mesh>
          {/* Thick steel door leaf */}
          <mesh castShadow receiveShadow>
            <boxGeometry args={[halfDoorW - 0.036, doorH - 0.036, 0.074]} />
            <meshStandardMaterial color={shades.valley} roughness={0.38} metalness={0.26} />
          </mesh>
          {/* Embossed horizontal stiffening cushions on BOTH exterior (+Z) and interior (-Z) door faces! */}
          {Array.from({ length: doorRibCount }).map((_, idx) => {
            const span = doorH - 0.48;
            const y = -span / 2 + (idx / (doorRibCount - 1)) * span;
            return (
              <mesh key={`ld-rib-${idx}`} position={[0, y, 0]} castShadow receiveShadow>
                <boxGeometry args={[halfDoorW - 0.18, 0.19, 0.118]} />
                <meshStandardMaterial
                  color={shades.rib}
                  roughness={coatRoughness}
                  metalness={coatMetalness}
                  emissive={shades.rib}
                  emissiveIntensity={emissiveBoost}
                />
              </mesh>
            );
          })}

          {/* Direct Painted White ISO Stencil Numeral & Code */}
          {leftStencilTex && (
            <mesh position={[0, 0, 0.062]}>
              <planeGeometry args={[halfDoorW - 0.06, doorH - 0.06]} />
              <meshStandardMaterial
                map={leftStencilTex}
                transparent
                depthWrite={false}
                roughness={0.36}
                metalness={0.08}
              />
            </mesh>
          )}

          {/* Twin Galvanized Silver Vertical Cam-Locking Rods + Guide Clamps + Black D-Ring Handles */}
          {leftDoorRods.map((bx, bIdx) => (
            <group key={`ld-bar-${bIdx}`} position={[bx, 0, 0.076]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.023, 0.023, doorH * 0.96, 12]} />
                <meshStandardMaterial color="#DCE3EC" metalness={0.88} roughness={0.2} />
              </mesh>
              {[-doorH * 0.34, 0, doorH * 0.34].map((ky, kIdx) => (
                <mesh key={`ld-clamp-${kIdx}`} position={[0, ky, -0.012]} castShadow>
                  <boxGeometry args={[0.072, 0.055, 0.048]} />
                  <meshStandardMaterial color="#CBD5E1" metalness={0.86} roughness={0.24} />
                </mesh>
              ))}
              {/* Black steel D-ring locking lever handle (Reference Image 1!) */}
              <group position={[-0.075, -doorH * 0.24, 0.014]}>
                <mesh castShadow>
                  <boxGeometry args={[0.16, 0.032, 0.024]} />
                  <meshStandardMaterial color="#181C24" metalness={0.55} roughness={0.38} />
                </mesh>
                <mesh position={[-0.055, -0.045, 0]} castShadow>
                  <torusGeometry args={[0.042, 0.012, 8, 16]} />
                  <meshStandardMaterial color="#181C24" metalness={0.55} roughness={0.38} />
                </mesh>
              </group>
            </group>
          ))}

          {/* 4 Body-Colored Heavy Hinge Lugs + Silver Hinge Pins along Outer Left Post */}
          {[-0.82, -0.28, 0.28, 0.82].map((hy, idx) => (
            <group key={`lhinge-${idx}`} position={[-halfDoorW / 2 + 0.015, hy, 0.046]}>
              <mesh castShadow>
                <boxGeometry args={[0.11, 0.1, 0.055]} />
                <meshStandardMaterial color={shades.frame} metalness={0.38} roughness={0.32} />
              </mesh>
              <mesh position={[-0.04, 0, 0.01]}>
                <cylinderGeometry args={[0.016, 0.016, 0.13, 10]} />
                <meshStandardMaterial color="#CBD5E1" metalness={0.88} roughness={0.2} />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      {/* ==================== RIGHT FRONT CARGO DOOR ==================== */}
      <group ref={rightDoorRef} position={[w / 2 - postT, 0, d / 2 - 0.052]}>
        <group position={[-halfDoorW / 2, 0, 0]}>
          {/* Black EPDM rubber perimeter weather seal + center astragal */}
          <mesh position={[-0.008, 0, -0.003]}>
            <boxGeometry args={[halfDoorW, doorH - 0.008, 0.068]} />
            <meshStandardMaterial color="#141820" roughness={0.88} metalness={0.04} />
          </mesh>
          {/* Thick steel door leaf */}
          <mesh castShadow receiveShadow>
            <boxGeometry args={[halfDoorW - 0.036, doorH - 0.036, 0.074]} />
            <meshStandardMaterial color={shades.valley} roughness={0.38} metalness={0.26} />
          </mesh>
          {/* Embossed horizontal stiffening cushions on BOTH exterior and interior door faces */}
          {Array.from({ length: doorRibCount }).map((_, idx) => {
            const span = doorH - 0.48;
            const y = -span / 2 + (idx / (doorRibCount - 1)) * span;
            return (
              <mesh key={`rd-rib-${idx}`} position={[0, y, 0]} castShadow receiveShadow>
                <boxGeometry args={[halfDoorW - 0.18, 0.19, 0.118]} />
                <meshStandardMaterial
                  color={shades.rib}
                  roughness={coatRoughness}
                  metalness={coatMetalness}
                  emissive={shades.rib}
                  emissiveIntensity={emissiveBoost}
                />
              </mesh>
            );
          })}

          {/* Direct Painted White ISO Stencil Section Title */}
          {rightStencilTex && (
            <mesh position={[0, 0, 0.062]}>
              <planeGeometry args={[halfDoorW - 0.06, doorH - 0.06]} />
              <meshStandardMaterial
                map={rightStencilTex}
                transparent
                depthWrite={false}
                roughness={0.36}
                metalness={0.08}
              />
            </mesh>
          )}

          {/* Twin Galvanized Silver Vertical Cam-Locking Rods + Guide Clamps + Black D-Ring Handles */}
          {rightDoorRods.map((bx, bIdx) => (
            <group key={`rd-bar-${bIdx}`} position={[bx, 0, 0.078]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.023, 0.023, doorH * 0.96, 12]} />
                <meshStandardMaterial color="#DCE3EC" metalness={0.88} roughness={0.2} />
              </mesh>
              {[-doorH * 0.34, 0, doorH * 0.34].map((ky, kIdx) => (
                <mesh key={`rd-clamp-${kIdx}`} position={[0, ky, -0.012]} castShadow>
                  <boxGeometry args={[0.072, 0.055, 0.048]} />
                  <meshStandardMaterial color="#CBD5E1" metalness={0.86} roughness={0.24} />
                </mesh>
              ))}
              <group position={[0.075, -doorH * 0.24, 0.014]}>
                <mesh castShadow>
                  <boxGeometry args={[0.16, 0.032, 0.024]} />
                  <meshStandardMaterial color="#181C24" metalness={0.55} roughness={0.38} />
                </mesh>
                <mesh position={[0.055, -0.045, 0]} castShadow>
                  <torusGeometry args={[0.042, 0.012, 8, 16]} />
                  <meshStandardMaterial color="#181C24" metalness={0.55} roughness={0.38} />
                </mesh>
              </group>
            </group>
          ))}

          {/* 4 Body-Colored Heavy Hinge Lugs + Silver Hinge Pins along Outer Right Post */}
          {[-0.82, -0.28, 0.28, 0.82].map((hy, idx) => (
            <group key={`rhinge-${idx}`} position={[halfDoorW / 2 - 0.015, hy, 0.046]}>
              <mesh castShadow>
                <boxGeometry args={[0.11, 0.1, 0.055]} />
                <meshStandardMaterial color={shades.frame} metalness={0.38} roughness={0.32} />
              </mesh>
              <mesh position={[0.04, 0, 0.01]}>
                <cylinderGeometry args={[0.016, 0.016, 0.13, 10]} />
                <meshStandardMaterial color="#CBD5E1" metalness={0.88} roughness={0.2} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
});
