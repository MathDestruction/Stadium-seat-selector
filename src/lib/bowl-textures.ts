import * as THREE from 'three';

function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

export function createSuiteTexture() {
  return paint(1024, 96, ctx => {
    // A recessed soffit, reflected daylight and a darker band at seat level.
    const glass = ctx.createLinearGradient(0, 0, 0, 96);
    glass.addColorStop(0, '#142636');
    glass.addColorStop(0.25, '#395364');
    glass.addColorStop(0.62, '#73949f');
    glass.addColorStop(0.67, '#536e78');
    glass.addColorStop(1, '#20353a');
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, 1024, 96);
    for (let pane = 0; pane < 16; pane++) {
      const x = pane * 64;
      ctx.fillStyle = pane % 3 ? '#aac4dd13' : '#00203230';
      ctx.fillRect(x, 0, 64, 96);
      ctx.fillStyle = '#112c38';
      ctx.fillRect(x, 0, pane % 4 ? 3 : 7, 96);
      ctx.fillStyle = '#b6cace';
      ctx.fillRect(x + 1, 0, 1.5, 96);
      if (pane % 2) {
        ctx.fillStyle = '#ffe1a2';
        ctx.fillRect(x - 16, 17, 35, 2);
      }
    }
    ctx.fillStyle = '#adc3c6';
    ctx.fillRect(0, 67, 1024, 2);
    ctx.fillStyle = '#192e34';
    ctx.fillRect(0, 0, 1024, 5);
    ctx.fillRect(0, 88, 1024, 8);
    ctx.fillStyle = '#d3a444';
    ctx.fillRect(0, 6, 1024, 2);
  });
}

export function createRowTexture(rows: number) {
  return paint(96, rows * 72, ctx => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 50px sans-serif';
    for (let row = 0; row < rows; row++) {
      const y = row * 72;
      ctx.fillStyle = '#344d59';
      ctx.beginPath();
      ctx.roundRect(3, y + 3, 90, 66, 11);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(String(row + 1), 48, y + 39);
    }
  });
}

/** A tiled segment between raker columns, repeated round the circulation deck. */
export function createConcourseTexture() {
  return paint(256, 640, ctx => {
    const stone = ctx.createLinearGradient(0, 0, 0, 640);
    stone.addColorStop(0, '#536974');
    stone.addColorStop(0.14, '#98a9b0');
    stone.addColorStop(0.67, '#b4bfc1');
    stone.addColorStop(1, '#526570');
    ctx.fillStyle = stone;
    ctx.fillRect(0, 0, 256, 640);
    ctx.fillStyle = '#445b672e';
    for (let i = 0; i < 640; i += 64) ctx.fillRect(0, i, 256, 2);
    for (let i = 0; i < 256; i += 64) ctx.fillRect(i, 0, 2, 640);
    ctx.fillStyle = '#758e98';
    ctx.fillRect(0, 150, 256, 54);
    ctx.fillStyle = '#dde1dd';
    ctx.fillRect(0, 147, 256, 3);
    ctx.fillRect(0, 204, 256, 3);
    ctx.fillRect(0, 527, 256, 4);
    ctx.fillStyle = '#536370';
    ctx.fillRect(0, 76, 256, 6);
  });
}

export function createGalleryTexture() {
  return paint(768, 144, ctx => {
    const shade = ctx.createLinearGradient(0, 0, 0, 144);
    shade.addColorStop(0, '#192832');
    shade.addColorStop(0.67, '#465f6b');
    shade.addColorStop(1, '#1d3037');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 768, 144);
    for (let x = 0; x < 768; x += 192) {
      ctx.fillStyle = '#a9b3b6';
      ctx.fillRect(x, 0, 16, 144);
      ctx.fillStyle = '#697884';
      ctx.fillRect(x + 16, 0, 5, 144);
      ctx.fillStyle = '#20303c';
      ctx.fillRect(x + 61, 56, 82, 88);
      ctx.fillStyle = '#8698a3';
      ctx.fillRect(x + 59, 55, 2, 89);
      ctx.fillRect(x + 101, 55, 2, 89);
      ctx.fillRect(x + 143, 55, 2, 89);
      ctx.fillStyle = '#f6d28c';
      ctx.fillRect(x + 77, 26, 50, 3);
    }
    ctx.fillStyle = '#bfccd5';
    ctx.fillRect(0, 98, 768, 3);
    ctx.fillStyle = '#101e2440';
    ctx.fillRect(0, 0, 768, 14);
  });
}
