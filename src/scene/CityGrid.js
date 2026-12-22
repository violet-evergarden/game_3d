import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeometryBatch } from '../utils/three.js';
import { makeBuildingBoxGeometry } from './City.js';
import {
  makeFacadeTextures,
  makeStripeTexture,
  makeGlowTexture,
  makeRoundedSignTexture,
  toTexture,
} from './textures.js';
import { batchBench, batchParkLamp, batchStreetLamp, batchBush, createFlowerInstances } from './props.js';
import { FoliageBatch } from './Foliage.js';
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
  RING_INNER,
  RING_OUTER,
  RING_LANE_RADII,
  RING_WALK_INNER,
  RING_WALK_OUTER,
  RING_GATES,
} from '../game/cityLayout.js';
import { mulberry32, TAU } from '../utils/math.js';
import { CACHED, SHOPS, BLOCKS, TRIM, POLICE_CENTER, COURT_CENTER, SITE_CENTER } from '../game/cityBlocks.js';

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

/** Clone a geometry, transform it and bake a flat colour attribute (for merged vertex-coloured props). */
const _tint = new THREE.Color();
const _vm = new THREE.Matrix4();
const _vq = new THREE.Quaternion();
const _ve = new THREE.Euler();
function tinted(geometry, colorHex, matrix) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (matrix) g.applyMatrix4(matrix);
  _tint.set(colorHex);
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = _tint.r;
    colors[i * 3 + 1] = _tint.g;
    colors[i * 3 + 2] = _tint.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** Frame helper for the four ring gates: u along CCW tangent, v along the outward radial. */
function gatePoint(a, u, v) {
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  return { x: ca * v - sa * u, z: -sa * v - ca * u };
}

/** Atlas layout constants (one texture for every building facade in the city). */
const ATLAS = { colW: 296, rowH: 292, cols: 6, fw: 192, fh: 288, sw: 96, sh: 144, pad: 2 };

/**
 * Free-roam city + Ring Boulevard:
 *  - 5×5 street grid (25 signalised crossroads, 21 themed buildings, central park, car park)
 *  - two central avenues extending into the circular three-lane Ring Boulevard with
 *    four junctions, crosswalks, gantries and a promenade
 *  - green belt parks with ponds between the city and the ring, skyline towers outside
 *  - all static buildings merged into a handful of draw calls with a single facade atlas
 */
export class CityGrid {
  constructor(scene, palette, { quality = 'high' } = {}) {
    this.scene = scene;
    this.palette = palette;
    this.quality = quality;
    this.group = new THREE.Group();
    this.group.name = 'CityGrid';
    scene.add(this.group);
    this._foliage = new FoliageBatch({ swayXSpeed: 0.8 });
    this.swayItems = this._foliage.items;
    this.flowerSpots = [];
    this.time = 0;
    this._signalTimer = 0;
    this._signalPhase = -1;
    // 4.1: demand-actuated (adaptive) signal controller — one global phase pair for the grid.
    // phase: 0 NS green, 1 NS yellow, 2 EW green, 3 EW yellow.
    this._sig = {
      phase: 0, t: 0, demand: { z: 0, x: 0 }, priority: null, night: false, switches: 0,
    };
    this._wallParts = [];
    this._roofParts = new Map();
    this._awningParts = [];
    this.styleTiles = new Map();
    this.buildings = [];

    this._buildFacadeAtlas();
    this._buildRoads();
    this._buildRoadMarkings();
    this._buildRingMarkings();
    this._buildSidewalkBlocks();
    this._buildBuildings();
    this._buildPark();
    this._foliage.build(this.group, { name: 'ParkFoliage' });
    this._buildParking();
    this._buildCourtBlock();
    this._buildSiteBlock();
    this._buildSignals();
    this._buildStreetFurniture();
    this._buildBikeRacks();
    this._buildRingFurniture();
    this._buildGreenBelt();
    this._buildBarricades();
    this._buildBackdrop();
    this._finalizeBuildings();
    this._buildTrees();
    this.flowers = createFlowerInstances(palette, this.flowerSpots, [0xff7aa8, 0xffd447, 0xff7a59, 0xfff8ec, 0xb28cff], []);
    this.group.add(this.flowers);
  }

  /* --------------------------- facade atlas --------------------------- */

  _buildFacadeAtlas() {
    const defs = [];
    const seen = new Set();
    for (const [key, c] of Object.entries(CACHED)) {
      const styleKey = `cache-${key}`;
      if (seen.has(styleKey)) continue;
      seen.add(styleKey);
      defs.push({
        key: styleKey,
        spec: { wall: c.wall, trim: TRIM, accent: c.accent, style: c.style, floors: c.floors, cols: c.cols, sign: c.sign || '', seed: c.seed, shop: c.shop === true },
      });
    }
    for (const b of BLOCKS) {
      if (!b.double) continue;
      for (const s of b.double) {
        const styleKey = `shop-${s.seed}`;
        if (seen.has(styleKey)) continue;
        seen.add(styleKey);
        defs.push({
          key: styleKey,
          spec: { wall: s.wall, trim: TRIM, accent: s.accent, style: 'shop', floors: s.floors || 2, cols: s.cols || 3, sign: s.sign, seed: s.seed, shop: true },
        });
      }
    }
    const rows = Math.ceil(defs.length / ATLAS.cols);
    const AW = ATLAS.cols * ATLAS.colW;
    const AH = rows * ATLAS.rowH;
    const canvas = document.createElement('canvas');
    canvas.width = AW;
    canvas.height = AH;
    const ctx = canvas.getContext('2d');
    const rectUV = (x, y, w, h) => [x / AW, 1 - (y + h) / AH, (x + w) / AW, 1 - y / AH];
    defs.forEach((d, i) => {
      const col = i % ATLAS.cols;
      const row = Math.floor(i / ATLAS.cols);
      const fx = col * ATLAS.colW + ATLAS.pad;
      const fy = row * ATLAS.rowH + ATLAS.pad;
      const sx = fx + ATLAS.fw + 4;
      const sy = fy;
      const tex = makeFacadeTextures(d.spec);
      ctx.drawImage(tex.front.image, fx, fy, ATLAS.fw, ATLAS.fh);
      ctx.drawImage(tex.side.image, sx, sy, ATLAS.sw, ATLAS.sh);
      tex.front.dispose();
      tex.side.dispose();
      this.styleTiles.set(d.key, {
        front: rectUV(fx, fy, ATLAS.fw, ATLAS.fh),
        side: rectUV(sx, sy, ATLAS.sw, ATLAS.sh),
      });
    });
    this.atlasTex = toTexture(canvas);
    this.atlasTex.needsUpdate = true;
    this.facadeMat = new THREE.MeshStandardMaterial({ map: this.atlasTex, roughness: 0.88 });
    this._atlasSize = [AW, AH];
  }

  /* ------------------------------- roads ------------------------------ */

  _buildRoads() {
    const p = this.palette;
    const asphalt = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.asphaltTex, 3, 26), roughness: 0.96 });
    const asphaltLong = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.asphaltTex, 3, 38), roughness: 0.96 });
    const roadBatch = new GeometryBatch();
    const L = CITY_LIMIT * 2; // 148 for side streets
    const L_CENTER = 2 * (RING_INNER + 0.5); // central avenues continue out to the ring
    // Vertical streets run continuously; horizontal streets are split at the vertical ones (no overlap).
    for (const sx of STREETS) {
      const center = sx === 0;
      roadBatch.addBox(ROAD_HALF * 2, 0.05, center ? L_CENTER : L, center ? asphaltLong : asphalt, { pos: [sx, 0.005, 0] });
    }
    for (const sz of STREETS) {
      const center = sz === 0;
      const segs = [];
      let prev = center ? -RING_INNER : -CITY_LIMIT;
      for (const sx of STREETS) {
        const a = sx - ROAD_HALF;
        const b = sx + ROAD_HALF;
        if (a > prev) segs.push([prev, a]);
        prev = b;
      }
      segs.push([prev, center ? RING_INNER + 0.5 : CITY_LIMIT]);
      for (const [a, b] of segs) {
        roadBatch.addBox(b - a, 0.05, ROAD_HALF * 2, center ? asphaltLong : asphalt, { pos: [(a + b) / 2, 0.006, sz] });
      }
    }
    this.group.add(roadBatch.build({ castShadow: false, receiveShadow: true, name: 'GridRoads' }));

    // Circular ring boulevard asphalt (drawn a hair above the connector overlap)
    const ringMat = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.asphaltTex, 26, 26), roughness: 0.96 });
    const ringGeo = new THREE.RingGeometry(RING_INNER, RING_OUTER, 160, 1);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.008;
    ring.receiveShadow = true;
    ring.name = 'RingRoad';
    this.group.add(ring);
  }

  _vStreetMarkings(white, warm, arrow, p, c, zA, zB) {
    if (zB - zA < 6) return;
    const edgeOff = ROAD_HALF - 0.35;
    for (let z = zA + 1.2; z < zB - 1.2; z += 4.2) {
      white.addBox(0.15, 0.02, 1.85, p.paint, { pos: [c, 0.04, z + 0.9] });
    }
    for (const sx of [-1, 1]) {
      warm.addBox(0.12, 0.02, zB - zA, p.paintWarm, { pos: [c + sx * edgeOff, 0.036, (zA + zB) / 2] });
    }
    const midZ = (zA + zB) / 2;
    white.add(arrow, p.paint, { pos: [c + LANE_OFFSET, 0.042, midZ], rot: [0, Math.PI, 0], scale: 0.85 });
    white.add(arrow, p.paint, { pos: [c - LANE_OFFSET, 0.042, midZ], rot: [0, 0, 0], scale: 0.85 });
  }

  _hStreetMarkings(white, warm, arrow, p, c, xA, xB) {
    if (xB - xA < 6) return;
    const edgeOff = ROAD_HALF - 0.35;
    for (let x = xA + 1.2; x < xB - 1.2; x += 4.2) {
      white.addBox(1.85, 0.02, 0.15, p.paint, { pos: [x + 0.9, 0.041, c] });
    }
    for (const sz of [-1, 1]) {
      warm.addBox(xB - xA, 0.02, 0.12, p.paintWarm, { pos: [(xA + xB) / 2, 0.037, c + sz * edgeOff] });
    }
    const midX = (xA + xB) / 2;
    white.add(arrow, p.paint, { pos: [midX, 0.043, c + LANE_OFFSET], rot: [0, Math.PI / 2, 0], scale: 0.85 });
    white.add(arrow, p.paint, { pos: [midX, 0.043, c - LANE_OFFSET], rot: [0, -Math.PI / 2, 0], scale: 0.85 });
  }

  _buildRoadMarkings() {
    const p = this.palette;
    const white = new GeometryBatch();
    const warm = new GeometryBatch();
    const arrow = makeArrowGeometry();
    const st = STREETS;

    // Mid-block lane dashes, edge lines and arrows on every street
    for (const c of st) {
      for (let k = 0; k < st.length - 1; k++) {
        const a = st[k] + ROAD_HALF + 3.2;
        const b = st[k + 1] - ROAD_HALF - 3.2;
        this._vStreetMarkings(white, warm, arrow, p, c, a, b);
        this._hStreetMarkings(white, warm, arrow, p, c, a, b);
      }
      // outer stubs (side streets end at ±74, the central avenues continue to the ring)
      const inner = st[st.length - 1] + ROAD_HALF + 3.2; // 76.4
      if (c === 0) {
        const outer = RING_INNER - 5.6; // 104.4: markings stop before the junction sweep area
        this._vStreetMarkings(white, warm, arrow, p, 0, -outer, -inner);
        this._vStreetMarkings(white, warm, arrow, p, 0, inner, outer);
        this._hStreetMarkings(white, warm, arrow, p, 0, -outer, -inner);
        this._hStreetMarkings(white, warm, arrow, p, 0, inner, outer);
      }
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

  /* --------------------------- ring markings -------------------------- */

  _buildRingMarkings() {
    const p = this.palette;
    const white = new GeometryBatch();
    const warm = new GeometryBatch();
    const arrow = makeArrowGeometry();
    const flat = (geo, y = 0) => {
      const g = geo.rotateX(-Math.PI / 2);
      return g;
    };

    // Solid edge lines
    for (const r of [RING_INNER + 0.38, RING_OUTER - 0.38]) {
      const ring = flat(new THREE.RingGeometry(r - 0.065, r + 0.065, 160, 1));
      warm.add(ring, p.paintWarm, { pos: [0, 0.037, 0] });
    }
    // Dashed lane dividers
    for (const r of [RING_INNER + 3.8, RING_INNER + 7.6]) {
      const period = 4.2 / r;
      const dash = 1.85 / r;
      const count = Math.floor(TAU / period);
      for (let i = 0; i < count; i++) {
        const g = flat(new THREE.RingGeometry(r - 0.075, r + 0.075, 2, 1, i * period, dash));
        white.add(g, p.paint, { pos: [0, 0.041, 0] });
      }
    }
    // Direction arrows on all three lanes (CCW traffic)
    for (let lane = 0; lane < RING_LANE_RADII.length; lane++) {
      const r = RING_LANE_RADII[lane];
      for (let j = 0; j < 12; j++) {
        const a = (j / 12) * TAU + 0.3 + lane * 0.09;
        white.add(arrow, p.paint, { pos: [Math.cos(a) * r, 0.044, -Math.sin(a) * r], rot: [0, a + Math.PI, 0], scale: 0.9 });
      }
    }

    // Gate approaches: crosswalks, stop lines and arrows on the connector near the ring
    const boxAt = (batch, mat, a, u, v, du, dv, y, rotX = 0) => {
      const pt = gatePoint(a, u, v);
      const geo = new THREE.BoxGeometry(du, 0.02, dv);
      batch.add(geo, mat, { pos: [pt.x, y, pt.z], rot: [rotX, a + Math.PI / 2, 0] });
    };
    for (const { a } of RING_GATES) {
      // zebra across the connector
      for (let i = 0; i < 9; i++) {
        boxAt(white, p.paint, a, -3.8 + i * 0.95, RING_INNER - 1.85, 0.48, 2.7, 0.046);
      }
      // stop line on the outbound lane (heading towards the ring)
      boxAt(white, p.paint, a, -LANE_OFFSET, RING_INNER - 3.6, 4.0, 0.32, 0.046);
      // lane arrows on the connector
      const outP = gatePoint(a, -LANE_OFFSET, RING_INNER - 12);
      const inP = gatePoint(a, LANE_OFFSET, RING_INNER - 12);
      white.add(arrow, p.paint, { pos: [outP.x, 0.042, outP.z], rot: [0, a + Math.PI / 2, 0], scale: 0.85 });
      white.add(arrow, p.paint, { pos: [inP.x, 0.042, inP.z], rot: [0, a - Math.PI / 2, 0], scale: 0.85 });
    }

    this.group.add(white.build({ castShadow: false, receiveShadow: true, name: 'RingRoadPaint' }));
    this.group.add(warm.build({ castShadow: false, receiveShadow: true, name: 'RingEdgeLines' }));
  }

  _buildSidewalkBlocks() {
    const p = this.palette;
    const swMat = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.sidewalkTex, 5, 5), roughness: 0.92 });
    const swMatRing = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.sidewalkTex, 46, 46), roughness: 0.92 });
    const swBatch = new GeometryBatch();
    const bs = BLOCK_INNER + 2 * SIDEWALK; // 23.6
    for (const cx of BLOCK_CENTERS) {
      for (const cz of BLOCK_CENTERS) {
        swBatch.addBox(bs, 0.2, bs, swMat, { pos: [cx, 0.1, cz] });
      }
    }
    // Outer sidewalk strips beyond the outermost streets, split around the two central avenues
    const stripW = SIDEWALK + 0.2;
    const EDGE = STREETS[STREETS.length - 1];
    const OUT = EDGE + ROAD_HALF + stripW;
    const GAP = ROAD_HALF + stripW; // 7.6: strips start beyond the connector sidewalk
    const piece = OUT - GAP; // 68.2 per half strip
    const pc = (OUT + GAP) / 2; // 41.7
    for (const sx of [-1, 1]) {
      const x = sx * (EDGE + ROAD_HALF + stripW / 2);
      for (const sz of [-1, 1]) {
        swBatch.addBox(stripW, 0.2, piece, swMat, { pos: [x, 0.1, sz * pc] });
      }
    }
    for (const sz of [-1, 1]) {
      const z = sz * (EDGE + ROAD_HALF + stripW / 2);
      for (const sx of [-1, 1]) {
        swBatch.addBox(piece, 0.2, stripW, swMat, { pos: [sx * pc, 0.1, z] });
      }
    }
    // Connector sidewalks from the outer strips to the ring's inner promenade
    const connA = OUT; // 75.8
    const connB = RING_WALK_INNER - 0.6; // 107.0
    const connLen = connB - connA;
    const connMid = (connA + connB) / 2;
    const swOff = ROAD_HALF + SIDEWALK / 2; // 6.3
    for (const { a } of RING_GATES) {
      for (const u of [-swOff, swOff]) {
        const pt = gatePoint(a, u, connMid);
        swBatch.addBox(SIDEWALK, 0.2, connLen, swMat, { pos: [pt.x, 0.1, pt.z], rot: [0, a + Math.PI / 2, 0] });
      }
    }
    // Ring promenades (flat rings at y = 0.19)
    const innerRing = new THREE.RingGeometry(RING_WALK_INNER, RING_INNER, 160, 1);
    innerRing.rotateX(-Math.PI / 2);
    swBatch.add(innerRing, swMatRing, { pos: [0, 0.19, 0] });
    const outerRing = new THREE.RingGeometry(RING_OUTER, RING_WALK_OUTER, 160, 1);
    outerRing.rotateX(-Math.PI / 2);
    swBatch.add(outerRing, swMatRing, { pos: [0, 0.19, 0] });
    this.group.add(swBatch.build({ castShadow: false, receiveShadow: true, name: 'GridSidewalks' }));

    // Curbs around the ring promenades
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xfbf3e4, roughness: 0.85, side: THREE.DoubleSide });
    const curbBatch = new GeometryBatch();
    for (const r of [RING_WALK_INNER, RING_INNER, RING_OUTER, RING_WALK_OUTER]) {
      curbBatch.add(new THREE.CylinderGeometry(r, r, 0.24, 144, 1, true), curbMat, { pos: [0, 0.1, 0] });
    }
    this.group.add(curbBatch.build({ castShadow: false, receiveShadow: false, name: 'RingCurbs' }));
  }

  /* ----------------------------- buildings ---------------------------- */

  _wallGeometry(w, h, d, tile, worldMatrix) {
    const full = makeBuildingBoxGeometry(w, h, d);
    const srcPos = full.attributes.position.array;
    const srcNor = full.attributes.normal.array;
    const srcUv = full.attributes.uv.array;
    const n = 24; // +z front (6) + three side faces (18); roof/underside are covered by roof slabs
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2);
    pos.set(srcPos.subarray(0, n * 3));
    nor.set(srcNor.subarray(0, n * 3));
    const [fu0, fv0, fu1, fv1] = tile.front;
    const [su0, sv0, su1, sv1] = tile.side;
    const inset = 0.0015;
    for (let i = 0; i < n; i++) {
      const u = srcUv[i * 2];
      const v = srcUv[i * 2 + 1];
      if (i < 6) {
        uv[i * 2] = fu0 + (fu1 - fu0) * (inset + u * (1 - 2 * inset));
        uv[i * 2 + 1] = fv0 + (fv1 - fv0) * (inset + v * (1 - 2 * inset));
      } else {
        uv[i * 2] = su0 + (su1 - su0) * (inset + u * (1 - 2 * inset));
        uv[i * 2 + 1] = sv0 + (sv1 - sv0) * (inset + v * (1 - 2 * inset));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.translate(0, h / 2, 0);
    g.applyMatrix4(worldMatrix);
    full.dispose();
    return g;
  }

  _bakeRoofs(localGroup, worldMatrix) {
    localGroup.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      if (g.attributes.uv) g.deleteAttribute('uv');
      g.applyMatrix4(worldMatrix);
      let list = this._roofParts.get(o.material);
      if (!list) { list = []; this._roofParts.set(o.material, list); }
      list.push(g);
    });
  }

  _addAwning(worldMatrix, w, d, ay, accentHex) {
    const cream = '#fff4e0';
    const stripes = 6;
    const awW = w * 0.78;
    const sw = awW / stripes;
    for (let i = 0; i < stripes; i++) {
      const sx = -awW / 2 + sw * (i + 0.5);
      const col = i % 2 === 0 ? accentHex : cream;
      // slanted canopy stripe
      _ve.set(0.34, 0, 0);
      _vq.setFromEuler(_ve);
      _vm.compose(new THREE.Vector3(sx, ay, d / 2 + 0.36), _vq, new THREE.Vector3(1, 1, 1));
      this._awningParts.push(tinted(new THREE.BoxGeometry(sw - 0.012, 0.07, 0.86), col, new THREE.Matrix4().multiplyMatrices(worldMatrix, _vm)));
      // front valance stripe
      _ve.set(0, 0, 0);
      _vq.setFromEuler(_ve);
      _vm.compose(new THREE.Vector3(sx, ay - 0.19, d / 2 + 0.78), _vq, new THREE.Vector3(1, 1, 1));
      this._awningParts.push(tinted(new THREE.BoxGeometry(sw - 0.012, 0.16, 0.06), col, new THREE.Matrix4().multiplyMatrices(worldMatrix, _vm)));
    }
  }

  _pushBuilding(spec) {
    const p = this.palette;
    const w = spec.width;
    const d = spec.depth;
    const h = spec.height;
    const key = spec.cacheKey ? `cache-${spec.cacheKey}` : `shop-${spec.seed}`;
    // Record facade info for the night-window lighting system.
    {
      const c = spec.cacheKey ? CACHED[spec.cacheKey] : SHOPS[spec.seed];
      const floors = c?.floors || spec.floors || 2;
      const cols = c?.cols || spec.cols || 3;
      const style = c?.style || 'shop';
      this.buildings.push({
        x: spec.x, z: spec.z, yaw: spec.yaw, w, d, h, baseY: spec.baseY ?? 0.1,
        tower: !!spec.tower, floors, cols, style, shop: c ? c.shop === true || style === 'shop' : true,
        key, seed: spec.seed || (c?.seed ?? 1),
      });
    }
    const baseY = spec.baseY ?? 0.1;
    const world = new THREE.Matrix4().compose(
      new THREE.Vector3(spec.x, baseY, spec.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spec.yaw, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    const tile = this.styleTiles.get(key) || this.styleTiles.get('cache-apt-a');
    this._wallParts.push(this._wallGeometry(w, h, d, tile, world));

    const roofMat = p[spec.roof] || p.roofSlab;
    const rb = new GeometryBatch();
    const topY = h + 0.1;
    if (spec.tower) {
      rb.addBox(w + 0.3, 0.5, d + 0.3, roofMat, { pos: [0, h + 0.1, 0] });
      rb.addRoundedBox(w * 0.45, 1.2, d * 0.45, 0.1, p.curbCream, { pos: [0, h + 0.72, 0] });
      rb.addBox(0.24, 4.2, 0.24, roofMat, { pos: [0, h + 3.3, 0] });
    } else {
      rb.addBox(w + 0.26, 0.42, d + 0.26, roofMat, { pos: [0, h + 0.09, 0] });
      const rng = mulberry32((spec.seed || 5) * 17 + 3);
      rb.addRoundedBox(1.8, 1.05, 1.6, 0.08, p.curbCream, { pos: [(rng() - 0.5) * 0.4 * w, topY + 0.52, -d * 0.1] });
      rb.addRoundedBox(2.0, 0.12, 1.8, 0.05, roofMat, { pos: [(rng() - 0.5) * 0.2, topY + 1.1, -d * 0.1] });
      rb.addRoundedBox(1.15, 0.72, 0.95, 0.08, p.curbCream, { pos: [w * 0.24, topY + 0.36, d * 0.18] });
      rb.addCylinder(0.3, 0.3, 0.06, roofMat, { pos: [w * 0.24, topY + 0.75, d * 0.18], segments: 10 });
      if (h > 16) {
        rb.addCylinder(0.82, 0.82, 1.35, p.curbCream, { pos: [-w * 0.24, topY + 1.0, d * 0.16], segments: 12 });
        for (const [lx, lz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
          rb.addBeam(new THREE.Vector3(-w * 0.24 + lx, topY, d * 0.16 + lz), new THREE.Vector3(-w * 0.24 + lx, topY + 0.45, d * 0.16 + lz), 0.05, roofMat);
        }
      }
    }
    this._bakeRoofs(rb.build({ castShadow: true, receiveShadow: true, name: 'Roof' }), world);

    if (spec.kind === 'shop') {
      this._addAwning(world, w, d, h * 0.255, spec.accent);
    }
  }

  _buildPoliceBlock() {
    const { x: cx, z: cz } = POLICE_CENTER;
    const dir = 1; // north-east block: front faces +Z towards the central avenue
    const s = { cacheKey: 'police', height: 13.5, width: 17.0, depth: 13.0, roof: 'roofBlue' };
    const z = cz + dir * (BLOCK_INNER / 2 - s.depth / 2);
    this._pushBuilding({ ...s, kind: 'cached', x: cx, z, yaw: dir > 0 ? 0 : Math.PI });
    // Rooftop POLICE sign + blue/white bollards along the forecourt
    const frontZ = z + dir * (s.depth / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: makeRoundedSignTexture({ text: 'POLICE', sub: '警察局', bg: '#1f5fb5', fg: '#ffffff', border: '#ffffff', w: 512, h: 128 }),
      roughness: 0.55, transparent: true, alphaTest: 0.05,
    });
    const signGeo = new THREE.PlaneGeometry(5.4, 1.35);
    const sb = new GeometryBatch();
    const posts = new GeometryBatch();
    sb.add(signGeo, mat, { pos: [cx, s.height + 2.1, frontZ - 0.35], rot: [0, 0, 0] });
    for (const sx of [-2.4, 2.4]) {
      posts.addBox(0.12, 2.1, 0.12, this.palette.metalDark, { pos: [cx + sx, s.height + 1.0, frontZ - 0.42] });
    }
    for (let i = 0; i < 4; i++) {
      const bx = cx - 6.6 + i * 4.4;
      posts.addCylinder(0.14, 0.16, 0.7, i % 2 === 0 ? this.palette.roofBlue : this.palette.curbCream, { pos: [bx, 0.55, frontZ + 1.5], segments: 8 });
    }
    this.group.add(sb.build({ castShadow: false, receiveShadow: false, name: 'PoliceSign' }));
    this.group.add(posts.build({ castShadow: true, receiveShadow: false, name: 'PoliceTrim' }));
  }

  _buildBuildings() {
    for (const b of BLOCKS) {
      const cx = BLOCK_CENTERS[b.ix];
      const cz = BLOCK_CENTERS[b.iz];
      if (b.special === 'police') { this._buildPoliceBlock(); continue; }
      if (b.special) continue;
      const dir = cz < 0 ? 1 : -1; // front (+Z local) faces towards the city centre
      const yaw = dir > 0 ? 0 : Math.PI;
      if (b.single) {
        const s = b.single;
        const z = cz + dir * (BLOCK_INNER / 2 - s.depth / 2);
        this._pushBuilding({ ...s, kind: 'cached', x: cx, z, yaw });
      } else {
        for (let i = 0; i < b.double.length; i++) {
          const s = b.double[i];
          const depth = 12.0;
          const width = 8.8;
          const z = cz + dir * (BLOCK_INNER / 2 - depth / 2);
          const x = cx + (i === 0 ? -4.95 : 4.95);
          this._pushBuilding({ ...s, width, depth, cols: 3, x, z, yaw });
        }
      }
    }
  }

  _finalizeBuildings() {
    // 1) All facade walls → one merged mesh with the single facade atlas material
    if (this._wallParts.length) {
      const walls = mergeGeometries(this._wallParts, false);
      walls.computeBoundingSphere();
      const mesh = new THREE.Mesh(walls, this.facadeMat);
      mesh.name = 'CityWalls';
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this._wallParts.length = 0;
    }
    // 2) Awnings → one vertex-coloured mesh
    if (this._awningParts.length) {
      const awn = mergeGeometries(this._awningParts, false);
      awn.computeBoundingSphere();
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(awn, mat);
      mesh.name = 'CityAwnings';
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      this.group.add(mesh);
      this._awningParts.length = 0;
    }
    // 3) Roofs, roof equipment and rooftop units → one mesh per palette material
    for (const [mat, list] of this._roofParts) {
      if (!list.length) continue;
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = 'CityRoofs';
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    this._roofParts.clear();
  }

  /* ------------------------------- park ------------------------------- */

  _buildGoldenFish() {
    const p = this.palette;
    const fb = new GeometryBatch();
    const bodyGeo = new THREE.SphereGeometry(0.42, 18, 14);
    fb.add(bodyGeo, p.gold, { scale: [0.72, 1.32, 0.6], rot: [0.18, 0, 0.22] });
    fb.add(new THREE.ConeGeometry(0.3, 0.62, 8), p.gold, { pos: [0.16, -0.72, -0.12], rot: [0.25, 0, 0.75], scale: [1, 1, 0.3] });
    fb.add(new THREE.ConeGeometry(0.28, 0.58, 8), p.gold, { pos: [-0.1, -0.7, -0.12], rot: [0.25, 0, -0.7], scale: [1, 1, 0.3] });
    fb.add(new THREE.ConeGeometry(0.2, 0.5, 6), p.gold, { pos: [0.02, 0.42, -0.22], rot: [0.4, 0, 0.1], scale: [0.4, 1, 1] });
    fb.add(new THREE.ConeGeometry(0.15, 0.42, 6), p.gold, { pos: [0.34, -0.05, 0.05], rot: [0, 0, -1.25], scale: [0.35, 1, 1] });
    fb.add(new THREE.ConeGeometry(0.15, 0.42, 6), p.gold, { pos: [-0.3, 0.05, 0.05], rot: [0, 0, 1.25], scale: [0.35, 1, 1] });
    fb.add(new THREE.TorusGeometry(0.11, 0.045, 6, 12), p.gold, { pos: [0.26, 0.46, 0.13], rot: [0, 0.3, 0.2] });
    fb.addSphere(0.075, p.white, { pos: [0.11, 0.3, 0.24], segments: 8 });
    fb.addSphere(0.075, p.white, { pos: [-0.13, 0.24, 0.22], segments: 8 });
    fb.addSphere(0.04, p.black, { pos: [0.13, 0.3, 0.3], segments: 6 });
    fb.addSphere(0.04, p.black, { pos: [-0.11, 0.24, 0.28], segments: 6 });
    return fb.build({ castShadow: true, receiveShadow: true, name: 'GoldenFishStatue' });
  }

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

    // Central fountain with the golden leaping-fish landmark
    const fb = new GeometryBatch();
    fb.addCylinder(2.45, 2.6, 0.55, p.stone, { pos: [0, 0.32, 0], segments: 28 });
    const rim = new THREE.TorusGeometry(2.38, 0.16, 7, 32);
    rim.rotateX(-Math.PI / 2);
    fb.add(rim, p.curbCream, { pos: [0, 0.68, 0] });
    fb.addCylinder(0.45, 0.6, 1.1, p.stone, { pos: [0, 1.05, 0], segments: 12 });
    fb.addCylinder(0.85, 0.55, 0.2, p.curbCream, { pos: [0, 1.72, 0], segments: 20 });
    fb.addCylinder(0.22, 0.28, 0.3, p.stone, { pos: [0, 1.95, 0], segments: 12 });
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
    // Golden fish statue on the fountain pedestal
    const fish = this._buildGoldenFish();
    fish.position.set(0, 2.78, 0);
    fish.scale.setScalar(0.46);
    group.add(fish);
    this.fishStatue = fish;

    // Trees (some with blossoms / autumn fruit) inside the park corners
    const treeDefs = [
      [-6.4, -6.4, 6.2, 'leafTeal', 'leafBlossom', 1], [6.4, 6.4, 5.8, 'leafGreen', 'leafAutumn', 2],
      [6.4, -6.4, 5.4, 'leafLight', null, 3], [-6.4, 6.4, 5.6, 'leafGreen', 'leafBlossom', 4],
      [-2.6, 7.6, 4.6, 'leafLime', null, 5],
    ];
    for (const [lx, lz, h, leaf, blossom, sd] of treeDefs) {
      // Instanced: park group sits at (cx, 0.2, cz) with no rotation → bake world position.
      this._foliage.addTree({
        position: [cx + lx, 0.25, cz + lz],
        height: h,
        seed: 60 + sd,
        scale: 0.9,
        leafMat: p[leaf],
        blossomMat: blossom ? p[blossom] : null,
        trunkMat: p.trunk,
        leafKey: leaf,
        blossomKey: blossom || undefined,
        trunkKey: 'trunk',
        phase: sd * 1.3,
        amp: 0.028,
        speed: 0.82 + (sd % 3) * 0.06,
      });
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
    // Six parked cars merged into ONE mesh
    const cars = [
      [-6.0, 5.1, 0, 'sedan', 0xef5350], [-1.2, 5.1, 0, 'taxi', 0xf7c531], [3.6, 5.1, 0, 'van', 0x4fd1b5],
      [-3.6, -5.1, Math.PI, 'sedan', 0xa78bfa], [1.2, -5.1, Math.PI, 'sedan', 0x4f8ff7], [6.0, -5.1, Math.PI, 'van', 0xff9f43],
    ];
    const carParts = [];
    for (const [x, z, yaw, kind, color] of cars) {
      const geo = getCarGeometry(kind, color).clone();
      geo.applyMatrix4(new THREE.Matrix4().compose(
        new THREE.Vector3(x, 0.07, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
        new THREE.Vector3(1, 1, 1),
      ));
      carParts.push(geo);
    }
    const parked = mergeGeometries(carParts, false);
    parked.computeBoundingSphere();
    const carMesh = new THREE.Mesh(parked, carMat);
    carMesh.name = 'ParkedCars';
    carMesh.castShadow = true;
    group.add(carMesh);

    const kiosk = new GeometryBatch();
    kiosk.addRoundedBox(1.8, 2.1, 1.8, 0.08, p.curbCream, { pos: [7.7, 1.12, -7.5] });
    kiosk.addRoundedBox(2.15, 0.18, 2.15, 0.06, p.roofTeal, { pos: [7.7, 2.28, -7.5] });
    kiosk.addRoundedBox(1.2, 0.7, 1.9, 0.05, p.glassDark, { pos: [7.7, 1.48, -7.5] });
    group.add(kiosk.build({ castShadow: true, receiveShadow: true, name: 'ParkingKiosk' }));
  }

  /* --------------------- new district landmarks ---------------------- */

  _partyBox(parts, w, h, d, colorHex, pos, rot = [0, 0, 0]) {
    _ve.set(rot[0], rot[1], rot[2]);
    _vq.setFromEuler(_ve);
    _vm.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), _vq, new THREE.Vector3(1, 1, 1));
    parts.push(tinted(new THREE.BoxGeometry(w, h, d), colorHex, _vm));
  }

  _partyMesh(parts, name, castShadow = true) {
    const merged = mergeGeometries(parts, false);
    merged.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  /** Street basketball court in the west district — the local brawling spot. */
  _buildCourtBlock() {
    const { x: cx, z: cz } = COURT_CENTER;
    const parts = [];
    const baseY = 0.2;
    // Concrete apron + painted court
    this._partyBox(parts, 17.6, 0.08, 11.8, '#d9cfbe', [cx, baseY + 0.04, cz]);
    this._partyBox(parts, 17.0, 0.06, 11.2, '#3f8f77', [cx, baseY + 0.08, cz]);
    this._partyBox(parts, 14.6, 0.05, 9.2, '#3d6fb0', [cx, baseY + 0.1, cz]);
    const ly = baseY + 0.135;
    // Boundary, half-court line & key boxes
    this._partyBox(parts, 14.6, 0.02, 0.12, '#f6f4ee', [cx, ly, cz - 4.6]);
    this._partyBox(parts, 14.6, 0.02, 0.12, '#f6f4ee', [cx, ly, cz + 4.6]);
    this._partyBox(parts, 0.12, 0.02, 9.2, '#f6f4ee', [cx, ly, cz]);
    for (const sx of [-1, 1]) {
      this._partyBox(parts, 3.1, 0.02, 3.6, '#e98a3c', [cx + sx * 5.7, ly, cz]);
      this._partyBox(parts, 0.12, 0.02, 3.6, '#f6f4ee', [cx + sx * 4.2, ly, cz]);
    }
    // Centre circle
    const ring = new THREE.RingGeometry(1.55, 1.72, 30);
    ring.rotateX(-Math.PI / 2);
    parts.push(tinted(ring, '#f6f4ee', new THREE.Matrix4().makeTranslation(cx, ly + 0.005, cz)));
    // Hoops at both ends
    for (const sx of [-1, 1]) {
      const px = cx + sx * 7.9;
      this._partyBox(parts, 0.18, 2.8, 0.18, '#343c4b', [px, baseY + 1.4, cz]);
      this._partyBox(parts, 0.1, 0.95, 1.5, '#fbf3e4', [px - sx * 0.3, baseY + 2.95, cz]);
      this._partyBox(parts, 0.12, 0.46, 0.66, '#ef5f4c', [px - sx * 0.34, baseY + 2.95, cz]);
      const rim = new THREE.TorusGeometry(0.33, 0.04, 6, 16);
      rim.rotateX(Math.PI / 2);
      parts.push(tinted(rim, '#ff8a2a', new THREE.Matrix4().makeTranslation(px - sx * 0.78, baseY + 2.55, cz)));
      // low team bench along the sideline
      this._partyBox(parts, 0.5, 0.08, 2.4, '#c58a54', [cx + sx * 8.55, baseY + 0.46, cz + 2.6]);
      this._partyBox(parts, 0.1, 0.42, 0.42, '#7a5a3a', [cx + sx * 8.55, baseY + 0.23, cz + 1.6]);
      this._partyBox(parts, 0.1, 0.42, 0.42, '#7a5a3a', [cx + sx * 8.55, baseY + 0.23, cz + 3.6]);
    }
    // Colourful mural wall along the south edge (backdrop when viewed from the avenue)
    const mural = ['#ff8a5c', '#ffd447', '#5eead4', '#b28cff', '#7cc6ff', '#ff7aa8'];
    for (let i = 0; i < 12; i++) {
      this._partyBox(parts, 1.35, 1.5, 0.16, mural[i % mural.length], [cx - 8.0 + i * 1.45, baseY + 0.85, cz + 6.55]);
    }
    this._partyBox(parts, 17.6, 0.14, 0.24, '#fbf3e4', [cx, baseY + 1.66, cz + 6.55]);
    this._partyMesh(parts, 'StreetCourt');
  }

  /** Construction site in the east district: dirt lot, concrete frame, crates and pipes. */
  _buildSiteBlock() {
    const { x: cx, z: cz } = SITE_CENTER;
    const parts = [];
    const baseY = 0.2;
    this._partyBox(parts, 17.4, 0.08, 16.6, '#b98a5a', [cx, baseY + 0.04, cz]);
    this._partyBox(parts, 9.0, 0.07, 7.0, '#a87a4c', [cx - 1.2, baseY + 0.075, cz + 0.6]);
    // Unfinished concrete frame (6 pillars + top slab + rebar)
    for (const px of [-5.0, 0, 5.0]) {
      for (const pz of [-4.0, 4.0]) {
        this._partyBox(parts, 0.46, 3.5, 0.46, '#cfc8bb', [cx + px, baseY + 0.08 + 1.75, cz + pz]);
        this._partyBox(parts, 0.56, 0.22, 0.56, '#b7afa0', [cx + px, baseY + 0.08 + 3.5, cz + pz]);
      }
    }
    this._partyBox(parts, 11.0, 0.4, 9.0, '#c4bcae', [cx, baseY + 0.08 + 3.82, cz]);
    this._partyBox(parts, 5.4, 0.34, 4.2, '#d6cfc2', [cx + 2.4, baseY + 0.08 + 4.2, cz - 1.6]);
    // Rebar poking out of the slab
    for (const [rx, rz] of [[-4.6, -3.4], [-4.6, 3.4], [4.6, 3.4], [4.6, -3.4], [0.4, 2.8]]) {
      this._partyBox(parts, 0.06, 0.9, 0.06, '#6b4a2e', [cx + rx, baseY + 0.08 + 4.55, cz + rz]);
    }
    // Wooden crate stack (match footprint rect around +6.65, -4.05)
    const crates = [
      [6.25, -3.55, 0.95, 0.9, 0.15], [7.2, -4.35, 0.95, 1.05, -0.1], [6.6, -4.15, 0.9, 1.8, 0.3],
    ];
    for (const [ox, oz, sz, sy, ry] of crates) {
      this._partyBox(parts, sz, sy, sz, sy > 1.2 ? '#a8743f' : '#c58a54', [cx + ox, baseY + 0.08 + sy / 2, cz + oz], [0, ry, 0]);
      this._partyBox(parts, sz + 0.06, 0.08, sz + 0.06, '#8f6234', [cx + ox, baseY + 0.08 + sy - 0.1, cz + oz], [0, ry, 0]);
    }
    // Concrete pipes (match footprint around -7.0, +4.5)
    for (const [ox, oy] of [[-0.47, 0.44], [0.47, 0.44], [0, 1.2]]) {
      const g = new THREE.CylinderGeometry(0.42, 0.42, 3.9, 14, 1, false);
      g.rotateX(Math.PI / 2);
      _vm.makeTranslation(cx - 7.0 + ox, baseY + 0.08 + oy, cz + 4.5);
      parts.push(tinted(g, oy > 1 ? '#b7afa0' : '#cfc8bb', _vm.clone()));
    }
    // Orange & white safety barriers around the pad
    const stripeCols = ['#ff8a2a', '#fff8ea'];
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2) + Math.PI / 4;
      const bx = cx + Math.cos(a) * 7.6;
      const bz = cz + Math.sin(a) * 7.6;
      const yaw = -a + Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        const off = (i - 1.5) * 0.5;
        this._partyBox(parts, 0.5, 0.34, 0.1, stripeCols[i % 2], [bx + Math.cos(yaw) * off, baseY + 0.85, bz - Math.sin(yaw) * off], [0, yaw, 0]);
      }
      this._partyBox(parts, 0.1, 0.86, 0.1, '#394150', [bx + Math.cos(yaw) * -0.8, baseY + 0.43, bz - Math.sin(yaw) * -0.8], [0, yaw, 0]);
      this._partyBox(parts, 0.1, 0.86, 0.1, '#394150', [bx + Math.cos(yaw) * 0.8, baseY + 0.43, bz - Math.sin(yaw) * 0.8], [0, yaw, 0]);
    }
    this._partyMesh(parts, 'ConstructionSite');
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

  /* ---- 4.1 adaptive (actuated) traffic signals ---- */

  /** TrafficManager feeds the number of vehicles approaching each axis every frame. */
  setSignalDemand(zCount = 0, xCount = 0) {
    const d = this._sig.demand;
    d.z = Math.max(0, Math.min(99, Math.floor(zCount)));
    d.x = Math.max(0, Math.min(99, Math.floor(xCount)));
  }

  /** Emergency pre-emption: give (or keep) green for the requested axis. null = normal. */
  setSignalPriority(axis) {
    this._sig.priority = axis === 'z' || axis === 'x' ? axis : null;
  }

  /** Night-time shorter cycle (lower traffic). */
  setSignalNight(on) {
    this._sig.night = Boolean(on);
  }

  _signalTiming() {
    return this._sig.night
      ? { min: 2.2, soft: 3.4, max: 4.6, yellow: 0.9 }
      : { min: 3.2, soft: 4.8, max: 6.6, yellow: 1.0 };
  }

  /**
   * Actuated controller steps:
   *  - green extends while cars keep arriving on the green axis, up to `max`
   *  - gap-out: if no more cars are approaching the green axis after `min`,
   *    and the cross axis is waiting, the light switches early
   *  - if the green axis is completely empty after `soft`, it also yields
   *  - emergency vehicles approaching on the cross axis force an early switch,
   *    while an emergency on the green axis extends the green to `max`
   */
  _updateSignalLogic(dt) {
    const s = this._sig;
    const tm = this._signalTiming();
    s.t += dt;
    const greenAxis = s.phase === 0 ? 'z' : s.phase === 2 ? 'x' : null;
    if (greenAxis) {
      const own = s.demand[greenAxis];
      const otherAxis = greenAxis === 'z' ? 'x' : 'z';
      const other = s.demand[otherAxis];
      const prio = s.priority;
      let switchNow = false;
      if (prio && prio !== greenAxis) {
        if (s.t >= tm.min) switchNow = true;
      } else if (prio === greenAxis) {
        if (s.t >= tm.max) switchNow = true;
      } else if (s.t >= tm.max) {
        switchNow = true;
      } else if (s.t >= tm.min) {
        if (own === 0 && other > 0) switchNow = true;
        else if (own === 0 && s.t >= tm.soft) switchNow = true;
      }
      if (switchNow) {
        s.phase = greenAxis === 'z' ? 1 : 3;
        s.t = 0;
        s.switches++;
        this._updateSignals(true);
      }
    } else if (s.t >= tm.yellow) {
      s.phase = s.phase === 1 ? 2 : 0;
      s.t = 0;
      s.switches++;
      this._updateSignals(true);
    }
  }

  /** Current signal colour for a traffic axis ('z' = north-south, 'x' = east-west). */
  signalState(axis) {
    const ph = this._sig.phase;
    if (ph === 0) return axis === 'z' ? 'green' : 'red';
    if (ph === 1) return axis === 'z' ? 'yellow' : 'red';
    if (ph === 2) return axis === 'x' ? 'green' : 'red';
    return axis === 'x' ? 'yellow' : 'red';
  }

  /** Snapshot for tests / HUD diagnostics. */
  signalInfo() {
    const s = this._sig;
    const axis = s.phase === 0 || s.phase === 1 ? 'z' : 'x';
    return {
      phase: s.phase, greenAxis: s.phase < 2 ? 'z' : 'x', t: +s.t.toFixed(2),
      z: this.signalState('z'), x: this.signalState('x'),
      demand: { ...s.demand }, priority: s.priority, night: s.night, switches: s.switches,
      timing: this._signalTiming(),
    };
  }

  _updateSignals(force = false) {
    // lamp colours follow the adaptive controller's current phase
    const phase = this._sig.phase;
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
    const mids = BLOCK_CENTERS;
    const pushLamp = (x, y, z, yaw, height = 5.4) => {
      batchStreetLamp(lampBatch, glowBatch, p, [x, y, z], yaw, { height });
      const ax = -Math.sin(yaw);
      const az = -Math.cos(yaw);
      this.glowPoints.push(new THREE.Vector3(x + ax * 2.18, y + height - 0.05, z + az * 2.18));
    };
    // Lamps along every street, alternating sides
    for (let i = 0; i < STREETS.length; i++) {
      const X = STREETS[i];
      for (let k = 0; k < mids.length; k++) {
        const side = (i + k) % 2 === 0 ? 1 : -1;
        pushLamp(X + side * (ROAD_HALF + 0.95), 0.2, mids[k], side > 0 ? Math.PI / 2 : -Math.PI / 2);
        const sz = (i * 3 + k + 1) % 2 === 0 ? 1 : -1;
        pushLamp(mids[k], 0.2, X + sz * (ROAD_HALF + 0.95), sz > 0 ? 0 : Math.PI);
      }
    }
    // Lamps along the connector avenues between the city and the ring
    for (const { a } of RING_GATES) {
      for (const [u, v, yaw] of [
        [-6.25, RING_INNER - 30, a], [6.25, RING_INNER - 30, a + Math.PI],
        [-6.25, RING_INNER - 15, a], [6.25, RING_INNER - 15, a + Math.PI],
      ]) {
        const pt = gatePoint(a, u, v);
        pushLamp(pt.x, 0.2, pt.z, yaw);
      }
    }
    this._pushLampFn = pushLamp;
    this.group.add(lampBatch.build({ castShadow: false, receiveShadow: false, name: 'GridLamps' }));
    this.group.add(glowBatch.build({ castShadow: false, receiveShadow: false, name: 'GridLampHeads' }));
    // Trash bins at block corners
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

  _buildBikeRacks() {
    // Low metal loops behind the parked-bike clusters (bike-shop row, park, car park, etc.)
    const p = this.palette;
    const batch = new GeometryBatch();
    const racks = [
      [-15.4, -7.08], [-13.7, -7.08], [-12.0, -7.08], [-24.5, -7.08],
      [16.2, 28.38], [18.0, 28.38], [-7.02, 15.2], [-7.02, 17.0],
      [14.0, -7.08], [15.5, -7.08],
      [-47.6, -41.06], [-45.9, -41.06],
      [-44.6, 41.06], [-42.9, 41.06],
      [49.0, 41.06], [50.7, 41.06],
      [41.4, -41.06], [43.1, -41.06],
    ];
    for (const [x, z] of racks) {
      const horizontal = Math.abs(z) < 35 ? false : true; // row along X (z≈±40) or along Z (x≈-7)
      const ax = horizontal ? 1 : 0;
      const az = horizontal ? 0 : 1;
      for (const s of [-0.34, 0.34]) {
        batch.addCylinder(0.035, 0.035, 0.82, p.metalLight, { pos: [x + ax * s, 0.2 + 0.41, z + az * s], segments: 6 });
      }
      batch.addBox(horizontal ? 0.82 : 0.07, 0.07, horizontal ? 0.07 : 0.82, p.metalLight, { pos: [x, 0.2 + 0.82, z] });
    }
    this.group.add(batch.build({ castShadow: false, receiveShadow: false, name: 'BikeRacks' }));
  }

  _buildRingFurniture() {
    const p = this.palette;
    const lampBatch = new GeometryBatch();
    const glowBatch = new GeometryBatch();
    const pushLamp = this._pushLampFn;
    // 24 promenade lamps around the outer ring sidewalk, arms reaching over the road
    const LAMPS = 36;
    for (let i = 0; i < LAMPS; i++) {
      const a = (i / LAMPS) * TAU + 0.06;
      const pt = gatePoint(a, 0, RING_OUTER + 0.75);
      pushLamp(pt.x, 0.19, pt.z, a + Math.PI / 2);
    }
    this.group.add(lampBatch.build({ castShadow: false, receiveShadow: false, name: 'RingLamps' }));
    this.group.add(glowBatch.build({ castShadow: false, receiveShadow: false, name: 'RingLampHeads' }));
    // Merge all lamp glow points into one additive Points batch (both sets share this.glowPoints)
    const tex = makeGlowTexture(128, 'rgba(255,244,205,1)', 'rgba(255,214,120,0.45)');
    const geo = new THREE.BufferGeometry().setFromPoints(this.glowPoints);
    const mat = new THREE.PointsMaterial({ map: tex, color: 0xffe3a0, size: 2.2, sizeAttenuation: true, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.lampGlowMat = mat;
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.name = 'LampGlow';
    this.group.add(pts);

    // Promenade benches (facing the road) + a low planter hedge ring
    const benchBatch = new GeometryBatch();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + 0.26;
      const pt = gatePoint(a, 0, RING_WALK_OUTER - 0.85);
      batchBench(benchBatch, p, [pt.x, 0.19, pt.z], a - Math.PI / 2, 0.9);
    }
    this.group.add(benchBatch.build({ castShadow: true, receiveShadow: true, name: 'RingBenches' }));

    // Gate gantries with "环城大道" signs
    const gantry = new GeometryBatch();
    const signGeo = new THREE.PlaneGeometry(6.6, 1.65);
    const signTex = makeRoundedSignTexture({ text: '环城大道', sub: 'RING BOULEVARD', bg: '#1d6fb8', fg: '#ffffff', border: '#ffffff', w: 512, h: 128 });
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6, transparent: true, alphaTest: 0.05 });
    const signBatch = new GeometryBatch();
    for (const { a } of RING_GATES) {
      const v = RING_INNER - 8.6;
      for (const u of [-6.0, 6.0]) {
        const base = gatePoint(a, u, v);
        gantry.addCylinder(0.13, 0.17, 5.9, p.metalDark, { pos: [base.x, 0.2 + 2.95, base.z], segments: 8 });
      }
      const mid = gatePoint(a, 0, v);
      const midBack = gatePoint(a, 0, v + 0.12);
      gantry.addBox(12.6, 0.24, 0.24, p.metalDark, { pos: [mid.x, 6.05, mid.z], rot: [0, a + Math.PI / 2, 0] });
      // Two single-sided faces so the lettering reads correctly from both the city and the ring.
      signBatch.add(signGeo, signMat, { pos: [mid.x, 5.25, mid.z], rot: [0, a - Math.PI / 2, 0] });
      signBatch.add(signGeo, signMat, { pos: [midBack.x, 5.25, midBack.z], rot: [0, a + Math.PI / 2, 0] });
    }
    this.group.add(gantry.build({ castShadow: false, receiveShadow: false, name: 'RingGantries' }));
    this.group.add(signBatch.build({ castShadow: false, receiveShadow: false, name: 'RingSigns' }));
    this._signMat = signMat;
  }

  _buildGreenBelt() {
    const p = this.palette;
    const rng = mulberry32(7171);
    const waterBatch = new GeometryBatch();
    const rimBatch = new GeometryBatch();
    const benchBatch = new GeometryBatch();
    const bushBatch = new GeometryBatch();
    this._pondSpots = [];
    this._wedgeTreeSpots = [];
    const SHIFT = RING_INNER - 110; // green belt moved outwards with the expanded ring

    for (let gi = 0; gi < RING_GATES.length; gi++) {
      const a = RING_GATES[gi].a;
      // A small pond tucked to one side of each connector, in the lawn between city and ring
      const side = gi % 2 === 0 ? 1 : -1;
      const pa = a + side * 0.36;
      const pr = 91.5 + SHIFT;
      const px = Math.cos(pa) * pr;
      const pz = -Math.sin(pa) * pr;
      this._pondSpots.push({ x: px, z: pz, px: 4.6, pz: 3.1, rot: pa * 0.7 + 0.4 });
      const pond = new THREE.CircleGeometry(1, 24);
      pond.rotateX(-Math.PI / 2);
      waterBatch.add(pond, p.water, { pos: [px, -0.022, pz], rot: [0, pa * 0.7 + 0.4, 0], scale: [4.6, 1, 3.1] });
      const rim = new THREE.RingGeometry(1, 1.2, 24, 1);
      rim.rotateX(-Math.PI / 2);
      rimBatch.add(rim, p.stone, { pos: [px, -0.03, pz], rot: [0, pa * 0.7 + 0.4, 0], scale: [4.6, 1, 3.1] });
      // Benches facing the pond
      const tan = { x: -Math.sin(pa), z: -Math.cos(pa) };
      for (const s of [-1, 1]) {
        const bx = px + tan.x * s * 5.6;
        const bz = pz + tan.z * s * 5.6;
        const yaw = Math.atan2(px - bx, pz - bz);
        batchBench(benchBatch, p, [bx, -0.03, bz], yaw, 0.95);
      }
      // Bushes around each pond
      for (let k = 0; k < 5; k++) {
        const ba = rng() * TAU;
        const bx = px + Math.cos(ba) * (5.1 + rng() * 1.2);
        const bz = pz + Math.sin(ba) * (3.8 + rng() * 1.0);
        batchBush(bushBatch, k % 2 ? p.hedge : p.hedgeLight, [bx, -0.05, bz], 0.42 + rng() * 0.28, k * 7 + gi * 13);
      }
      // Flower clusters by the connector and by the ponds
      for (const [angOff, rr0] of [[-0.26, 88], [0.24, 100], [side * 0.5, 97], [-side * 0.44, 84]]) {
        const rr = rr0 + SHIFT;
        const fa = a + angOff;
        const cx = Math.cos(fa) * rr;
        const cz = -Math.sin(fa) * rr;
        for (let i = 0; i < 5; i++) {
          this.flowerSpots.push({ x: cx + (rng() - 0.5) * 2.4, y: -0.02, z: cz + (rng() - 0.5) * 2.4, scale: 0.9 + rng() * 0.45 });
        }
      }
      // Trees in the wedge, kept clear of the connector corridor and the pond
      const cand = [
        [-0.62, 90, 5.6], [-0.5, 102, 6.4], [-0.34, 83, 5.0], [0.5, 102, 6.0], [0.62, 87, 5.4], [0.4, 81, 4.8], [-0.68, 100, 5.2],
      ];
      for (const [angOff, rr0, h] of cand) {
        const ta = a + angOff;
        const rr = rr0 + SHIFT;
        const tx = Math.cos(ta) * rr;
        const tz = -Math.sin(ta) * rr;
        if (Math.hypot(tx - px, tz - pz) < 7.4) continue;
        this._wedgeTreeSpots.push({ x: tx, z: tz, h });
      }
      // Small hedge clusters along the ring inner kerb lawn
      for (let k = 0; k < 6; k++) {
        const ha = a - 0.5 + k * 0.2;
        const hx = Math.cos(ha) * (RING_WALK_INNER - 1.1);
        const hz = -Math.sin(ha) * (RING_WALK_INNER - 1.1);
        batchBush(bushBatch, k % 2 ? p.hedge : p.hedgeLight, [hx, -0.05, hz], 0.5, k + gi * 11);
      }
    }
    this.group.add(waterBatch.build({ castShadow: false, receiveShadow: false, name: 'BeltPonds' }));
    this.group.add(rimBatch.build({ castShadow: false, receiveShadow: true, name: 'BeltPondRims' }));
    this.group.add(benchBatch.build({ castShadow: true, receiveShadow: true, name: 'BeltBenches' }));
    this.group.add(bushBatch.build({ castShadow: true, receiveShadow: true, name: 'BeltBushes' }));
  }

  _buildBarricades() {
    const p = this.palette;
    const posts = new GeometryBatch();
    const boardMat = new THREE.MeshStandardMaterial({ map: makeStripeTexture('#ff8a2a', '#fff8ea', 8), roughness: 0.65, side: THREE.DoubleSide });
    const boards = new GeometryBatch();
    const ends = [];
    // Only the 16 side-street stubs still end at barricades; the two central avenues lead to the ring.
    for (const s of [-68, -34, 34, 68]) {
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
    const rng = mulberry32(9191);
    const keys = ['tower-a', 'tower-b', 'tower-c', 'tower-d'];
    const count = 26;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + 0.1 + (rng() - 0.5) * 0.07;
      const r = RING_WALK_OUTER + 30 + rng() * 32;
      const x = Math.cos(a) * r;
      const z = -Math.sin(a) * r;
      if (x > 165 && z > -135 && z < 265) continue; // keep the east coast / harbor district clear
      const key = keys[i % keys.length];
      const w = 16 + Math.floor(rng() * 4) * 1.6;
      const d = 13 + rng() * 2.4;
      const h = 26 + rng() * 22;
      this._pushBuilding({ cacheKey: key, x, z, yaw: Math.atan2(-x, -z), width: w, height: h, depth: d, roof: 'roofSlab', tower: true, baseY: -0.02 });
    }
    // Tree ring outside the boulevard promenade
    const outer = [];
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * TAU + 0.17;
      const r = RING_WALK_OUTER + 10 + rng() * 10;
      const ox = Math.cos(a) * r;
      const oz = -Math.sin(a) * r;
      if (ox > 172 && oz > -120 && oz < 250) continue; // harbor / coast sector
      outer.push({ x: ox, z: oz, h: 5.6 + rng() * 2.6, base: -0.05 });
    }
    this._outerTreeSpots = outer;
  }

  _buildTrees() {
    const p = this.palette;
    const rng = mulberry32(4242);
    const spots = [];
    // One tree per sidewalk side of every block, slightly offset from lampposts
    for (const cx of BLOCK_CENTERS) for (const cz of BLOCK_CENTERS) {
      const o = 10.75;
      spots.push({ x: cx + o, z: cz - 4.5, h: 4.4 + rng() * 0.9, base: 0.14 }, { x: cx - o, z: cz + 4.5, h: 4.4 + rng() * 0.9, base: 0.14 });
      spots.push({ x: cx - 4.5, z: cz + o, h: 4.4 + rng() * 0.9, base: 0.14 }, { x: cx + 4.5, z: cz - o, h: 4.4 + rng() * 0.9, base: 0.14 });
    }
    // Promenade tree ring just outside the outer sidewalk
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU + 0.13;
      const r = RING_WALK_OUTER + 3.4 + (i % 2) * 0.7;
      spots.push({ x: Math.cos(a) * r, z: -Math.sin(a) * r, h: 4.8 + rng() * 1.3, base: -0.05 });
    }
    for (const s of this._wedgeTreeSpots || []) spots.push({ ...s, base: -0.045 });
    for (const s of this._outerTreeSpots || []) spots.push(s);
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
      const baseY = s.base;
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
    this._foliage.update(this.time);
    if (this.fishStatue) this.fishStatue.rotation.y = Math.sin(this.time * 0.55) * 0.5;
    this._updateSignalLogic(dt);
  }
}
