import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ConnectBlockId } from './connectConfig';

/** Helper to create a smooth rounded-square Shape centered at (0,0). */
function createSquircleShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function createRoundedRectPath(w: number, h: number, r: number): THREE.Path {
  const hw = w / 2;
  const hh = h / 2;
  const p = new THREE.Path();
  p.moveTo(-hw + r, -hh);
  p.lineTo(hw - r, -hh);
  p.quadraticCurveTo(hw, -hh, hw, -hh + r);
  p.lineTo(hw, hh - r);
  p.quadraticCurveTo(hw, hh, hw - r, hh);
  p.lineTo(-hw + r, hh);
  p.quadraticCurveTo(-hw, hh, -hw, hh - r);
  p.lineTo(-hw, -hh + r);
  p.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return p;
}

// Pre-allocated brand palette colors (avoids ~16,000 per-vertex THREE.Color allocations on mount)
const IG_YELLOW = new THREE.Color('#F5C84B');
const IG_CORAL = new THREE.Color('#E6344B');
const IG_MAGENTA = new THREE.Color('#CF1D92');
const IG_INDIGO = new THREE.Color('#3952E8');

const WA_DEEP = new THREE.Color('#0E8A5C');
const WA_MID = new THREE.Color('#25D366');
const WA_BRIGHT = new THREE.Color('#5EF295');

const FB_DEEP = new THREE.Color('#0C4DB8');
const FB_MID = new THREE.Color('#1877F2');
const FB_BRIGHT = new THREE.Color('#4EA8FF');

const YT_DEEP = new THREE.Color('#A80008');
const YT_MID = new THREE.Color('#EE0808');
const YT_BRIGHT = new THREE.Color('#FF4B4B');

const CT_DEEP = new THREE.Color('#8E5312');
const CT_MID = new THREE.Color('#D89E30');
const CT_BRIGHT = new THREE.Color('#FFE08A');

/**
 * Evaluates a seamless 3D brand gradient color directly in object space (nx, ny in [-1, 1])
 * so colors wrap organically across the front face, pillowed bevels, and thick curved sides
 * with zero UV seams — matching the reference 3D Instagram app icon render.
 */
function sampleAppColor(id: ConnectBlockId, nx: number, ny: number, out: THREE.Color) {
  const u = Math.max(0, Math.min(1, (nx + 1) * 0.5));
  const v = Math.max(0, Math.min(1, (ny + 1) * 0.5));

  if (id === 'instagram') {
    const diag = Math.max(0, Math.min(1, u * 0.42 + v * 0.72 - 0.08));
    if (diag < 0.34) {
      out.lerpColors(IG_YELLOW, IG_CORAL, diag / 0.34);
    } else if (diag < 0.64) {
      out.lerpColors(IG_CORAL, IG_MAGENTA, (diag - 0.34) / 0.3);
    } else {
      out.lerpColors(IG_MAGENTA, IG_INDIGO, (diag - 0.64) / 0.36);
    }
    return;
  }

  if (id === 'whatsapp') {
    const diag = Math.max(0, Math.min(1, (1 - u) * 0.35 + v * 0.65));
    if (diag < 0.52) {
      out.lerpColors(WA_DEEP, WA_MID, diag / 0.52);
    } else {
      out.lerpColors(WA_MID, WA_BRIGHT, (diag - 0.52) / 0.48);
    }
    return;
  }

  if (id === 'facebook') {
    const diag = Math.max(0, Math.min(1, (1 - u) * 0.3 + v * 0.7));
    if (diag < 0.5) {
      out.lerpColors(FB_DEEP, FB_MID, diag / 0.5);
    } else {
      out.lerpColors(FB_MID, FB_BRIGHT, (diag - 0.5) / 0.5);
    }
    return;
  }

  if (id === 'youtube') {
    const diag = Math.max(0, Math.min(1, (1 - u) * 0.3 + v * 0.7));
    if (diag < 0.5) {
      out.lerpColors(YT_DEEP, YT_MID, diag / 0.5);
    } else {
      out.lerpColors(YT_MID, YT_BRIGHT, (diag - 0.5) / 0.5);
    }
    return;
  }

  const diag = Math.max(0, Math.min(1, (1 - u) * 0.32 + v * 0.68));
  if (diag < 0.5) {
    out.lerpColors(CT_DEEP, CT_MID, diag / 0.5);
  } else {
    out.lerpColors(CT_MID, CT_BRIGHT, (diag - 0.5) / 0.5);
  }
}

/**
 * Builds the thick, pillow-beveled 3D app-icon squircle body with seamless vertex-color gradient.
 * Final outer dimensions ≈ 1.88 (W) × 1.88 (H) × 1.06 (D) with generous curved bevels.
 */
function createPillowedAppBodyGeometry(id: ConnectBlockId): THREE.ExtrudeGeometry {
  const shape = createSquircleShape(1.44, 1.44, 0.28);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.58,
    bevelEnabled: true,
    bevelThickness: 0.24,
    bevelSize: 0.22,
    bevelSegments: 8,
    curveSegments: 18,
  });

  geo.center();
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  const halfX = Math.max(0.001, (box.max.x - box.min.x) * 0.5);
  const halfY = Math.max(0.001, (box.max.y - box.min.y) * 0.5);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / halfX;
    const ny = pos.getY(i) / halfY;
    sampleAppColor(id, nx, ny, tmp);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// Single shared sculptural satin-gloss white material reused by all 5 integrated 3D app emblems
const SHARED_SCULPTED_LOGO_MATERIAL = new THREE.MeshPhysicalMaterial({
  color: '#F8F9FB',
  roughness: 0.2,
  metalness: 0.04,
  clearcoat: 0.78,
  clearcoatRoughness: 0.14,
  reflectivity: 0.85,
});

const SHARED_RIPPLE_GEO = new THREE.RingGeometry(0.74, 0.94, 36);

/**
 * Bold, chunky sculpted 3D Instagram emblem:
 * thick rounded-square frame, bold beveled hollow lens ring, and circular flash dot.
 */
function InstagramEmblem3D() {
  const { frameGeo, lensGeo, dotGeo } = useMemo(() => {
    const outer = createSquircleShape(1.24, 1.24, 0.34);
    outer.holes.push(createRoundedRectPath(0.94, 0.94, 0.22));
    const fGeo = new THREE.ExtrudeGeometry(outer, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.024,
      bevelSegments: 4,
      curveSegments: 16,
    });

    const lensOuter = new THREE.Shape();
    lensOuter.absarc(0, 0, 0.34, 0, Math.PI * 2, false);
    const lensHole = new THREE.Path();
    lensHole.absarc(0, 0, 0.19, 0, Math.PI * 2, true);
    lensOuter.holes.push(lensHole);
    const lGeo = new THREE.ExtrudeGeometry(lensOuter, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.022,
      bevelSegments: 4,
      curveSegments: 22,
    });

    const dotShape = new THREE.Shape();
    dotShape.absarc(0, 0, 0.095, 0, Math.PI * 2, false);
    const dGeo = new THREE.ExtrudeGeometry(dotShape, {
      depth: 0.125,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.02,
      bevelSegments: 4,
      curveSegments: 16,
    });

    return { frameGeo: fGeo, lensGeo: lGeo, dotGeo: dGeo };
  }, []);

  useEffect(() => {
    return () => {
      frameGeo.dispose();
      lensGeo.dispose();
      dotGeo.dispose();
    };
  }, [frameGeo, lensGeo, dotGeo]);

  return (
    <group>
      <mesh geometry={frameGeo} material={SHARED_SCULPTED_LOGO_MATERIAL} castShadow receiveShadow />
      <mesh geometry={lensGeo} material={SHARED_SCULPTED_LOGO_MATERIAL} castShadow receiveShadow />
      <mesh
        geometry={dotGeo}
        material={SHARED_SCULPTED_LOGO_MATERIAL}
        position={[0.32, 0.32, 0]}
        castShadow
        receiveShadow
      />
    </group>
  );
}

/** Sculpted thick 3D telephone receiver shared by WhatsApp & Contact emblems. */
function SculptedPhoneHandset3D({ scale = 1 }: { scale?: number }) {
  const { handleGeo, capGeo } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24, 0.24, 0),
      new THREE.Vector3(-0.18, -0.04, 0),
      new THREE.Vector3(0.03, -0.18, 0),
      new THREE.Vector3(0.25, -0.23, 0),
    ]);
    const hGeo = new THREE.TubeGeometry(curve, 20, 0.082, 12, false);
    const cGeo = new THREE.CapsuleGeometry(0.095, 0.13, 8, 14);
    return { handleGeo: hGeo, capGeo: cGeo };
  }, []);

  useEffect(() => {
    return () => {
      handleGeo.dispose();
      capGeo.dispose();
    };
  }, [handleGeo, capGeo]);

  return (
    <group scale={scale} position={[0, 0, 0.085]}>
      <mesh geometry={handleGeo} material={SHARED_SCULPTED_LOGO_MATERIAL} castShadow receiveShadow />
      <mesh
        geometry={capGeo}
        material={SHARED_SCULPTED_LOGO_MATERIAL}
        position={[-0.22, 0.25, 0]}
        rotation={[0, 0, 0.48]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={capGeo}
        material={SHARED_SCULPTED_LOGO_MATERIAL}
        position={[0.25, -0.22, 0]}
        rotation={[0, 0, -1.12]}
        castShadow
        receiveShadow
      />
    </group>
  );
}

/** Bold sculpted 3D WhatsApp bubble ring + tail + handset. */
function WhatsAppEmblem3D() {
  const bubbleGeo = useMemo(() => {
    const outer = new THREE.Shape();
    outer.absarc(0, 0, 0.6, -Math.PI * 0.62, Math.PI * 1.18, false);
    outer.lineTo(-0.64, -0.6);
    outer.closePath();

    const hole = new THREE.Path();
    hole.absarc(0, 0, 0.45, 0, Math.PI * 2, true);
    outer.holes.push(hole);

    return new THREE.ExtrudeGeometry(outer, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.024,
      bevelSegments: 4,
      curveSegments: 22,
    });
  }, []);

  useEffect(() => () => bubbleGeo.dispose(), [bubbleGeo]);

  return (
    <group>
      <mesh geometry={bubbleGeo} material={SHARED_SCULPTED_LOGO_MATERIAL} castShadow receiveShadow />
      <SculptedPhoneHandset3D scale={0.98} />
    </group>
  );
}

/** Bold sculpted 3D lowercase Facebook "f". */
function FacebookEmblem3D() {
  const fGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.11, -0.64);
    s.lineTo(0.13, -0.64);
    s.lineTo(0.13, -0.02);
    s.lineTo(0.36, -0.02);
    s.lineTo(0.41, 0.2);
    s.lineTo(0.13, 0.2);
    s.lineTo(0.13, 0.35);
    s.quadraticCurveTo(0.13, 0.47, 0.26, 0.47);
    s.lineTo(0.42, 0.47);
    s.lineTo(0.42, 0.66);
    s.lineTo(0.18, 0.66);
    s.quadraticCurveTo(-0.11, 0.66, -0.11, 0.37);
    s.lineTo(-0.11, 0.2);
    s.lineTo(-0.32, 0.2);
    s.lineTo(-0.32, -0.02);
    s.lineTo(-0.11, -0.02);
    s.closePath();

    return new THREE.ExtrudeGeometry(s, {
      depth: 0.135,
      bevelEnabled: true,
      bevelThickness: 0.034,
      bevelSize: 0.026,
      bevelSegments: 4,
      curveSegments: 16,
    });
  }, []);

  useEffect(() => () => fGeo.dispose(), [fGeo]);

  return (
    <group position={[-0.04, 0, 0]}>
      <mesh geometry={fGeo} material={SHARED_SCULPTED_LOGO_MATERIAL} castShadow receiveShadow />
    </group>
  );
}

/** Bold sculpted 3D YouTube rounded play button emblem. */
function YouTubeEmblem3D() {
  const { screenGeo, playGeo } = useMemo(() => {
    const outer = createSquircleShape(1.26, 0.88, 0.24);
    outer.holes.push(createRoundedRectPath(1.02, 0.64, 0.14));
    const sGeo = new THREE.ExtrudeGeometry(outer, {
      depth: 0.125,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.022,
      bevelSegments: 4,
      curveSegments: 16,
    });

    const tri = new THREE.Shape();
    tri.moveTo(-0.16, 0.24);
    tri.lineTo(0.28, 0);
    tri.lineTo(-0.16, -0.24);
    tri.closePath();
    const pGeo = new THREE.ExtrudeGeometry(tri, {
      depth: 0.135,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.024,
      bevelSegments: 4,
    });

    return { screenGeo: sGeo, playGeo: pGeo };
  }, []);

  useEffect(() => {
    return () => {
      screenGeo.dispose();
      playGeo.dispose();
    };
  }, [screenGeo, playGeo]);

  return (
    <group>
      <mesh geometry={screenGeo} material={SHARED_SCULPTED_LOGO_MATERIAL} castShadow receiveShadow />
      <mesh
        geometry={playGeo}
        material={SHARED_SCULPTED_LOGO_MATERIAL}
        position={[0.02, 0, 0]}
        castShadow
        receiveShadow
      />
    </group>
  );
}

/** Bold sculpted 3D Contact telephone handset with twin extruded signal waves. */
function ContactEmblem3D() {
  const { arc1Geo, arc2Geo } = useMemo(() => {
    const makeArc = (rIn: number, rOut: number) => {
      const s = new THREE.Shape();
      s.absarc(0, 0, rOut, 0.08, Math.PI * 0.46, false);
      s.absarc(0, 0, rIn, Math.PI * 0.46, 0.08, true);
      s.closePath();
      return new THREE.ExtrudeGeometry(s, {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.018,
        bevelSegments: 4,
        curveSegments: 14,
      });
    };
    return { arc1Geo: makeArc(0.18, 0.27), arc2Geo: makeArc(0.36, 0.45) };
  }, []);

  useEffect(() => {
    return () => {
      arc1Geo.dispose();
      arc2Geo.dispose();
    };
  }, [arc1Geo, arc2Geo]);

  return (
    <group>
      <SculptedPhoneHandset3D scale={1.34} />
      <mesh
        geometry={arc1Geo}
        material={SHARED_SCULPTED_LOGO_MATERIAL}
        position={[0.08, 0.1, 0.01]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={arc2Geo}
        material={SHARED_SCULPTED_LOGO_MATERIAL}
        position={[0.08, 0.1, 0.01]}
        castShadow
        receiveShadow
      />
    </group>
  );
}

const BrandEmblem3D = memo(function BrandEmblem3D({ id }: { id: ConnectBlockId }) {
  switch (id) {
    case 'instagram':
      return <InstagramEmblem3D />;
    case 'whatsapp':
      return <WhatsAppEmblem3D />;
    case 'facebook':
      return <FacebookEmblem3D />;
    case 'youtube':
      return <YouTubeEmblem3D />;
    case 'contact':
      return <ContactEmblem3D />;
  }
});

export interface AppCubeBlockProps {
  id: ConnectBlockId;
  label: string;
  positionX: number;
  positionZ: number;
  restRotY: number;
  delayMs: number;
  dropped: boolean;
  reducedMotion: boolean;
  onActivate: (id: ConnectBlockId) => void;
}

const REST_Y = -0.34;
const START_Y = 7.4;

/**
 * Physical pillow-beveled glossy 3D App Object for Container 07.
 *
 * Stability guarantees:
 * - Position is owned exclusively by refs + useFrame (NEVER passed as a JSX `position` prop
 *   that resets to START_Y on React re-renders or hover).
 * - Hover highlight updates the material directly via ref (zero React re-renders on hover).
 * - Viewport resize smoothly updates X/Z without re-triggering the gravity drop timer.
 * - Remains 100% STATIONARY after landing.
 */
export const AppCubeBlock = memo(function AppCubeBlock({
  id,
  positionX,
  positionZ,
  restRotY,
  delayMs,
  dropped,
  reducedMotion,
  onActivate,
}: AppCubeBlockProps) {
  const groupRef = useRef<THREE.Group>(null);
  const bodyMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const rippleRef = useRef<THREE.Mesh>(null);
  const rippleMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const hoveredRef = useRef(false);

  // Latest responsive slot coordinates read by useFrame without resetting physics
  const slotRef = useRef({ x: positionX, z: positionZ, rotY: restRotY });
  slotRef.current.x = positionX;
  slotRef.current.z = positionZ;
  slotRef.current.rotY = restRotY;

  const bodyGeo = useMemo(() => createPillowedAppBodyGeometry(id), [id]);

  useEffect(() => {
    return () => {
      bodyGeo.dispose();
    };
  }, [bodyGeo]);

  // Clean up pointer cursor if unmounted while hovered
  useEffect(() => {
    return () => {
      if (hoveredRef.current) {
        hoveredRef.current = false;
        document.body.style.cursor = 'auto';
      }
    };
  }, []);

  const physics = useRef({
    y: START_Y,
    vy: 0,
    started: false,
    settled: false,
    splashAge: -1,
  });

  // Initial synchronous transform placement before first paint (never re-runs on hover)
  useLayoutEffect(() => {
    const { x, z, rotY } = slotRef.current;
    if (groupRef.current) {
      groupRef.current.position.set(x, physics.current.y, z);
      groupRef.current.rotation.set(0.07, rotY, 0);
    }
    if (rippleRef.current) {
      rippleRef.current.position.set(x, -1.14, z);
    }
  }, []);

  // Only manage drop lifecycle when `dropped`, `delayMs`, or `reducedMotion` changes
  useEffect(() => {
    const { x, z } = slotRef.current;
    if (!dropped) {
      physics.current = {
        y: START_Y,
        vy: 0,
        started: false,
        settled: false,
        splashAge: -1,
      };
      if (groupRef.current) {
        groupRef.current.position.set(x, START_Y, z);
      }
      if (rippleMatRef.current) {
        rippleMatRef.current.opacity = 0;
      }
      return;
    }

    if (reducedMotion) {
      physics.current = {
        y: REST_Y,
        vy: 0,
        started: true,
        settled: true,
        splashAge: 2,
      };
      if (groupRef.current) {
        groupRef.current.position.set(x, REST_Y, z);
      }
      return;
    }

    if (physics.current.settled || physics.current.started) return;

    const timer = window.setTimeout(() => {
      physics.current.started = true;
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [dropped, delayMs, reducedMotion]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const p = physics.current;
    const g = groupRef.current;
    const { x, z, rotY } = slotRef.current;

    if (g) {
      if (!p.started) {
        g.position.set(x, START_Y, z);
      } else if (!p.settled) {
        p.vy -= 20 * dt;
        p.y += p.vy * dt;

        if (p.y <= REST_Y) {
          p.y = REST_Y;
          if (p.splashAge < 0) {
            p.splashAge = 0;
          }
          if (Math.abs(p.vy) > 1.35) {
            p.vy = -p.vy * 0.26;
          } else {
            p.vy = 0;
            p.settled = true;
          }
        }
        g.position.set(x, p.y, z);
      } else {
        // STRICT RULE: Completely stationary once landed (zero bobbing, shaking, or rotation)
        if (g.position.x !== x || g.position.y !== REST_Y || g.position.z !== z) {
          g.position.set(x, REST_Y, z);
        }
      }
      g.rotation.set(0.07, rotY, 0);
    }

    // Smooth material hover sheen without triggering React re-renders
    if (bodyMatRef.current) {
      const targetRoughness = hoveredRef.current ? 0.12 : 0.17;
      const targetEmissive = hoveredRef.current ? 0.08 : 0.0;
      if (Math.abs(bodyMatRef.current.roughness - targetRoughness) > 0.001) {
        bodyMatRef.current.roughness = THREE.MathUtils.lerp(
          bodyMatRef.current.roughness,
          targetRoughness,
          Math.min(1, dt * 14),
        );
      }
      if (Math.abs(bodyMatRef.current.emissiveIntensity - targetEmissive) > 0.001) {
        bodyMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
          bodyMatRef.current.emissiveIntensity,
          targetEmissive,
          Math.min(1, dt * 14),
        );
      }
    }

    // Keep ripple ring aligned with responsive X/Z
    if (rippleRef.current) {
      rippleRef.current.position.set(x, -1.14, z);
    }

    // Subtle expanding splash ripple ring on landing
    if (p.splashAge >= 0 && p.splashAge < 1.2 && rippleRef.current && rippleMatRef.current) {
      p.splashAge += dt;
      const progress = Math.min(1, p.splashAge / 1.2);
      const scale = 0.85 + progress * 2.2;
      rippleRef.current.scale.set(scale, scale, 1);
      rippleMatRef.current.opacity = (1 - progress) * 0.58;
    } else if (rippleMatRef.current && rippleMatRef.current.opacity > 0) {
      rippleMatRef.current.opacity = 0;
    }
  });

  return (
    <group>
      {/* Subtle golden-white landing water ripple */}
      <mesh
        ref={rippleRef}
        geometry={SHARED_RIPPLE_GEO}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <meshBasicMaterial
          ref={rippleMatRef}
          color="#FFF3DB"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Thick Seamless Pillowed 3D App Object (position/rotation controlled via ref, never JSX inline prop) */}
      <group
        ref={groupRef}
        onClick={(e) => {
          e.stopPropagation();
          onActivate(id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          hoveredRef.current = true;
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          if (hoveredRef.current) {
            hoveredRef.current = false;
            document.body.style.cursor = 'auto';
          }
        }}
      >
        <mesh geometry={bodyGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            ref={bodyMatRef}
            vertexColors
            roughness={0.17}
            metalness={0.05}
            clearcoat={1}
            clearcoatRoughness={0.07}
            reflectivity={0.95}
            emissive="#FFFFFF"
            emissiveIntensity={0.0}
          />
        </mesh>

        {/* Integrated Sculpted 3D Front Brand Emblem Seated Flush Against Pillowed Face */}
        <group position={[0, 0, 0.49]}>
          <BrandEmblem3D id={id} />
        </group>
      </group>
    </group>
  );
});
