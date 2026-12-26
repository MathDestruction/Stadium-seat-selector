import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The landmarks are small in the orbit view. Keep each silhouette in one
// independently culled mesh with baked colours and no extra texture lookups.
function landmark() {
  const pieces: THREE.BufferGeometry[] = [];
  function part(geometry: THREE.BufferGeometry, tint: string, x: number, y: number, z: number) {
    const colour = new THREE.Color(tint);
    const rgb = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) colour.toArray(rgb, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    geometry.deleteAttribute('uv');
    pieces.push(geometry.translate(x, y, z));
  }
  function box(tint: string, width: number, height: number, depth: number, x: number, y: number, z = 0) {
    part(new THREE.BoxGeometry(width, height, depth), tint, x, y, z);
  }
  function merge() {
    const geometry = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    return geometry;
  }
  return { part, box, merge };
}

export function buildCapeWheel() {
  const { part, box, merge } = landmark();
  const pearl = '#faf9f1';
  const steel = '#b7c4c7';

  // A short pier runs from the shore to the landing. Brace both sides
  // of the axle so the wheel keeps its depth when viewed edge-on.
  box('#96908a', 52, 3, 21, 0, 0);
  box('#a9a59a', 14, 3, 62, 0, 0, 40);
  for (const side of [-1, 1]) {
    for (const foot of [-1, 1]) {
      const strut = new THREE.BoxGeometry(1.3, Math.hypot(29.5, 13), 1.2);
      part(strut.rotateZ(foot * Math.atan2(13, 29.5)), pearl, foot * 6.5, 16.25, side * 5);
    }
    part(new THREE.TorusGeometry(24.5, 0.56, 5, 40), pearl, 0, 31, side * 1.8);
  }
  part(new THREE.CylinderGeometry(1.85, 1.85, 12, 10).rotateX(Math.PI / 2), steel, 0, 31, 0);
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    const x = Math.cos(a), y = Math.sin(a);
    if (i % 2 === 0) {
      const spoke = new THREE.BoxGeometry(24.5, 0.48, 0.48).rotateZ(a);
      part(spoke, pearl, x * 12.25, 31 + y * 12.25, 0);
    }
    box('#3c6876', 2.8, 2.6, 4.7, x * 24.5, 30.5 + y * 24.5);
    box(pearl, 3.1, 0.55, 5, x * 24.5, 31.85 + y * 24.5);
  }
  return merge();
}

export function buildFreighter() {
  const { part, box, merge } = landmark();
  const hull = new THREE.BoxGeometry(146, 11, 25, 6);
  const p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const taper = x > 70 ? 0.16 : x < -70 ? 0.76 : 1;
    p.setZ(i, p.getZ(i) * taper * (p.getY(i) < 0 ? 0.82 : 1));
  }
  hull.computeVertexNormals();
  part(hull, '#293d4c', 0, 3.5, 0);
  // Aft superstructure, wheelhouse glazing and a stepped stack of containers.
  box('#ebe9de', 13, 14, 19, -52, 16);
  box('#314653', 15, 2, 23, -52, 24);
  box('#f6f0e6', 16, 1.3, 24, -52, 25.65);
  box('#994a3b', 5, 12, 8, -65, 15);
  const colours = ['#994b3c', '#61717b', '#3d6772', '#ae8464', '#a0a69e'];
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < 3; j++) {
      const height = 4 + ((i + j * 2) % 3) * 2.4;
      box(colours[(i * 3 + j) % colours.length], 12, height, 7, -37 + i * 13, 9 + height / 2, j * 7.4 - 7.4);
    }
  }
  return merge();
}
