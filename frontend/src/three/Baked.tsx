import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Merges every plain, opaque MeshStandardMaterial mesh below it into (at most) two draw calls.
 *
 * Colour, roughness, metalness and emissive are written to vertex attributes, so one shared
 * material reproduces hundreds of differently coloured parts. Scenes stay authored as readable JSX.
 *
 * Left untouched: textured / transparent / wireframe meshes, <Text>, lights, and any subtree with
 * `userData={{ live: true }}`. Use `live` for parts that animate independently of the wrapper.
 *
 * The merge is a snapshot. If a child's props change afterwards, change `bakeKey` to rebuild it.
 */

const bakedMaterials = new Map<THREE.Side, THREE.MeshStandardMaterial>();

function getBakedMaterial(side: THREE.Side) {
  const existing = bakedMaterials.get(side);
  if (existing) return existing;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aSurface;\nattribute vec3 aGlow;\nvarying vec2 vSurface;\nvarying vec3 vGlow;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = aSurface;\nvGlow = aGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurface;\nvarying vec3 vGlow;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;');
  };
  material.customProgramCacheKey = () => 'salasar-baked';
  bakedMaterials.set(side, material);
  return material;
}

function isBakeable(object: THREE.Object3D): object is THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const mesh = object as THREE.Mesh;
  if (!mesh.isMesh || (mesh as THREE.InstancedMesh).instanceColor || !mesh.visible || Array.isArray(mesh.material)) return false;
  const m = mesh.material as THREE.MeshStandardMaterial;
  return (
    m.type === 'MeshStandardMaterial' &&
    !m.transparent &&
    !m.wireframe &&
    !m.flatShading &&
    !m.vertexColors &&
    m.envMapIntensity === 1 &&
    m.toneMapped &&
    !m.map &&
    !m.bumpMap &&
    !m.normalMap &&
    !m.roughnessMap &&
    !m.metalnessMap &&
    !m.emissiveMap &&
    !m.alphaMap &&
    !m.aoMap &&
    Boolean(mesh.geometry.attributes.position && mesh.geometry.attributes.normal)
  );
}

interface Bucket {
  castShadow: boolean;
  side: THREE.Side;
  position: number[];
  normal: number[];
  color: number[];
  surface: number[];
  glow: number[];
  index: number[];
}

const relative = new THREE.Matrix4();
const instance = new THREE.Matrix4();
const normalMatrix = new THREE.Matrix3();
const v = new THREE.Vector3();

function appendMesh(bucket: Bucket, mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, matrix: THREE.Matrix4) {
  const { position, normal } = mesh.geometry.attributes;
  const { index } = mesh.geometry;
  const { color, emissive, emissiveIntensity, roughness, metalness } = mesh.material;
  const start = bucket.position.length / 3;
  normalMatrix.getNormalMatrix(matrix);

  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(matrix);
    bucket.position.push(v.x, v.y, v.z);
    v.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
    bucket.normal.push(v.x, v.y, v.z);
    bucket.color.push(color.r, color.g, color.b);
    bucket.surface.push(roughness, metalness);
    bucket.glow.push(
      emissive.r * emissiveIntensity,
      emissive.g * emissiveIntensity,
      emissive.b * emissiveIntensity,
    );
  }

  const flip = matrix.determinant() < 0;
  const count = index ? index.count : position.count;
  for (let i = 0; i + 2 < count; i += 3) {
    const a = start + (index ? index.getX(i) : i);
    const b = start + (index ? index.getX(i + 1) : i + 1);
    const c = start + (index ? index.getX(i + 2) : i + 2);
    if (flip) bucket.index.push(a, c, b);
    else bucket.index.push(a, b, c);
  }
}

function collect(object: THREE.Object3D, out: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]) {
  for (const child of object.children) {
    if (child.userData.live || !child.visible) continue;
    // A mesh with children (or handlers) must stay in the graph.
    if (child.children.length === 0 && isBakeable(child)) out.push(child);
    else collect(child, out);
  }
}

export function Baked({ children, bakeKey = '' }: { children: ReactNode; bakeKey?: string | number }) {
  const rootRef = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    root.updateWorldMatrix(true, true);
    const inverse = root.matrixWorld.clone().invert();
    const originals: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
    collect(root, originals);
    if (originals.length < 2) return;

    const buckets = new Map<string, Bucket>();
    for (const mesh of originals) {
      const { side } = mesh.material;
      const key = `${side}|${mesh.castShadow}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          castShadow: mesh.castShadow,
          side,
          position: [],
          normal: [],
          color: [],
          surface: [],
          glow: [],
          index: [],
        };
        buckets.set(key, bucket);
      }
      relative.multiplyMatrices(inverse, mesh.matrixWorld);
      const instanced = mesh as unknown as THREE.InstancedMesh;
      if (instanced.isInstancedMesh) {
        for (let i = 0; i < instanced.count; i++) {
          instanced.getMatrixAt(i, instance);
          appendMesh(bucket, mesh, instance.premultiply(relative));
        }
      } else {
        appendMesh(bucket, mesh, relative);
      }
    }

    const merged = [...buckets.values()].map((b) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(b.position, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(b.normal, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(b.color, 3));
      geometry.setAttribute('aSurface', new THREE.Float32BufferAttribute(b.surface, 2));
      geometry.setAttribute('aGlow', new THREE.Float32BufferAttribute(b.glow, 3));
      geometry.setIndex(b.index);
      const mesh = new THREE.Mesh(geometry, getBakedMaterial(b.side));
      mesh.castShadow = b.castShadow;
      mesh.receiveShadow = true;
      return mesh;
    });

    const parents = originals.map((mesh) => mesh.parent);
    originals.forEach((mesh) => mesh.removeFromParent());
    root.add(...merged);
    invalidate();

    return () => {
      merged.forEach((mesh) => {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      });
      originals.forEach((mesh, i) => parents[i]?.add(mesh));
    };
  }, [bakeKey, invalidate]);

  return <group ref={rootRef}>{children}</group>;
}
