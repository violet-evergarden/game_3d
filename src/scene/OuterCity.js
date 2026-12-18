import * as THREE from 'three';
import { GeometryBatch } from '../utils/three.js';
import { makeBuildingBoxGeometry, inwardYaw } from './City.js';
import { makeFacadeTextures, makeStripeTexture, makeGlowTexture } from './textures.js';
import { batchStreetLamp } from './props.js';
import { OuterTraffic } from './OuterTraffic.js';
import {
  RING_IN,
  RING_OUT,
  RING_MID,
  RING_LANE_IN,
  RING_LANE_OUT,
  OUTER_WALK_INNER,
  OUTER_WALK_OUTER,
  LOCAL_HALF,
  LOCAL_STREETS,
  STREET_END_R,
  OUTER_FACE_R,
  TOWER_FACE_R,
} from './outerLayout.js';
import { polarXZ, ENTRY_ANGLES, APPROACH_HALF_WIDTH } from '../game/constants.js';
import { mulberry32, wrapAngle, TAU } from '../utils/math.js';

const Q = Math.PI / 2;
const GT = Math.PI / 2;
const TRIM = '#fff7e8';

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
};

/** Cached facade parameter sets (materials/textures are shared between buildings). */
const OUTER_STYLES = {
  'apt-a': { wall: WALL.softblue, accent: ACC.navy, floors: 6, cols: 5, style: 'apartment', seed: 601 },
  'apt-b': { wall: WALL.mint, accent: ACC.teal, floors: 7, cols: 5, style: 'apartment', seed: 602 },
  'apt-c': { wall: WALL.peach, accent: ACC.coral, floors: 6, cols: 5, style: 'apartment', seed: 603 },
  'apt-d': { wall: WALL.cream, accent: ACC.orange, floors: 7, cols: 5, style: 'apartment', seed: 604 },
  'apt-e': { wall: WALL.lilac, accent: ACC.purple, floors: 6, cols: 5, style: 'apartment', seed: 605 },
  'apt-f': { wall: WALL.butter, accent: ACC.teal, floors: 6, cols: 5, style: 'apartment', seed: 606 },
  'tower-a': { wall: WALL.softblue, accent: ACC.navy, floors: 10, cols: 6, style: 'office', seed: 651 },
  'tower-b': { wall: WALL.mint, accent: ACC.teal, floors: 9, cols: 6, style: 'office', seed: 652 },
  'tower-c': { wall: WALL.lilac, accent: ACC.purple, floors: 9, cols: 6, style: 'apartment', seed: 653 },
  'tower-d': { wall: WALL.cream, accent: ACC.coral, floors: 10, cols: 6, style: 'apartment', seed: 654 },
};

function cloneTex(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

function localPolar(a, r, lx, lz, y = 0, out = new THREE.Vector3()) {
  const tx = -Math.sin(a);
  const tz = -Math.cos(a);
  const ox = Math.cos(a);
  const oz = -Math.sin(a);
  return out.set(Math.cos(a) * r + tx * lx + ox * lz, y, -Math.sin(a) * r + tz * lx + oz * lz);
}

function makeArrowGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -1.25);
  s.lineTo(0.5, -0.28);
  s.lineTo(0.19, -0.28);
  s.lineTo(0.19, 0.92);
  s.lineTo(-0.19, 0.92);
  s.lineTo(-0.19, -0.28);
  s.lineTo(-0.5, -0.28);
  s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Add ring-arc geometry to a batch, leaving gaps for the given road corridors. */
function addGappedArcs(batch, r0, r1, y, material, corridors, rRef, segsPerArc = 8) {
  const cs = corridors
    .map((c) => ({ a: ((c.a % TAU) + TAU) % TAU, g: c.halfWidth / rRef }))
    .sort((x, y2) => x.a - y2.a);
  for (let i = 0; i < cs.length; i++) {
    const c0 = cs[i];
    const c1 = cs[(i + 1) % cs.length];
    const start = c0.a + c0.g;
    const end = c1.a + (i === cs.length - 1 ? TAU : 0) - c1.g;
    const len = end - start;
    if (len <= 0.02) continue;
    const geo = new THREE.RingGeometry(r0, r1, segsPerArc, 1, start, len);
    geo.rotateX(-Math.PI / 2);
    batch.add(geo, material, { pos: [0, y, 0] });
  }
}

const OUTER_ROW = [
  // Q0 — east
  { quad: 0, rel: 0.3, kind: 'shop', sign: '鲜果超市', wall: WALL.butter, accent: ACC.green, floors: 2, height: 10.4, width: 14.6, depth: 12.0, roof: 'roofTerracotta', seed: 501 },
  { quad: 0, rel: 0.54, cacheKey: 'apt-a', height: 22.0, width: 13.0, depth: 11.5, roof: 'roofSlab' },
  { quad: 0, rel: 1.031, kind: 'shop', sign: '星光影院', wall: WALL.lilac, accent: ACC.purple, floors: 3, height: 13.4, width: 13.0, depth: 11.5, roof: 'roofBlue', seed: 502 },
  { quad: 0, rel: 1.271, cacheKey: 'apt-d', height: 25.5, width: 14.6, depth: 12.0, roof: 'roofTeal' },
  // Q1 — north
  { quad: 1, rel: 0.3, kind: 'shop', sign: '清心茶馆', wall: WALL.mint, accent: ACC.teal, floors: 2, height: 10.2, width: 14.6, depth: 12.0, roof: 'roofBlue', seed: 503 },
  { quad: 1, rel: 0.54, cacheKey: 'apt-c', height: 21.0, width: 13.0, depth: 11.5, roof: 'roofTerracotta' },
  { quad: 1, rel: 1.031, kind: 'shop', sign: '康宁药房', wall: WALL.cream, accent: ACC.green, floors: 3, height: 12.8, width: 13.0, depth: 11.5, roof: 'roofTeal', seed: 504 },
  { quad: 1, rel: 1.271, cacheKey: 'apt-e', height: 24.0, width: 14.6, depth: 12.0, roof: 'roofSlab' },
  // Q2 — west
  { quad: 2, rel: 0.3, kind: 'shop', sign: '老街火锅', wall: WALL.rose, accent: ACC.red, floors: 3, height: 13.0, width: 14.6, depth: 12.0, roof: 'roofTerracotta', seed: 505 },
  { quad: 2, rel: 0.54, cacheKey: 'apt-f', height: 23.0, width: 13.0, depth: 11.5, roof: 'roofBlue' },
  { quad: 2, rel: 1.031, kind: 'shop', sign: '电玩城', wall: WALL.softblue, accent: ACC.purple, floors: 2, height: 11.0, width: 13.0, depth: 11.5, roof: 'roofBlue', seed: 506 },
  { quad: 2, rel: 1.271, cacheKey: 'apt-a', height: 26.0, width: 14.6, depth: 12.0, roof: 'roofTeal' },
  // Q3 — south
  { quad: 3, rel: 0.3, kind: 'shop', sign: '豚骨拉面', wall: WALL.cream, accent: ACC.orange, floors: 2, height: 10.2, width: 14.6, depth: 12.0, roof: 'roofTerracotta', seed: 507 },
  { quad: 3, rel: 0.54, cacheKey: 'apt-b', height: 20.5, width: 13.0, depth: 11.5, roof: 'roofTeal' },
  { quad: 3, rel: 1.031, kind: 'shop', sign: '萌宠小屋', wall: WALL.seafoam, accent: ACC.pink, floors: 2, height: 10.8, width: 13.5, depth: 11.5, roof: 'roofCream', seed: 508 },
  { quad: 3, rel: 1.271, cacheKey: 'apt-d', height: 24.5, width: 14.6, depth: 12.0, roof: 'roofSlab' },
];

const TOWERS = [
  { quad: 0, rel: 0.42, cacheKey: 'tower-a', height: 44, width: 21, depth: 13, roof: 'roofSlab' },
  { quad: 0, rel: 1.151, cacheKey: 'tower-c', height: 36, width: 21, depth: 13, roof: 'roofTeal' },
  { quad: 1, rel: 0.42, cacheKey: 'tower-b', height: 38, width: 21, depth: 13, roof: 'roofBlue' },
  { quad: 1, rel: 1.151, cacheKey: 'tower-d', height: 46, width: 21, depth: 13, roof: 'roofTerracotta' },
  { quad: 2, rel: 0.42, cacheKey: 'tower-d', height: 36, width: 21, depth: 13, roof: 'roofSlab' },
  { quad: 2, rel: 1.151, cacheKey: 'tower-a', height: 42, width: 21, depth: 13, roof: 'roofBlue' },
  { quad: 3, rel: 0.42, cacheKey: 'tower-c', height: 34, width: 21, depth: 13, roof: 'roofSlab' },
  { quad: 3, rel: 1.151, cacheKey: 'tower-b', height: 40, width: 21, depth: 13, roof: 'roofTeal' },
];

/**
 * The outer city district: a two-way Ring Avenue with crosswalks and lamps,
 * four diagonal local streets, a ring of 16 storefronts/apartments, 8 skyline
 * towers, instanced greenery and lightweight ambient traffic.
 */
export class OuterCity {
  constructor(scene, palette, { quality = 'high' } = {}) {
    this.scene = scene;
    this.palette = palette;
    this.quality = quality;
    this.group = new THREE.Group();
    this.group.name = 'OuterCity';
    scene.add(this.group);
    this.matCache = new Map();
    this.glowPoints = [];
    this.time = 0;

    this._buildRingAvenue();
    this._buildLocalStreets();
    this._buildOuterBuildings();
    this._buildOuterTrees();
    this._buildOuterGlows();
    this.traffic = new OuterTraffic(this.group, { quality });
  }

  _entryCorridors(extra = 0) {
    return ENTRY_ANGLES.map((a) => ({ a, halfWidth: APPROACH_HALF_WIDTH + 2.45 + extra }));
  }

  _junctionCorridors(extra = 0) {
    return [
      ...ENTRY_ANGLES.map((a) => ({ a, halfWidth: APPROACH_HALF_WIDTH + 2.45 + extra })),
      ...LOCAL_STREETS.map((a) => ({ a, halfWidth: LOCAL_HALF + 2.1 + extra })),
    ];
  }

  /* --------------------------- Ring Avenue --------------------------- */

  _buildRingAvenue() {
    const p = this.palette;

    // Asphalt ring
    const asphalt = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.asphaltTex, 30, 30), roughness: 0.96 });
    const roadGeo = new THREE.RingGeometry(RING_IN, RING_OUT, 144, 1);
    roadGeo.rotateX(-Math.PI / 2);
    const road = new THREE.Mesh(roadGeo, asphalt);
    road.position.y = 0.03;
    road.receiveShadow = true;
    road.name = 'RingAvenueRoad';
    this.group.add(road);

    // Sidewalks, kerbs
    const swMat = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.sidewalkTex, 22, 22), roughness: 0.92 });
    const swBatch = new GeometryBatch();
    const kerbBatch = new GeometryBatch();
    const entryC = this._entryCorridors(0.15);
    const junctionC = this._junctionCorridors(0.15);
    // Inner sidewalk (only broken at radial avenues)
    addGappedArcs(swBatch, 64.06, 65.2, 0.16, swMat, entryC, 66, 10);
    addGappedArcs(kerbBatch, 64.95, 65.24, 0.19, p.curbCream, entryC, 66, 8);
    // Outer sidewalk (broken at avenues + local streets)
    addGappedArcs(swBatch, OUTER_WALK_INNER, OUTER_WALK_OUTER - 0.04, 0.14, swMat, junctionC, 74.6, 10);
    addGappedArcs(kerbBatch, OUTER_WALK_INNER - 0.02, OUTER_WALK_INNER + 0.34, 0.174, p.curbCream, junctionC, 74.6, 8);
    addGappedArcs(kerbBatch, OUTER_WALK_OUTER - 0.32, OUTER_WALK_OUTER - 0.08, 0.152, p.stoneShade, junctionC, 74.6, 8);
    this.group.add(swBatch.build({ castShadow: false, receiveShadow: true, name: 'RingAvenueSidewalks' }));
    this.group.add(kerbBatch.build({ castShadow: false, receiveShadow: true, name: 'RingAvenueKerbs' }));

    // Paint: edge lines, centre dashes, arrows, crosswalks & stop lines
    const edgeBatch = new GeometryBatch();
    const paintBatch = new GeometryBatch();
    addGappedArcs(edgeBatch, RING_IN + 0.36, RING_IN + 0.48, 0.044, p.paintWarm, this._entryCorridors(1.1), 66, 10);
    addGappedArcs(edgeBatch, RING_OUT - 0.48, RING_OUT - 0.36, 0.044, p.paint, this._junctionCorridors(1.1), 73, 10);

    const corridors = this._junctionCorridors(0);
    const blocked = (a, r, extra = 0) => corridors.some((c) => Math.abs(wrapAngle(a - c.a)) * r < c.halfWidth + extra);

    // Dashed centre line at r = RING_MID
    const step = 3.9 / RING_MID;
    const dashCount = Math.floor(TAU / step);
    for (let k = 0; k < dashCount; k++) {
      const a = k * step;
      if (blocked(a, RING_MID, 1.4)) continue;
      const pos = polarXZ(a, RING_MID, 0.046);
      paintBatch.add(new THREE.BoxGeometry(1.85, 0.02, 0.15), p.paint, { pos: [pos.x, pos.y, pos.z], rot: [0, a + GT, 0] });
    }

    // Direction arrows on both lanes (inner lane +, outer lane −)
    const arrowGeo = makeArrowGeometry();
    for (let k = 0; k < 8; k++) {
      const a = (k + 0.5) * (TAU / 8);
      for (const [laneR, dir] of [
        [RING_LANE_IN, 1],
        [RING_LANE_OUT, -1],
      ]) {
        const pos = polarXZ(a, laneR, 0.048);
        paintBatch.add(arrowGeo, p.paint, {
          pos: [pos.x, pos.y, pos.z],
          rot: [0, dir > 0 ? a + Math.PI : a, 0],
          scale: 0.82,
        });
      }
    }

    // Crosswalks across Ring Avenue at all eight junctions
    const zebra = [];
    for (const c of [...ENTRY_ANGLES.map((a) => ({ a, entry: true })), ...LOCAL_STREETS.map((a) => ({ a, entry: false }))]) {
      zebra.push(c);
      for (let rr = RING_IN + 0.55; rr <= RING_OUT - 0.55; rr += 0.95) {
        const pos = polarXZ(c.a, rr, 0.05);
        paintBatch.add(new THREE.BoxGeometry(2.8, 0.02, 0.48), p.paint, { pos: [pos.x, pos.y, pos.z], rot: [0, c.a + GT, 0] });
      }
    }

    // Crosswalks & stop lines across the radial avenues just outside Ring Avenue
    for (const a of ENTRY_ANGLES) {
      for (const rr of [62.6, 78.5]) {
        for (let i = 0; i < 9; i++) {
          const lx = -3.8 + i * 0.95;
          const pos = localPolar(a, rr, lx, 0, 0.042);
          paintBatch.add(new THREE.BoxGeometry(0.48, 0.02, 2.8), p.paint, { pos: [pos.x, pos.y, pos.z], rot: [0, a + GT, 0] });
        }
      }
      // Stop lines on the incoming lane before entering Ring Avenue (outside & inside)
      for (const [rr, lx] of [[81.2, 2.1], [59.8, 2.1]]) {
        const pos = localPolar(a, rr, lx, 0, 0.042);
        paintBatch.add(new THREE.BoxGeometry(4.0, 0.02, 0.32), p.paint, { pos: [pos.x, pos.y, pos.z], rot: [0, a + GT, 0] });
      }
    }

    this.group.add(edgeBatch.build({ castShadow: false, receiveShadow: true, name: 'RingAvenueEdgeLines' }));
    this.group.add(paintBatch.build({ castShadow: false, receiveShadow: true, name: 'RingAvenuePaint' }));

    // Street lamps around Ring Avenue (merged into two meshes)
    const lampBatch = new GeometryBatch();
    const lampGlowBatch = new GeometryBatch();
    for (let q = 0; q < 4; q++) {
      for (const rel of [0.18, 0.6, 0.97, 1.39]) {
        const a = q * Q + rel;
        const wp = polarXZ(a, 74.62, 0.14);
        batchStreetLamp(lampBatch, lampGlowBatch, p, [wp.x, wp.y, wp.z], a + GT, { height: 5.8 });
        this.glowPoints.push(localPolar(a, 74.62, 0, -2.1, 5.95));
      }
    }
    this._lampBatch = lampBatch;
    this._lampGlowBatch = lampGlowBatch;
  }

  /* -------------------------- Local streets -------------------------- */

  _buildLocalStreets() {
    const p = this.palette;
    const roadMat = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.asphaltTex, 1.5, 16), roughness: 0.95 });
    const roadBatch = new GeometryBatch();
    const swBatch = new GeometryBatch();
    const kerbBatch = new GeometryBatch();
    const paintBatch = new GeometryBatch();
    const arrowGeo = makeArrowGeometry();
    const start = 73.0;
    const len = STREET_END_R - start;
    const mid = (start + STREET_END_R) / 2;
    const swStart = 76.25;
    const swLen = STREET_END_R - swStart;
    const swMid = (swStart + STREET_END_R) / 2;

    for (const a of LOCAL_STREETS) {
      const yaw = a + GT; // local +X = tangent, local +Z = outward
      const c = localPolar(a, mid, 0, 0, 0.004);
      roadBatch.add(new THREE.BoxGeometry(LOCAL_HALF * 2, 0.06, len), roadMat, { pos: [c.x, c.y, c.z], rot: [0, yaw, 0] });

      // Sidewalks + kerbs on both sides
      for (const sx of [-1, 1]) {
        const sw = localPolar(a, swMid, sx * (LOCAL_HALF + 0.86), 0, 0.075);
        swBatch.add(new THREE.BoxGeometry(1.72, 0.15, swLen), p.curbCream, { pos: [sw.x, sw.y, sw.z], rot: [0, yaw, 0] });
        const kb = localPolar(a, swMid, sx * (LOCAL_HALF + 0.06), 0, 0.085);
        kerbBatch.add(new THREE.BoxGeometry(0.2, 0.18, swLen), p.stoneShade, { pos: [kb.x, kb.y, kb.z], rot: [0, yaw, 0] });
      }

      const addPaint = (w, l, lx, r, mat = p.paint) => {
        const pos = localPolar(a, r, lx, 0, 0.045);
        paintBatch.add(new THREE.BoxGeometry(w, 0.02, l), mat, { pos: [pos.x, pos.y, pos.z], rot: [0, yaw, 0] });
      };
      // Edge lines
      for (const sx of [-1, 1]) addPaint(0.12, 68, sx * (LOCAL_HALF - 0.28), 115.5);
      // Dashed centre line
      for (let r = 84.5; r < STREET_END_R - 3; r += 4.2) addPaint(0.14, 1.8, 0, r + 0.9);
      // Crosswalk across the local street mouth (just outside the Ring Avenue sidewalk)
      for (let i = 0; i < 6; i++) addPaint(0.46, 2.7, -2.35 + i * 0.94, 78.4);
      // Stop line for incoming traffic
      addPaint(2.5, 0.3, 1.42, 80.7);
      // Direction arrows: incoming lane (local +X) points inward, outgoing lane (−X) points outward
      for (const rr of [88, 114, 138]) {
        let pos = localPolar(a, rr, 1.42, 0, 0.047);
        paintBatch.add(arrowGeo, p.paint, { pos: [pos.x, pos.y, pos.z], rot: [0, yaw + Math.PI, 0], scale: 0.9 });
        pos = localPolar(a, rr, -1.42, 0, 0.047);
        paintBatch.add(arrowGeo, p.paint, { pos: [pos.x, pos.y, pos.z], rot: [0, yaw, 0], scale: 0.9 });
      }
    }

    this.group.add(roadBatch.build({ castShadow: false, receiveShadow: true, name: 'LocalStreetRoads' }));
    this.group.add(swBatch.build({ castShadow: false, receiveShadow: true, name: 'LocalStreetSidewalks' }));
    this.group.add(kerbBatch.build({ castShadow: false, receiveShadow: true, name: 'LocalStreetKerbs' }));
    this.group.add(paintBatch.build({ castShadow: false, receiveShadow: true, name: 'LocalStreetPaint' }));

    // Two lamps per local street, arms reaching over the carriageway
    for (let i = 0; i < LOCAL_STREETS.length; i++) {
      const a = LOCAL_STREETS[i];
      for (const [rr, side] of [[95, 1], [131, -1]]) {
        const wp = localPolar(a, rr, side * 4.72, 0, 0.06);
        const yawLamp = side > 0 ? a + Math.PI : a;
        batchStreetLamp(this._lampBatch, this._lampGlowBatch, p, [wp.x, wp.y, wp.z], yawLamp, { height: 5.6 });
        this.glowPoints.push(localPolar(a, rr, side * 2.7, 0, 5.6 + 0.15));
      }
    }
    this.group.add(this._lampBatch.build({ castShadow: false, receiveShadow: false, name: 'OuterStreetLamps' }));
    this.group.add(this._lampGlowBatch.build({ castShadow: false, receiveShadow: false, name: 'OuterLampHeads' }));
  }

  /* ------------------------- Outer buildings ------------------------- */

  _mats(spec) {
    const key = spec.cacheKey || `unique-${spec.seed}`;
    if (this.matCache.has(key)) return this.matCache.get(key);
    const src = spec.cacheKey ? OUTER_STYLES[spec.cacheKey] : spec;
    const tex = makeFacadeTextures({
      wall: src.wall,
      trim: TRIM,
      accent: src.accent,
      style: src.kind === 'shop' ? 'shop' : src.style,
      floors: src.floors || 2,
      cols: src.cols || 4,
      sign: spec.kind === 'shop' ? spec.sign : '',
      seed: src.seed || spec.seed || 1,
      shop: spec.kind === 'shop',
    });
    const mats = {
      front: new THREE.MeshStandardMaterial({ map: tex.front, roughness: 0.88 }),
      side: new THREE.MeshStandardMaterial({ map: tex.side, roughness: 0.88 }),
    };
    if (spec.cacheKey) this.matCache.set(key, mats);
    return mats;
  }

  _createOuterBuilding(spec) {
    const p = this.palette;
    const rng = mulberry32((spec.seed || 700) * 11 + 5);
    const w = spec.width;
    const d = spec.depth;
    const h = spec.height;
    const angle = spec.quad * Q + spec.rel;
    const rFront = spec.tower ? TOWER_FACE_R : OUTER_FACE_R;
    const group = new THREE.Group();
    group.position.copy(polarXZ(angle, rFront + d / 2, 0.02));
    group.rotation.y = inwardYaw(angle);
    group.name = spec.sign || `OuterBuilding-${spec.cacheKey || spec.seed}`;

    const mats = this._mats(spec);
    const roofMat = p[spec.roof] || p.roofSlab;
    const box = new THREE.Mesh(makeBuildingBoxGeometry(w, h, d), [mats.front, mats.side, roofMat]);
    box.position.y = h / 2;
    box.receiveShadow = false;
    box.castShadow = false;
    group.add(box);

    const topY = h + 0.12;
    const rb = new GeometryBatch();
    rb.addBox(w + 0.3, 0.42, d + 0.3, roofMat, { pos: [0, h + 0.08, 0] });
    if (spec.tower) {
      // Rooftop crown + antenna spire
      rb.addRoundedBox(w * 0.46, 1.1, d * 0.46, 0.12, p.curbCream, { pos: [0, topY + 0.5, 0] });
      rb.addBox(0.26, 5.2, 0.26, roofMat, { pos: [0, topY + 3.6, 0] });
      rb.addSphere(0.32, roofMat, { pos: [0, topY + 6.3, 0], segments: 8 });
      rb.addRoundedBox(w * 0.2, 0.9, d * 0.3, 0.08, p.curbCream, { pos: [w * 0.28, topY + 0.45, -d * 0.1] });
    } else {
      // Roof hut + AC unit (two materials total: roofMat + curbCream)
      const rx = (rng() - 0.5) * 0.42 * w;
      const rz = -d * 0.08 + (rng() - 0.5) * 0.2 * d;
      rb.addRoundedBox(2.0, 1.15, 1.8, 0.08, p.curbCream, { pos: [rx, topY + 0.57, rz] });
      rb.addRoundedBox(2.24, 0.13, 2.04, 0.05, roofMat, { pos: [rx, topY + 1.2, rz] });
      rb.addRoundedBox(1.25, 0.78, 1.0, 0.08, p.curbCream, { pos: [-w * 0.2, topY + 0.39, d * 0.16] });
      rb.addCylinder(0.32, 0.32, 0.06, roofMat, { pos: [-w * 0.2, topY + 0.81, d * 0.16], segments: 10 });
    }
    group.add(rb.build({ castShadow: false, receiveShadow: false, name: 'Roof' }));

    if (spec.kind === 'shop') {
      const stripeMat = new THREE.MeshStandardMaterial({ map: makeStripeTexture(spec.accent, '#fff8ea', 10), roughness: 0.85, side: THREE.DoubleSide });
      const ab = new GeometryBatch();
      const awW = w * 0.7;
      const ay = h * 0.255;
      ab.add(new THREE.BoxGeometry(awW, 0.07, 0.9), stripeMat, { pos: [0, ay, d / 2 + 0.38], rot: [0.34, 0, 0] });
      ab.add(new THREE.BoxGeometry(awW, 0.16, 0.06), stripeMat, { pos: [0, ay - 0.19, d / 2 + 0.8] });
      group.add(ab.build({ castShadow: false, receiveShadow: false, name: 'Awning' }));
    }

    this.group.add(group);
  }

  _buildOuterBuildings() {
    for (const spec of OUTER_ROW) this._createOuterBuilding({ ...spec, tower: false });
    for (const spec of TOWERS) this._createOuterBuilding({ ...spec, kind: 'tower', tower: true });
  }

  /* ---------------------------- Outer trees --------------------------- */

  _buildOuterTrees() {
    const p = this.palette;
    const rng = mulberry32(6161);
    const spots = [];
    // Trees along the outer sidewalk of Ring Avenue
    for (let q = 0; q < 4; q++) {
      for (const rel of [0.44, 1.13]) spots.push({ a: q * Q + rel, r: 74.72, h: 4.3 + rng() * 0.8 });
    }
    // Courtyard trees in the gaps between outer-row buildings
    for (let q = 0; q < 4; q++) {
      for (const rel of [0.15, 0.425, 1.146, 1.421]) {
        spots.push({ a: q * Q + rel + (rng() - 0.5) * 0.02, r: 80.8 + rng() * 2.4, h: 4.6 + rng() * 1.4 });
      }
      // Trees in front of the skyline towers
      for (const rel of [0.2, 0.6, 0.96, 1.36]) {
        spots.push({ a: q * Q + rel, r: 92.2 + rng() * 1.2, h: 5.0 + rng() * 1.5 });
      }
    }
    // Local street trees
    for (const a of LOCAL_STREETS) {
      for (const [rr, side] of [[92, 1], [128, -1]]) {
        const wp = localPolar(a, rr, side * 5.0, 0, 0);
        spots.push({ wx: wp.x, wz: wp.z, h: 4.8 + rng() * 1.2 });
      }
    }
    // Distant green fringe beyond the tower row (kept clear of the avenues & local streets)
    let fringeAdded = 0;
    let fringeGuard = 0;
    while (fringeAdded < 26 && fringeGuard < 500) {
      fringeGuard++;
      const a = rng() * TAU;
      const r = 120 + rng() * 26;
      let onRoad = false;
      for (const e of ENTRY_ANGLES) if (Math.abs(wrapAngle(a - e)) * r < APPROACH_HALF_WIDTH + 3.4) onRoad = true;
      for (const e of LOCAL_STREETS) if (Math.abs(wrapAngle(a - e)) * r < LOCAL_HALF + 2.8) onRoad = true;
      if (onRoad) continue;
      spots.push({ a, r, h: 5.2 + rng() * 2.2 });
      fringeAdded++;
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
    const leafHexes = [0x3f9d47, 0x57b356, 0x6cc657, 0x2f8a4a, 0x7bc95a, 0x2f9d8a, 0xe98aa8, 0xf2a65a];

    spots.forEach((s, i) => {
      let px;
      let pz;
      if (s.wx !== undefined) {
        px = s.wx;
        pz = s.wz;
      } else {
        const pos = polarXZ(s.a, s.r, 0);
        px = pos.x;
        pz = pos.z;
      }
      const trunkH = s.h * 0.46;
      const R = s.h * 0.36;
      dummy.position.set(px, 0.05, pz);
      dummy.rotation.set(0, rng() * TAU, 0);
      dummy.scale.set(1.2, trunkH, 1.2);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 0.05 + trunkH + R * 0.5, pz);
      dummy.rotation.set(rng() * 0.5, rng() * TAU, rng() * 0.35);
      dummy.scale.set(R * 1.03, R * 0.92, R * 1.03);
      dummy.updateMatrix();
      canopies.setMatrixAt(i * 2, dummy.matrix);
      col.setHex(leafHexes[Math.floor(rng() * leafHexes.length)]);
      canopies.setColorAt(i * 2, col);

      const ang = rng() * TAU;
      dummy.position.set(px + Math.cos(ang) * R * 0.6, 0.05 + trunkH + R * 0.26, pz + Math.sin(ang) * R * 0.6);
      dummy.rotation.set(rng() * 0.5, rng() * TAU, 0);
      dummy.scale.setScalar(R * 0.68);
      dummy.updateMatrix();
      canopies.setMatrixAt(i * 2 + 1, dummy.matrix);
      canopies.setColorAt(i * 2 + 1, col.clone().offsetHSL(0.01, 0, 0.04));
    });
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    canopies.instanceColor.needsUpdate = true;
    trunks.castShadow = false;
    canopies.castShadow = false;
    trunks.receiveShadow = false;
    canopies.receiveShadow = false;
    trunks.frustumCulled = false;
    canopies.frustumCulled = false;
    trunks.name = 'OuterDistrictTreeTrunks';
    canopies.name = 'OuterDistrictTreeCanopies';
    this.group.add(trunks, canopies);
  }

  _buildOuterGlows() {
    if (!this.glowPoints.length) return;
    const tex = makeGlowTexture(128, 'rgba(255,244,205,1)', 'rgba(255,214,120,0.45)');
    const geo = new THREE.BufferGeometry().setFromPoints(this.glowPoints);
    const mat = new THREE.PointsMaterial({
      map: tex,
      color: 0xffe3a0,
      size: 2.3,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.name = 'OuterLampGlows';
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    this.group.add(pts);
    this.glowMat = mat;
  }

  update(dt) {
    this.time += dt;
    this.traffic.update(dt);
    if (this.glowMat) this.glowMat.opacity = 0.28 + 0.03 * Math.sin(this.time * 2.1);
  }
}
