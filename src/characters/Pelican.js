import * as THREE from 'three';
import { createBicycle } from './Bicycle.js';
import { PelicanAnimator } from './PelicanAnimation.js';
import { HeldWeaponRig, normalizeHeldWeaponId } from './HeldWeapons.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox, makeLimbGeometry, GeometryBatch } from '../utils/three.js';
import { MAT } from '../scene/MaterialLibrary.js';
import { polarXZ, PELICAN_SCALE } from '../game/constants.js';

/** Head/beak anchor points in model space (before root scaling). */
export const HEAD_CENTER = new THREE.Vector3(0, 2.49, 0.19);
export const BEAK_PIVOT = new THREE.Vector3(0, 2.45, 0.39);

const BODY_PIVOT_POS = new THREE.Vector3(0, 1.235, -0.34);
const HEAD_PIVOT_POS = new THREE.Vector3(0, 2.40, 0.08);

/** Merge several primitives with per-part colours into one vertex-coloured geometry. */
function buildColoredGeometry(parts) {
  const geos = [];
  for (const p of parts) {
    let g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    g.deleteAttribute('uv');
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(p.pos?.[0] || 0, p.pos?.[1] || 0, p.pos?.[2] || 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rot?.[0] || 0, p.rot?.[1] || 0, p.rot?.[2] || 0)),
      new THREE.Vector3(p.scale?.[0] ?? 1, p.scale?.[1] ?? 1, p.scale?.[2] ?? 1),
    );
    g.applyMatrix4(m);
    const c = new THREE.Color(p.color);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false);
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Build a closed lofted tube along +Z from elliptical sections.
 * Each section: { z, cy, hw, hh }. colorFn(y, z, u) returns a THREE.Color.
 */
function makeLoftGeometry(sections, radialSegments, colorFn) {
  const positions = [];
  const colors = [];
  const indices = [];
  const ringCount = radialSegments + 1;
  const zMin = sections[0].z;
  const zMax = sections[sections.length - 1].z;
  const col = new THREE.Color();
  for (let s = 0; s < sections.length; s++) {
    const sec = sections[s];
    const u = (sec.z - zMin) / (zMax - zMin);
    for (let j = 0; j < ringCount; j++) {
      const t = (j / radialSegments) * Math.PI * 2;
      const x = Math.cos(t) * sec.hw;
      const y = sec.cy + Math.sin(t) * sec.hh;
      positions.push(x, y, sec.z);
      if (colorFn) {
        colorFn(x, y, sec.z, u, sec, col);
        colors.push(col.r, col.g, col.b);
      }
    }
  }
  for (let s = 0; s < sections.length - 1; s++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = s * ringCount + j;
      const b = (s + 1) * ringCount + j;
      const c = s * ringCount + j + 1;
      const d = (s + 1) * ringCount + j + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // End caps
  const addCap = (secIndex, flip) => {
    const sec = sections[secIndex];
    const centerIndex = positions.length / 3;
    positions.push(0, sec.cy, sec.z);
    if (colorFn) {
      colorFn(0, sec.cy, sec.z, (sec.z - zMin) / (zMax - zMin), sec, col);
      colors.push(col.r, col.g, col.b);
    }
    for (let j = 0; j < radialSegments; j++) {
      const a = secIndex * ringCount + j;
      const b = secIndex * ringCount + j + 1;
      if (flip) indices.push(centerIndex, b, a);
      else indices.push(centerIndex, a, b);
    }
  };
  addCap(0, true);
  addCap(sections.length - 1, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (colorFn) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * Upper bill profile in beak-local space (+Z points forward from BEAK_PIVOT).
 * cy = centre height; topH / botH = height of the domed top / shallow underside.
 * The last three sections curl downward to form the hooked "nail" at the tip.
 */
const UPPER_BILL = [
  { z: -0.10, cy: 0.040, hw: 0.070, topH: 0.050, botH: 0.040 }, // buried inside the forehead
  { z: -0.03, cy: 0.038, hw: 0.114, topH: 0.064, botH: 0.032 },
  { z: 0.09, cy: 0.036, hw: 0.142, topH: 0.072, botH: 0.032 },
  { z: 0.26, cy: 0.032, hw: 0.146, topH: 0.068, botH: 0.030 },
  { z: 0.46, cy: 0.024, hw: 0.132, topH: 0.059, botH: 0.026 },
  { z: 0.66, cy: 0.012, hw: 0.112, topH: 0.050, botH: 0.022 },
  { z: 0.83, cy: -0.004, hw: 0.090, topH: 0.043, botH: 0.019 },
  { z: 0.95, cy: -0.025, hw: 0.068, topH: 0.038, botH: 0.016 },
  { z: 1.02, cy: -0.052, hw: 0.046, topH: 0.034, botH: 0.013 },
  { z: 1.055, cy: -0.082, hw: 0.028, topH: 0.026, botH: 0.009 }, // hook starts curling down
  { z: 1.060, cy: -0.115, hw: 0.014, topH: 0.018, botH: 0.005 },
  { z: 1.040, cy: -0.146, hw: 0.003, topH: 0.007, botH: 0.002 }, // red nail tip
];
const BILL_TIP_Z = UPPER_BILL[8].z;

/** Throat-pouch depth keyframes along the bill ([z, depth]). */
const POUCH_DEPTH = [
  [-0.055, 0.045], [0.02, 0.13], [0.10, 0.235], [0.18, 0.305], [0.26, 0.345],
  [0.35, 0.36], [0.45, 0.33], [0.57, 0.275], [0.69, 0.21], [0.81, 0.15],
  [0.91, 0.09], [0.97, 0.05], [1.02, 0.024], [1.04, 0.009],
];

/** Interpolated cross-section of the closed-bill gape line (excluding the hook). */
function sampleGape(z) {
  const zc = Math.min(BILL_TIP_Z, Math.max(UPPER_BILL[0].z, z));
  let i = 0;
  while (i < 7 && zc > UPPER_BILL[i + 1].z) i++;
  const a = UPPER_BILL[i];
  const b = UPPER_BILL[i + 1];
  const t = clamp01((zc - a.z) / (b.z - a.z));
  const hw = a.hw + (b.hw - a.hw) * t;
  const cy = a.cy + (b.cy - a.cy) * t;
  const topH = a.topH + (b.topH - a.topH) * t;
  const botH = a.botH + (b.botH - a.botH) * t;
  return { hw, cy, topH, botH, top: cy + topH, edge: cy - botH };
}

function pouchDepthAt(z) {
  const k = POUCH_DEPTH;
  if (z <= k[0][0]) return k[0][1];
  for (let i = 0; i < k.length - 1; i++) {
    if (z <= k[i + 1][0]) {
      const t = (z - k[i][0]) / (k[i + 1][0] - k[i][0]);
      return k[i][1] + (k[i + 1][1] - k[i][1]) * t;
    }
  }
  return k[k.length - 1][1];
}

/** Paint per-vertex colours on a geometry with colorFn(x, y, z, outColor). */
function paintGeometry(geo, colorFn) {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    colorFn(pos.getX(i), pos.getY(i), pos.getZ(i), c);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Build a closed loft along +Z with a bill-like "D" cross-section (domed top,
 * shallow rounded underside). Section: { z, cy, hw, topH, botH }.
 */
function makeBillGeometry(sections, radialSegments, colorFn) {
  const positions = [];
  const colors = [];
  const indices = [];
  const ringCount = radialSegments + 1;
  const zMin = sections[0].z;
  const zMax = sections[sections.length - 1].z;
  const col = new THREE.Color();
  for (let s = 0; s < sections.length; s++) {
    const sec = sections[s];
    const u = (sec.z - zMin) / (zMax - zMin);
    for (let j = 0; j < ringCount; j++) {
      const t = (j / radialSegments) * Math.PI * 2;
      const sn = Math.sin(t);
      const x = Math.cos(t) * sec.hw;
      const y = sec.cy + sn * (sn >= 0 ? sec.topH : sec.botH);
      positions.push(x, y, sec.z);
      if (colorFn) {
        colorFn(x, y, sec.z, u, sec, col);
        colors.push(col.r, col.g, col.b);
      }
    }
  }
  for (let s = 0; s < sections.length - 1; s++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = s * ringCount + j;
      const b = (s + 1) * ringCount + j;
      const c = s * ringCount + j + 1;
      const d = (s + 1) * ringCount + j + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const addCap = (secIndex, flip) => {
    const sec = sections[secIndex];
    const ci = positions.length / 3;
    positions.push(0, sec.cy, sec.z);
    if (colorFn) {
      colorFn(0, sec.cy, sec.z, (sec.z - zMin) / (zMax - zMin), sec, col);
      colors.push(col.r, col.g, col.b);
    }
    for (let j = 0; j < radialSegments; j++) {
      const a = secIndex * ringCount + j;
      const b = secIndex * ringCount + j + 1;
      if (flip) indices.push(ci, b, a);
      else indices.push(ci, a, b);
    }
  };
  addCap(0, true);
  addCap(sections.length - 1, false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (colorFn) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Throat pouch: a bag hanging from the gape line. Each section is a half-ellipse
 * "U" whose rim sits at (±hw, top) so it meets the lower mandible without gaps;
 * the top is closed with a flat lid (tucked inside the upper bill when shut).
 * Section: { z, top, depth, hw }.
 */
function makePouchGeometry(sections, across, colorFn) {
  const positions = [];
  const colors = [];
  const indices = [];
  const ringCount = across + 2; // across+1 points over the U, then a duplicate of the first to close the lid
  const zMin = sections[0].z;
  const zMax = sections[sections.length - 1].z;
  const col = new THREE.Color();
  const pushPoint = (x, y, z, u, sec) => {
    positions.push(x, y, z);
    if (colorFn) {
      colorFn(x, y, z, u, sec, col);
      colors.push(col.r, col.g, col.b);
    }
  };
  for (let s = 0; s < sections.length; s++) {
    const sec = sections[s];
    const u = (sec.z - zMin) / (zMax - zMin);
    for (let j = 0; j <= across; j++) {
      const phi = (j / across) * Math.PI;
      pushPoint(Math.cos(phi) * sec.hw, sec.top - Math.sin(phi) * sec.depth, sec.z, u, sec);
    }
    pushPoint(sec.hw, sec.top, sec.z, u, sec); // duplicate of j=0 → closes the flat top
  }
  for (let s = 0; s < sections.length - 1; s++) {
    for (let j = 0; j < ringCount - 1; j++) {
      const a = s * ringCount + j;
      const b = (s + 1) * ringCount + j;
      const c = s * ringCount + j + 1;
      const d = (s + 1) * ringCount + j + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // End caps (fan from the section centroid)
  const addCap = (secIndex, flip) => {
    const sec = sections[secIndex];
    const ci = positions.length / 3;
    pushPoint(0, sec.top - sec.depth * 0.45, sec.z, (sec.z - zMin) / (zMax - zMin), sec);
    for (let j = 0; j < ringCount - 1; j++) {
      const a = secIndex * ringCount + j;
      const b = secIndex * ringCount + j + 1;
      if (flip) indices.push(ci, b, a);
      else indices.push(ci, a, b);
    }
  };
  addCap(0, true);
  addCap(sections.length - 1, false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (colorFn) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

const _cA = new THREE.Color();
const _cCream = new THREE.Color(0xffe7c0);
const _cHook = new THREE.Color(0xf24c3a);

const BEAK_STOPS = [0, 0.28, 0.58, 0.8, 0.93];
const BEAK_COLS = [0xffdc92, 0xffbf5c, 0xff9d3f, 0xff8244, 0xff6e46];

/** Upper mandible: warm golden → orange → coral with a sun-lit ridge and a red hooked nail. */
function buildUpperBeakGeometry() {
  const zMin = UPPER_BILL[0].z;
  return makeBillGeometry(UPPER_BILL, 18, (x, y, z, u, sec, out) => {
    const uu = clamp01((z - zMin) / (BILL_TIP_Z - zMin));
    let i = 0;
    while (i < BEAK_STOPS.length - 2 && uu > BEAK_STOPS[i + 1]) i++;
    const t = clamp01((uu - BEAK_STOPS[i]) / (BEAK_STOPS[i + 1] - BEAK_STOPS[i]));
    out.setHex(BEAK_COLS[i]).lerp(_cA.setHex(BEAK_COLS[i + 1]), t);
    const up = (y - sec.cy) / (sec.topH || 1);
    if (up < 0) out.lerp(_cCream, Math.min(1, -up) * 0.2); // soft warm underside
    const hookT = clamp01((z - (BILL_TIP_Z - 0.02)) / 0.04);
    if (hookT > 0) out.lerp(_cHook, hookT);
  });
}

const P_TOP = new THREE.Color(0xffc45e);
const P_MID = new THREE.Color(0xff8d4b);
const P_LOW = new THREE.Color(0xff634f);
const P_DEEP = new THREE.Color(0xf74c46);

/** Gular pouch: golden near the throat, blending to a vivid coral-red belly. */
function buildPouchGeometry() {
  const sections = POUCH_DEPTH.map(([z]) => {
    const g = sampleGape(z);
    return { z, top: g.edge + 0.006, depth: pouchDepthAt(z), hw: Math.max(0.02, g.hw * 0.945) };
  });
  return makePouchGeometry(sections, 12, (x, y, z, u, sec, out) => {
    const v = clamp01((sec.top - y) / Math.max(1e-4, sec.depth)); // 0 at the rim → 1 at the bottom
    if (v < 0.35) out.copy(P_TOP).lerp(P_MID, v / 0.35);
    else if (v < 0.72) out.copy(P_MID).lerp(P_LOW, (v - 0.35) / 0.37);
    else out.copy(P_LOW).lerp(P_DEEP, (v - 0.72) / 0.28);
    const zn = clamp01((z + 0.05) / 0.9);
    out.lerp(P_DEEP, Math.max(0, zn - 0.35) * 0.22 * v);
    const bulge = Math.sin(clamp01((z - 0.02) / 0.66) * Math.PI) * (1 - Math.abs(v - 0.6) * 1.7);
    if (bulge > 0) out.offsetHSL(0, 0, bulge * 0.03);
  });
}

const RIM_BASE = new THREE.Color(0xffb552);
const RIM_TIP = new THREE.Color(0xff7b46);

/** Lower mandible: two slender jaw branches tucked right beneath the upper bill edges. */
function buildLowerMandibleGeometry() {
  const zs = [-0.055, 0.02, 0.1, 0.2, 0.32, 0.45, 0.58, 0.7, 0.81, 0.9, 0.97, 1.02, 1.045];
  const tubes = [];
  for (const side of [1, -1]) {
    const pts = zs.map((z) => {
      const g = sampleGape(z);
      return new THREE.Vector3(side * g.hw * 0.955, g.edge - 0.004, z);
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 30, 0.0205, 8, false);
    paintGeometry(tube, (x, y, z, c) => {
      const u = clamp01((z + 0.05) / 1.09);
      c.copy(RIM_BASE).lerp(RIM_TIP, u * u * (3 - 2 * u));
    });
    tubes.push(tube);
  }
  const merged = mergeGeometries(tubes, false);
  merged.computeBoundingSphere();
  return merged;
}

/** A soft flattened feather blade along +Z (base at z=0, tip at z=length), bent by `curl`. */
function makeFeatherGeometry(length, width, thick, curl = 0) {
  const L = length;
  const c = curl || 0;
  const sections = [
    { z: 0, cy: 0, hw: width * 0.22, hh: thick * 0.5 },
    { z: L * 0.2, cy: c * 0.03, hw: width * 0.62, hh: thick * 0.85 },
    { z: L * 0.45, cy: c * 0.16, hw: width, hh: thick },
    { z: L * 0.72, cy: c * 0.42, hw: width * 0.86, hh: thick * 0.8 },
    { z: L * 0.9, cy: c * 0.74, hw: width * 0.5, hh: thick * 0.55 },
    { z: L, cy: c, hw: 0.004, hh: 0.003 },
  ];
  return makeLoftGeometry(sections, 8, null);
}

/**
 * Head: a smooth slightly-egg-shaped skull in model coordinates. The bill root
 * is embedded in its front so the forehead flows straight into the culmen ridge
 * while the cheeks wrap around the base of the pouch.
 */
function buildHeadGeometry() {
  const g = new THREE.SphereGeometry(0.265, 30, 22);
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(0, 2.5, 0.185),
    new THREE.Quaternion(),
    new THREE.Vector3(0.96, 0.985, 1.045),
  ));
  g.deleteAttribute('uv');
  const cBack = new THREE.Color(0xfff9ef);
  const cFace = new THREE.Color(0xfff0e0);
  paintGeometry(g, (x, y, z, out) => {
    out.copy(cBack).lerp(cFace, clamp01((z - 0.12) / 0.34) * 0.8);
    out.offsetHSL(0, 0, clamp01((y - 2.5) / 0.26) * 0.02);
  });
  return g;
}

/** Expressive tapered brow (inner part thicker, outer tail drooping) for one eye. */
function makeBrowGeometry(side) {
  const parts = [];
  const mk = (w, h, d, r, x, y, z, rz) => {
    const g = roundedBox(w, h, d, r, 1);
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)),
      new THREE.Vector3(1, 1, 1),
    ));
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  mk(0.078, 0.027, 0.042, 0.012, -side * 0.016, 0.005, 0, side * 0.05);
  mk(0.062, 0.019, 0.036, 0.009, side * 0.048, -0.017, -0.004, -side * 0.26);
  const merged = mergeGeometries(parts, false);
  merged.computeBoundingSphere();
  return merged;
}

export class Pelican {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'PelicanRider';
    this.root.scale.setScalar(PELICAN_SCALE);

    this.tilt = new THREE.Group();
    this.tilt.name = 'Tilt';
    this.root.add(this.tilt);

    // ---------- Bicycle ----------
    this.bike = createBicycle('standard');
    this.bikeCache = new Map([['standard', this.bike]]);
    this.tilt.add(this.bike.group);

    // ---------- Materials (unified PBR: velvet-sheen feathers, clear-coated bill & eyes) ----------
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, ...o });
    const mats = {
      // layered plumage: soft sheen catches rim light like real down
      feather: MAT.feather(0xf6f1e6, { rough: 0.8, sheen: 0.42, sheenColor: 0xfff1dc }),
      featherCream: MAT.feather(0xf3e6cd, { rough: 0.82, sheen: 0.4, sheenColor: 0xffe9cc }),
      featherShade: MAT.feather(0xe4e9e8, { rough: 0.8, sheen: 0.36, sheenColor: 0xe6f2ff }),
      featherDark: MAT.feather(0x4d5a74, { rough: 0.72, sheen: 0.4, sheenColor: 0x9fb4d8 }),
      brow: std({ color: 0x394150, roughness: 0.7 }),
      head: new THREE.MeshPhysicalMaterial({
        vertexColors: true, roughness: 0.74, metalness: 0,
        sheen: 0.5, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xfff3e0),
        clearcoat: 0.18, clearcoatRoughness: 0.5, envMapIntensity: 0.9,
      }),
      face: std({ color: 0xffbea6, roughness: 0.68 }),
      // glossy keratin bill with clear-coat highlight
      beak: new THREE.MeshPhysicalMaterial({
        vertexColors: true, roughness: 0.3, metalness: 0.02,
        clearcoat: 0.8, clearcoatRoughness: 0.14, envMapIntensity: 1.25,
      }),
      // stretchy throat pouch: soft translucent-looking sheen
      pouch: new THREE.MeshPhysicalMaterial({
        vertexColors: true, roughness: 0.42, metalness: 0.02,
        sheen: 0.55, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xffb8a0),
        clearcoat: 0.35, clearcoatRoughness: 0.25, envMapIntensity: 1.05,
      }),
      eyeWhite: MAT.glossy(0xffffff, { rough: 0.06, coat: 1.0 }),
      iris: MAT.glossy(0x2b7bc9, { rough: 0.08, coat: 1.0 }),
      pupil: MAT.glossy(0x10151d, { rough: 0.04, coat: 1.0 }),
      highlight: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      eye: new THREE.MeshPhysicalMaterial({
        vertexColors: true, roughness: 0.05, metalness: 0.0,
        clearcoat: 1.0, clearcoatRoughness: 0.02, envMapIntensity: 1.7,
      }),
      leg: new THREE.MeshPhysicalMaterial({ color: 0xffa41f, roughness: 0.52, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
      foot: new THREE.MeshPhysicalMaterial({ color: 0xffb226, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.35 }),
      scarf: new THREE.MeshPhysicalMaterial({ color: 0xe63c48, roughness: 0.72, metalness: 0, sheen: 1.0, sheenRoughness: 0.35, sheenColor: new THREE.Color(0xffd0d4) }),
      scarfTip: new THREE.MeshPhysicalMaterial({ color: 0xfff3da, roughness: 0.75, metalness: 0, sheen: 0.8, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xffffff) }),
      nostril: std({ color: 0xc9681f, roughness: 0.5 }),
    };
    this.mats = mats;
    // materials that flash red when the pelican is hurt
    this._flashMats = [mats.feather, mats.featherCream, mats.featherShade, mats.head];
    for (const m of this._flashMats) { m.emissive = m.emissive || new THREE.Color(0); m.emissive.setRGB(0, 0, 0); }

    // ---------- Rider (pelican body) ----------
    this.rider = new THREE.Group();
    this.rider.name = 'PelicanBody';
    this.tilt.add(this.rider);

    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.copy(BODY_PIVOT_POS);
    this.rider.add(this.bodyPivot);
    this.bodyInner = new THREE.Group();
    this.bodyInner.position.copy(BODY_PIVOT_POS).multiplyScalar(-1);
    this.bodyPivot.add(this.bodyInner);

    // Torso — a plump forward-leaning egg
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 26, 20), mats.feather);
    torso.scale.set(0.96, 1.08, 1.14);
    torso.position.set(0, 1.64, -0.31);
    torso.rotation.x = -0.34;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyInner.add(torso);

    // Layered feather blades across the upper back (shingled, pointing down-back)
    const backBatch = new GeometryBatch();
    const backFine = new GeometryBatch();
    const backFeatherDefs = [
      // [x, y, z, yaw, pitch, length, width, cream?]
      [-0.17, 1.91, -0.43, Math.PI - 0.2, -0.92, 0.3, 0.075, 0],
      [0.0, 1.94, -0.44, Math.PI, -0.86, 0.32, 0.08, 1],
      [0.17, 1.91, -0.43, Math.PI + 0.2, -0.92, 0.3, 0.075, 0],
      [-0.21, 1.79, -0.5, Math.PI - 0.26, -1.05, 0.34, 0.082, 1],
      [0.0, 1.8, -0.53, Math.PI, -1.02, 0.36, 0.088, 0],
      [0.21, 1.79, -0.5, Math.PI + 0.26, -1.05, 0.34, 0.082, 1],
      [-0.11, 1.66, -0.56, Math.PI - 0.14, -1.16, 0.34, 0.08, 0],
      [0.11, 1.66, -0.56, Math.PI + 0.14, -1.16, 0.34, 0.08, 1],
      // 4.0: lower mantle / flank / rump coverts — denser layered plumage silhouette
      [-0.28, 1.82, -0.43, Math.PI - 0.55, -1.0, 0.28, 0.07, 0],
      [0.28, 1.82, -0.43, Math.PI + 0.55, -1.0, 0.28, 0.07, 1],
      [-0.34, 1.68, -0.4, Math.PI - 0.72, -1.1, 0.27, 0.07, 1],
      [0.34, 1.68, -0.4, Math.PI + 0.72, -1.1, 0.27, 0.07, 0],
      [-0.22, 1.57, -0.5, Math.PI - 0.3, -1.22, 0.3, 0.075, 0],
      [0.22, 1.57, -0.5, Math.PI + 0.3, -1.22, 0.3, 0.075, 1],
      [0.0, 1.53, -0.6, Math.PI, -1.28, 0.3, 0.08, 0],
      [-0.36, 1.86, -0.28, Math.PI - 0.95, -0.9, 0.22, 0.06, 0],
      [0.36, 1.86, -0.28, Math.PI + 0.95, -0.9, 0.22, 0.06, 1],
    ];
    for (const [bx, by, bz, yaw, pitch, len, wid, cream] of backFeatherDefs) {
      const geo = makeFeatherGeometry(len, wid, 0.022, 0.045);
      (cream ? backFine : backBatch).add(geo, cream ? mats.featherCream : mats.feather, {
        pos: [bx, by, bz],
        rot: [pitch, yaw, 0],
      });
    }
    this.bodyInner.add(backBatch.build({ castShadow: false, receiveShadow: false, name: 'BackFeathers' }));
    this.bodyInner.add(backFine.build({ castShadow: false, receiveShadow: false, name: 'BackFeathersCream' }));

    // Short fanned tail feathers (merged into one mesh)
    const tailBatch = new GeometryBatch();
    for (let i = -2; i <= 2; i++) {
      const k = Math.abs(i);
      const len = 0.44 - k * 0.055;
      tailBatch.add(makeFeatherGeometry(len, 0.07 - k * 0.008, 0.022, 0.03), mats.featherCream, {
        pos: [i * 0.035, 1.54 - k * 0.012, -0.66],
        rot: [-0.5 + k * 0.05, Math.PI + i * 0.2, i * 0.07],
      });
    }
    this.bodyInner.add(tailBatch.build({ castShadow: true, receiveShadow: false, name: 'TailFeathers' }));

    // Fluffy shoulder puffs (static part of wings, merged)
    this.shoulderL = new THREE.Object3D();
    this.shoulderL.position.set(0.36, 1.875, -0.11);
    this.shoulderR = new THREE.Object3D();
    this.shoulderR.position.set(-0.36, 1.875, -0.11);
    this.bodyInner.add(this.shoulderL, this.shoulderR);
    const puffBatch = new GeometryBatch();
    for (const sx of [1, -1]) {
      puffBatch.addSphere(0.155, mats.feather, { pos: [sx * 0.36, 1.875, -0.11], scale: [0.95, 1.0, 1.08], segments: 14 });
    }
    this.bodyInner.add(puffBatch.build({ castShadow: true, receiveShadow: true, name: 'ShoulderPuffs' }));

    // Hip anchors
    this.hipL = new THREE.Object3D();
    this.hipL.position.set(0.185, 1.385, -0.27);
    this.hipR = new THREE.Object3D();
    this.hipR.position.set(-0.185, 1.385, -0.27);
    this.bodyInner.add(this.hipL, this.hipR);

    // Neck (S-curved tube + base / nape / throat blending puffs, merged)
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.95, -0.15),
      new THREE.Vector3(0, 2.09, -0.1),
      new THREE.Vector3(0, 2.22, -0.045),
      new THREE.Vector3(0, 2.335, 0.02),
      new THREE.Vector3(0, 2.43, 0.08),
    ]);
    const neckBatch = new GeometryBatch();
    neckBatch.add(new THREE.TubeGeometry(neckCurve, 20, 0.112, 12, false), mats.feather);
    neckBatch.addSphere(0.17, mats.feather, { pos: [0, 1.93, -0.16], scale: [1.22, 0.72, 1.1], segments: 14 });
    neckBatch.addSphere(0.145, mats.feather, { pos: [0, 2.4, 0.055], scale: [1.1, 0.9, 1.05], segments: 16 }); // nape blend
    neckBatch.addSphere(0.16, mats.feather, { pos: [0, 2.38, 0.255], scale: [0.86, 0.72, 1.08], segments: 16 }); // throat / chin puff
    this.bodyInner.add(neckBatch.build({ castShadow: true, receiveShadow: true, name: 'Neck' }));

    // Scarf collar + knot
    const collarGeo = new THREE.TorusGeometry(0.135, 0.052, 8, 20);
    const collar = new THREE.Mesh(collarGeo, mats.scarf);
    collar.position.set(0, 2.025, -0.11);
    collar.rotation.x = Math.PI / 2 - 0.25;
    collar.castShadow = true;
    this.bodyInner.add(collar);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), mats.scarf);
    knot.position.set(0.115, 2.03, -0.235);
    knot.scale.set(1.1, 0.9, 0.85);
    knot.castShadow = true;
    this.bodyInner.add(knot);

    // Scarf tails (chain of segments waving behind the pelican)
    this.scarfTails = [];
    const buildTail = (offsetX, segCount, width, length) => {
      const segs = [];
      let parent = this.bodyInner;
      for (let i = 0; i < segCount; i++) {
        const pivot = new THREE.Group();
        if (i === 0) pivot.position.set(offsetX, 2.02, -0.265);
        else pivot.position.set(0, 0, -length);
        parent.add(pivot);
        const mesh = new THREE.Mesh(roundedBox(width, 0.024, length * 0.96, 0.012, 1), i === segCount - 1 ? mats.scarfTip : mats.scarf);
        mesh.position.z = -length * 0.5;
        mesh.castShadow = i < 2;
        pivot.add(mesh);
        segs.push({ pivot, mesh, baseZ: i === 0 ? offsetX : 0 });
        parent = pivot;
      }
      this.scarfTails.push({ segs, length, width });
    };
    buildTail(0.135, 5, 0.108, 0.16);
    buildTail(0.065, 4, 0.088, 0.145);

    // ---------- Head ----------
    this.headPivot = new THREE.Group();
    this.headPivot.position.copy(HEAD_PIVOT_POS);
    this.bodyInner.add(this.headPivot);
    this.headInner = new THREE.Group();
    this.headInner.position.copy(HEAD_PIVOT_POS).multiplyScalar(-1);
    this.headPivot.add(this.headInner);

    const HC = HEAD_CENTER;

    // Skull loft: rounded back of the head tapering forward into the bill root
    const headMesh = new THREE.Mesh(buildHeadGeometry(), mats.head);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headMesh.name = 'Head';
    this.headInner.add(headMesh);

    // Shaggy nape crest: a soft layered tuft draping down the back of the head
    const crestBatch = new GeometryBatch();
    const crestFine = new GeometryBatch();
    const crestDefs = [
      // [x, y, z, yaw, pitch, roll, length, width, cream?]
      [0.0, 2.645, -0.015, Math.PI, -0.62, 0, 0.28, 0.06, 0],
      [0.05, 2.63, -0.02, Math.PI - 0.22, -0.68, 0.18, 0.25, 0.055, 1],
      [-0.05, 2.63, -0.02, Math.PI + 0.22, -0.68, -0.18, 0.25, 0.055, 0],
      [0.085, 2.585, -0.03, Math.PI - 0.34, -0.8, 0.36, 0.22, 0.05, 0],
      [-0.085, 2.585, -0.03, Math.PI + 0.34, -0.8, -0.36, 0.22, 0.05, 1],
    ];
    for (const [cx, cy, cz, yaw, pitch, roll, len, wid, cream] of crestDefs) {
      (cream ? crestFine : crestBatch).add(makeFeatherGeometry(len, wid, 0.026, 0.06), cream ? mats.featherCream : mats.feather, {
        pos: [cx, cy, cz],
        rot: [pitch, yaw, roll],
      });
    }
    this.headInner.add(crestBatch.build({ castShadow: true, receiveShadow: false, name: 'Crest' }));
    this.headInner.add(crestFine.build({ castShadow: false, receiveShadow: false, name: 'CrestCream' }));

    // Eyes — bare salmon eye-ring + sclera/iris/pupil/glints + tapered brow
    this.eyes = [];
    for (const side of [1, -1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.166, HC.y + 0.072, HC.z + 0.155);
      eyeGroup.rotation.y = side * 0.5;
      const socket = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), mats.face);
      socket.scale.set(0.102, 0.115, 0.036);
      socket.position.set(0, 0, 0.002);
      socket.castShadow = false;
      eyeGroup.add(socket);
      const eyeGeo = buildColoredGeometry([
        { geo: new THREE.SphereGeometry(0.09, 20, 15), color: 0xffffff, scale: [0.86, 1.0, 0.5] },
        { geo: new THREE.SphereGeometry(0.06, 15, 11), color: 0x1f66b0, pos: [side * -0.006, 0.0, 0.033], scale: [0.96, 1.0, 0.5] },
        { geo: new THREE.SphereGeometry(0.05, 14, 10), color: 0x3f9bea, pos: [side * -0.007, 0.0, 0.041], scale: [0.95, 1.0, 0.48] },
        { geo: new THREE.SphereGeometry(0.033, 12, 9), color: 0x0d1219, pos: [side * -0.008, 0.0, 0.06], scale: [0.95, 1.0, 0.42] },
        { geo: new THREE.SphereGeometry(0.015, 8, 6), color: 0xffffff, pos: [side * -0.008 + 0.021, 0.027, 0.073] },
        { geo: new THREE.SphereGeometry(0.007, 6, 5), color: 0xffffff, pos: [side * -0.008 - 0.017, -0.019, 0.071] },
      ]);
      const ball = new THREE.Mesh(eyeGeo, mats.eye);
      ball.castShadow = false;
      eyeGroup.add(ball);
      const brow = new THREE.Mesh(makeBrowGeometry(side), mats.brow);
      brow.position.set(side * 0.002, 0.104, 0.052);
      brow.castShadow = false;
      eyeGroup.add(brow);
      this.headInner.add(eyeGroup);
      this.eyes.push({ group: eyeGroup, ball, brow, side, baseBrowY: 0.104 });
    }

    // Beak (upper mandible) with its hooked nail
    const upperBeak = new THREE.Mesh(buildUpperBeakGeometry(), mats.beak);
    upperBeak.position.copy(BEAK_PIVOT);
    upperBeak.castShadow = true;
    this.headInner.add(upperBeak);
    this.upperBeak = upperBeak;
    // Subtle nostril slits near the base of the bill (move with the upper mandible)
    const nostrilBatch = new GeometryBatch();
    for (const side of [1, -1]) {
      nostrilBatch.addSphere(0.02, mats.nostril, {
        pos: [side * 0.06, 0.097, 0.22],
        scale: [0.42, 0.22, 2.3],
        rot: [0, side * -0.08, side * -0.12],
        segments: 10,
      });
    }
    const nostrils = nostrilBatch.build({ castShadow: false, receiveShadow: false, name: 'Nostrils' });
    nostrils.position.copy(BEAK_PIVOT);
    this.headInner.add(nostrils);

    // Lower jaw + the iconic stretchy throat pouch
    this.jawPivot = new THREE.Group();
    this.jawPivot.position.copy(BEAK_PIVOT);
    this.headInner.add(this.jawPivot);
    this.jawInner = new THREE.Group();
    this.jawInner.position.copy(BEAK_PIVOT).multiplyScalar(-1);
    this.jawPivot.add(this.jawInner);
    const pouch = new THREE.Mesh(buildPouchGeometry(), mats.pouch);
    pouch.position.copy(BEAK_PIVOT);
    pouch.castShadow = true;
    this.jawInner.add(pouch);
    this.pouch = pouch;

    // Lower mandible branches hugging the top edges of the pouch (both sides merged)
    const lowerMandible = new THREE.Mesh(buildLowerMandibleGeometry(), mats.beak);
    lowerMandible.position.copy(BEAK_PIVOT);
    lowerMandible.castShadow = false;
    this.jawInner.add(lowerMandible);

    // Little fish that appears in the beak when collecting (one vertex-coloured mesh,
    // tinted via material.color so every fish species looks different).
    const fishMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, vertexColors: true, roughness: 0.4, metalness: 0.1 });
    const fishGeo = buildColoredGeometry([
      { geo: new THREE.SphereGeometry(0.11, 12, 9), color: 0xffffff, scale: [0.72, 1.0, 1.75] },
      { geo: new THREE.ConeGeometry(0.09, 0.18, 5), color: 0xffffff, pos: [0, 0, -0.23], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.45] },
      { geo: new THREE.ConeGeometry(0.06, 0.14, 5), color: 0xffffff, pos: [0, 0.12, 0.02], scale: [0.4, 1, 1] },
      { geo: new THREE.SphereGeometry(0.018, 6, 5), color: 0x0c1016, pos: [0.065, 0.03, 0.14] },
      { geo: new THREE.SphereGeometry(0.018, 6, 5), color: 0x0c1016, pos: [-0.065, 0.03, 0.14] },
    ]);
    const fish = new THREE.Mesh(fishGeo, fishMat);
    fish.position.set(BEAK_PIVOT.x, BEAK_PIVOT.y - 0.085, BEAK_PIVOT.z + 0.56);
    fish.rotation.set(0.12, 0, 0.25);
    fish.visible = false;
    fish.castShadow = false;
    this.jawInner.add(fish);
    this.chompFish = fish;
    this.chompFishMat = fishMat;

    // ---------- Limbs (IK-driven, live directly under rider) ----------
    const limbGroup = new THREE.Group();
    limbGroup.name = 'Limbs';
    this.rider.add(limbGroup);

    const armGeoCache = new Map();
    const limbed = (radius, mat) => {
      if (!armGeoCache.has(radius)) armGeoCache.set(radius, makeLimbGeometry(radius, 10, 4));
      const mesh = new THREE.Mesh(armGeoCache.get(radius), mat);
      mesh.castShadow = true;
      return mesh;
    };
    this.armUpper = { L: limbed(0.105, mats.feather), R: limbed(0.105, mats.feather) };
    this.armFore = { L: limbed(0.084, mats.feather), R: limbed(0.084, mats.feather) };
    this.thigh = { L: limbed(0.095, mats.feather), R: limbed(0.095, mats.feather) };
    this.shin = { L: limbed(0.046, mats.leg), R: limbed(0.046, mats.leg) };
    this.knee = {};
    this.elbow = {};
    for (const k of ['L', 'R']) {
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), mats.leg);
      knee.castShadow = true;
      this.knee[k] = knee;
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), mats.feather);
      elbow.castShadow = true;
      this.elbow[k] = elbow;
      limbGroup.add(this.armUpper[k], this.armFore[k], elbow, this.thigh[k], this.shin[k], knee);
    }

    // Wing-tip "mitten" hands (palm + merged finger tips = 2 meshes per hand)
    const handGeo = new THREE.SphereGeometry(0.12, 14, 11);
    handGeo.scale(1.05, 0.92, 1.28);
    const tipParts = [];
    for (let i = -1; i <= 1; i++) {
      const g = new THREE.ConeGeometry(0.04, 0.21, 6);
      g.applyMatrix4(
        new THREE.Matrix4().compose(
          new THREE.Vector3(i * 0.055, 0.035, -0.155),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.72, 0, i * 0.2)),
          new THREE.Vector3(1, 1, 1),
        ),
      );
      tipParts.push(g);
    }
    const tipsGeo = mergeGeometries(tipParts, false);
    this.hands = {};
    // layered flight-feather fan behind the palm (4.0): long primary blades in two tones
    const fanBatch = new GeometryBatch();
    for (let i = 0; i < 5; i++) {
      const off = i - 2;
      const len = 0.36 - Math.abs(off) * 0.035;
      fanBatch.add(makeFeatherGeometry(len, 0.05, 0.018, 0.07), i % 2 === 0 ? mats.featherCream : mats.feather, {
        pos: [off * 0.042, 0.028, -0.08],
        rot: [-0.18, Math.PI + off * 0.16, off * 0.1],
      });
    }
    const fanGeoBuilt = fanBatch.build({ castShadow: false, receiveShadow: false, name: 'WingFeatherFan' });
    const fanGeo = fanGeoBuilt.children[0]?.geometry;
    for (const k of ['L', 'R']) {
      const hand = new THREE.Group();
      const palm = new THREE.Mesh(handGeo, mats.featherShade);
      palm.castShadow = true;
      const tips = new THREE.Mesh(tipsGeo, mats.featherDark);
      tips.castShadow = false;
      hand.add(palm, tips);
      if (fanGeo) {
        const fan = new THREE.Mesh(fanGeo, fanGeoBuilt.children[0].material);
        fan.castShadow = false;
        hand.add(fan);
      }
      this.hands[k] = hand;
      limbGroup.add(hand);
    }

    // Webbed feet
    let footGeo;
    {
      const b = new GeometryBatch();
      b.addSphere(1, mats.foot, { scale: [0.125, 0.042, 0.17], pos: [0, 0, 0.02], segments: 10 });
      b.addSphere(1, mats.foot, { scale: [0.045, 0.036, 0.125], pos: [0.078, -0.004, 0.15], rot: [0, 0.38, 0], segments: 8 });
      b.addSphere(1, mats.foot, { scale: [0.045, 0.036, 0.14], pos: [0, -0.004, 0.18], segments: 8 });
      b.addSphere(1, mats.foot, { scale: [0.045, 0.036, 0.125], pos: [-0.078, -0.004, 0.15], rot: [0, -0.38, 0], segments: 8 });
      b.addSphere(1, mats.foot, { scale: [0.12, 0.018, 0.09], pos: [0, -0.014, 0.135], segments: 8 });
      const merged = b.build({ castShadow: true, receiveShadow: false, name: 'foot' });
      footGeo = merged.children[0].geometry;
    }
    this.feet = {};
    for (const k of ['L', 'R']) {
      const foot = new THREE.Mesh(footGeo, mats.foot);
      foot.castShadow = true;
      this.feet[k] = foot;
      limbGroup.add(foot);
    }

    // ---------- Shield bubble ----------
    this.shieldUniforms = {
      uColor: { value: new THREE.Color(0x58d7ff) },
      uOpacity: { value: 0.0 },
      uTime: { value: 0 },
    };
    const shieldMat = new THREE.ShaderMaterial({
      uniforms: this.shieldUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vPos;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          vPos = position;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vPos;
        void main() {
          float fres = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.4);
          float hex = 0.5 + 0.5 * sin(vPos.y * 12.0 + uTime * 4.0 + sin(vPos.x * 10.0 + uTime * 3.0));
          float a = (0.08 + fres * 0.72 + hex * 0.03) * uOpacity;
          vec3 col = mix(uColor, vec3(1.0), fres * 0.55);
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.58, 26, 18), shieldMat);
    this.shieldMesh.position.set(0, 1.6, -0.08);
    this.shieldMesh.scale.set(1.0, 1.12, 1.42);
    this.shieldMesh.visible = false;
    this.shieldMesh.renderOrder = 20;
    this.tilt.add(this.shieldMesh);

    // State for the animator
    this.anim = {
      time: 0,
      steer: 0,
      accel: 0,
      boost: 0,
      blinkTimer: 2.2,
      blinkT: 0,
      chompT: 0,
      chompDur: 0.62,
      hitT: 0,
      hitDur: 0.95,
      bounceT: 0,
      landT: 0,
      shieldPulse: 0,
      shieldVisible: 0,
      dry: 0,
      wheelSpin: 0,
      airT: 0,
      walkPhase: 0,
      punchT: 0,
      punchDur: 0.3,
      vaultT: 0,
      tumbleT: 0,
    };
    this.onFoot = false;
    // 4.8: held weapon prop on the right hand (hidden until setWeapon + on foot)
    this.heldWeapon = 'fists';
    this.heldWeaponRig = new HeldWeaponRig(this.hands.R);
    this._syncHeldWeaponVisibility();
    this.animator = new PelicanAnimator(this);

    // scratch vectors for IK targets
    this._v = {
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      c: new THREE.Vector3(),
      elbow: new THREE.Vector3(),
      knee: new THREE.Vector3(),
      pole: new THREE.Vector3(),
    };
  }

  /** Position on the roundabout. radialVel = dr/dt, forwardSpeed = tangential speed. */
  placeOnRoundabout(angle, radius, radialVel = 0, forwardSpeed = 0) {
    polarXZ(angle, radius, 0, this.root.position);
    if (forwardSpeed === 0 && radialVel === 0) {
      this.root.rotation.y = angle + Math.PI;
      return;
    }
    const vx = -Math.sin(angle) * forwardSpeed + Math.cos(angle) * radialVel;
    const vz = -Math.cos(angle) * forwardSpeed - Math.sin(angle) * radialVel;
    this.root.rotation.y = Math.atan2(vx, vz);
  }

  triggerChomp(color = '#38bdf8', big = false) {
    this.anim.chompT = this.anim.chompDur;
    this.chompFish.visible = true;
    this.chompFishMat.color.set(color);
    this.chompFish.scale.setScalar(big ? 1.06 : 0.86);
    this.anim.chompBig = big;
  }

  triggerHit() {
    this.anim.hitT = this.anim.hitDur;
  }

  triggerBlock() {
    this.anim.hitT = 0.42;
    this.anim.shieldPulse = 1;
  }

  triggerLand() {
    this.anim.landT = 0.24;
  }

  triggerBoost() {
    this.anim.boost = Math.max(this.anim.boost, 0.35);
  }

  triggerPunch() {
    this.anim.punchT = this.anim.punchDur;
  }

  /**
   * 4.8: equip a held-weapon visual on the right wing.
   * Accepts 'fists' | 'bat' | 'crowbar' | 'stunRod' | 'slingshot'; unknown ids
   * fall back to 'fists'. Idempotent — props are built once and cached, and
   * only show while walking on foot (never on the bike / driving a car).
   */
  setWeapon(id) {
    const next = normalizeHeldWeaponId(id);
    this.heldWeapon = next;
    this.heldWeaponRig?.select(next);
    this._syncHeldWeaponVisibility();
    return this.heldWeapon;
  }

  /**
   * 4.12: hide the held prop while a thrown boomerang is in flight (restored on
   * catch / expiry by Game._syncBoomerangSuppression).
   */
  setWeaponSuppressed(suppressed) {
    this.heldWeaponRig?.setSuppressed?.(suppressed);
  }

  /** Show the equipped prop only while on foot (and not gripping a steering wheel). */
  _syncHeldWeaponVisibility(driving = false) {
    const show = Boolean(this.onFoot) && !driving && this.heldWeapon !== 'fists';
    this.heldWeaponRig?.setVisible(show);
  }

  /** Forward somersault vault (on-foot Space while moving / climbing low obstacles). */
  triggerVault() {
    this.anim.vaultT = 0.55;
  }

  ringBell() {
    this.bike.ringBell();
  }

  /** Lazily build the buyable hat accessories (cap, shades, top hat, racing helmet). */
  _ensureHats() {
    if (this.hats) return;
    const hc = HEAD_CENTER;
    const root = new THREE.Group();
    root.name = 'Hats';
    this.headInner.add(root);
    const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
    const hats = {};
    // baseball cap
    const cap = new THREE.Group();
    const capMat = std(0xffc93c);
    this.capMat = capMat;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.215, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), capMat);
    crown.position.set(0, hc.y + 0.23, hc.z - 0.01);
    crown.scale.set(1.02, 0.85, 1.06);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.035, 20, 1, false, -1.2, 2.4), capMat);
    brim.position.set(0, hc.y + 0.25, hc.z + 0.22);
    brim.rotation.x = 0.12;
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), std(0xfff3d6));
    btn.position.set(0, hc.y + 0.42, hc.z - 0.01);
    cap.add(crown, brim, btn);
    hats.cap = cap;
    // sunglasses
    const shades = new THREE.Group();
    const lensM = std(0x10151d, { roughness: 0.15, metalness: 0.4 });
    for (const s of [1, -1]) {
      const lens = new THREE.Mesh(roundedBox(0.17, 0.095, 0.035, 0.035, 1), lensM);
      lens.position.set(s * 0.178, hc.y + 0.075, hc.z + 0.225);
      lens.rotation.y = s * 0.55;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.22), lensM);
      arm.position.set(s * 0.235, hc.y + 0.085, hc.z + 0.10);
      arm.rotation.y = s * -0.5;
      shades.add(lens, arm);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.03), lensM);
    bridge.position.set(0, hc.y + 0.09, hc.z + 0.37);
    shades.add(bridge);
    hats.shades = shades;
    // top hat
    const tophat = new THREE.Group();
    const felt = std(0x2d2a4a, { roughness: 0.6 });
    const brimT = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.035, 22), felt);
    brimT.position.set(0, hc.y + 0.27, hc.z);
    const crownT = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.225, 0.36, 20), felt);
    crownT.position.set(0, hc.y + 0.46, hc.z);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.228, 0.232, 0.07, 20), std(0xffd166));
    band.position.set(0, hc.y + 0.32, hc.z);
    tophat.add(brimT, crownT, band);
    hats.tophat = tophat;
    // racing helmet
    const helmet = new THREE.Group();
    const helmMat = std(0xffc93c, { roughness: 0.3, metalness: 0.15 });
    this.helmetMat = helmMat;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.275, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), helmMat);
    shell.position.set(0, hc.y + 0.06, hc.z - 0.01);
    shell.scale.set(0.98, 0.96, 1.08);
    const stripeH = new THREE.Mesh(new THREE.SphereGeometry(0.281, 22, 6, 0, Math.PI * 2, 0, Math.PI * 0.2), std(0x2b3445, { roughness: 0.4 }));
    stripeH.scale.set(0.34, 0.98, 1.1);
    stripeH.position.set(0, hc.y + 0.08, hc.z - 0.01);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.12), std(0x16202c, { roughness: 0.15, metalness: 0.4 }));
    visor.position.set(0, hc.y + 0.16, hc.z + 0.27);
    const peak = new THREE.Mesh(roundedBox(0.38, 0.035, 0.2, 0.02, 1), helmMat);
    peak.position.set(0, hc.y + 0.22, hc.z + 0.33);
    peak.rotation.x = 0.15;
    helmet.add(shell, stripeH, visor, peak);
    hats.helmet = helmet;
    for (const k of Object.keys(hats)) {
      hats[k].visible = false;
      hats[k].traverse((m) => { if (m.isMesh) m.castShadow = false; });
      root.add(hats[k]);
    }
    this.hats = hats;
  }

  /** Apply a bought outfit: scarf colours + optional hat accessory. */
  setOutfit(def = {}) {
    if (def.scarf != null) this.mats.scarf.color.setHex(def.scarf);
    if (def.tip != null) this.mats.scarfTip.color.setHex(def.tip);
    this._ensureHats();
    if (def.scarf != null) {
      this.capMat.color.setHex(def.scarf);
      this.helmetMat.color.setHex(def.scarf);
    }
    for (const [k, h] of Object.entries(this.hats)) h.visible = def.hat === k;
  }

  /**
   * 4.0: swap the visible bicycle model to one of the 10 bike types.
   * Models are built lazily and cached, so switching back and forth is free.
   */
  setBikeType(typeId = 'standard') {
    const id = typeId && this.bikeCache.has(typeId) ? typeId : (typeId || 'standard');
    if (this.bike && this.bike.type === id) return this.bike;
    let b = this.bikeCache.get(id);
    if (!b) {
      b = createBicycle(id);
      b.group.visible = false;
      this.tilt.add(b.group);
      this.bikeCache.set(id, b);
    }
    if (this.bike) this.bike.group.visible = false;
    this.bike = b;
    b.group.visible = !this.onFoot;
    // keep the held prop off the bicycle (it only lives on the hand while on foot)
    this._syncHeldWeaponVisibility();
    return b;
  }

  /** Switch the rig between riding the bicycle and walking on foot (hides / shows the bike). */
  setOnFoot(onFoot) {
    const v = Boolean(onFoot);
    if (this.onFoot === v) return;
    this.onFoot = v;
    this.bike.group.visible = !v;
    this.anim.landT = 0;
    this.anim.walkPhase = 0;
    this.tilt.position.set(0, 0, 0);
    this.tilt.rotation.set(0, 0, 0);
    if (v) this.bike.group.visible = false;
    // 4.8: hide the held prop while riding / driving, restore the equipped one on foot
    this._syncHeldWeaponVisibility();
  }

  update(dt, params = {}) {
    if (params.onFoot) {
      this.animator.updateOnFoot(dt, params);
    } else {
      this.animator.update(dt, params);
      this.heldWeaponRig?.setVisible(false);
    }
    // 4.0: hurt flash — plumage briefly glows hot red-orange when struck
    const hitT = this.anim.hitT || 0;
    const pulse = hitT > 0 ? Math.max(0, hitT / this.anim.hitDur) * (0.65 + 0.35 * Math.sin(this.anim.time * 46)) : 0;
    if (Math.abs(pulse - (this._lastPulse || 0)) > 0.004 || (pulse === 0 && this._lastPulse !== 0)) {
      this._lastPulse = pulse;
      for (const m of this._flashMats) m.emissive.setRGB(1.0 * pulse, 0.24 * pulse, 0.16 * pulse);
    }
  }
}
