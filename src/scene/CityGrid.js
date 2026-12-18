import * as THREE from 'three';
import { GeometryBatch } from '../utils/three.js';
import { makeBuildingBoxGeometry } from './City.js';
import { makeFacadeTextures, makeStripeTexture, makeGlowTexture } from './textures.js';
import { createTree, batchBench, batchParkLamp, batchStreetLamp, batchBush, createFlowerInstances } from './props.js';
import { getCarGeometry, carMat } from './OuterTraffic.js';
import {
  STREETS,
  ROAD_HALF,
  SIDEWALK,
  CITY_LIMIT,
  BLOCK_CENTERS,
  BLOCK_INNER,
  LANE_OFFSET,
  INTERSECTIONS,
} from '../game/cityLayout.js';
import { mulberry32, wrapAngle, TAU } from '../utils/math.js';

const TRIM = '#fff7e8';
const W = {
  cream: '#fff0d4', butter: '#ffe08a', peach: '#ffc49b', coral: '#ff9e82', rose: '#f8aebf', lilac: '#cdbcf2',
  mint: '#9be0cf', sky: '#9fd3f3', seafoam: '#84d6c4', softblue: '#a8c2f0', sunny: '#ffd66e', ivory: '#faf1e2',
};
const A = {
  coral: '#ef5f4c', teal: '#0f9b96', orange: '#f08a2c', navy: '#2d5fa8', pink: '#e64f88', green: '#2f8f5b',
  purple: '#7c5cd6', red: '#d9483b', brown: '#a35c33', sky: '#1e8fd0',
};

/** Cached facade parameter sets shared by apartments, offices and skyline towers. */
const CACHED = {
  'apt-a': { wall: W.sky, accent: A.navy, floors: 6, cols: 5, style: 'apartment', seed: 701 },
  'apt-b': { wall: W.mint, accent: A.teal, floors: 7, cols: 5, style: 'apartment', seed: 702 },
  'apt-c': { wall: W.peach, accent: A.coral, floors: 6, cols: 5, style: 'apartment', seed: 703 },
  'apt-d': { wall: W.cream, accent: A.orange, floors: 7, cols: 5, style: 'apartment', seed: 704 },
  'apt-e': { wall: W.lilac, accent: A.purple, floors: 6, cols: 5, style: 'apartment', seed: 705 },
  'office-a': { wall: W.softblue, accent: A.navy, floors: 7, cols: 5, style: 'office', seed: 706 },
  'tower-a': { wall: W.softblue, accent: A.navy, floors: 11, cols: 6, style: 'office', seed: 801 },
  'tower-b': { wall: W.mint, accent: A.teal, floors: 10, cols: 6, style: 'office', seed: 802 },
  'tower-c': { wall: W.lilac, accent: A.purple, floors: 10, cols: 6, style: 'apartment', seed: 803 },
  'tower-d': { wall: W.cream, accent: A.coral, floors: 11, cols: 6, style: 'apartment', seed: 804 },
};

/** 4×4 city blocks. Blocks (1,2) and (2,2) are a car park and the central park. */
const BLOCKS = [
  // North row (z = -51): fronts face +Z (south, towards z = -34)
  { ix: 0, iz: 0, double: [
    { kind: 'shop', sign: '鹈鹕咖啡', wall: W.cream, accent: A.brown, floors: 2, cols: 3, height: 9.4, roof: 'roofTerracotta', seed: 11 },
    { kind: 'shop', sign: '面包房', wall: W.butter, accent: A.coral, floors: 2, cols: 3, height: 8.8, roof: 'roofCream', seed: 12 },
  ] },
  { ix: 1, iz: 0, single: { cacheKey: 'apt-a', style: 'apt', height: 21.0, width: 15.2, depth: 13.0, roof: 'roofSlab' } },
  { ix: 2, iz: 0, double: [
    { kind: 'shop', sign: '鲜花店', wall: W.rose, accent: A.green, floors: 2, cols: 3, height: 8.6, roof: 'roofCream', seed: 13 },
    { kind: 'shop', sign: '书店', wall: W.lilac, accent: A.navy, floors: 2, cols: 3, height: 9.2, roof: 'roofBlue', seed: 14 },
  ] },
  { ix: 3, iz: 0, single: { cacheKey: 'apt-b', height: 24.0, width: 15.2, depth: 13.0, roof: 'roofTeal' } },

  // Row z = -17: fronts face +Z (towards z = 0)
  { ix: 0, iz: 1, single: { cacheKey: 'office-a', height: 26.0, width: 15.2, depth: 13.0, roof: 'roofSlab' } },
  { ix: 1, iz: 1, double: [
    { kind: 'shop', sign: '鱼市', wall: W.mint, accent: A.sky, floors: 2, cols: 3, height: 9.0, roof: 'roofTeal', seed: 15 },
    { kind: 'shop', sign: '单车行', wall: W.peach, accent: A.teal, floors: 3, cols: 3, height: 11.4, roof: 'roofBlue', seed: 16 },
  ] },
  { ix: 2, iz: 1, double: [
    { kind: 'shop', sign: '冰淇淋', wall: W.rose, accent: A.sky, floors: 2, cols: 3, height: 8.6, roof: 'roofCream', seed: 17 },
    { kind: 'shop', sign: '披萨屋', wall: W.sunny, accent: A.red, floors: 2, cols: 3, height: 9.2, roof: 'roofTerracotta', seed: 18 },
  ] },
  { ix: 3, iz: 1, double: [
    { kind: 'shop', sign: '果汁吧', wall: W.sky, accent: A.orange, floors: 2, cols: 3, height: 8.4, roof: 'roofCream', seed: 19 },
    { kind: 'shop', sign: '甜品屋', wall: W.seafoam, accent: A.pink, floors: 2, cols: 3, height: 8.8, roof: 'roofCream', seed: 20 },
  ] },

  // Row z = 17: fronts face -Z (towards z = 0)
  { ix: 0, iz: 2, single: { cacheKey: 'apt-c', height: 22.0, width: 15.2, depth: 13.0, roof: 'roofTerracotta' } },
  { ix: 1, iz: 2, special: 'parking' },
  { ix: 2, iz: 2, special: 'park' },
  { ix: 3, iz: 2, double: [
    { kind: 'shop', sign: '玩具屋', wall: W.peach, accent: A.purple, floors: 2, cols: 3, height: 9.0, roof: 'roofBlue', seed: 21 },
    { kind: 'shop', sign: '寿司屋', wall: W.ivory, accent: A.red, floors: 2, cols: 3, height: 8.8, roof: 'roofTeal', seed: 22 },
  ] },

  // South row (z = 51): fronts face -Z (towards z = 34)
  { ix: 0, iz: 3, double: [
    { kind: 'shop', sign: '清心茶馆', wall: W.mint, accent: A.teal, floors: 2, cols: 3, height: 9.0, roof: 'roofBlue', seed: 23 },
    { kind: 'shop', sign: '康宁药房', wall: W.cream, accent: A.green, floors: 2, cols: 3, height: 8.8, roof: 'roofTeal', seed: 24 },
  ] },
  { ix: 1, iz: 3, single: { cacheKey: 'apt-d', height: 25.0, width: 15.2, depth: 13.0, roof: 'roofBlue' } },
  { ix: 2, iz: 3, single: { cacheKey: 'apt-e', height: 23.0, width: 15.2, depth: 13.0, roof: 'roofSlab' } },
  { ix: 3, iz: 3, double: [
    { kind: 'shop', sign: '星光影院', wall: W.lilac, accent: A.purple, floors: 3, cols: 3, height: 12.6, roof: 'roofBlue', seed: 25 },
    { kind: 'shop', sign: '鲜果超市', wall: W.butter, accent: A.green, floors: 2, cols: 3, height: 9.6, roof: 'roofTerracotta', seed: 26 },
  ] },
];

function cloneTex(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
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

/**
 * Free-roam grid city: 5×5 streets, 25 signalised crossroads, 21 themed
 * storefronts/apartments, a central park, a car park, street furniture,
 * skyline backdrop and animated traffic lights.
 */
export class CityGrid {
  constructor(scene, palette, { quality = 'high' } = {}) {
    this.scene = scene;
    this.palette = palette;
    this.quality = quality;
    this.group = new THREE.Group();
    this.group.name = 'CityGrid';
    scene.add(this.group);
    this.matCache = new Map();
    this.swayItems = [];
    this.flowerSpots = [];
    this.time = 0;
    this._signalTimer = 0;
    this._signalPhase = -1;

    this._buildRoads();
    this._buildRoadMarkings();
    this._buildSidewalkBlocks();
    this._buildBuildings();
    this._buildPark();
    this._buildParking();
    this._buildSignals();
    this._buildStreetFurniture();
    this._buildBarricades();
    this._buildBackdrop();
    this._buildTrees();
    this.flowers = createFlowerInstances(palette, this.flowerSpots, [0xff7aa8, 0xffd447, 0xff7a59, 0xfff8ec, 0xb28cff], []);
    this.group.add(this.flowers);
  }

  /* ------------------------------- roads ------------------------------ */

  _buildRoads() {
    const p = this.palette;
    const asphalt = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.asphaltTex, 3, 26), roughness: 0.96 });
    const roadBatch = new GeometryBatch();
    const L = CITY_LIMIT * 2;
    // Vertical streets run continuously; horizontal streets are split at the vertical ones (no overlap).
    for (const sx of STREETS) {
      roadBatch.addBox(ROAD_HALF * 2, 0.05, L, asphalt, { pos: [sx, 0.005, 0] });
    }
    for (const sz of STREETS) {
      const segs = [];
      let prev = -CITY_LIMIT;
      for (const sx of STREETS) {
        const a = sx - ROAD_HALF;
        const b = sx + ROAD_HALF;
        if (a > prev) segs.push([prev, a]);
        prev = b;
      }
      segs.push([prev, CITY_LIMIT]);
      for (const [a, b] of segs) {
        roadBatch.addBox(b - a, 0.05, ROAD_HALF * 2, asphalt, { pos: [(a + b) / 2, 0.006, sz] });
      }
    }
    this.group.add(roadBatch.build({ castShadow: false, receiveShadow: true, name: 'GridRoads' }));
  }

  _buildRoadMarkings() {
    const p = this.palette;
    const white = new GeometryBatch();
    const warm = new GeometryBatch();
    const arrow = makeArrowGeometry();
    const st = STREETS;
    const edgeOff = ROAD_HALF - 0.35;
    const inIntersection = (v, half) => st.some((s) => Math.abs(v - s) <= half + ROAD_HALF + 2.6);

    // Mid-block lane dashes, edge lines and direction arrows on every street
    for (let i = 0; i < st.length; i++) {
      const c = st[i];
      const a = i === 0 ? -CITY_LIMIT + 1.5 : st[i - 1] + ROAD_HALF + 3.4;
      const b = i === st.length - 1 ? CITY_LIMIT - 1.5 : st[i + 1] - ROAD_HALF - 3.4;
      // vertical street x=c: center dashes along z, edges at x=c±edgeOff
      for (let z = a + 1.2; z < b - 1.2; z += 4.2) {
        if (inIntersection(z, 0)) continue;
        white.addBox(0.15, 0.02, 1.85, p.paint, { pos: [c, 0.04, z + 0.9] });
      }
      for (const sx of [-1, 1]) {
        warm.addBox(0.12, 0.02, b - a, p.paintWarm, { pos: [c + sx * edgeOff, 0.036, (a + b) / 2] });
      }
      // arrows (northbound lane x=c+2.4 points -Z; southbound x=c-2.4 points +Z)
      const midZ = (a + b) / 2;
      white.add(arrow, p.paint, { pos: [c + LANE_OFFSET, 0.042, midZ], rot: [0, Math.PI, 0], scale: 0.85 });
      white.add(arrow, p.paint, { pos: [c - LANE_OFFSET, 0.042, midZ], rot: [0, 0, 0], scale: 0.85 });

      // horizontal street z=c: center dashes along x, edges at z=c±edgeOff
      for (let x = a + 1.2; x < b - 1.2; x += 4.2) {
        if (inIntersection(x, 0)) continue;
        white.addBox(1.85, 0.02, 0.15, p.paint, { pos: [x + 0.9, 0.041, c] });
      }
      for (const sz of [-1, 1]) {
        warm.addBox(b - a, 0.02, 0.12, p.paintWarm, { pos: [(a + b) / 2, 0.037, c + sz * edgeOff] });
      }
      const midX = (a + b) / 2;
      white.add(arrow, p.paint, { pos: [midX, 0.043, c + LANE_OFFSET], rot: [0, Math.PI / 2, 0], scale: 0.85 });
      white.add(arrow, p.paint, { pos: [midX, 0.043, c - LANE_OFFSET], rot: [0, -Math.PI / 2, 0], scale: 0.85 });
    }

    // Crossroads: four zebra crossings + stop lines on each approach
    for (const { x: X, z: Z } of INTERSECTIONS) {
      for (const side of [-1, 1]) {
        // Crosswalks across the vertical street (north & south sides): stripes run along Z
        const zcPos = Z + side * (ROAD_HALF + 1.55);
        for (let i = 0; i < 9; i++) {
          const lx = -3.8 + i * 0.95;
          white.addBox(0.48, 0.02, 2.7, p.paint, { pos: [X + lx, 0.045, zcPos] });
        }
        // Stop line for traffic approaching along the vertical street
        // side=+1 (south of intersection): northbound lane (x+2.4) stops here; side=-1: southbound lane (x-2.4)
        white.addBox(4.0, 0.02, 0.32, p.paint, { pos: [X + (side > 0 ? LANE_OFFSET : -LANE_OFFSET), 0.045, Z + side * (ROAD_HALF + 3.3)] });

        // Crosswalks across the horizontal street (east & west sides): stripes run along X
        const xcPos = X + side * (ROAD_HALF + 1.55);
        for (let i = 0; i < 9; i++) {
          const lz = -3.8 + i * 0.95;
          white.addBox(2.7, 0.02, 0.48, p.paint, { pos: [xcPos, 0.046, Z + lz] });
        }
        white.addBox(0.32, 0.02, 4.0, p.paint, { pos: [X + side * (ROAD_HALF + 3.3), 0.046, Z + (side > 0 ? -LANE_OFFSET : LANE_OFFSET)] });
      }
    }
    this.group.add(white.build({ castShadow: false, receiveShadow: true, name: 'GridRoadPaint' }));
    this.group.add(warm.build({ castShadow: false, receiveShadow: true, name: 'GridEdgeLines' }));
  }

  _buildSidewalkBlocks() {
    const p = this.palette;
    const swMat = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.sidewalkTex, 5, 5), roughness: 0.92 });
    const swBatch = new GeometryBatch();
    const bs = BLOCK_INNER + 2 * SIDEWALK; // 23.6
    for (const cx of BLOCK_CENTERS) {
      for (const cz of BLOCK_CENTERS) {
        swBatch.addBox(bs, 0.2, bs, swMat, { pos: [cx, 0.1, cz] });
      }
    }
    // Outer sidewalk strips beyond the outermost streets
    const stripW = SIDEWALK + 0.2;
    for (const sx of [-1, 1]) {
      const x = sx * (STREETS[4] + ROAD_HALF + stripW / 2);
      swBatch.addBox(stripW, 0.2, CITY_LIMIT * 2 + stripW * 2, swMat, { pos: [x, 0.1, 0] });
    }
    for (const sz of [-1, 1]) {
      const z = sz * (STREETS[4] + ROAD_HALF + stripW / 2);
      swBatch.addBox(CITY_LIMIT * 2 + stripW * 2, 0.2, stripW, swMat, { pos: [0, 0.1, z] });
    }
    // Corner pavers outside the four outermost crossroads
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      swBatch.addBox(13, 0.2, 13, swMat, { pos: [sx * (STREETS[4] + ROAD_HALF + 6.5), 0.1, sz * (STREETS[4] + ROAD_HALF + 6.5)] });
    }
    this.group.add(swBatch.build({ castShadow: false, receiveShadow: true, name: 'GridSidewalks' }));
  }

  /* ----------------------------- buildings ---------------------------- */

  _mats(spec) {
    const key = spec.cacheKey ? `cache-${spec.cacheKey}` : `shop-${spec.seed}`;
    if (this.matCache.has(key)) return this.matCache.get(key);
    const src = spec.cacheKey ? CACHED[spec.cacheKey] : spec;
    const tex = makeFacadeTextures({
      wall: src.wall, trim: TRIM, accent: src.accent, style: src.kind === 'shop' ? 'shop' : src.style,
      floors: src.floors || 2, cols: src.cols || 3, sign: spec.kind === 'shop' ? spec.sign : '', seed: src.seed || 1, shop: spec.kind === 'shop',
    });
    const mats = {
      front: new THREE.MeshStandardMaterial({ map: tex.front, roughness: 0.88 }),
      side: new THREE.MeshStandardMaterial({ map: tex.side, roughness: 0.88 }),
    };
    if (spec.cacheKey) this.matCache.set(key, mats);
    return mats;
  }

  _createBuilding(spec) {
    const p = this.palette;
    const w = spec.width;
    const d = spec.depth;
    const h = spec.height;
    const group = new THREE.Group();
    group.position.set(spec.x, 0.1, spec.z);
    group.rotation.y = spec.yaw;
    group.name = spec.sign || `Building-${spec.cacheKey || spec.seed}`;
    const mats = this._mats(spec);
    const roofMat = p[spec.roof] || p.roofSlab;
    const box = new THREE.Mesh(makeBuildingBoxGeometry(w, h, d), [mats.front, mats.side, roofMat]);
    box.position.y = h / 2;
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);

    const rb = new GeometryBatch();
    const topY = h + 0.1;
    rb.addBox(w + 0.26, 0.42, d + 0.26, roofMat, { pos: [0, h + 0.09, 0] });
    const rng = mulberry32((spec.seed || 5) * 17 + 3);
    rb.addRoundedBox(1.8, 1.05, 1.6, 0.08, p.curbCream, { pos: [(rng() - 0.5) * 0.4 * w, topY + 0.52, -d * 0.1] });
    rb.addRoundedBox(2.0, 0.12, 1.8, 0.05, roofMat, { pos: [(rng() - 0.5) * 0.2, topY + 1.1, -d * 0.1] });
    rb.addRoundedBox(1.15, 0.72, 0.95, 0.08, p.curbCream, { pos: [w * 0.24, topY + 0.36, d * 0.18] });
    rb.addCylinder(0.3, 0.3, 0.06, roofMat, { pos: [w * 0.24, topY + 0.75, d * 0.18], segments: 10 });
    if (spec.height > 16) {
      rb.addCylinder(0.82, 0.82, 1.35, p.curbCream, { pos: [-w * 0.24, topY + 1.0, d * 0.16], segments: 12 });
      for (const [lx, lz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
        rb.addBeam(new THREE.Vector3(-w * 0.24 + lx, topY, d * 0.16 + lz), new THREE.Vector3(-w * 0.24 + lx, topY + 0.45, d * 0.16 + lz), 0.05, roofMat);
      }
    }
    group.add(rb.build({ castShadow: true, receiveShadow: true, name: 'Roof' }));

    if (spec.kind === 'shop') {
      const stripeMat = new THREE.MeshStandardMaterial({ map: makeStripeTexture(spec.accent, '#fff8ea', 10), roughness: 0.85, side: THREE.DoubleSide });
      const ab = new GeometryBatch();
      const awW = w * 0.78;
      const ay = h * 0.255;
      ab.add(new THREE.BoxGeometry(awW, 0.07, 0.86), stripeMat, { pos: [0, ay, d / 2 + 0.36], rot: [0.34, 0, 0] });
      ab.add(new THREE.BoxGeometry(awW, 0.16, 0.06), stripeMat, { pos: [0, ay - 0.19, d / 2 + 0.78] });
      group.add(ab.build({ castShadow: true, receiveShadow: false, name: 'Awning' }));
    }
    this.group.add(group);
  }

  _buildBuildings() {
    for (const b of BLOCKS) {
      const cx = BLOCK_CENTERS[b.ix];
      const cz = BLOCK_CENTERS[b.iz];
      if (b.special) continue;
      const dir = cz < 0 ? 1 : -1; // front (+Z local) faces towards the city centre
      const yaw = dir > 0 ? 0 : Math.PI;
      if (b.single) {
        const s = b.single;
        const z = cz + dir * (BLOCK_INNER / 2 - s.depth / 2);
        this._createBuilding({ ...s, kind: 'cached', x: cx, z, yaw });
      } else {
        for (let i = 0; i < b.double.length; i++) {
          const s = b.double[i];
          const depth = 12.0;
          const width = 8.8;
          const z = cz + dir * (BLOCK_INNER / 2 - depth / 2);
          const x = cx + (i === 0 ? -4.95 : 4.95);
          this._createBuilding({ ...s, width, depth, cols: 3, x, z, yaw });
        }
      }
    }
  }

  /* ------------------------------- park ------------------------------- */

  _buildPark() {
    const p = this.palette;
    const cx = 17;
    const cz = 17;
    const rng = mulberry32(8181);
    const group = new THREE.Group();
    group.name = 'CentralPark';
    group.position.set(cx, 0.2, cz);
    this.group.add(group);
    const g = BLOCK_INNER; // 19.2
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(g - 0.4, 0.05, g - 0.4), p.grass);
    lawn.position.y = 0.02;
    lawn.receiveShadow = true;
    group.add(lawn);
    // Cross paths
    const pathMat = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.plazaTex, 1.2, 4), roughness: 0.9, color: 0xf7ead6 });
    const pathBatch = new GeometryBatch();
    pathBatch.addBox(2.3, 0.045, g - 0.3, pathMat, { pos: [0, 0.05, 0] });
    pathBatch.addBox(g - 0.3, 0.046, 2.3, pathMat, { pos: [0, 0.051, 0] });
    group.add(pathBatch.build({ castShadow: false, receiveShadow: true, name: 'ParkPaths' }));

    // Central fountain (no roundabout road — just a small park feature)
    const fb = new GeometryBatch();
    fb.addCylinder(2.45, 2.6, 0.55, p.stone, { pos: [0, 0.32, 0], segments: 28 });
    const rim = new THREE.TorusGeometry(2.38, 0.16, 7, 32);
    rim.rotateX(-Math.PI / 2);
    fb.add(rim, p.curbCream, { pos: [0, 0.68, 0] });
    fb.addCylinder(0.45, 0.6, 1.1, p.stone, { pos: [0, 1.05, 0], segments: 12 });
    fb.addCylinder(0.85, 0.55, 0.2, p.curbCream, { pos: [0, 1.72, 0], segments: 20 });
    fb.addSphere(0.3, p.gold, { pos: [0, 2.0, 0], segments: 12 });
    // Park benches & lamps
    const glowBatch = new GeometryBatch();
    batchBench(fb, p, [-6.8, 0.06, 3.4], Math.PI / 2, 0.85);
    batchBench(fb, p, [6.8, 0.06, -3.4], -Math.PI / 2, 0.85);
    batchBench(fb, p, [-3.4, 0.06, -6.8], 0, 0.85);
    batchBench(fb, p, [3.4, 0.06, 6.8], Math.PI, 0.85);
    batchParkLamp(fb, glowBatch, p, [-5.2, 0.06, 5.2]);
    batchParkLamp(fb, glowBatch, p, [5.2, 0.06, -5.2]);
    batchParkLamp(fb, glowBatch, p, [5.2, 0.06, 5.2]);
    group.add(fb.build({ castShadow: true, receiveShadow: true, name: 'ParkFountain' }));
    group.add(glowBatch.build({ castShadow: false, receiveShadow: false, name: 'ParkLampGlobes' }));
    const water = new THREE.Mesh(new THREE.CircleGeometry(2.22, 36), p.water);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.62;
    group.add(water);

    // Trees (some with blossoms / autumn fruit) inside the park corners
    const treeDefs = [
      [-6.4, -6.4, 6.2, 'leafTeal', 'leafBlossom', 1], [6.4, 6.4, 5.8, 'leafGreen', 'leafAutumn', 2],
      [6.4, -6.4, 5.4, 'leafLight', null, 3], [-6.4, 6.4, 5.6, 'leafGreen', 'leafBlossom', 4],
      [-2.6, 7.6, 4.6, 'leafLime', null, 5],
    ];
    for (const [lx, lz, h, leaf, blossom, sd] of treeDefs) {
      const tree = createTree(p, { height: h, leafMat: p[leaf], blossomMat: blossom ? p[blossom] : null, trunkMat: p.trunk, seed: 60 + sd, scale: 0.9 });
      tree.group.position.set(lx, 0.05, lz);
      group.add(tree.group);
      this.swayItems.push({ canopy: tree.canopy, phase: sd * 1.3, amp: 0.028, speed: 0.82 + (sd % 3) * 0.06 });
    }
    const bushBatch = new GeometryBatch();
    for (const [lx, lz, s] of [[-7.8, 0.6, 0.55], [7.8, -0.6, 0.55], [0.8, -7.8, 0.5], [-0.8, 7.8, 0.5], [-3.2, -3.2, 0.4], [3.2, 3.2, 0.4], [3.6, -3.6, 0.36], [-3.6, 3.6, 0.36]]) {
      batchBush(bushBatch, s > 0.45 ? p.hedge : p.hedgeLight, [lx, 0.06, lz], s, lx * 3 + lz);
    }
    group.add(bushBatch.build({ castShadow: true, receiveShadow: true, name: 'ParkBushes' }));
    // Flowers around the fountain & edges
    for (const [fx, fz] of [[-3.3, 0.2], [3.3, -0.2], [0.2, -3.3], [-0.2, 3.3], [-7.4, -3.2], [7.4, 3.2], [-3.2, 7.4], [3.2, -7.4]]) {
      for (let i = 0; i < 4; i++) {
        this.flowerSpots.push({ x: cx + fx + (rng() - 0.5) * 1.2, y: 0.26, z: cz + fz + (rng() - 0.5) * 1.2, scale: 0.85 + rng() * 0.4 });
      }
    }
  }

  _buildParking() {
    const p = this.palette;
    const cx = -17;
    const cz = 17;
    const g = BLOCK_INNER;
    const group = new THREE.Group();
    group.name = 'CarPark';
    group.position.set(cx, 0.2, cz);
    this.group.add(group);
    const padMat = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.asphaltTex, 1.6, 1.6), roughness: 0.94 });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(g - 0.4, 0.06, g - 0.4), padMat);
    pad.position.y = 0.02;
    pad.receiveShadow = true;
    group.add(pad);
    const paint = new GeometryBatch();
    for (const rowZ of [-5.1, 5.1]) {
      for (let i = 0; i <= 6; i++) paint.addBox(0.1, 0.02, 4.6, p.paint, { pos: [-7.2 + i * 2.4, 0.065, rowZ] });
      paint.addBox(14.5, 0.02, 0.1, p.paint, { pos: [0, 0.065, rowZ + (rowZ > 0 ? 2.3 : -2.3)] });
    }
    group.add(paint.build({ castShadow: false, receiveShadow: true, name: 'ParkingLines' }));
    const cars = [
      [-6.0, 5.1, 0, 'sedan', 0xef5350], [-1.2, 5.1, 0, 'taxi', 0xf7c531], [3.6, 5.1, 0, 'van', 0x4fd1b5],
      [-3.6, -5.1, Math.PI, 'sedan', 0xa78bfa], [1.2, -5.1, Math.PI, 'sedan', 0x4f8ff7], [6.0, -5.1, Math.PI, 'van', 0xff9f43],
    ];
    for (const [x, z, yaw, kind, color] of cars) {
      const m = new THREE.Mesh(getCarGeometry(kind, color), carMat);
      m.position.set(x, 0.07, z);
      m.rotation.y = yaw;
      m.castShadow = true;
      group.add(m);
    }
    const kiosk = new GeometryBatch();
    kiosk.addRoundedBox(1.8, 2.1, 1.8, 0.08, p.curbCream, { pos: [7.7, 1.12, -7.5] });
    kiosk.addRoundedBox(2.15, 0.18, 2.15, 0.06, p.roofTeal, { pos: [7.7, 2.28, -7.5] });
    kiosk.addRoundedBox(1.2, 0.7, 1.9, 0.05, p.glassDark, { pos: [7.7, 1.48, -7.5] });
    group.add(kiosk.build({ castShadow: true, receiveShadow: true, name: 'ParkingKiosk' }));
  }

  /* -------------------------- traffic signals ------------------------- */

  _buildSignals() {
    const p = this.palette;
    const poleBatch = new GeometryBatch();
    const lampGeo = new THREE.SphereGeometry(0.09, 8, 6);
    const entries = [];
    for (const { x: X, z: Z } of INTERSECTIONS) {
      for (const [sx, sz, groupNs] of [[1, 1, true], [-1, -1, false]]) {
        const px = X + sx * (ROAD_HALF + 1.15);
        const pz = Z + sz * (ROAD_HALF + 1.15);
        const yaw = Math.atan2(-sx, -sz); // face the intersection centre
        const fx = -sx;
        const fz = -sz;
        poleBatch.addCylinder(0.075, 0.1, 3.5, p.metalDark, { pos: [px, 1.75 + 0.2, pz], segments: 8 });
        poleBatch.addRoundedBox(0.4, 1.02, 0.3, 0.06, p.metalDark, { pos: [px + fx * 0.04, 3.35, pz + fz * 0.04], rot: [0, yaw, 0] });
        // sun visors / small top cap
        poleBatch.addRoundedBox(0.5, 0.08, 0.36, 0.03, p.metalDark, { pos: [px + fx * 0.04, 3.9, pz + fz * 0.04], rot: [0, yaw, 0] });
        for (let i = 0; i < 3; i++) {
          entries.push({
            x: px + fx * 0.2,
            y: 3.64 - i * 0.29,
            z: pz + fz * 0.2,
            groupNs,
            colorIndex: i, // 0 red, 1 yellow, 2 green
          });
        }
      }
    }
    this.group.add(poleBatch.build({ castShadow: true, receiveShadow: false, name: 'TrafficSignalPoles' }));
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const inst = new THREE.InstancedMesh(lampGeo, mat, entries.length);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    entries.forEach((e, i) => {
      dummy.position.set(e.x, e.y, e.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, col.setHex(0x2c3440));
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
    inst.name = 'TrafficSignalLamps';
    inst.frustumCulled = false;
    this.group.add(inst);
    this.signalMesh = inst;
    this.signalEntries = entries;
    this._updateSignals(true);
  }

  _updateSignals(force = false) {
    // 12 s cycle: NS green 5s → NS yellow 1s → EW green 5s → EW yellow 1s
    const t = this.time % 12;
    const phase = t < 5 ? 0 : t < 6 ? 1 : t < 11 ? 2 : 3;
    // phase: 0 NS green / EW red, 1 NS yellow / EW red, 2 NS red / EW green, 3 NS red / EW yellow
    if (!force && phase === this._signalPhase) return;
    this._signalPhase = phase;
    const RED = 0xff4b3e, YEL = 0xffc83d, GRN = 0x39e07a, OFF_R = 0x4a2020, OFF_Y = 0x4a3d18, OFF_G = 0x17402a;
    const col = new THREE.Color();
    for (let i = 0; i < this.signalEntries.length; i++) {
      const e = this.signalEntries[i];
      let state; // 0 red, 1 yellow, 2 green
      if (e.groupNs) state = phase === 0 ? 2 : phase === 1 ? 1 : 0;
      else state = phase === 2 ? 2 : phase === 3 ? 1 : 0;
      const lit = state === e.colorIndex;
      if (lit) col.setHex(state === 0 ? RED : state === 1 ? YEL : GRN);
      else col.setHex(e.colorIndex === 0 ? OFF_R : e.colorIndex === 1 ? OFF_Y : OFF_G);
      this.signalMesh.setColorAt(i, col);
    }
    this.signalMesh.instanceColor.needsUpdate = true;
  }

  /* --------------------- lamps, trees, barricades --------------------- */

  _buildStreetFurniture() {
    const p = this.palette;
    const lampBatch = new GeometryBatch();
    const glowBatch = new GeometryBatch();
    this.glowPoints = [];
    const mids = [-51, -17, 17, 51];
    // Lamps along every street, alternating sides
    for (let i = 0; i < STREETS.length; i++) {
      const X = STREETS[i];
      for (let k = 0; k < mids.length; k++) {
        const side = (i + k) % 2 === 0 ? 1 : -1;
        // vertical street lamp
        {
          const pos = [X + side * (ROAD_HALF + 0.95), 0.2, mids[k]];
          batchStreetLamp(lampBatch, glowBatch, p, pos, side > 0 ? Math.PI / 2 : -Math.PI / 2, { height: 5.4 });
          this.glowPoints.push(new THREE.Vector3(pos[0] - side * 2.1, 5.55, pos[2]));
        }
        // horizontal street lamp
        {
          const sz = (i * 3 + k + 1) % 2 === 0 ? 1 : -1;
          const pos = [mids[k], 0.2, X + sz * (ROAD_HALF + 0.95)];
          batchStreetLamp(lampBatch, glowBatch, p, pos, sz > 0 ? 0 : Math.PI, { height: 5.4 });
          this.glowPoints.push(new THREE.Vector3(pos[0], 5.55, pos[2] - sz * 2.1));
        }
      }
    }
    this.group.add(lampBatch.build({ castShadow: false, receiveShadow: false, name: 'GridLamps' }));
    this.group.add(glowBatch.build({ castShadow: false, receiveShadow: false, name: 'GridLampHeads' }));
    const tex = makeGlowTexture(128, 'rgba(255,244,205,1)', 'rgba(255,214,120,0.45)');
    const geo = new THREE.BufferGeometry().setFromPoints(this.glowPoints);
    const mat = new THREE.PointsMaterial({ map: tex, color: 0xffe3a0, size: 2.2, sizeAttenuation: true, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.group.add(pts);
    // Trash bins & bollards at block corners
    const propBatch = new GeometryBatch();
    for (const cx of BLOCK_CENTERS) for (const cz of BLOCK_CENTERS) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        if ((cx > 0) === (sx > 0) || (cz > 0) === (sz > 0)) {
          propBatch.addCylinder(0.25, 0.21, 0.7, p.metalGreen, { pos: [cx + sx * 9.7, 0.56, cz + sz * 11.3], segments: 8 });
          propBatch.addCylinder(0.28, 0.28, 0.06, p.metalDark, { pos: [cx + sx * 9.7, 0.93, cz + sz * 11.3], segments: 8 });
        }
      }
    }
    this.group.add(propBatch.build({ castShadow: true, receiveShadow: true, name: 'GridProps' }));
  }

  _buildBarricades() {
    const p = this.palette;
    const posts = new GeometryBatch();
    const boardMat = new THREE.MeshStandardMaterial({ map: makeStripeTexture('#ff8a2a', '#fff8ea', 8), roughness: 0.65, side: THREE.DoubleSide });
    const boards = new GeometryBatch();
    const ends = [];
    for (const s of STREETS) {
      ends.push({ x: s, z: -(CITY_LIMIT + 0.3), yaw: 0 }, { x: s, z: CITY_LIMIT + 0.3, yaw: 0 });
      ends.push({ x: -(CITY_LIMIT + 0.3), z: s, yaw: Math.PI / 2 }, { x: CITY_LIMIT + 0.3, z: s, yaw: Math.PI / 2 });
    }
    for (const e of ends) {
      boards.add(new THREE.BoxGeometry(ROAD_HALF * 2 - 0.6, 0.62, 0.16), boardMat, { pos: [e.x, 0.95, e.z], rot: [0, e.yaw, 0] });
      boards.add(new THREE.BoxGeometry(ROAD_HALF * 2 - 0.6, 0.22, 0.12), boardMat, { pos: [e.x, 0.5, e.z], rot: [0, e.yaw, 0] });
      const c = Math.cos(e.yaw);
      const sn = Math.sin(e.yaw);
      for (const off of [-3.8, 0, 3.8]) {
        posts.addBox(0.14, 1.25, 0.14, p.metalDark, { pos: [e.x + off * c, 0.64, e.z - off * sn] });
      }
    }
    this.group.add(boards.build({ castShadow: true, receiveShadow: false, name: 'RoadEndBoards' }));
    this.group.add(posts.build({ castShadow: true, receiveShadow: false, name: 'RoadEndPosts' }));
  }

  _buildBackdrop() {
    const p = this.palette;
    const rng = mulberry32(9191);
    const keys = ['tower-a', 'tower-b', 'tower-c', 'tower-d'];
    const spots = [];
    for (const x of [-51, -17, 17, 51]) spots.push([x, -97], [x, 97]);
    for (const z of [-34, 0, 34]) spots.push([-97, z], [97, z]);
    spots.push([0, -98], [0, 98]);
    for (let i = 0; i < spots.length; i++) {
      const [x, z] = spots[i];
      const key = keys[i % keys.length];
      const w = 17 + Math.floor(rng() * 4) * 1.5;
      const d = 13 + rng() * 2;
      const h = 24 + rng() * 20;
      if (!this.matCache.has(`cache-${key}`)) {
        const src = CACHED[key];
        const tex = makeFacadeTextures({ wall: src.wall, trim: TRIM, accent: src.accent, style: src.style, floors: src.floors, cols: src.cols, sign: '', seed: src.seed, shop: false });
        this.matCache.set(`cache-${key}`, { front: new THREE.MeshStandardMaterial({ map: tex.front, roughness: 0.9 }), side: new THREE.MeshStandardMaterial({ map: tex.side, roughness: 0.9 }) });
      }
      const mats = this.matCache.get(`cache-${key}`);
      const roofMat = p.roofSlab;
      const yaw = Math.atan2(-x, -z);
      const g = new THREE.Group();
      g.position.set(x, 0.05, z);
      g.rotation.y = yaw;
      const box = new THREE.Mesh(makeBuildingBoxGeometry(w, h, d), [mats.front, mats.side, roofMat]);
      box.position.y = h / 2;
      g.add(box);
      const rb = new GeometryBatch();
      rb.addBox(w + 0.3, 0.5, d + 0.3, roofMat, { pos: [0, h + 0.1, 0] });
      rb.addRoundedBox(w * 0.45, 1.2, d * 0.45, 0.1, p.curbCream, { pos: [0, h + 0.72, 0] });
      rb.addBox(0.24, 4.2, 0.24, roofMat, { pos: [0, h + 3.3, 0] });
      g.add(rb.build({ castShadow: false, receiveShadow: false, name: 'BackdropRoof' }));
      this.group.add(g);
    }
    // Green apron ring of trees around the perimeter
    const outer = [];
    for (const x of [-42, 42]) for (const z of [-84, 84]) outer.push([x, z]);
    for (const z of [-42, 42]) for (const x of [-84, 84]) outer.push([x, z]);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        outer.push([sx * 84, sz * 8], [sx * 84, sz * 60], [sx * 60, sz * 84], [sx * 8, sz * 84]);
      }
    }
    this._backdropTreeSpots = outer;
  }

  _buildTrees() {
    const p = this.palette;
    const rng = mulberry32(4242);
    const spots = [];
    // One tree per sidewalk side of every block, slightly offset from lampposts
    for (const cx of BLOCK_CENTERS) for (const cz of BLOCK_CENTERS) {
      const o = 10.75;
      spots.push({ x: cx + o, z: cz - 4.5, h: 4.4 + rng() * 0.9 }, { x: cx - o, z: cz + 4.5, h: 4.4 + rng() * 0.9 });
      spots.push({ x: cx - 4.5, z: cz + o, h: 4.4 + rng() * 0.9 }, { x: cx + 4.5, z: cz - o, h: 4.4 + rng() * 0.9 });
    }
    for (const [x, z] of this._backdropTreeSpots || []) spots.push({ x, z, h: 5.4 + rng() * 2.8 });
    const count = spots.length;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1, 7);
    trunkGeo.translate(0, 0.5, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, p.trunkLight, count);
    const canopyGeo = new THREE.IcosahedronGeometry(1, 1);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, count * 2);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const hexes = [0x3f9d47, 0x57b356, 0x6cc657, 0x2f8a4a, 0x7bc95a, 0x2f9d8a, 0xe98aa8, 0xf2a65a];
    spots.forEach((s, i) => {
      const trunkH = s.h * 0.46;
      const R = s.h * 0.36;
      const baseY = Math.abs(s.x) > 76 || Math.abs(s.z) > 76 ? 0.05 : 0.14;
      dummy.position.set(s.x, baseY, s.z);
      dummy.rotation.set(0, rng() * TAU, 0);
      dummy.scale.set(1.2, trunkH, 1.2);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(s.x, baseY + trunkH + R * 0.5, s.z);
      dummy.rotation.set(rng() * 0.5, rng() * TAU, rng() * 0.35);
      dummy.scale.set(R * 1.03, R * 0.92, R * 1.03);
      dummy.updateMatrix();
      canopies.setMatrixAt(i * 2, dummy.matrix);
      col.setHex(hexes[Math.floor(rng() * hexes.length)]);
      canopies.setColorAt(i * 2, col);
      const ang = rng() * TAU;
      dummy.position.set(s.x + Math.cos(ang) * R * 0.6, baseY + trunkH + R * 0.27, s.z + Math.sin(ang) * R * 0.6);
      dummy.scale.setScalar(R * 0.68);
      dummy.rotation.set(rng() * 0.5, rng() * TAU, 0);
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
    this.group.add(trunks, canopies);
  }

  update(dt, elapsed) {
    this.time += dt;
    for (const s of this.swayItems) {
      s.canopy.rotation.z = Math.sin(this.time * s.speed + s.phase) * s.amp;
      s.canopy.rotation.x = Math.cos(this.time * s.speed * 0.8 + s.phase) * s.amp * 0.6;
    }
    this._signalTimer -= dt;
    if (this._signalTimer <= 0) {
      this._signalTimer = 0.2;
      this._updateSignals();
    }
  }
}
