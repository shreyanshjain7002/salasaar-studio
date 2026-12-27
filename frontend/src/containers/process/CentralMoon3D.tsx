import { memo, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';

const MOON_SURFACE_TEXTURE = '/assets/process/moon-lroc-nasa.webp';
const EMBOSSED_LOGO_TEXTURE = '/assets/process/salasar-logo-transparent.webp';
const LOGO_ASPECT = 1024 / 650; // Exact extracted dimensions of original SALASAR STUDIO lettering

/**
 * Builds a distortion-free spherical surface patch via azimuthal equidistant projection
 * so the borderless original SALASAR Studio gold lettering hugs the Moon's 3D curvature
 * naturally with zero rectangular frame and preserved original proportions.
 */
function createSphericalLogoPatchGeometry(
  radius: number,
  halfWidthTangent: number,
  aspect: number,
  segX = 36,
  segY = 24,
): THREE.BufferGeometry {
  const halfHeightTangent = halfWidthTangent / aspect;
  const cols = segX + 1;
  const rows = segY + 1;
  const positions = new Float32Array(cols * rows * 3);
  const normals = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  let pIdx = 0;
  let uvIdx = 0;
  for (let iy = 0; iy < rows; iy++) {
    const v = 1 - iy / segY; // top (1) to bottom (0)
    const py = (v - 0.5) * 2 * halfHeightTangent;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / segX;
      const px = (u - 0.5) * 2 * halfWidthTangent;
      const dist = Math.hypot(px, py);
      const theta = dist / radius;
      const scale = dist > 1e-5 ? Math.sin(theta) / dist : 1 / radius;

      const nx = px * scale;
      const ny = py * scale;
      const nz = Math.cos(theta);

      positions[pIdx] = nx * radius;
      positions[pIdx + 1] = ny * radius;
      positions[pIdx + 2] = nz * radius;

      normals[pIdx] = nx;
      normals[pIdx + 1] = ny;
      normals[pIdx + 2] = nz;
      pIdx += 3;

      uvs[uvIdx] = u;
      uvs[uvIdx + 1] = v;
      uvIdx += 2;
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = (iy + 1) * cols + ix;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Stationary central 3D Moon replacing the previous central island platform.
 * - Realistic spherical lunar model using NASA Clementine lunar crater albedo & bump relief
 * - Original borderless SALASAR Studio gold lettering embossed directly onto the Moon's
 *   camera-facing front surface (zero rectangular box, zero frame, zero pedestal)
 * - Remains completely stationary while the five independent floating islands orbit around it
 */
export const StationaryCentralMoon = memo(function StationaryCentralMoon({
  isCompact = false,
}: {
  isCompact?: boolean;
}) {
  const [moonTex, setMoonTex] = useState<THREE.Texture | null>(null);
  const [logoTex, setLogoTex] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();

    loader.load(MOON_SURFACE_TEXTURE, (tex) => {
      if (!active) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      setMoonTex((prev) => {
        prev?.dispose();
        return tex;
      });
    });

    loader.load(EMBOSSED_LOGO_TEXTURE, (tex) => {
      if (!active) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 16;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      setLogoTex((prev) => {
        prev?.dispose();
        return tex;
      });
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      moonTex?.dispose();
    };
  }, [moonTex]);

  useEffect(() => {
    return () => {
      logoTex?.dispose();
    };
  }, [logoTex]);

  const moonRadius = 3.15;
  const logoHalfWidth = 2.02;

  // Three tightly stacked spherical relief shells hugging the exact Moon curvature:
  // 1) subtle dark shadow on lunar rock, 2) deep antique-bronze bevel extrusion, 3) crisp gold face
  const shadowPatchGeo = useMemo(
    () => createSphericalLogoPatchGeometry(moonRadius + 0.012, logoHalfWidth, LOGO_ASPECT),
    [moonRadius, logoHalfWidth],
  );
  const bevelPatchGeo = useMemo(
    () => createSphericalLogoPatchGeometry(moonRadius + 0.028, logoHalfWidth, LOGO_ASPECT),
    [moonRadius, logoHalfWidth],
  );
  const facePatchGeo = useMemo(
    () => createSphericalLogoPatchGeometry(moonRadius + 0.048, logoHalfWidth, LOGO_ASPECT),
    [moonRadius, logoHalfWidth],
  );

  useEffect(() => {
    return () => {
      shadowPatchGeo.dispose();
      bevelPatchGeo.dispose();
      facePatchGeo.dispose();
    };
  }, [shadowPatchGeo, bevelPatchGeo, facePatchGeo]);

  return (
    <group position={[0, 0.35, 0]} scale={0.7}>
      {/* Realistic Spherical 3D Moon with Brighter Natural Whitish-Grey Cratered Lunar Surface */}
      <mesh rotation={[0.14, -0.52, 0.06]} castShadow receiveShadow>
        <sphereGeometry args={[moonRadius, isCompact ? 56 : 80, isCompact ? 42 : 60]} />
        <meshStandardMaterial
          key={moonTex ? moonTex.uuid : 'moon-placeholder'}
          map={moonTex ?? undefined}
          bumpMap={moonTex ?? undefined}
          bumpScale={0.18}
          color="#F4F5F7"
          emissive="#D9DDE3"
          emissiveMap={moonTex ?? undefined}
          emissiveIntensity={0.14}
          roughness={0.94}
          metalness={0.0}
          envMapIntensity={0.22}
        />
      </mesh>

      {/* Original Borderless SALASAR STUDIO Gold Lettering Embossed Directly on Front Lunar Surface */}
      {/* Tilted -0.34 rad around X to face the elevated visitor camera naturally */}
      {logoTex && (
        <group rotation={[-0.34, 0, 0]}>
          {/* Layer 1: Subtle Embossed Contact Shadow Against Lunar Craters */}
          <mesh
            geometry={shadowPatchGeo}
            position={[0.028, -0.042, 0]}
            renderOrder={1}
          >
            <meshBasicMaterial
              map={logoTex}
              color="#140D08"
              transparent
              opacity={0.58}
              alphaTest={0.08}
              depthWrite={false}
            />
          </mesh>

          {/* Layer 2: Antique-Bronze 3D Metallic Bevel Depth */}
          <mesh
            geometry={bevelPatchGeo}
            position={[0.01, -0.014, 0]}
            renderOrder={2}
          >
            <meshStandardMaterial
              map={logoTex}
              color="#8A6118"
              metalness={0.9}
              roughness={0.3}
              transparent
              alphaTest={0.22}
            />
          </mesh>

          {/* Layer 3: Original Brushed Metallic Gold SALASAR STUDIO Typography */}
          <mesh geometry={facePatchGeo} renderOrder={3}>
            <meshStandardMaterial
              map={logoTex}
              bumpMap={logoTex}
              bumpScale={0.05}
              color="#FFF6DC"
              metalness={0.74}
              roughness={0.22}
              emissive="#D4A63D"
              emissiveMap={logoTex}
              emissiveIntensity={0.34}
              transparent
              alphaTest={0.1}
            />
          </mesh>
        </group>
      )}

      {/* Subtle Natural White Lunar Key & Soft Cool-Grey Fill for Realistic Crater Visibility */}
      <pointLight position={[5.2, 4.8, 6.8]} intensity={3.2} distance={15} decay={2} color="#F8FAFC" />
      <pointLight position={[-4.8, -2.2, 4.2]} intensity={1.15} distance={13} decay={2} color="#DCE2EA" />
    </group>
  );
});
