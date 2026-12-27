import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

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

    // Clean, natural bright daytime blue sky gradient (no sunset, no visible sun disc)
    vec3 horizonBlue = vec3(0.76, 0.90, 0.99);
    vec3 lowerSky = vec3(0.50, 0.77, 0.96);
    vec3 midSky = vec3(0.26, 0.59, 0.91);
    vec3 zenith = vec3(0.14, 0.44, 0.83);

    vec3 col = mix(horizonBlue, lowerSky, smoothstep(0.0, 0.14, up));
    col = mix(col, midSky, smoothstep(0.10, 0.42, up));
    col = mix(col, zenith, smoothstep(0.36, 0.90, up));

    // Soft natural daytime white cumulus clouds drifting gently overhead
    if (dir.y > 0.02) {
      vec2 cloudUV = dir.xz / (dir.y + 0.20) * 0.50 + vec2(uTime * 0.0038, uTime * 0.0014);
      float n1 = fbm(cloudUV * 1.35);
      float n2 = fbm(cloudUV * 2.75 - vec2(uTime * 0.0022, 0.0));
      float cloudDensity = smoothstep(0.46, 0.78, n1 * 0.68 + n2 * 0.32);
      float horizonFade = smoothstep(0.02, 0.12, dir.y) * (1.0 - smoothstep(0.52, 0.88, dir.y));
      float mask = cloudDensity * horizonFade * 0.66;

      vec3 cloudShadow = vec3(0.83, 0.90, 0.97);
      vec3 cloudLit = vec3(0.99, 0.995, 1.0);
      vec3 cloudCol = mix(cloudShadow, cloudLit, clamp(0.42 + 0.58 * n2, 0.0, 1.0));
      col = mix(col, cloudCol, mask);
    }

    // Smooth daytime horizon-to-ocean blend below the horizon line
    if (h < 0.0) {
      col = mix(horizonBlue, vec3(0.06, 0.34, 0.60), smoothstep(0.0, -0.14, h));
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

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  // Non-tiling rotated FBM for organic water chop and natural foam breakup
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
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
    float c3 = noise(p * 2.15 + vec2(uTime * 0.72, -uTime * 0.38));

    // Domain-warped normal perturbation for realistic sunlit wavelets & trough shadows
    float nx = ((c1 - 0.5) * 0.44 + (c2 - 0.5) * 0.32 + (c3 - 0.5) * 0.14) * detailFade;
    float nz = ((c2 - 0.5) * 0.44 - (c1 - 0.5) * 0.26 + (c3 - 0.5) * 0.12) * detailFade;
    vec3 N = normalize(vNormal + vec3(nx, 0.0, nz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uLightDir);

    // Natural daylight directional slope shading (brighter sunlit slopes, deeper blue troughs)
    float ndotl = max(dot(N, L), 0.0);
    float ndotv = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - ndotv, 4.2);

    // Clear, natural sapphire-to-cerulean daytime ocean water (no sunset tint, no neon)
    vec3 deepTrough = vec3(0.025, 0.20, 0.42);
    vec3 midOcean = vec3(0.055, 0.35, 0.61);
    vec3 crestAqua = vec3(0.13, 0.51, 0.74);

    float sunSlope = smoothstep(0.25, 0.88, ndotl);
    vec3 waterCol = mix(deepTrough, midOcean, clamp(0.32 + sunSlope * 0.55 + vWaveCrest * 0.25, 0.0, 1.0));
    // Subtle sunlit subsurface scattering through thin wave crests
    float sss = pow(clamp(vWaveCrest * 0.72 + (c1 - 0.3) * 0.45, 0.0, 1.0), 2.0) * (0.45 + 0.55 * sunSlope);
    waterCol = mix(waterCol, crestAqua, sss * 0.52);

    // Crisp daytime blue sky reflection across grazing angles
    vec3 reflDir = reflect(-V, N);
    vec3 skyReflect = mix(
      vec3(0.32, 0.63, 0.91),
      vec3(0.76, 0.90, 0.99),
      clamp(1.0 - max(reflDir.y, 0.0), 0.0, 1.0)
    );
    waterCol = mix(waterCol, skyReflect, clamp(fresnel * 0.66 + 0.07, 0.0, 0.76));

    // Subtle crisp neutral-white daylight ripple glints (no orange glow, no visible sun path)
    vec3 H = normalize(L + V);
    float glint = pow(max(dot(N, H), 0.0), 140.0) * 0.28 * detailFade;
    waterCol += vec3(0.94, 0.98, 1.0) * glint;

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

    // Aerated turquoise-blue disturbed water halo transitioning between foam and calm ocean
    float disturbedZone = clamp(
      inHullX * smoothstep(-0.2, 0.3, signedOut) * (1.0 - smoothstep(0.5, 4.2, signedOut)) * 0.55 +
      isAft * smoothstep(washHalfW * 1.35, 0.0, abs(hullPos.y)) * exp(-aftDist * 0.015) * 0.7 +
      bowMask * 0.65,
      0.0,
      1.0
    );
    vec3 aeratedWater = vec3(0.18, 0.58, 0.78);
    waterCol = mix(waterCol, aeratedWater, disturbedZone * 0.42);

    // 5. Subtle organic wind-driven whitecaps on the steepest open-ocean crests
    float crestWhitecap = smoothstep(0.76, 0.94, vWaveCrest * 0.68 + c2 * 0.36) * smoothstep(0.52, 0.78, c3) * 0.26 * detailFade;

    float totalFoam = clamp(hullFoam * 0.92 + bowSpray * 0.98 + sternWash * 0.88 + vWake + crestWhitecap, 0.0, 0.96);
    vec3 foamColor = mix(vec3(0.86, 0.94, 0.99), vec3(0.98, 0.995, 1.0), smoothstep(0.25, 0.85, totalFoam));
    waterCol = mix(waterCol, foamColor, totalFoam);

    // Clean daytime blue horizon mist blending smoothly into the sky
    float fogFactor = smoothstep(85.0, 220.0, camDist);
    vec3 horizonFog = vec3(0.73, 0.88, 0.98);
    waterCol = mix(waterCol, horizonFog, fogFactor);

    gl_FragColor = vec4(waterCol, 1.0);
  }
`;

/**
 * Clear Sunny Daytime Blue Sky Dome, Natural Multi-Scale Blue Ocean Shader with
 * Physically Connected Bow Wave & Ship Wake, and Balanced Neutral Daylight Rig.
 */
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
      <color attach="background" args={['#7BB6EA']} />
      <fog attach="fog" args={['#B7DCF6', 88, 235]} />

      {/* Clear Sunny Daytime Blue Sky Dome (no visible sun disc, no sunset) */}
      <mesh material={skyMaterial} scale={[260, 260, 260]}>
        <sphereGeometry args={[1, 32, 24]} />
      </mesh>

      {/* Natural Bright Daytime Atmospheric Lighting Rig */}
      <ambientLight intensity={0.68} color="#F5FAFF" />
      <hemisphereLight intensity={0.88} color="#D2EBFF" groundColor="#1B5682" />

      {/* Primary Neutral-White Overhead/Angled Daytime Sunlight (crisp ship & container shadows) */}
      <directionalLight
        position={[-26, 38, -22]}
        intensity={1.9}
        color="#FFFFFF"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-camera-near={5}
        shadow-camera-far={120}
      />

      {/* Starboard/Front Clean Daytime Fill illuminating white hull & vibrant containers */}
      <directionalLight position={[26, 28, 30]} intensity={1.15} color="#F7FBFF" />

      {/* Port/Stern Soft Sky Bounce Fill for balanced 360-degree viewing */}
      <directionalLight position={[-24, 18, 24]} intensity={0.68} color="#E9F4FF" />

      {/* Cool Maritime Sky Rim Light for crisp steel edge definition */}
      <directionalLight position={[18, 16, -26]} intensity={0.58} color="#CBE5FF" />

      {/* High-Detail Animated Multi-Wave Clear Blue Ocean with Physically Connected Wake & Bow Foam */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -2.05, 0]}
        material={oceanMaterial}
        receiveShadow
      >
        <planeGeometry args={[420, 420, 144, 144]} />
      </mesh>
    </>
  );
});
