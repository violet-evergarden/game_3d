import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeometryBatch } from '../utils/three.js';
import { polarXZ, LANE_RADII, tangentYaw } from '../game/constants.js';
import { clamp, damp } from '../utils/math.js';
import { makeRoundedSignTexture } from '../scene/textures.js';
import { MAT } from '../scene/MaterialLibrary.js';

/* ------------------------------------------------------------------ */
/* Shared materials & caches                                            */
/* ------------------------------------------------------------------ */

// ---- unified PBR car materials: clear-coated paint, tinted glass, glossy chrome, emissive lamps ----
function paint(hex, opts = {}) {
  return MAT.carPaint(hex, { rough: opts.rough ?? 0.38, metal: opts.metal ?? 0.24 });
}

const glassMat = MAT.carGlass(0x203d5c, 0.78);
const darkMat = MAT.standard('carDark', { color: 0x272d38, roughness: 0.6, metalness: 0.28 });
const lightMat = MAT.lamp(0xfff6d4, 0xffdd7a, 2.4, 0.25);
const tailMat = MAT.lamp(0xff4b3e, 0xff2a1c, 2.0, 0.32);
const chromeMat = MAT.physical('carChrome', { color: 0xd8e0ea, roughness: 0.16, metalness: 0.95, clearcoat: 0.45, clearcoatRoughness: 0.1, envMapIntensity: 1.35 });
const signMats = new Map();
function signMat(text, bg, fg, w = 256, h = 128) {
  const key = `${text}|${bg}|${fg}|${w}x${h}`;
  if (!signMats.has(key)) {
    const tex = makeRoundedSignTexture({ text, bg, fg, w, h });
    signMats.set(key, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, side: THREE.DoubleSide }));
  }
  return signMats.get(key);
}

// soft rubber tyre (vertex colours carry the rim / spokes / tyre tones)
const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.12, envMapIntensity: 0.75 });
const wheelGeoCache = new Map();

function coloredGeometry(geometry, colorHex, matrix) {
  let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  g.deleteAttribute('uv');
  g.applyMatrix4(matrix);
  const c = new THREE.Color(colorHex);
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

export function getWheelGeometry(radius, width) {
  const key = `${radius}-${width}`;
  if (wheelGeoCache.has(key)) return wheelGeoCache.get(key);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
  const parts = [];
  // Tire
  m.compose(new THREE.Vector3(0, 0, 0), q, new THREE.Vector3(1, 1, 1));
  parts.push(coloredGeometry(new THREE.CylinderGeometry(radius, radius, width, 16), 0x23272f, m));
  // Rim
  m.compose(new THREE.Vector3(0, 0, 0), q, new THREE.Vector3(1, 1, 1));
  parts.push(coloredGeometry(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 12), 0xd8e0ea, m));
  // Dark centre + 5 lug/spokes blocks so spin is visible
  parts.push(coloredGeometry(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.04, 8), 0x3a4250, m));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const bm = new THREE.Matrix4().compose(
      new THREE.Vector3(0, Math.cos(a) * radius * 0.42, Math.sin(a) * radius * 0.42),
      new THREE.Quaternion(),
      new THREE.Vector3(1, 1, 1),
    );
    const block = new THREE.BoxGeometry(width + 0.045, radius * 0.16, radius * 0.2);
    // Make the block span X (axle) — box width is along X already.
    parts.push(coloredGeometry(block, 0x4b5563, bm));
  }
  const merged = mergeGeometries(parts, false);
  merged.computeBoundingSphere();
  wheelGeoCache.set(key, merged);
  return merged;
}

/* ------------------------------------------------------------------ */
/* Model builders                                                       */
/* ------------------------------------------------------------------ */

/**
 * Shared material for all traffic vehicles. Every car body is baked into ONE
 * vertex-coloured mesh (paint, glass, lights, trim), so each vehicle costs a
 * single draw call and a single shared material / geometry per type+variant.
 */
export const carBodyMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.2, clearcoat: 0.65, clearcoatRoughness: 0.12, envMapIntensity: 1.15 });

function batchWriter() {
  const map = new Map();
  return {
    b(mat) {
      if (!map.has(mat)) map.set(mat, new GeometryBatch());
      return map.get(mat);
    },
    buildInto(group, name) {
      const parts = [];
      for (const [mat, batch] of map) {
        const col = mat.color || WHITE;
        for (const list of batch.buckets.values()) {
          for (const g of list) {
            const count = g.attributes.position.count;
            const colors = new Float32Array(count * 3);
            for (let i = 0; i < count; i++) {
              colors[i * 3] = col.r;
              colors[i * 3 + 1] = col.g;
              colors[i * 3 + 2] = col.b;
            }
            g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            if (g.attributes.uv) g.deleteAttribute('uv');
            parts.push(g);
          }
          list.length = 0;
        }
      }
      map.clear();
      if (!parts.length) return;
      const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
      if (!merged) return;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, carBodyMat);
      mesh.name = name;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = true;
      group.add(mesh);
    },
  };
}

const WHITE = new THREE.Color(0xffffff);

const SEDAN_COLORS = [0xef5350, 0x4f8ff7, 0x4fd1b5, 0xf5f2ea, 0xa78bfa, 0xff9f43, 0x38bdf8];
const BUS_COLORS = [0x16a69e, 0xef5f4c, 0x3b82f6, 0xf59e0b];
const VAN_COLORS = [0x16a69e, 0xf08a2c, 0x3b82f6, 0xef5f4c];
const SPORT_COLORS = [0xff4d8d, 0x22d3ee, 0xa3e635, 0xff7a1a];

function addWheels(group, defs, radius, width) {
  // Wheel meshes are drawn by the spawner's single instanced wheel batch (one
  // draw call for every wheel in the scene); prototypes only keep their offsets.
  return defs.map(([x, z]) => [x, z]);
}

function buildSedan({ color, taxi = false, classic = false }) {
  const group = new THREE.Group();
  const w = batchWriter();
  const p = paint(color, { rough: classic ? 0.28 : 0.34, metal: classic ? 0.5 : 0.3 });
  const cream = paint(classic ? 0xf6ecd4 : 0xfff3d9, { rough: 0.5, metal: classic ? 0.2 : 0.05 });
  const creamRoof = classic ? paint(0xf6ecd4, { rough: 0.4, metal: 0.2 }) : cream;
  const L = 4.24;
  const W = 1.86;

  // Body
  w.b(p).addRoundedBox(W, 0.62, L, 0.25, p, { pos: [0, 0.64, 0] });
  w.b(p).addRoundedBox(1.7, 0.17, 1.08, 0.07, p, { pos: [0, 0.955, 1.42] });
  w.b(p).addRoundedBox(1.7, 0.17, 0.82, 0.07, p, { pos: [0, 0.955, -1.56] });
  // Glass cabin + painted roof + pillars
  w.b(glassMat).addRoundedBox(1.58, 0.56, 2.12, 0.25, glassMat, { pos: [0, 1.1, -0.1] });
  w.b(classic ? creamRoof : p).addRoundedBox(1.47, classic ? 0.15 : 0.13, 1.46, 0.06, classic ? creamRoof : p, { pos: [0, 1.405, -0.17] });
  for (const sx of [-0.755, 0.755]) {
    w.b(p).addRoundedBox(0.075, 0.58, 0.13, 0.03, p, { pos: [sx, 1.1, 0.84], rot: [-0.4, 0, 0] });
    w.b(p).addRoundedBox(0.075, 0.56, 0.13, 0.03, p, { pos: [sx, 1.1, -1.02], rot: [0.36, 0, 0] });
    w.b(p).addRoundedBox(0.065, 0.54, 0.1, 0.025, p, { pos: [sx, 1.1, -0.12] });
    // Mirrors
    w.b(p).addRoundedBox(0.16, 0.11, 0.22, 0.05, p, { pos: [sx * 1.34, 1.03, 0.8] });
  }
  // Front & rear details
  w.b(darkMat).addRoundedBox(1.9, 0.17, 0.2, 0.07, darkMat, { pos: [0, 0.43, L / 2 - 0.07] });
  w.b(darkMat).addRoundedBox(1.9, 0.17, 0.2, 0.07, darkMat, { pos: [0, 0.43, -L / 2 + 0.07] });
  w.b(darkMat).addRoundedBox(0.62, 0.17, 0.07, 0.03, darkMat, { pos: [0, 0.63, L / 2 + 0.015] });
  w.b(darkMat).addBox(1.5, 0.05, 0.06, darkMat, { pos: [0, 0.5, L / 2 + 0.01] });
  w.b(lightMat).addRoundedBox(0.38, 0.17, 0.09, 0.055, lightMat, { pos: [0.58, 0.77, L / 2 - 0.015] });
  w.b(lightMat).addRoundedBox(0.38, 0.17, 0.09, 0.055, lightMat, { pos: [-0.58, 0.77, L / 2 - 0.015] });
  w.b(tailMat).addRoundedBox(0.38, 0.15, 0.09, 0.05, tailMat, { pos: [0.6, 0.8, -L / 2 + 0.035] });
  w.b(tailMat).addRoundedBox(0.38, 0.15, 0.09, 0.05, tailMat, { pos: [-0.6, 0.8, -L / 2 + 0.035] });
  w.b(cream).addRoundedBox(0.44, 0.13, 0.04, 0.02, cream, { pos: [0, 0.56, L / 2 + 0.055] });
  w.b(cream).addRoundedBox(0.44, 0.13, 0.04, 0.02, cream, { pos: [0, 0.6, -L / 2 - 0.015] });
  if (classic) {
    // 4.0 classic sedan: chrome bumpers, grille surround & side trim
    w.b(chromeMat).addRoundedBox(1.94, 0.13, 0.18, 0.05, chromeMat, { pos: [0, 0.44, L / 2 + 0.04] });
    w.b(chromeMat).addRoundedBox(1.94, 0.13, 0.18, 0.05, chromeMat, { pos: [0, 0.44, -L / 2 - 0.04] });
    for (const sx of [-0.937, 0.937]) w.b(chromeMat).addBox(0.025, 0.05, 3.5, chromeMat, { pos: [sx, 0.74, 0] });
    w.b(chromeMat).addRoundedBox(0.7, 0.2, 0.06, 0.03, chromeMat, { pos: [0, 0.63, L / 2 + 0.02] });
  }

  if (taxi) {
    // Black checker belt along both sides
    for (const sx of [-0.936, 0.936]) {
      for (let i = 0; i < 12; i++) {
        const z = -1.75 + i * 0.32;
        w.b(i % 2 === 0 ? darkMat : p).addBox(0.025, 0.13, 0.32, i % 2 === 0 ? darkMat : p, {
          pos: [sx, 0.82, z],
        });
      }
    }
    // Glowing taxi roof sign
    w.b(darkMat).addRoundedBox(0.68, 0.13, 0.32, 0.05, darkMat, { pos: [0, 1.49, -0.1] });
    w.b(lightMat).addRoundedBox(0.6, 0.2, 0.27, 0.07, lightMat, { pos: [0, 1.62, -0.1] });
    group.add(_signPlane('TAXI', '#222a36', '#ffe066', 0.5, 0.17, [0, 1.62, 0.04], [0, 0, 0]));
    group.add(_signPlane('TAXI', '#222a36', '#ffe066', 0.5, 0.17, [0, 1.62, -0.24], [0, Math.PI, 0]));
  }

  w.buildInto(group, 'SedanBody');
  const wheels = addWheels(
    group,
    [
      [-0.86, 1.31, 'wheelFL'],
      [0.86, 1.31, 'wheelFR'],
      [-0.86, -1.32, 'wheelRL'],
      [0.86, -1.32, 'wheelRR'],
    ],
    0.33,
    0.24,
  );
  return { group, wheels, halfWidth: 0.95, halfLength: 2.08, height: taxi ? 1.70 : 1.48, wheelRadius: 0.33 };
}

function _signPlane(text, bg, fg, w, h, pos, rot) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), signMat(text, bg, fg, 256, 96));
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  return mesh;
}

function buildSport(color, { gold = false } = {}) {
  const group = new THREE.Group();
  const w = batchWriter();
  const p = paint(color, { rough: gold ? 0.18 : 0.25, metal: gold ? 0.78 : 0.45 });
  const stripe = paint(gold ? 0x2a2118 : 0xffffff, { rough: 0.4, metal: gold ? 0.6 : 0.1 });
  const L = 4.3;
  w.b(p).addRoundedBox(1.92, 0.46, L, 0.23, p, { pos: [0, 0.58, 0] });
  w.b(p).addRoundedBox(1.78, 0.24, 1.12, 0.1, p, { pos: [0, 0.82, 1.44] });
  w.b(darkMat).addRoundedBox(1.96, 0.2, L - 0.1, 0.08, darkMat, { pos: [0, 0.36, 0] });
  // Cabin
  w.b(glassMat).addRoundedBox(1.48, 0.46, 1.82, 0.22, glassMat, { pos: [0, 0.98, -0.18] });
  w.b(p).addRoundedBox(1.32, 0.11, 1.05, 0.05, p, { pos: [0, 1.22, -0.3] });
  for (const sx of [-0.7, 0.7]) {
    w.b(p).addRoundedBox(0.07, 0.48, 0.12, 0.03, p, { pos: [sx, 0.99, 0.68], rot: [-0.55, 0, 0] });
    w.b(p).addRoundedBox(0.07, 0.46, 0.12, 0.03, p, { pos: [sx, 0.99, -0.96], rot: [0.5, 0, 0] });
  }
  // Racing stripes
  for (const sx of [-0.2, 0.2]) {
    w.b(stripe).addBox(0.16, 0.025, 1.02, stripe, { pos: [sx, 0.948, 1.46] });
    w.b(stripe).addBox(0.14, 0.025, 0.92, stripe, { pos: [sx * 0.75, 1.282, -0.3] });
  }
  // Rear wing
  for (const sx of [-0.62, 0.62]) {
    w.b(darkMat).addRoundedBox(0.08, 0.3, 0.14, 0.03, darkMat, { pos: [sx, 1.08, -1.82] });
  }
  w.b(p).addRoundedBox(1.76, 0.07, 0.38, 0.03, p, { pos: [0, 1.25, -1.86] });
  for (const sx of [-0.88, 0.88]) w.b(darkMat).addRoundedBox(0.05, 0.16, 0.42, 0.02, darkMat, { pos: [sx, 1.26, -1.86] });
  // Front splitter, lights, tails, exhausts
  w.b(darkMat).addRoundedBox(1.9, 0.1, 0.32, 0.04, darkMat, { pos: [0, 0.34, L / 2 - 0.03] });
  w.b(darkMat).addRoundedBox(1.3, 0.16, 0.08, 0.03, darkMat, { pos: [0, 0.55, L / 2 + 0.005] });
  w.b(lightMat).addRoundedBox(0.46, 0.1, 0.08, 0.04, lightMat, { pos: [0.6, 0.71, L / 2 - 0.01] });
  w.b(lightMat).addRoundedBox(0.46, 0.1, 0.08, 0.04, lightMat, { pos: [-0.6, 0.71, L / 2 - 0.01] });
  w.b(tailMat).addRoundedBox(1.56, 0.1, 0.07, 0.035, tailMat, { pos: [0, 0.8, -L / 2 + 0.02] });
  for (const sx of [-0.45, 0.45]) {
    w.b(chromeMat).addCylinder(0.06, 0.065, 0.18, chromeMat, { pos: [sx, 0.4, -L / 2 + 0.02], rot: [Math.PI / 2, 0, 0], segments: 9 });
  }
  w.buildInto(group, 'SportBody');
  const wheels = addWheels(
    group,
    [
      [-0.88, 1.33, 'wheelFL'],
      [0.88, 1.33, 'wheelFR'],
      [-0.88, -1.34, 'wheelRL'],
      [0.88, -1.34, 'wheelRR'],
    ],
    0.35,
    0.27,
  );
  return { group, wheels, halfWidth: 0.98, halfLength: 2.1, height: 1.28, wheelRadius: 0.35 };
}

function buildBus(variant) {
  const color = BUS_COLORS[variant % BUS_COLORS.length];
  const group = new THREE.Group();
  const w = batchWriter();
  const p = paint(color, { rough: 0.4, metal: 0.18 });
  const cream = paint(0xfff3d9, { rough: 0.55, metal: 0.05 });
  const L = 8.1;
  w.b(p).addRoundedBox(2.36, 2.38, L, 0.32, p, { pos: [0, 1.67, 0] });
  w.b(darkMat).addRoundedBox(2.4, 0.2, L + 0.04, 0.06, darkMat, { pos: [0, 0.46, 0] });
  w.b(cream).addRoundedBox(2.12, 0.16, L - 0.7, 0.07, cream, { pos: [0, 2.92, -0.05] });
  w.b(cream).addRoundedBox(1.4, 0.26, 1.9, 0.08, cream, { pos: [0, 3.08, -0.9] });
  // Window band, pillars, windshield, rear glass
  for (const sx of [-1.175, 1.175]) {
    w.b(glassMat).addRoundedBox(0.06, 0.86, 6.9, 0.03, glassMat, { pos: [sx, 2.14, -0.15] });
    w.b(cream).addRoundedBox(0.07, 0.9, 0.15, 0.03, cream, { pos: [sx, 2.14, 3.12] });
    w.b(cream).addRoundedBox(0.07, 0.9, 0.15, 0.03, cream, { pos: [sx, 2.14, 1.82] });
    w.b(cream).addRoundedBox(0.07, 0.9, 0.15, 0.03, cream, { pos: [sx, 2.14, 0.52] });
    w.b(cream).addRoundedBox(0.07, 0.9, 0.15, 0.03, cream, { pos: [sx, 2.14, -0.78] });
    w.b(cream).addRoundedBox(0.07, 0.9, 0.15, 0.03, cream, { pos: [sx, 2.14, -2.1] });
    w.b(cream).addRoundedBox(0.07, 0.9, 0.15, 0.03, cream, { pos: [sx, 2.14, -3.35] });
    // Belt stripe
    w.b(cream).addRoundedBox(0.05, 0.22, L - 0.45, 0.04, cream, { pos: [sx * 1.025, 1.32, -0.05] });
  }
  w.b(glassMat).addRoundedBox(1.96, 0.94, 0.08, 0.05, glassMat, { pos: [0, 2.1, L / 2 + 0.02] });
  w.b(glassMat).addRoundedBox(1.86, 0.76, 0.08, 0.05, glassMat, { pos: [0, 2.22, -L / 2 - 0.02] });
  // Door on the left (+X) near front
  w.b(glassMat).addRoundedBox(0.055, 1.95, 1.15, 0.04, glassMat, { pos: [1.185, 1.46, 3.2] });
  w.b(cream).addRoundedBox(0.06, 0.08, 1.2, 0.03, cream, { pos: [1.195, 1.46, 3.2] });
  // Destination board
  w.b(darkMat).addRoundedBox(1.5, 0.3, 0.08, 0.04, darkMat, { pos: [0, 2.72, L / 2 + 0.02] });
  const board = _signPlane('城市 1 路', '#1e2937', '#ffd166', 1.34, 0.24, [0, 2.72, L / 2 + 0.07], [0, 0, 0]);
  group.add(board);
  // Lights, bumpers, mirrors
  w.b(darkMat).addRoundedBox(2.36, 0.24, 0.22, 0.08, darkMat, { pos: [0, 0.52, L / 2 - 0.05] });
  w.b(darkMat).addRoundedBox(2.36, 0.22, 0.2, 0.08, darkMat, { pos: [0, 0.52, -L / 2 + 0.05] });
  for (const sx of [-0.74, 0.74]) {
    w.b(lightMat).addRoundedBox(0.4, 0.22, 0.09, 0.07, lightMat, { pos: [sx, 0.85, L / 2 - 0.02] });
    w.b(tailMat).addRoundedBox(0.32, 0.34, 0.09, 0.06, tailMat, { pos: [sx * 1.06, 1.02, -L / 2 + 0.02] });
    w.b(darkMat).addRoundedBox(0.08, 0.3, 0.16, 0.03, darkMat, { pos: [sx * 1.72, 2.3, 3.72] });
    w.b(p).addRoundedBox(0.2, 0.42, 0.12, 0.05, p, { pos: [sx * 1.86, 2.3, 3.78] });
  }
  w.b(cream).addRoundedBox(0.5, 0.15, 0.04, 0.02, cream, { pos: [0, 0.62, L / 2 + 0.06] });
  w.buildInto(group, 'BusBody');

  const wheels = addWheels(
    group,
    [
      [-1.04, 2.65, 'wheelFL'],
      [1.04, 2.65, 'wheelFR'],
      [-1.04, -2.65, 'wheelRL'],
      [1.04, -2.65, 'wheelRR'],
    ],
    0.44,
    0.3,
  );
  return { group, wheels, halfWidth: 1.17, halfLength: 3.98, height: 3.15, wheelRadius: 0.44 };
}

function buildVan(variant) {
  const color = VAN_COLORS[variant % VAN_COLORS.length];
  const group = new THREE.Group();
  const w = batchWriter();
  const p = paint(color, { rough: 0.4, metal: 0.2 });
  const cream = paint(0xfff4dc, { rough: 0.55, metal: 0.05 });
  // Cargo box
  w.b(cream).addRoundedBox(2.12, 2.16, 3.56, 0.16, cream, { pos: [0, 1.66, -1.0] });
  w.b(p).addRoundedBox(2.14, 0.52, 3.58, 0.12, p, { pos: [0, 2.52, -1.0] });
  // Cab
  w.b(p).addRoundedBox(2.0, 1.36, 1.86, 0.24, p, { pos: [0, 1.13, 1.6] });
  w.b(p).addRoundedBox(1.86, 0.3, 0.9, 0.1, p, { pos: [0, 1.9, 1.3] });
  w.b(glassMat).addRoundedBox(1.72, 0.68, 0.09, 0.06, glassMat, { pos: [0, 1.45, 2.48], rot: [-0.18, 0, 0] });
  for (const sx of [-0.985, 0.985]) {
    w.b(glassMat).addRoundedBox(0.07, 0.56, 0.86, 0.04, glassMat, { pos: [sx, 1.42, 1.72] });
    w.b(p).addRoundedBox(0.07, 0.62, 0.12, 0.03, p, { pos: [sx * 1.01, 1.42, 2.24], rot: [-0.18, 0, 0] });
    w.b(darkMat).addRoundedBox(0.1, 0.28, 0.16, 0.03, darkMat, { pos: [sx * 1.28, 1.62, 2.05] });
    w.b(p).addRoundedBox(0.18, 0.34, 0.1, 0.04, p, { pos: [sx * 1.4, 1.62, 2.08] });
  }
  // Chassis + bumpers + lights
  w.b(darkMat).addRoundedBox(1.94, 0.22, 5.2, 0.05, darkMat, { pos: [0, 0.42, 0.15] });
  w.b(darkMat).addRoundedBox(2.04, 0.22, 0.2, 0.07, darkMat, { pos: [0, 0.46, 2.5] });
  w.b(darkMat).addRoundedBox(2.16, 0.2, 0.18, 0.06, darkMat, { pos: [0, 0.46, -2.76] });
  for (const sx of [-0.64, 0.64]) {
    w.b(lightMat).addRoundedBox(0.36, 0.18, 0.08, 0.05, lightMat, { pos: [sx, 0.82, 2.52] });
    w.b(tailMat).addRoundedBox(0.28, 0.16, 0.08, 0.04, tailMat, { pos: [sx * 1.28, 0.74, -2.79] });
  }
  w.b(darkMat).addRoundedBox(0.86, 0.16, 0.07, 0.03, darkMat, { pos: [0, 0.72, 2.52] });
  // Rear door seam
  w.b(cream).addBox(0.06, 1.6, 0.04, cream, { pos: [0, 1.55, -2.79] });
  w.b(p).addBox(1.92, 0.14, 0.05, p, { pos: [0, 2.32, -2.79] });
  w.buildInto(group, 'VanBody');

  // Side delivery logo
  const logo = _signPlane('鲜鱼速运', '#16222f', '#ffe08a', 2.3, 0.74, [1.075, 1.75, -1.0], [0, Math.PI / 2, 0]);
  const logo2 = logo.clone();
  logo2.position.x = -1.075;
  logo2.rotation.y = -Math.PI / 2;
  group.add(logo, logo2);

  const wheels = addWheels(
    group,
    [
      [-0.93, 1.72, 'wheelFL'],
      [0.93, 1.72, 'wheelFR'],
      [-0.93, -1.52, 'wheelRL'],
      [0.93, -1.52, 'wheelRR'],
    ],
    0.36,
    0.26,
  );
  return { group, wheels, halfWidth: 1.04, halfLength: 2.7, height: 2.86, wheelRadius: 0.36 };
}

const protoCache = new Map();

/** Police cruiser: white body, blue side panels, roof light bar and POLICE lettering. */
function buildPolice() {
  const group = new THREE.Group();
  const w = batchWriter();
  const white = paint(0xf3f7fc, { rough: 0.34, metal: 0.26 });
  const blue = paint(0x1f63c0, { rough: 0.4, metal: 0.2 });
  const red = paint(0xff3b30, { rough: 0.3, metal: 0.05 });
  const blueLamp = paint(0x2f7dff, { rough: 0.3, metal: 0.05 });
  const L = 4.24;
  const W = 1.86;
  w.b(white).addRoundedBox(W, 0.62, L, 0.25, white, { pos: [0, 0.64, 0] });
  w.b(white).addRoundedBox(1.7, 0.17, 1.08, 0.07, white, { pos: [0, 0.955, 1.42] });
  w.b(white).addRoundedBox(1.7, 0.17, 0.82, 0.07, white, { pos: [0, 0.955, -1.56] });
  w.b(glassMat).addRoundedBox(1.58, 0.56, 2.12, 0.25, glassMat, { pos: [0, 1.1, -0.1] });
  w.b(white).addRoundedBox(1.47, 0.13, 1.46, 0.06, white, { pos: [0, 1.405, -0.17] });
  // Blue side doors + hood & trunk stripes
  for (const sx of [-0.935, 0.935]) {
    w.b(blue).addRoundedBox(0.04, 0.4, 2.0, 0.04, blue, { pos: [sx, 0.68, -0.05] });
  }
  w.b(blue).addBox(0.5, 0.02, 1.05, blue, { pos: [0, 0.985, 1.42] });
  w.b(blue).addBox(0.5, 0.02, 0.8, blue, { pos: [0, 0.985, -1.56] });
  for (const sx of [-0.755, 0.755]) {
    w.b(white).addRoundedBox(0.075, 0.58, 0.13, 0.03, white, { pos: [sx, 1.1, 0.84], rot: [-0.4, 0, 0] });
    w.b(white).addRoundedBox(0.075, 0.56, 0.13, 0.03, white, { pos: [sx, 1.1, -1.02], rot: [0.36, 0, 0] });
    w.b(white).addRoundedBox(0.16, 0.11, 0.22, 0.05, white, { pos: [sx * 1.34, 1.03, 0.8] });
  }
  // Bumpers, grille, lights
  w.b(darkMat).addRoundedBox(1.9, 0.17, 0.2, 0.07, darkMat, { pos: [0, 0.43, L / 2 - 0.07] });
  w.b(darkMat).addRoundedBox(1.9, 0.17, 0.2, 0.07, darkMat, { pos: [0, 0.43, -L / 2 + 0.07] });
  w.b(lightMat).addRoundedBox(0.38, 0.17, 0.09, 0.055, lightMat, { pos: [0.58, 0.77, L / 2 - 0.015] });
  w.b(lightMat).addRoundedBox(0.38, 0.17, 0.09, 0.055, lightMat, { pos: [-0.58, 0.77, L / 2 - 0.015] });
  w.b(tailMat).addRoundedBox(0.38, 0.15, 0.09, 0.05, tailMat, { pos: [0.6, 0.8, -L / 2 + 0.035] });
  w.b(tailMat).addRoundedBox(0.38, 0.15, 0.09, 0.05, tailMat, { pos: [-0.6, 0.8, -L / 2 + 0.035] });
  // Roof light bar (the rotating red/blue glow is added dynamically by the police system)
  w.b(darkMat).addRoundedBox(0.92, 0.08, 0.3, 0.04, darkMat, { pos: [0, 1.52, -0.12] });
  w.b(red).addRoundedBox(0.36, 0.13, 0.26, 0.05, red, { pos: [-0.22, 1.62, -0.12] });
  w.b(blueLamp).addRoundedBox(0.36, 0.13, 0.26, 0.05, blueLamp, { pos: [0.22, 1.62, -0.12] });
  // POLICE lettering on both front doors
  const s1 = _signPlane('POLICE', '#1f63c0', '#ffffff', 1.05, 0.26, [0.965, 0.68, -0.05], [0, Math.PI / 2, 0]);
  const s2 = _signPlane('POLICE', '#1f63c0', '#ffffff', 1.05, 0.26, [-0.965, 0.68, -0.05], [0, -Math.PI / 2, 0]);
  group.add(s1, s2);
  w.buildInto(group, 'PoliceBody');
  const wheels = addWheels(group, [[-0.86, 1.31], [0.86, 1.31], [-0.86, -1.32], [0.86, -1.32]], 0.33, 0.24);
  return { group, wheels, halfWidth: 0.95, halfLength: 2.08, height: 1.62, wheelRadius: 0.33 };
}

const SUV_COLORS = [0x4c8b5f, 0x8a6f4f, 0x4a6fa5, 0xd9d2c0, 0xe07b39];
const MOTO_COLORS = [0xe23b3b, 0x2f7fb8, 0x2b3445, 0xf2b134];
const TRUCK_COLORS = [0xf2f2f2, 0x3f7fc4, 0xe07b39, 0x2e9d6b];

/** Boxy off-road SUV with roof rack, fender flares, bull bar and spare wheel. */
function buildSuv(color) {
  const group = new THREE.Group();
  const w = batchWriter();
  const p = paint(color, { rough: 0.42, metal: 0.18 });
  const dark = paint(0x2a313c, { rough: 0.68, metal: 0.12 });
  const cream = paint(0xfff4dc, { rough: 0.5, metal: 0.05 });
  const L = 4.5;
  const W = 2.0;
  w.b(p).addRoundedBox(W, 0.78, L, 0.24, p, { pos: [0, 0.86, 0] });
  w.b(dark).addRoundedBox(W + 0.06, 0.3, L - 0.5, 0.1, dark, { pos: [0, 0.52, 0] });
  w.b(p).addRoundedBox(1.78, 0.72, 2.6, 0.2, p, { pos: [0, 1.56, -0.35] });
  w.b(glassMat).addRoundedBox(1.66, 0.5, 2.3, 0.16, glassMat, { pos: [0, 1.58, -0.3] });
  w.b(glassMat).addRoundedBox(1.6, 0.5, 0.08, 0.05, glassMat, { pos: [0, 1.58, 0.98], rot: [-0.18, 0, 0] });
  w.b(p).addRoundedBox(1.62, 0.13, 1.55, 0.06, p, { pos: [0, 1.93, -0.45] });
  for (const sx of [-0.74, 0.74]) w.b(dark).addBox(0.07, 0.08, 1.9, dark, { pos: [sx, 2.05, -0.45] });
  for (const sz of [-1.25, -0.45, 0.32]) w.b(dark).addBox(1.5, 0.06, 0.07, dark, { pos: [0, 2.05, sz] });
  w.b(cream).addRoundedBox(0.95, 0.32, 0.75, 0.08, cream, { pos: [0, 2.2, -0.6] });
  w.b(dark).addRoundedBox(1.9, 0.22, 0.24, 0.08, dark, { pos: [0, 0.72, L / 2 + 0.02] });
  for (const sx of [-0.62, 0.62]) w.b(dark).addRoundedBox(0.12, 0.5, 0.12, 0.04, dark, { pos: [sx, 0.92, L / 2 + 0.1] });
  for (const sx of [-1.03, 1.03]) for (const sz of [1.42, -1.42]) w.b(dark).addRoundedBox(0.18, 0.3, 1.1, 0.08, dark, { pos: [sx, 1.0, sz] });
  w.b(dark).addCylinder(0.42, 0.42, 0.22, dark, { pos: [0, 1.25, -L / 2 - 0.14], rot: [Math.PI / 2, 0, 0], segments: 14 });
  for (const sx of [-0.66, 0.66]) {
    w.b(lightMat).addRoundedBox(0.36, 0.2, 0.08, 0.05, lightMat, { pos: [sx, 1.0, L / 2 - 0.02] });
    w.b(tailMat).addRoundedBox(0.28, 0.26, 0.08, 0.05, tailMat, { pos: [sx * 1.17, 1.02, -L / 2 + 0.02] });
    w.b(p).addRoundedBox(0.2, 0.14, 0.26, 0.05, p, { pos: [sx * 1.62, 1.36, 0.78] });
  }
  w.b(dark).addRoundedBox(1.1, 0.24, 0.08, 0.05, dark, { pos: [0, 1.02, L / 2 + 0.01] });
  w.buildInto(group, 'SuvBody');
  const wheels = addWheels(group, [[-0.9, 1.45], [0.9, 1.45], [-0.9, -1.45], [0.9, -1.45]], 0.42, 0.3);
  return { group, wheels, halfWidth: 1.0, halfLength: 2.25, height: 2.1, wheelRadius: 0.42 };
}

/** Motorcycle: tank, seat, engine, fork, handlebar and exhaust. */
function buildMoto(color) {
  const group = new THREE.Group();
  const w = batchWriter();
  const p = paint(color, { rough: 0.3, metal: 0.35 });
  const dark = paint(0x23272f, { rough: 0.6, metal: 0.3 });
  w.b(p).addRoundedBox(0.42, 0.36, 0.95, 0.16, p, { pos: [0, 0.92, 0.16] });
  w.b(dark).addRoundedBox(0.4, 0.2, 0.78, 0.09, dark, { pos: [0, 0.98, -0.52] });
  w.b(dark).addRoundedBox(0.36, 0.5, 0.82, 0.1, dark, { pos: [0, 0.56, 0.02] });
  w.b(chromeMat).addCylinder(0.07, 0.07, 0.95, chromeMat, { pos: [0.24, 0.42, -0.5], rot: [0, 0, Math.PI / 2 + 0.25], segments: 8 });
  w.b(p).addRoundedBox(0.42, 0.18, 0.62, 0.08, p, { pos: [0, 1.02, -0.78], rot: [0.2, 0, 0] });
  for (const sx of [-0.13, 0.13]) w.b(chromeMat).addBeam(new THREE.Vector3(sx, 0.98, 0.62), new THREE.Vector3(sx, 0.42, 0.86), 0.035, chromeMat);
  w.b(p).addRoundedBox(0.28, 0.1, 0.56, 0.05, p, { pos: [0, 0.82, 0.86], rot: [0.25, 0, 0] });
  w.b(dark).addCylinder(0.03, 0.03, 0.78, dark, { pos: [0, 1.2, 0.56], rot: [0, 0, Math.PI / 2], segments: 8 });
  w.b(lightMat).addSphere(0.11, lightMat, { pos: [0, 1.08, 0.74], scale: [1, 1, 1.1], segments: 10 });
  w.b(p).addSphere(0.14, p, { pos: [0, 1.1, 0.64], scale: [0.9, 1, 0.7], segments: 10 });
  w.b(tailMat).addBox(0.14, 0.07, 0.06, tailMat, { pos: [0, 0.98, -1.08] });
  for (const sx of [-0.12, 0.12]) w.b(dark).addBeam(new THREE.Vector3(sx, 0.55, -0.2), new THREE.Vector3(sx, 0.36, -0.8), 0.035, dark);
  w.buildInto(group, 'MotoBody');
  const wheels = addWheels(group, [[0, 0.82], [0, -0.8]], 0.34, 0.16);
  return { group, wheels, halfWidth: 0.46, halfLength: 1.2, height: 1.3, wheelRadius: 0.34 };
}

/** Box truck: cab + tall cargo body. */
/** 4.1 tow truck: amber cab with flatbed, crane boom and amber warning bar. */
function buildTow() {
  const group = new THREE.Group();
  const w = batchWriter();
  const orange = paint(0xf59e0b, { rough: 0.4, metal: 0.3 });
  const yellow = paint(0xfacc15, { rough: 0.45, metal: 0.15 });
  const amber = MAT.lamp(0xffc23d, 0xff8a00, 2.4, 0.3);
  // cab
  w.b(orange).addRoundedBox(2.2, 1.72, 1.9, 0.24, orange, { pos: [0, 1.52, 2.0] });
  w.b(glassMat).addRoundedBox(1.95, 0.66, 0.1, 0.06, glassMat, { pos: [0, 1.98, 2.93], rot: [-0.12, 0, 0] });
  for (const sx of [-1.03, 1.03]) w.b(glassMat).addRoundedBox(0.07, 0.52, 0.85, 0.04, glassMat, { pos: [sx, 1.95, 2.15] });
  // flatbed + wheel ramps
  w.b(darkMat).addRoundedBox(2.46, 0.36, 4.5, 0.08, darkMat, { pos: [0, 1.0, -1.35] });
  w.b(yellow).addBox(2.34, 0.1, 4.2, yellow, { pos: [0, 1.22, -1.35] });
  w.b(darkMat).addRoundedBox(0.3, 0.9, 0.5, 0.06, darkMat, { pos: [0, 0.86, -3.45], rot: [0.35, 0, 0] });
  // crane boom + hook at the rear
  w.b(darkMat).addRoundedBox(0.3, 1.55, 0.3, 0.06, darkMat, { pos: [0, 1.95, -2.75] });
  w.b(yellow).addRoundedBox(0.24, 0.24, 2.7, 0.06, yellow, { pos: [0, 2.7, -2.15], rot: [0.32, 0, 0] });
  w.b(darkMat).addBox(0.42, 0.36, 0.42, darkMat, { pos: [0, 3.2, -3.35] });
  w.b(amber).addRoundedBox(0.34, 0.34, 0.34, 0.08, amber, { pos: [0, 3.2, -3.35] });
  // amber warning bar on the cab roof
  w.b(darkMat).addRoundedBox(1.3, 0.13, 0.32, 0.04, darkMat, { pos: [0, 2.47, 1.7] });
  w.b(amber).addRoundedBox(1.18, 0.2, 0.26, 0.06, amber, { pos: [0, 2.6, 1.7] });
  // bumpers, grille, lights, mirrors, exhaust
  w.b(darkMat).addRoundedBox(2.15, 0.34, 5.7, 0.06, darkMat, { pos: [0, 0.6, -0.2] });
  w.b(darkMat).addRoundedBox(2.34, 0.34, 0.22, 0.08, darkMat, { pos: [0, 0.72, 2.98] });
  w.b(darkMat).addRoundedBox(2.3, 0.26, 0.2, 0.08, darkMat, { pos: [0, 0.64, -3.56] });
  w.b(darkMat).addRoundedBox(1.4, 0.42, 0.08, 0.05, darkMat, { pos: [0, 1.5, 2.96] });
  for (const sx of [-0.78, 0.78]) {
    w.b(lightMat).addRoundedBox(0.36, 0.22, 0.08, 0.05, lightMat, { pos: [sx, 1.1, 2.96] });
    w.b(tailMat).addRoundedBox(0.3, 0.18, 0.08, 0.04, tailMat, { pos: [sx * 1.3, 0.92, -3.52] });
    w.b(darkMat).addRoundedBox(0.1, 0.4, 0.16, 0.03, darkMat, { pos: [sx * 1.5, 2.02, 2.72] });
    w.b(orange).addRoundedBox(0.2, 0.46, 0.12, 0.05, orange, { pos: [sx * 1.64, 2.02, 2.76] });
  }
  w.b(chromeMat).addCylinder(0.08, 0.09, 2.2, chromeMat, { pos: [0.7, 3.0, 1.1], rot: [0, 0, 0], segments: 8 });
  w.buildInto(group, 'TowBody');
  const wheels = addWheels(group, [[-1.05, 2.05], [1.05, 2.05], [-1.05, -1.35], [1.05, -1.35], [-1.05, -2.55], [1.05, -2.55]], 0.46, 0.3);
  return { group, wheels, halfWidth: 1.26, halfLength: 3.55, height: 3.3, wheelRadius: 0.46 };
}

function buildTruck(variant) {
  const color = TRUCK_COLORS[variant % TRUCK_COLORS.length];
  const group = new THREE.Group();
  const w = batchWriter();
  const p = paint(color, { rough: 0.45, metal: 0.2 });
  const box = paint(0xf4f1ea, { rough: 0.55, metal: 0.05 });
  w.b(p).addRoundedBox(2.2, 1.75, 1.9, 0.24, p, { pos: [0, 1.55, 2.0] });
  w.b(glassMat).addRoundedBox(1.95, 0.68, 0.1, 0.06, glassMat, { pos: [0, 1.98, 2.93], rot: [-0.12, 0, 0] });
  for (const sx of [-1.03, 1.03]) w.b(glassMat).addRoundedBox(0.07, 0.54, 0.85, 0.04, glassMat, { pos: [sx, 1.95, 2.15] });
  w.b(box).addRoundedBox(2.5, 2.5, 4.3, 0.14, box, { pos: [0, 2.15, -1.35] });
  w.b(p).addBox(2.56, 0.22, 4.36, p, { pos: [0, 3.28, -1.35] });
  w.b(p).addBox(2.56, 0.5, 4.36, p, { pos: [0, 1.15, -1.35] });
  w.b(darkMat).addRoundedBox(2.1, 0.34, 5.6, 0.06, darkMat, { pos: [0, 0.62, -0.1] });
  w.b(darkMat).addRoundedBox(2.34, 0.34, 0.22, 0.08, darkMat, { pos: [0, 0.72, 2.98] });
  w.b(darkMat).addRoundedBox(2.3, 0.26, 0.2, 0.08, darkMat, { pos: [0, 0.66, -3.52] });
  w.b(darkMat).addRoundedBox(1.4, 0.42, 0.08, 0.05, darkMat, { pos: [0, 1.52, 2.96] });
  for (const sx of [-0.78, 0.78]) {
    w.b(lightMat).addRoundedBox(0.36, 0.22, 0.08, 0.05, lightMat, { pos: [sx, 1.12, 2.96] });
    w.b(tailMat).addRoundedBox(0.3, 0.18, 0.08, 0.04, tailMat, { pos: [sx * 1.3, 0.95, -3.5] });
    w.b(darkMat).addRoundedBox(0.1, 0.4, 0.16, 0.03, darkMat, { pos: [sx * 1.5, 2.05, 2.7] });
    w.b(p).addRoundedBox(0.2, 0.46, 0.12, 0.05, p, { pos: [sx * 1.64, 2.05, 2.74] });
  }
  w.buildInto(group, 'TruckBody');
  const wheels = addWheels(group, [[-1.05, 2.05], [1.05, 2.05], [-1.05, -2.15], [1.05, -2.15]], 0.46, 0.3);
  return { group, wheels, halfWidth: 1.26, halfLength: 3.55, height: 3.4, wheelRadius: 0.46 };
}

/** Ambulance: white van with red stripe, roof light bar and 120 marking. */
function buildAmbulance() {
  const group = new THREE.Group();
  const w = batchWriter();
  const white = paint(0xf6f8fb, { rough: 0.38, metal: 0.15 });
  const red = paint(0xe23b3b, { rough: 0.4, metal: 0.1 });
  const blue = paint(0x2f7dff, { rough: 0.3, metal: 0.05 });
  w.b(white).addRoundedBox(2.12, 2.1, 3.3, 0.18, white, { pos: [0, 1.72, -0.82] });
  w.b(red).addRoundedBox(2.16, 0.46, 3.34, 0.12, red, { pos: [0, 1.35, -0.82] });
  w.b(white).addRoundedBox(2.0, 1.3, 1.84, 0.22, white, { pos: [0, 1.12, 1.6] });
  w.b(white).addRoundedBox(1.86, 0.3, 0.9, 0.1, white, { pos: [0, 1.86, 1.3] });
  w.b(glassMat).addRoundedBox(1.72, 0.68, 0.09, 0.06, glassMat, { pos: [0, 1.44, 2.48], rot: [-0.18, 0, 0] });
  for (const sx of [-0.985, 0.985]) w.b(glassMat).addRoundedBox(0.07, 0.54, 0.86, 0.04, glassMat, { pos: [sx, 1.42, 1.72] });
  // rear doors windows + red cross
  w.b(glassMat).addRoundedBox(0.72, 0.5, 0.08, 0.05, glassMat, { pos: [-0.5, 2.0, -2.49] });
  w.b(glassMat).addRoundedBox(0.72, 0.5, 0.08, 0.05, glassMat, { pos: [0.5, 2.0, -2.49] });
  w.b(red).addBox(0.18, 0.62, 0.05, red, { pos: [0, 2.05, 0.86] });
  w.b(red).addBox(0.62, 0.18, 0.05, red, { pos: [0, 2.05, 0.86] });
  // roof light bar
  w.b(darkMat).addRoundedBox(0.94, 0.08, 0.3, 0.04, darkMat, { pos: [0, 2.86, 1.15] });
  w.b(red).addRoundedBox(0.36, 0.13, 0.26, 0.05, red, { pos: [-0.23, 2.96, 1.15] });
  w.b(blue).addRoundedBox(0.36, 0.13, 0.26, 0.05, blue, { pos: [0.23, 2.96, 1.15] });
  // chassis, bumpers, lights
  w.b(darkMat).addRoundedBox(1.94, 0.22, 5.3, 0.05, darkMat, { pos: [0, 0.44, 0.15] });
  w.b(darkMat).addRoundedBox(2.04, 0.22, 0.2, 0.07, darkMat, { pos: [0, 0.48, 2.52] });
  w.b(darkMat).addRoundedBox(2.2, 0.2, 0.18, 0.06, darkMat, { pos: [0, 0.48, -2.5] });
  for (const sx of [-0.64, 0.64]) {
    w.b(lightMat).addRoundedBox(0.36, 0.18, 0.08, 0.05, lightMat, { pos: [sx, 0.82, 2.52] });
    w.b(tailMat).addRoundedBox(0.24, 0.22, 0.08, 0.04, tailMat, { pos: [sx * 1.42, 0.9, -2.5] });
  }
  w.buildInto(group, 'AmbulanceBody');
  const s1 = _signPlane('120', '#e23b3b', '#ffffff', 1.0, 0.5, [1.075, 2.15, -0.85], [0, Math.PI / 2, 0]);
  const s2 = _signPlane('120', '#e23b3b', '#ffffff', 1.0, 0.5, [-1.075, 2.15, -0.85], [0, -Math.PI / 2, 0]);
  group.add(s1, s2);
  const wheels = addWheels(group, [[-0.95, 1.72], [0.95, 1.72], [-0.95, -1.55], [0.95, -1.55]], 0.37, 0.26);
  return { group, wheels, halfWidth: 1.08, halfLength: 2.85, height: 3.05, wheelRadius: 0.37 };
}

/** Fire engine: red cab + equipment body, silver shutters, roof ladder & 119 marking. */
function buildFiretruck() {
  const group = new THREE.Group();
  const w = batchWriter();
  const red = paint(0xd9332b, { rough: 0.36, metal: 0.22 });
  const silver = paint(0xcbd5e1, { rough: 0.3, metal: 0.6 });
  const white = paint(0xf6f8fb, { rough: 0.45, metal: 0.08 });
  // cab
  w.b(red).addRoundedBox(2.4, 2.0, 2.0, 0.26, red, { pos: [0, 1.72, 2.35] });
  w.b(glassMat).addRoundedBox(2.1, 0.78, 0.1, 0.06, glassMat, { pos: [0, 2.14, 3.33], rot: [-0.1, 0, 0] });
  for (const sx of [-1.14, 1.14]) w.b(glassMat).addRoundedBox(0.07, 0.6, 0.9, 0.04, glassMat, { pos: [sx, 2.1, 2.5] });
  w.b(white).addBox(2.44, 0.26, 2.04, white, { pos: [0, 1.1, 2.35] });
  // equipment body
  w.b(red).addRoundedBox(2.46, 2.4, 4.6, 0.16, red, { pos: [0, 2.05, -1.25] });
  w.b(white).addBox(2.5, 0.24, 4.64, white, { pos: [0, 1.28, -1.25] });
  for (const sx of [-1.25, 1.25]) {
    for (let k = 0; k < 3; k++) {
      w.b(silver).addRoundedBox(0.06, 1.1, 1.15, 0.04, silver, { pos: [sx, 2.15, 0.2 - k * 1.35] });
    }
  }
  // roof ladder
  for (const sx of [-0.32, 0.32]) w.b(silver).addBox(0.09, 0.12, 8.0, silver, { pos: [sx, 3.42, -0.6] });
  for (let z = -4.2; z <= 3.0; z += 0.7) w.b(silver).addBox(0.72, 0.06, 0.07, silver, { pos: [0, 3.42, z] });
  // light bar & beacon
  w.b(darkMat).addRoundedBox(1.2, 0.1, 0.34, 0.05, darkMat, { pos: [0, 2.78, 2.6] });
  w.b(lightMat).addRoundedBox(0.42, 0.15, 0.3, 0.06, lightMat, { pos: [-0.34, 2.9, 2.6] });
  w.b(lightMat).addRoundedBox(0.42, 0.15, 0.3, 0.06, lightMat, { pos: [0.34, 2.9, 2.6] });
  // bumpers, grille, wheels arches
  w.b(darkMat).addRoundedBox(2.44, 0.32, 0.24, 0.08, darkMat, { pos: [0, 0.78, 3.38] });
  w.b(silver).addRoundedBox(1.5, 0.5, 0.1, 0.06, silver, { pos: [0, 1.55, 3.37] });
  w.b(darkMat).addRoundedBox(2.3, 0.3, 5.9, 0.06, darkMat, { pos: [0, 0.66, -0.3] });
  for (const sx of [-0.82, 0.82]) {
    w.b(lightMat).addRoundedBox(0.36, 0.22, 0.08, 0.05, lightMat, { pos: [sx, 1.02, 3.36] });
    w.b(tailMat).addRoundedBox(0.26, 0.3, 0.08, 0.05, tailMat, { pos: [sx * 1.4, 0.98, -3.56] });
  }
  w.buildInto(group, 'FiretruckBody');
  const s1 = _signPlane('119', '#ffffff', '#d9332b', 1.0, 0.52, [1.245, 2.15, 2.35], [0, Math.PI / 2, 0]);
  const s2 = _signPlane('119', '#ffffff', '#d9332b', 1.0, 0.52, [-1.245, 2.15, 2.35], [0, -Math.PI / 2, 0]);
  group.add(s1, s2);
  const wheels = addWheels(group, [[-1.08, 2.35], [1.08, 2.35], [-1.08, -2.15], [1.08, -2.15]], 0.5, 0.34);
  return { group, wheels, halfWidth: 1.3, halfLength: 4.5, height: 3.95, wheelRadius: 0.5 };
}

export const CAR_TYPE_INFO = {
  sedan: { variants: SEDAN_COLORS.length, minSpeed: 4.1, maxSpeed: 5.4, score: 1 },
  taxi: { variants: 1, minSpeed: 4.4, maxSpeed: 5.6, score: 1 },
  sport: { variants: SPORT_COLORS.length, minSpeed: 6.0, maxSpeed: 7.2, score: 2 },
  bus: { variants: BUS_COLORS.length, minSpeed: 3.2, maxSpeed: 4.1, score: 2 },
  delivery: { variants: VAN_COLORS.length, minSpeed: 3.9, maxSpeed: 4.8, score: 1 },
  police: { variants: 1, minSpeed: 5.2, maxSpeed: 6.4, score: 2 },
  suv: { variants: SUV_COLORS.length, minSpeed: 4.4, maxSpeed: 5.6, score: 1 },
  moto: { variants: MOTO_COLORS.length, minSpeed: 6.2, maxSpeed: 7.8, score: 2 },
  truck: { variants: TRUCK_COLORS.length, minSpeed: 3.4, maxSpeed: 4.4, score: 2 },
  ambulance: { variants: 1, minSpeed: 5.3, maxSpeed: 6.4, score: 2 },
  firetruck: { variants: 1, minSpeed: 3.3, maxSpeed: 4.2, score: 2 },
  gold_sport: { variants: 1, minSpeed: 7.2, maxSpeed: 8.6, score: 2 },
  classic_sedan: { variants: 1, minSpeed: 4.6, maxSpeed: 5.8, score: 1 },
  tow: { variants: 1, minSpeed: 3.6, maxSpeed: 4.4, score: 1 },
};

const VARIANT_COLORS = {
  sedan: SEDAN_COLORS,
  taxi: [0xf7c531],
  police: [0xf3f7fc],
  sport: SPORT_COLORS,
  bus: BUS_COLORS,
  delivery: VAN_COLORS,
  suv: SUV_COLORS,
  moto: MOTO_COLORS,
  truck: TRUCK_COLORS,
  ambulance: [0xf6f8fb],
  firetruck: [0xd9332b],
  gold_sport: [0xf5c542],
  classic_sedan: [0x8e2436],
  tow: [0xf59e0b],
};

/** Build (or fetch) a prototype car model. */
export function getCarPrototype(type, variant = 0) {
  const info = CAR_TYPE_INFO[type] || CAR_TYPE_INFO.sedan;
  const v = ((variant % info.variants) + info.variants) % info.variants;
  const key = `${type}-${v}`;
  if (protoCache.has(key)) return protoCache.get(key);
  let proto;
  if (type === 'taxi') proto = buildSedan({ color: VARIANT_COLORS.taxi[0], taxi: true });
  else if (type === 'police') proto = buildPolice();
  else if (type === 'sport') proto = buildSport(SPORT_COLORS[v]);
  else if (type === 'bus') proto = buildBus(v);
  else if (type === 'delivery') proto = buildVan(v);
  else if (type === 'suv') proto = buildSuv(SUV_COLORS[v]);
  else if (type === 'moto') proto = buildMoto(MOTO_COLORS[v]);
  else if (type === 'truck') proto = buildTruck(v);
  else if (type === 'ambulance') proto = buildAmbulance();
  else if (type === 'firetruck') proto = buildFiretruck();
  else if (type === 'gold_sport') proto = buildSport(0xf5c542, { gold: true });
  else if (type === 'classic_sedan') proto = buildSedan({ color: 0x8e2436, classic: true });
  else if (type === 'tow') proto = buildTow();
  else proto = buildSedan({ color: SEDAN_COLORS[v] });
  proto.color = VARIANT_COLORS[type] ? VARIANT_COLORS[type][v] : 0xffffff;
  proto.type = type;
  protoCache.set(key, proto);
  return proto;
}

/**
 * 4.0 audit fix: build every traffic prototype up-front at boot so the first
 * spawn of a type/variant (e.g. the 27 ms bus build) never hitches gameplay.
 */
export function prewarmCarPrototypes() {
  let n = 0;
  for (const [type, info] of Object.entries(CAR_TYPE_INFO)) {
    for (let v = 0; v < info.variants; v++) {
      getCarPrototype(type, v);
      n++;
    }
  }
  return n;
}

/** Read-only list of all prewarmed prototype groups (for SceneManager.warmup). */
export function getCarPrototypeGroups() {
  prewarmCarPrototypes();
  return [...protoCache.values()].map((p) => p.group);
}

export function disposeCarCaches() {
  for (const proto of protoCache.values()) {
    proto.group.traverse((c) => {
      if (c.isMesh) c.geometry?.dispose?.();
    });
  }
  protoCache.clear();
}

/* ------------------------------------------------------------------ */
/* TrafficCar entity                                                    */
/* ------------------------------------------------------------------ */

function laneRadius(lane) {
  return LANE_RADII[lane];
}

let _carUid = 0;

export class TrafficCar {
  constructor() {
    this.id = ++_carUid;
    this.active = false;
    this.group = null;
    this.type = 'sedan';
    this.variant = 0;
    this.wheels = [];
    this.halfWidth = 0.95;
    this.halfLength = 2.05;
    this.height = 1.5;
    this.wheelRadius = 0.34;

    this.angle = 0;
    this.radius = LANE_RADII[2];
    this.targetRadius = LANE_RADII[2];
    this.lane = 2;
    this.speed = 4.5;
    this.baseSpeed = 4.5;
    this.omega = 0.31;
    this.mergeArc = 0.55;
    this.yaw = 0;
    this.merging = false;
    this.mergeT = 0;
    this.mergeDur = 1.5;
    this.mergeEntry = 0;
    this.mergeTargetR = LANE_RADII[2];
    this.skidded = false;
    this.spinT = 0;
    this.spinDur = 2.1;
    this.spinAngle = 0;
    this.driftDir = 1;
    this.phase = 0;
    this.blink = 0;
    this.prevX = 0;
    this.prevZ = 0;
    this._pos = new THREE.Vector3();
    this.onRoad = true;
  }

  /** Attach a model (fresh clone from prototype). */
  _attach(proto) {
    if (this.group) this.detach();
    this.group = proto.group.clone(true);
    this.group.name = `Car-${this.type}-${this.id}`;
    this.wheels = [];
    this.group.traverse((c) => {
      if (c.isMesh) c.receiveShadow = true;
      if (c.name && c.name.startsWith('wheel')) this.wheels.push(c);
    });
    this.halfWidth = proto.halfWidth;
    this.halfLength = proto.halfLength;
    this.height = proto.height;
    this.wheelRadius = proto.wheelRadius;
  }

  detach() {
    if (this.group && this.group.parent) this.group.parent.remove(this.group);
  }

  configure({ type, variant, angle, lane, radius, speed, omega = 0.31, merging = false, mergeEntry = 0, mergeDur = 1.5, mergeArc = 0.55 }) {
    const proto = getCarPrototype(type, variant);
    this.type = type;
    this.variant = variant;
    this._attach(proto);
    this.active = true;
    this.lane = lane;
    this.targetRadius = LANE_RADII[lane];
    this.angle = angle;
    this.omega = omega;
    this.mergeArc = mergeArc;
    this.speed = merging ? omega * laneRadius(lane) : omega * (radius ?? LANE_RADII[lane]);
    this.baseSpeed = this.speed;
    this.skidded = false;
    this.spinT = 0;
    this.spinAngle = 0;
    this.merging = merging;
    this.mergeEntry = mergeEntry;
    this.mergeDur = mergeDur;
    this.mergeT = 0;
    this.phase = Math.random() * Math.PI * 2;
    this.blink = Math.random() * 3;
    this.onRoad = true;

    if (merging) {
      this.mergeTargetR = LANE_RADII[lane];
      this.radius = this.mergeTargetR;
      this.angle = mergeEntry + 0.08;
      // Start at the entry mouth
      this._pos.copy(polarXZ(this.angle, this.radius + 8, 0));
      this.prevX = this._pos.x;
      this.prevZ = this._pos.z;
      this.yaw = this.angle + 0.25;
    } else {
      this.radius = radius ?? LANE_RADII[lane];
      this._pos.copy(polarXZ(this.angle, this.radius, 0));
      this.prevX = this._pos.x;
      this.prevZ = this._pos.z;
      this.yaw = tangentYaw(this.angle);
    }
    this.group.rotation.y = this.yaw;
    this.group.position.copy(this._pos);
    this.group.scale.setScalar(1);
    return this;
  }

  /** When all lanes ahead get crowded, allow a car spawned far ahead to exit early. */
  activate() {
    this.active = true;
    this.group.visible = true;
  }

  deactivate() {
    this.active = false;
    this.detach();
  }

  /** Banana peel: make the car spin out harmlessly. */
  skid(dir = 1) {
    if (!this.active || this.skidded) return;
    this.skidded = true;
    this.spinT = this.spinDur;
    this.driftDir = dir;
    this.spinSpeed = (5.2 + Math.random() * 2.5) * dir;
  }

  update(dt, elapsed, speedMul = 1) {
    if (!this.active) return;
    const prevX = this._pos.x;
    const prevZ = this._pos.z;

    if (this.skidded) {
      this.spinT -= dt;
      this.spinAngle += (this.spinSpeed || 6) * dt;
      this.speed = damp(this.speed, 0.4, 2.0, dt);
      this.radius += this.driftDir * 2.1 * dt;
      this.angle += (this.speed / this.radius) * dt;
      polarXZ(this.angle, this.radius, 0, this._pos);
      // Frustrated little hop while spinning
      const k = clamp(this.spinT / this.spinDur, 0, 1);
      this._pos.y = Math.abs(Math.sin((1 - k) * Math.PI * 4)) * 0.22 * k;
      const targetYaw = tangentYaw(this.angle) + this.spinAngle;
      this.yaw = targetYaw;
      this.group.position.copy(this._pos);
      this.group.rotation.y = this.yaw;
      this.group.rotation.z = Math.sin(this.spinAngle * 1.3) * 0.14 * k;
      const sc = k > 0.12 ? 1 : k / 0.12;
      this.group.scale.setScalar(Math.max(0.01, sc));
      for (const w of this.wheels) w.rotation.x += 9 * dt;
      if (this.spinT <= 0) {
        this.active = false;
        this.detach();
      }
      return;
    }

    if (this.merging) {
      this.mergeT += dt / this.mergeDur;
      const t = clamp(this.mergeT, 0, 1);
      const e = t;
      // Angular speed during the merge equals the ring cruise omega, so the
      // relative angular pattern of all vehicles stays frozen after spawning.
      this.angle = this.mergeEntry + 0.08 + this.mergeArc * e;
      this.radius = this.mergeTargetR + 8 * Math.pow(1 - t, 1.7);
      this.speed = (this.mergeArc / this.mergeDur) * this.radius;
      polarXZ(this.angle, this.radius, 0, this._pos);
      const vx = this._pos.x - prevX;
      const vz = this._pos.z - prevZ;
      if (vx * vx + vz * vz > 1e-8) {
        const targetYaw = Math.atan2(vx, vz);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 9);
      }
      this.group.position.copy(this._pos);
      this.group.rotation.y = this.yaw;
      this.group.rotation.z = 0.025; // slight lean in the turn
      if (this.mergeT >= 1) {
        this.merging = false;
        this.radius = this.mergeTargetR;
        this.angle = this.mergeEntry + 0.08 + this.mergeArc;
        this.group.rotation.z = 0;
      }
    } else {
      // Every ring vehicle shares the same angular speed ω, so linear speed
      // scales naturally with lane radius while relative angular spacing between
      // all vehicles stays constant (no drifting into three-lane walls).
      this.omega = speedMul;
      this.speed = this.omega * this.radius;
      this.angle += this.omega * dt;
      polarXZ(this.angle, this.radius, 0, this._pos);
      // tiny idle bounce
      this._pos.y = Math.sin(elapsed * 12 + this.phase) * 0.008;
      this.yaw = tangentYaw(this.angle);
      this.group.position.copy(this._pos);
      this.group.rotation.y = this.yaw;
      this.group.rotation.z = 0;
    }

    const spin = (this.speed * dt) / this.wheelRadius;
    for (const w of this.wheels) w.rotation.x += spin;
  }

  /** 2D oriented-box vs circle collision in world XZ. Returns true on overlap. */
  collidesCircle(px, pz, radius) {
    if (!this.active || this.skidded) return false;
    const x = this.group.position.x;
    const z = this.group.position.z;
    const dx = px - x;
    const dz = pz - z;
    const yaw = this.group.rotation.y;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    // local X (right axis) = (cos yaw, -sin yaw); local Z (forward) = (sin yaw, cos yaw)
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const hw = this.halfWidth;
    const hl = this.halfLength;
    const cx = clamp(lx, -hw, hw);
    const cz = clamp(lz, -hl, hl);
    const ex = lx - cx;
    const ez = lz - cz;
    return ex * ex + ez * ez < radius * radius;
  }
}
