import { afterAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createPitchFixtures } from '@/lib/rugby-geometry';
import { advanceRoofOpacity, buildShellGeometry, roofBeamMatrix } from '@/components/canvas/StadiumShell';

describe('roof cutaway', () => {
  it.each(['explore', 'section'] as const)('clears the full span in %s after the short fade', stage => {
    let opacity = 0.94;
    for (let frame = 0; frame < 45; frame++) {
      const next = advanceRoofOpacity(opacity, stage, 1 / 60, false);
      expect(next).toBeLessThanOrEqual(opacity);
      opacity = next;
    }
    expect(opacity).toBe(0);
  });

  it('reverses an interrupted fade without a jump', () => {
    const opening = advanceRoofOpacity(0.94, 'explore', 1 / 60, false);
    expect(opening).toBeGreaterThan(0);
    expect(opening).toBeLessThan(0.94);
    const closing = advanceRoofOpacity(opening, 'landing', 1 / 60, false);
    expect(closing).toBeGreaterThan(opening);
    expect(closing).toBeLessThan(0.94);
  });

  it('respects reduced motion on entry to the bowl and return to a seat', () => {
    expect(advanceRoofOpacity(0.94, 'section', 0, true)).toBe(0);
    expect(advanceRoofOpacity(0, 'seated', 0, true)).toBeGreaterThan(0.9);
  });
});

describe('architectural clearances', () => {
  const shell = buildShellGeometry();
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  afterAll(() => {
    material.dispose();
    Object.values(shell).forEach(geometry => geometry.dispose());
  });

  function firstHit(geometry: THREE.BufferGeometry, start: THREE.Vector3, direction: THREE.Vector3) {
    const ray = new THREE.Raycaster(start, direction);
    return ray.intersectObject(new THREE.Mesh(geometry, material), false)[0];
  }

  it.each([
    [0, -1, 174, 210, 56],
    [1, 0, 154, 188, 62],
    [0, 1, 174, 206, 56],
    [-1, 0, 154, 184, 48],
  ])('opens the veil and connects the stairs at the (%i, %i) entrance', (dx, dz, top, base, width) => {
    const outside = new THREE.Vector3(dx * base, 9.4, dz * base);
    const inward = new THREE.Vector3(-dx, 0, -dz);
    expect(firstHit(shell.facadeOuter, outside, inward)?.distance).toBeUndefined();
    expect(firstHit(shell.concourseGlazing, outside, inward)?.distance).toBeDefined();

    const foot = new THREE.Vector3(dx * base, 1.65, dz * base);
    const sightline = new THREE.Vector3(dx * (top - 39), 13.8, dz * (top - 39)).sub(foot).normalize();
    const sign = firstHit(shell.gateSigns, foot, sightline);
    expect(sign?.distance).toBeGreaterThan(base - top);
    expect(sign?.face?.normal.dot(inward)).toBeCloseTo(-1);
    const fascia = firstHit(shell.arrivalPlaza, foot, sightline);
    expect(fascia?.distance).toBeGreaterThan(sign.distance);
    expect(fascia?.distance).toBeLessThan(sign.distance + 0.5);

    const down = new THREE.Vector3(0, -1, 0);
    const surfaceAt = (r: number) => firstHit(shell.arrivalPlaza, new THREE.Vector3(dx * r, 12, dz * r), down)?.point.y;
    expect(surfaceAt(top + 0.1)).toBeCloseTo(6.5, 2);
    expect(surfaceAt(base - 0.1)).toBeGreaterThan(0);
    expect(surfaceAt(base - 0.1)).toBeLessThan(0.21);
    const contact = firstHit(shell.contactShadows, foot, down);
    expect(contact?.point.y).toBeGreaterThan(0);
    expect(contact?.point.y).toBeLessThan(0.1);

    for (const side of [-1, 1]) {
      const offset = side * (width / 2 + 11);
      const garden = new THREE.Vector3(dx * (top - 15) + dz * offset, 20, dz * (top - 15) - dx * offset);
      expect(firstHit(shell.arrivalPlaza, garden, down)?.point.y).toBeGreaterThan(7);
      const shade = firstHit(shell.contactShadows, garden, down)?.point.y;
      expect(shade).toBeGreaterThan(6.5);
      expect(shade).toBeLessThan(6.6);
    }
  });

  it('clears both scoreboard housings below the actual roof surface and radial beams', () => {
    const fixtures = createPitchFixtures();
    const { position } = fixtures.frame.attributes;
    const down = new THREE.Vector3(0, -1, 0);
    for (const end of [-1, 1]) {
      const housing = new THREE.Box3();
      for (let i = 0; i < position.count; i++) {
        const point = new THREE.Vector3().fromBufferAttribute(position, i);
        if (end * point.z > 110) housing.expandByPoint(point);
      }
      const beam = shell.trussGeo.clone().applyMatrix4(roofBeamMatrix(end > 0 ? 18 : 54));
      const start = new THREE.Vector3(0, 50, end > 0 ? housing.min.z : housing.max.z);
      const surface = firstHit(shell.roofOuter, start, down);
      const underside = firstHit(beam, new THREE.Vector3(start.x, 25, start.z), down.clone().negate());
      expect(housing.max.y).toBeLessThan(surface.point.y - 0.5);
      expect(housing.max.y).toBeLessThan(underside.point.y - 0.1);
      beam.dispose();
    }
    Object.values(fixtures).forEach(geometry => geometry.dispose());
  });

  it('keeps the steel below the glass on both halves of the saddle', () => {
    const down = new THREE.Vector3(0, -1, 0);
    for (let beam = 0; beam < 72; beam++) {
      const matrix = roofBeamMatrix(beam);
      for (const z of [-0.4, 0, 0.39]) {
        const top = new THREE.Vector3(0, shell.trussGeo.parameters.height / 2, z).applyMatrix4(matrix);
        const start = new THREE.Vector3(top.x, 55, top.z);
        const roof = z > 0 ? shell.roofInnerGlass : shell.roofOuter;
        const glass = firstHit(roof, start, down);
        expect(glass?.point.y).toBeGreaterThan(top.y);
      }
    }
  });

  it('places the brighter top of the canvas on the outer crown and the lower shade over the doors', () => {
    const { position, uv } = shell.facadeOuter.attributes;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) > 47) expect(uv.getY(i)).toBeGreaterThan(0.9);
      if (position.getY(i) < 13) expect(uv.getY(i)).toBeLessThan(0.1);
    }
  });

  it('keeps both concrete slabs inside the flared fabric at every elevation', () => {
    for (const slab of [shell.midConcourse, shell.upperConcourse]) {
      const pos = slab.attributes.position;
      for (let i = 0; i < pos.count; i += 8) {
        const point = new THREE.Vector3(pos.getX(i), 0, pos.getZ(i));
        const origin = new THREE.Vector3(0, pos.getY(i), 0);
        const veil = firstHit(shell.facadeOuter, origin, point.clone().normalize());
        expect(veil?.distance).toBeGreaterThan(point.length());
      }
    }
  });

  it('places gallery columns immediately outside the glass and down to the podium', () => {
    const direction = new THREE.Vector3(104, 0, 123).normalize();
    for (const height of [6.55, 10.6]) {
      const start = new THREE.Vector3(0, height, 0);
      const glass = firstHit(shell.concourseGlazing, start, direction);
      const pier = firstHit(shell.galleryColumns, start, direction);
      expect(pier?.distance).toBeGreaterThan(glass.distance);
      expect(pier?.distance).toBeLessThan(glass.distance + 2);
    }
  });
});
