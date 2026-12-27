import * as THREE from 'three';

const SIZE = 256;
let texture: THREE.DataTexture | null = null;

/**
 * Tiling value-noise lattice shared by the ocean shaders. One filtered lookup replaces four
 * `sin()` hashes per noise sample, and the oceans take 25+ samples per pixel.
 */
export function getNoiseTexture(): THREE.DataTexture {
  if (texture) return texture;
  const data = new Uint16Array(SIZE * SIZE);
  let seed = 90127;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = THREE.DataUtils.toHalfFloat((seed - 1) / 2147483646);
  }
  texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RedFormat, THREE.HalfFloatType);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export const NOISE_LOOKUP_GLSL = /* glsl */ `
  uniform sampler2D uNoise;

  float latticeNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return texture2D(uNoise, (i + f + 0.5) / ${SIZE}.0).r;
  }
`;
