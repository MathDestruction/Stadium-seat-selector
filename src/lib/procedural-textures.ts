import * as THREE from 'three';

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

  // Base apron turf (slightly darker surround)
  ctx.fillStyle = '#316a3f';
  ctx.fillRect(0, 0, width, height);

  // Mowed alternating grass stripes inside pitch + in-goals (-34..+34, -60..+60)
  const stripeCount = 24;
  const stripeZStep = 120 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const z0 = -60 + i * stripeZStep;
    const z1 = z0 + stripeZStep;
    ctx.fillStyle = i % 2 === 0 ? '#3f8449' : '#4a9252';
    ctx.fillRect(wx(-34), wz(z0), wx(34) - wx(-34), wz(z1) - wz(z0) + 1);
  }

  // Cross-mow subtle checker sheen
  for (let j = 0; j < 10; j++) {
    const x0 = -34 + j * (68 / 10);
    ctx.fillStyle = j % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.025)';
    ctx.fillRect(wx(x0), wz(-60), wx(x0 + 68 / 10) - wx(x0), wz(60) - wz(-60));
  }

  // Subtle organic turf grain
  for (let n = 0; n < 3000; n++) {
    const rx = (Math.sin(n * 12.9898) * 43758.5453) % 1;
    const ry = (Math.sin(n * 78.233) * 19341.1234) % 1;
    const px = Math.abs(rx) * width;
    const py = Math.abs(ry) * height;
    ctx.fillStyle = n % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,25,10,0.04)';
    ctx.fillRect(px, py, 2, 4);
  }

  // Subtle in-goal subtle Springbok branding bands (clean, no trademarks)
  ctx.fillStyle = 'rgba(11, 79, 58, 0.22)';
  ctx.fillRect(wx(-34), wz(-60), wx(34) - wx(-34), wz(-50) - wz(-60));
  ctx.fillRect(wx(-34), wz(50), wx(34) - wx(-34), wz(60) - wz(50));

  // Crisp regulation white rugby lines
  ctx.strokeStyle = 'rgba(250, 252, 250, 0.94)';
  ctx.lineWidth = 4;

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

  // 5m tick dashes near try lines
  for (const sideZ of [-45, 45]) {
    for (let x = -29; x <= 29; x += 10) {
      drawLine(x - 1.5, sideZ, x + 1.5, sideZ, [], 3);
    }
  }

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
 * Generates Cape Town Stadium's signature horizontally louvered silver-white PTFE membrane texture.
 */
export function createFacadeMembraneTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Cool silver-white architectural base
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#eef2f5');
  bg.addColorStop(0.5, '#dce3e9');
  bg.addColorStop(1, '#c5cfd8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Horizontal louvered bands characteristic of Green Point Stadium
  const bands = 18;
  const bandH = height / bands;
  for (let i = 0; i < bands; i++) {
    const y = i * bandH;
    const g = ctx.createLinearGradient(0, y, 0, y + bandH);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.62, 'rgba(220,228,236,0.2)');
    g.addColorStop(0.88, 'rgba(120,136,154,0.34)');
    g.addColorStop(1, 'rgba(72,86,102,0.48)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, width, bandH);
  }

  // Subtle vertical structural shadow seams
  const seams = 8;
  for (let s = 0; s < seams; s++) {
    const x = (s / seams) * width;
    ctx.fillStyle = 'rgba(84, 98, 114, 0.16)';
    ctx.fillRect(x, 0, 3, height);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(16, 1);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates radial panel seams for Cape Town Stadium's enamelled glass roof ring.
 */
export function createRoofOuterTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, '#dde5ec');
  g.addColorStop(0.75, '#cfd9e2');
  g.addColorStop(1, '#bcc9d6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  // Concentric glass panel seams
  ctx.strokeStyle = 'rgba(90, 108, 126, 0.28)';
  ctx.lineWidth = 2;
  for (let r = 1; r < 6; r++) {
    const y = (r / 6) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Radial truss bay lines
  for (let c = 0; c < 12; c++) {
    const x = (c / 12) * width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(6, 1);
  texture.anisotropy = 4;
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
  // Deep slate LED housing
  ctx.fillStyle = '#0e141b';
  ctx.fillRect(0, 0, width, height);

  // Top gold accent strip
  ctx.fillStyle = '#d4a73a';
  ctx.fillRect(0, 0, width, 6);

  // Left team block (Springboks green)
  ctx.fillStyle = '#0b4f3a';
  ctx.fillRect(16, 26, width * 0.36, height - 68);

  // Right team block (All Blacks charcoal)
  ctx.fillStyle = '#1f252c';
  ctx.fillRect(width - 16 - width * 0.36, 26, width * 0.36, height - 68);

  // Center clock box
  ctx.fillStyle = '#161f29';
  ctx.fillRect(width * 0.39, 34, width * 0.22, height - 84);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // RSA label + score
  ctx.fillStyle = '#d4a73a';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText('RSA', width * 0.14, height * 0.42);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.fillText('24', width * 0.30, height * 0.44);

  // NZL score + label
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.fillText('19', width * 0.70, height * 0.44);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText('NZL', width * 0.86, height * 0.42);

  // Clock & status
  ctx.fillStyle = '#4ade80';
  ctx.font = '700 28px monospace';
  ctx.fillText(clockText, width * 0.5, height * 0.40);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('2ND HALF', width * 0.5, height * 0.62);

  // Bottom venue strip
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
