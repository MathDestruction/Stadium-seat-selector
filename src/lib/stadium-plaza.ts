import * as THREE from 'three';
import { hash01 } from './stadium-data';

export const PODIUM_Y = 6.5;

// One local coordinate system per approach. +Z points from the gate down the steps.
const approaches = [
  { name: 'NORTH', dx: 0, dz: -1, edge: 174, width: 56, run: 36 },
  { name: 'EAST', dx: 1, dz: 0, edge: 154, width: 62, run: 34 },
  { name: 'SOUTH', dx: 0, dz: 1, edge: 174, width: 56, run: 32 },
  { name: 'WEST', dx: -1, dz: 0, edge: 154, width: 48, run: 30 },
] as const;

export function buildGateSigns() {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  approaches.forEach(({ dx, dz, edge }, i) => {
    const radius = edge - 39;
    for (const v of [0, 1]) {
      for (const u of [0, 1]) {
        const offset = (u - 0.5) * 27;
        positions.push(dx * radius + dz * offset, 12.1 + v * 3.25, dz * radius - dx * offset);
        uvs.push(u, 1 - (i + 1 - v) / approaches.length);
      }
    }
    const a = i * 4;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createGateSignsTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  const height = 128;
  canvas.height = height * approaches.length;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 84px Arial, sans-serif';
  ctx.fillStyle = '#054538';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const gate of approaches) {
    ctx.fillStyle = '#f9fbfa';
    ctx.fillText(gate.name + ' GATE', 512, 68);
    ctx.strokeStyle = '#efb640';
    ctx.lineWidth = 12;
    for (const x of [74, 950]) {
      ctx.beginPath();
      ctx.moveTo(x - 32, 67);
      ctx.lineTo(x, 35);
      ctx.lineTo(x + 32, 67);
      ctx.moveTo(x, 35);
      ctx.lineTo(x, 98);
      ctx.stroke();
    }
    ctx.translate(0, height);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Static coloured geometry for the four approaches, submitted in one draw call.
// A separate feathered contact layer stays in place even outside the shadow frustum.
class PlazaBatch {
  readonly cube = new THREE.BoxGeometry();
  readonly organic = new THREE.IcosahedronGeometry(1);
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];
  private readonly indices: number[] = [];
  private readonly ground: number[] = [];
  private readonly shade: number[] = [];
  private readonly faces: number[] = [];

  part(
    tint: string, x: number, y: number, z: number,
    width: number, height: number, depth: number,
    yaw = 0, slope = 0, shape: THREE.BufferGeometry = this.cube
  ) {
    const origin = this.positions.length / 3;
    const colour = new THREE.Color(tint);
    const { position, normal } = shape.attributes;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const n = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const u = position.getX(i) * width;
      const v = position.getZ(i) * depth;
      this.positions.push(x + u * cos + v * sin, y + position.getY(i) * height + slope * v, z - u * sin + v * cos);
      n.set(normal.getX(i) / width, normal.getY(i) / height, normal.getZ(i) / depth);
      n.z -= slope * n.y;
      n.normalize();
      this.normals.push(n.x * cos + n.z * sin, n.y, n.z * cos - n.x * sin);
      this.colours.push(colour.r, colour.g, colour.b);
    }
    const count = shape.index?.count ?? position.count;
    for (let i = 0; i < count; i++) this.indices.push(origin + (shape.index?.getX(i) ?? i));
  }

  contact(x: number, y: number, z: number, width: number, depth: number, yaw: number, feather: number, alpha: number) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const base = this.ground.length / 3;
    for (const [u, v] of [[-1, -1], [-1, 1], [1, 1], [1, -1]]) {
      for (const edge of [0, feather]) {
        const a = u * (width / 2 + edge);
        const b = v * (depth / 2 + edge);
        this.ground.push(x + a * cos + b * sin, y + 0.035, z - a * sin + b * cos);
        this.shade.push(0.012, 0.026, 0.032, edge ? 0 : alpha);
      }
    }
    this.faces.push(base, base + 2, base + 4, base, base + 4, base + 6);
    for (let i = 0; i < 8; i += 2) {
      const a = base + i;
      const b = base + (i + 2) % 8;
      this.faces.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }

  finish() {
    const arrivalPlaza = new THREE.BufferGeometry();
    arrivalPlaza.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    arrivalPlaza.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    arrivalPlaza.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    arrivalPlaza.setIndex(this.indices);
    const contactShadows = new THREE.BufferGeometry();
    contactShadows.setAttribute('position', new THREE.Float32BufferAttribute(this.ground, 3));
    contactShadows.setAttribute('color', new THREE.Float32BufferAttribute(this.shade, 4));
    contactShadows.setIndex(this.faces);
    this.cube.dispose();
    this.organic.dispose();
    return { arrivalPlaza, contactShadows, gateSigns: buildGateSigns() };
  }
}

function plantBed(batch: PlazaBatch, x: number, z: number, yaw: number, length: number) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const y = PODIUM_Y;
  batch.contact(x, y, z, length, 4.5, yaw, 1.9, 0.45);
  batch.part('#a39f94', x, y + 0.3, z, length, 0.6, 4.5, yaw);
  batch.part('#f3eee3', x, y + 0.6, z, length + 0.22, 0.2, 4.7, yaw);
  batch.part('#51724d', x, y + 0.88, z, length - 0.9, 0.4, 3.5, yaw);
  const leaves = ['#567654', '#61805b', '#47705b', '#718952'];
  const count = Math.floor(length / 7);
  for (let i = 0; i < count; i++) {
    const seed = x * 57 + z + i * 13;
    const u = length * ((i + 0.5) / count - 0.5);
    const tx = x + u * cos, tz = z - u * sin;
    const h = 3.4 + hash01(seed) * 1.3;
    batch.part('#675340', tx, y + h / 2 + 0.55, tz, 0.41, h, 0.41, yaw);
    for (let j = 0; j < 4; j++) {
      const angle = hash01(seed + j * 61) * Math.PI * 2;
      const r = j === 0 ? 0 : 1.6;
      const size = 2.2 + hash01(seed + j * 19);
      const tint = leaves[Math.floor(hash01(seed + j * 29) * leaves.length)];
      batch.part(tint, tx + r * Math.cos(angle), y + h + (j ? 0 : 1.15), tz + r * Math.sin(angle),
        size, size * 0.68, size * 0.86, angle, 0, batch.organic);
    }
  }
}

function addSupporters(batch: PlazaBatch, x: number, y: number, z: number, yaw: number, seed: number) {
  const shirts = ['#07593f', '#102c2a', '#e4a923', '#e9e4d8', '#154d38', '#202532', '#15845e', '#b77148'];
  const skin = ['#b2734a', '#744329', '#e5b994', '#875539'];
  const count = 2 + Math.floor(hash01(seed) * 4);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  for (let i = 0; i < count; i++) {
    const id = seed + i * 151;
    const u = (i - (count - 1) / 2) * (0.9 + hash01(id + 59) * 0.28);
    const v = (hash01(id + 13) - 0.5) * 1.9;
    const px = x + cos * u + sin * v, pz = z - sin * u + cos * v;
    const scale = 0.85 + hash01(id + 5) * 0.25;
    const heading = yaw + hash01(id + 26) - 0.5;
    const colour = shirts[Math.floor(hash01(id + 7) * shirts.length)];
    const skinTone = skin[Math.floor(hash01(id + 81) * skin.length)];
    for (const side of [-1, 1]) {
      const step = heading + 0.52;
      batch.part('#243239', px + Math.cos(step) * side * 0.13, y + scale * 0.4,
        pz - Math.sin(step) * side * 0.13, 0.17, scale * 0.81, 0.2, heading);
    }
    batch.part(colour, px, y + scale * 1.12, pz, 0.58, scale * 0.76, 0.35, heading);
    batch.part(skinTone, px, y + scale * 1.64, pz, 0.17, scale * 0.22, 0.18, heading, 0, batch.organic);
    batch.contact(px, y, pz, 0.43, 0.23, heading, 0.34, 0.42);
  }
}

export function buildPlazaGeometry() {
  const batch = new PlazaBatch();
  const stone = '#d8d3c5';
  const trim = '#edeae1';
  const steel = '#51646a';
  const green = '#07553e';
  const gold = '#f2bb48';
  // Feather the base of the stone podium into the ground plane.
  const corners = [[108, 174], [154, 128], [154, -128], [108, -174],
    [-108, -174], [-154, -128], [-154, 128], [-108, 174]];
  corners.forEach(([x, z], i) => {
    const [nx, nz] = corners[(i + 1) % corners.length];
    batch.contact((x + nx) / 2, 0, (z + nz) / 2, Math.hypot(nx - x, nz - z), 3.5,
      Math.atan2(z - nz, nx - x), 3.4, 0.39);
  });
  for (const [index, { dx, dz, edge, width, run }] of approaches.entries()) {
    const yaw = Math.atan2(dx, dz);
    const gate = edge - 39;
    const part = (colour: string, u: number, y: number, r: number, w: number, h: number, d: number, slope = 0) =>
      batch.part(colour, dx * r + dz * u, y, dz * r - dx * u, w, h, d, yaw, slope);

    // Four flights with deeper intermediate landings and continuous sloping stone cheeks.
    let r = edge;
    for (let step = 0; step < 36; step++) {
      const depth = (step === 8 || step === 17 || step === 26 ? 4 : 1) * run / 45;
      const h = PODIUM_Y * (1 - step / 36);
      part(depth > 2 ? trim : stone, 0, h / 2 - 0.1, r + depth / 2, width, h + 0.2, depth);
      r += depth;
    }
    const centre = edge + run / 2;
    const grade = -PODIUM_Y / run;
    for (const side of [-1, 1]) {
      const offset = side * (width / 2 + 0.72);
      part(stone, offset, 0.1, centre, 1.45, PODIUM_Y + 1.3, run, grade);
      part(trim, offset, PODIUM_Y / 2 + 0.86, centre, 1.65, 0.25, run, grade);
      for (const u of [side * width / 6, side * width / 3]) {
        part(steel, u, PODIUM_Y / 2 + 0.95, centre, 0.12, 0.14, run, grade);
        for (let i = 0; i <= 8; i++) {
          part(steel, u, PODIUM_Y * (1 - i / 8) + 0.26, edge + run * i / 8, 0.12, 1.4, 0.12);
        }
      }
    }
    batch.contact(dx * centre, 0, dz * centre, width + 2.9, run, yaw, 3.2, 0.38);

    // Deep cantilever, glazed doors and a green fascia set just behind the sign.
    part('#48575a', 0, 11.52, gate - 6.9, 38, 0.68, 14);
    part(trim, 0, 12.04, gate - 6.9, 39, 0.38, 14.3);
    part(green, 0, 13.65, gate - 0.53, 29, 3.4, 0.9);
    part(gold, 0, 12.04, gate, 38.8, 0.25, 0.4);
    for (const side of [-1, 1]) {
      part(trim, side * 17.3, 9.0, gate - 2.4, 1.2, 5, 3.5);
      part(steel, side * 9.5, 9.0, gate - 4, 0.45, 5, 0.5);
    }
    part('#17303b', 0, 8.9, gate - 8.5, 32, 4.8, 1.4);
    for (let i = -7; i <= 7; i++) {
      part('#8b9b99', i * 2.2, 8.34, gate - 7.65, 0.18, 3.7, 0.24);
    }
    // Paired match-day standards lead from the top landing towards each gate.
    for (const side of [-1, 1]) {
      const u = side * (width / 2 + 1);
      for (const r of [edge - 4.5, edge - 24]) {
        part(steel, u, PODIUM_Y + 4.75, r, 0.2, 9.5, 0.2);
        part(green, u - side * 1.2, PODIUM_Y + 6.2, r, 2.4, 6, 0.1);
        part(gold, u - side * 1.2, PODIUM_Y + 8.35, r, 2.4, 0.68, 0.13);
        part(trim, u - side * 1.2, PODIUM_Y + 4.0, r, 2.4, 0.28, 0.13);
      }
      const garden = side * (width / 2 + 11);
      plantBed(batch, dx * (edge - 15) + dz * garden, dz * (edge - 15) - dx * garden, yaw + Math.PI / 2, 19);
      plantBed(batch, dx * (edge - 10) + dz * side * 77, dz * (edge - 10) - dx * side * 77, yaw, 27);
    }

    for (let i = 0; i < 17; i++) {
      const seed = index * 1049 + 37 * i;
      const walk = i < 11;
      const r = walk ? gate + 3 + i * 3.35 : edge - 18 - 20 * hash01(seed + 41);
      const u = (i % 2 ? 1 : -1) * (walk ? 4 + hash01(seed) * 12 : 50 + hash01(seed) * 37);
      addSupporters(batch, dx * r + dz * u, PODIUM_Y, dz * r - dx * u, yaw, seed);
    }
    batch.contact(dx * (gate - 5.6), PODIUM_Y, dz * (gate - 5.6), 36, 9.5, yaw, 3.8, 0.45);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      plantBed(batch, sx * 118, sz * 138, sx * sz * Math.PI / 4, 35);
    }
  }
  return batch.finish();
}
