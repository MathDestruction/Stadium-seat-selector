import * as THREE from 'three';
import { hash01 } from './stadium-data';

export function buildArchitecturalBoxGeometry(panel: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const { uv, normal } = geo.attributes;
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(normal.getY(i)) > 0.5) {
      uv.setXY(i, 0.025 + uv.getX(i) * 0.95, 0.875 + uv.getY(i) * 0.115);
    } else {
      // One atlas has a column for each building scale. Leave a mipmap gutter.
      uv.setXY(i, (panel + 0.015 + uv.getX(i) * 0.97) / 3, uv.getY(i) * 0.85);
    }
  }
  return geo;
}

// A high central dome and four irregular crowns. Rounded normals preserve soft
// light on the leaves, with baked occlusion towards the underside of each lobe.
export function buildOrganicTreeCanopyGeometry(): THREE.BufferGeometry {
  const vertices: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const leaf = new THREE.IcosahedronGeometry(1, 0);
  const p = leaf.attributes.position;
  const n = new THREE.Vector3();
  const tone = new THREE.Color();
  const base = new THREE.Color('#899e94');
  const light = new THREE.Color('#ffffcf');
  for (const [cx, cy, cz, r] of [
    [0, 0.9, 0, 3.1], [-1.9, -0.6, 1.2, 2.2], [1.85, 0, 0.68, 2.28],
    [0.53, -0.38, -1.78, 2.15], [-1.52, 0.42, -1.11, 1.96],
  ]) {
    for (let i = 0; i < p.count; i++) {
      n.fromBufferAttribute(p, i);
      const jitter = hash01(n.x * 13 + n.y * 77 + n.z * 19 + cx);
      const size = r * (0.82 + jitter * 0.29);
      const x = cx + n.x * size;
      const y = cy + n.y * size * 0.86;
      const z = cz + n.z * size;
      vertices.push(x, y, z);
      n.set(n.x + x * 0.23, n.y + y * 0.41, n.z + z * 0.23).normalize();
      normals.push(n.x, n.y, n.z);
      tone.copy(base).lerp(light, THREE.MathUtils.smoothstep(y + jitter, -2.6, 3.1));
      colors.push(tone.r, tone.g, tone.b);
    }
  }
  leaf.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

export function buildPalmGeometry(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.19, 0.34, 8.7, 6, 1, true);
  trunk.translate(0, 4.25, 0);
  const vertices = Array.from(trunk.attributes.position.array);
  const indices = Array.from(trunk.index!.array);
  const bark = new THREE.Color('#93836e');
  const colors: number[] = [];
  for (let i = 0; i < trunk.attributes.position.count; i++) colors.push(bark.r, bark.g, bark.b);
  trunk.dispose();

  const leaf = new THREE.Color();
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    const x = Math.cos(a);
    const z = Math.sin(a);
    const lift = hash01(i) * 2.6;
    const r = 4.4 - lift * 0.62;
    const start = vertices.length / 3;
    vertices.push(
      0, 8.42, 0,
      x * r * 0.5 - z * 0.58, 9.2 + lift * 0.55, z * r * 0.5 + x * 0.58,
      x * r * 0.5 + z * 0.58, 9.2 + lift * 0.55, z * r * 0.5 - x * 0.58,
      x * r, 7 + lift, z * r
    );
    indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
    leaf.set(i % 2 ? '#67834c' : '#567253');
    for (let j = 0; j < 4; j++) colors.push(leaf.r, leaf.g, leaf.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
