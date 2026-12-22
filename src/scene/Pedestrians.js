import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox } from '../utils/three.js';
import { TAU, wrapAngle, damp } from '../utils/math.js';
import { BLOCK_CENTERS } from '../game/cityLayout.js';
import { groundHeightAt, isCityWalkable, WALK_BLOCKERS, WALK_CIRCLES, TREE_TRUNKS, CITY_HALF } from '../game/walkArea.js';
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

const _zero = new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001);
const _cells = new Array(9);

// 4.14 perf: constant-angle trig precomputed once (body pitch, bag tilt, arm/umbrella roll).
const C005 = Math.cos(0.05), S005 = Math.sin(0.05);
const C008 = Math.cos(0.08), S008 = Math.sin(0.08);
const C012 = Math.cos(0.12), S012 = Math.sin(0.12);
const CHAT_R2 = 1.35 * 1.35;
const SENSE_R2 = 3.4 * 3.4;
const SPRINT_R2 = 1.6 * 1.6;

// 4.14 perf: write affine instance matrices straight into the InstancedMesh buffer
// (same column-major 16-float layout as Matrix4.compose / setMatrixAt, without the
// Euler→Quaternion→Matrix4 chain or intermediate matrices per body part).
// Columns are passed as (col0 xyz, col1 xyz, col2 xyz, translation xyz).
function writeAffine(mesh, idx, r00, r10, r20, r01, r11, r21, r02, r12, r22, tx, ty, tz) {
  const a = mesh.instanceMatrix.array;
  const o = idx << 4;
  a[o] = r00; a[o + 1] = r10; a[o + 2] = r20; a[o + 3] = 0;
  a[o + 4] = r01; a[o + 5] = r11; a[o + 6] = r21; a[o + 7] = 0;
  a[o + 8] = r02; a[o + 9] = r12; a[o + 10] = r22; a[o + 11] = 0;
  a[o + 12] = tx; a[o + 13] = ty; a[o + 14] = tz; a[o + 15] = 1;
}

// mesh[idx] = Body * (T(lx,ly,lz) * Rx(rx)); cr = cos(rx), sr = sin(rx)
function writePartRx(mesh, idx, b00, b10, b20, b01, b11, b21, b02, b12, b22, bx, by, bz, lx, ly, lz, cr, sr) {
  writeAffine(mesh, idx,
    b00, b10, b20,
    cr * b01 + sr * b02, cr * b11 + sr * b12, cr * b21 + sr * b22,
    -sr * b01 + cr * b02, -sr * b11 + cr * b12, -sr * b21 + cr * b22,
    bx + b00 * lx + b01 * ly + b02 * lz,
    by + b10 * lx + b11 * ly + b12 * lz,
    bz + b20 * lx + b21 * ly + b22 * lz);
}

// mesh[idx] = Body * (T(lx,ly,lz) * Rx(rx) * Rz(rz)); cr/sr = cos/sin(rx), cz/sz = cos/sin(rz)
function writePartRxRz(mesh, idx, b00, b10, b20, b01, b11, b21, b02, b12, b22, bx, by, bz, lx, ly, lz, cr, sr, cz, sz) {
  const v0x = cz, v0y = cr * sz, v0z = sr * sz;
  const v1x = -sz, v1y = cr * cz, v1z = sr * cz;
  const v2y = -sr, v2z = cr; // v2x = 0
  writeAffine(mesh, idx,
    v0x * b00 + v0y * b01 + v0z * b02, v0x * b10 + v0y * b11 + v0z * b12, v0x * b20 + v0y * b21 + v0z * b22,
    v1x * b00 + v1y * b01 + v1z * b02, v1x * b10 + v1y * b11 + v1z * b12, v1x * b20 + v1y * b21 + v1z * b22,
    v2y * b01 + v2z * b02, v2y * b11 + v2z * b12, v2y * b21 + v2z * b22,
    bx + b00 * lx + b01 * ly + b02 * lz,
    by + b10 * lx + b11 * ly + b12 * lz,
    bz + b20 * lx + b21 * ly + b22 * lz);
}

const BL = BLOCK_CENTERS;
const O = 10.7;

// 4.14 perf: 1 m "guaranteed walkable" grid over the inner city. A cell is safe when
// every point inside it is at least WG_R away from every blocker / circle /
// tree trunk and from the city edge, and is not in the outer districts / connector /
// pier (all of which start well east of the grid). safe ⟹ isCityWalkable() is true
// for any pedestrian radius ≤ 0.3, so _move() skips the ~300-shape exact scan.
const WG_CELL = 1;
const WG_MIN = -116;
const WG_N = 232; // 1 m cells covering [-116, 116) → inner city (±115.6)
const WG_R = 0.32;
const _walkBlocked = new Uint8Array(WG_N * WG_N);
{
  const limit = CITY_HALF - WG_R;
  for (let ix = 0; ix < WG_N; ix++) {
    const x0 = WG_MIN + ix * WG_CELL, x1 = x0 + WG_CELL;
    if (x1 >= limit || x0 <= -limit) for (let iz = 0; iz < WG_N; iz++) _walkBlocked[ix * WG_N + iz] = 1;
  }
  for (let iz = 0; iz < WG_N; iz++) {
    const z0 = WG_MIN + iz * WG_CELL, z1 = z0 + WG_CELL;
    if (z1 >= limit || z0 <= -limit) for (let ix = 0; ix < WG_N; ix++) _walkBlocked[ix * WG_N + iz] = 1;
  }
  const markRect = (x0, x1, z0, z1) => {
    const ix0 = Math.max(0, Math.floor((x0 - WG_MIN) / WG_CELL));
    const ix1 = Math.min(WG_N - 1, Math.floor((x1 - WG_MIN) / WG_CELL));
    const iz0 = Math.max(0, Math.floor((z0 - WG_MIN) / WG_CELL));
    const iz1 = Math.min(WG_N - 1, Math.floor((z1 - WG_MIN) / WG_CELL));
    for (let ix = ix0; ix <= ix1; ix++) {
      const row = ix * WG_N;
      for (let iz = iz0; iz <= iz1; iz++) _walkBlocked[row + iz] = 1;
    }
  };
  for (let i = 0; i < WALK_BLOCKERS.length; i++) {
    const r = WALK_BLOCKERS[i];
    markRect(r.x0 - WG_R, r.x1 + WG_R, r.z0 - WG_R, r.z1 + WG_R);
  }
  for (let i = 0; i < WALK_CIRCLES.length; i++) {
    const c = WALK_CIRCLES[i], rr = c.r + WG_R;
    markRect(c.x - rr, c.x + rr, c.z - rr, c.z + rr);
  }
  for (let i = 0; i < TREE_TRUNKS.length; i++) {
    const c = TREE_TRUNKS[i], rr = c.r + WG_R;
    markRect(c.x - rr, c.x + rr, c.z - rr, c.z + rr);
  }
}

function canWalkFast(x, z, radius) {
  if (radius > 0.3) return false;
  const fx = x - WG_MIN, fz = z - WG_MIN;
  if (fx < 0 || fx >= WG_N || fz < 0 || fz >= WG_N) return false;
  const ix = fx | 0, iz = fz | 0;
  return _walkBlocked[ix * WG_N + iz] === 0;
}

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
    this._meshList = Object.values(this.meshes);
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
    if (canWalkFast(nx, nz, radius) || isCityWalkable(nx, nz, radius, p.wy || 0)) { p.wx = nx; p.wz = nz; return true; }
    if (canWalkFast(nx, p.wz, radius) || isCityWalkable(nx, p.wz, radius, p.wy || 0)) { p.wx = nx; return true; }
    if (canWalkFast(p.wx, nz, radius) || isCityWalkable(p.wx, nz, radius, p.wy || 0)) { p.wz = nz; return true; }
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
    const list = this.list;
    const count = list.length;
    const cars = ctx.cars || game?.spawn?.cars || null;
    const t = elapsed;
    const chasingFoot = wanted > 0 && player && player.mode === 'foot' && !player.ride && !playerInside && !game?.dying;
    const sprinting = Boolean(player && !playerInside && Math.abs(player.speed || 0) > 6.2 && !game?.vehicle);
    const nightHide = night > 0.66;

    // 4.3: 4 m numeric-key NPC grid for separation & small talk (replaces two O(N²) full-list scans)
    // 4.14: only clear the cells used last frame instead of iterating every historical cell.
    const pedGrid = this._pedGrid || (this._pedGrid = new Map());
    const pedUsed = this._pedUsed || (this._pedUsed = []);
    for (let u = 0; u < pedUsed.length; u++) pedGrid.get(pedUsed[u]).length = 0;
    pedUsed.length = 0;
    for (let j = 0; j < count; j++) {
      const o = list[j];
      if (o.hidden) continue;
      const key = (Math.floor(o.wx / 4) + 512) * 1024 + (Math.floor(o.wz / 4) + 512);
      let arr = pedGrid.get(key);
      if (!arr) { arr = []; pedGrid.set(key, arr); }
      if (arr.length === 0) pedUsed.push(key);
      arr.push(j);
    }

    // 4.3: coarse 8 m car buckets so each pedestrian's traffic check is O(1) even with 100+ cars
    let carBuckets = null;
    if (cars && cars.length > 12) {
      carBuckets = this._carBuckets || (this._carBuckets = new Map());
      const carUsed = this._carUsed || (this._carUsed = []);
      for (let u = 0; u < carUsed.length; u++) carBuckets.get(carUsed[u]).length = 0;
      carUsed.length = 0;
      for (let ci = 0; ci < cars.length; ci++) {
        const c = cars[ci];
        if (!c.active || c.skidded) continue;
        const key = (Math.floor(c.x / 8) + 512) * 1024 + (Math.floor(c.z / 8) + 512);
        let arr = carBuckets.get(key);
        if (!arr) { arr = []; carBuckets.set(key, arr); }
        if (arr.length === 0) carUsed.push(key);
        arr.push(c);
      }
    }

    for (let k = 0; k < count; k++) {
      const p = list[k];
      const i = p.item;
      if (p.hitCd > 0) p.hitCd -= dt;
      if (p.chatCd > 0) p.chatCd -= dt;
      // Night / schedule: NPCScheduleManager decides for ambient & night-only NPCs
      const hideNow = p.schedHidden !== undefined ? p.schedHidden : (p.homeNight && nightHide);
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
      p.wy = groundHeightAt(p.wx, p.wz, p.wy || 0);
      const y = p.wy;

      // ---------- 4.1 city jobs: hailing / boarding / leaving passengers (JobsManager) ----------
      if (p.jobState) {
        if (p.jobState === 'hailing') {
          if (player) {
            const hdx = player.x - p.wx, hdz = player.z - p.wz;
            targetYaw = hdx * hdx + hdz * hdz < 900 ? Math.atan2(hdx, hdz) : Math.PI * 0.12 + Math.sin(t * 0.7 + p.phase) * 0.4;
          } else targetYaw = Math.PI * 0.12 + Math.sin(t * 0.7 + p.phase) * 0.4;
          p.yaw += wrapAngle(targetYaw - p.yaw) * Math.min(1, dt * 6);
          p.holdUmb = rain > 0.3 && p.outdoor;
          // wave the arm high to flag down the taxi
          this._placeItem(p, i, y, 0.12, 0.55 + Math.sin(t * 9 + p.phase) * 0.55, true);
          if (p.holdUmb || p._umbOn) this._updateUmbrella(p, i, y, dt);
          continue;
        }
        if (p.jobState === 'boarding' || p.jobState === 'leaving') {
          const tgt = p.jobTarget;
          if (tgt) {
            const dx = tgt.x - p.wx, dz = tgt.z - p.wz;
            const d = Math.sqrt(dx * dx + dz * dz);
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
          if (p._umbOn) this._updateUmbrella(p, i, y, dt);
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
        if (chasingFoot) {
          const dx = player.x - p.wx, dz = player.z - p.wz;
          const dist = Math.sqrt(dx * dx + dz * dz);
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
        const al = Math.sqrt(ax * ax + az * az) || 1;
        ax = ax / al + Math.sin(t * 3 + p.phase) * 0.25;
        az = az / al + Math.cos(t * 3 + p.phase) * 0.25;
        const fl = Math.sqrt(ax * ax + az * az) || 1;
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
        if (p._umbOn) this._updateUmbrella(p, i, y, dt);
        continue;
      }

      // ---------- static roles: vendors, standing guards, paused tourists ----------
      if (p.static) {
        if (player) {
          const sdx = player.x - p.wx, sdz = player.z - p.wz;
          if (sdx * sdx + sdz * sdz < SENSE_R2) targetYaw = Math.atan2(sdx, sdz);
          else targetYaw = Math.PI * 0.15 + Math.sin(t * 0.4 + p.phase) * 0.7;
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
        if (p.holdUmb || p._umbOn) this._updateUmbrella(p, i, y, dt);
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
        if (p.holdUmb || p._umbOn) this._updateUmbrella(p, i, y, dt);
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
        if (p._umbOn) this._updateUmbrella(p, i, y, dt);
        continue;
      }
      // obstacle / traffic pause
      if (p.pauseT > 0) {
        p.pauseT -= dt;
        p.cycle += dt * 1.2;
        this._placeItem(p, i, y, 0.1, 0, true);
        if (p._umbOn) this._updateUmbrella(p, i, y, dt);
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
          for (let ci = 0; ci < cars.length; ci++) {
            const c = cars[ci];
            if (!c.active || c.skidded) continue;
            if (Math.abs(c.x - ax) > 4 || Math.abs(c.z - az) > 4) continue;
            blockedByCar = true;
            break;
          }
        }
        if (blockedByCar) p.pauseT = 0.45;
        if (p.pauseT > 0) {
          this._placeItem(p, i, y, 0.1, 0, true);
          if (p.holdUmb || p._umbOn) this._updateUmbrella(p, i, y, dt);
          continue;
        }
      }

      // ---------- walk the waypoint route ----------
      const pts = p.pts;
      const wp = pts[p.seg];
      let dx = wp[0] - p.wx, dz = wp[1] - p.wz;
      let dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 0.45) {
        this._advanceWaypoint(p);
        const nw = pts.length === 1 ? pts[0] : pts[p.seg];
        dx = nw[0] - p.wx; dz = nw[1] - p.wz;
        dist = Math.sqrt(dx * dx + dz * dz) || 1;
      }
      // rain: walk faster with an umbrella
      p.holdUmb = rain > 0.28;
      const sp = p.baseSpeed * (p.holdUmb ? 1.22 : 1) * (p.role === 'shopper' ? 1.05 : 1);
      const step = Math.min(dist, sp * dt);
      // separation from other NPCs (avoid stacking) — 3×3 neighbour cells only
      // 4.14: resolve the 9 neighbour cells once and reuse them for small talk below.
      let sx = 0, sz = 0;
      const cgx = Math.floor(p.wx / 4), cgz = Math.floor(p.wz / 4);
      const baseKey = (cgx + 511) * 1024 + (cgz + 511);
      let cellCount = 0;
      for (let gx = 0; gx < 3; gx++) {
        const rowKey = baseKey + gx * 1024;
        for (let gz = 0; gz < 3; gz++) {
          const cell = pedGrid.get(rowKey + gz);
          if (cell && cell.length) _cells[cellCount++] = cell;
        }
      }
      for (let ci = 0; ci < cellCount; ci++) {
        const cell = _cells[ci];
        for (let ai = 0; ai < cell.length; ai++) {
          const j = cell[ai];
          if (j === k) continue;
          const o = list[j];
          if (o.hidden) continue;
          const ox = p.wx - o.wx, oz = p.wz - o.wz;
          if (ox > 0.8 || ox < -0.8 || oz > 0.8 || oz < -0.8) continue;
          const od = ox * ox + oz * oz;
          if (od > 0.0001 && od < 0.42) { const ol = Math.sqrt(od); sx += (ox / ol) * (0.65 - ol); sz += (oz / ol) * (0.65 - ol); }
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
        chatScan: for (let ci = 0; ci < cellCount; ci++) {
          const cell = _cells[ci];
          for (let ai = 0; ai < cell.length; ai++) {
            const j = cell[ai];
            if (j === k) continue;
            const o = list[j];
            if (o.hidden || o.chatT > 0 || o.static || o.officer || o.guard) continue;
            const ox = o.wx - p.wx, oz = o.wz - p.wz;
            if (ox > 1.35 || ox < -1.35 || oz > 1.35 || oz < -1.35) continue;
            if (ox * ox + oz * oz >= CHAT_R2) continue;
            if (o.chatCd > 0) continue;
            if (Math.random() < 0.02) {
              p.chatT = 1.9; o.chatT = 1.9; p.chatWith = o; o.chatWith = p; p.chatCd = 8; o.chatCd = 8;
              break chatScan;
            }
          }
        }
      }
      // react to a sprinting pelican rushing past
      if (sprinting && p.chatT <= 0) {
        const pdx = player.x - p.wx, pdz = player.z - p.wz;
        if (pdx * pdx + pdz * pdz < SPRINT_R2) p.fleeT = Math.max(p.fleeT, 0.8);
      }
      this._placeItem(p, i, y, moving, 0, true);
      if (p.holdUmb || p._umbOn) this._updateUmbrella(p, i, y, dt);
    }

    // ---- cyclists ----
    const cyclists = this.cyclists;
    for (let ci = 0; ci < cyclists.length; ci++) {
      const c = cyclists[ci];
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
      // T(wx+0.26, y+1.02, wz+0.04) * Ry(yaw) * Rz(0.08)
      const cyaw = Math.cos(p.yaw), syaw = Math.sin(p.yaw);
      writeAffine(um, i,
        cyaw * C008, S008, -syaw * C008,
        -cyaw * S008, C008, syaw * S008,
        syaw, 0, cyaw,
        p.wx + 0.26, y + 1.02, p.wz + 0.04);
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

  _placeItem(p, i, y, moving, armExtra, _commit) {
    const m = this.meshes;
    const cyc = p.cycle;
    const sinC = Math.sin(cyc);
    const mm = moving < 1 ? moving : 1;
    const sw = sinC * 0.56 * mm;
    const bob = (sinC < 0 ? -sinC : sinC) * 0.045 * (moving < 1.2 ? moving : 1.2);
    const roll = sinC * 0.035 * mm;

    // Body world matrix = T(wx, y+bob, wz) * Ry(yaw) * S(scale) * T(0,bob,0) * Rx(0.05) * Rz(roll)
    const s = p.scale;
    const yaw = p.yaw;
    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    const sr = Math.sin(roll), cr = Math.cos(roll);
    // columns of Rx(0.05) * Rz(roll)
    const b00 = cr, b10 = C005 * sr, b20 = S005 * sr;
    const b01 = -sr, b11 = C005 * cr, b21 = S005 * cr;
    const b02 = 0, b12 = -S005, b22 = C005;
    // columns of s * Ry(yaw) * (Rx(0.05) * Rz(roll))
    const r00 = s * (cyaw * b00 + syaw * b20), r10 = s * b10, r20 = s * (-syaw * b00 + cyaw * b20);
    const r01 = s * (cyaw * b01 + syaw * b21), r11 = s * b11, r21 = s * (-syaw * b01 + cyaw * b21);
    const r02 = s * (cyaw * b02 + syaw * b22), r12 = s * b12, r22 = s * (-syaw * b02 + cyaw * b22);
    const bx = p.wx, by = y + bob + s * bob, bz = p.wz;
    const i2 = i << 1;

    // legs (left rot = +sw, right rot = -sw)
    const cl = Math.cos(sw), sl = Math.sin(sw);
    writePartRx(m.legs, i2, r00, r10, r20, r01, r11, r21, r02, r12, r22, bx, by, bz, -0.105, 0.7, 0, cl, sl);
    writePartRx(m.legs, i2 + 1, r00, r10, r20, r01, r11, r21, r02, r12, r22, bx, by, bz, 0.105, 0.7, 0, cl, -sl);

    // arms (left rz = +0.12, right rz = -0.12)
    let armL = -sw * 0.8, armR = sw * 0.8;
    if (p.photoT > 0) { armL = -1.45; armR = -1.45; }
    else if (p.vendor && Math.sin(cyc * 5) > 0.6) { armL = -2.2; armR = -2.2; }
    armR += armExtra;
    writePartRxRz(m.arms, i2, r00, r10, r20, r01, r11, r21, r02, r12, r22, bx, by, bz, -0.29, 1.28, 0.02, Math.cos(armL), Math.sin(armL), C012, S012);
    writePartRxRz(m.arms, i2 + 1, r00, r10, r20, r01, r11, r21, r02, r12, r22, bx, by, bz, 0.29, 1.28, 0.02, Math.cos(armR), Math.sin(armR), C012, -S012);

    // torso (translation only)
    writeAffine(m.torso, i, r00, r10, r20, r01, r11, r21, r02, r12, r22,
      bx + r01 * 1.07, by + r11 * 1.07, bz + r21 * 1.07);

    // head: local Euler(rx, ry, 0) = Rx(rx) * Ry(ry); eyes share the head matrix
    const hRx = Math.sin(cyc * 0.5) * 0.04;
    const hRy = Math.sin((this._now || 0) * 0.5 + p.phase) * 0.25;
    const hcx = Math.cos(hRx), hsx = Math.sin(hRx);
    const hcy = Math.cos(hRy), hsy = Math.sin(hRy);
    const v0x = hcy, v0y = hsx * hsy, v0z = -hcx * hsy;
    const v1y = hcx, v1z = hsx;
    const v2x = hsy, v2y = -hsx * hcy, v2z = hcx * hcy;
    const h00 = v0x * r00 + v0y * r01 + v0z * r02, h10 = v0x * r10 + v0y * r11 + v0z * r12, h20 = v0x * r20 + v0y * r21 + v0z * r22;
    const h01 = v1y * r01 + v1z * r02, h11 = v1y * r11 + v1z * r12, h21 = v1y * r21 + v1z * r22;
    const h02 = v2x * r00 + v2y * r01 + v2z * r02, h12 = v2x * r10 + v2y * r11 + v2z * r12, h22 = v2x * r20 + v2y * r21 + v2z * r22;
    const hX = bx + r01 * 1.56 + r02 * 0.02, hY = by + r11 * 1.56 + r12 * 0.02, hZ = bz + r21 * 1.56 + r22 * 0.02;
    writeAffine(m.head, i, h00, h10, h20, h01, h11, h21, h02, h12, h22, hX, hY, hZ);
    writeAffine(m.eyes, i, h00, h10, h20, h01, h11, h21, h02, h12, h22, hX, hY, hZ);
    // hair (local 0, 0.02, -0.02)
    writeAffine(m.hair, i, h00, h10, h20, h01, h11, h21, h02, h12, h22,
      hX + h01 * 0.02 - h02 * 0.02, hY + h11 * 0.02 - h12 * 0.02, hZ + h21 * 0.02 - h22 * 0.02);
    const ix = p.idx;
    if (ix.bun >= 0) {
      writeAffine(m.bun, ix.bun, h00, h10, h20, h01, h11, h21, h02, h12, h22,
        hX + h01 * 0.16 - h02 * 0.16, hY + h11 * 0.16 - h12 * 0.16, hZ + h21 * 0.16 - h22 * 0.16);
    }
    if (ix.cap >= 0) {
      writeAffine(m.cap, ix.cap, h00, h10, h20, h01, h11, h21, h02, h12, h22,
        hX + h01 * 0.06, hY + h11 * 0.06, hZ + h21 * 0.06);
    }
    if (ix.hat >= 0) {
      writeAffine(m.hat, ix.hat, h00, h10, h20, h01, h11, h21, h02, h12, h22,
        hX + h01 * 0.05, hY + h11 * 0.05, hZ + h21 * 0.05);
    }
    if (ix.bag >= 0) {
      writePartRx(m.bag, ix.bag, r00, r10, r20, r01, r11, r21, r02, r12, r22, bx, by, bz, 0, 1.12, -0.24, C008, S008);
    }
    p._jobHidden = false;
  }

  // Commit all instance matrices once per frame (flush the dirty flag from item writes)
  _flush() {
    const list = this._meshList;
    for (let i = 0; i < list.length; i++) list[i].instanceMatrix.needsUpdate = true;
  }
}
