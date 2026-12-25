import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HAND_DROP, HAND_REACH, type RugbyFrame } from './rugby-match';
import { PITCH_DIMS } from './stadium-data';

function combine(pieces: THREE.BufferGeometry[]) {
  const geometry = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return geometry;
}

/** Batch by surface, sharing one draw each for solid fixtures, LEDs and screens. */
export function createPitchFixtures() {
  const frame: THREE.BufferGeometry[] = [];
  const boards: THREE.BufferGeometry[] = [];
  const screens: THREE.BufferGeometry[] = [];
  const white = '#fafbf7';
  const ink = '#17262d';
  const gold = '#ffc447';
  const green = '#05573f';

  function solid(geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) {
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    frame.push(geometry.translate(x, y, z));
  }

  for (const end of [-1, 1]) {
    const line = end * PITCH_DIMS.playLength / 2;
    for (const side of [-1, 1]) {
      const x = side * 2.8;
      solid(new THREE.CylinderGeometry(0.104, 0.133, 14, 8), white, x, 7, line);
      solid(new THREE.CylinderGeometry(0.28, 0.28, 2, 10), green, x, 1, line);
      solid(new THREE.CylinderGeometry(0.286, 0.286, 0.105, 10), gold, x, 1.84, line);
      const flagX = side * PITCH_DIMS.width / 2;
      solid(new THREE.CylinderGeometry(0.047, 0.047, 1.55, 6), white, flagX, 0.775, line);
      solid(new THREE.BoxGeometry(0.39, 0.26, 0.04).rotateY(-0.52), gold, flagX + 0.16, 1.42, line + 0.09);
    }
    solid(new THREE.CylinderGeometry(0.1, 0.1, 5.6, 8).rotateZ(Math.PI / 2), white, 0, 3, line);

    // Support each screen from the rear concourse, above the upper end rows.
    const screenZ = 119;
    for (const x of [-6, 6]) {
      solid(new THREE.BoxGeometry(0.56, 1, 0.65), ink, x, 30.85, end * screenZ);
    }
    solid(new THREE.BoxGeometry(12.6, 4.6, 0.9), ink, 0, 32.97, end * screenZ);
    screens.push(new THREE.PlaneGeometry(12, 4.2)
      .rotateY(end === 1 ? Math.PI : 0).translate(0, 32.97, end * (screenZ - 0.48)));

    // Open technical benches on the west sideline.
    const z = end * 14;
    solid(new THREE.BoxGeometry(0.15, 1.95, 9.6), ink, -43.2, 0.98, z);
    solid(new THREE.BoxGeometry(2.7, 0.17, 10.2), white, -42.1, 2.02, z);
    solid(new THREE.BoxGeometry(0.09, 0.18, 10.2), end < 0 ? ink : green, -40.74, 2.02, z);
    for (const dz of [-4.75, -1.55, 1.55, 4.75]) {
      solid(new THREE.BoxGeometry(0.1, 2, 0.1), '#8ca0a7', -41.1, 1, z + dz);
    }
    for (let i = -5; i <= 5; i++) {
      solid(new THREE.BoxGeometry(0.5, 0.95, 0.66), end < 0 ? '#35404c' : green, -42.45, 0.52, z + i * 0.85);
    }

    // Reverse the plane on the back of each rail so lettering reads both ways.
    solid(new THREE.BoxGeometry(0.36, 1.3, 130.6), ink, end * 39.6, 0.65, 0);
    solid(new THREE.BoxGeometry(79.4, 1.3, 0.36), ink, 0, 0.65, end * 65.6);
    for (const face of [-1, 1]) {
      const sidePanel = new THREE.PlaneGeometry(130, 1.19);
      const endPanel = new THREE.PlaneGeometry(79, 1.19);
      // A tile contains four messages. Keep their aspect ratio on the short ends.
      for (const panel of [sidePanel, endPanel]) {
        const uv = panel.attributes.uv;
        const repeat = panel === sidePanel ? 3 : 2;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * repeat + 0.125);
      }
      boards.push(sidePanel.rotateY(face * Math.PI / 2).translate(end * 39.6 + face * 0.2, 0.65, 0));
      boards.push(endPanel.rotateY(face < 0 ? Math.PI : 0).translate(0, 0.65, end * 65.6 + face * 0.2));
    }
  }
  return { frame: combine(frame), boards: combine(boards), screens: combine(screens) };
}

const KITS = {
  RSA: { shirt: '#08704c', shorts: '#fffdf1', trim: '#ffc42e', socks: '#07513a' },
  NZL: { shirt: '#171e26', shorts: '#10171e', trim: '#dae3e4', socks: '#151e24' },
  REF: { shirt: '#26cef6', shorts: '#17384c', trim: '#f7ffff', socks: '#20384b' },
};
const SKIN = ['#935438', '#c88965', '#69412d', '#ad6a47', '#e0a681', '#684331', '#c4865d'];
const HAIR = ['#231a19', '#281c15', '#141516', '#4b3429', '#734d36'];
const BOOTS = ['#171d22', '#fef5e0', '#ffbd39', '#17212d', '#171c23'];

// A soft contact patch below each boot stays visible in the canopy shade,
// including when a boot is smaller than a texel of the main shadow map.
function contactPatch() {
  const patch = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
  const colors = new Float32Array(patch.attributes.position.count * 4);
  colors[3] = 0.65;
  patch.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  return patch;
}

/** The first pose writes each kit colour once. Subsequent poses only touch matrices. */
export function createRugbyFigures(frame: RugbyFrame) {
  const count = frame.players.length;
  const jersey = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const links = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 0.79, 1, 7), jersey, count * 12);
  const rounds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 5), jersey, count * 15 + 1);
  const contacts = new THREE.InstancedMesh(contactPatch(), new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }), count * 2);
  const bodies = [links, rounds];
  const batches = [...bodies, contacts];
  for (const mesh of batches) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = mesh !== contacts;
    mesh.raycast = () => {};
    mesh.frustumCulled = false;
  }
  const piece = new THREE.Object3D();
  const root = new THREE.Matrix4();
  const world = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  const axis = new THREE.Vector3();
  const tint = new THREE.Color();
  let initialized = false;

  function append(mesh: THREE.InstancedMesh, color?: string) {
    piece.updateMatrix();
    mesh.setMatrixAt(mesh.count, world.multiplyMatrices(root, piece.matrix));
    if (!initialized && color) mesh.setColorAt(mesh.count, tint.set(color));
    mesh.count++;
  }

  function oval(color: string, x: number, y: number, z: number, rx: number, ry: number, rz: number, tilt = 0) {
    piece.position.set(x, y, z);
    piece.rotation.set(tilt, 0, 0);
    piece.scale.set(rx, ry, rz);
    append(rounds, color);
  }

  // A tapered tube between two joints, with the wider end at B.
  function link(color: string, ax: number, ay: number, az: number, bx: number, by: number, bz: number,
    radius: number, depth = radius) {
    axis.set(bx - ax, by - ay, bz - az);
    piece.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    piece.scale.set(radius, axis.length() + 0.045, depth);
    piece.quaternion.setFromUnitVectors(up, axis.normalize());
    append(links, color);
  }

  function update() {
    for (const batch of batches) batch.count = 0;
    for (let i = 0; i < frame.players.length; i++) {
      const p = frame.players[i];
      const { hip, shoulderY: sy, shoulderZ: sz, stride, role } = p;
      const kit = KITS[p.team];
      const skin = SKIN[i % SKIN.length];
      const wide = role === 'tackler' || role === 'ruck';
      const shoulder = wide ? 0.25 : 0.235;
      root.makeRotationY(p.yaw).setPosition(p.x, 0, p.z);

      link(kit.shirt, 0, hip, 0, 0, sy, sz, shoulder + 0.022, 0.16);
      oval(kit.shorts, 0, hip - 0.03, 0, 0.223, 0.144, 0.164);
      oval(kit.shirt, 0, sy - 0.038, sz, shoulder + 0.035, 0.109, 0.16, p.lean);
      link(skin, 0, sy, sz, 0, sy + 0.16, sz + 0.08, 0.098);
      oval(kit.trim, 0, sy + 0.05, sz + 0.025, 0.14, 0.049, 0.128, p.lean);
      oval(skin, 0, sy + 0.204, sz + 0.099, 0.12, 0.154, 0.138, 0.13);
      oval(HAIR[i % HAIR.length], 0, sy + 0.275, sz + 0.079, 0.124, 0.109, 0.135);

      for (let side = -1; side <= 1; side += 2) {
        const ax = side * shoulder;
        const ex = side * (shoulder + (wide ? 0.115 : 0.055));
        const ey = sy - 0.286;
        const ez = sz + (p.grip ? 0.045 : wide ? 0.116 : -0.11 - side * stride * 0.7);
        const hx = p.grip ? side * 0.114 : side * (wide ? 0.42 : 0.255);
        const hy = p.grip ? sy - HAND_DROP : ey + (wide ? -0.118 : 0.073 - side * stride * 0.38);
        const hz = p.grip ? sz + HAND_REACH : ez + 0.265;
        oval(kit.shirt, ax, sy - 0.04, sz, 0.11, 0.106, 0.119);
        link(kit.shirt, ex, ey + 0.07, ez, ax, sy, sz, 0.103);
        link(skin, hx, hy, hz, ex, ey, ez, 0.074);
        oval(skin, ex, ey, ez, 0.078, 0.092, 0.078);
        oval(skin, hx, hy, hz, 0.063, 0.061, 0.082);

        // Solve the knee in the sagittal plane so the foot can stay planted
        // as the runner leans forward or the tackler lowers his centre of mass.
        const fx = side * (wide ? 0.238 : 0.146);
        const fy = 0.07 + Math.max(0, side * p.lift);
        const fz = side * stride - (wide ? 0.1 : 0.045);
        const length = Math.hypot(hip - fy, fz);
        const bend = Math.sqrt(Math.max(0.002, 0.45 ** 2 - (length / 2) ** 2)) / length;
        const kx = (fx + side * 0.14) / 2;
        const ky = (hip + fy) / 2 + fz * bend;
        const kz = fz / 2 + (hip - fy) * bend;
        const thighY = (hip + ky) / 2;
        const thighZ = kz / 2;
        link(kit.shorts, kx, thighY, thighZ, side * 0.117, hip, 0, 0.126);
        link(skin, kx, ky - 0.025, kz, kx, thighY, thighZ, 0.11);
        link(kit.socks, fx, fy, fz, kx, ky - 0.059, kz, 0.08);
        oval(kit.trim, kx, ky - 0.064, kz, 0.086, 0.033, 0.086);
        oval(BOOTS[i % BOOTS.length], fx, fy, fz + 0.056, 0.082, 0.07, 0.158);
        piece.position.set(fx, 0.012, fz + 0.07);
        piece.rotation.set(0, 0, 0);
        piece.scale.set(0.29, 1, 0.46);
        append(contacts);
      }
    }
    root.identity();
    const { x, y, z } = frame.ball;
    oval('#fffef3', x, y, z, 0.106, 0.106, 0.174, 0.29);
    initialized = true;
    for (const batch of batches) batch.instanceMatrix.needsUpdate = true;
  }

  update();
  return {
    bodies,
    contacts,
    update,
    dispose() {
      for (const batch of batches) {
        batch.geometry.dispose();
        batch.dispose();
      }
      jersey.dispose();
      contacts.material.dispose();
    },
  };
}
