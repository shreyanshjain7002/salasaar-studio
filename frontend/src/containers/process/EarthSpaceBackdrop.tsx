import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';

export const LOCAL_EARTH_IMAGE_PATH = '/assets/earth/earth-night.webp';

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  varying vec3 vColor;

  void main() {
    vColor = aColor;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * (220.0 / max(-mvPos.z, 1.0)), 1.0, 2.8);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float r = length(c);
    if (r > 0.5) discard;
    float alpha = smoothstep(0.5, 0.08, r);
    gl_FragColor = vec4(vColor, alpha);
  }
`;

/**
 * Single, completely static high-resolution nighttime Earth background for Container 04.
 * Renders ONLY the local `/assets/earth/earth-night.webp` (1672×941) at native sharpness
 * behind the transparent 3D WebGL canvas — zero duplicate Earth layers, zero obsolete NASA
 * sphere textures, zero stretching, zero rotation, zero parallax, and zero extra blue halo.
 */
export const EarthSpaceBackdrop = memo(function EarthSpaceBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden bg-[#020308]"
    >
      <img
        src={LOCAL_EARTH_IMAGE_PATH}
        alt=""
        loading="eager"
        decoding="async"
        draggable={false}
        className="w-full h-full object-cover object-[56%_70%]"
      />
    </div>
  );
});

/**
 * Completely static deep-space 3D pinpoint starfield preserved above Earth's curved horizon
 * (zero `useFrame`, zero rotation, zero satellites, zero nebulae). Placed strictly in the upper
 * deep-space sky arch so stars never draw over Earth's illuminated landmass or oceans.
 */
export const StaticDeepSpaceStarfield = memo(function StaticDeepSpaceStarfield({
  isCompact,
}: {
  isCompact: boolean;
}) {
  const starGeo = useMemo(() => {
    const count = isCompact ? 260 : 520;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    let seed = 91837;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * 190;
      const z = -112 - rand() * 38;
      // Stay cleanly above Earth's curved planetary horizon arch
      const xNorm = x / 95;
      const horizonArchY = -20 - xNorm * xNorm * 26;
      const y = horizonArchY + rand() * 48;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const mag = Math.pow(rand(), 3.2);
      sizes[i] = 0.65 + mag * 1.45;

      const brightness = 0.36 + mag * 0.54;
      const tint = rand();
      if (tint < 0.22) {
        colors[i * 3] = brightness * 0.88;
        colors[i * 3 + 1] = brightness * 0.93;
        colors[i * 3 + 2] = brightness;
      } else if (tint > 0.84) {
        colors[i * 3] = brightness;
        colors[i * 3 + 1] = brightness * 0.95;
        colors[i * 3 + 2] = brightness * 0.88;
      } else {
        colors[i * 3] = brightness;
        colors[i * 3 + 1] = brightness;
        colors[i * 3 + 2] = brightness;
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, [isCompact]);

  const starMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: STAR_VERTEX_SHADER,
        fragmentShader: STAR_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      starGeo.dispose();
      starMat.dispose();
    };
  }, [starGeo, starMat]);

  return <points geometry={starGeo} material={starMat} frustumCulled={false} />;
});
