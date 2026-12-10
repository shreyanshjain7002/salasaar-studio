import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/** Shared Luxury Pastel studio lighting used across 3D scenes. */
export function StudioLighting({ intensity = 1 }: { intensity?: number }) {
  return (
    <>
      <ambientLight intensity={0.85 * intensity} color="#fff9f0" />
      <hemisphereLight intensity={0.45 * intensity} color="#faf6f0" groundColor="#dfd4c2" />
      <directionalLight
        position={[10, 16, 12]}
        intensity={1.05 * intensity}
        color="#fff4e2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-10, 9, -8]} intensity={0.4 * intensity} color="#e8dff0" />
      <pointLight position={[0, 6, 10]} intensity={0.45 * intensity} color="#f2e7c8" distance={36} />
    </>
  );
}

export const goldMaterial = (opts: Partial<THREE.MeshStandardMaterialParameters> = {}) => (
  <meshStandardMaterial
    color="#B99A6A"
    metalness={0.78}
    roughness={0.28}
    {...opts}
  />
);

export const pearlMaterial = (opts: Partial<THREE.MeshStandardMaterialParameters> = {}) => (
  <meshStandardMaterial color="#FAF6F0" metalness={0.25} roughness={0.38} {...opts} />
);

export const darkMaterial = (opts: Partial<THREE.MeshStandardMaterialParameters> = {}) => (
  <meshStandardMaterial color="#45413D" metalness={0.45} roughness={0.48} {...opts} />
);

function createDoorPlaqueTexture(indexLabel: string, title: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 512, 320);

  // Subtle translucent champagne plaque backdrop
  ctx.fillStyle = 'rgba(250, 246, 240, 0.86)';
  ctx.fillRect(24, 24, 464, 272);
  ctx.strokeStyle = '#B99A6A';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 464, 272);

  // Index pill
  ctx.font = '600 44px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#B99A6A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(indexLabel, 256, 94);

  // Divider line
  ctx.strokeStyle = 'rgba(185, 154, 106, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(146, 134);
  ctx.lineTo(366, 134);
  ctx.stroke();

  // Section title (wrapped)
  ctx.font = '600 32px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#45413D';
  const words = title.toUpperCase().split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 390 && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  const startY = 204 - ((lines.length - 1) * 38) / 2;
  lines.forEach((l, i) => ctx.fillText(l, 256, startY + i * 38));

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export interface ShippingContainerMeshProps {
  size?: [number, number, number];
  color: string;
  indexLabel: string;
  title: string;
  hovered?: boolean;
  selected?: boolean;
  leftDoorRef?: React.Ref<THREE.Group>;
  rightDoorRef?: React.Ref<THREE.Group>;
}

/**
 * Detailed Luxury Pastel shipping container with corrugated ribs on sides/back/roof,
 * champagne-gold corner castings & frame edges, top twist-lock sockets,
 * door hinges, locking bars, and double-opening front doors.
 */
export function ShippingContainerMesh({
  size = [3.4, 2.25, 2.1],
  color,
  indexLabel,
  title,
  hovered = false,
  selected = false,
  leftDoorRef,
  rightDoorRef,
}: ShippingContainerMeshProps) {
  const [w, h, d] = size;
  const wallT = 0.08;
  const sideRibCount = 9;
  const roofRibCount = 10;

  const plaqueTex = useMemo(() => createDoorPlaqueTexture(indexLabel, title), [indexLabel, title]);
  useEffect(() => {
    return () => {
      plaqueTex?.dispose();
    };
  }, [plaqueTex]);

  const cornerPositions: [number, number, number][] = [
    [-w / 2 + 0.08, -h / 2 + 0.08, -d / 2 + 0.08],
    [w / 2 - 0.08, -h / 2 + 0.08, -d / 2 + 0.08],
    [-w / 2 + 0.08, h / 2 - 0.08, -d / 2 + 0.08],
    [w / 2 - 0.08, h / 2 - 0.08, -d / 2 + 0.08],
    [-w / 2 + 0.08, -h / 2 + 0.08, d / 2 - 0.08],
    [w / 2 - 0.08, -h / 2 + 0.08, d / 2 - 0.08],
    [-w / 2 + 0.08, h / 2 - 0.08, d / 2 - 0.08],
    [w / 2 - 0.08, h / 2 - 0.08, d / 2 - 0.08],
  ];

  const halfDoorW = (w - wallT * 2) / 2;
  const doorH = h - wallT * 2;
  const metalRoughness = hovered || selected ? 0.32 : 0.42;
  const metalness = 0.24;

  return (
    <group>
      {/* Interior warm ivory core visible when doors swing open */}
      <mesh position={[0, 0, -0.04]} receiveShadow>
        <boxGeometry args={[w - wallT * 2.2, h - wallT * 2.2, d - wallT * 2]} />
        <meshStandardMaterial color="#FAF6F0" roughness={0.6} metalness={0.05} />
      </mesh>
      {/* Interior floor */}
      <mesh position={[0, -h / 2 + wallT / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[w, wallT, d]} />
        <meshStandardMaterial color="#E9E1D2" roughness={0.5} metalness={0.2} />
      </mesh>
      {/* Roof panel */}
      <mesh position={[0, h / 2 - wallT / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[w, wallT, d]} />
        <meshStandardMaterial color={color} roughness={metalRoughness} metalness={metalness} />
      </mesh>
      {/* Back wall */}
      <mesh position={[0, 0, -d / 2 + wallT / 2]} receiveShadow castShadow>
        <boxGeometry args={[w, h, wallT]} />
        <meshStandardMaterial color={color} roughness={metalRoughness} metalness={metalness} />
      </mesh>
      {/* Left & right walls */}
      {[-1, 1].map((dir) => (
        <mesh key={`side-${dir}`} position={[dir * (w / 2 - wallT / 2), 0, 0]} receiveShadow castShadow>
          <boxGeometry args={[wallT, h, d]} />
          <meshStandardMaterial color={color} roughness={metalRoughness} metalness={metalness} />
        </mesh>
      ))}

      {/* Corrugated ribs on left & right walls */}
      {[-1, 1].map((dir) =>
        Array.from({ length: sideRibCount }).map((_, i) => {
          const z = -d / 2 + 0.22 + (i / (sideRibCount - 1)) * (d - 0.44);
          return (
            <mesh key={`srib-${dir}-${i}`} position={[dir * (w / 2 + 0.015), 0, z]} castShadow>
              <boxGeometry args={[0.04, h * 0.82, 0.085]} />
              <meshStandardMaterial color={color} roughness={0.38} metalness={0.32} />
            </mesh>
          );
        }),
      )}

      {/* Corrugated ribs on roof */}
      {Array.from({ length: roofRibCount }).map((_, i) => {
        const x = -w / 2 + 0.28 + (i / (roofRibCount - 1)) * (w - 0.56);
        return (
          <mesh key={`rrib-${i}`} position={[x, h / 2 + 0.014, 0]} castShadow>
            <boxGeometry args={[0.1, 0.035, d * 0.86]} />
            <meshStandardMaterial color={color} roughness={0.36} metalness={0.32} />
          </mesh>
        );
      })}

      {/* Corrugated ribs on back */}
      {Array.from({ length: roofRibCount }).map((_, i) => {
        const x = -w / 2 + 0.28 + (i / (roofRibCount - 1)) * (w - 0.56);
        return (
          <mesh key={`brib-${i}`} position={[x, 0, -d / 2 - 0.014]}>
            <boxGeometry args={[0.1, h * 0.82, 0.035]} />
            <meshStandardMaterial color={color} roughness={0.38} metalness={0.3} />
          </mesh>
        );
      })}

      {/* Champagne-gold frame edges (top & bottom perimeter rails) */}
      {[h / 2 - 0.035, -h / 2 + 0.035].map((y, idx) => (
        <group key={`frame-${idx}`}>
          <mesh position={[0, y, d / 2 - 0.035]}>
            <boxGeometry args={[w, 0.07, 0.07]} />
            <meshStandardMaterial color="#B99A6A" metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[0, y, -d / 2 + 0.035]}>
            <boxGeometry args={[w, 0.07, 0.07]} />
            <meshStandardMaterial color="#B99A6A" metalness={0.75} roughness={0.28} />
          </mesh>
          {[-w / 2 + 0.035, w / 2 - 0.035].map((x, j) => (
            <mesh key={`side-rail-${j}`} position={[x, y, 0]}>
              <boxGeometry args={[0.07, 0.07, d]} />
              <meshStandardMaterial color="#B99A6A" metalness={0.75} roughness={0.28} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Vertical corner pillars */}
      {[
        [-w / 2 + 0.035, d / 2 - 0.035],
        [w / 2 - 0.035, d / 2 - 0.035],
        [-w / 2 + 0.035, -d / 2 + 0.035],
        [w / 2 - 0.035, -d / 2 + 0.035],
      ].map(([x, z], idx) => (
        <mesh key={`pillar-${idx}`} position={[x, 0, z]}>
          <boxGeometry args={[0.07, h, 0.07]} />
          <meshStandardMaterial color="#B99A6A" metalness={0.75} roughness={0.28} />
        </mesh>
      ))}

      {/* 8 Corner Castings + Top Crane Twist-Lock Sockets */}
      {cornerPositions.map((pos, idx) => (
        <mesh key={`corner-${idx}`} position={pos} castShadow>
          <boxGeometry args={[0.18, 0.18, 0.18]} />
          <meshStandardMaterial color="#9E8255" metalness={0.82} roughness={0.25} />
        </mesh>
      ))}

      {/* Left Front Door (hinged at outer left edge) */}
      <group ref={leftDoorRef} position={[-w / 2 + wallT, 0, d / 2 - 0.03]}>
        <group position={[halfDoorW / 2, 0, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[halfDoorW - 0.015, doorH, 0.06]} />
            <meshStandardMaterial color={color} roughness={metalRoughness} metalness={metalness} />
          </mesh>
          {/* Door corrugated ribs */}
          {[-0.45, 0, 0.45].map((y, idx) => (
            <mesh key={`ld-rib-${idx}`} position={[0, y, 0.035]}>
              <boxGeometry args={[halfDoorW * 0.82, 0.09, 0.02]} />
              <meshStandardMaterial color={color} roughness={0.36} metalness={0.32} />
            </mesh>
          ))}
          {/* Vertical locking bar */}
          <mesh position={[halfDoorW * 0.34, 0, 0.05]}>
            <cylinderGeometry args={[0.022, 0.022, doorH * 0.9, 10]} />
            <meshStandardMaterial color="#B99A6A" metalness={0.82} roughness={0.24} />
          </mesh>
          {/* Hinges */}
          {[-0.65, 0, 0.65].map((y, idx) => (
            <mesh key={`lhinge-${idx}`} position={[-halfDoorW / 2 + 0.02, y, 0.04]}>
              <boxGeometry args={[0.09, 0.08, 0.04]} />
              <meshStandardMaterial color="#9E8255" metalness={0.8} roughness={0.28} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Right Front Door (hinged at outer right edge) */}
      <group ref={rightDoorRef} position={[w / 2 - wallT, 0, d / 2 - 0.03]}>
        <group position={[-halfDoorW / 2, 0, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[halfDoorW - 0.015, doorH, 0.06]} />
            <meshStandardMaterial color={color} roughness={metalRoughness} metalness={metalness} />
          </mesh>
          {[-0.45, 0, 0.45].map((y, idx) => (
            <mesh key={`rd-rib-${idx}`} position={[0, y, 0.035]}>
              <boxGeometry args={[halfDoorW * 0.82, 0.09, 0.02]} />
              <meshStandardMaterial color={color} roughness={0.36} metalness={0.32} />
            </mesh>
          ))}
          {/* Vertical locking bar */}
          <mesh position={[-halfDoorW * 0.34, 0, 0.05]}>
            <cylinderGeometry args={[0.022, 0.022, doorH * 0.9, 10]} />
            <meshStandardMaterial color="#B99A6A" metalness={0.82} roughness={0.24} />
          </mesh>
          {/* Hinges */}
          {[-0.65, 0, 0.65].map((y, idx) => (
            <mesh key={`rhinge-${idx}`} position={[halfDoorW / 2 - 0.02, y, 0.04]}>
              <boxGeometry args={[0.09, 0.08, 0.04]} />
              <meshStandardMaterial color="#9E8255" metalness={0.8} roughness={0.28} />
            </mesh>
          ))}
          {/* Section nameplate mounted cleanly on right door */}
          {plaqueTex && (
            <mesh position={[0, 0, 0.062]}>
              <planeGeometry args={[halfDoorW * 0.86, doorH * 0.64]} />
              <meshStandardMaterial
                map={plaqueTex}
                transparent
                roughness={0.35}
                metalness={0.15}
                emissive={hovered || selected ? '#B99A6A' : '#000000'}
                emissiveIntensity={hovered ? 0.14 : 0}
              />
            </mesh>
          )}
        </group>
      </group>

      {/* Top header plate so container remains identifiable even when doors swing open */}
      <mesh position={[0, h / 2 - 0.04, d / 2 + 0.015]}>
        <boxGeometry args={[w * 0.44, 0.14, 0.02]} />
        <meshStandardMaterial color="#FAF6F0" roughness={0.4} metalness={0.2} />
      </mesh>
    </group>
  );
}
