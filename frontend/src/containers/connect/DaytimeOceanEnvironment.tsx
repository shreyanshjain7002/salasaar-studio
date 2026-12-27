import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * High-resolution procedural soft white daytime cumulus cloud texture.
 * Natural sunlit white tops with delicate cool-sky atmospheric undersides — zero sunset hues.
 */
function createDaytimeCloudTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 1024, 512);

  // Soft cool sky-tinted lower atmospheric volume
  const basePuffs = [
    { x: 256, y: 312, r: 122, a: 0.34 },
    { x: 414, y: 304, r: 156, a: 0.4 },
    { x: 590, y: 300, r: 162, a: 0.38 },
    { x: 748, y: 316, r: 118, a: 0.3 },
  ];
  for (const p of basePuffs) {
    const grad = ctx.createRadialGradient(p.x, p.y, p.r * 0.08, p.x, p.y, p.r);
    grad.addColorStop(0, `rgba(198, 224, 244, ${p.a})`);
    grad.addColorStop(0.55, `rgba(218, 236, 250, ${p.a * 0.5})`);
    grad.addColorStop(1, 'rgba(218, 236, 250, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Softly feathered sunlit white cumulus puffs
  const whitePuffs = [
    { x: 224, y: 274, r: 112, a: 0.62 },
    { x: 356, y: 222, r: 154, a: 0.8 },
    { x: 514, y: 188, r: 178, a: 0.88 },
    { x: 672, y: 226, r: 146, a: 0.78 },
    { x: 804, y: 274, r: 104, a: 0.58 },
  ];
  for (const p of whitePuffs) {
    const grad = ctx.createRadialGradient(p.x, p.y - p.r * 0.16, p.r * 0.06, p.x, p.y, p.r);
    grad.addColorStop(0, `rgba(255, 255, 255, ${p.a})`);
    grad.addColorStop(0.5, `rgba(248, 252, 255, ${p.a * 0.58})`);
    grad.addColorStop(1, 'rgba(248, 252, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const DAYTIME_CLOUDS: ReadonlyArray<{
  baseX: number;
  y: number;
  z: number;
  scale: [number, number, number];
  opacity: number;
  speed: number;
}> = [
  { baseX: -36, y: 13.0, z: -64, scale: [32, 11.5, 1], opacity: 0.78, speed: 0.16 },
  { baseX: -10, y: 16.2, z: -72, scale: [26, 9.4, 1], opacity: 0.62, speed: 0.12 },
  { baseX: 16, y: 12.6, z: -62, scale: [34, 12.0, 1], opacity: 0.76, speed: 0.15 },
  { baseX: 42, y: 10.4, z: -58, scale: [28, 10.2, 1], opacity: 0.68, speed: 0.19 },
  { baseX: -52, y: 8.6, z: -56, scale: [24, 8.8, 1], opacity: 0.58, speed: 0.14 },
];

/**
 * Clear sunny-day coastal blue sky dome with softly drifting white cumulus clouds.
 * Strictly zero visible sun disc, zero god-rays, and zero sunset/orange/gold hues.
 */
const DaytimeSkyDome = memo(function DaytimeSkyDome({
  reducedMotion,
}: {
  reducedMotion: boolean;
}) {
  const cloudTex = useMemo(() => createDaytimeCloudTexture(), []);
  const cloudRefs = useRef<Array<THREE.Mesh | null>>([]);

  const skyGeo = useMemo(() => {
    const geo = new THREE.SphereGeometry(115, 44, 30);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const zenithBlue = new THREE.Color('#2373BC');
    const upperAzure = new THREE.Color('#4496DC');
    const midSky = new THREE.Color('#77BEF0');
    const lowerSky = new THREE.Color('#B4DEF9');
    const horizonMist = new THREE.Color('#DCEFFB');
    const belowHorizon = new THREE.Color('#0E4976');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 115;
      if (y >= 0) {
        const t = Math.pow(y, 0.58);
        if (t < 0.14) {
          tmp.lerpColors(horizonMist, lowerSky, t / 0.14);
        } else if (t < 0.38) {
          tmp.lerpColors(lowerSky, midSky, (t - 0.14) / 0.24);
        } else if (t < 0.7) {
          tmp.lerpColors(midSky, upperAzure, (t - 0.38) / 0.32);
        } else {
          tmp.lerpColors(upperAzure, zenithBlue, (t - 0.7) / 0.3);
        }
      } else {
        tmp.lerpColors(horizonMist, belowHorizon, Math.min(1, -y * 4.5));
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      skyGeo.dispose();
      cloudTex?.dispose();
    };
  }, [skyGeo, cloudTex]);

  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < DAYTIME_CLOUDS.length; i++) {
      const mesh = cloudRefs.current[i];
      if (!mesh) continue;
      const c = DAYTIME_CLOUDS[i];
      const wrapped = ((c.baseX + t * c.speed + 72) % 144) - 72;
      mesh.position.x = wrapped;
    }
  });

  return (
    <group>
      <mesh geometry={skyGeo}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} depthWrite={false} fog={false} />
      </mesh>

      {cloudTex &&
        DAYTIME_CLOUDS.map((c, idx) => (
          <mesh
            key={`day-cloud-${idx}`}
            ref={(el) => {
              cloudRefs.current[idx] = el;
            }}
            position={[c.baseX, c.y, c.z]}
            scale={c.scale}
          >
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial
              map={cloudTex}
              transparent
              opacity={c.opacity}
              depthWrite={false}
              fog={false}
            />
          </mesh>
        ))}
    </group>
  );
});

/**
 * Unified seamless GPU-shader 3D daytime ocean:
 * - Multi-directional smooth rolling swells that naturally attenuate toward the horizon
 * - Organic rotated multi-octave FBM value-noise micro-normals (zero pixelation, zero blocky tiles)
 * - Balanced coastal roughness & restrained Fresnel reflection (zero metallic/mirror glare)
 * - Subtle wispy crest sea-foam derived from continuous organic FBM (zero geometric foam blobs)
 */
const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying float vWaveHeight;
  varying float vSlope;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float evalOceanHeight(vec2 p, float t) {
    // Smoothly attenuate wave amplitude into the distant horizon for natural perspective
    float distAtten = exp(-max(0.0, -p.y - 6.0) * 0.022);

    // 4 non-collinear smooth rolling swells (avoids repeating grid patterns)
    float w1 = sin(dot(p, vec2(0.18, 0.25)) - t * 0.56) * 0.20;
    float w2 = sin(dot(p, vec2(-0.26, 0.19)) - t * 0.42 + 1.35) * 0.13;
    float w3 = sin(dot(p, vec2(0.09, 0.44)) - t * 0.64 + 2.40) * 0.085;
    float w4 = sin(dot(p, vec2(-0.38, -0.29)) + t * 0.50 + 0.70) * 0.05;

    // Gentle broad foreground swell supporting the five floating blocks
    float dzRidge = (p.y - 1.4) * 0.34;
    float ridge = exp(-dzRidge * dzRidge) * (0.14 + sin(p.x * 0.22 - t * 0.46) * 0.05);

    return (w1 + w2 + w3 + w4 + ridge) * distAtten;
  }

  void main() {
    vec3 pos = position;
    vec2 p = pos.xz;

    float y = evalOceanHeight(p, uTime);
    pos.y = y;

    // Smooth analytical finite-difference normal on GPU (zero CPU vertex loops)
    float eps = 0.14;
    float hx = evalOceanHeight(p + vec2(eps, 0.0), uTime) - y;
    float hz = evalOceanHeight(p + vec2(0.0, eps), uTime) - y;
    vec3 localNormal = normalize(vec3(-hx / eps, 1.0, -hz / eps));

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWaveHeight = y;
    vSlope = length(vec2(hx, hz)) / eps;
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * localNormal);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeepBlue;
  uniform vec3 uOceanBlue;
  uniform vec3 uTurquoiseWater;
  uniform vec3 uSkyReflection;
  uniform vec3 uHorizonMist;
  uniform vec3 uFoamColor;
  uniform vec3 uLightDir;
  varying float vWaveHeight;
  varying float vSlope;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  // Smooth hash & 2D quintic value noise (eliminates all pixelation and geometric patterns)
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // Rotated 4-octave organic FBM for realistic silky water micro-facets & subtle sea-foam
  float waterFbm(vec2 p) {
    const mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      sum += amp * vnoise(p);
      p = rot * p * 2.04 + vec2(11.3, 7.7);
      amp *= 0.5;
    }
    return sum;
  }

  void main() {
    float rawNorm = clamp((vWaveHeight + 0.38) / 0.82, 0.0, 1.0);
    float heightNorm = rawNorm * rawNorm * (3.0 - 2.0 * rawNorm);

    // Distance factor for smooth anti-aliased detail falloff toward the horizon
    float camDist = length(cameraPosition - vWorldPos);
    float detailFade = 1.0 - smoothstep(14.0, 68.0, camDist);

    // Two opposing drifting organic FBM ripple layers -> smooth analytical micro-normal perturbation
    vec2 uvA = vWorldPos.xz * 0.42 + vec2(uTime * 0.14, uTime * 0.09);
    vec2 uvB = vWorldPos.xz * 0.88 + vec2(-uTime * 0.11, uTime * 0.16);
    float nA = waterFbm(uvA);
    float nB = waterFbm(uvB);
    float dEps = 0.07;
    float nx = (waterFbm(uvA + vec2(dEps, 0.0)) - nA) + 0.55 * (waterFbm(uvB + vec2(dEps, 0.0)) - nB);
    float nz = (waterFbm(uvA + vec2(0.0, dEps)) - nA) + 0.55 * (waterFbm(uvB + vec2(0.0, dEps)) - nB);

    vec3 n = normalize(vWorldNormal + vec3(-nx * 0.42, 0.0, -nz * 0.42) * detailFade);

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 lightDir = normalize(uLightDir);

    // Natural deep-blue -> coastal sapphire -> subtle turquoise wave variation
    float colorBlend = clamp(heightNorm * 0.72 + nA * 0.28, 0.0, 1.0);
    vec3 waterCol = mix(uDeepBlue, uOceanBlue, smoothstep(0.08, 0.60, colorBlend));
    waterCol = mix(waterCol, uTurquoiseWater, smoothstep(0.54, 0.96, colorBlend) * 0.72);

    // Soft natural daylight shading + subtle realistic turquoise depth scatter on thin ridges
    float ndotl = clamp(dot(n, lightDir), 0.0, 1.0);
    float wrapDiff = 0.58 + ndotl * 0.42;
    float sss = pow(heightNorm, 2.4) * (1.0 - max(dot(n, viewDir), 0.0)) * 0.24 * detailFade;
    vec3 col = waterCol * wrapDiff + vec3(0.06, 0.30, 0.38) * sss;

    // Balanced Fresnel sky reflection (natural water roughness — never mirror-like or metallic)
    float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 4.0);
    col = mix(col, uSkyReflection, clamp(fresnel * 0.34, 0.0, 0.34));

    // Restrained, natural daylight specular shimmer (soft broad sheen + delicate glints)
    vec3 halfVec = normalize(lightDir + viewDir);
    float specSoft = pow(max(dot(n, halfVec), 0.0), 48.0) * 0.11;
    float specCrisp = pow(max(dot(n, halfVec), 0.0), 190.0) * 0.14 * detailFade;
    col += vec3(0.92, 0.97, 1.0) * (specSoft + specCrisp);

    // Refined, organic wispy sea-foam details only along gentle foreground crests (zero geometric blobs)
    float foamNoise = waterFbm(vWorldPos.xz * 1.15 + vec2(uTime * 0.18, -uTime * 0.12));
    float foamLace = smoothstep(0.56, 0.80, foamNoise) * smoothstep(0.45, 0.86, nB);
    float crestMask = smoothstep(0.68, 0.96, heightNorm * 0.82 + vSlope * 0.28);
    float foamAmt = crestMask * foamLace * 0.34 * detailFade;
    col = mix(col, uFoamColor, foamAmt);

    // Clean, realistic coastal atmospheric perspective into the distant blue horizon
    float horizonFade = smoothstep(26.0, 88.0, -vWorldPos.z);
    col = mix(col, uHorizonMist, horizonFade * 0.82);

    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Seamless GPU-accelerated clear daytime ocean surface covering foreground waves to horizon.
 * Zero CPU vertex loops, zero computeVertexNormals(), zero pixelated tile artifacts.
 */
const FlowingBlueOcean = memo(function FlowingBlueOcean({
  reducedMotion,
}: {
  reducedMotion: boolean;
}) {
  const waveGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(188, 98, 168, 96);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  const waveMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uDeepBlue: { value: new THREE.Color('#09365E') },
          uOceanBlue: { value: new THREE.Color('#125D92') },
          uTurquoiseWater: { value: new THREE.Color('#1D8EB2') },
          uSkyReflection: { value: new THREE.Color('#9ED4F6') },
          uHorizonMist: { value: new THREE.Color('#C4E5F9') },
          uFoamColor: { value: new THREE.Color('#EFF8FC') },
          uLightDir: { value: new THREE.Vector3(0.32, 0.88, 0.35) },
        },
        vertexShader: OCEAN_VERTEX_SHADER,
        fragmentShader: OCEAN_FRAGMENT_SHADER,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      waveGeo.dispose();
      waveMat.dispose();
    };
  }, [waveGeo, waveMat]);

  useFrame((state) => {
    if (reducedMotion) return;
    waveMat.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return <mesh geometry={waveGeo} material={waveMat} position={[0, -1.36, -34]} />;
});

interface DaytimeOceanEnvironmentProps {
  reducedMotion: boolean;
}

/**
 * Complete realistic clear sunny-day blue ocean 3D environment for Container 07 — CONNECT WITH US.
 */
export const DaytimeOceanEnvironment = memo(function DaytimeOceanEnvironment({
  reducedMotion,
}: DaytimeOceanEnvironmentProps) {
  return (
    <group>
      <DaytimeSkyDome reducedMotion={reducedMotion} />
      <FlowingBlueOcean reducedMotion={reducedMotion} />
    </group>
  );
});
