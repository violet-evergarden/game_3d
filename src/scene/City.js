import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polarXZ } from '../game/constants.js';
import { GeometryBatch } from '../utils/three.js';
import { mulberry32, TAU } from '../utils/math.js';
import {
  makeFacadeTextures,
  makeStripeTexture,
  makeRoundedSignTexture,
  makeGlowTexture,
  makeTrafficSignTexture,
} from './textures.js';
import {
  createTree,
  createFlowerInstances,
  batchBench,
  batchParkLamp,
  batchBush,
} from './props.js';

const Q = Math.PI / 2;
const GT = Math.PI / 2;
const OUTER_WALK_OUTER = 27.85;
const FRONT_FACE_R = 35.6;
const BACK_FACE_R = 52.5;
const FAR_FACE_R = 76.0;

const WALL = {
  cream: '#fff0d4',
  butter: '#ffe08a',
  peach: '#ffc49b',
  coral: '#ff9e82',
  rose: '#f8aebf',
  lilac: '#cdbcf2',
  mint: '#9be0cf',
  sky: '#9fd3f3',
  seafoam: '#84d6c4',
  softblue: '#a8c2f0',
  ivory: '#faf1e2',
  sunny: '#ffd66e',
};

const ACC = {
  coral: '#ef5f4c',
  teal: '#0f9b96',
  orange: '#f08a2c',
  navy: '#2d5fa8',
  pink: '#e64f88',
  green: '#2f8f5b',
  purple: '#7c5cd6',
  red: '#d9483b',
  brown: '#a35c33',
  sky: '#1e8fd0',
  mustard: '#c98a12',
};

const TRIM = '#fff7e8';

/** Yaw so that local +Z points toward the roundabout centre from polar angle a. */
function inwardYaw(a) {
  return Math.atan2(-Math.cos(a), Math.sin(a));
}

function localPolar(a, r, lx, lz, y = 0, out = new THREE.Vector3()) {
  const tx = -Math.sin(a);
  const tz = -Math.cos(a);
  const ox = Math.cos(a);
  const oz = -Math.sin(a);
  return out.set(Math.cos(a) * r + tx * lx + ox * lz, y, -Math.sin(a) * r + tz * lx + oz * lz);
}

function flatRing(r0, r1, material, y, { thetaStart = 0, thetaLength = TAU, segments = 40 } = {}) {
  const geo = new THREE.RingGeometry(r0, r1, segments, 1, thetaStart, thetaLength);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

function cloneTex(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

function coloredPart(geometry, colorHex, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  g.deleteAttribute('uv');
  const c = new THREE.Color(colorHex);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
  g.applyMatrix4(m);
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** Flat ribbon following a polyline of [x, z] points (used for park paths). */
function makeRibbonGeometry(points, width) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let dist = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const pPrev = points[Math.max(0, i - 1)];
    const pNext = points[Math.min(points.length - 1, i + 1)];
    let tx = pNext[0] - pPrev[0];
    let tz = pNext[1] - pPrev[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    const nx = -tz;
    const nz = tx;
    if (i > 0) dist += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]);
    const hw = (typeof width === 'function' ? width(i / (points.length - 1)) : width) * 0.5;
    positions.push(p[0] + nx * hw, 0, p[1] + nz * hw);
    positions.push(p[0] - nx * hw, 0, p[1] - nz * hw);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, dist / 2, 1, dist / 2);
    if (i < points.length - 1) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/* ------------------------------------------------------------------ */
/* Building definitions                                                 */
/* ------------------------------------------------------------------ */

function frontSpecs() {
  const list = [];
  const add = (quad, rel, o) => {
    const depth = o.depth;
    list.push({
      quad,
      rel,
      depth,
      r: FRONT_FACE_R + depth / 2,
      trim: TRIM,
      cols: 4,
      style: 'shop',
      shop: true,
      awning: true,
      blade: true,
      ...o,
      wall: WALL[o.wall] || o.wall,
      accent: ACC[o.accent] || o.accent,
    });
  };

  // Q0 — 东侧商业街
  add(0, 0.395, { sign: '鹈鹕咖啡', wall: 'cream', accent: 'brown', floors: 2, width: 9.4, depth: 8.8, height: 8.8, roof: 'roofTerracotta', seed: 101 });
  add(0, 0.657, { sign: '面包房', wall: 'butter', accent: 'coral', floors: 2, width: 9.0, depth: 9.2, height: 9.0, roof: 'roofCream', seed: 102 });
  add(0, 0.921, { sign: '鱼市', wall: 'mint', accent: 'sky', floors: 2, width: 9.6, depth: 8.6, height: 8.4, roof: 'roofTeal', seed: 103 });
  add(0, 1.183, { sign: '单车行', wall: 'peach', accent: 'teal', floors: 3, width: 8.8, depth: 9.4, height: 11.6, roof: 'roofBlue', seed: 104, cols: 3 });

  // Q1 — 北侧公园两端
  add(1, 0.479, { sign: '书店', wall: 'lilac', accent: 'navy', floors: 2, width: 9.2, depth: 8.8, height: 8.6, roof: 'roofBlue', seed: 111 });
  add(1, 1.094, { sign: '花店', wall: 'rose', accent: 'green', floors: 2, width: 9.0, depth: 9.0, height: 8.3, roof: 'roofTerracotta', seed: 112 });

  // Q2 — 西侧美食街 + 停车场入口
  add(2, 0.366, { sign: '冰淇淋', wall: 'rose', accent: 'sky', floors: 2, width: 8.0, depth: 8.8, height: 8.4, roof: 'roofCream', seed: 121, cols: 3 });
  add(2, 0.596, { sign: '披萨屋', wall: 'sunny', accent: 'red', floors: 2, width: 8.4, depth: 9.0, height: 9.0, roof: 'roofTerracotta', seed: 122, cols: 3 });
  add(2, 1.010, { sign: '果汁吧', wall: 'sky', accent: 'orange', floors: 2, width: 8.0, depth: 8.6, height: 8.2, roof: 'roofCream', seed: 123, cols: 3 });
  add(2, 1.232, {
    sign: '海风旅馆',
    wall: 'cream',
    accent: 'teal',
    floors: 4,
    width: 7.8,
    depth: 9.4,
    height: 15.0,
    roof: 'roofTeal',
    seed: 124,
    cols: 3,
    style: 'hotel',
    shop: false,
    awning: false,
    blade: true,
  });

  // Q3 — 南侧休闲街
  add(3, 0.416, { sign: '玩具屋', wall: 'peach', accent: 'purple', floors: 2, width: 8.8, depth: 8.8, height: 8.8, roof: 'roofBlue', seed: 131 });
  add(3, 0.668, { sign: '寿司店', wall: 'ivory', accent: 'red', floors: 2, width: 9.0, depth: 9.2, height: 8.6, roof: 'roofTeal', seed: 132 });
  add(3, 0.915, { sign: '甜品屋', wall: 'seafoam', accent: 'pink', floors: 2, width: 8.4, depth: 8.8, height: 8.4, roof: 'roofCream', seed: 133 });
  add(3, 1.157, {
    sign: '彩虹公寓',
    wall: 'softblue',
    accent: 'navy',
    floors: 4,
    width: 8.6,
    depth: 9.2,
    height: 14.5,
    roof: 'roofBlue',
    seed: 134,
    cols: 3,
    style: 'apartment',
    shop: false,
    awning: false,
    blade: true,
  });
  return list;
}

function backSpecs() {
  const list = [];
  const add = (quad, rel, o) => {
    const depth = o.depth;
    list.push({
      quad,
      rel,
      depth,
      r: BACK_FACE_R + depth / 2,
      trim: TRIM,
      cols: 5,
      style: 'apartment',
      shop: false,
      awning: false,
      blade: false,
      ...o,
      wall: WALL[o.wall] || o.wall,
      accent: ACC[o.accent] || o.accent,
    });
  };
  // Q0
  add(0, 0.433, { wall: 'mint', accent: 'navy', floors: 6, width: 12.5, depth: 11, height: 20.5, roof: 'roofSlab', seed: 201 });
  add(0, 0.672, { wall: 'butter', accent: 'coral', floors: 5, width: 12, depth: 10.5, height: 17.5, roof: 'roofTerracotta', seed: 202 });
  add(0, 0.911, { wall: 'lilac', accent: 'purple', floors: 6, width: 12.5, depth: 11.5, height: 22, roof: 'roofSlab', seed: 203 });
  add(0, 1.146, { wall: 'cream', accent: 'teal', floors: 5, width: 11.5, depth: 10.5, height: 18.5, roof: 'roofBlue', seed: 204 });
  // Q1
  add(1, 0.542, { wall: 'cream', accent: 'coral', floors: 6, width: 12.5, depth: 11, height: 20, roof: 'roofTeal', seed: 211 });
  add(1, 1.028, { wall: 'butter', accent: 'teal', floors: 6, width: 12.5, depth: 11, height: 19.5, roof: 'roofTerracotta', seed: 213 });
  // Q2 (middle reserved for the car park)
  add(2, 0.471, { wall: 'seafoam', accent: 'navy', floors: 6, width: 12.5, depth: 11, height: 21, roof: 'roofSlab', seed: 221 });
  add(2, 1.104, { wall: 'peach', accent: 'coral', floors: 5, width: 12, depth: 10.5, height: 17.8, roof: 'roofTeal', seed: 222 });
  // Q3
  add(3, 0.429, { wall: 'cream', accent: 'teal', floors: 5, width: 12, depth: 11, height: 18, roof: 'roofTerracotta', seed: 231 });
  add(3, 0.672, { wall: 'rose', accent: 'coral', floors: 6, width: 13, depth: 11.5, height: 21, roof: 'roofSlab', seed: 232 });
  add(3, 0.915, { wall: 'mint', accent: 'green', floors: 5, width: 12, depth: 11, height: 17.5, roof: 'roofBlue', seed: 233 });
  add(3, 1.146, { wall: 'butter', accent: 'orange', floors: 6, width: 11.5, depth: 10.5, height: 20, roof: 'roofTerracotta', seed: 234 });
  return list;
}

function farSpecs() {
  const rows = [
    [0, 0.547, { wall: 'peach', accent: 'coral', floors: 7, style: 'apartment', width: 16, depth: 13, height: 25, roof: 'roofTerracotta', seed: 301 }],
    [0, 0.791, { wall: 'softblue', accent: 'navy', floors: 8, style: 'office', width: 15, depth: 14, height: 29, roof: 'roofSlab', seed: 302 }],
    [0, 1.029, { wall: 'cream', accent: 'teal', floors: 6, style: 'apartment', width: 15, depth: 13, height: 22, roof: 'roofTeal', seed: 303 }],
    [1, 0.547, { wall: 'lilac', accent: 'purple', floors: 7, style: 'office', width: 15, depth: 13, height: 26, roof: 'roofSlab', seed: 311 }],
    [1, 0.791, { wall: 'mint', accent: 'teal', floors: 8, style: 'apartment', width: 16, depth: 14, height: 30, roof: 'roofBlue', seed: 312 }],
    [1, 1.029, { wall: 'peach', accent: 'orange', floors: 6, style: 'apartment', width: 14, depth: 13, height: 22, roof: 'roofTerracotta', seed: 313 }],
    [2, 0.541, { wall: 'mint', accent: 'navy', floors: 6, style: 'apartment', width: 15, depth: 13, height: 22, roof: 'roofTeal', seed: 321 }],
    [2, 0.785, { wall: 'butter', accent: 'orange', floors: 8, style: 'office', width: 16, depth: 14, height: 29, roof: 'roofSlab', seed: 322 }],
    [2, 1.029, { wall: 'lilac', accent: 'purple', floors: 7, style: 'apartment', width: 15, depth: 13, height: 26, roof: 'roofBlue', seed: 323 }],
    [3, 0.547, { wall: 'sky', accent: 'navy', floors: 7, style: 'apartment', width: 15, depth: 13, height: 24, roof: 'roofSlab', seed: 331 }],
    [3, 0.779, { wall: 'cream', accent: 'teal', floors: 8, style: 'office', width: 14, depth: 14, height: 28, roof: 'roofTeal', seed: 332 }],
    [3, 1.018, { wall: 'rose', accent: 'coral', floors: 6, style: 'apartment', width: 16, depth: 13, height: 22, roof: 'roofTerracotta', seed: 333 }],
  ];
  return rows.map(([quad, rel, o]) => ({
    quad,
    rel,
    r: FAR_FACE_R + o.depth / 2,
    trim: TRIM,
    cols: 5,
    shop: false,
    awning: false,
    blade: false,
    cacheKey: `far-${o.wall}-${o.style}`,
    ...o,
    wall: WALL[o.wall] || o.wall,
    accent: ACC[o.accent] || o.accent,
  }));
}

/**
 * BoxGeometry with faces re-ordered into 3 draw groups:
 *   group 0: front (+Z) → facade material 0
 *   group 1: three sides  → facade material 1
 *   group 2: roof/bottom  → roof material 2
 * Saves half the draw calls of a default 6-material box.
 */
function makeBuildingBoxGeometry(w, h, d) {
  const src = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  // Face order in BoxGeometry: +x, -x, +y, -y, +z, -z (6 vertices each)
  const order = [4, 0, 1, 5, 2, 3];
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const attr = src.attributes[name];
    const size = attr.itemSize;
    const arr = new Float32Array(36 * size);
    order.forEach((face, k) => {
      arr.set(attr.array.subarray(face * 6 * size, face * 6 * size + 6 * size), k * 6 * size);
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.clearGroups();
  out.addGroup(0, 6, 0);
  out.addGroup(6, 18, 1);
  out.addGroup(24, 12, 2);
  out.computeBoundingSphere();
  src.dispose();
  return out;
}

/* ------------------------------------------------------------------ */
/* City                                                                 */
/* ------------------------------------------------------------------ */

export class City {
  constructor(scene, palette, { quality = 'high' } = {}) {
    this.scene = scene;
    this.palette = palette;
    this.quality = quality;
    this.group = new THREE.Group();
    this.group.name = 'City';
    scene.add(this.group);
    this.swayItems = [];
    this.glows = [];
    this.ducks = [];
    this.flowerSpots = [];
    this.flowerColors = [0xff7aa8, 0xffd447, 0xff7a59, 0xfff8ec, 0xb28cff, 0xffa64d];
    this.facadeCache = new Map();
    this.signCache = new Map();
    this._glowTex = null;
    this.time = 0;

    this._buildGroundWorks();
    this._buildBuildings();
    this._buildPark();
    this._buildParkingLot();
    this._buildStreetTrees();
    this._buildPromenadeDetails();
    this._buildOuterTrees();
    this._buildFlowers();
  }

  /* --------------------------- ground works --------------------------- */

  _buildGroundWorks() {
    const p = this.palette;
    // Promenade ring in front of the shops (merged into two meshes)
    const promTex = cloneTex(p.textures.plazaTex, 9, 9);
    const promMat = new THREE.MeshStandardMaterial({ map: promTex, roughness: 0.9, color: 0xf7ecdb });
    const gapProm = 8.1 / 32.8;
    const gapStrip = 8.15 / 29.1;
    const promBatch = new GeometryBatch();
    const stripBatch = new GeometryBatch();
    const padBatch = new GeometryBatch();
    for (let q = 0; q < 4; q++) {
      const a0 = q * Q;
      const g1 = new THREE.RingGeometry(30.05, 35.75, 30, 1, a0 + gapProm, Q - gapProm * 2);
      g1.rotateX(-Math.PI / 2);
      promBatch.add(g1, promMat, { pos: [0, 0.032, 0] });
      const g2 = new THREE.RingGeometry(OUTER_WALK_OUTER + 0.02, 30.05, 26, 1, a0 + gapStrip, Q - gapStrip * 2);
      g2.rotateX(-Math.PI / 2);
      stripBatch.add(g2, p.grassPlain, { pos: [0, 0.012, 0] });
      // Connector pads from sidewalk to promenade
      const mid = a0 + 0.785;
      const cp = polarXZ(mid, 28.95, 0.095);
      padBatch.addRoundedBox(2.6, 0.18, 2.75, 0.1, p.curbCream, { pos: [cp.x, cp.y, cp.z], rot: [0, mid + GT, 0] });
    }
    this.group.add(promBatch.build({ castShadow: false, receiveShadow: true, name: 'Promenade' }));
    this.group.add(stripBatch.build({ castShadow: false, receiveShadow: true, name: 'PromenadeLawnStrip' }));
    this.group.add(padBatch.build({ castShadow: false, receiveShadow: true, name: 'PromenadeConnectors' }));
  }

  /* --------------------------- buildings ------------------------------ */

  _getFacadeMats(spec) {
    const key = spec.cacheKey || `b-${spec.seed}`;
    if (this.facadeCache.has(key)) return this.facadeCache.get(key);
    const cacheable = Boolean(spec.cacheKey);
    const tex = makeFacadeTextures({
      wall: spec.wall,
      trim: spec.trim,
      accent: spec.accent,
      style: spec.style,
      floors: spec.floors,
      cols: spec.cols,
      sign: spec.sign || '',
      seed: spec.seed,
      shop: spec.shop,
    });
    const mats = {
      front: new THREE.MeshStandardMaterial({ map: tex.front, roughness: 0.88 }),
      side: new THREE.MeshStandardMaterial({ map: tex.side, roughness: 0.88 }),
    };
    if (cacheable) this.facadeCache.set(key, mats);
    return mats;
  }

  _getSignMat(text, bg) {
    const key = `${text}-${bg}`;
    if (this.signCache.has(key)) return this.signCache.get(key);
    const tex = makeRoundedSignTexture({ text, bg, fg: '#ffffff', w: 256, h: 128 });
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide });
    this.signCache.set(key, mat);
    return mat;
  }

  _createBuilding(spec) {
    const p = this.palette;
    const { width: w, depth: d, height: h, floors, seed } = spec;
    const rng = mulberry32(seed * 13 + 7);
    const angle = spec.quad * Q + spec.rel;
    const far = Boolean(spec.cacheKey);
    // Only the front row (r < 50) sits inside the sun shadow frustum.
    const casts = spec.r < 50;
    const group = new THREE.Group();
    group.position.copy(polarXZ(angle, spec.r, 0.02));
    group.rotation.y = inwardYaw(angle);
    group.name = spec.sign || `Building-${seed}`;

    const mats = this._getFacadeMats(spec);
    const roofMat = p[spec.roof] || p.roofSlab;
    const box = new THREE.Mesh(makeBuildingBoxGeometry(w, h, d), [mats.front, mats.side, roofMat]);
    box.position.y = h / 2;
    box.castShadow = casts;
    box.receiveShadow = true;
    group.add(box);

    // ---- Rooftop clutter (only two materials: roofMat + curbCream) ----
    const roofBatch = new GeometryBatch();
    const topY = h + 0.1;
    if (far) {
      // Simple silhouette roof for the distant skyline row
      roofBatch.addBox(w + 0.24, 0.42, d + 0.24, roofMat, { pos: [0, h + 0.1, 0] });
      roofBatch.addRoundedBox(2.6, 1.1, 2.2, 0.1, p.curbCream, {
        pos: [(rng() > 0.5 ? 1 : -1) * w * 0.16, topY + 0.5, -d * 0.1],
      });
      group.add(roofBatch.build({ castShadow: false, receiveShadow: false, name: 'RoofDetails' }));
    } else {
      const parH = 0.46;
      roofBatch.addBox(w + 0.12, parH, 0.3, roofMat, { pos: [0, h + parH / 2, d / 2 - 0.08] });
      roofBatch.addBox(w + 0.12, parH, 0.3, roofMat, { pos: [0, h + parH / 2, -d / 2 + 0.08] });
      roofBatch.addBox(0.3, parH, d + 0.12, roofMat, { pos: [w / 2 - 0.08, h + parH / 2, 0] });
      roofBatch.addBox(0.3, parH, d + 0.12, roofMat, { pos: [-w / 2 + 0.08, h + parH / 2, 0] });

      const addAC = (x, z, rot = 0) => {
        roofBatch.addRoundedBox(1.3, 0.8, 1.0, 0.08, p.curbCream, { pos: [x, topY + 0.4, z], rot: [0, rot, 0] });
        roofBatch.addCylinder(0.34, 0.34, 0.06, roofMat, { pos: [x, topY + 0.83, z], segments: 12 });
      };

      if (spec.style === 'shop') {
        addAC(w * 0.24, d * 0.18, rng() * 0.4);
        roofBatch.addRoundedBox(1.9, 1.3, 1.6, 0.08, p.curbCream, { pos: [-w * 0.2, topY + 0.65, -d * 0.06] });
        roofBatch.addRoundedBox(2.1, 0.14, 1.8, 0.05, roofMat, { pos: [-w * 0.2, topY + 1.36, -d * 0.06] });
        if (seed % 2 === 0) {
          roofBatch.addRoundedBox(1.6, 0.9, 0.3, 0.06, roofMat, { pos: [w * 0.05, topY + 0.6, -d * 0.3] });
        }
      } else if (spec.style === 'office') {
        addAC(-w * 0.22, -d * 0.12, 0);
        addAC(w * 0.08, -d * 0.12, 0);
        roofBatch.addRoundedBox(2.4, 1.4, 2.0, 0.08, p.curbCream, { pos: [w * 0.16, topY + 0.7, d * 0.16] });
        roofBatch.addBeam(new THREE.Vector3(-w * 0.26, topY, d * 0.2), new THREE.Vector3(-w * 0.26, topY + 3.0, d * 0.2), 0.06, roofMat);
        roofBatch.addBeam(new THREE.Vector3(-w * 0.26 - 0.5, topY + 2.4, d * 0.2), new THREE.Vector3(-w * 0.26 + 0.5, topY + 2.4, d * 0.2), 0.04, roofMat);
        roofBatch.addSphere(0.11, roofMat, { pos: [-w * 0.26, topY + 3.06, d * 0.2], segments: 8 });
      } else {
        // Apartments / hotels: water tank, access hut, AC
        const tx = -w * 0.24;
        const tz = d * 0.14;
        for (const [lx, lz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
          roofBatch.addBeam(new THREE.Vector3(tx + lx, topY, tz + lz), new THREE.Vector3(tx + lx, topY + 1.15, tz + lz), 0.055, roofMat);
        }
        roofBatch.addCylinder(0.86, 0.86, 1.4, p.curbCream, { pos: [tx, topY + 1.85, tz], segments: 14 });
        roofBatch.addCylinder(0.94, 0.94, 0.1, roofMat, { pos: [tx, topY + 2.58, tz], segments: 14 });
        roofBatch.addCylinder(0.05, 0.92, 0.4, roofMat, { pos: [tx, topY + 2.82, tz], segments: 14 });
        roofBatch.addRoundedBox(2.0, 1.35, 1.8, 0.08, p.curbCream, { pos: [w * 0.2, topY + 0.675, -d * 0.06] });
        roofBatch.addRoundedBox(2.2, 0.14, 2.0, 0.05, roofMat, { pos: [w * 0.2, topY + 1.4, -d * 0.06] });
        addAC(w * 0.14, d * 0.28, rng() * 0.3);
        if (floors >= 6) {
          roofBatch.addBeam(new THREE.Vector3(w * 0.3, topY, d * 0.24), new THREE.Vector3(w * 0.3, topY + 2.8, d * 0.24), 0.055, roofMat);
          roofBatch.addBeam(new THREE.Vector3(w * 0.3 - 0.45, topY + 2.2, d * 0.24), new THREE.Vector3(w * 0.3 + 0.45, topY + 2.2, d * 0.24), 0.035, roofMat);
          roofBatch.addSphere(0.1, roofMat, { pos: [w * 0.3, topY + 2.86, d * 0.24], segments: 8 });
        }
      }
      group.add(roofBatch.build({ castShadow: casts, receiveShadow: casts, name: 'RoofDetails' }));
    }

    // ---- 3D striped awning (+ hanging blade-sign brackets) for shops ----
    if (spec.awning) {
      const stripeMat = new THREE.MeshStandardMaterial({
        map: makeStripeTexture(spec.accent, '#fff8ea', 10),
        roughness: 0.85,
        side: THREE.DoubleSide,
      });
      const aw = new GeometryBatch();
      const awW = w * 0.72;
      const ay = h * 0.255;
      aw.add(new THREE.BoxGeometry(awW, 0.07, 0.92), stripeMat, { pos: [0, ay, d / 2 + 0.38], rot: [0.34, 0, 0] });
      aw.add(new THREE.BoxGeometry(awW, 0.16, 0.06), stripeMat, { pos: [0, ay - 0.19, d / 2 + 0.81] });
      for (const sx of [-1, 1]) {
        aw.addBeam(
          new THREE.Vector3(sx * (awW / 2 - 0.08), ay - 0.02, d / 2 + 0.02),
          new THREE.Vector3(sx * (awW / 2 - 0.08), ay - 0.16, d / 2 + 0.78),
          0.02,
          p.metalDark,
        );
      }
      if (spec.blade && spec.sign) {
        const sy = spec.shop ? h * 0.365 : h * 0.37;
        for (const sx of [-1, 1]) {
          const x = sx * (w / 2 - 0.28);
          aw.addBeam(new THREE.Vector3(x, sy + 0.42, d / 2 - 0.02), new THREE.Vector3(x, sy + 0.42, d / 2 + 1.28), 0.03, p.metalDark);
          aw.addBeam(new THREE.Vector3(x, sy + 0.42, d / 2 + 1.1), new THREE.Vector3(x, sy + 0.35, d / 2 + 1.1), 0.018, p.metalDark);
        }
      }
      group.add(aw.build({ castShadow: casts, receiveShadow: casts, name: 'Awning' }));
    }

    if (spec.blade && spec.sign) {
      const signMat = this._getSignMat(spec.sign, spec.accent);
      const sy = spec.shop ? h * 0.365 : h * 0.37;
      const signGeo = new THREE.PlaneGeometry(1.4, 0.7);
      const signMesh = new THREE.Mesh(signGeo, signMat);
      signMesh.position.set(w / 2 - 0.28, sy, d / 2 + 0.74);
      signMesh.rotation.y = Math.PI / 2;
      group.add(signMesh);
      const backSign = new THREE.Mesh(signGeo, signMat);
      backSign.position.set(-(w / 2 - 0.28), sy, d / 2 + 0.74);
      backSign.rotation.y = Math.PI / 2;
      group.add(backSign);
    }

    this.group.add(group);
    return group;
  }

  _buildBuildings() {
    const all = [...frontSpecs(), ...backSpecs(), ...farSpecs()];
    this.buildings = all.map((spec) => this._createBuilding(spec));
  }

  /* ------------------------------ park -------------------------------- */

  _buildPark() {
    const p = this.palette;
    const aP = Q + 0.788;
    const rP = 49.0;
    const group = new THREE.Group();
    group.name = 'PocketPark';
    group.position.copy(polarXZ(aP, rP, 0));
    group.rotation.y = aP + GT; // local +X = tangent, local +Z = outward radial
    this.group.add(group);
    this.parkGroup = group;
    this.parkAngle = aP;

    const toWorld = (lx, lz, y = 0) => {
      const wp = localPolar(aP, rP, lx, lz, y);
      return wp;
    };

    // Lawn
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(1, 40), p.grassPlain);
    lawn.rotation.x = -Math.PI / 2;
    lawn.scale.set(7.65, 12.2, 1);
    lawn.position.y = 0.02;
    lawn.receiveShadow = true;
    group.add(lawn);
    // Slightly raised border around lawn
    const border = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 5, 44), p.curbCream);
    border.rotation.x = -Math.PI / 2;
    border.scale.set(7.7, 12.22, 1.6);
    border.position.y = 0.04;
    group.add(border);

    // Winding footpath from the promenade to the pond
    const pathMat = new THREE.MeshStandardMaterial({
      map: cloneTex(p.textures.sidewalkTex, 1.5, 6),
      roughness: 0.92,
      side: THREE.DoubleSide,
      color: 0xfff3df,
    });
    const pathGeo = makeRibbonGeometry(
      [
        [0.0, -13.4],
        [0.4, -11.2],
        [1.2, -8.6],
        [0.5, -6.0],
        [-0.5, -3.6],
        [0.2, -1.2],
        [0.4, 0.4],
      ],
      2.3,
    );
    const path = new THREE.Mesh(pathGeo, pathMat);
    path.position.y = 0.075;
    path.receiveShadow = true;
    group.add(path);

    // Pond
    const pondX = 0.9;
    const pondZ = 2.9;
    const pondFloor = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshStandardMaterial({ color: 0x2b7fb5, roughness: 0.8 }));
    pondFloor.rotation.x = -Math.PI / 2;
    pondFloor.scale.set(4.25, 3.0, 1);
    pondFloor.position.set(pondX, 0.065, pondZ);
    pondFloor.receiveShadow = true;
    group.add(pondFloor);

    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 36), p.water);
    water.rotation.x = -Math.PI / 2;
    water.scale.set(4.2, 2.95, 1);
    water.position.set(pondX, 0.085, pondZ);
    group.add(water);
    this.parkWater = water;

    const pondRim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.085, 6, 40), p.curbCream);
    pondRim.rotation.x = -Math.PI / 2;
    pondRim.scale.set(4.28, 3.03, 1.7);
    pondRim.position.set(pondX, 0.1, pondZ);
    pondRim.castShadow = false;
    pondRim.receiveShadow = true;
    group.add(pondRim);

    // Stepping stones & lily pads
    const deco = new GeometryBatch();
    for (let i = 0; i < 4; i++) {
      deco.addCylinder(0.42 - i * 0.03, 0.44 - i * 0.03, 0.07, p.stone, {
        pos: [0.35 + i * 0.1, 0.11, 0.2 - i * 0.62], // approach to the dock
        segments: 9,
      });
    }
    const padGeo = new THREE.CylinderGeometry(1, 1, 0.025, 12);
    for (let i = 0; i < 8; i++) {
      const aa = i * 2.35 + 0.4;
      const rr = 0.45 + (i % 3) * 0.18;
      deco.add(padGeo, p.lilyPad, {
        pos: [pondX + Math.cos(aa) * 3.2 * rr, 0.115, pondZ + Math.sin(aa) * 2.2 * rr],
        scale: [0.24 + (i % 3) * 0.04, 1, 0.24 + (i % 3) * 0.04],
      });
      if (i % 3 === 1) {
        deco.add(new THREE.ConeGeometry(0.12, 0.2, 6), i % 2 ? p.flowerPink : p.flowerWhite, {
          pos: [pondX + Math.cos(aa) * 3.2 * rr, 0.23, pondZ + Math.sin(aa) * 2.2 * rr],
        });
      }
    }
    // Wooden dock
    for (let i = 0; i < 5; i++) {
      deco.addRoundedBox(0.44, 0.08, 0.62, 0.03, i % 2 === 0 ? p.wood : p.woodDark, {
        pos: [0.45, 0.15, -0.35 + i * 0.64],
      });
    }
    for (const sx of [-0.55, 0.55]) {
      for (const zz of [-0.2, 1.3, 2.85]) {
        deco.addCylinder(0.06, 0.06, 0.34, p.woodDark, { pos: [0.45 + sx, 0.14, zz], segments: 7 });
      }
    }
    group.add(deco.build({ castShadow: true, receiveShadow: true, name: 'ParkDeco' }));

    // Little ducks swimming in circles (each a single vertex-coloured mesh)
    const duckMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });
    const duckGeoCache = {};
    const makeDuckGeo = (bodyColor) => {
      if (duckGeoCache[bodyColor]) return duckGeoCache[bodyColor];
      const parts = [];
      const add = (geo, color, pos, scale, rot) => parts.push(coloredPart(geo, color, pos, scale, rot));
      add(new THREE.SphereGeometry(0.28, 12, 9), bodyColor, [0, 0.16, 0], [1.0, 0.72, 1.35]);
      add(new THREE.ConeGeometry(0.14, 0.34, 6), bodyColor, [0, 0.28, -0.34], [1, 1, 1], [-2.2, 0, 0]);
      add(new THREE.SphereGeometry(0.16, 12, 9), bodyColor, [0, 0.46, 0.25]);
      add(new THREE.ConeGeometry(0.07, 0.21, 6), 0xff7a45, [0, 0.43, 0.44], [1, 1, 1], [Math.PI / 2, 0, 0]);
      add(new THREE.SphereGeometry(0.026, 6, 5), 0x1f2530, [0.1, 0.5, 0.35]);
      add(new THREE.SphereGeometry(0.026, 6, 5), 0x1f2530, [-0.1, 0.5, 0.35]);
      const merged = mergeGeometries(parts, false);
      merged.computeBoundingSphere();
      duckGeoCache[bodyColor] = merged;
      return merged;
    };
    const makeDuck = (phase, orbitR, speed, bodyColor) => {
      const duck = new THREE.Mesh(makeDuckGeo(bodyColor), duckMat);
      duck.castShadow = true;
      duck.userData = { phase, orbitR, speed, pondX, pondZ };
      group.add(duck);
      this.ducks.push(duck);
    };
    makeDuck(0.0, 0.62, 0.16, 0xfffdf6);
    makeDuck(2.4, 0.42, -0.13, 0xffdf6b);
    makeDuck(4.3, 0.7, 0.11, 0xfffdf6);

    // Trees, benches, lamps and bushes
    const treeDefs = [
      [-5.3, -6.6, 6.0, 'leafGreen', null, 'trunk'],
      [5.2, -7.2, 5.4, 'leafLight', 'leafBlossom', 'trunk'],
      [-5.4, 5.0, 6.5, 'leafDeep', null, 'trunk'],
      [5.6, 6.0, 5.6, 'leafTeal', 'leafBlossom', 'trunkLight'],
      [-3.7, 10.0, 5.8, 'leafLight', null, 'trunk'],
      [3.8, 10.3, 6.2, 'leafGreen', 'leafAutumn', 'trunk'],
      [-6.1, -0.5, 4.9, 'leafTeal', null, 'trunk'],
      [6.0, -1.0, 5.1, 'leafGreen', null, 'trunk'],
    ];
    treeDefs.forEach(([lx, lz, h, leaf, blossom, trunk], i) => {
      const tree = createTree(p, {
        height: h,
        leafMat: p[leaf],
        blossomMat: blossom ? p[blossom] : null,
        trunkMat: p[trunk],
        seed: 40 + i,
        scale: 0.92,
      });
      tree.group.position.set(lx, 0.03, lz);
      tree.group.rotation.y = i * 1.1;
      group.add(tree.group);
      this.swayItems.push({ canopy: tree.canopy, phase: i * 1.3 + 0.5, amp: 0.028, speed: 0.82 + (i % 3) * 0.07 });
    });

    const batch = new GeometryBatch();
    const glowBatch = new GeometryBatch();
    const bushSpots = [
      [-6.8, -8.5, 0.62], [-4.0, -10.2, 0.5], [4.4, -10.0, 0.55], [6.8, -8.2, 0.6],
      [6.9, 2.0, 0.5], [6.5, 8.5, 0.58], [-6.4, 8.4, 0.55], [-2.2, 11.4, 0.52],
      [-3.2, -1.0, 0.42], [4.9, 1.0, 0.4], [-5.2, 2.6, 0.36], [2.4, -5.4, 0.38],
    ];
    bushSpots.forEach(([lx, lz, s], i) => {
      batchBush(batch, i % 2 === 0 ? p.hedge : p.hedgeLight, [lx, 0.02, lz], s, 70 + i);
    });

    // Benches facing the pond
    const benchDefs = [
      [-2.7, -3.4, 0.75],
      [4.2, -2.5, -0.55],
      [-0.8, 6.7, 0.15],
    ];
    for (const [lx, lz, lyaw] of benchDefs) {
      batchBench(batch, p, [lx, 0.04, lz], lyaw, 0.88);
    }
    // Park lamps
    for (const [lx, lz] of [[-2.6, -8.9], [2.6, -1.7], [-1.9, 6.1]]) {
      batchParkLamp(batch, glowBatch, p, [lx, 0.04, lz]);
    }
    group.add(batch.build({ castShadow: true, receiveShadow: true, name: 'ParkProps' }));
    group.add(glowBatch.build({ castShadow: false, receiveShadow: false, name: 'ParkLampGlobes' }));

    // Entrance sign
    const signTex = makeRoundedSignTexture({ text: '口袋公园', bg: '#2f9b60', fg: '#fff9e8', sub: 'POCKET PARK', w: 320, h: 150 });
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.65, side: THREE.DoubleSide });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.03), signMat);
    sign.position.set(0.0, 2.75, -13.0);
    sign.rotation.y = Math.PI; // face inward toward the promenade
    group.add(sign);
    const signPosts = new GeometryBatch();
    for (const sx of [-0.85, 0.85]) {
      signPosts.addCylinder(0.07, 0.08, 3.2, p.woodDark, { pos: [sx, 1.6, -13.06], segments: 8 });
    }
    signPosts.addRoundedBox(2.5, 0.16, 0.16, 0.05, p.woodDark, { pos: [0, 3.32, -13.06] });
    group.add(signPosts.build({ castShadow: true, receiveShadow: true, name: 'ParkSignPosts' }));

    // Flowers along the pond and lawn edges
    const rng = mulberry32(555);
    const spotDefs = [
      [-4.4, -2.1], [-4.8, 1.8], [5.9, 2.2], [5.2, 8.0], [-4.7, 7.6],
      [-2.9, 9.7], [1.8, 11.0], [6.2, -4.5], [-5.9, -4.2], [-1.2, -5.2],
      [3.1, -4.2], [2.0, 7.8], [-4.7, 4.3], [4.9, 4.2],
    ];
    for (const [cx, cz] of spotDefs) {
      for (let i = 0; i < 5; i++) {
        const ang = rng() * TAU;
        const rr = rng() * 0.8;
        const wp = toWorld(cx + Math.cos(ang) * rr, cz + Math.sin(ang) * rr, 0.03);
        this.flowerSpots.push({ x: wp.x, y: wp.y, z: wp.z, scale: 0.85 + rng() * 0.5 });
      }
    }
  }

  _queueGlow(pos, scale, opacity) {
    if (!this._glowTex) {
      this._glowTex = makeGlowTexture(128, 'rgba(255,244,205,1)', 'rgba(255,214,120,0.45)');
    }
    const mat = new THREE.SpriteMaterial({
      map: this._glowTex,
      color: 0xffe3a0,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.setScalar(scale);
    this.group.add(sprite);
    this.glows.push({ sprite, base: opacity, phase: Math.random() * TAU });
  }

  /* --------------------------- parking lot ---------------------------- */

  _buildParkingLot() {
    const p = this.palette;
    const aP = Math.PI + 0.790;
    const rP = 60.5;
    const group = new THREE.Group();
    group.name = 'ParkingLot';
    group.position.copy(polarXZ(aP, rP, 0));
    group.rotation.y = aP + GT; // local +X tangent, +Z outward
    this.group.add(group);

    const lotW = 22.6;
    const lotD = 15.6;
    const asphaltMat = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.asphaltTex, 6, 4), roughness: 0.95 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(lotW, 0.06, lotD), asphaltMat);
    slab.position.y = 0.03;
    slab.receiveShadow = true;
    group.add(slab);

    // Driveway from the promenade gap to the lot
    const aDrive = Math.PI + 0.793;
    const driveStart = 35.85;
    const driveEnd = BACK_FACE_R + 0.2;
    const dLen = driveEnd - driveStart;
    const drive = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.07, dLen), asphaltMat);
    const dc = polarXZ(aDrive, (driveStart + driveEnd) / 2, 0.05);
    drive.position.set(dc.x, 0.045, dc.z);
    drive.rotation.y = aDrive + GT;
    drive.receiveShadow = true;
    this.group.add(drive);

    const paint = new GeometryBatch();
    // Stall dividers: rows along both long sides of the lot
    for (const rowZ of [-5.0, 5.0]) {
      for (let i = 0; i <= 8; i++) {
        const x = -9.6 + i * 2.4;
        paint.addBox(0.1, 0.02, 4.6, p.paint, { pos: [x, 0.072, rowZ] });
      }
      paint.addBox(19.3, 0.02, 0.1, p.paint, { pos: [0, 0.072, rowZ + (rowZ > 0 ? 2.32 : -2.32)] });
    }
    // Dashed centre line of the driving aisle
    for (let x = -8.4; x <= 8.4; x += 3.2) paint.addBox(1.3, 0.02, 0.12, p.paintWarm, { pos: [x, 0.072, 0] });
    group.add(paint.build({ castShadow: false, receiveShadow: true, name: 'ParkingPaint' }));

    // Driveway edge lines connecting the promenade to the lot
    const drivePaint = new GeometryBatch();
    for (const sx of [-1, 1]) {
      const ep = localPolar(aDrive, (driveStart + driveEnd) / 2, sx * 2.7, 0, 0.088);
      drivePaint.addBox(0.12, 0.02, dLen - 3.0, p.paint, { pos: [ep.x, ep.y, ep.z], rot: [0, aDrive + GT, 0] });
    }
    this.group.add(drivePaint.build({ castShadow: false, receiveShadow: true, name: 'DrivewayPaint' }));

    // Parked cars batched by material
    const buckets = new Map();
    const getBatch = (mat) => {
      if (!buckets.has(mat)) buckets.set(mat, new GeometryBatch());
      return buckets.get(mat);
    };
    const carColors = ['#ff6b6b', '#4dabf7', '#ffd43b', '#63e6be', '#ffa94d', '#b197fc', '#f8f9fa', '#ff8fab'].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.15 }),
    );
    const addCar = (x, z, yaw, bodyMat) => {
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const tr = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
      const rot = [0, yaw, 0];
      const B = getBatch(bodyMat);
      const D = getBatch(p.black);
      const G = getBatch(p.glassDark);
      const L = getBatch(p.emissiveWarm);
      const T = getBatch(p.emissiveRed);
      B.addRoundedBox(1.78, 0.56, 3.65, 0.22, bodyMat, { pos: tr(0, 0.63, 0), rot });
      G.addRoundedBox(1.52, 0.48, 1.95, 0.2, p.glassDark, { pos: tr(0, 1.11, -0.16), rot });
      B.addRoundedBox(1.38, 0.12, 1.5, 0.05, bodyMat, { pos: tr(0, 1.37, -0.18), rot });
      for (const wx of [-0.88, 0.88]) {
        for (const wz of [-1.16, 1.18]) {
          D.add(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), p.black, {
            pos: tr(wx, 0.34, wz),
            rot: [0, yaw, Math.PI / 2],
          });
          B.add(new THREE.CylinderGeometry(0.17, 0.17, 0.24, 10), bodyMat === carColors[6] ? p.metalLight : p.metalLight, {
            pos: tr(wx * 1.02, 0.34, wz),
            rot: [0, yaw, Math.PI / 2],
          });
        }
      }
      L.addRoundedBox(0.34, 0.14, 0.08, 0.03, p.emissiveWarm, { pos: tr(-0.55, 0.66, 1.82), rot });
      L.addRoundedBox(0.34, 0.14, 0.08, 0.03, p.emissiveWarm, { pos: tr(0.55, 0.66, 1.82), rot });
      T.addRoundedBox(0.34, 0.13, 0.08, 0.03, p.emissiveRed, { pos: tr(-0.55, 0.68, -1.82), rot });
      T.addRoundedBox(0.34, 0.13, 0.08, 0.03, p.emissiveRed, { pos: tr(0.55, 0.68, -1.82), rot });
    };
    // Stalls: top row center z=+5.0 (cars face outward/inward depending on yaw); bottom row z=-5.0
    const xs = [-8.4, -6.0, -3.6, -1.2, 1.2, 3.6, 6.0, 8.4];
    const layout = [
      [0, 0], [1, 4], [3, 1], [4, 6], [6, 2],
      [9, 3], [11, 7], [12, 5],
    ];
    layout.forEach(([idx, colorIdx], i) => {
      const top = idx < 8;
      const col = idx % 8;
      const z = top ? 5.0 : -5.0;
      addCar(xs[col], z, top ? 0 : Math.PI, carColors[colorIdx]);
    });
    // Extra car entering on the driveway
    addCar(-6.7, 0.6, 0, carColors[4]);
    for (const [mat, batch] of buckets) {
      group.add(batch.build({ castShadow: true, receiveShadow: false, name: 'ParkedCars' }));
    }

    // Little ticket booth + hedge border
    const booth = new GeometryBatch();
    booth.addRoundedBox(1.9, 2.3, 1.9, 0.1, p.curbCream, { pos: [11.9, 1.15, -5.6] });
    booth.addRoundedBox(2.25, 0.2, 2.25, 0.08, p.roofTeal, { pos: [11.9, 2.42, -5.6] });
    booth.addRoundedBox(1.2, 0.75, 2.0, 0.06, p.glassDark, { pos: [11.9, 1.5, -5.6] });
    booth.addRoundedBox(1.4, 0.5, 0.08, 0.03, p.coral, { pos: [11.9, 2.8, -5.6] });
    for (const zz of [-7.5, 7.5]) {
      booth.addRoundedBox(lotW - 0.4, 0.7, 0.8, 0.15, p.hedge, { pos: [0, 0.38, zz] });
    }
    for (const xx of [-11.3, 11.3]) {
      if (xx < 0) booth.addRoundedBox(0.8, 0.7, lotD - 1.6, 0.15, p.hedgeLight, { pos: [xx, 0.38, 0] });
    }
    group.add(booth.build({ castShadow: true, receiveShadow: true, name: 'ParkingBooth' }));

    // Parking sign facing the inner end of the lot
    const pTex = makeTrafficSignTexture('parking');
    const pMat = new THREE.MeshBasicMaterial({ map: pTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide });
    const pSign = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), pMat);
    pSign.position.set(3.5, 2.5, -6.6);
    pSign.rotation.y = Math.PI;
    group.add(pSign);
    const post = new GeometryBatch();
    post.addCylinder(0.055, 0.065, 3.0, p.metalLight, { pos: [3.5, 1.5, -6.66], segments: 8 });
    // Lot lamps
    for (const [lx, lz] of [[-11.9, -7.2], [11.9, 7.2]]) {
      post.addCylinder(0.07, 0.1, 4.6, p.metalDark, { pos: [lx, 2.3, lz], segments: 8 });
      post.addRoundedBox(0.36, 0.14, 0.8, 0.06, p.metalDark, { pos: [lx, 4.62, lz - 0.25] });
    }
    group.add(post.build({ castShadow: true, receiveShadow: true, name: 'ParkingPosts' }));
    const glowBatch = new GeometryBatch();
    for (const [lx, lz] of [[-11.9, -7.4], [11.9, 7.0]]) {
      glowBatch.addRoundedBox(0.26, 0.07, 0.55, 0.03, p.emissiveWarm, { pos: [lx, 4.53, lz], rot: [0, 0, 0] });
    }
    group.add(glowBatch.build({ castShadow: false, receiveShadow: false, name: 'ParkingLights' }));
  }

  /* --------------------------- street trees --------------------------- */

  _buildStreetTrees() {
    const p = this.palette;
    const leafCycle = ['leafGreen', 'leafLight', 'leafTeal', 'leafGreen', 'leafBlossom', 'leafLight'];
    let n = 0;
    for (let q = 0; q < 4; q++) {
      const a0 = q * Q;
      const rels = [0.50, 0.66, 0.91, 1.07];
      rels.forEach((rel, i) => {
        const a = a0 + rel;
        const h = 4.4 + ((q * 4 + i) % 4) * 0.35;
        const leafKey = leafCycle[(q * 3 + i * 2) % leafCycle.length];
        const blossomKey = leafKey === 'leafBlossom' ? null : (q + i) % 5 === 0 ? 'leafBlossom' : (q + i) % 7 === 3 ? 'leafAutumn' : null;
        const tree = createTree(p, {
          height: h,
          leafMat: p[leafKey === 'leafBlossom' ? 'leafGreen' : leafKey],
          blossomMat: blossomKey ? p[blossomKey] : leafKey === 'leafBlossom' ? p.leafBlossom : null,
          trunkMat: p.trunk,
          seed: 300 + n,
          scale: 0.95,
        });
        const pos = polarXZ(a, 28.95, 0.02);
        tree.group.position.copy(pos);
        tree.group.rotation.y = n * 0.9;
        this.group.add(tree.group);
        this.swayItems.push({ canopy: tree.canopy, phase: n * 1.17, amp: 0.026, speed: 0.8 + (n % 4) * 0.06 });
        n++;
      });
    }
  }

  _buildPromenadeDetails() {
    const p = this.palette;
    // Café terrace in front of the coffee shop
    const cafeBatch = new GeometryBatch();
    const stripes = [p.coral, p.curbCream, p.roofTeal, p.gold];
    const umbrellas = [
      [0.335, 33.45, 0],
      [0.405, 32.9, 1],
      [0.475, 33.55, 2],
      [1.19, 33.2, 3],
      [1.95, 33.15, 0],
      [2.82, 33.2, 2],
      [3.57, 33.3, 2],
      [4.22, 33.2, 1],
    ];
    umbrellas.forEach(([rel, r, ci], i) => {
      const q = Math.floor(rel / Q);
      const a = q * Q + (rel - q * Q);
      const base = polarXZ(a, r, 0.04);
      const yaw = a + GT;
      // pole & canopy
      cafeBatch.addCylinder(0.035, 0.04, 2.35, p.metalLight, { pos: [base.x, base.y + 1.175, base.z], segments: 7 });
      cafeBatch.add(new THREE.ConeGeometry(1.3, 0.52, 8), stripes[ci % stripes.length], {
        pos: [base.x, base.y + 2.42, base.z],
        rot: [0, i * 0.5, 0],
      });
      cafeBatch.addSphere(0.07, p.metalLight, { pos: [base.x, base.y + 2.72, base.z], segments: 6 });
      // table
      cafeBatch.addCylinder(0.48, 0.48, 0.06, p.white, { pos: [base.x, base.y + 0.76, base.z], segments: 14 });
      cafeBatch.addCylinder(0.04, 0.07, 0.74, p.metalDark, { pos: [base.x, base.y + 0.37, base.z], segments: 7 });
      cafeBatch.addCylinder(0.32, 0.36, 0.05, p.metalDark, { pos: [base.x, base.y + 0.03, base.z], segments: 10 });
      // two chairs per table
      for (const side of [-1, 1]) {
        const ang = a + side * (0.9 / r); // offset along tangent
        const cp = polarXZ(ang, r + side * 0.12, 0.04);
        const cr = localPolar(a, r, 0, 0, 0);
        const cw = polarXZ(ang, r, 0.04);
        const cyaw = Math.atan2(base.x - cw.x, base.z - cw.z);
        // seat
        cafeBatch.addRoundedBox(0.48, 0.07, 0.46, 0.04, p.wood, { pos: [cw.x, cw.y + 0.45, cw.z], rot: [0, cyaw, 0] });
        // legs
        for (const [lx, lz] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) {
          const wx = cw.x + lx * Math.cos(cyaw) + lz * Math.sin(cyaw);
          const wz = cw.z - lx * Math.sin(cyaw) + lz * Math.cos(cyaw);
          cafeBatch.addCylinder(0.025, 0.025, 0.44, p.metalDark, { pos: [wx, cw.y + 0.22, wz], segments: 6 });
        }
        // backrest
        const bx = cw.x - Math.sin(cyaw) * 0.22;
        const bz = cw.z - Math.cos(cyaw) * 0.22;
        cafeBatch.addRoundedBox(0.48, 0.42, 0.06, 0.03, p.wood, { pos: [bx, cw.y + 0.72, bz], rot: [0.08, cyaw, 0] });
      }
    });
    // Promenade benches facing outward toward the road
    for (const [q, rel] of [[0, 0.72], [1, 0.40], [2, 0.72], [3, 0.74], [3, 1.28]]) {
      const a = q * Q + rel;
      const pos = polarXZ(a, 33.9, 0.035);
      // facing inward (toward roundabout): local +Z points inward
      batchBench(cafeBatch, p, [pos.x, pos.y, pos.z], inwardYaw(a), 0.85);
    }
    this.group.add(cafeBatch.build({ castShadow: true, receiveShadow: true, name: 'PromenadeProps' }));

    // Welcome arch on the east shopping street
    const aArch = 0.785;
    const archBatch = new GeometryBatch();
    const postDefs = [-2.6, 2.6];
    for (const off of postDefs) {
      const wp = localPolar(aArch, 30.55, off, 0, 0.03);
      archBatch.addCylinder(0.14, 0.18, 4.3, p.roofTeal, { pos: [wp.x, wp.y + 2.15, wp.z], segments: 10 });
      archBatch.addCylinder(0.26, 0.3, 0.34, p.curbCream, { pos: [wp.x, wp.y + 0.17, wp.z], segments: 10 });
      archBatch.addSphere(0.22, p.gold, { pos: [wp.x, wp.y + 4.42, wp.z], segments: 10 });
    }
    const beamPos = polarXZ(aArch, 30.55, 4.15);
    archBatch.addRoundedBox(5.9, 0.3, 0.32, 0.08, p.roofTeal, { pos: [beamPos.x, beamPos.y, beamPos.z], rot: [0, inwardYaw(aArch), 0] });
    // bunting flags under the beam
    for (let i = 0; i < 9; i++) {
      const lx = -2.2 + i * 0.55;
      const fp = localPolar(aArch, 30.55, lx, 0, 3.72 - Math.abs(i - 4) * 0.035);
      archBatch.add(new THREE.ConeGeometry(0.16, 0.36, 4), [p.coral, p.gold, p.roofTeal, p.white, p.flowerPink][i % 5], {
        pos: [fp.x, fp.y, fp.z],
        rot: [Math.PI, inwardYaw(aArch), 0],
      });
    }
    this.group.add(archBatch.build({ castShadow: true, receiveShadow: true, name: 'WelcomeArch' }));

    const archTex = makeRoundedSignTexture({ text: '鹈鹕步行街', bg: '#0f9b96', fg: '#fff8e8', sub: 'PELICAN STREET', w: 512, h: 160 });
    const archMat = new THREE.MeshStandardMaterial({ map: archTex, roughness: 0.6, side: THREE.DoubleSide });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 1.15), archMat);
    const bp = polarXZ(aArch, 30.36, 4.0);
    banner.position.copy(bp);
    banner.rotation.y = inwardYaw(aArch); // face toward the roundabout
    this.group.add(banner);
  }

  /* ----------------------------- outer trees -------------------------- */

  _buildOuterTrees() {
    const p = this.palette;
    const rng = mulberry32(909);
    const spots = [];
    // Alley trees between front and back rows
    for (let q = 0; q < 4; q++) {
      for (const rel of [0.33, 0.555, 1.02, 1.245]) {
        spots.push({ a: q * Q + rel, r: 49.2 + rng() * 0.4, h: 4.6 + rng() * 1.2 });
      }
    }
    // Behind the back row
    for (let q = 0; q < 4; q++) {
      for (const rel of [0.49, 0.785, 1.08]) {
        spots.push({ a: q * Q + rel, r: 69.0 + rng() * 1.4, h: 5.0 + rng() * 1.8 });
      }
    }
    // Outer green belt
    for (let q = 0; q < 4; q++) {
      for (let i = 0; i < 9; i++) {
        const rel = 0.26 + rng() * 1.05;
        const r = 92 + rng() * 23;
        spots.push({ a: q * Q + rel, r, h: 5.2 + rng() * 2.6 });
      }
    }
    // Extra far scatter behind far row corners
    for (let i = 0; i < 18; i++) {
      const a = rng() * TAU;
      const r = 100 + rng() * 22;
      const relEntry = ((a + Math.PI / 4) % Q) - Math.PI / 4;
      if (Math.abs(relEntry) < (8.5 / r) * 1.0) continue;
      spots.push({ a, r, h: 5.4 + rng() * 2.4 });
    }

    const count = spots.length;
    const trunkGeo = new THREE.CylinderGeometry(0.17, 0.27, 1, 7);
    trunkGeo.translate(0, 0.5, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, p.trunk, count);
    const canopyGeo = new THREE.IcosahedronGeometry(1, 1);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, count * 2);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const leafHexes = [0x3f9d47, 0x57b356, 0x6cc657, 0x2f8a4a, 0x7bc95a, 0x2f9d8a, 0x3f9d47, 0xe98aa8, 0xf2a65a];
    spots.forEach((s, i) => {
      const pos = polarXZ(s.a, s.r, 0.0);
      const trunkH = s.h * 0.46;
      const R = s.h * 0.36;
      dummy.position.set(pos.x, -0.05, pos.z);
      dummy.rotation.set(0, rng() * TAU, 0);
      dummy.scale.set(1.25, trunkH + 0.05, 1.25);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      // Main canopy puff
      dummy.position.set(pos.x, trunkH + R * 0.55, pos.z);
      dummy.rotation.set(rng() * 0.5, rng() * TAU, rng() * 0.4);
      dummy.scale.set(R * 1.04, R * 0.94, R * 1.04);
      dummy.updateMatrix();
      canopies.setMatrixAt(i * 2, dummy.matrix);
      col.setHex(leafHexes[Math.floor(rng() * leafHexes.length)]);
      canopies.setColorAt(i * 2, col);

      // Secondary side puff
      const ang = rng() * TAU;
      dummy.position.set(pos.x + Math.cos(ang) * R * 0.62, trunkH + R * 0.3, pos.z + Math.sin(ang) * R * 0.62);
      dummy.rotation.set(rng() * 0.6, rng() * TAU, 0);
      dummy.scale.setScalar(R * 0.7);
      dummy.updateMatrix();
      canopies.setMatrixAt(i * 2 + 1, dummy.matrix);
      canopies.setColorAt(i * 2 + 1, col.clone().offsetHSL(0.01, 0, 0.04));
    });
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    canopies.instanceColor.needsUpdate = true;
    trunks.castShadow = this.quality !== 'low';
    trunks.receiveShadow = false;
    canopies.castShadow = this.quality !== 'low';
    canopies.receiveShadow = false;
    trunks.name = 'OuterTreeTrunks';
    canopies.name = 'OuterTreeCanopies';
    trunks.frustumCulled = false;
    canopies.frustumCulled = false;
    this.group.add(trunks, canopies);
  }

  _buildFlowers() {
    this.flowers = createFlowerInstances(this.palette, this.flowerSpots, this.flowerColors);
    this.group.add(this.flowers);
  }

  /* ------------------------------ update ------------------------------ */

  update(dt, elapsed) {
    this.time += dt;
    const t = this.time;
    for (const item of this.swayItems) {
      item.canopy.rotation.z = Math.sin(t * item.speed + item.phase) * item.amp;
      item.canopy.rotation.x = Math.cos(t * item.speed * 0.83 + item.phase) * item.amp * 0.6;
    }
    for (const duck of this.ducks) {
      const u = duck.userData;
      const a = t * u.speed + u.phase;
      duck.position.set(u.pondX + Math.cos(a) * u.orbitR * 1.25, 0.08 + Math.sin(t * 2.1 + u.phase) * 0.025, u.pondZ + Math.sin(a) * u.orbitR * 0.85);
      // Face direction of travel
      const dx = -Math.sin(a) * u.orbitR * 1.25 * Math.sign(u.speed);
      const dz = Math.cos(a) * u.orbitR * 0.85 * Math.sign(u.speed);
      duck.rotation.y = Math.atan2(dx, dz);
    }
    for (const g of this.glows) {
      g.sprite.material.opacity = g.base * (0.9 + 0.1 * Math.sin(t * 2.0 + g.phase));
    }
  }
}
