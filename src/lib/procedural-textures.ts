import * as THREE from 'three';

function hash2d(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Generates a high-resolution regulation rugby union pitch texture (78m x 130m apron).
 * Mapped onto a PlaneGeometry(78, 130) rotated -Math.PI/2 around X:
 * - canvas X corresponds to world X (-39..+39)
 * - canvas Y corresponds to world Z (-65..+65)
 */
export function createRugbyPitchTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const apronW = 78;
  const apronL = 130;
  const wx = (x: number) => ((x + apronW * 0.5) / apronW) * width;
  const wz = (z: number) => ((z + apronL * 0.5) / apronL) * height;

  // Keep the mowing direction legible without turning the field into a grid.
  ctx.fillStyle = '#396d3f';
  ctx.fillRect(0, 0, width, height);

  // Mowed alternating grass stripes inside pitch + in-goals (-34..+34, -60..+60)
  const stripeCount = 24;
  const stripeZStep = 120 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const z0 = -60 + i * stripeZStep;
    const z1 = z0 + stripeZStep;
    ctx.fillStyle = i % 2 === 0 ? '#477e43' : '#4d8647';
    ctx.fillRect(wx(-34), wz(z0), wx(34) - wx(-34), wz(z1) - wz(z0) + 1);
  }

  // Subtle cross-mow checker sheen
  for (let j = 0; j < 10; j++) {
    const x0 = -34 + j * (68 / 10);
    ctx.fillStyle = j % 2 === 0 ? 'rgba(255,255,225,0.012)' : 'rgba(0,34,10,0.012)';
    ctx.fillRect(wx(x0), wz(-60), wx(x0 + 68 / 10) - wx(x0), wz(60) - wz(-60));
  }

  // Subtle midfield turf wear for realism
  const wear = ctx.createRadialGradient(wx(0), wz(0), 20, wx(0), wz(0), 340);
  wear.addColorStop(0, 'rgba(130, 118, 72, 0.08)');
  wear.addColorStop(1, 'rgba(130, 118, 72, 0)');
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, width, height);

  // Two scales of mottling survive mip filtering from the upper rows.
  const grain = document.createElement('canvas');
  grain.width = 256;
  grain.height = 512;
  const noise = grain.getContext('2d')!;
  const pixels = noise.createImageData(grain.width, grain.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const level = hash2d(i + 37) * 235;
    pixels.data[i] = level;
    pixels.data[i + 1] = level + 22;
    pixels.data[i + 2] = level * 0.64;
    pixels.data[i + 3] = 255;
  }
  noise.putImageData(pixels, 0, 0);
  ctx.save();
  ctx.globalAlpha = 0.047;
  ctx.drawImage(grain, 0, 0, width, height);
  ctx.globalAlpha = 0.031;
  ctx.drawImage(grain, 0, 0, 38, 76, 0, 0, width, height);
  ctx.restore();

  // Subtle in-goal Springbok green bands (clean, no trademarks)
  ctx.fillStyle = 'rgba(11, 79, 58, 0.24)';
  ctx.fillRect(wx(-34), wz(-60), wx(34) - wx(-34), wz(-50) - wz(-60));
  ctx.fillRect(wx(-34), wz(50), wx(34) - wx(-34), wz(60) - wz(50));

  const drawLine = (x1: number, z1: number, x2: number, z2: number, lineWidth = 3) => {
    ctx.strokeStyle = 'rgba(247, 249, 232, 0.93)';
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(wx(x1), wz(z1));
    ctx.lineTo(wx(x2), wz(z2));
    ctx.stroke();
  };

  for (const x of [-34, 34]) drawLine(x, -60, x, 60, 3.6);
  for (const z of [-60, -50, -28, 0, 28, 50, 60]) drawLine(-34, z, 34, z, 4);

  // Five-metre dashes aligned at the intersections, in world coordinates.
  for (const z of [-45, -10, 10, 45]) {
    for (const x of [-29, -19, -5.3, 5.3, 19, 29]) drawLine(x - 2.5, z, x + 2.5, z);
  }
  for (const x of [-29, -19, 19, 29]) {
    for (const z of [-42.5, -28, -10, 0, 10, 28, 42.5]) drawLine(x, z - 2.5, x, z + 2.5);
  }
  drawLine(0, -0.5, 0, 0.5, 4);

  ctx.fillStyle = 'rgba(255,255,238,0.33)';
  ctx.font = '800 42px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const x of [-24, 24]) {
    for (const z of [-25, 25]) {
      ctx.save();
      ctx.translate(wx(x), wz(z));
      ctx.rotate(x > 0 ? -Math.PI / 2 : Math.PI / 2);
      ctx.fillText('22', 0, 0);
      ctx.restore();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates Cape Town Stadium's signature 14-band pleated silver-white PTFE fiberglass membrane veil.
 */
export function createFacadeMembraneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const width = canvas.width = 1024;
  const height = canvas.height = 14 * 48;
  const ctx = canvas.getContext('2d')!;

  // Canvas top is the saddle rim. Translucent fabric darkens towards the concourse.
  const fabric = ctx.createLinearGradient(0, 0, 0, height);
  fabric.addColorStop(0, '#edf3f5');
  fabric.addColorStop(0.08, '#fffffb');
  fabric.addColorStop(0.4, '#f3f8fe');
  fabric.addColorStop(0.72, '#dce9f2');
  fabric.addColorStop(0.92, '#bccfd9');
  fabric.addColorStop(1, '#839ca8');
  ctx.fillStyle = fabric;
  ctx.fillRect(0, 0, width, height);

  // The ribs sit behind the cloth. Their shadows diffuse across each bay.
  for (let i = 0; i <= 12; i++) {
    const x = width * i / 12;
    const rib = ctx.createLinearGradient(x - 26, 0, x + 26, 0);
    rib.addColorStop(0, 'rgba(87,109,122,0)');
    rib.addColorStop(0.44, 'rgba(87,109,122,0.075)');
    rib.addColorStop(0.5, 'rgba(82,99,111,0.14)');
    rib.addColorStop(0.63, 'rgba(255,254,244,0.14)');
    rib.addColorStop(1, 'rgba(255,254,244,0)');
    ctx.fillStyle = rib;
    ctx.fillRect(x - 26, 0, 52, height);
  }

  const band = height / 14;
  for (let i = 0; i < 14; i++) {
    const y = i * band;
    const roll = ctx.createLinearGradient(0, y, 0, y + band);
    roll.addColorStop(0, 'rgba(255,255,252,0.54)');
    roll.addColorStop(0.21, 'rgba(255,255,252,0.18)');
    roll.addColorStop(0.52, 'rgba(240,248,255,0.02)');
    roll.addColorStop(0.87, 'rgba(82,107,126,0.065)');
    roll.addColorStop(0.98, 'rgba(60,89,107,0.25)');
    roll.addColorStop(1, 'rgba(60,89,107,0.18)');
    ctx.fillStyle = roll;
    ctx.fillRect(0, y, width, band);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(6, 1);
  texture.anisotropy = 8;
  return texture;
}

/** A continuous profile across the rolled joints avoids hard vertical creases. */
export function createFacadeBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 14 * 32;
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < canvas.height; y += 32) {
    const fold = ctx.createLinearGradient(0, y, 0, y + 32);
    fold.addColorStop(0, '#686868');
    fold.addColorStop(0.16, '#a7a7a7');
    fold.addColorStop(0.42, '#cecece');
    fold.addColorStop(0.78, '#999999');
    fold.addColorStop(0.94, '#555555');
    fold.addColorStop(1, '#686868');
    ctx.fillStyle = fold;
    ctx.fillRect(0, y, canvas.width, 32);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(6, 1);
  texture.anisotropy = 4;
  return texture;
}

/** Fritted roof glass, with twelve radial bays repeated six times around the saddle. */
export function createRoofOuterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const width = canvas.width = 1536;
  const height = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const glass = ctx.createLinearGradient(0, 0, 0, height);
  glass.addColorStop(0, '#aec3cf');
  glass.addColorStop(0.06, '#cfdfe8');
  glass.addColorStop(0.34, '#e4edf2');
  glass.addColorStop(0.76, '#f5f7f5');
  glass.addColorStop(0.96, '#edf2f3');
  glass.addColorStop(1, '#bccfd6');
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, width, height);

  const bay = width / 12;
  for (let i = 0; i < 12; i++) {
    const x = i * bay;
    ctx.fillStyle = i % 2 ? 'rgba(106,141,167,0.095)' : 'rgba(255,250,239,0.12)';
    ctx.fillRect(x, 0, bay, height);
    ctx.fillStyle = 'rgba(70,104,122,0.22)';
    ctx.fillRect(x + bay / 2 - 1, 0, 2, height);
  }

  // A wide, feathered shadow keeps the seams legible at oblique angles without moiré.
  for (let i = 0; i <= 12; i++) {
    const x = i * bay;
    const seam = ctx.createLinearGradient(x - 13, 0, x + 15, 0);
    seam.addColorStop(0, 'rgba(80,108,126,0)');
    seam.addColorStop(0.36, 'rgba(80,108,126,0.18)');
    seam.addColorStop(0.49, 'rgba(57,82,102,0.56)');
    seam.addColorStop(0.56, 'rgba(70,98,117,0.48)');
    seam.addColorStop(0.66, 'rgba(255,255,255,0.7)');
    seam.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = seam;
    ctx.fillRect(x - 13, 0, 28, height);
  }
  for (let row = 1; row < 9; row++) {
    const y = row * height / 9;
    ctx.fillStyle = 'rgba(68,97,115,0.22)';
    ctx.fillRect(0, y, width, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillRect(0, y + 2, width, 1.3);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(6, 1);
  texture.anisotropy = 8;
  return texture;
}

/** A single world-aligned paving plan, in metres, matching the chamfered stone deck. */
export function createPodiumPlazaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(canvas.width / 320, canvas.height / 360);
  ctx.translate(160, 180);
  ctx.fillStyle = '#b5b0a6';
  ctx.fillRect(-160, -180, 320, 360);
  for (let row = -120; row < 120; row++) {
    for (let col = -54; col <= 54; col++) {
      const tone = 205 + Math.floor(hash2d(row * 223 + col + 33108) * 11);
      ctx.fillStyle = `rgb(${tone},${tone - 4},${tone - 12})`;
      ctx.fillRect(col * 3 + (row % 2) * 1.5, row * 1.5, 2.95, 1.45);
    }
  }
  ctx.fillStyle = 'rgba(81,86,84,0.38)';
  for (let i = -15; i <= 15; i++) {
    ctx.fillRect(i * 12 - 0.1, -180, 0.2, 360);
    ctx.fillRect(-160, i * 12 - 0.1, 320, 0.2);
  }

  // A pair of curved stone inlays ties together the four ceremonial approaches.
  function perimeter(offset: number) {
    ctx.beginPath();
    for (let i = 0; i <= 240; i++) {
      const theta = i * Math.PI / 120;
      const c = Math.cos(theta), s = Math.sin(theta);
      ctx.lineTo((104 + offset) * Math.sign(c) * Math.abs(c) ** (2 / 2.32),
        (123 + offset) * Math.sign(s) * Math.abs(s) ** (2 / 2.32));
    }
    ctx.closePath();
  }
  for (const radius of [14, 22]) {
    perimeter(radius);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = 'rgba(82,105,107,0.48)';
    ctx.stroke();
    perimeter(radius + 1.2);
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = 'rgba(251,245,221,0.85)';
    ctx.stroke();
  }
  for (const [angle, edge, width] of [[0, 174, 56], [Math.PI / 2, 154, 62],
    [Math.PI, 174, 56], [-Math.PI / 2, 154, 48]]) {
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(249,244,230,0.35)';
    ctx.fillRect(-width / 2, edge - 52, width, 52);
    for (const side of [-1, 1]) {
      for (const u of [width / 2, width / 3, width / 6]) {
        const band = u === width / 2 ? 1.9 : 0.48;
        ctx.fillStyle = 'rgba(72,101,101,0.55)';
        ctx.fillRect(side * u - band / 2, edge - 52, band, 52);
      }
    }
    ctx.restore();
  }

  // Contact occlusion under the spreading vessel, independent of the moving camera.
  perimeter(-1);
  for (const [width, opacity] of [[29, 0.045], [22, 0.06], [16, 0.08], [11, 0.12], [7, 0.16], [4, 0.24], [2, 0.36]]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = `rgba(19,37,46,${opacity})`;
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * Generates repeating architectural window & slab bands for instanced Cape Town context buildings.
 */
export function createBuildingFacadeTexture(): THREE.CanvasTexture {
  const width = 768;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Flat roofs share a parapet, a setback and small service enclosures.
  ctx.fillStyle = '#e4e2db';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#c2c2bb';
  ctx.fillRect(38, 9, width - 76, 52);
  ctx.fillStyle = '#a7aba9';
  ctx.fillRect(106, 24, 178, 24);
  ctx.fillStyle = '#d6d8d3';
  ctx.fillRect(94, 21, 174, 23);

  // Atlas columns correspond to houses, terraces and coastal apartments.
  const top = Math.round(height * 0.15);
  const plaster = ctx.createLinearGradient(0, top, 0, height);
  plaster.addColorStop(0, '#d1d0c9');
  plaster.addColorStop(0.07, '#faf9f5');
  plaster.addColorStop(0.78, '#edece7');
  plaster.addColorStop(1, '#b6b9b4');
  ctx.fillStyle = plaster;
  ctx.fillRect(0, top, width, height - top);
  [2, 4, 8].forEach((floors, panel) => {
    const left = panel * 256;
    const cols = 4 + panel;
    const cw = 230 / cols;
    const fh = (height - top) / floors;
    for (let row = 0; row < floors; row++) {
      const y = top + row * fh;
      if (panel === 2 || (panel === 1 && row === 3)) {
        ctx.fillStyle = '#d2d2cc';
        ctx.fillRect(left + 8, y, 240, fh * 0.15);
        ctx.fillStyle = '#f7f7f2';
        ctx.fillRect(left + 8, y + fh * 0.82, 240, fh * 0.18);
      }
      for (let col = 0; col < cols; col++) {
        const shade = hash2d(row * 31 + col * 5 + panel * 7);
        const x = left + 13 + col * cw;
        const inset = panel === 2 ? 1 : 6;
        const door = row === floors - 1 && col === 1;
        if (panel === 0 && row === 0 && col === 1) continue;
        ctx.fillStyle = shade > 0.58 ? '#bfcdd2' : shade > 0.24 ? '#94acb7' : '#839ba8';
        ctx.fillRect(x + inset, y + fh * 0.26, cw - inset * 2, fh * (door ? 0.74 : 0.48));
        ctx.fillStyle = 'rgba(231,241,244,0.32)';
        ctx.fillRect(x + inset, y + fh * 0.3, (cw - inset * 2) * 0.45, fh * 0.39);
        if (panel === 2) {
          ctx.fillStyle = 'rgba(234,235,226,0.72)';
          ctx.fillRect(x, y + fh * 0.67, cw, fh * 0.12);
        }
      }
    }
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates perimeter LED hoarding texture for the Test match touchlines (no third-party trademarks).
 */
export function createTouchlineHoardingTexture(): THREE.CanvasTexture {
  const width = 2048;
  const height = 64;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const panels = [
    { bg: '#075841', fg: '#fffdfa', accent: '#f2bd49', label: 'CAPE TOWN' },
    { bg: '#edb53c', fg: '#133d34', accent: '#fff7db', label: 'TEST RUGBY' },
    { bg: '#162c31', fg: '#fafaf1', accent: '#edb53c', label: 'RSA   v   NZL' },
    { bg: '#e4efe6', fg: '#09523e', accent: '#318166', label: 'GREEN POINT' },
  ];

  const pw = width / panels.length;
  panels.forEach((p, i) => {
    const x = i * pw;
    ctx.fillStyle = p.bg;
    ctx.fillRect(x, 0, pw, height);

    ctx.fillStyle = p.accent;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(x + (side === 1 ? 0 : pw), 0);
      ctx.scale(side, 1);
      ctx.transform(1, 0, -0.42, 1, 28, 0);
      ctx.fillRect(0, 0, 16, height);
      ctx.fillRect(22, 0, 7, height);
      ctx.restore();
    }

    ctx.fillStyle = p.fg;
    ctx.font = 'italic 900 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.label, x + pw * 0.5, height * 0.53, pw - 132);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Signed coast check shared between precinct height relief and cartographic texture.
 * World coords: +X = East, -X = West, -Z = North (Table Bay), +Z = South (Table Mountain).
 * Returns the approximate shoreline Z coordinate for any X in [-1600..+1600].
 * Values with z < shorelineZ(x) lie in the ocean or V&A harbour basins.
 */
export function coastlineZAtX(x: number): number {
  // Continuous arcs around Three Anchor Bay, Mouille Point and Granger Bay.
  // The same profile drives the mesh, promenade, shallow water and surf.
  const step = THREE.MathUtils.smoothstep;
  return (
    -336 +
    314 * (1 - step(x, -1880, -780)) +
    20 * step(x, -470, 140) +
    69 * step(x, 138, 304) -
    32 * step(x, 304, 458) +
    116 * step(x, 458, 865) +
    44 * step(x, 1010, 1360) +
    180 * step(x, 1360, 2080) +
    3.8 * Math.sin(x * 0.023) +
    1.3 * Math.cos(x * 0.052)
  );
}

/**
 * Generates a high-detail 2048x2048 Google-Earth-inspired aerial texture of the Green Point precinct
 * mapped onto a 3200m x 3200m plane centered at (0, 0) covering X/Z in [-1600..+1600].
 */
export function createGreenPointGroundTexture(layout: import('./green-point').GreenPointLayout): THREE.CanvasTexture {
  const size = 2048;
  const worldSpan = 3200;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const wx = (x: number) => ((x + worldSpan * 0.5) / worldSpan) * size;
  const wz = (z: number) => ((z + worldSpan * 0.5) / worldSpan) * size;
  const ws = (m: number) => (m / worldSpan) * size;

  // Base warm coastal urban plain
  ctx.fillStyle = '#a5a796';
  ctx.fillRect(0, 0, size, size);

  // Southern hillside fynbos & suburban base gradient (z > 280)
  const hillGrad = ctx.createLinearGradient(0, wz(260), 0, wz(1600));
  hillGrad.addColorStop(0, '#8d9488');
  hillGrad.addColorStop(0.28, '#809071');
  hillGrad.addColorStop(0.7, '#586d4c');
  hillGrad.addColorStop(1, '#495c40');
  ctx.fillStyle = hillGrad;
  ctx.fillRect(0, wz(260), size, size - wz(260));

  // Green Point Urban Park & Golf Course green belt (W/NW/SW of stadium)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(wx(-1160), wz(-230));
  ctx.quadraticCurveTo(wx(-640), wz(-300), wx(120), wz(-288));
  ctx.lineTo(wx(145), wz(-210));
  ctx.lineTo(wx(-150), wz(-190));
  ctx.lineTo(wx(-155), wz(210));
  ctx.lineTo(wx(-340), wz(242));
  ctx.quadraticCurveTo(wx(-860), wz(242), wx(-1180), wz(170));
  ctx.closePath();
  ctx.fillStyle = '#799357';
  ctx.fill();
  ctx.restore();

  // Metropolitan Golf Club fairways (wrapping West/NW between park & Beach Rd)
  const fairways: Array<{ x1: number; z1: number; cx: number; cz: number; x2: number; z2: number; w: number }> = [
    { x1: -230, z1: -225, cx: -355, cz: -200, x2: -460, z2: -235, w: 36 },
    { x1: -495, z1: -235, cx: -610, cz: -175, x2: -740, z2: -215, w: 34 },
    { x1: -245, z1: -165, cx: -375, cz: -125, x2: -510, z2: -155, w: 38 },
    { x1: -525, z1: -135, cx: -660, cz: -85, x2: -810, z2: -140, w: 40 },
    { x1: -275, z1: -95, cx: -435, cz: -55, x2: -620, z2: -75, w: 34 },
    { x1: -660, z1: -45, cx: -785, cz: -15, x2: -905, z2: -65, w: 34 },
    { x1: -440, z1: -18, cx: -565, cz: 35, x2: -700, z2: 12, w: 32 },
  ];
  ctx.lineCap = 'round';
  fairways.forEach((f, idx) => {
    ctx.strokeStyle = idx % 2 === 0 ? '#689455' : '#679254';
    ctx.lineWidth = ws(f.w);
    ctx.beginPath();
    ctx.moveTo(wx(f.x1), wz(f.z1));
    ctx.quadraticCurveTo(wx(f.cx), wz(f.cz), wx(f.x2), wz(f.z2));
    ctx.stroke();

    // Putting green bright oval
    ctx.fillStyle = '#93ac67';
    ctx.beginPath();
    ctx.ellipse(wx(f.x2), wz(f.z2), ws(16), ws(11), idx * 0.4, 0, Math.PI * 2);
    ctx.fill();

    // Sand bunker flanking green
    ctx.fillStyle = '#d2c6a9';
    ctx.beginPath();
    ctx.ellipse(wx(f.x2 + 12), wz(f.z2 + 9), ws(7), ws(4.2), idx * 0.6, 0, Math.PI * 2);
    ctx.fill();
  });

  // Green Point Biodiversity Garden darker lush beds & softer organic sandstone paths (no harsh straight X)
  ctx.strokeStyle = 'rgba(204, 194, 174, 0.85)';
  ctx.lineWidth = ws(4.2);
  const parkPaths: Array<[number, number, number, number, number, number]> = [
    [-205, 10, -355, -18, -565, 22],
    [-565, 22, -735, 64, -915, 38],
    [-315, 92, -495, 128, -765, 104],
    [-220, -48, -325, 25, -395, 92],
    [-645, -12, -715, 42, -795, 108],
  ];
  parkPaths.forEach(([x1, z1, cx, cz, x2, z2]) => {
    ctx.beginPath();
    ctx.moveTo(wx(x1), wz(z1));
    ctx.quadraticCurveTo(wx(cx), wz(cz), wx(x2), wz(z2));
    ctx.stroke();
  });

  // Subtle dappled tree-shadow & garden pools in park & golf roughs
  for (let i = 0; i < 42; i++) {
    const px = -980 + hash2d(i * 19.3 + 4.1) * 760;
    const pz = -230 + hash2d(i * 31.7 + 2.3) * 420;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 68, 36, 0.16)' : 'rgba(62, 92, 50, 0.14)';
    ctx.beginPath();
    ctx.ellipse(wx(px), wz(pz), ws(24 + (i % 5) * 8), ws(16 + (i % 4) * 7), i * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Biodiversity circular lawn garden
  ctx.fillStyle = '#759f61';
  ctx.beginPath();
  ctx.arc(wx(-640), wz(78), ws(52), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216, 206, 186, 0.85)';
  ctx.lineWidth = ws(3.8);
  ctx.stroke();

  // Wetland lake bed & soft reedy shoreline border (matches exact Shape in CapeTownBackdrop)
  ctx.fillStyle = '#4e754d';
  ctx.beginPath();
  ctx.moveTo(wx(-345), wz(26));
  ctx.bezierCurveTo(wx(-445), wz(-22), wx(-540), wz(45), wx(-640), wz(18));
  ctx.bezierCurveTo(wx(-740), wz(-10), wx(-830), wz(36), wx(-875), wz(78));
  ctx.bezierCurveTo(wx(-820), wz(108), wx(-700), wz(75), wx(-600), wz(62));
  ctx.bezierCurveTo(wx(-495), wz(88), wx(-395), wz(66), wx(-345), wz(26));
  ctx.lineWidth = ws(24);
  ctx.strokeStyle = '#50724c';
  ctx.stroke();
  ctx.fillStyle = '#2b5863';
  ctx.fill();

  // Green Point Athletics Stadium — terracotta 400m oval track SW of Cape Town Stadium
  ctx.save();
  ctx.translate(wx(-278), wz(156));
  ctx.rotate(-0.44);
  ctx.fillStyle = '#a4a8a3';
  ctx.beginPath();
  ctx.ellipse(0, 0, ws(64), ws(96), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#aa6752';
  ctx.beginPath();
  ctx.ellipse(0, 0, ws(48), ws(80), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,245,235,0.65)';
  ctx.lineWidth = 1.6;
  for (const frac of [0.92, 0.84, 0.76]) {
    ctx.beginPath();
    ctx.ellipse(0, 0, ws(48 * frac), ws(80 * frac), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#6a904d';
  ctx.beginPath();
  ctx.ellipse(0, 0, ws(34), ws(64), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Adjacent cricket oval & practice fields + tennis courts
  ctx.fillStyle = '#698f54';
  ctx.beginPath();
  ctx.ellipse(wx(-485), wz(142), ws(52), ws(42), 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d3c9b2';
  ctx.fillRect(wx(-488), wz(130), ws(6), ws(24));

  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#945f4f' : '#3d6f5d';
      ctx.fillRect(wx(-810 + c * 24), wz(128 + r * 36), ws(20), ws(30));
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1;
      ctx.strokeRect(wx(-808 + c * 24), wz(131 + r * 36), ws(16), ws(24));
    }
  }

  // Darker garden courts behind rows of plaster facades. The gaps are streets.
  for (const block of layout.blocks) {
    const { x, z, w, d, lawn } = block;
    const variation = hash2d(x * 23 - z);
    ctx.fillStyle = '#adafa4';
    ctx.fillRect(wx(x - 2), wz(z - 2), ws(w + 4), ws(d + 4));
    ctx.fillStyle = lawn ? '#718553' : variation < 0.34 ? '#9b9d8c' : '#a59f91';
    ctx.fillRect(wx(x), wz(z), ws(w), ws(d));
    ctx.fillStyle = variation < 0.78 ? '#728458' : '#868b68';
    ctx.fillRect(wx(x + 6), wz(z + 21), ws(w - 12), ws(18));
  }

  // Stone paving around the podium, with a finer grid on each gate approach.
  ctx.fillStyle = '#aaa497';
  ctx.fillRect(wx(-189), wz(-218), ws(397), ws(448));
  ctx.fillStyle = '#b8b09d';
  ctx.fillRect(wx(-34), wz(-277), ws(68), ws(521));
  ctx.fillRect(wx(-209), wz(-39), ws(436), ws(78));
  for (let x = -193; x < 208; x += 6) {
    for (let z = -222; z < 226; z += 6) {
      if (Math.abs(x) < 134 && Math.abs(z) < 153) continue;
      ctx.fillStyle = hash2d(x * 5.3 + z) < 0.49 ? 'rgba(72,63,47,0.06)' : 'rgba(241,230,196,0.08)';
      ctx.fillRect(wx(x), wz(z), ws(5.6), ws(5.6));
    }
  }

  // Granger Bay gardens and planted paths from the concourse to the marina.
  ctx.fillStyle = '#a8a99e';
  ctx.fillRect(wx(208), wz(-263), ws(1040), ws(494));
  ctx.fillStyle = '#82965e';
  ctx.beginPath();
  ctx.moveTo(wx(222), wz(-52));
  ctx.lineTo(wx(216), wz(-204));
  ctx.quadraticCurveTo(wx(316), wz(-235), wx(423), wz(-197));
  ctx.lineTo(wx(417), wz(-91));
  ctx.quadraticCurveTo(wx(278), wz(-111), wx(222), wz(-52));
  ctx.fill();
  ctx.lineWidth = ws(4);
  ctx.strokeStyle = '#c0bba1';
  ctx.beginPath();
  ctx.moveTo(wx(209), wz(-55));
  ctx.bezierCurveTo(wx(234), wz(-179), wx(424), wz(-84), wx(411), wz(-210));
  ctx.stroke();

  const plot = (x: number, z: number, w: number, d: number, shade: string) => {
    ctx.beginPath();
    ctx.roundRect(wx(x), wz(z), ws(w), ws(d), ws(3));
    ctx.fillStyle = shade;
    ctx.fill();
  };
  for (const sign of [-1, 1]) {
    for (const offset of [-153, -97, 45, 101]) {
      plot(sign * 168 - 5, offset, 10, 48, '#788653');
      plot(offset, sign * 190 - 6, 46, 12, '#788d5a');
    }
  }
  // Follow the actual footprint rather than painting a square border.
  ctx.beginPath();
  ctx.moveTo(wx(-110), wz(-176));
  for (const [x, z] of [[110, -176], [156, -130], [156, 130], [110, 176], [-110, 176], [-156, 130], [-156, -130]]) {
    ctx.lineTo(wx(x), wz(z));
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(49,56,49,0.16)';
  ctx.lineWidth = ws(11);
  ctx.stroke();
  ctx.lineWidth = ws(5);
  ctx.stroke();

  const drawRoad = (points: Array<[number, number]>, width: number, color: string, lanes = false) => {
    ctx.save();
    ctx.beginPath();
    points.forEach(([x, z], index) => {
      if (index === 0) ctx.moveTo(wx(x), wz(z));
      else ctx.lineTo(wx(x), wz(z));
    });
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#b3b3a4';
    ctx.lineWidth = ws(width + 4);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = ws(width);
    ctx.stroke();
    if (lanes) {
      ctx.strokeStyle = 'rgba(239,235,217,0.55)';
      ctx.lineWidth = ws(0.8);
      ctx.setLineDash([ws(4), ws(5)]);
      ctx.stroke();
    }
    ctx.restore();
  };

  const promenade: Array<[number, number]> = [];
  const beachRoad: Array<[number, number]> = [];
  for (let x = -1490; x <= 149; x += 14) {
    const coast = coastlineZAtX(x);
    promenade.push([x, coast + 12]);
    beachRoad.push([x, coast + 38]);
  }
  drawRoad(promenade, 11, '#cec9b7');
  drawRoad([...beachRoad, [200, -210], [410, -215], [572, -148]], 14, '#7e8586', true);

  const boulevard: Array<[number, number]> = [[-1250, 222], [-550, 245], [180, 258], [780, 250], [1350, 225]];
  drawRoad(boulevard, 23, '#777e81', true);
  drawRoad(boulevard, 2, '#788955');
  drawRoad([[-1050, 327], [-320, 332], [420, 330], [1220, 326]], 12, '#858c8c', true);
  drawRoad([[199, -214], [205, -40], [216, 195], [226, 333]], 14, '#7a8283', true);
  drawRoad([[216, 195], [410, 120], [620, 40], [687, 17]], 14, '#7e8483', true);
  drawRoad([[-214, -280], [-202, -60], [-196, 165], [-145, 246]], 11, '#7c8281', true);
  drawRoad([[-185, 187], [-40, 221], [145, 221], [216, 195]], 10, '#828884', true);
  drawRoad([[186, 40], [198, 122], [216, 195], [395, 250], [620, 332]], 10, '#ac9180');

  // A landscaped traffic circle and small crossings around each gate.
  ctx.beginPath();
  ctx.arc(wx(216), wz(195), ws(25), 0, Math.PI * 2);
  ctx.fillStyle = '#778182';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(wx(216), wz(195), ws(14), 0, Math.PI * 2);
  ctx.lineWidth = ws(3);
  ctx.strokeStyle = '#c7bca2';
  ctx.stroke();
  ctx.fillStyle = '#788c56';
  ctx.fill();
  ctx.fillStyle = 'rgba(246,241,216,0.64)';
  for (const sign of [-1, 1]) {
    for (let i = -5; i <= 5; i++) {
      ctx.fillRect(wx(sign === -1 ? -201 : 201), wz(i * 2.2), ws(10), ws(1.1));
      ctx.fillRect(wx(i * 2.2), wz(sign === -1 ? -282 : 217), ws(1.1), ws(9));
    }
  }

  // Soft ground shadows on the side opposite the northwest sun. Distant city
  // blocks are outside the real-time shadow camera, so shade them here once.
  for (const b of [...layout.mouilleBuildings, ...layout.waterfrontBuildings, ...layout.hillsideBuildings]) {
    ctx.save();
    ctx.translate(wx(b.x), wz(b.z));
    ctx.rotate(-b.rotY);
    ctx.fillStyle = 'rgba(84,80,69,0.14)';
    ctx.fillRect(ws(-b.w / 2 - 3), ws(-b.d / 2 - 3), ws(b.w + 6), ws(b.d + 6));
    ctx.fillStyle = 'rgba(32,47,55,0.26)';
    ctx.fillRect(ws(-b.w / 2 + b.h * 0.47), ws(-b.d / 2 + b.h * 0.43), ws(b.w), ws(b.d));
    ctx.restore();
  }
  for (const t of layout.treePositions.roundTrees) {
    const w = t.width * t.scale;
    const rise = t.scale * t.height;
    ctx.beginPath();
    ctx.ellipse(wx(t.x), wz(t.z), ws(w * 5), ws(w * 4), 0.72, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(41,66,42,0.21)';
    ctx.fill();
    if (Math.abs(t.x) > 245 || Math.abs(t.z) > 245) {
      ctx.beginPath();
      ctx.ellipse(wx(t.x + 4 * rise), wz(t.z + 3.6 * rise), ws(w * 4.8), ws(w * 3.7), 0.74, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(31,51,50,0.32)';
      ctx.fill();
    }
  }

  // Exposed tidal ledge. Offshore foam is drawn by the water, not under it.
  for (let x = -1500; x < 153; x += 2.7) {
    const radius = 2.4 + hash2d(x) * 4.1;
    ctx.fillStyle = hash2d(x * 7.7) > 0.5 ? '#787971' : '#676c65';
    ctx.beginPath();
    ctx.ellipse(wx(x), wz(coastlineZAtX(x) + 1), ws(radius), ws(radius * 0.81), x, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 18000; i++) {
    const px = wx(-1250 + hash2d(i * 3.17 + 1.2) * 2510);
    const pz = wz(-317 + hash2d(i * 5.43 + 9.7) * 1190);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.048)' : 'rgba(32,53,42,0.066)';
    ctx.fillRect(px, pz, 1 + (i % 4), 1 + ((i + 1) % 3));
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Draws the live Springboks vs All Blacks LED scoreboard frame.
 */
export function drawScoreboardCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clockText: string
): void {
  ctx.fillStyle = '#101d22';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#046046';
  ctx.fillRect(0, 0, width * 0.326, height);
  ctx.fillStyle = '#242c35';
  ctx.fillRect(width * 0.674, 0, width * 0.326, height);
  ctx.fillStyle = '#efb640';
  ctx.fillRect(0, 0, width, 6);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 46px system-ui, sans-serif';
  ctx.fillStyle = '#ffce57';
  ctx.fillText('RSA', width * 0.163, height * 0.24);
  ctx.fillStyle = '#eaf0f4';
  ctx.fillText('NZL', width * 0.837, height * 0.24);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 101px system-ui, sans-serif';
  ctx.fillText('24', width * 0.163, height * 0.676);
  ctx.fillText('19', width * 0.837, height * 0.676);
  ctx.font = '700 49px monospace';
  ctx.fillText(clockText, width * 0.5, height * 0.533);
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillStyle = '#f9c952';
  ctx.fillText('2ND HALF', width * 0.5, height * 0.226);
  ctx.fillStyle = '#a8cdc0';
  ctx.fillText('CAPE TOWN', width * 0.5, height * 0.811);
}

export function createScoreboardTexture(clockText = '64:12'): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  drawScoreboardCanvas(ctx, canvas.width, canvas.height, clockText);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return { canvas, ctx, texture };
}
