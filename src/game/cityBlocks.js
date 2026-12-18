import { BLOCK_CENTERS, BLOCK_INNER } from './cityLayout.js';

/**
 * Shared city block data for the 7×7 grid (36 blocks): facade styles, block
 * contents (shops / apartments / special landmarks) and their collision
 * footprints. Imported by CityGrid (visuals) and walkArea (walking collision)
 * so both always agree.
 */

export const W = {
  cream: '#fff0d4', butter: '#ffe08a', peach: '#ffc49b', coral: '#ff9e82', rose: '#f8aebf', lilac: '#cdbcf2',
  mint: '#9be0cf', sky: '#9fd3f3', seafoam: '#84d6c4', softblue: '#a8c2f0', sunny: '#ffd66e', ivory: '#faf1e2',
};
export const A = {
  coral: '#ef5f4c', teal: '#0f9b96', orange: '#f08a2c', navy: '#2d5fa8', pink: '#e64f88', green: '#2f8f5b',
  purple: '#7c5cd6', red: '#d9483b', brown: '#a35c33', sky: '#1e8fd0',
};
export const TRIM = '#fff7e8';

/** Cached facade parameter sets shared by apartments, offices, the police station and skyline towers. */
export const CACHED = {
  'apt-a': { wall: W.sky, accent: A.navy, floors: 6, cols: 5, style: 'apartment', seed: 701 },
  'apt-b': { wall: W.mint, accent: A.teal, floors: 7, cols: 5, style: 'apartment', seed: 702 },
  'apt-c': { wall: W.peach, accent: A.coral, floors: 6, cols: 5, style: 'apartment', seed: 703 },
  'apt-d': { wall: W.cream, accent: A.orange, floors: 7, cols: 5, style: 'apartment', seed: 704 },
  'apt-e': { wall: W.lilac, accent: A.purple, floors: 6, cols: 5, style: 'apartment', seed: 705 },
  'apt-f': { wall: W.seafoam, accent: A.teal, floors: 6, cols: 5, style: 'apartment', seed: 708 },
  'office-a': { wall: W.softblue, accent: A.navy, floors: 7, cols: 5, style: 'office', seed: 706 },
  'office-b': { wall: W.peach, accent: A.orange, floors: 8, cols: 5, style: 'office', seed: 707 },
  'police': { wall: '#e9f2fb', accent: A.navy, floors: 4, cols: 5, style: 'shop', seed: 901, sign: '警察局', shop: true },
  'tower-a': { wall: W.softblue, accent: A.navy, floors: 11, cols: 6, style: 'office', seed: 801 },
  'tower-b': { wall: W.mint, accent: A.teal, floors: 10, cols: 6, style: 'office', seed: 802 },
  'tower-c': { wall: W.lilac, accent: A.purple, floors: 10, cols: 6, style: 'apartment', seed: 803 },
  'tower-d': { wall: W.cream, accent: A.coral, floors: 11, cols: 6, style: 'apartment', seed: 804 },
};

/** Shop styles keyed by seed (shared by branches — the facade atlas stores one tile per seed). */
export const SHOPS = {
  11: { kind: 'shop', sign: '鹈鹕咖啡', wall: W.cream, accent: A.brown, floors: 2, cols: 3, height: 9.4, roof: 'roofTerracotta', seed: 11 },
  12: { kind: 'shop', sign: '面包房', wall: W.butter, accent: A.coral, floors: 2, cols: 3, height: 8.8, roof: 'roofCream', seed: 12 },
  13: { kind: 'shop', sign: '鲜花店', wall: W.rose, accent: A.green, floors: 2, cols: 3, height: 8.6, roof: 'roofCream', seed: 13 },
  14: { kind: 'shop', sign: '书店', wall: W.lilac, accent: A.navy, floors: 2, cols: 3, height: 9.2, roof: 'roofBlue', seed: 14 },
  15: { kind: 'shop', sign: '鱼市', wall: W.mint, accent: A.sky, floors: 2, cols: 3, height: 9.0, roof: 'roofTeal', seed: 15 },
  16: { kind: 'shop', sign: '单车行', wall: W.peach, accent: A.teal, floors: 3, cols: 3, height: 11.4, roof: 'roofBlue', seed: 16 },
  17: { kind: 'shop', sign: '冰淇淋', wall: W.rose, accent: A.sky, floors: 2, cols: 3, height: 8.6, roof: 'roofCream', seed: 17 },
  18: { kind: 'shop', sign: '披萨屋', wall: W.sunny, accent: A.red, floors: 2, cols: 3, height: 9.2, roof: 'roofTerracotta', seed: 18 },
  19: { kind: 'shop', sign: '果汁吧', wall: W.sky, accent: A.orange, floors: 2, cols: 3, height: 8.4, roof: 'roofCream', seed: 19 },
  20: { kind: 'shop', sign: '甜品屋', wall: W.seafoam, accent: A.pink, floors: 2, cols: 3, height: 8.8, roof: 'roofCream', seed: 20 },
  21: { kind: 'shop', sign: '玩具屋', wall: W.peach, accent: A.purple, floors: 2, cols: 3, height: 9.0, roof: 'roofBlue', seed: 21 },
  22: { kind: 'shop', sign: '寿司屋', wall: W.ivory, accent: A.red, floors: 2, cols: 3, height: 8.8, roof: 'roofTeal', seed: 22 },
  23: { kind: 'shop', sign: '清心茶馆', wall: W.mint, accent: A.teal, floors: 2, cols: 3, height: 9.0, roof: 'roofBlue', seed: 23 },
  24: { kind: 'shop', sign: '康宁药房', wall: W.cream, accent: A.green, floors: 2, cols: 3, height: 8.8, roof: 'roofTeal', seed: 24 },
  25: { kind: 'shop', sign: '星光影院', wall: W.lilac, accent: A.purple, floors: 3, cols: 3, height: 12.6, roof: 'roofBlue', seed: 25 },
  26: { kind: 'shop', sign: '鲜果超市', wall: W.butter, accent: A.green, floors: 2, cols: 3, height: 9.6, roof: 'roofTerracotta', seed: 26 },
  // New shops in the outer district
  31: { kind: 'shop', sign: '电玩城', wall: W.lilac, accent: A.purple, floors: 2, cols: 3, height: 9.6, roof: 'roofBlue', seed: 31 },
  32: { kind: 'shop', sign: '奶茶铺', wall: W.seafoam, accent: A.pink, floors: 2, cols: 3, height: 8.8, roof: 'roofCream', seed: 32 },
  33: { kind: 'shop', sign: '火锅店', wall: W.coral, accent: A.red, floors: 2, cols: 3, height: 9.8, roof: 'roofTerracotta', seed: 33 },
  34: { kind: 'shop', sign: '烘焙坊', wall: W.butter, accent: A.brown, floors: 2, cols: 3, height: 8.8, roof: 'roofCream', seed: 34 },
  35: { kind: 'shop', sign: '拉面馆', wall: W.cream, accent: A.red, floors: 2, cols: 3, height: 9.0, roof: 'roofBlue', seed: 35 },
  36: { kind: 'shop', sign: '健身房', wall: W.sky, accent: A.teal, floors: 2, cols: 3, height: 10.4, roof: 'roofBlue', seed: 36 },
};
const shop = (seed) => SHOPS[seed];

const single = (cacheKey, height, roof) => ({ cacheKey, height, width: 15.2, depth: 13.0, roof });

/**
 * 6×6 blocks of the expanded city. Indices map to BLOCK_CENTERS = [-85,-51,-17,17,51,85].
 * The original 16 core blocks keep their exact world coordinates (indices shifted by +1).
 */
export const BLOCKS = [
  // ---- Row iz=0 (z = -85, fronts face +Z / city centre) ----
  { ix: 0, iz: 0, double: [shop(31), shop(32)] },
  { ix: 1, iz: 0, single: single('apt-f', 22.5, 'roofTeal') },
  { ix: 2, iz: 0, double: [shop(33), shop(34)] },
  { ix: 3, iz: 0, single: single('office-b', 27.0, 'roofSlab') },
  { ix: 4, iz: 0, double: [shop(35), shop(12)] },
  { ix: 5, iz: 0, single: single('apt-a', 21.0, 'roofSlab') },

  // ---- Row iz=1 (z = -51) ----
  { ix: 0, iz: 1, single: single('apt-d', 25.0, 'roofBlue') },
  { ix: 1, iz: 1, double: [shop(11), shop(12)] }, // 鹈鹕咖啡 / 面包房
  { ix: 2, iz: 1, single: single('apt-a', 21.0, 'roofSlab') },
  { ix: 3, iz: 1, double: [shop(13), shop(14)] }, // 鲜花店 / 书店
  { ix: 4, iz: 1, single: single('apt-b', 24.0, 'roofTeal') },
  { ix: 5, iz: 1, double: [shop(36), shop(21)] }, // 健身房 / 玩具屋

  // ---- Row iz=2 (z = -17) ----
  { ix: 0, iz: 2, double: [shop(15), shop(19)] }, // 鱼市分店 / 果汁吧分店
  { ix: 1, iz: 2, single: single('office-a', 26.0, 'roofSlab') },
  { ix: 2, iz: 2, double: [shop(15), shop(16)] }, // 鱼市 / 单车行
  { ix: 3, iz: 2, double: [shop(17), shop(18)] }, // 冰淇淋 / 披萨屋
  { ix: 4, iz: 2, double: [shop(19), shop(20)] }, // 果汁吧 / 甜品屋
  { ix: 5, iz: 2, special: 'police', single: { cacheKey: 'police', height: 13.5, width: 17.0, depth: 13.0, roof: 'roofBlue' } },

  // ---- Row iz=3 (z = 17, fronts face -Z / city centre) ----
  { ix: 0, iz: 3, special: 'court' },
  { ix: 1, iz: 3, single: single('apt-c', 22.0, 'roofTerracotta') },
  { ix: 2, iz: 3, special: 'parking' },
  { ix: 3, iz: 3, special: 'park' },
  { ix: 4, iz: 3, double: [shop(21), shop(22)] }, // 玩具屋 / 寿司屋
  { ix: 5, iz: 3, special: 'site' },

  // ---- Row iz=4 (z = 51) ----
  { ix: 0, iz: 4, double: [shop(23), shop(24)] }, // 茶馆分店 / 药房分店
  { ix: 1, iz: 4, double: [shop(23), shop(24)] }, // 清心茶馆 / 康宁药房
  { ix: 2, iz: 4, single: single('apt-d', 25.0, 'roofBlue') },
  { ix: 3, iz: 4, single: single('apt-e', 23.0, 'roofSlab') },
  { ix: 4, iz: 4, double: [shop(25), shop(26)] }, // 星光影院 / 鲜果超市
  { ix: 5, iz: 4, double: [shop(34), shop(20)] }, // 烘焙坊 / 甜品屋

  // ---- Row iz=5 (z = 85, fronts face -Z / city centre) ----
  { ix: 0, iz: 5, double: [shop(26), shop(32)] }, // 鲜果超市分店 / 奶茶铺分店
  { ix: 1, iz: 5, single: single('apt-b', 24.0, 'roofTeal') },
  { ix: 2, iz: 5, single: single('apt-e', 23.0, 'roofSlab') },
  { ix: 3, iz: 5, single: single('apt-f', 22.5, 'roofTeal') },
  { ix: 4, iz: 5, double: [shop(14), shop(13)] }, // 书店分店 / 鲜花店分店
  { ix: 5, iz: 5, single: single('office-a', 26.0, 'roofSlab') },
];

/** Landmark coordinates (world space, unchanged for the central park & car park). */
export const PARK_CENTER = { x: 17, z: 17 };
export const PARKING_CENTER = { x: -17, z: 17 };
export const POLICE_CENTER = { x: 85, z: -17 };
export const COURT_CENTER = { x: -85, z: 17 };
export const SITE_CENTER = { x: 85, z: 17 };

function pushRect(rects, cx, cz, w, d, xOff = 0, zOff = 0) {
  rects.push({ x0: cx + xOff - w / 2, x1: cx + xOff + w / 2, z0: cz + zOff - d / 2, z1: cz + zOff + d / 2 });
}

/**
 * Collision footprints of every block for the walking / driving player:
 * building rects, parked cars, fountain, court hoops and construction site props.
 */
export function getWalkFootprints() {
  const rects = [];
  const circles = [];
  for (const b of BLOCKS) {
    const cx = BLOCK_CENTERS[b.ix];
    const cz = BLOCK_CENTERS[b.iz];
    const dir = cz < 0 ? 1 : -1;
    if (b.special === 'park') {
      circles.push({ x: cx, z: cz, r: 3.05 }); // fountain & basin
      continue;
    }
    if (b.special === 'parking') {
      for (const [lx, lz] of [[-6.0, 5.1], [-1.2, 5.1], [3.6, 5.1], [-3.6, -5.1], [1.2, -5.1], [6.0, -5.1]]) {
        pushRect(rects, cx, cz, 2.3, 4.9, lx, lz);
      }
      pushRect(rects, cx, cz, 2.5, 2.5, 7.7, -7.5); // kiosk
      continue;
    }
    if (b.special === 'court') {
      circles.push({ x: cx - 7.9, z: cz, r: 0.45 }, { x: cx + 7.9, z: cz, r: 0.45 }); // basketball hoop poles
      pushRect(rects, cx, cz, 17.6, 0.5, 0, 6.55); // mural wall along the south edge
      pushRect(rects, cx, cz, 0.6, 2.5, -8.55, 2.6); // team benches
      pushRect(rects, cx, cz, 0.6, 2.5, 8.55, 2.6);
      continue;
    }
    if (b.special === 'site') {
      pushRect(rects, cx, cz, 11.0, 9.0, 0, 0); // unfinished concrete frame
      pushRect(rects, cx, cz, 2.5, 2.5, 6.65, -4.05); // crate stack
      pushRect(rects, cx, cz, 2.2, 4.2, -7.0, 4.5); // concrete pipes
      continue;
    }
    const singleSpec = b.single;
    if (singleSpec) {
      const w = singleSpec.width;
      const d = singleSpec.depth;
      pushRect(rects, cx, cz, w, d, 0, dir * (BLOCK_INNER / 2 - d / 2));
    } else if (b.double) {
      const zc = dir * (BLOCK_INNER / 2 - 6);
      for (const sx of [-4.95, 4.95]) pushRect(rects, cx, cz, 8.8, 12.0, sx, zc);
    }
  }
  return { rects, circles };
}
