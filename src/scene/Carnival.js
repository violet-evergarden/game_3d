import * as THREE from 'three';
import { GeometryBatch, mergeStaticMeshes } from '../utils/three.js';
import { Fireworks } from './Fireworks.js';

/**
 * Pelican City Ride 4.2 — 海滨嘉年华 (beach carnival).
 *
 * A Ferris wheel, a carousel, snack stalls (4.5: plus a lucky-draw stall;
 * 4.7: plus a ring-toss stall) and festive bunting on the southern beach.
 * The carnival is purely procedural (GeometryBatch), rotates continuously,
 * glows at night, and exposes ride / stall prompts to the game. Ride state
 * (player.ride) is driven through startRide / riderPose / endRide.
 */
const TAU = Math.PI * 2;

export const CARNIVAL = {
  ferris: { x: 293.2, z: 227.2, hubY: 10.4, radius: 7.6, count: 10 },
  carousel: { x: 287.0, z: 223.8, radius: 3.55, seatR: 2.45, topY: 0.53 },
  stalls: [
    { id: 'cotton', x: 285.2, z: 236.6, color: 0xff8fb8, accent: 0xfff3df },
    { id: 'popcorn', x: 288.8, z: 236.6, color: 0xffc93c, accent: 0xff6b4a },
    // 4.5: purple + gold lucky-draw stall (footprint in outerZones.js: x 291.1–293.7, z 235.5–237.7)
    { id: 'lucky', x: 292.4, z: 236.6, color: 0x9775fa, accent: 0xffc53d },
    // 4.7: cyan + orange ring-toss stall (footprint in outerZones.js: x 294.3–296.9, z 235.5–237.7)
    { id: 'rings', x: 295.6, z: 236.6, color: 0x22d3ee, accent: 0xff8a5c },
  ],
  landmark: { x: 290.5, z: 227.0, r: 15.5 },
  prompts: [
    { id: 'ferris', kind: 'ride', label: '乘坐摩天轮', icon: 'trophy', x: 293.2, z: 231.6, r: 2.6, price: 3 },
    { id: 'carousel', kind: 'ride', label: '乘坐旋转木马', icon: 'sparkles', x: 287.0, z: 219.2, r: 2.4, price: 2 },
    { id: 'cotton', kind: 'stall', label: '买棉花糖', icon: 'heart', x: 285.2, z: 234.2, r: 2.3, price: 2 },
    { id: 'popcorn', kind: 'stall', label: '买爆米花', icon: 'star', x: 288.8, z: 234.2, r: 2.3, price: 3 },
    { id: 'lucky', kind: 'stall', label: '幸运抽奖', icon: 'sparkles', x: 292.4, z: 234.2, r: 2.3, price: 5 },
    // 4.7: ring-toss timing mini-game (Game.startRingToss; pure logic in game/RingToss.js)
    { id: 'rings', kind: 'stall', label: '幸运套圈', icon: 'sparkles', x: 295.6, z: 234.2, r: 2.3, price: 6 },
  ],
};

/**
 * 4.5 lucky-draw prize table (weighted, summed weight = 100; ¥5 per draw).
 * Each prize def:
 *   id     unique key (also the tier, ordered from common → rare)
 *   name   display name used in the HUD toast and world floater
 *   weight relative chance (positive integer; rollLuckyPrize normalises by the total)
 *   coins  coins paid back via economy.addCoins(prize.coins)
 *   xp     XP granted via game.addXp(prize.xp, 'carnival')
 *   color  confetti / ring accent (sRGB hex)
 */
export const LUCKY_PRIZES = Object.freeze([
  Object.freeze({ id: 'tiny', name: '再来一瓶汽水', weight: 30, coins: 1, xp: 2, color: 0x8be9ff }),
  Object.freeze({ id: 'small', name: '小奖 ¥3', weight: 28, coins: 3, xp: 3, color: 0x7dffb2 }),
  Object.freeze({ id: 'mid', name: '中奖 ¥6', weight: 22, coins: 6, xp: 5, color: 0xffd447 }),
  Object.freeze({ id: 'big', name: '大奖 ¥12', weight: 12, coins: 12, xp: 8, color: 0xff9f5a }),
  Object.freeze({ id: 'jackpot', name: '幸运大奖 ¥25', weight: 7, coins: 25, xp: 12, color: 0xff6ad5 }),
  Object.freeze({ id: 'grand', name: '嘉年华头奖 ¥66', weight: 1, coins: 66, xp: 30, color: 0xb28cff }),
]);

/** Sum of LUCKY_PRIZES weights (100); exported for tests/balance checks. */
export const LUCKY_WEIGHT_TOTAL = LUCKY_PRIZES.reduce((sum, p) => sum + p.weight, 0);

/**
 * Pure weighted draw from LUCKY_PRIZES. Draws exactly one random sample
 * (clamped to [0, 1)) and walks the table in order:
 *   rand() = 0 → first prize, rand() → 1 → last prize.
 * Deterministic for a seeded rand.
 */
export function rollLuckyPrize(rand = Math.random) {
  const raw = typeof rand === 'function' ? rand() : Math.random();
  const r = Number.isFinite(raw) ? Math.min(0.999999999, Math.max(0, raw)) : 0;
  const target = r * LUCKY_WEIGHT_TOTAL;
  let acc = 0;
  for (const prize of LUCKY_PRIZES) {
    acc += prize.weight;
    if (target < acc) return prize;
  }
  return LUCKY_PRIZES[LUCKY_PRIZES.length - 1];
}

/* ------------------------- 4.9 ring-toss 3D flight ------------------------- */

export const RING_FLIGHT = Object.freeze({
  DURATION: 0.45,        // flight time (seconds)
  SETTLE_DURATION: 0.45, // landing bounce / settle time (seconds)
  ARC_HEIGHT: 1.6,       // extra parabola height above the straight line (metres)
  MAX_RINGS: 3,          // pooled flying rings
  PEG_XS: Object.freeze([295.05, 295.6, 296.15]),
  PEG_Y: 1.45,           // local height on a peg (carnival group is offset +0.12 y)
  STALL_Z: 236.08,       // z of the ring-toss pegs
  MISS_Z: 234.9,         // landing z in front of the stall on a miss
  LAND_Y: 0.22,          // local ground height for a miss
});

const fin = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

/**
 * Pure parabola pose for normalized `t` (clamped 0..1).
 * from / to: { x, y, z }; arcHeight: extra height at mid-flight.
 * Returns { x, y, z, done } (done = t >= 1). Invalid numbers are sanitised.
 */
export function ringFlightPose(t, from, to, arcHeight = RING_FLIGHT.ARC_HEIGHT) {
  const tt = Math.max(0, Math.min(1, fin(Number(t), 0)));
  const f = from && typeof from === 'object' ? from : {};
  const g = to && typeof to === 'object' ? to : {};
  const fx = fin(f.x), fy = fin(f.y), fz = fin(f.z);
  const tx = fin(g.x), ty = fin(g.y), tz = fin(g.z);
  const arc = Number.isFinite(Number(arcHeight)) ? Number(arcHeight) : RING_FLIGHT.ARC_HEIGHT;
  const lift = Math.sin(tt * Math.PI) * arc;
  return {
    x: fx + (tx - fx) * tt,
    y: fy + (ty - fy) * tt + lift,
    z: fz + (tz - fz) * tt,
    done: tt >= 1,
  };
}

/**
 * Pure landing target for one ring result.
 * A landed ring (result.landed === true or tier >= 1) rests on one of the three
 * pegs; a miss drops in front of the stall. Invalid inputs fall back safely.
 */
export function ringFlightTarget(result, index = 0) {
  const idxN = Number(index);
  const idx = Number.isFinite(idxN) ? Math.max(0, Math.floor(idxN)) : 0;
  const landed = Boolean(result && typeof result === 'object' && (result.landed === true || (Number.isFinite(Number(result.tier)) && Number(result.tier) >= 1)));
  if (landed) {
    return { x: RING_FLIGHT.PEG_XS[idx % 3], y: RING_FLIGHT.PEG_Y, z: RING_FLIGHT.STALL_Z, landed: true };
  }
  return { x: Math.round((295.6 + ((idx % 3) - 1) * 0.45) * 100) / 100, y: RING_FLIGHT.LAND_Y, z: RING_FLIGHT.MISS_Z, landed: false };
}

export class Carnival {
  constructor(game) {
    this.game = game;
    this.scene = game.sm.scene;
    this.palette = game.palette;
    this.wheelAngle = 0.35;
    this.wheelSpeed = 0.24; // rad/s → one revolution ≈ 26 s
    this.carouselAngle = 0;
    this.gondolaCount = CARNIVAL.ferris.count;
    this.rider = null; // { id, t, dur, gondola, exit }
    this.ringFx = [];
    this._ringPool = [];
    this._build();
    this._buildRingFx();
    // 4.4: pooled night fireworks show (driven from update below; no Game.js wiring needed).
    this.fireworks = new Fireworks(this.game, { scene: this.scene });
  }

  /* ------------------------------------------------------------------ */
  /* Build                                                                */
  /* ------------------------------------------------------------------ */

  _build() {
    const p = this.palette || {};
    const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...extra });
    const cream = std(0xfff3df);
    const red = std(0xff5a5f);
    const coral = std(0xff7a59);
    const teal = std(0x2ec4b6);
    const yellow = std(0xffd447);
    const pink = std(0xff8fb8);
    const blue = std(0x4dabf7);
    const purple = std(0x9775fa);
    const navy = std(0x2b3a67);
    const wood = p.wood || std(0xc58a54);
    const frame = p.metalDark || std(0x343c4b, { roughness: 0.55, metalness: 0.35 });
    const metal = p.metalLight || std(0xcbd5e1, { roughness: 0.4, metalness: 0.6 });
    const gold = p.gold || std(0xffc53d, { roughness: 0.3, metalness: 0.7, emissive: 0x6b3a00, emissiveIntensity: 0.25 });
    const stone = std(0xd8d2c4, { roughness: 0.9 });
    const lampWarm = std(0xffe08a, { emissive: 0xffb347, emissiveIntensity: 0.15, roughness: 0.4 });
    const lampPink = std(0xffb3de, { emissive: 0xff4fa3, emissiveIntensity: 0.15, roughness: 0.4 });
    const lampCyan = std(0x9be9ff, { emissive: 0x35c7ff, emissiveIntensity: 0.15, roughness: 0.4 });
    this.lampMats = [lampWarm, lampPink, lampCyan];
    const lamps = this.lampMats;

    this.group = new THREE.Group();
    this.group.name = 'BeachCarnival';
    this.group.position.y = 0.12; // beach sand height
    this.scene.add(this.group);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);

    /* ------------------------------ Ferris wheel ------------------------------ */
    const f = CARNIVAL.ferris;
    const R = f.radius;
    const N = f.count;
    const staticB = new GeometryBatch();

    // A-frame supports on both sides of the axle (axle runs along X)
    for (const sx of [-2.9, 2.9]) {
      const fx = f.x + sx;
      for (const sz of [-4.2, 4.2]) {
        const foot = V(fx, 0.2, f.z + sz);
        const top = V(fx, f.hubY, f.z);
        staticB.addBeam(foot, top, 0.22, frame);
        staticB.addBox(1.15, 0.5, 1.15, stone, { pos: [fx, 0.25, f.z + sz] });
      }
      for (const y of [2.6, 5.6]) {
        const zHalf = 4.2 * (1 - y / f.hubY);
        staticB.addBeam(V(fx, y, f.z - zHalf), V(fx, y, f.z + zHalf), 0.12, frame);
      }
      staticB.addBeam(V(fx, 0.5, f.z - 4.2), V(fx, 0.5, f.z + 4.2), 0.14, frame);
    }
    // cross tie beams between the two frames
    for (const sz of [-4.2, 4.2]) {
      staticB.addBeam(V(f.x - 2.9, 0.55, f.z + sz), V(f.x + 2.9, 0.55, f.z + sz), 0.12, frame);
    }
    // boarding platform under the wheel + steps
    staticB.addBox(3.6, 0.1, 3.0, wood, { pos: [f.x, 0.05, f.z + 4.9] });
    staticB.addBox(3.6, 0.08, 0.6, wood, { pos: [f.x, 0.04, f.z + 6.55] });
    for (const sx of [-1.7, 1.7]) staticB.addBox(0.12, 0.7, 0.12, frame, { pos: [f.x + sx, 0.6, f.z + 6.3] });
    staticB.addBox(3.6, 0.08, 0.08, yellow, { pos: [f.x, 0.95, f.z + 6.3] });

    // ticket booth beside the wheel
    const bx = f.x - 4.6;
    const bz = f.z + 4.8;
    staticB.addBox(2.0, 1.4, 1.5, cream, { pos: [bx, 0.78, bz] });
    staticB.addBox(2.0, 0.7, 1.5, red, { pos: [bx, 1.95, bz] });
    staticB.add(new THREE.ConeGeometry(1.75, 0.85, 4), red, { pos: [bx, 2.72, bz], rot: [0, Math.PI / 4, 0] });
    staticB.addBox(1.1, 0.62, 0.08, navy, { pos: [bx, 1.0, bz - 0.77] });
    staticB.addBox(2.15, 0.1, 1.65, yellow, { pos: [bx, 2.3, bz] });
    for (let i = -1; i <= 1; i++) staticB.addSphere(0.12, lamps[(i + 2) % 3], { pos: [bx + i * 0.62, 2.5, bz - 0.86], segments: 8 });
    this.group.add(staticB.build({ castShadow: true, receiveShadow: true, name: 'FerrisFrame' }));

    // rotating wheel (built around the hub, in the YZ plane)
    const wb = new GeometryBatch();
    wb.add(new THREE.TorusGeometry(R, 0.16, 8, 48), cream, { rot: [0, Math.PI / 2, 0] });
    wb.add(new THREE.TorusGeometry(R * 0.68, 0.09, 6, 36), red, { rot: [0, Math.PI / 2, 0] });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      wb.addBeam(V(0, 0, 0), V(0, Math.cos(a) * R, Math.sin(a) * R), 0.07, metal);
    }
    // hub drum along X
    wb.addCylinder(0.55, 0.55, 6.4, frame, { pos: [0, 0, 0], rot: [0, 0, Math.PI / 2], segments: 12 });
    for (const sx of [-3.3, 3.3]) wb.addSphere(0.55, gold, { pos: [sx, 0, 0], segments: 10 });
    // rim bulbs (three colours alternating, both sides of the wheel)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      wb.addSphere(0.17, lamps[i % 3], { pos: [i % 2 ? 0.28 : -0.28, Math.cos(a) * (R + 0.02), Math.sin(a) * (R + 0.02)], segments: 8 });
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.26;
      wb.addSphere(0.13, lamps[(i + 1) % 3], { pos: [i % 2 ? 0.2 : -0.2, Math.cos(a) * R * 0.68, Math.sin(a) * R * 0.68], segments: 8 });
    }
    this.wheelGroup = wb.build({ castShadow: true, receiveShadow: false, name: 'FerrisWheel' });
    this.wheelGroup.position.set(f.x, f.hubY, f.z);
    this.group.add(this.wheelGroup);

    // gondolas (open-air cabins hanging upright from the rim) share one geometry per material
    // bucket and are drawn as InstancedMeshes: 10 cabins × 4 materials (40 meshes) → 8 draw calls.
    const gColors = [red, yellow, teal, pink, blue];
    const gf = new GeometryBatch();
    const gw = new GeometryBatch();
    const gc = new GeometryBatch();
    const gcols = gColors.map(() => new GeometryBatch());
    gf.addBeam(V(0, 0, 0), V(0, -1.05, 0), 0.06, frame);
    for (const [cx, cz] of [[-0.68, -0.58], [-0.68, 0.58], [0.68, -0.58], [0.68, 0.58]]) {
      gf.addBox(0.08, 1.15, 0.08, frame, { pos: [cx, -1.8, cz] });
    }
    gw.addBox(1.5, 0.1, 1.3, wood, { pos: [0, -2.4, 0] });
    gw.addBox(0.34, 0.08, 1.14, wood, { pos: [0.46, -1.98, 0] });
    gc.addBox(0.08, 0.34, 1.3, cream, { pos: [-0.71, -2.2, 0] });
    gColors.forEach((col, ci) => {
      const gb = gcols[ci];
      gb.addBox(1.5, 0.1, 1.3, col, { pos: [0, -1.12, 0] });
      gb.add(new THREE.ConeGeometry(1.05, 0.42, 4), col, { pos: [0, -0.86, 0], rot: [0, Math.PI / 4, 0] });
      gb.addBox(1.5, 0.34, 0.08, col, { pos: [0, -2.2, 0.61] });
      gb.addBox(1.5, 0.34, 0.08, col, { pos: [0, -2.2, -0.61] });
      gb.addBox(0.08, 0.9, 1.3, col, { pos: [0.71, -1.88, 0] });
      gb.addBox(0.08, 0.42, 1.14, col, { pos: [0.64, -1.7, 0] });
    });
    const batchGeo = (b) => b.build({ castShadow: false, receiveShadow: false, name: 'gondolaPart' }).children[0].geometry;
    this._gondolaMeshes = [];
    this._gondolaCount = N;
    this._gondolaM = Array.from({ length: N }, () => new THREE.Matrix4());
    this._gondolaP = new THREE.Vector3();
    this._gondolaQ = new THREE.Quaternion();
    this._gondolaE = new THREE.Euler();
    this._gondolaS = new THREE.Vector3(1, 1, 1);
    const mkGondolaInstances = (geo, mat, slots) => {
      const im = new THREE.InstancedMesh(geo, mat, slots.length);
      im.name = 'Gondolas';
      im.castShadow = true;
      im.receiveShadow = false;
      im.frustumCulled = false; // cabins circle a 15 m wheel — skip stale bounding-sphere culling
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(im);
      this._gondolaMeshes.push({ mesh: im, slots });
    };
    const allSlots = Array.from({ length: N }, (_, k) => k);
    mkGondolaInstances(batchGeo(gf), frame, allSlots);
    mkGondolaInstances(batchGeo(gw), wood, allSlots);
    mkGondolaInstances(batchGeo(gc), cream, allSlots);
    for (let ci = 0; ci < gColors.length; ci++) {
      const slots = [];
      for (let k = ci; k < N; k += gColors.length) slots.push(k);
      mkGondolaInstances(batchGeo(gcols[ci]), gColors[ci], slots);
    }

    /* ------------------------------- Carousel ------------------------------- */
    const c = CARNIVAL.carousel;
    const cb = new GeometryBatch();
    cb.addCylinder(3.55, 3.65, 0.28, navy, { pos: [c.x, 0.14, c.z], segments: 24 });
    cb.add(new THREE.TorusGeometry(3.5, 0.09, 6, 32), gold, { pos: [c.x, 0.3, c.z], rot: [Math.PI / 2, 0, 0] });
    this.group.add(cb.build({ castShadow: true, receiveShadow: true, name: 'CarouselBase' }));

    const rot = new GeometryBatch();
    rot.addCylinder(3.22, 3.22, 0.22, cream, { pos: [0, 0.4, 0], segments: 24 });
    rot.add(new THREE.TorusGeometry(3.18, 0.08, 6, 32), red, { pos: [0, 0.52, 0], rot: [Math.PI / 2, 0, 0] });
    rot.addCylinder(0.22, 0.26, 3.5, gold, { pos: [0, 2.3, 0], segments: 10 });
    // canopy: red cone + cream ribs + yellow scalloped rim
    rot.add(new THREE.ConeGeometry(3.5, 1.2, 16), red, { pos: [0, 4.3, 0] });
    rot.addCylinder(3.5, 3.5, 0.3, yellow, { pos: [0, 3.68, 0], segments: 16, open: true });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      rot.addBeam(V(0, 4.86, 0), V(Math.sin(a) * 3.45, 3.76, Math.cos(a) * 3.45), 0.06, cream);
    }
    rot.addSphere(0.24, gold, { pos: [0, 5.0, 0], segments: 10 });
    rot.addBox(0.5, 0.3, 0.04, yellow, { pos: [0.28, 5.25, 0] });
    // canopy bulbs
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      rot.addSphere(0.13, lamps[i % 3], { pos: [Math.sin(a) * 3.52, 3.64, Math.cos(a) * 3.52], segments: 8 });
    }
    // six carousel horses on brass poles
    const horseCols = [pink, cream, teal, yellow, purple, coral];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const r = 2.35;
      const hx = Math.sin(a) * r;
      const hz = Math.cos(a) * r;
      const yaw = a + Math.PI / 2;
      const hc = horseCols[i % horseCols.length];
      rot.addCylinder(0.05, 0.05, 3.2, gold, { pos: [hx, 2.05, hz], segments: 8 });
      const off = (lx, lz) => [hx + lx * Math.cos(yaw) + lz * Math.sin(yaw), hz - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
      let [x1, z1] = off(0, 0);
      rot.addBox(0.42, 0.46, 0.95, hc, { pos: [x1, 1.52, z1], rot: [0, yaw, 0] });
      [x1, z1] = off(0, 0.5);
      rot.addBox(0.26, 0.5, 0.28, hc, { pos: [x1, 1.86, z1], rot: [0.35, yaw, 0] });
      [x1, z1] = off(0, 0.72);
      rot.addBox(0.24, 0.26, 0.42, hc, { pos: [x1, 2.06, z1], rot: [0, yaw, 0] });
      [x1, z1] = off(0, -0.52);
      rot.addBox(0.1, 0.36, 0.14, cream, { pos: [x1, 1.46, z1], rot: [-0.5, yaw, 0] });
      for (const [lx, lz] of [[-0.14, 0.3], [0.14, 0.3], [-0.14, -0.32], [0.14, -0.32]]) {
        [x1, z1] = off(lx, lz);
        rot.addBox(0.1, 0.62, 0.1, hc, { pos: [x1, 1.02, z1], rot: [0, yaw, 0] });
      }
      // saddle
      [x1, z1] = off(0, -0.04);
      rot.addBox(0.46, 0.08, 0.5, gold, { pos: [x1, 1.77, z1], rot: [0, yaw, 0] });
    }
    this.carouselRot = rot.build({ castShadow: true, receiveShadow: true, name: 'CarouselRotor' });
    this.carouselRot.position.set(c.x, 0, c.z);
    this.group.add(this.carouselRot);

    /* --------------------------------- Stalls -------------------------------- */
    const sb = new GeometryBatch();
    for (const st of CARNIVAL.stalls) {
      const col = std(st.color);
      const acc = std(st.accent);
      const x = st.x;
      const z = st.z;
      // back wall + counter + top
      sb.addBox(2.6, 2.15, 0.14, col, { pos: [x, 1.3, z + 0.78] });
      sb.addBox(2.6, 1.02, 0.68, cream, { pos: [x, 0.7, z - 0.52] });
      sb.addBox(2.72, 0.08, 0.8, wood, { pos: [x, 1.25, z - 0.52] });
      // corner posts
      for (const [ox, oz] of [[-1.25, -0.88], [1.25, -0.88], [-1.25, 0.82], [1.25, 0.82]]) {
        sb.addBox(0.1, 2.35, 0.1, frame, { pos: [x + ox, 1.3, z + oz] });
      }
      // striped awning tilted down toward the front (-z)
      const strips = 6;
      const sw = 2.86 / strips;
      for (let i = 0; i < strips; i++) {
        sb.addBox(sw, 0.08, 2.0, i % 2 ? acc : col, { pos: [x - 1.43 + sw * (i + 0.5), 2.72, z - 0.06], rot: [-0.24, 0, 0] });
      }
      // scalloped valance
      for (let i = 0; i < strips; i++) {
        sb.addBox(sw * 0.86, 0.24, 0.06, i % 2 ? col : acc, { pos: [x - 1.43 + sw * (i + 0.5), 2.4, z - 1.04] });
      }
      // sign board + bulbs
      sb.addBox(1.5, 0.46, 0.1, col, { pos: [x, 3.16, z - 0.9] });
      sb.addBox(1.56, 0.06, 0.12, yellow, { pos: [x, 3.42, z - 0.9] });
      for (let i = -2; i <= 2; i++) sb.addSphere(0.12, lamps[(i + 4) % 3], { pos: [x + i * 0.5, 2.52, z - 1.02], segments: 8 });
      // counter props (cotton candy / popcorn / 4.5 lucky-draw prize wheel + gifts)
      if (st.id === 'cotton') {
        for (let i = -1; i <= 1; i++) {
          sb.addCylinder(0.03, 0.03, 0.5, cream, { pos: [x + i * 0.55, 1.52, z - 0.52], segments: 6 });
          sb.addSphere(0.2, pink, { pos: [x + i * 0.55, 1.84, z - 0.52], segments: 10, scale: [1, 1.15, 1] });
        }
      } else if (st.id === 'rings') {
        // 4.7 ring-toss stall: wooden tray with 3 stacked-cylinder pegs + loose coloured rings
        sb.addBox(1.7, 0.12, 0.46, wood, { pos: [x, 1.35, z - 0.52] });
        for (let i = 0; i < 3; i++) {
          const px = x - 0.55 + i * 0.55;
          const pc = i === 1 ? acc : col; // cyan / orange / cyan pegs
          sb.addCylinder(0.13, 0.16, 0.12, pc, { pos: [px, 1.47, z - 0.52], segments: 12 });
          sb.addCylinder(0.08, 0.11, 0.16, cream, { pos: [px, 1.61, z - 0.52], segments: 10 });
          sb.addCylinder(0.06, 0.07, 0.14, pc, { pos: [px, 1.76, z - 0.52], segments: 10 });
          sb.addSphere(0.085, i === 1 ? yellow : acc, { pos: [px, 1.87, z - 0.52], segments: 8 });
        }
        // a scored ring resting around the left peg
        sb.add(new THREE.TorusGeometry(0.17, 0.04, 6, 14), acc, { pos: [x - 0.55, 1.45, z - 0.52], rot: [Math.PI / 2, 0, 0] });
        // spare rings standing upright on the counter, either side of the tray
        sb.add(new THREE.TorusGeometry(0.15, 0.04, 6, 14), pink, { pos: [x - 1.08, 1.48, z - 0.5], rot: [0, -0.28, 0] });
        sb.add(new THREE.TorusGeometry(0.15, 0.04, 6, 14), yellow, { pos: [x + 1.08, 1.48, z - 0.5], rot: [0, 0.28, 0] });
      } else if (st.id === 'lucky') {
        // prize wheel on a gold post: purple rim, cream face, alternating slices, gold hub & pointer
        sb.addCylinder(0.05, 0.07, 0.42, gold, { pos: [x, 1.48, z - 0.52], segments: 8 });
        sb.addCylinder(0.42, 0.42, 0.1, purple, { pos: [x, 2.0, z - 0.52], rot: [Math.PI / 2, 0, 0], segments: 16 });
        sb.addCylinder(0.33, 0.33, 0.06, cream, { pos: [x, 2.0, z - 0.58], rot: [Math.PI / 2, 0, 0], segments: 16 });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          sb.addBox(0.09, 0.26, 0.02, i % 2 ? pink : yellow, {
            pos: [x + Math.cos(a) * 0.17, 2.0 + Math.sin(a) * 0.17, z - 0.63],
            rot: [0, 0, a - Math.PI / 2],
          });
        }
        sb.addSphere(0.1, gold, { pos: [x, 2.0, z - 0.66], segments: 8 });
        sb.add(new THREE.ConeGeometry(0.1, 0.22, 4), gold, { pos: [x, 2.53, z - 0.63], rot: [0, Math.PI / 4, Math.PI] });
        // wrapped gift boxes with gold ribbons
        for (const [ox, col] of [[-0.82, red], [0.82, teal]]) {
          sb.addBox(0.34, 0.3, 0.3, col, { pos: [x + ox, 1.44, z - 0.52] });
          sb.addBox(0.36, 0.04, 0.32, gold, { pos: [x + ox, 1.59, z - 0.52] });
          sb.addBox(0.07, 0.31, 0.04, gold, { pos: [x + ox, 1.44, z - 0.68] });
          sb.addSphere(0.07, gold, { pos: [x + ox, 1.66, z - 0.52], segments: 6 });
        }
        // string of gold bulbs along the counter edge
        for (let i = -2; i <= 2; i++) sb.addSphere(0.075, gold, { pos: [x + i * 0.5, 1.32, z - 0.9], segments: 6 });
      } else {
        sb.addBox(0.8, 0.55, 0.5, red, { pos: [x, 1.56, z - 0.52] });
        sb.addBox(0.68, 0.34, 0.56, cream, { pos: [x, 1.8, z - 0.52] });
        for (let i = 0; i < 5; i++) sb.addSphere(0.09, yellow, { pos: [x - 0.22 + (i % 3) * 0.22, 2.0 + (i % 2) * 0.05, z - 0.52 + (i > 2 ? 0.12 : 0)], segments: 6 });
      }
      // crates beside the counter
      sb.addBox(0.55, 0.55, 0.55, wood, { pos: [x + 1.55, 0.4, z - 0.4] });
      sb.addBox(0.42, 0.42, 0.42, wood, { pos: [x + 1.55, 0.88, z - 0.4], rot: [0, 0.4, 0] });
    }
    this.group.add(sb.build({ castShadow: true, receiveShadow: true, name: 'CarnivalStalls' }));

    /* --------------------------- Bunting & boundary poles --------------------------- */
    const bb = new GeometryBatch();
    const flagCols = [red, yellow, teal, pink, blue, purple, coral];
    const rows = [
      { z: 218.0, x0: 284.2, x1: 296.8 },
      { z: 238.4, x0: 284.2, x1: 296.8 },
    ];
    for (const row of rows) {
      for (const px of [row.x0, row.x1]) {
        bb.addCylinder(0.07, 0.09, 4.7, frame, { pos: [px, 2.35, row.z], segments: 6 });
        bb.addSphere(0.13, gold, { pos: [px, 4.75, row.z], segments: 8 });
      }
      const n = 13;
      const prev = V(row.x0, 4.55, row.z);
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const x = row.x0 + (row.x1 - row.x0) * t;
        const y = 4.55 - Math.sin(Math.PI * t) * 0.42;
        const p = V(x, y, row.z);
        bb.addBeam(prev, p, 0.022, frame);
        prev.copy(p);
        if (i < n) {
          const fc = flagCols[(i + (row.z > 230 ? 3 : 0)) % flagCols.length];
          bb.add(new THREE.ConeGeometry(0.17, 0.36, 3), fc, { pos: [x, y - 0.2, row.z], rot: [Math.PI, 0, 0] });
        }
      }
    }
    this.group.add(bb.build({ castShadow: false, receiveShadow: false, name: 'CarnivalBunting' }));

    // slanted side pennants on the ferris legs for a bit of extra colour
    const fb = new GeometryBatch();
    for (const sz of [1.2, 2.4, 3.4]) {
      fb.addBox(0.05, 0.36, 0.7, flagCols[Math.floor(sz) % flagCols.length], { pos: [f.x - 3.02, 2.4 + sz * 0.5, f.z - 4.4 + sz * 0.9] });
    }
    this.group.add(fb.build({ castShadow: false, receiveShadow: false, name: 'CarnivalFlags' }));

    // 4.3: collapse all static carnival props into one mesh per material (wheel & carousel stay animated,
    // gondolas are InstancedMeshes so they are skipped automatically).
    mergeStaticMeshes(this.group, { exclude: new Set([this.wheelGroup, this.carouselRot]), name: 'CarnivalStatic' });

    this._updateGondolas(0);
  }

  /* ------------------------------------------------------------------ */
  /* Runtime                                                              */
  /* ------------------------------------------------------------------ */

  /** 4.9: build the pooled flying ring meshes (hidden until a ring toss is thrown). */
  _buildRingFx() {
    const colors = [0x22d3ee, 0xffd447, 0xff8a5c];
    const geo = new THREE.TorusGeometry(0.17, 0.035, 8, 18);
    for (let i = 0; i < RING_FLIGHT.MAX_RINGS; i++) {
      const col = colors[i % colors.length];
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.15, emissive: col, emissiveIntensity: 0.35 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `RingFx_${i}`;
      mesh.rotation.x = Math.PI / 2;
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.flying = false;
      this.group.add(mesh);
      this._ringPool.push(mesh);
    }
  }

  /**
   * 4.9: launch a visible ring from (fromX, fromY, fromZ) world coordinates toward
   * the ring-toss pegs. `result` is a RingToss evaluateRing result ({ landed, tier, id }),
   * `index` the 0-based throw index of the round. Returns true when a pooled ring was
   * launched. Safe when called before the pool exists / with invalid coordinates.
   */
  throwRingFx({ fromX, fromZ, fromY = 1.1, result = null, index = 0 } = {}) {
    const pool = this._ringPool;
    if (!pool || !pool.length) return false;
    const fx = Number.isFinite(fromX) ? fromX : 295.6;
    const fz = Number.isFinite(fromZ) ? fromZ : 234.2;
    const fyWorld = Number.isFinite(fromY) ? fromY : 1.1;
    const fy = fyWorld - (this.group?.position?.y || 0);
    const idx = Number.isFinite(Number(index)) ? Math.max(0, Math.floor(Number(index))) : 0;
    let mesh = null;
    const preferred = pool[idx % pool.length];
    if (preferred && !preferred.userData.flying) mesh = preferred;
    if (!mesh) mesh = pool.find((m) => !m.userData.flying) || null;
    if (!mesh) {
      let oldest = null;
      for (const fl of this.ringFx) if (!oldest || fl.t < oldest.t) oldest = fl;
      if (oldest) {
        mesh = oldest.mesh;
        const oi = this.ringFx.indexOf(oldest);
        if (oi >= 0) this.ringFx.splice(oi, 1);
      } else {
        mesh = pool[0];
      }
    }
    const to = ringFlightTarget(result, idx);
    const from = { x: fx, y: fy, z: fz };
    const landed = to.landed;
    const tier = result && Number.isFinite(Number(result.tier)) ? Number(result.tier) : (landed ? 1 : 0);
    mesh.userData.flying = true;
    mesh.visible = true;
    mesh.position.set(from.x, from.y, from.z);
    mesh.rotation.set(Math.PI / 2, 0, 0);
    if (mesh.material) mesh.material.emissiveIntensity = 0.35;
    this.ringFx.push({
      mesh, from, to, landed, tier,
      t: 0, settle: 0,
      spin: (idx % 2 ? -1 : 1) * (6 + idx * 1.5),
      baseEmissive: 0.35,
    });
    while (this.ringFx.length > RING_FLIGHT.MAX_RINGS) {
      const old = this.ringFx.shift();
      if (old?.mesh) {
        old.mesh.visible = false;
        old.mesh.userData.flying = false;
        if (old.mesh.material) old.mesh.material.emissiveIntensity = 0.35;
      }
    }
    return true;
  }

  /** 4.9: advance all flying rings (called from update each frame). */
  _updateRingFx(dt) {
    const list = this.ringFx;
    if (!list || !list.length) return;
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const fl = list[i];
      const mesh = fl.mesh;
      if (!mesh) { list.splice(i, 1); continue; }
      if (fl.t < 1) {
        fl.t = Math.min(1, fl.t + step / RING_FLIGHT.DURATION);
        const pose = ringFlightPose(fl.t, fl.from, fl.to, RING_FLIGHT.ARC_HEIGHT);
        mesh.position.set(pose.x, pose.y, pose.z);
        mesh.rotation.x = Math.PI / 2;
        mesh.rotation.z = Math.sin(fl.t * Math.PI) * 0.22 * (fl.spin >= 0 ? 1 : -1);
        mesh.rotation.y += step * fl.spin;
        if (fl.t >= 1) {
          fl.settle = 0;
          if (mesh.material) {
            const peak = fl.tier >= 3 ? 2.2 : fl.tier >= 2 ? 1.7 : fl.tier >= 1 ? 1.1 : 0.35;
            mesh.material.emissiveIntensity = fl.landed ? peak : 0.35;
          }
          if (fl.landed && fl.tier >= 3 && this.game?.effects?.ring) {
            const wpos = new THREE.Vector3(mesh.position.x, mesh.position.y + (this.group?.position?.y || 0), mesh.position.z);
            this.game.effects.ring(wpos, [0xffd447, 0x22d3ee, 0xffffff], 1.6, 10);
          }
        }
        continue;
      }
      fl.settle += step;
      const k = Math.min(1, fl.settle / Math.max(0.001, RING_FLIGHT.SETTLE_DURATION));
      if (fl.landed) {
        const bounce = Math.abs(Math.sin(fl.settle * 11)) * 0.09 * Math.max(0, 1 - fl.settle / 0.35);
        mesh.position.set(fl.to.x, fl.to.y + bounce, fl.to.z);
        mesh.rotation.x = Math.PI / 2;
        mesh.rotation.z *= Math.exp(-6 * step);
        mesh.rotation.y += step * fl.spin * 0.35;
      } else {
        const roll = (1 - Math.exp(-5 * fl.settle)) * 0.35 * (fl.spin >= 0 ? 1 : -1);
        mesh.position.set(fl.to.x + roll, fl.to.y, fl.to.z);
        mesh.rotation.x = Math.PI / 2;
        mesh.rotation.z = 0.14 * Math.sin(fl.settle * 14) * (1 - k);
        mesh.rotation.y += step * fl.spin * 0.5;
      }
      if (mesh.material) {
        const base = fl.baseEmissive ?? 0.35;
        const peak = fl.tier >= 3 ? 2.2 : fl.tier >= 2 ? 1.7 : fl.tier >= 1 ? 1.1 : 0.35;
        mesh.material.emissiveIntensity = fl.landed ? base + (peak - base) * (1 - k) * (1 - k) : base;
      }
      if (k >= 1) {
        mesh.visible = false;
        mesh.userData.flying = false;
        if (mesh.material) mesh.material.emissiveIntensity = 0.35;
        list.splice(i, 1);
      }
    }
  }

  /** 4.9: hide & recycle every flying ring immediately (menu / restart / interior). */
  clearRingFx() {
    if (this.ringFx && this.ringFx.length) {
      for (const fl of this.ringFx) {
        if (!fl.mesh) continue;
        fl.mesh.visible = false;
        fl.mesh.userData.flying = false;
        if (fl.mesh.material) fl.mesh.material.emissiveIntensity = 0.35;
      }
      this.ringFx.length = 0;
    }
    if (this._ringPool) {
      for (const m of this._ringPool) {
        m.visible = false;
        m.userData.flying = false;
        if (m.material) m.material.emissiveIntensity = 0.35;
      }
    }
  }

  update(dt, time, night = 0) {
    this.wheelAngle = (this.wheelAngle + dt * this.wheelSpeed) % TAU;
    this.wheelGroup.rotation.x = this.wheelAngle;
    this._updateGondolas(time);
    const ridingCarousel = Boolean(this.game.player?.ride && this.game.player.ride.id === 'carousel');
    this.carouselAngle = (this.carouselAngle + dt * 0.38 * (ridingCarousel ? 1.7 : 1)) % TAU;
    this.carouselRot.rotation.y = this.carouselAngle;
    const base = 0.12 + night * (2.1 + 0.4 * Math.sin(time * 3.1));
    for (let i = 0; i < this.lampMats.length; i++) {
      this.lampMats[i].emissiveIntensity = base * (0.88 + 0.12 * Math.sin(time * 2.3 + i * 2.1));
    }
    this.fireworks?.update(dt, time, night);
    this._updateRingFx(dt);
  }

  _updateGondolas(time) {
    const f = CARNIVAL.ferris;
    const n = this._gondolaCount || CARNIVAL.ferris.count;
    if (!this._gondolaMeshes) return;
    const step = TAU / n;
    for (let i = 0; i < n; i++) {
      const th = this.wheelAngle + i * step;
      this._gondolaP.set(f.x, f.hubY + Math.cos(th) * f.radius, f.z + Math.sin(th) * f.radius);
      this._gondolaE.set(0, 0, Math.sin((time || 0) * 1.5 + i) * 0.035); // gentle sway
      this._gondolaQ.setFromEuler(this._gondolaE);
      this._gondolaM[i].compose(this._gondolaP, this._gondolaQ, this._gondolaS);
    }
    for (const { mesh, slots } of this._gondolaMeshes) {
      for (let si = 0; si < slots.length; si++) mesh.setMatrixAt(si, this._gondolaM[slots[si]]);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  _nearestBottomGondola() {
    const n = this._gondolaCount || CARNIVAL.ferris.count;
    const step = TAU / n;
    let bestK = 0;
    let bestD = Infinity;
    for (let k = 0; k < n; k++) {
      const th = this.wheelAngle + k * step;
      const d = Math.abs(Math.atan2(Math.sin(th - Math.PI), Math.cos(th - Math.PI)));
      if (d < bestD) { bestD = d; bestK = k; }
    }
    return bestK;
  }

  /** Nearest ride / stall prompt for the on-foot interaction scan. */
  findPrompt(px, pz) {
    let best = null;
    for (const pr of CARNIVAL.prompts) {
      const d = Math.hypot(px - pr.x, pz - pr.z);
      if (d > pr.r) continue;
      if (!best || d < best.dist) best = { ...pr, dist: d };
    }
    return best;
  }

  /** F pressed on a carnival prompt: ride, lucky draw, ring toss or buy a snack. */
  use(prompt) {
    if (!prompt) return false;
    if (prompt.kind === 'ride') return this.startRide(prompt.id);
    if (prompt.kind === 'stall' && prompt.id === 'lucky') return this._luckyDraw(prompt);
    // 4.7: the ring-toss mini-game is driven by Game.startRingToss (fee, HUD, round lifecycle).
    if (prompt.kind === 'stall' && prompt.id === 'rings') {
      return typeof this.game?.startRingToss === 'function' ? this.game.startRingToss(prompt) : false;
    }
    return this._buySnack(prompt);
  }

  /**
   * 4.5: lucky-draw stall (¥5 a spin). Spends the fee, rolls LUCKY_PRIZES,
   * pays coins + XP, bumps stats.carnivalDraws, notifies the 'carnivalDraw'
   * achievement and scales audio / FX with the prize tier. `rand` is injectable
   * for deterministic tests. Returns false (with the usual toast) when broke.
   */
  _luckyDraw(prompt, rand = Math.random) {
    const g = this.game;
    const price = Number.isFinite(prompt?.price) ? prompt.price : 5;
    if (!g.economy.spend(price)) {
      g.hud.toast({ title: '金币不够', sub: `幸运抽奖需要 ¥${price}`, icon: 'coin', variant: 'banana', duration: 1600 });
      g.audio.sfxClick();
      return false;
    }
    const prize = rollLuckyPrize(rand);
    const tier = LUCKY_PRIZES.indexOf(prize); // 0 tiny … 5 grand

    g.economy.addCoins(prize.coins);
    if (prize.xp > 0) g.addXp?.(prize.xp, 'carnival');
    const st = g.economy.data.stats || (g.economy.data.stats = {});
    st.carnivalDraws = (st.carnivalDraws || 0) + 1;
    g.economy.save();
    g.achievements?.notify?.('carnivalDraw', 1);
    if (prize.id === 'grand') g.achievements?.notify?.('carnivalGrand', 1);

    // World anchor for confetti / floater (falls back to the stall prompt).
    const p = g.player;
    const fx = Number.isFinite(p?.x) ? p.x : (Number.isFinite(prompt?.x) ? prompt.x : 292.4);
    const fz = Number.isFinite(p?.z) ? p.z : (Number.isFinite(prompt?.z) ? prompt.z : 236.6);
    const fy = (p?.groundY || 0.12) + 1.5;
    const hit = g._v?.hit ? g._v.hit.set(fx, fy, fz) : new THREE.Vector3(fx, fy, fz);

    const accent = prize.color ?? 0xffd447;
    g.audio.sfxCash?.();
    if (tier >= 5) {
      // Grand prize: full fanfare + celebration ring + confetti.
      g.audio.sfxMissionComplete?.();
      g.pelican?.ringBell?.();
      g.effects?.celebrate?.(hit);
      g.effects?.ring?.(hit, [accent, 0xffe066, 0xffffff], 3.8, 24);
      g.effects?.confetti?.(hit, [accent, 0xffd447, 0xfff3df, 0x9775fa]);
    } else {
      if (tier >= 2) g.audio.sfxCollect?.(tier >= 4 ? 'golden' : 'small');
      if (tier >= 4) g.audio.sfxPowerUp?.('shield');
      g.effects?.confetti?.(hit, [accent, 0xfff3df, 0xffd447]);
    }
    g.lastHappyT = g.elapsed;

    const xpText = prize.xp ? ` · +${prize.xp} EXP` : '';
    g.hud.toast({
      title: `幸运抽奖：${prize.name}`,
      sub: `-¥${price} · +¥${prize.coins}${xpText}`,
      icon: tier >= 4 ? 'trophy' : 'sparkles',
      variant: tier >= 3 ? 'phase' : 'combo',
      duration: tier >= 4 ? 2600 : 2000,
    });
    g._floaterWorld?.({
      text: prize.name,
      sub: `+¥${prize.coins}`,
      variant: tier >= 4 ? 'golden' : tier >= 2 ? 'bonus' : 'score',
      world: hit,
      lift: tier >= 4 ? 1.6 : 1.1,
    });
    return true;
  }

  _buySnack(prompt) {
    const g = this.game;
    const p = g.player;
    if (prompt.id === 'cotton') {
      if (p.hp >= g.maxHp()) {
        g.hud.toast({ title: '生命值已满', sub: '把棉花糖留给需要的时刻吧', icon: 'heart', variant: 'banana', duration: 1700 });
        g.audio.sfxClick();
        return false;
      }
      if (!g.economy.spend(prompt.price)) {
        g.hud.toast({ title: '金币不够', sub: `棉花糖需要 ¥${prompt.price}`, icon: 'coin', variant: 'banana', duration: 1600 });
        g.audio.sfxClick();
        return false;
      }
      p.hp = Math.min(g.maxHp(), p.hp + 25);
      g.hud.setHp(p.hp, g.maxHp(), false);
      this._snack('cotton');
      g.hud.toast({ title: '棉花糖 +25 HP', sub: `-¥${prompt.price} · 甜甜的味道让鹈鹕恢复了元气`, icon: 'heart', variant: 'combo', duration: 2000 });
      return true;
    }
    if (!g.economy.spend(prompt.price)) {
      g.hud.toast({ title: '金币不够', sub: `爆米花需要 ¥${prompt.price}`, icon: 'coin', variant: 'banana', duration: 1600 });
      g.audio.sfxClick();
      return false;
    }
    this._snack('popcorn');
    g.addXp(15, 'carnival');
    g.hud.toast({ title: '香脆爆米花 +15 EXP', sub: `-¥${prompt.price} · 边逛嘉年华边成长`, icon: 'star', variant: 'combo', duration: 2000 });
    return true;
  }

  _snack(id) {
    const g = this.game;
    const st = g.economy.data.stats;
    st.carnivalSnacks = (st.carnivalSnacks || 0) + 1;
    g.economy.save();
    g.audio.sfxEat?.();
    g.audio.sfxCash?.();
    g.pelican.triggerChomp?.();
    g.lastHappyT = g.elapsed;
    g.achievements?.notify('carnivalSnack', 1);
    g.effects?.confetti?.(g._v.hit.set(g.player.x, (g.player.groundY || 0) + 1.5, g.player.z), [0xff9ad5, 0xfff3df, 0xffd447]);
    void id;
  }

  /** Board a ride (called from use / interaction). Sets game.player.ride. */
  startRide(id) {
    const g = this.game;
    const p = g.player;
    if (p.ride || p.mode !== 'foot' || p.inside) return false;
    const pr = CARNIVAL.prompts.find((x) => x.id === id && x.kind === 'ride');
    if (!pr) return false;
    if (!g.economy.spend(pr.price)) {
      g.hud.toast({ title: '金币不够', sub: `${pr.label}需要 ¥${pr.price}`, icon: 'coin', variant: 'banana', duration: 1700 });
      g.audio.sfxClick();
      return false;
    }
    const ride = {
      id,
      t: 0,
      dur: id === 'ferris' ? 24 : 18,
      gondola: id === 'ferris' ? this._nearestBottomGondola() : 0,
      seatA: Math.PI * 0.5,
      exit: id === 'ferris' ? { x: 293.2, z: 232.4, yaw: -Math.PI / 2 } : { x: 287.0, z: 218.8, yaw: -Math.PI / 2 },
    };
    p.ride = ride;
    p.speed = 0;
    p.grounded = true;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.trickSpin = 0;
    p.trickFlip = 0;
    p.steerVis = 0;
    g.audio.sfxCash?.();
    g.audio.sfxBell?.();
    g.pelican.triggerBoost?.();
    g.effects?.confetti?.(g._v.hit.set(p.x, (p.groundY || 0) + 1.4, p.z), [0xff9ad5, 0xffd447, 0x8be9ff, 0xffffff]);
    g.hud.toast({
      title: id === 'ferris' ? '摩天轮缓缓升起…' : '旋转木马转起来啦！',
      sub: `-¥${pr.price} · 按 F / 跳跃键 可随时下来`,
      icon: 'trophy', variant: 'phase', duration: 2200,
    });
    return true;
  }

  /** Per-frame pose while the player is riding. Returns null if no ride is active. */
  riderPose(ride, dt) {
    if (!ride) return null;
    ride.t += dt;
    const f = CARNIVAL.ferris;
    const c = CARNIVAL.carousel;
    if (ride.id === 'ferris') {
      const n = this._gondolaCount || CARNIVAL.ferris.count;
      const step = TAU / n;
      const th = this.wheelAngle + ride.gondola * step;
      const rimY = f.hubY + Math.cos(th) * f.radius;
      const z = f.z + Math.sin(th) * f.radius;
      return { x: f.x, y: rimY - 2.33 + 0.12, z, yaw: -Math.PI / 2, done: ride.t >= ride.dur };
    }
    const a = this.carouselAngle + (ride.seatA || 0);
    return {
      x: c.x + Math.sin(a) * c.seatR,
      y: 0.12 + c.topY + 0.04,
      z: c.z + Math.cos(a) * c.seatR,
      yaw: a + Math.PI / 2,
      done: ride.t >= ride.dur,
    };
  }

  /** Leave the current ride (natural end or manual). Applies stats / XP / achievements. */
  endRide(reason = 'done') {
    const g = this.game;
    const p = g.player;
    const ride = p.ride;
    if (!ride) return;
    p.ride = null;
    const ex = ride.exit || { x: p.x, z: p.z, yaw: p.yaw };
    p.x = ex.x;
    p.z = ex.z;
    p.yaw = ex.yaw;
    p.groundY = 0.12;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.speed = 0;
    p.grounded = true;
    p.trickSpin = 0;
    p.trickFlip = 0;
    p.steerVis = 0;
    p.invulnerable = Math.max(p.invulnerable || 0, 0.6);
    p.actionCooldown = 0.25;
    g.pelican.root.position.set(p.x, p.groundY, p.z);
    g.pelican.root.rotation.set(0, p.yaw, 0);
    g.cameraCtrl?.resetChase?.(g._viewState(0, 0), true);
    g.hud.setActionOverride?.(null);
    const st = g.economy.data.stats;
    st.carnivalRides = (st.carnivalRides || 0) + 1;
    g.economy.save();
    g.achievements?.notify(ride.id === 'ferris' ? 'ferrisRide' : 'carouselRide', 1);
    g.addXp?.(6, 'carnival');
    g.lastHappyT = g.elapsed;
    if (reason === 'done') {
      g.hud.toast({
        title: ride.id === 'ferris' ? '摩天轮之旅结束' : '旋转木马之旅结束',
        sub: '欢迎下次再来海滨嘉年华！',
        icon: 'trophy', variant: 'combo', duration: 2000,
      });
    }
    g.audio.sfxBell?.();
  }

  /** Silently clear an active ride (run restart / import / home). */
  cancelRide() {
    const p = this.game.player;
    if (p.ride) p.ride = null;
    this.game.hud?.setActionOverride?.(null);
  }
}
