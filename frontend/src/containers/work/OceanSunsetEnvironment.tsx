import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { NOISE_LOOKUP_GLSL, getNoiseTexture } from '@/three/noiseTexture';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y, -0.15, 1.0);
    float up = clamp(dir.y, 0.0, 1.0);

    // Dusk: amber horizon into deep wine
    vec3 horizonGlow = vec3(0.96, 0.52, 0.25);
    vec3 lowerSky = vec3(0.72, 0.22, 0.15);
    vec3 midSky = vec3(0.32, 0.07, 0.11);
    vec3 zenith = vec3(0.07, 0.02, 0.05);

    vec3 col = mix(horizonGlow, lowerSky, smoothstep(0.0, 0.14, up));
    col = mix(col, midSky, smoothstep(0.10, 0.42, up));
    col = mix(col, zenith, smoothstep(0.36, 0.90, up));

    // Lit clouds drifting overhead
    if (dir.y > 0.02) {
      vec2 cloudUV = dir.xz / (dir.y + 0.20) * 0.50 + vec2(uTime * 0.0038, uTime * 0.0014);
      float n1 = fbm(cloudUV * 1.35);
      float n2 = fbm(cloudUV * 2.75 - vec2(uTime * 0.0022, 0.0));
      float cloudDensity = smoothstep(0.46, 0.78, n1 * 0.68 + n2 * 0.32);
      float horizonFade = smoothstep(0.02, 0.12, dir.y) * (1.0 - smoothstep(0.52, 0.88, dir.y));
      float mask = cloudDensity * horizonFade * 0.66;

      vec3 cloudShadow = vec3(0.30, 0.07, 0.11);
      vec3 cloudLit = vec3(0.95, 0.46, 0.28);
      vec3 cloudCol = mix(cloudShadow, cloudLit, clamp(0.42 + 0.58 * n2, 0.0, 1.0));
      col = mix(col, cloudCol, mask);
    }

    // Blend into the sea below the horizon
    if (h < 0.0) {
      col = mix(horizonGlow, vec3(0.12, 0.03, 0.05), smoothstep(0.0, -0.14, h));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vWaveCrest;

  // Six layered non-harmonic directional maritime swells for varied, organic open-ocean motion
  vec3 evalWave(vec2 p, float t, out vec3 outNorm, out float crest) {
    float p1 = p.x * 0.13 + p.y * 0.075 + t * 1.05;
    float p2 = p.x * -0.095 + p.y * 0.175 + t * 0.86;
    float p3 = p.x * 0.27 - p.y * 0.21 + t * 1.42;
    float p4 = p.x * 0.44 + p.y * 0.33 - t * 1.68;
    float p5 = p.x * -0.31 - p.y * 0.48 + t * 1.28;
    float p6 = p.x * 0.68 - p.y * 0.52 + t * 2.05;

    float w1 = sin(p1) * 0.26;
    float w2 = sin(p2) * 0.19;
    float w3 = sin(p3) * 0.11;
    float w4 = cos(p4) * 0.065;
    float w5 = sin(p5) * 0.05;
    float w6 = cos(p6) * 0.028;

    // Analytic partial derivatives for crisp, smooth wave normals
    float dx =
      cos(p1) * 0.26 * 0.13 +
      cos(p2) * 0.19 * -0.095 +
      cos(p3) * 0.11 * 0.27 -
      sin(p4) * 0.065 * 0.44 +
      cos(p5) * 0.05 * -0.31 -
      sin(p6) * 0.028 * 0.68;

    float dz =
      cos(p1) * 0.26 * 0.075 +
      cos(p2) * 0.19 * 0.175 +
      cos(p3) * 0.11 * -0.21 -
      sin(p4) * 0.065 * 0.33 +
      cos(p5) * 0.05 * -0.48 -
      sin(p6) * 0.028 * -0.52;

    float y = w1 + w2 + w3 + w4 + w5 + w6;
    outNorm = normalize(vec3(-dx, 1.0, -dz));
    crest = clamp((y + 0.45) / 0.95, 0.0, 1.0);
    return vec3(p.x, y, p.y);
  }

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec3 norm;
    float crest;
    vec3 displaced = evalWave(wp.xz, uTime, norm, crest);
    wp.y += displaced.y;
    vWorldPos = wp.xyz;
    vNormal = norm;
    vWaveCrest = crest;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uLightDir;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vWaveCrest;

${NOISE_LOOKUP_GLSL}
  // Non-tiling rotated FBM for organic water chop and natural foam breakup
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * latticeNoise(p);
      p = rot * p * 2.03;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float camDist = length(p - cameraPosition.xz);

    // Distance-attenuated multi-scale wave chop & capillary ripples (zero aliasing at horizon)
    float detailFade = 1.0 - smoothstep(45.0, 175.0, camDist);
    vec2 flowA = vec2(uTime * 0.42, uTime * 0.18);
    vec2 flowB = vec2(-uTime * 0.28, uTime * 0.46);
    float c1 = fbm(p * 0.34 + flowA);
    float c2 = fbm(p * 0.82 + flowB);
    float c3 = latticeNoise(p * 2.15 + vec2(uTime * 0.72, -uTime * 0.38));

    // Domain-warped normal perturbation for realistic sunlit wavelets & trough shadows
    float nx = ((c1 - 0.5) * 0.44 + (c2 - 0.5) * 0.32 + (c3 - 0.5) * 0.14) * detailFade;
    float nz = ((c2 - 0.5) * 0.44 - (c1 - 0.5) * 0.26 + (c3 - 0.5) * 0.12) * detailFade;
    vec3 N = normalize(vNormal + vec3(nx, 0.0, nz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uLightDir);

    // Slope shading
    float ndotl = max(dot(N, L), 0.0);
    float ndotv = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - ndotv, 4.2);

    // Wine-dark water at dusk
    vec3 deepTrough = vec3(0.040, 0.014, 0.040);
    vec3 midOcean = vec3(0.085, 0.028, 0.066);
    vec3 crestAqua = vec3(0.20, 0.062, 0.098);

    float sunSlope = smoothstep(0.25, 0.88, ndotl);
    vec3 waterCol = mix(deepTrough, midOcean, clamp(0.32 + sunSlope * 0.55 + vWaveCrest * 0.25, 0.0, 1.0));
    // Subtle sunlit subsurface scattering through thin wave crests
    float sss = pow(clamp(vWaveCrest * 0.72 + (c1 - 0.3) * 0.45, 0.0, 1.0), 2.0) * (0.45 + 0.55 * sunSlope);
    waterCol = mix(waterCol, crestAqua, sss * 0.52);

    // Sunset reflected at grazing angles
    vec3 reflDir = reflect(-V, N);
    vec3 skyReflect = mix(
      vec3(0.17, 0.045, 0.095),
      vec3(0.80, 0.33, 0.20),
      clamp(1.0 - max(reflDir.y, 0.0), 0.0, 1.0)
    );
    waterCol = mix(waterCol, skyReflect, clamp(fresnel * 0.62 + 0.05, 0.0, 0.7));

    // Low-sun glints
    vec3 H = normalize(L + V);
    float glint = pow(max(dot(N, H), 0.0), 140.0) * 0.75 * detailFade;
    waterCol += vec3(1.0, 0.66, 0.36) * glint;

    // ==================== PHYSICALLY CONNECTED SHIP WAKE, BOW WAVE & FOAM ====================
    // Vessel spans approx X in [-24.5, +24.8], Z in [-5.8, +5.8]
    vec2 hullPos = vec2(p.x - 0.15, p.y);
    float bowTaper = smoothstep(11.5, 24.7, hullPos.x);
    float halfBeam = mix(5.78, 0.48, bowTaper * bowTaper);
    float sternTaper = smoothstep(-16.0, -24.2, hullPos.x);
    halfBeam *= mix(1.0, 0.70, sternTaper);

    // Domain-warped foam breakup so foam has frothy organic cells (never smooth ovals or stripes)
    vec2 wakeScroll = vec2(uTime * 1.45, 0.0);
    float foamWarp = fbm(p * 0.45 - wakeScroll) * 0.65 + fbm(p * 1.35 - wakeScroll * 1.3) * 0.35;
    float fineLace = fbm(p * 2.4 - wakeScroll * 1.65 + vec2(foamWarp * 1.2, -foamWarp * 0.9));

    // 1. Hull-side turbulent whitewater collar hugging both flanks from bow to stern
    float inHullX = step(-24.4, hullPos.x) * step(hullPos.x, 24.9);
    float signedOut = abs(hullPos.y) - halfBeam;
    float outerBand = smoothstep(-0.35, 0.18, signedOut) * (1.0 - smoothstep(0.25, 2.35 + foamWarp * 1.5, signedOut));
    float hullFoam = inHullX * outerBand * smoothstep(0.22, 0.68, foamWarp * 0.65 + fineLace * 0.55);

    // 2. Sculpted breaking bow wave & white spray wrapping around the flared bow (+X)
    float bowDist = length(vec2((hullPos.x - 24.0) * 0.56, hullPos.y * 0.88));
    float bowMask = (1.0 - smoothstep(0.45, 4.1 + foamWarp * 1.8, bowDist)) * smoothstep(18.5, 23.6, hullPos.x);
    float bowSpray = bowMask * smoothstep(0.18, 0.62, foamWarp * 0.55 + fineLace * 0.62);

    // 3. Turbulent stern propeller wash trailing behind the rudder (-X)
    float aftDist = max(0.0, -23.0 - hullPos.x);
    float isAft = step(hullPos.x, -21.8);
    float washHalfW = 4.2 + aftDist * 0.21;
    float washProfile = smoothstep(washHalfW, washHalfW * 0.18, abs(hullPos.y));
    float washFade = exp(-aftDist * 0.019);
    float washNoise = fbm(vec2(hullPos.x * 0.22 + uTime * 1.65, hullPos.y * 0.48 + (foamWarp - 0.5) * 0.8));
    float sternWash = isAft * washProfile * washFade * smoothstep(0.28, 0.72, washNoise * 0.68 + fineLace * 0.42);

    // 4. Diverging Kelvin V-wake arms sweeping back from bow shoulders along both sides
    float bowAft = max(0.0, 23.8 - hullPos.x);
    float vArmZ = 1.65 + bowAft * 0.27;
    float vArmDist = abs(abs(hullPos.y) - vArmZ);
    float vArmBand = 1.0 - smoothstep(0.2, 2.1 + bowAft * 0.032, vArmDist);
    float vWake = step(hullPos.x, 23.6) * vArmBand * exp(-bowAft * 0.017) * smoothstep(0.36, 0.76, foamWarp * 0.55 + fineLace * 0.55) * 0.74;

    // Aerated water halo transitioning between foam and calm ocean
    float disturbedZone = clamp(
      inHullX * smoothstep(-0.2, 0.3, signedOut) * (1.0 - smoothstep(0.5, 4.2, signedOut)) * 0.55 +
      isAft * smoothstep(washHalfW * 1.35, 0.0, abs(hullPos.y)) * exp(-aftDist * 0.015) * 0.7 +
      bowMask * 0.65,
      0.0,
      1.0
    );
    vec3 aeratedWater = vec3(0.24, 0.09, 0.12);
    waterCol = mix(waterCol, aeratedWater, disturbedZone * 0.42);

    // 5. Subtle organic wind-driven whitecaps on the steepest open-ocean crests
    float crestWhitecap = smoothstep(0.76, 0.94, vWaveCrest * 0.68 + c2 * 0.36) * smoothstep(0.52, 0.78, c3) * 0.26 * detailFade;

    float totalFoam = clamp(hullFoam * 0.92 + bowSpray * 0.98 + sternWash * 0.88 + vWake + crestWhitecap, 0.0, 0.96);
    vec3 foamColor = mix(vec3(0.62, 0.36, 0.31), vec3(0.98, 0.80, 0.66), smoothstep(0.25, 0.85, totalFoam));
    waterCol = mix(waterCol, foamColor, totalFoam);

    // Horizon haze
    float fogFactor = smoothstep(85.0, 220.0, camDist);
    vec3 horizonFog = vec3(0.80, 0.34, 0.20);
    waterCol = mix(waterCol, horizonFog, fogFactor);

    gl_FragColor = vec4(waterCol, 1.0);
  }
`;

/** Dusk sky dome, animated sea with the ship's wake, and warm low-sun lighting. */
export const OceanSunsetEnvironment = memo(function OceanSunsetEnvironment({
  reducedMotion,
}: {
  reducedMotion: boolean;
}) {
  const lightDirection = useMemo(() => new THREE.Vector3(-0.32, 0.76, -0.56).normalize(), []);

  const skyMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
        },
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [],
  );

  const oceanMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: OCEAN_VERTEX_SHADER,
        fragmentShader: OCEAN_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uNoise: { value: getNoiseTexture() },
          uLightDir: { value: lightDirection.clone() },
        },
      }),
    [lightDirection],
  );

  const skyMatRef = useRef(skyMaterial);
  const oceanMatRef = useRef(oceanMaterial);
  skyMatRef.current = skyMaterial;
  oceanMatRef.current = oceanMaterial;

  useEffect(() => {
    return () => {
      skyMaterial.dispose();
      oceanMaterial.dispose();
    };
  }, [skyMaterial, oceanMaterial]);

  useFrame((_, rawDelta) => {
    if (reducedMotion) return;
    const dt = Math.min(rawDelta, 0.05);
    skyMatRef.current.uniforms.uTime.value += dt;
    oceanMatRef.current.uniforms.uTime.value += dt;
  });

  return (
    <>
      <color attach="background" args={['#3A0D14']} />
      <fog attach="fog" args={['#8A2E20', 110, 260]} />

      {/* Dusk sky dome */}
      <mesh material={skyMaterial} scale={[260, 260, 260]}>
        <sphereGeometry args={[1, 32, 24]} />
      </mesh>

      {/* Dusk lighting */}
      <ambientLight intensity={0.42} color="#FFD9C4" />
      <hemisphereLight intensity={0.7} color="#E98A6E" groundColor="#2A0B12" />

      {/* Low sun behind the ship */}
      <directionalLight
        position={[-26, 24, -22]}
        intensity={2.6}
        color="#FF9E5C"
        castShadow
        shadow-mapSize={[1536, 1536]}
        shadow-bias={-0.0004}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-camera-near={5}
        shadow-camera-far={120}
      />

      {/* Warm fill so the hull and client names stay readable */}
      <directionalLight position={[26, 28, 30]} intensity={1.35} color="#FFE0B8" />

      {/* Soft port-side fill */}
      <directionalLight position={[-24, 18, 24]} intensity={0.4} color="#F0909A" />

      {/* Sunset rim */}
      <directionalLight position={[18, 16, -26]} intensity={0.9} color="#FF7A4A" />

      {/* Sea with wake and bow foam */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -2.05, 0]}
        material={oceanMaterial}
        receiveShadow
      >
        <planeGeometry args={[420, 420, 112, 112]} />
      </mesh>
    </>
  );
});
