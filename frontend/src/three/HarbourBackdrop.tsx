import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';

const FAR_Z = -64;
const QUAY_Z = -6.4;

function makeRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Far shore at night: warehouses, ship-to-shore cranes and their lamps, on transparency. */
function drawSkyline(): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rand = makeRandom(7717);
  const ground = 256;

  const lamp = (x: number, y: number, r: number, colour: string) => {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
    glow.addColorStop(0, colour);
    glow.addColorStop(0.2, colour);
    glow.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
  };

  // Low warehouses and stacked cargo
  for (let x = 0; x < 2048; ) {
    const w = 36 + rand() * 120;
    const h = 14 + rand() * 34;
    ctx.fillStyle = '#260810';
    ctx.fillRect(x, ground - h, w, h);
    for (let wx = x + 6; wx < x + w - 6; wx += 11) {
      if (rand() > 0.62) {
        ctx.fillStyle = `rgba(255,${170 + rand() * 50},96,${0.35 + rand() * 0.5})`;
        ctx.fillRect(wx, ground - h + 6 + rand() * (h - 12), 3, 2.5);
      }
    }
    x += w + rand() * 14;
  }

  // Ship-to-shore cranes
  [150, 330, 520, 1490, 1690, 1900].forEach((x, i) => {
    const s = 0.8 + rand() * 0.35;
    const dir = i % 2 ? 1 : -1;
    ctx.save();
    ctx.translate(x, ground);
    ctx.scale(dir * s, s);
    ctx.strokeStyle = '#2E0A12';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(-20, -112);
    ctx.moveTo(26, 0);
    ctx.lineTo(20, -112);
    ctx.moveTo(-24, -52);
    ctx.lineTo(24, -52);
    ctx.moveTo(-58, -112);
    ctx.lineTo(126, -112);
    ctx.moveTo(-6, -112);
    ctx.lineTo(4, -168);
    ctx.lineTo(18, -112);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, -168);
    ctx.lineTo(118, -112);
    ctx.moveTo(4, -168);
    ctx.lineTo(-54, -112);
    ctx.stroke();
    ctx.restore();
    lamp(x + dir * 4 * s, ground - 170 * s, 2.4, 'rgba(255,72,56,0.95)');
    lamp(x + dir * 70 * s, ground - 106 * s, 2, 'rgba(255,214,140,0.9)');
    lamp(x, ground - 54 * s, 2, 'rgba(255,190,110,0.9)');
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Still black water with the shore lamps smeared down it. */
function drawWater(): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rand = makeRandom(9241);
  const base = ctx.createLinearGradient(0, 0, 0, 256);
  base.addColorStop(0, '#7A2A22');
  base.addColorStop(0.3, '#3B0F16');
  base.addColorStop(1, '#14050A');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 70; i++) {
    const x = rand() * 1024;
    const len = 50 + rand() * 170;
    const streak = ctx.createLinearGradient(0, 0, 0, len);
    streak.addColorStop(0, `rgba(255,${150 + rand() * 60},84,${0.2 + rand() * 0.4})`);
    streak.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = streak;
    for (let y = 0; y < len; y += 3) ctx.fillRect(x + (rand() - 0.5) * 5, y, 2 + rand() * 5, 1.6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Only the far shore, for scenes that bring their own water. */
export const FarShore = memo(function FarShore({ y, z, width }: { y: number; z: number; width: number }) {
  const skyline = useMemo(drawSkyline, []);
  useEffect(() => () => skyline?.dispose(), [skyline]);
  return (
    <mesh position={[0, y + width / 16, z]}>
      <planeGeometry args={[width, width / 8]} />
      <meshBasicMaterial map={skyline} transparent depthWrite={false} fog={false} toneMapped={false} />
    </mesh>
  );
});

/** The harbour beyond the quay. Two unlit planes, so it costs two draw calls. */
export const HarbourBackdrop = memo(function HarbourBackdrop() {
  const skyline = useMemo(drawSkyline, []);
  const water = useMemo(drawWater, []);
  useEffect(
    () => () => {
      skyline?.dispose();
      water?.dispose();
    },
    [skyline, water],
  );

  return (
    <group>
      <mesh position={[0, -0.6, (FAR_Z + QUAY_Z) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[190, QUAY_Z - FAR_Z]} />
        <meshBasicMaterial map={water} toneMapped={false} />
      </mesh>
      <mesh position={[0, 7.4, FAR_Z]}>
        <planeGeometry args={[128, 16]} />
        <meshBasicMaterial map={skyline} transparent toneMapped={false} />
      </mesh>
    </group>
  );
});
