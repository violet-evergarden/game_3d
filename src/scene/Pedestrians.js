import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox } from '../utils/three.js';
import { TAU, wrapAngle, damp } from '../utils/math.js';
import { BLOCK_CENTERS } from '../game/cityLayout.js';
import { groundHeightAt, isCityWalkable } from '../game/walkArea.js';
import { buildAmbientNpcDefs, buildNightOfficerDefs } from '../game/NPCScheduleManager.js';

const SKIN = [0xffd7b5, 0xf1b98f, 0xd99a6c, 0xa86b47, 0xffe0c4];
const HAIR = [0x3b2a20, 0x6b4423, 0xd9a441, 0x1f2937, 0xb4532a, 0x4b5563];
const SHIRTS = [0xff6b6b, 0x18a7a0, 0xffc93c, 0x4ea8f5, 0xa78bfa, 0x53c26b, 0xff9f43, 0xff8fb3, 0xf8fafc];
const PANTS = [0x334155, 0x1e3a8a, 0x6b4f3a, 0x3f4a5c, 0x475569, 0x2f5d50];
const HATS = [0xfff3d9, 0xffd980, 0xef6a5a, 0x4ea8f5];
const DARK = 0x1f2530;

let geos = null;
function getGeos() {
  if (geos) return geos;
  const leg = new THREE.CapsuleGeometry(0.078, 0.48, 3, 8);
  leg.translate(0, -0.32, 0);
  const arm = new THREE.CapsuleGeometry(0.054, 0.36, 3, 7);
  arm.translate(0, -0.23, 0);
  const torso = roundedBox(0.46, 0.58, 0.3, 0.13, 2);
  const head = new THREE.SphereGeometry(0.19, 16, 12);
  const hair = new THREE.SphereGeometry(0.2, 16, 10, 0, TAU, 0, Math.PI * 0.58);
  hair.rotateX(-0.25);
  const bun = new THREE.SphereGeometry(0.09, 10, 8);
  const capCrown = new THREE.CylinderGeometry(0.185, 0.2, 0.13, 14);
  const capBrim = new THREE.BoxGeometry(0.3, 0.035, 0.2);
  const hatBrim = new THREE.CylinderGeometry(0.33, 0.34, 0.035, 16);
  const hatCrown = new THREE.CylinderGeometry(0.16, 0.19, 0.17, 14);
  const e1 = new THREE.SphereGeometry(0.026, 8, 6).toNonIndexed();
  e1.translate(-0.065, 0, 0);
  const e2 = new THREE.SphereGeometry(0.026, 8, 6).toNonIndexed();
  e2.translate(0.065, 0, 0);
  const eyes = mergeGeometries([e1, e2], false);
  const bag = roundedBox(0.32, 0.36, 0.16, 0.06, 2);
  const capCrownM = capCrown.clone().translate(0, 0.15, 0);
  const capBrimM = capBrim.clone().rotateX(0.08).translate(0, 0.1, 0.19);
  const capFull = mergeGeometries([capCrownM.toNonIndexed(), capBrimM.toNonIndexed()], false);
  const hatBrimM2 = hatBrim.clone().translate(0, 0.11, 0);
  const hatCrownM = hatCrown.clone().translate(0, 0.2, 0);
  const hatFull = mergeGeometries([hatBrimM2.toNonIndexed(), hatCrownM.toNonIndexed()], false);
  // umbrella: pole + open cone canopy merged
  const poleG = new THREE.CylinderGeometry(0.022, 0.022, 1.15, 6).translate(0, 0.575, 0);
  const coneG = new THREE.ConeGeometry(0.72, 0.34, 10, 1, true).translate(0, 1.22, 0);
  const umbParts = [poleG.toNonIndexed(), coneG.toNonIndexed()];
  const umbrella = mergeGeometries(umbParts, false);
  // cyclist bike frame + wheels merged (colored dark)
  const w1 = new THREE.TorusGeometry(0.34, 0.045, 6, 14).toNonIndexed(); w1.translate(0, 0.34, 0.55);
  const w2 = w1.clone(); w2.translate(0, 0, -1.1);
  const f1 = new THREE.BoxGeometry(0.055, 0.055, 0.85).toNonIndexed(); f1.translate(0, 0.68, 0.05);
  const f2 = new THREE.BoxGeometry(0.055, 0.6, 0.055).toNonIndexed(); f2.rotateX(0.35); f2.translate(0, 0.62, 0.42);
  const f3 = new THREE.BoxGeometry(0.055, 0.55, 0.055).toNonIndexed(); f3.rotateX(-0.3); f3.translate(0, 0.6, -0.35);
  const bar = new THREE.BoxGeometry(0.52, 0.05, 0.05).toNonIndexed(); bar.translate(0, 1.04, 0.44);
  const frame = mergeGeometries([w1, w2, f1, f2, f3, bar], false);
  geos = { leg, arm, torso, head, hair, bun, capFull, hatFull, eyes, bag, umbrella, frame };
  return geos;
}

const _mRoot = new THREE.Matrix4();
const _mBody = new THREE.Matrix4();
const _mHead = new THREE.Matrix4();
const _mLocal = new THREE.Matrix4();
const _mOut = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _zero = new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001);

function trs(out, x, y, z, rx, ry, rz) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return out.compose(_v.set(x, y, z), _q, _one);
}

const BL = BLOCK_CENTERS;
const O = 10.7;

/**
 * Living city crowd (2.0): citizens, shoppers, tourists, vendors, guards and
 * foot-patrol police officers — all bodies rendered through shared InstancedMeshes.
 *  - waypoint routes around city blocks, park, harbor quay, boardwalk & pier
 *  - obstacle sliding, vehicle avoidance, NPC separation, small talk pauses
 *  - umbrellas when it rains, most folk go home at night
 *  - foot officers chase & arrest a wanted pelican
 *  - cyclists riding along the ring & coastal road (separate small meshes)
 */
export class Pedestrians {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Pedestrians';
    scene.add(this.group);
    const g = getGeos();
    this.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    this.umbMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, side: THREE.DoubleSide });
    this.bikeMaterial = new THREE.MeshStandardMaterial({ color: 0x2f3644, roughness: 0.5, metalness: 0.45 });

    let seed = 1;
    const rng = () => {
      seed += 0.618;
      return seed - Math.floor(seed);
    };
    const route = (role, speed, phase, pts, extra = {}) => ({ role, speed, phase, pts, ...extra });
    const defs = [
      // --- citizens in the city (original routes + a few new ones) ---
      route('citizen', 1.05, 0.3, [[BL[1] - 7.4, BL[1] - O], [BL[1] + 7.4, BL[1] - O]]),
      route('citizen', 0.95, 2.1, [[BL[2] + O, BL[1] - 7.4], [BL[2] + O, BL[1] + 7.4]]),
      route('citizen', 1.12, 4.0, [[BL[3] - 7.4, BL[1] + O], [BL[3] + 7.4, BL[1] + O]]),
      route('citizen', 0.9, 1.2, [[BL[4] - O, BL[1] - 7.4], [BL[4] - O, BL[1] + 7.4]]),
      route('citizen', 1.0, 3.3, [[BL[1] + O, BL[2] - 7.4], [BL[1] + O, BL[2] + 7.4]]),
      route('citizen', 1.08, 5.1, [[BL[4] - 7.4, BL[3] - O], [BL[4] + 7.4, BL[3] - O]]),
      route('citizen', 0.92, 0.9, [[BL[1] - 7.4, BL[4] + O], [BL[1] + 7.4, BL[4] + O]]),
      route('citizen', 1.06, 2.8, [[BL[4] - O, BL[4] - 7.4], [BL[4] - O, BL[4] + 7.4]]),
      // citizens strolling around the central park & harbour promenade
      route('citizen', 0.82, 0.4, [[11.2, 13.4], [22.8, 13.4]], { loop: false }),
      route('citizen', 0.8, 2.4, [[20.6, 11.2], [20.6, 22.8]]),
      route('citizen', 0.95, 1.7, [[263.5, -44], [263.5, 42]], { outdoor: true }),
      route('citizen', 1.0, 3.9, [[189, -66], [189, 52]], { outdoor: true }),
      // --- shoppers (bags, walking past shop fronts) ---
      route('shopper', 0.9, 0.8, [[44, 38.4], [58.5, 38.4]], { bag: true }),
      route('shopper', 1.0, 3.0, [[-24, -29.2], [-8, -29.2]], { bag: true }),
      route('shopper', 0.95, 5.0, [[-93, -72.5], [-79, -72.5]], { bag: true }),
      // --- tourists: boardwalk, pier & park ---
      route('tourist', 0.72, 0.6, [[282.4, 64], [282.4, 178]], { outdoor: true, camera: true }),
      route('tourist', 0.8, 2.9, [[294, 19], [328, 19]], { outdoor: true, camera: true }),
      route('tourist', 0.7, 4.4, [[12.5, 24.6], [22.5, 24.6]], { camera: true }),
      // --- vendors (stand at their spots in the park & on the beach) ---
      { role: 'vendor', speed: 0, phase: 0.5, pts: [[10.4, 20.8]], vendor: true },
      { role: 'vendor', speed: 0, phase: 2.2, pts: [[285.6, 142]], outdoor: true, vendor: true },
      // --- guards (police station & garage forecourt) ---
      route('guard', 0.55, 1.1, [[79, -3.6], [92, -3.6]], { guard: true }),
      route('guard', 0.55, 3.8, [[251.5, -17], [260.5, -17]], { outdoor: true, guard: true }),
      // --- foot-patrol police officers ---
      route('officer', 1.05, 0.2, [[77, -6.2], [93.5, -6.2]], { officer: true, cap: true }),
      route('officer', 1.0, 2.7, [[12, 24.4], [22, 24.4]], { officer: true, cap: true }),
    ];
    // 3.0: daily-scheduled ambient citizens (home/commercial/park/restaurant/entertainment/harbor)
    // + two extra night-patrol officers (hidden until evening/night).
    // 4.0: stress-test hook — window.__PELICAN_EXTRA_NPCS__ adds extra ambient
    // residents (e.g. 42 → 200 NPCs total) with the same InstancedMesh pipeline.
    const extraNpcs = Math.max(0, Math.min(200, Math.floor(Number(globalThis.__PELICAN_EXTRA_NPCS__) || 0)));
    defs.push(...buildAmbientNpcDefs(132 + extraNpcs), ...buildNightOfficerDefs());
    this.list = [];
    const n = defs.length;
    const make = (geo, count, castShadow) => {
      const mesh = new THREE.InstancedMesh(geo, this.material, Math.max(1, count));
      mesh.castShadow = castShadow;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    // decide accessory styles: 0 plain, 1 bun, 2 cap, 3 hat
    let styleCounter = 0;
    const roles = defs.map((d) => d.role);
    const styles = defs.map((d, i) => {
      if (d.officer || d.guard) return 2;
      if (d.role === 'vendor') return 3;
      if (d.role === 'tourist') return (i % 2) ? 3 : 0;
      return (styleCounter++ + 1) % 4;
    });
    const bunCount = styles.filter((s) => s === 1).length;
    const capCount = styles.filter((s) => s === 2).length;
    const hatCount = styles.filter((s) => s === 3).length;
    const bagFlags = defs.map((d, i) => d.bag || d.role === 'shopper' || d.role === 'tourist' || i % 4 === 2);
    const bagCount = bagFlags.filter(Boolean).length;
    this.meshes = {
      legs: make(g.leg, n * 2, true),
      arms: make(g.arm, n * 2, false),
      torso: make(g.torso, n, true),
      head: make(g.head, n, true),
      hair: make(g.hair, n, false),
      eyes: make(g.eyes, n, false),
      bun: make(g.bun, bunCount, false),
      cap: make(g.capFull, capCount, false),
      hat: make(g.hatFull, hatCount, false),
      bag: make(g.bag, bagCount, false),
      umbrella: make(g.umbrella, n, false),
    };
    this.meshes.umbrella.material = this.umbMaterial;
    const m = this.meshes;
    for (let i = bunCount; i < m.bun.count; i++) m.bun.setMatrixAt(i, _zero);
    for (let i = capCount; i < m.cap.count; i++) m.cap.setMatrixAt(i, _zero);
    for (let i = hatCount; i < m.hat.count; i++) m.hat.setMatrixAt(i, _zero);
    for (let i = bagCount; i < m.bag.count; i++) m.bag.setMatrixAt(i, _zero);
    for (let i = 0; i < n; i++) m.umbrella.setMatrixAt(i, _zero);

    const col = new THREE.Color();
    const setC = (mesh, idx, hex) => mesh.setColorAt(idx, col.setHex(hex));
    let bi = 0, ci = 0, hi = 0, bgi = 0;
    defs.forEach((d, i) => {
      const s = i + 1;
      const role = d.role;
      const skinHex = SKIN[s % SKIN.length];
      const hairHex = HAIR[(s * 3 + 1) % HAIR.length];
      let shirtHex = SHIRTS[(s * 5 + 2) % SHIRTS.length];
      let pantsHex = PANTS[(s * 2 + 1) % PANTS.length];
      let hatHex = HATS[(s + 1) % HATS.length];
      if (role === 'officer') { shirtHex = 0x2f6fd0; pantsHex = 0x1f2c44; hatHex = 0x1c3f86; }
      else if (role === 'guard') { shirtHex = 0x283244; pantsHex = 0x1a1f2c; hatHex = 0x1a1f2c; }
      else if (role === 'vendor') { shirtHex = 0xff8a3c; pantsHex = 0x5c4632; hatHex = 0xfff3d9; }
      else if (role === 'tourist') { shirtHex = [0x38bdf8, 0xff6b6b, 0xffd166][s % 3]; }
      else if (role === 'shopper') { shirtHex = [0xff8fb3, 0xa78bfa, 0x53c26b][s % 3]; }
      setC(m.legs, i * 2, pantsHex); setC(m.legs, i * 2 + 1, pantsHex);
      setC(m.arms, i * 2, shirtHex); setC(m.arms, i * 2 + 1, shirtHex);
      setC(m.torso, i, shirtHex);
      setC(m.head, i, skinHex);
      setC(m.hair, i, hairHex);
      setC(m.eyes, i, DARK);
      setC(m.umbrella, i, [0xff6b6b, 0x38bdf8, 0xffd23f, 0x53c26b, 0xa78bfa][s % 5]);
      const style = styles[i];
      const idx = { bun: -1, cap: -1, hat: -1, bag: -1 };
      if (style === 1) { idx.bun = bi; setC(m.bun, bi++, hairHex); }
      else if (style === 2) { idx.cap = ci; setC(m.cap, ci++, hatHex); }
      else if (style === 3) { idx.hat = hi; setC(m.hat, hi++, hatHex); }
      if (bagFlags[i]) { idx.bag = bgi; setC(m.bag, bgi++, role === 'tourist' ? 0x2f3644 : SHIRTS[(s * 7 + 3) % SHIRTS.length]); }
      const scale = role === 'vendor' ? 0.98 : role === 'officer' || role === 'guard' ? 1.0 + rng() * 0.08 : 0.9 + rng() * 0.18;
      const pts = d.pts;
      const p = {
        role, item: i, pts, seg: 0, dir: 1, loop: Boolean(d.loop),
        speed: d.speed || 0, baseSpeed: d.speed || 0, phase: d.phase + rng(),
        ax: pts[0][0], az: pts[0][1],
        wx: pts[0][0], wz: pts[0][1], wy: groundHeightAt(pts[0][0], pts[0][1]),
        yaw: 0, cycle: rng() * TAU, scale, style, idx,
        fleeT: 0, hitCd: 0, chatT: 0, chatCd: 0, pauseT: 0, photoT: 0, photoCd: 4 + rng() * 8,
        hidden: false, active: true, outdoor: Boolean(d.outdoor), static: pts.length === 1,
        officer: role === 'officer', vendor: role === 'vendor', guard: role === 'guard',
        ambient: Boolean(d.ambient), nightOnly: Boolean(d.nightOnly), schedHidden: undefined, curZone: null, schedSeed: 0, schedWait: 0,
        chaseT: 0, unitCd: 0, holdUmb: false, homeNight: (role === 'citizen' || role === 'shopper' || role === 'tourist' || role === 'vendor'),
      };
      if (pts.length > 1) p.yaw = Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
      this.list.push(p);
    });
    for (const mesh of Object.values(this.meshes)) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    // ---- cyclists (2 small moving groups) ----
    this.cyclists = [];
    const mkCyclist = (shirt, mode) => {
      const grp = new THREE.Group();
      const bike = new THREE.Mesh(g.frame, this.bikeMaterial);
      bike.castShadow = true;
      // wheels are part of the merged frame; add a rider built from simple primitives
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 3, 8), new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.8 }));
      torso.position.set(0, 1.2, -0.08);
      torso.rotation.x = -0.32;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 10), new THREE.MeshStandardMaterial({ color: SKIN[1], roughness: 0.8 }));
      head.position.set(0, 1.64, 0.1);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.11, 12), new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.8 }));
      cap.position.set(0, 1.79, 0.08);
      const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.42, 3, 7), new THREE.MeshStandardMaterial({ color: 0x2c3444, roughness: 0.8 }));
      legs.position.set(0.12, 0.72, -0.05);
      legs.rotation.x = 0.5;
      grp.add(bike, torso, head, cap, legs);
      grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
      this.group.add(grp);
      return { grp, mode, angle: mode === 'ring' ? 1.2 + Math.random() * 0.6 : 120, dir: mode === 'ring' ? 1 : -1, x: 0, z: 0, yaw: 0, speed: 6.4 };
    };
    this.cyclists.push(mkCyclist(0x38bdf8, 'ring'), mkCyclist(0xffd166, 'coast'));
    this.update(0, 0, null, {});
  }

  /** Make nearby pedestrians run away from (x, z) for a few seconds. */
  alarm(x, z, radius = 10, time = 5.5) {
    for (const p of this.list) {
      const dx = p.wx - x;
      const dz = p.wz - z;
      if (dx * dx + dz * dz < radius * radius) p.fleeT = Math.max(p.fleeT, time);
    }
  }

  /** Nearest pedestrian within radius of (x, z) who is not on hit cooldown. */
  hitTest(x, z, radius = 1.3) {
    let best = null;
    let bd = radius * radius;
    for (const p of this.list) {
      if (p.hitCd > 0 || p.hidden) continue;
      const dx = p.wx - x;
      const dz = p.wz - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  _waypoint(p) {
    if (p.pts.length === 1) return p.pts[0];
    return p.pts[p.seg];
  }

  _advanceWaypoint(p) {
    if (p.pts.length <= 1) return;
    if (p.loop) { p.seg = (p.seg + p.dir + p.pts.length) % p.pts.length; return; }
    if (p.seg + p.dir < 0 || p.seg + p.dir >= p.pts.length) { p.dir *= -1; }
    p.seg += p.dir;
  }

  _move(p, dx, dz, radius = 0.3) {
    const nx = p.wx + dx, nz = p.wz + dz;
    if (isCityWalkable(nx, nz, radius, p.wy || 0)) { p.wx = nx; p.wz = nz; return true; }
    if (isCityWalkable(nx, p.wz, radius, p.wy || 0)) { p.wx = nx; return true; }
    if (isCityWalkable(p.wx, nz, radius, p.wy || 0)) { p.wz = nz; return true; }
    return false;
  }

  update(dt, elapsed, player = null, ctx = {}) {
    this._now = elapsed;
    this._frame = (this._frame || 0) + 1;
    const game = ctx.game || null;
    const rain = ctx.rain ?? 0;
    const night = ctx.night ?? 0;
    const wanted = ctx.wanted ?? 0;
    const playerInside = Boolean(player?.inside);
    const m = this.meshes;
    const cars = ctx.cars || game?.spawn?.cars || null;
    const t = elapsed;

    // 4.3: 4 m numeric-key NPC grid for separation & small talk (replaces two O(N²) full-list scans)
    const pedGrid = this._pedGrid || (this._pedGrid = new Map());
    for (const arr of pedGrid.values()) arr.length = 0;
    for (let j = 0; j < this.list.length; j++) {
      const o = this.list[j];
      if (o.hidden) continue;
      const key = (Math.floor(o.wx / 4) + 512) * 1024 + (Math.floor(o.wz / 4) + 512);
      let arr = pedGrid.get(key);
      if (!arr) { arr = []; pedGrid.set(key, arr); }
      arr.push(j);
    }

    // 4.3: coarse 8 m car buckets so each pedestrian's traffic check is O(1) even with 100+ cars
    let carBuckets = null;
    if (cars && cars.length > 12) {
      carBuckets = this._carBuckets || (this._carBuckets = new Map());
      carBuckets.clear();
      for (let ci = 0; ci < cars.length; ci++) {
        const c = cars[ci];
        if (!c.active || c.skidded) continue;
        const key = (Math.floor(c.x / 8) + 512) * 1024 + (Math.floor(c.z / 8) + 512);
        let arr = carBuckets.get(key);
        if (!arr) { arr = []; carBuckets.set(key, arr); }
        arr.push(c);
      }
    }

    for (let k = 0; k < this.list.length; k++) {
      const p = this.list[k];
      const i = p.item;
      if (p.hitCd > 0) p.hitCd -= dt;
      if (p.chatCd > 0) p.chatCd -= dt;
      // Night / schedule: NPCScheduleManager decides for ambient & night-only NPCs
      const hideNow = p.schedHidden !== undefined ? p.schedHidden : (p.homeNight && night > 0.66);
      if (hideNow !== p.hidden) {
        p.hidden = hideNow;
        if (!hideNow) { p.wx = p.pts[0][0]; p.wz = p.pts[0][1]; p.seg = p.pts.length > 1 ? 1 : 0; p.fleeT = 0; p.chatT = 0; }
      }
      if (p.hidden) {
        // only zero the matrices on the frame the NPC becomes hidden (keeps night-time cost flat)
        if (!p._hApplied) { this._hideItem(p, i); p._hApplied = true; }
        continue;
      }
      p._hApplied = false;
      // LOD: far-away ambient NPCs are simulated at half rate (still fully instanced)
      if (player && p.ambient && ((k + this._frame) & 1)) {
        const ddx = p.wx - player.x, ddz = p.wz - player.z;
        if (ddx * ddx + ddz * ddz > 3025) continue;
      }
      let moving = 0.15;
      let targetYaw = p.yaw;
      let y = p.wy;
      p.wy = groundHeightAt(p.wx, p.wz, p.wy || 0);
      y = p.wy;

      // ---------- 4.1 city jobs: hailing / boarding / leaving passengers (JobsManager) ----------
      if (p.jobState) {
        if (p.jobState === 'hailing') {
          if (player && Math.hypot(player.x - p.wx, player.z - p.wz) < 30) targetYaw = Math.atan2(player.x - p.wx, player.z - p.wz);
          else targetYaw = Math.PI * 0.12 + Math.sin(t * 0.7 + p.phase) * 0.4;
          p.yaw += wrapAngle(targetYaw - p.yaw) * Math.min(1, dt * 6);
          p.holdUmb = rain > 0.3 && p.outdoor;
          // wave the arm high to flag down the taxi
          this._placeItem(p, i, y, 0.12, 0.55 + Math.sin(t * 9 + p.phase) * 0.55, true);
          this._updateUmbrella(p, i, y, dt);
          continue;
        }
        if (p.jobState === 'boarding' || p.jobState === 'leaving') {
          const tgt = p.jobTarget;
          if (tgt) {
            const dx = tgt.x - p.wx, dz = tgt.z - p.wz;
            const d = Math.hypot(dx, dz);
            if (d > 0.22) {
              const sp = p.jobState === 'boarding' ? 3.1 : 1.35;
              const step = Math.min(d, sp * dt);
              this._move(p, (dx / d) * step, (dz / d) * step, 0.28);
              p.yaw += wrapAngle(Math.atan2(dx, dz) - p.yaw) * Math.min(1, dt * 8);
              p.cycle += sp * 4.2 * dt;
              moving = p.jobState === 'boarding' ? 0.95 : 0.55;
            } else {
              moving = 0.12;
              p.cycle += dt * 1.2;
            }
          }
          p.holdUmb = false;
          this._placeItem(p, i, y, moving, 0, true);
          this._updateUmbrella(p, i, y, dt);
          continue;
        }
        if (p.jobState === 'riding') {
          if (!p._jobHidden) { this._hideItem(p, i); p._jobHidden = true; }
          continue;
        }
      }

      // ---------- officers: chase the on-foot wanted pelican ----------
      if (p.officer) {
        if (p.unitCd > 0) p.unitCd -= dt;
        const chasing = wanted > 0 && player && player.mode === 'foot' && !player.ride && !playerInside && !game?.dying;
        if (chasing) {
          const dx = player.x - p.wx, dz = player.z - p.wz;
          const dist = Math.hypot(dx, dz);
          p.chaseT = 2.2;
          if (dist > 1.1) {
            const sp = 4.9;
            this._move(p, (dx / (dist || 1)) * sp * dt, (dz / (dist || 1)) * sp * dt, 0.3);
            targetYaw = Math.atan2(dx, dz);
            moving = 1.35;
            p.cycle += 9.5 * dt;
          } else if (p.unitCd <= 0 && game && player.invulnerable <= 0) {
            p.unitCd = 2.2;
            game._onPoliceHitPlayer({ x: p.wx, z: p.wz, yaw: Math.atan2(dx, dz) });
          }
          p.yaw += wrapAngle(targetYaw - p.yaw) * Math.min(1, dt * 12);
          this._placeItem(p, i, y, moving, 0, true);
          continue;
        } else if (p.chaseT > 0) {
          p.chaseT -= dt;
        }
      }

      // ---------- fleeing ----------
      if (p.fleeT > 0) {
        p.fleeT -= dt;
        const tx = player ? player.x : p.wx - Math.sin(p.yaw);
        const tz = player ? player.z : p.wz - Math.cos(p.yaw);
        let ax = p.wx - tx, az = p.wz - tz;
        const al = Math.hypot(ax, az) || 1;
        ax = ax / al + Math.sin(t * 3 + p.phase) * 0.25;
        az = az / al + Math.cos(t * 3 + p.phase) * 0.25;
        const fl = Math.hypot(ax, az) || 1;
        const step = 5.2 * dt;
        const fled = this._move(p, (ax / fl) * step, (az / fl) * step, 0.3);
        if (!fled) {
          // blocked by a wall: dodge sideways along it instead of freezing
          const sd = Math.sin(t * 2.4 + p.phase) >= 0 ? 1 : -1;
          if (!this._move(p, (az / fl) * step * sd, -(ax / fl) * step * sd, 0.3)) {
            this._move(p, -(az / fl) * step * sd, (ax / fl) * step * sd, 0.3);
          }
        }
        targetYaw = Math.atan2(ax / fl, az / fl);
        p.yaw += wrapAngle(targetYaw - p.yaw) * Math.min(1, dt * 12);
        p.holdUmb = false;
        this._placeItem(p, i, y, 1.45, 0, true);
        continue;
      }

      // ---------- static roles: vendors, standing guards, paused tourists ----------
      if (p.static) {
        if (player && Math.hypot(player.x - p.wx, player.z - p.wz) < 3.4) {
          targetYaw = Math.atan2(player.x - p.wx, player.z - p.wz);
        } else {
          targetYaw = Math.PI * 0.15 + Math.sin(t * 0.4 + p.phase) * 0.7;
        }
        p.yaw += wrapAngle(targetYaw - p.yaw) * Math.min(1, dt * 4);
        p.cycle += dt * 1.6;
        p.holdUmb = rain > 0.3 && p.outdoor;
        this._placeItem(p, i, y, 0.12, Math.sin(t * 1.9 + p.phase) * 0.35, true);
        if (p.vendor && rain < 0.3 && Math.sin(t * 0.9 + p.phase) > 0.93) {
          // friendly wave
          p.cycle += dt * 8;
        }
        this._updateUmbrella(p, i, y, dt);
        continue;
      }

      // ---------- chatting / pausing / taking photos ----------
      if (p.chatT > 0) {
        p.chatT -= dt;
        p.cycle += dt * 1.2;
        if (p.chatWith) targetYaw = Math.atan2(p.chatWith.wx - p.wx, p.chatWith.wz - p.wz);
        p.yaw += wrapAngle(targetYaw - p.yaw) * Math.min(1, dt * 8);
        p.holdUmb = rain > 0.3 && p.outdoor;
        this._placeItem(p, i, y, 0.1, 0, true);
        this._updateUmbrella(p, i, y, dt);
        continue;
      }
      // tourists occasionally stop to take a photo
      if (p.role === 'tourist' && !p.outdoor) {
        p.photoCd -= dt;
        if (p.photoCd <= 0 && p.photoT <= 0) { p.photoT = 1.8; p.photoCd = 10 + Math.random() * 12; }
      }
      if (p.photoT > 0) {
        p.photoT -= dt;
        p.cycle += dt * 1.4;
        this._placeItem(p, i, y, 0.1, 0.55 + Math.sin(t * 5) * 0.1, true);
        this._updateUmbrella(p, i, y, dt);
        continue;
      }
      // obstacle / traffic pause
      if (p.pauseT > 0) {
        p.pauseT -= dt;
        p.cycle += dt * 1.2;
        this._placeItem(p, i, y, 0.1, 0, true);
        this._updateUmbrella(p, i, y, dt);
        continue;
      }
      if (cars) {
        const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
        const ax = p.wx + fx * 1.6, az = p.wz + fz * 1.6;
        let blockedByCar = false;
        if (carBuckets) {
          const gx0 = Math.floor((ax - 4) / 8), gx1 = Math.floor((ax + 4) / 8);
          const gz0 = Math.floor((az - 4) / 8), gz1 = Math.floor((az + 4) / 8);
          for (let gx = gx0; gx <= gx1 && !blockedByCar; gx++) {
            for (let gz = gz0; gz <= gz1 && !blockedByCar; gz++) {
              const arr = carBuckets.get((gx + 512) * 1024 + (gz + 512));
              if (!arr) continue;
              for (let ai = 0; ai < arr.length; ai++) {
                const c = arr[ai];
                if (Math.abs(c.x - ax) > 4 || Math.abs(c.z - az) > 4) continue;
                blockedByCar = true;
                break;
              }
            }
          }
        } else {
          for (const c of cars) {
            if (!c.active || c.skidded) continue;
            if (Math.abs(c.x - ax) > 4 || Math.abs(c.z - az) > 4) continue;
            blockedByCar = true;
            break;
          }
        }
        if (blockedByCar) p.pauseT = 0.45;
        if (p.pauseT > 0) {
          this._placeItem(p, i, y, 0.1, 0, true);
          this._updateUmbrella(p, i, y, dt);
          continue;
        }
      }

      // ---------- walk the waypoint route ----------
      const wp = this._waypoint(p);
      let dx = wp[0] - p.wx, dz = wp[1] - p.wz;
      let dist = Math.hypot(dx, dz);
      if (dist < 0.45) {
        this._advanceWaypoint(p);
        const nw = this._waypoint(p);
        dx = nw[0] - p.wx; dz = nw[1] - p.wz;
        dist = Math.hypot(dx, dz) || 1;
      }
      // rain: walk faster with an umbrella
      p.holdUmb = rain > 0.28;
      const sp = p.baseSpeed * (p.holdUmb ? 1.22 : 1) * (p.role === 'shopper' ? 1.05 : 1);
      const step = Math.min(dist, sp * dt);
      // separation from other NPCs (avoid stacking) — 3×3 neighbour cells only
      let sx = 0, sz = 0;
      const cgx = Math.floor(p.wx / 4), cgz = Math.floor(p.wz / 4);
      for (let gx = cgx - 1; gx <= cgx + 1; gx++) {
        for (let gz = cgz - 1; gz <= cgz + 1; gz++) {
          const cell = pedGrid.get((gx + 512) * 1024 + (gz + 512));
          if (!cell) continue;
          for (let ai = 0; ai < cell.length; ai++) {
            const j = cell[ai];
            if (j === k) continue;
            const o = this.list[j];
            if (o.hidden) continue;
            const ox = p.wx - o.wx, oz = p.wz - o.wz;
            if (ox > 0.8 || ox < -0.8 || oz > 0.8 || oz < -0.8) continue;
            const od = ox * ox + oz * oz;
            if (od > 0.0001 && od < 0.42) { const ol = Math.sqrt(od); sx += (ox / ol) * (0.65 - ol); sz += (oz / ol) * (0.65 - ol); }
          }
        }
      }
      const mvx = (dx / dist) * step + sx * dt * 1.5;
      const mvz = (dz / dist) * step + sz * dt * 1.5;
      this._move(p, mvx, mvz, 0.28);
      targetYaw = Math.atan2(dx, dz);
      p.yaw += wrapAngle(targetYaw - p.yaw) * Math.min(1, dt * 7);
      moving = 0.55 + (sp - 0.55) * 0.5;
      p.cycle += sp * 4.1 * dt;

      // small talk: occasionally stop & face another walker nearby (neighbour cells only)
      if (p.chatCd <= 0 && p.role !== 'guard' && p.role !== 'officer') {
        chatScan: for (let gx = cgx - 1; gx <= cgx + 1; gx++) {
          for (let gz = cgz - 1; gz <= cgz + 1; gz++) {
            const cell = pedGrid.get((gx + 512) * 1024 + (gz + 512));
            if (!cell) continue;
            for (let ai = 0; ai < cell.length; ai++) {
              const j = cell[ai];
              if (j === k) continue;
              const o = this.list[j];
              if (o.hidden || o.chatT > 0 || o.static || o.officer || o.guard) continue;
              if (Math.abs(o.wx - p.wx) < 1.35 && Math.abs(o.wz - p.wz) < 1.35 && Math.hypot(o.wx - p.wx, o.wz - p.wz) < 1.35 && o.chatCd <= 0 && Math.random() < 0.02) {
                p.chatT = 1.9; o.chatT = 1.9; p.chatWith = o; o.chatWith = p; p.chatCd = 8; o.chatCd = 8;
                break chatScan;
              }
            }
          }
        }
      }
      // react to a sprinting pelican rushing past
      if (player && !player.inside && Math.abs(player.speed || 0) > 6.2 && !game?.vehicle) {
        const pd = Math.hypot(player.x - p.wx, player.z - p.wz);
        if (pd < 1.6 && p.chatT <= 0) p.fleeT = Math.max(p.fleeT, 0.8);
      }
      this._placeItem(p, i, y, moving, 0, true);
      this._updateUmbrella(p, i, y, dt);
    }

    // ---- cyclists ----
    for (const c of this.cyclists) {
      if (c.mode === 'ring') {
        const r = 171.5;
        c.angle += (c.speed / r) * dt;
        const a = c.angle;
        c.x = Math.cos(a) * r;
        c.z = -Math.sin(a) * r;
        c.yaw = a + Math.PI;
      } else {
        // coastal road x=273.6 between z=66..228 (through the tunnel)
        if (c.dir > 0) { c.angle += c.speed * dt; if (c.angle >= 228) { c.angle = 228; c.dir = -1; } }
        else { c.angle -= c.speed * dt; if (c.angle <= 66) { c.angle = 66; c.dir = 1; } }
        c.x = 273.8 + c.dir * 1.5;
        c.z = c.angle;
        c.yaw = c.dir > 0 ? 0 : Math.PI;
      }
      const gy = groundHeightAt(c.x, c.z, 0);
      c.grp.position.set(c.x, gy + 0.02, c.z);
      c.grp.rotation.set(0, c.yaw, Math.sin(t * 2 + c.angle) * 0.04);
    }
    this._flush();
  }

  _updateUmbrella(p, i, y, dt) {
    const um = this.meshes.umbrella;
    if (p.holdUmb) {
      _e.set(0, p.yaw, 0.08);
      _q.setFromEuler(_e);
      _mOut.compose(_v.set(p.wx + 0.26, y + 1.02, p.wz + 0.04), _q, _one);
      um.setMatrixAt(i, _mOut);
      p._umbOn = true;
    } else if (p._umbOn) {
      um.setMatrixAt(i, _zero);
      p._umbOn = false;
    }
  }

  _hideItem(p, i) {
    const m = this.meshes;
    m.torso.setMatrixAt(i, _zero); m.head.setMatrixAt(i, _zero); m.hair.setMatrixAt(i, _zero); m.eyes.setMatrixAt(i, _zero);
    m.legs.setMatrixAt(i * 2, _zero); m.legs.setMatrixAt(i * 2 + 1, _zero);
    m.arms.setMatrixAt(i * 2, _zero); m.arms.setMatrixAt(i * 2 + 1, _zero);
    if (p.idx.bun >= 0) m.bun.setMatrixAt(p.idx.bun, _zero);
    if (p.idx.cap >= 0) m.cap.setMatrixAt(p.idx.cap, _zero);
    if (p.idx.hat >= 0) m.hat.setMatrixAt(p.idx.hat, _zero);
    if (p.idx.bag >= 0) m.bag.setMatrixAt(p.idx.bag, _zero);
    if (p._umbOn) { m.umbrella.setMatrixAt(i, _zero); p._umbOn = false; }
  }

  _placeItem(p, i, y, moving, armExtra, _commit, t = 0) {
    const m = this.meshes;
    const sw = Math.sin(p.cycle) * 0.56 * Math.min(1, moving);
    const bob = Math.abs(Math.sin(p.cycle)) * 0.045 * Math.min(1.2, moving);
    const rollBody = Math.sin(p.cycle) * 0.035 * Math.min(1, moving);
    trs(_mRoot, p.wx, y + bob, p.wz, 0, p.yaw, 0);
    _mRoot.scale(_v.set(p.scale, p.scale, p.scale));
    trs(_mBody, 0, bob, 0, 0.05, 0, rollBody);
    _mBody.premultiply(_mRoot);
    for (const side of [-1, 1]) {
      const rot = side < 0 ? sw : -sw;
      trs(_mLocal, side * 0.105, 0.7, 0, rot, 0, 0);
      _mOut.multiplyMatrices(_mBody, _mLocal);
      m.legs.setMatrixAt(i * 2 + (side < 0 ? 0 : 1), _mOut);
    }
    for (const side of [-1, 1]) {
      let rot = side < 0 ? -sw * 0.8 : sw * 0.8;
      if (p.photoT > 0) rot = -1.45;
      else if (p.vendor && Math.sin(p.cycle * 5) > 0.6) rot = -2.2;
      rot += side > 0 ? armExtra : 0;
      trs(_mLocal, side * 0.29, 1.28, 0.02, rot, 0, side * -0.12);
      _mOut.multiplyMatrices(_mBody, _mLocal);
      m.arms.setMatrixAt(i * 2 + (side < 0 ? 0 : 1), _mOut);
    }
    _mLocal.makeTranslation(0.0, 1.07, 0.0);
    _mOut.multiplyMatrices(_mBody, _mLocal);
    m.torso.setMatrixAt(i, _mOut);
    trs(_mLocal, 0, 1.56, 0.02, Math.sin(p.cycle * 0.5) * 0.04, Math.sin((this._now || 0) * 0.5 + p.phase) * 0.25, 0);
    _mHead.multiplyMatrices(_mBody, _mLocal);
    m.head.setMatrixAt(i, _mHead);
    m.eyes.setMatrixAt(i, _mHead);
    trs(_mLocal, 0, 0.02, -0.02, 0, 0, 0);
    _mOut.multiplyMatrices(_mHead, _mLocal);
    m.hair.setMatrixAt(i, _mOut);
    if (p.idx.bun >= 0) {
      trs(_mLocal, 0, 0.16, -0.16, 0, 0, 0);
      _mOut.multiplyMatrices(_mHead, _mLocal);
      m.bun.setMatrixAt(p.idx.bun, _mOut);
    }
    if (p.idx.cap >= 0) {
      trs(_mLocal, 0, 0.06, 0.0, 0, 0, 0);
      _mOut.multiplyMatrices(_mHead, _mLocal);
      m.cap.setMatrixAt(p.idx.cap, _mOut);
    }
    if (p.idx.hat >= 0) {
      trs(_mLocal, 0, 0.05, 0.0, 0, 0, 0);
      _mOut.multiplyMatrices(_mHead, _mLocal);
      m.hat.setMatrixAt(p.idx.hat, _mOut);
    }
    if (p.idx.bag >= 0) {
      trs(_mLocal, 0, 1.12, -0.24, 0.08, 0, 0);
      _mOut.multiplyMatrices(_mBody, _mLocal);
      m.bag.setMatrixAt(p.idx.bag, _mOut);
    }
    p._jobHidden = false;
  }

  // Commit all instance matrices once per frame (flush the dirty flag from item writes)
  _flush() {
    const m = this.meshes;
    for (const key of Object.keys(m)) m[key].instanceMatrix.needsUpdate = true;
  }
}
