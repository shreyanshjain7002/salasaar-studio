import * as THREE from 'three';

let shared: THREE.CanvasTexture | null = null;

/** Soft round glow, shared by lamps, light pools and floating dust. Lives as long as the page. */
export function getGlowTexture(): THREE.CanvasTexture | null {
  if (shared) return shared;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.35, 'rgba(255,255,255,0.42)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  shared = new THREE.CanvasTexture(canvas);
  return shared;
}
