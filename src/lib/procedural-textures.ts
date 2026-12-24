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

  // Base apron turf (richer stadium perimeter green)
  ctx.fillStyle = '#2d6339';
  ctx.fillRect(0, 0, width, height);

  // Mowed alternating grass stripes inside pitch + in-goals (-34..+34, -60..+60)
  const stripeCount = 24;
  const stripeZStep = 120 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const z0 = -60 + i * stripeZStep;
    const z1 = z0 + stripeZStep;
    ctx.fillStyle = i % 2 === 0 ? '#3a7f46' : '#468f50';
    ctx.fillRect(wx(-34), wz(z0), wx(34) - wx(-34), wz(z1) - wz(z0) + 1);
  }

  // Subtle cross-mow checker sheen
  for (let j = 0; j < 10; j++) {
    const x0 = -34 + j * (68 / 10);
    ctx.fillStyle = j % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.024)';
    ctx.fillRect(wx(x0), wz(-60), wx(x0 + 68 / 10) - wx(x0), wz(60) - wz(-60));
  }

  // Subtle midfield turf wear for realism
  const wear = ctx.createRadialGradient(wx(0), wz(0), 20, wx(0), wz(0), 340);
  wear.addColorStop(0, 'rgba(130, 118, 72, 0.08)');
  wear.addColorStop(1, 'rgba(130, 118, 72, 0)');
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, width, height);

  // Subtle organic turf grain
  for (let n = 0; n < 4500; n++) {
    const px = hash2d(n * 1.13 + 3.1) * width;
    const py = hash2d(n * 2.71 + 7.9) * height;
    ctx.fillStyle = n % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,25,10,0.045)';
    ctx.fillRect(px, py, 2, 4);
  }

  // Subtle in-goal Springbok green bands (clean, no trademarks)
  ctx.fillStyle = 'rgba(11, 79, 58, 0.24)';
  ctx.fillRect(wx(-34), wz(-60), wx(34) - wx(-34), wz(-50) - wz(-60));
  ctx.fillRect(wx(-34), wz(50), wx(34) - wx(-34), wz(60) - wz(50));

  const drawLine = (x1: number, z1: number, x2: number, z2: number, dash: number[] = [], lw = 4) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 252, 250, 0.94)';
    ctx.lineWidth = lw;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(wx(x1), wz(z1));
    ctx.lineTo(wx(x2), wz(z2));
    ctx.stroke();
    ctx.restore();
  };

  // Outer perimeter (touchlines & dead-ball lines)
  drawLine(-34, -60, 34, -60, [], 5);
  drawLine(-34, 60, 34, 60, [], 5);
  drawLine(-34, -60, -34, 60, [], 5);
  drawLine(34, -60, 34, 60, [], 5);

  // Try lines (-50, +50)
  drawLine(-34, -50, 34, -50, [], 5);
  drawLine(-34, 50, 34, 50, [], 5);

  // 22-meter lines (-28, +28)
  drawLine(-34, -28, 34, -28, [], 4.5);
  drawLine(-34, 28, 34, 28, [], 4.5);

  // Halfway line (0)
  drawLine(-34, 0, 34, 0, [], 5);

  // 10-meter dashed lines (-10, +10)
  drawLine(-34, -10, 34, -10, [18, 16], 3.5);
  drawLine(-34, 10, 34, 10, [18, 16], 3.5);

  // 5-meter & 15-meter dashed lines running along Z
  drawLine(-29, -45, -29, 45, [14, 20], 3);
  drawLine(29, -45, 29, 45, [14, 20], 3);
  drawLine(-19, -45, -19, 45, [14, 20], 3);
  drawLine(19, -45, 19, 45, [14, 20], 3);

  for (const sideZ of [-45, 45]) {
    for (let x = -29; x <= 29; x += 10) {
      drawLine(x - 1.5, sideZ, x + 1.5, sideZ, [], 3);
    }
  }

  // Subtle painted venue numeral markers near 22s (clean architectural typography)
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('22', wx(-24), wz(-25));
  ctx.fillText('22', wx(24), wz(25));

  // Center spot
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(wx(0), wz(0), 6, 0, Math.PI * 2);
  ctx.fill();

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
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#f4f7fa');
  bg.addColorStop(0.45, '#e5ebf0');
  bg.addColorStop(0.85, '#cfd8e0');
  bg.addColorStop(1, '#bcc6cf');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle woven glass-fabric crosshatch grain
  ctx.fillStyle = 'rgba(130, 145, 160, 0.045)';
  for (let x = 0; x < width; x += 6) {
    ctx.fillRect(x, 0, 1, height);
  }

  // Iconic 14 horizontal louvered PTFE tension bands
  const bands = 14;
  const bandH = height / bands;
  for (let i = 0; i < bands; i++) {
    const y = i * bandH;
    const g = ctx.createLinearGradient(0, y, 0, y + bandH);
    g.addColorStop(0, 'rgba(255,255,255,0.68)');
    g.addColorStop(0.22, 'rgba(238,244,249,0.28)');
    g.addColorStop(0.76, 'rgba(182,196,210,0.22)');
    g.addColorStop(0.92, 'rgba(98,116,134,0.34)');
    g.addColorStop(1, 'rgba(66,82,98,0.44)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, width, bandH);

    // Delicate silver lip highlight along bottom of overlap
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(0, y + 1, width, 1.5);
  }

  // Delicate vertical structural bay seam shadows (12 bays per tile × 6 repeats = 72 bays)
  const seams = 12;
  for (let s = 0; s < seams; s++) {
    const x = (s / seams) * width;
    const sg = ctx.createLinearGradient(x - 4, 0, x + 4, 0);
    sg.addColorStop(0, 'rgba(84,98,114,0)');
    sg.addColorStop(0.5, 'rgba(72,88,104,0.22)');
    sg.addColorStop(1, 'rgba(84,98,114,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(x - 4, 0, 8, height);
  }

  // Slight base translucency shading band near concourse colonnade
  const baseShade = ctx.createLinearGradient(0, height * 0.86, 0, height);
  baseShade.addColorStop(0, 'rgba(30,45,58,0)');
  baseShade.addColorStop(1, 'rgba(30,45,58,0.28)');
  ctx.fillStyle = baseShade;
  ctx.fillRect(0, height * 0.86, width, height * 0.14);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(6, 1);
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Matching greyscale bump map for the 14 horizontal louvered PTFE strips.
 */
export function createFacadeBumpTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bands = 14;
  const bandH = height / bands;
  for (let i = 0; i < bands; i++) {
    const y = i * bandH;
    const g = ctx.createLinearGradient(0, y, 0, y + bandH);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.75, '#b8b8b8');
    g.addColorStop(0.95, '#3a3a3a');
    g.addColorStop(1, '#181818');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, width, bandH);
  }

  // Subtle vertical rib grooves (12 bays × 6 repeat = 72)
  const seams = 12;
  for (let s = 0; s < seams; s++) {
    const x = (s / seams) * width;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x, 0, 2, height);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(6, 1);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates radial panel seams for Cape Town Stadium's bright pearlescent enamelled glass roof ring.
 */
export function createRoofOuterTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, '#eef3f8');
  g.addColorStop(0.55, '#e2eaf2');
  g.addColorStop(0.92, '#cfdbe7');
  g.addColorStop(1, '#bfd0e0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  // 8 concentric glazing purlin seams
  ctx.strokeStyle = 'rgba(92, 112, 132, 0.28)';
  ctx.lineWidth = 2.5;
  for (let r = 1; r < 8; r++) {
    const y = (r / 8) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, y + 2);
    ctx.lineTo(width, y + 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(92, 112, 132, 0.28)';
    ctx.lineWidth = 2.5;
  }

  // 12 radial truss bay seams (repeated 6× around stadium = 72 bays)
  for (let c = 0; c < 12; c++) {
    const x = (c / 12) * width;
    ctx.strokeStyle = 'rgba(72, 90, 108, 0.36)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();

    // Fine midpoint secondary panel mullion
    const xm = ((c + 0.5) / 12) * width;
    ctx.strokeStyle = 'rgba(110, 128, 146, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(xm, 0);
    ctx.lineTo(xm, height);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(6, 1);
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates warm Cape granite & sandstone urban plaza paving for the elevated stadium podium deck.
 */
export function createPodiumPlazaTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ddd7cc';
  ctx.fillRect(0, 0, size, size);

  // Checker stone tile tonal variation
  const tiles = 32;
  const step = size / tiles;
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const n = hash2d(tx * 17.3 + ty * 41.9);
      const tone = 212 + Math.floor(n * 18);
      ctx.fillStyle = `rgb(${tone}, ${tone - 5}, ${tone - 14})`;
      ctx.fillRect(tx * step + 1, ty * step + 1, step - 2, step - 2);
    }
  }

  // Subtle expansion joint bands
  ctx.strokeStyle = 'rgba(120, 114, 104, 0.24)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= tiles; i += 4) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 5);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates repeating architectural window & slab bands for instanced Cape Town context buildings.
 */
export function createBuildingFacadeTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Top 14% reserved as clean windowless concrete/slate roof region (zero extra draw calls!)
  ctx.fillStyle = '#c8c3ba';
  ctx.fillRect(0, 0, width, height * 0.14);
  ctx.fillStyle = 'rgba(70,80,90,0.08)';
  ctx.fillRect(14, 14, width - 28, height * 0.14 - 28);

  const wallTop = Math.floor(height * 0.14);
  ctx.fillStyle = '#f2f0eb';
  ctx.fillRect(0, wallTop, width, height - wallTop);

  const floors = 10;
  const fh = (height - wallTop) / floors;
  const cols = 6;
  const cw = width / cols;

  for (let f = 0; f < floors; f++) {
    const y = wallTop + f * fh;
    ctx.fillStyle = '#d4d0c7';
    ctx.fillRect(0, y, width, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, y + 4, width, 2);

    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const lit = hash2d(f * 31.7 + c * 19.1);
      const shade = lit > 0.72 ? '#7890a3' : lit > 0.35 ? '#566d80' : '#435869';
      ctx.fillStyle = shade;
      ctx.fillRect(x + 6, y + fh * 0.24, cw - 12, fh * 0.5);

      ctx.fillStyle = 'rgba(220, 236, 248, 0.24)';
      ctx.fillRect(x + 8, y + fh * 0.27, (cw - 16) * 0.42, fh * 0.4);
    }
  }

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
  const width = 1024;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const panels = [
    { bg: '#0b4f3a', fg: '#f8fafc', accent: '#d4a73a', label: 'CAPE TOWN STADIUM' },
    { bg: '#131d27', fg: '#f8fafc', accent: '#d4a73a', label: 'RSA  v  NZL' },
    { bg: '#0f5c43', fg: '#d4a73a', accent: '#ffffff', label: 'GREEN POINT • TEST MATCH' },
    { bg: '#182430', fg: '#e2e8f0', accent: '#4ade80', label: 'WESTERN CAPE' },
  ];

  const pw = width / panels.length;
  panels.forEach((p, i) => {
    const x = i * pw;
    ctx.fillStyle = p.bg;
    ctx.fillRect(x, 0, pw, height);

    ctx.fillStyle = p.accent;
    ctx.fillRect(x, 0, pw, 10);
    ctx.fillRect(x, height - 8, pw, 8);

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, 0, 3, height);

    ctx.fillStyle = p.fg;
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.label, x + pw * 0.5, height * 0.52);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(3, 1);
  texture.anisotropy = 4;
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
  if (x < -1020) {
    // Sea Point curving south-west around Three Anchor Bay
    return -268 + Math.min(260, (-1020 - x) * 0.34);
  }
  if (x < -380) {
    // Mouille Point rocky headland curve
    const t = (x + 1020) / 640;
    return -268 - Math.sin(t * Math.PI * 0.65) * 68;
  }
  if (x < 140) {
    // North of Cape Town Stadium along Beach Road
    const t = (x + 380) / 520;
    return -336 + t * 18;
  }
  if (x < 460) {
    // Granger Bay slight indentation
    const t = (x - 140) / 320;
    return -318 + Math.sin(t * Math.PI) * 58 + t * 34;
  }
  if (x < 820) {
    // V&A Waterfront breakwater entrance & Victoria Basin
    const t = (x - 460) / 360;
    return -284 + t * 115;
  }
  // Harbour & Table Bay Port eastward
  return -169 + Math.sin((x - 820) * 0.004) * 35;
}

/**
 * Generates a high-detail 2048x2048 Google-Earth-inspired aerial texture of the Green Point precinct
 * mapped onto a 3200m x 3200m plane centered at (0, 0) covering X/Z in [-1600..+1600].
 */
export function createGreenPointGroundTexture(): THREE.CanvasTexture {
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
  ctx.fillStyle = '#c9cfc2';
  ctx.fillRect(0, 0, size, size);

  // Subtle satellite grain over land
  for (let i = 0; i < 6500; i++) {
    const px = hash2d(i * 3.17 + 1.2) * size;
    const py = hash2d(i * 5.43 + 9.7) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(60,72,58,0.05)';
    ctx.fillRect(px, py, 3 + (i % 4), 3 + ((i + 1) % 3));
  }

  // Southern hillside fynbos & suburban base gradient (z > 280)
  const hillGrad = ctx.createLinearGradient(0, wz(260), 0, wz(1600));
  hillGrad.addColorStop(0, '#bfc4b5');
  hillGrad.addColorStop(0.28, '#8a9978');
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
  ctx.fillStyle = '#6d945b';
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
    ctx.strokeStyle = idx % 2 === 0 ? '#508a48' : '#5b9651';
    ctx.lineWidth = ws(f.w);
    ctx.beginPath();
    ctx.moveTo(wx(f.x1), wz(f.z1));
    ctx.quadraticCurveTo(wx(f.cx), wz(f.cz), wx(f.x2), wz(f.z2));
    ctx.stroke();

    // Putting green bright oval
    ctx.fillStyle = '#73b561';
    ctx.beginPath();
    ctx.ellipse(wx(f.x2), wz(f.z2), ws(16), ws(11), idx * 0.4, 0, Math.PI * 2);
    ctx.fill();

    // Sand bunker flanking green
    ctx.fillStyle = '#eee8d6';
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
  ctx.fillStyle = '#b85038';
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
  ctx.fillStyle = '#4f8b46';
  ctx.beginPath();
  ctx.ellipse(0, 0, ws(34), ws(64), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Adjacent cricket oval & practice fields + tennis courts
  ctx.fillStyle = '#5a944d';
  ctx.beginPath();
  ctx.ellipse(wx(-485), wz(142), ws(52), ws(42), 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d3c9b2';
  ctx.fillRect(wx(-488), wz(130), ws(6), ws(24));

  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#a84e3d' : '#3d6f5d';
      ctx.fillRect(wx(-810 + c * 24), wz(128 + r * 36), ws(20), ws(30));
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1;
      ctx.strokeRect(wx(-808 + c * 24), wz(131 + r * 36), ws(16), ws(24));
    }
  }

  // Stadium outer urban plaza & darker shaded parking aprons
  ctx.fillStyle = '#a4a29b';
  ctx.fillRect(wx(-178), wz(-205), ws(368), ws(422));
  ctx.fillStyle = 'rgba(66, 74, 82, 0.18)';
  for (let px = -150; px <= 140; px += 22) {
    ctx.fillRect(wx(px), wz(210), ws(14), ws(26));
    ctx.fillRect(wx(px), wz(-232), ws(14), ws(22));
  }

  // V&A Waterfront / Granger Bay harbour apron concrete + landscaped plaza patches
  ctx.fillStyle = '#aaa79f';
  ctx.fillRect(wx(195), wz(-280), ws(1250), ws(550));
  ctx.fillStyle = '#758b6c';
  ctx.fillRect(wx(260), wz(-190), ws(170), ws(96));
  ctx.fillStyle = '#8b9296';
  ctx.fillRect(wx(470), wz(60), ws(165), ws(125));
  ctx.fillStyle = 'rgba(240,240,235,0.22)';
  for (let py = 72; py <= 168; py += 16) {
    ctx.fillRect(wx(480), wz(py), ws(145), ws(2));
  }

  // V&A Waterfront recessed Victoria & Alfred Basins
  ctx.fillStyle = '#245873';
  ctx.fillRect(wx(690), wz(-205), ws(230), ws(245));
  ctx.fillRect(wx(935), wz(-230), ws(215), ws(175));
  ctx.beginPath();
  ctx.moveTo(wx(165), wz(-308));
  ctx.lineTo(wx(445), wz(-308));
  ctx.lineTo(wx(465), wz(-228));
  ctx.lineTo(wx(190), wz(-245));
  ctx.closePath();
  ctx.fill();

  // Green Point / De Waterkant / City Bowl hillside street grid & lush dark-olive garden courtyards
  for (let gx = -980; gx <= 1140; gx += 110) {
    for (let gz = 278; gz <= 690; gz += 72) {
      const h = hash2d(gx * 0.1 + gz * 0.3);
      ctx.fillStyle = h > 0.65 ? '#6d825b' : h > 0.35 ? '#8e9686' : '#a39f95';
      ctx.fillRect(wx(gx + 8), wz(gz + 6), ws(94), ws(60));
      // Subtle private garden inner patch
      if (h > 0.28) {
        ctx.fillStyle = 'rgba(62, 86, 52, 0.35)';
        ctx.fillRect(wx(gx + 18), wz(gz + 16), ws(42), ws(32));
      }
    }
  }
  ctx.strokeStyle = '#626a71';
  ctx.lineWidth = ws(7);
  for (let gx = -980; gx <= 1250; gx += 110) {
    ctx.beginPath();
    ctx.moveTo(wx(gx), wz(265));
    ctx.lineTo(wx(gx + 35), wz(740));
    ctx.stroke();
  }
  for (let gz = 315; gz <= 700; gz += 72) {
    ctx.beginPath();
    ctx.moveTo(wx(-1040), wz(gz));
    ctx.lineTo(wx(1260), wz(gz + Math.sin(gz * 0.01) * 18));
    ctx.stroke();
  }

  // Major real Green Point boulevards
  const drawRoad = (
    points: Array<[number, number]>,
    widthM: number,
    color = '#5c646b',
    dashedCenter = false
  ) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = ws(widthM);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach(([x, z], idx) => {
      if (idx === 0) ctx.moveTo(wx(x), wz(z));
      else ctx.lineTo(wx(x), wz(z));
    });
    ctx.stroke();
    if (dashedCenter) {
      ctx.strokeStyle = 'rgba(255,255,255,0.52)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([10, 10]);
      ctx.stroke();
    }
    ctx.restore();
  };

  const promenadePts: Array<[number, number]> = [];
  const beachRoadPts: Array<[number, number]> = [];
  for (let x = -1480; x <= 460; x += 60) {
    const cz = coastlineZAtX(x);
    promenadePts.push([x, cz + 14]);
    beachRoadPts.push([x, cz + 38]);
  }
  drawRoad(promenadePts, 20, '#d8d2c4');
  drawRoad(beachRoadPts, 22, '#5c646b', true);

  drawRoad(
    [
      [-1250, 222],
      [-550, 245],
      [180, 258],
      [780, 250],
      [1350, 225],
    ],
    28,
    '#525a62',
    true
  );
  drawRoad(
    [
      [-1150, 225],
      [-550, 245],
      [180, 258],
      [780, 250],
      [1250, 229],
    ],
    4.5,
    '#5e8750'
  );

  drawRoad(
    [
      [-1050, 326],
      [-320, 336],
      [420, 332],
      [1220, 305],
    ],
    18,
    '#666e75',
    true
  );

  drawRoad(
    [
      [196, -260],
      [204, -40],
      [216, 195],
      [226, 332],
    ],
    18,
    '#5c646b',
    true
  );
  drawRoad(
    [
      [216, 195],
      [410, 120],
      [620, 40],
      [820, -25],
    ],
    18,
    '#5f676e',
    true
  );

  drawRoad(
    [
      [-210, -280],
      [-188, -60],
      [-182, 165],
      [-145, 246],
    ],
    14,
    '#697178'
  );
  drawRoad(
    [
      [-182, 185],
      [-40, 206],
      [145, 206],
      [216, 195],
    ],
    14,
    '#697178'
  );

  // Muted warm brick-stone Fan Walk promenade with subtle curblines joining Somerset Rd plaza square at (620,332)
  drawRoad(
    [
      [186, 40],
      [198, 122],
      [216, 195],
      [395, 250],
      [620, 332],
    ],
    14,
    '#cfc8bc'
  );
  drawRoad(
    [
      [186, 40],
      [198, 122],
      [216, 195],
      [395, 250],
      [620, 332],
    ],
    10,
    '#a98875'
  );
  // De Waterkant pedestrian plaza square anchored seamlessly onto Somerset Rd
  ctx.fillStyle = '#bfb7aa';
  ctx.fillRect(wx(590), wz(310), ws(60), ws(44));
  ctx.fillStyle = '#6c875c';
  ctx.fillRect(wx(608), wz(322), ws(24), ws(20));

  // Signature Green Point double traffic circle at (+216, +195)
  ctx.fillStyle = '#525a62';
  ctx.beginPath();
  ctx.arc(wx(216), wz(195), ws(34), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5f8750';
  ctx.beginPath();
  ctx.arc(wx(216), wz(195), ws(16), 0, Math.PI * 2);
  ctx.fill();

  // Rocky shoreline reef, sand & breaking white Atlantic surf foam along curved coast
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size, 0);
  for (let x = worldSpan * 0.5; x >= -worldSpan * 0.5; x -= 32) {
    ctx.lineTo(wx(x), wz(coastlineZAtX(x)));
  }
  ctx.closePath();
  ctx.fillStyle = '#1f5474';
  ctx.fill();

  // Rocky tidal ledge & white foam bands
  const drawCoastLine = (offsetZ: number, widthM: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = ws(widthM);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let x = -1580; x <= 620; x += 28) {
      const z = coastlineZAtX(x) + offsetZ + Math.sin(x * 0.03) * 3;
      if (x === -1580) ctx.moveTo(wx(x), wz(z));
      else ctx.lineTo(wx(x), wz(z));
    }
    ctx.stroke();
  };
  drawCoastLine(-2, 18, '#535859'); // dark granite boulders along Mouille Point
  drawCoastLine(-16, 12, 'rgba(236, 246, 252, 0.85)'); // breaking white surf
  drawCoastLine(-34, 8, 'rgba(220, 242, 250, 0.45)'); // outer swell foam
  ctx.restore();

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
  ctx.fillStyle = '#0e141b';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#d4a73a';
  ctx.fillRect(0, 0, width, 6);

  ctx.fillStyle = '#0b4f3a';
  ctx.fillRect(16, 26, width * 0.36, height - 68);

  ctx.fillStyle = '#1f252c';
  ctx.fillRect(width - 16 - width * 0.36, 26, width * 0.36, height - 68);

  ctx.fillStyle = '#161f29';
  ctx.fillRect(width * 0.39, 34, width * 0.22, height - 84);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#d4a73a';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText('RSA', width * 0.14, height * 0.42);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.fillText('24', width * 0.3, height * 0.44);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.fillText('19', width * 0.7, height * 0.44);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText('NZL', width * 0.86, height * 0.42);

  ctx.fillStyle = '#4ade80';
  ctx.font = '700 28px monospace';
  ctx.fillText(clockText, width * 0.5, height * 0.4);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('2ND HALF', width * 0.5, height * 0.62);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('CAPE TOWN STADIUM  •  GREEN POINT', width * 0.5, height - 20);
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
