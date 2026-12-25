import { inHarbour } from './cape-terrain';
import { coastlineZAtX } from './procedural-textures';
import { hash01 } from './stadium-data';

export interface PrecinctBuilding {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
  color: string;
  pitched: boolean;
  roofColor: string;
}

interface Tree {
  x: number;
  z: number;
  scale: number;
  color: string;
  width: number;
  height: number;
}

const plaster = ['#efeae1', '#dad6cd', '#dedbd0', '#ced6d9', '#e2d3c5', '#dbdfdb'];
const roofs = ['#ab8070', '#7c8280', '#676f76', '#a99b8e', '#b3b0a9', '#877e78'];
const foliage = ['#4a7358', '#759358', '#637e48', '#577a59', '#49664c', '#839757', '#386356'];
const pick = (palette: string[], seed: number) => palette[Math.floor(hash01(seed) * palette.length)];

function building(x: number, z: number, w: number, h: number, d: number, rotY = 0): PrecinctBuilding {
  return {
    x, z, w, h, d, rotY,
    color: pick(plaster, x * 3 + z),
    pitched: h < 11 && z > 265 && hash01(x + z) > 0.28,
    roofColor: pick(roofs, z - x * 11),
  };
}

export function createGreenPointLayout() {
  const mouilleBuildings: PrecinctBuilding[] = [];
  const waterfrontBuildings: PrecinctBuilding[] = [];
  const hillsideBuildings: PrecinctBuilding[] = [];
  const blocks: Array<{ x: number; z: number; w: number; d: number; lawn: boolean }> = [];
  const roundTrees: Tree[] = [];
  const palms: Array<{ x: number; z: number; scale: number }> = [];

  function plant(x: number, z: number, scale: number) {
    const seed = x * 0.71 + z * 0.63;
    const shape = hash01(seed);
    const narrow = shape > 0.84;
    roundTrees.push({
      x, z, scale,
      color: pick(foliage, seed * 17),
      width: narrow ? 0.72 : 0.9 + 0.54 * shape,
      height: narrow ? 1.45 : 0.76 + hash01(seed * 47) * 0.5,
    });
  }

  // Align the short apartment blocks to Beach Road's curve. Leave the end
  // near the stadium open for a clear view over the golf course.
  for (let i = 0; i < 23; i++) {
    const x = -1130 + i * 37;
    const z = coastlineZAtX(x);
    const angle = Math.atan((coastlineZAtX(x - 16) - coastlineZAtX(x + 16)) / 32);
    if (i !== 8 && i !== 18) {
      mouilleBuildings.push(building(x, z + 63, 19 + hash01(i) * 12, 10 + hash01(i * 4) * 18, 18, angle));
    }
    if (i < 16 && hash01(i * 51) < 0.72) {
      mouilleBuildings.push(building(x, z + 94, 23, 8 + hash01(i * 13) * 6, 16, angle));
    }
  }

  // Quayside blocks flank the diagonal approach to the harbour.
  for (let col = 0; col < 22; col++) {
    const x = 267 + col * 44;
    const road = 195 - (x - 216) * 0.38;
    for (let row = 0; row < 11; row++) {
      const seed = col * 71.7 + row * 109.3;
      const z = -178 + row * 37;
      if (x < 425 && z < -75) continue;
      if (Math.abs(road - z) < 38 || Math.abs(195 + (x - 216) * 0.32 - z) < 30) continue;
      if (x < 620 && z < 24 && hash01(seed) < 0.45) {
        plant(x + hash01(seed * 2) * 12, z, 1.4);
        plant(x - 8, z - 9, 0.78);
        continue;
      }
      const w = 20 + hash01(seed + 12) * 16;
      const d = 14 + hash01(seed + 45) * 12;
      const radius = Math.hypot(w, d) / 2;
      if (inHarbour(x, z, radius) || z < coastlineZAtX(x) + radius + 15) continue;
      if (hash01(seed + 83) < 0.23) {
        plant(x, z, 0.93);
        plant(x + 11, z + 7, 1.2);
        continue;
      }
      const h = x > 915 && x < 1010 && z > 60 && z < 121 ? 35 + hash01(seed) * 13 : 7 + hash01(seed) * 12;
      waterfrontBuildings.push(building(x, z, w, h, d, x < 640 ? 0.16 : 0));
    }
  }

  // Each street block owns its fronts and courtyard. The ground texture uses
  // the same parcels, keeping local roads and the tree shadows in register.
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 22; col++) {
      const x = -1110 + col * 111 + row * 5;
      const z = 278 + row * 74 + Math.sin(col * 0.53) * 6;
      const seed = row * 171.7 + col * 32.3;
      if (x < -340 && x > -924 && row > 3) continue;
      const lawn = hash01(seed + 2) < 0.13;
      blocks.push({ x, z, w: 100, d: 61, lawn });
      if (!lawn) {
        // More substantial commercial buildings gather towards the City Bowl.
        const commercial = (x > 470 && row < 5 && hash01(seed + 48) > 0.25) || row === 0;
        const fronts = commercial ? 3 : 4;
        for (let side = 0; side < 2; side++) {
          for (let j = 0; j < fronts; j++) {
            const id = seed + side * 45 + j;
            if (hash01(id * 27) < 0.21 || (row === 0 && side === 1)) continue;
            const plot = 96 / fronts;
            const px = x + 2 + (j + 0.5) * plot;
            const pz = z + 13 + side * 36 + hash01(id * 7) * 2;
            const tower = commercial && x > 690 && row > 0 && hash01(id * 7.7) > 0.75;
            const h = tower ? 24 + hash01(id * 19) * 30 : (commercial ? 12 : 5) + hash01(id * 81) * (commercial ? 9 : 5);
            hillsideBuildings.push(building(px, pz, plot - 3 - hash01(id) * 6, h, 13 + hash01(id * 35) * 6, 0.05));
          }
        }
      }
      for (let i = 0; i < (lawn ? 8 : 3); i++) {
        const px = x + 8 + 85 * hash01(seed * 3 + i);
        const pz = z + 31 + (hash01(seed * 6 + i) - 0.5) * (lawn ? 49 : 8);
        plant(px, pz, 0.83 + hash01(seed * 13 + i) * 0.76);
      }
    }
  }

  // Separate groves leave breathing room between the fairways, gardens and
  // athletics fields. Vary the spread, species and spacing within each grove.
  for (let grove = 0; grove < 98; grove++) {
    const cx = -1090 + hash01(grove * 43) * 865;
    const cz = -196 + hash01(grove * 123) * 383;
    for (let i = 0; i < 10; i++) {
      const id = grove * 37 + i;
      const angle = hash01(id) * 2 * Math.PI;
      const radius = 44 * Math.sqrt(hash01(id * 13));
      const x = cx + Math.cos(angle) * radius;
      const z = cz + Math.sin(angle) * radius * 0.57;
      if (x > -219 || z < coastlineZAtX(x) + 111) continue;
      if (Math.hypot((x + 278) / 85, (z - 156) / 110) < 1) continue;
      if (Math.hypot((x + 485) / 62, (z - 142) / 47) < 1) continue;
      if (x > -820 && x < -708 && z > 118 && z < 200) continue;
      if (x > -880 && x < -335 && z > -5 && z < 98) continue;
      plant(x, z, 0.72 + hash01(id * 41) * 1.24);
    }
  }

  // Beach Road palms and shaded sidewalks along Helen Suzman Boulevard.
  for (let i = 0; i < 86; i++) {
    const x = -1140 + i * 15;
    const z = coastlineZAtX(x) + 22;
    if (i % 3 !== 0) palms.push({ x, z, scale: 0.89 + hash01(i) * 0.48 });
    else plant(x, z, 1.12);
  }
  for (let i = 0; i < 145; i++) {
    const x = -1090 + i * 15;
    const z = x < 180 ? 258 + (x - 180) * 0.022 : 258 - (x - 180) * 0.025;
    if (Math.abs(x - 215) > 32 && Math.abs(x) > 44 && hash01(i) > 0.15) {
      plant(x, z - 19, 0.98 + hash01(i * 38) * 0.6);
    }
  }

  // Tuck trees beside the podium, staying away from all four broad stairways.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 21; i++) {
      const z = -153 + i * 15;
      if (Math.abs(z) > 42 && hash01(i * side) > 0.13) {
        plant(side * (167 + hash01(i * 3) * 4), z, 1.1 + hash01(i * 6) * 0.65);
      }
      const x = -138 + i * 13;
      if (Math.abs(x) > 43 && hash01(i * side * 24) > 0.18) {
        plant(x, side * (188 + hash01(i * 31) * 5), 1 + hash01(i * 19) * 0.47);
      }
    }
  }
  return { mouilleBuildings, waterfrontBuildings, hillsideBuildings, treePositions: { roundTrees, palms }, blocks };
}

export type GreenPointLayout = ReturnType<typeof createGreenPointLayout>;
