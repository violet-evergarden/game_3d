import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polarXZ, tangentYaw } from '../game/constants.js';
import { roundedBox } from '../utils/three.js';
import { TAU } from '../utils/math.js';

const SKIN = [0xffd7b5, 0xf1b98f, 0xd99a6c, 0xa86b47, 0xffe0c4];
const HAIR = [0x3b2a20, 0x6b4423, 0xd9a441, 0x1f2937, 0xb4532a, 0x4b5563];
const SHIRTS = [0xff6b6b, 0x18a7a0, 0xffc93c, 0x4ea8f5, 0xa78bfa, 0x53c26b, 0xff9f43, 0xff8fb3, 0xf8fafc];
const PANTS = [0x334155, 0x1e3a8a, 0x6b4f3a, 0x3f4a5c, 0x475569, 0x2f5d50];
const HATS = [0xfff3d9, 0xffd980, 0xef6a5a, 0x4ea8f5];

const matCache = new Map();
function mat(hex, rough = 0.85) {
  const key = `${hex}-${rough}`;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color: hex, roughness: rough }));
  return matCache.get(key);
}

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
  // Eyes merged into a single geometry
  const e1 = new THREE.SphereGeometry(0.026, 8, 6).toNonIndexed();
  e1.translate(-0.065, 0, 0);
  const e2 = new THREE.SphereGeometry(0.026, 8, 6).toNonIndexed();
  e2.translate(0.065, 0, 0);
  const eyes = mergeGeometries([e1, e2], false);
  const bag = roundedBox(0.32, 0.36, 0.16, 0.06, 2);
  // Pre-merged hats (crown + brim) so each hat is a single mesh
  const capCrownM = capCrown.clone().translate(0, 0.15, 0);
  const capBrimM = capBrim.clone().rotateX(0.08).translate(0, 0.1, 0.19);
  const capFull = mergeGeometries([capCrownM.toNonIndexed(), capBrimM.toNonIndexed()], false);
  const hatBrimM2 = hatBrim.clone().translate(0, 0.11, 0);
  const hatCrownM = hatCrown.clone().translate(0, 0.2, 0);
  const hatFull = mergeGeometries([hatBrimM2.toNonIndexed(), hatCrownM.toNonIndexed()], false);
  geos = { leg, arm, torso, head, hair, bun, capCrown, capBrim, hatBrim, hatCrown, capFull, hatFull, eyes, bag };
  return geos;
}

function buildPedestrian(seed, rng) {
  const g = getGeos();
  const skin = mat(SKIN[seed % SKIN.length]);
  const hairMat = mat(HAIR[(seed * 3 + 1) % HAIR.length]);
  const shirtMat = mat(SHIRTS[(seed * 5 + 2) % SHIRTS.length]);
  const pantsMat = mat(PANTS[(seed * 2 + 1) % PANTS.length]);
  const dark = mat(0x1f2530, 0.6);

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Legs (pivot at hip)
  const legL = new THREE.Group();
  legL.position.set(0.105, 0.7, 0);
  const legMeshL = new THREE.Mesh(g.leg, pantsMat);
  legMeshL.castShadow = true;
  legL.add(legMeshL);
  const legR = legL.clone();
  legR.position.x = -0.105;
  body.add(legL, legR);

  // Torso
  const torso = new THREE.Mesh(g.torso, shirtMat);
  torso.position.y = 1.0;
  torso.castShadow = true;
  body.add(torso);

  // Arms (pivot at shoulder)
  const armL = new THREE.Group();
  armL.position.set(0.285, 1.22, 0);
  const armMeshL = new THREE.Mesh(g.arm, shirtMat);
  armMeshL.castShadow = false;
  armL.add(armMeshL);
  armL.rotation.z = 0.12;
  const armR = new THREE.Group();
  armR.position.set(-0.285, 1.22, 0);
  const armMeshR = new THREE.Mesh(g.arm, shirtMat);
  armMeshR.castShadow = false;
  armR.add(armMeshR);
  armR.rotation.z = -0.12;
  body.add(armL, armR);

  // Head + hair / hat
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.47;
  const head = new THREE.Mesh(g.head, skin);
  head.castShadow = true;
  headGroup.add(head);
  const style = seed % 4;
  let hatMatRef = null;
  if (style === 0) {
    const hair = new THREE.Mesh(g.hair, hairMat);
    hair.position.set(0, 0.025, -0.02);
    hair.castShadow = false;
    headGroup.add(hair);
  } else if (style === 1) {
    const hair = new THREE.Mesh(g.hair, hairMat);
    hair.position.set(0, 0.025, -0.02);
    hair.castShadow = false;
    headGroup.add(hair);
    const bun = new THREE.Mesh(g.bun, hairMat);
    bun.position.set(0, 0.13, -0.17);
    headGroup.add(bun);
  } else if (style === 2) {
    const hair = new THREE.Mesh(g.hair, hairMat);
    hair.position.set(0, 0.025, -0.02);
    headGroup.add(hair);
    hatMatRef = mat(HATS[(seed + 1) % HATS.length]);
    const cap = new THREE.Mesh(g.capFull, hatMatRef);
    cap.castShadow = false;
    headGroup.add(cap);
  } else {
    const hair = new THREE.Mesh(g.hair, hairMat);
    hair.position.set(0, 0.02, -0.05);
    headGroup.add(hair);
    hatMatRef = mat(HATS[seed % HATS.length]);
    const hat = new THREE.Mesh(g.hatFull, hatMatRef);
    hat.castShadow = false;
    headGroup.add(hat);
  }
  const eyes = new THREE.Mesh(g.eyes, dark);
  eyes.position.set(0, 0.02, 0.172);
  headGroup.add(eyes);
  body.add(headGroup);

  // Backpack for some
  let bag = null;
  if (seed % 3 === 0) {
    bag = new THREE.Mesh(g.bag, mat(SHIRTS[(seed * 7 + 3) % SHIRTS.length]));
    bag.position.set(0, 1.02, -0.2);
    bag.castShadow = false;
    body.add(bag);
  }

  const s = 0.92 + rng() * 0.16;
  root.scale.setScalar(s);
  return { root, body, legL, legR, armL, armR, headGroup };
}

/**
 * Charming low-poly townsfolk strolling around the island, in the pocket park
 * and along the shopping promenade.
 */
export class Pedestrians {
  constructor(scene, { quality = 'high' } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'Pedestrians';
    scene.add(this.group);
    this.list = [];
    this.quality = quality;
    let seed = 1;
    const rng = () => {
      seed += 0.618;
      return seed - Math.floor(seed);
    };

    // --- Island sidewalk loop walkers ---
    const ringDefs = [
      { a0: 0.3, r: 11.05, dir: 1, speed: 1.08 },
      { a0: 1.45, r: 11.35, dir: -1, speed: 0.95 },
      { a0: 2.4, r: 11.0, dir: 1, speed: 1.18 },
      { a0: 3.5, r: 11.4, dir: -1, speed: 1.0 },
      { a0: 4.35, r: 11.1, dir: 1, speed: 0.9 },
      { a0: 5.4, r: 11.3, dir: -1, speed: 1.12 },
    ];
    for (const d of ringDefs) {
      this._add({
        kind: 'ring',
        ...d,
        y: 0.195,
        scale: 1.0,
        seed: this.list.length + 1,
        rng,
      });
    }

    // --- Park walkers ---
    const aPark = Math.PI / 2 + 0.788;
    const rPark = 49.0;
    const parkY = 0.09;
    this._add({
      kind: 'parkLine',
      aPark, rPark, y: parkY,
      ax: 0.55, az: -11.4,
      bx: -0.35, bz: -4.4,
      speed: 0.95, phase: 0.4,
      seed: 8, rng,
    });
    this._add({
      kind: 'pondLoop',
      aPark, rPark, y: parkY + 0.02,
      cx: 0.9, cz: 2.9, rx: 5.2, rz: 4.0,
      speed: 0.88, phase: 2.2,
      seed: 9, rng,
    });
    this._add({
      kind: 'parkLine',
      aPark, rPark, y: parkY,
      ax: 3.2, az: 8.2,
      bx: -2.4, bz: 9.2,
      speed: 0.78, phase: 2.8,
      seed: 10, rng,
    });

    // --- Promenade strollers (east & south streets) ---
    this._add({
      kind: 'promenade',
      aMid: 0.785, r: 34.35, range: 0.44,
      speed: 1.0, phase: 0.6,
      y: 0.035, seed: 11, rng,
    });
    this._add({
      kind: 'promenade',
      aMid: 1.5 * Math.PI + 0.785, r: 34.35, range: 0.44,
      speed: 0.92, phase: 2.4,
      y: 0.035, seed: 12, rng,
    });
  }

  _add(cfg) {
    const model = buildPedestrian(cfg.seed, cfg.rng);
    this.group.add(model.root);
    const ped = {
      ...cfg,
      ...model,
      yaw: 0,
      cycle: cfg.rng() * TAU,
      curY: cfg.y ?? 0,
      lastX: 0,
      lastZ: 0,
    };
    // initial placement
    if (ped.kind === 'ring') ped._a = ped.a0;
    this._place(ped, 0, true);
    this.list.push(ped);
  }

  _parkToWorld(ped, lx, lz) {
    const sA = Math.sin(ped.aPark);
    const cA = Math.cos(ped.aPark);
    const tx = -sA, tz = -cA; // tangent
    const ox = cA, oz = -sA; // outward
    const cx = cA * ped.rPark;
    const cz = -sA * ped.rPark;
    return [cx + tx * lx + ox * lz, cz + tz * lx + oz * lz];
  }

  _place(ped, t, snap = false) {
    const root = ped.root;
    let x, z, yawTarget, speed = ped.speed;
    if (ped.kind === 'ring') {
      const a = ped.a0 + ped.dir * (ped.speed / ped.r) * t;
      const p = polarXZ(a, ped.r, ped.y);
      x = p.x; z = p.z;
      yawTarget = tangentYaw(a) + (ped.dir > 0 ? 0 : Math.PI);
      ped.curY = ped.y;
    } else if (ped.kind === 'promenade') {
      const osc = Math.sin(t * (ped.speed / (ped.r * ped.range)) + ped.phase);
      const a = ped.aMid + osc * ped.range;
      const p = polarXZ(a, ped.r, ped.y);
      x = p.x; z = p.z;
      const sign = Math.cos(t * (ped.speed / (ped.r * ped.range)) + ped.phase) >= 0 ? 1 : -1;
      yawTarget = tangentYaw(a) + (sign > 0 ? 0 : Math.PI);
      ped.curY = ped.y;
    } else if (ped.kind === 'parkLine') {
      const w = ped.speed / (Math.hypot(ped.bx - ped.ax, ped.bz - ped.az) || 1);
      const ph = t * w + ped.phase;
      const k = 0.5 + 0.5 * Math.sin(ph);
      const lx = ped.ax + (ped.bx - ped.ax) * k;
      const lz = ped.az + (ped.bz - ped.az) * k;
      const [wx, wz] = this._parkToWorld(ped, lx, lz);
      x = wx; z = wz;
      const sign = Math.cos(ph) >= 0 ? 1 : -1;
      const dx = (ped.bx - ped.ax) * sign;
      const dz = (ped.bz - ped.az) * sign;
      const sA = Math.sin(ped.aPark), cA = Math.cos(ped.aPark);
      const vx = -sA * dx + cA * dz;
      const vz = -cA * dx - sA * dz;
      yawTarget = Math.atan2(vx, vz);
      const moveK = Math.abs(Math.cos(ph));
      ped.curY = ped.y + Math.abs(Math.sin(t * 1.2 + ped.phase)) * 0.01;
      ped.walkAmp = Math.min(1, moveK * 2.2);
    } else if (ped.kind === 'pondLoop') {
      const ph = t * (ped.speed / 4.6) + ped.phase;
      const lx = ped.cx + Math.cos(ph) * ped.rx;
      const lz = ped.cz + Math.sin(ph) * ped.rz;
      const [wx, wz] = this._parkToWorld(ped, lx, lz);
      x = wx; z = wz;
      const dx = -Math.sin(ph) * ped.rx;
      const dz = Math.cos(ph) * ped.rz;
      const sA = Math.sin(ped.aPark), cA = Math.cos(ped.aPark);
      const vx = -sA * dx + cA * dz;
      const vz = -cA * dx - sA * dz;
      yawTarget = Math.atan2(vx, vz);
      ped.curY = ped.y;
    }
    root.position.set(x, ped.curY, z);
    if (snap) {
      ped.yaw = yawTarget;
    } else {
      let diff = yawTarget - ped.yaw;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      ped.yaw += diff * 0.14;
    }
    root.rotation.y = ped.yaw;

    // Walk cycle
    const moving = ped.kind === 'ring' || ped.kind === 'promenade' ? 1 : ped.walkAmp || 1;
    ped.cycle += ped.speed * 4.1 * moving * (snap ? 0 : 1 / 60);
    const sw = Math.sin(ped.cycle) * 0.58 * moving;
    ped.legL.rotation.x = sw;
    ped.legR.rotation.x = -sw;
    ped.armL.rotation.x = -sw * 0.8;
    ped.armR.rotation.x = sw * 0.8;
    const bob = Math.abs(Math.sin(ped.cycle)) * 0.045 * moving;
    ped.body.position.y = bob;
    ped.body.rotation.z = Math.sin(ped.cycle) * 0.035 * moving;
    ped.body.rotation.x = 0.05;
    ped.headGroup.rotation.z = -Math.sin(ped.cycle) * 0.03 * moving;
    ped.lastX = x;
    ped.lastZ = z;
    ped.yawTarget = yawTarget;
  }

  update(dt, elapsed) {
    for (const ped of this.list) {
      if (ped.kind === 'ring') {
        ped._a += ped.dir * (ped.speed / ped.r) * dt;
        const p = polarXZ(ped._a, ped.r, ped.y);
        const sw = Math.sin((ped.cycle += ped.speed * 4.1 * dt)) * 0.58;
        ped.root.position.set(p.x, ped.y + Math.abs(Math.sin(ped.cycle)) * 0.045, p.z);
        ped.yaw = tangentYaw(ped._a) + (ped.dir > 0 ? 0 : Math.PI);
        ped.root.rotation.y = ped.yaw;
        ped.legL.rotation.x = sw;
        ped.legR.rotation.x = -sw;
        ped.armL.rotation.x = -sw * 0.8;
        ped.armR.rotation.x = sw * 0.8;
        ped.body.position.y = Math.abs(Math.sin(ped.cycle)) * 0.045;
        ped.body.rotation.z = Math.sin(ped.cycle) * 0.035;
        ped.body.rotation.x = 0.05;
        ped.headGroup.rotation.z = -Math.sin(ped.cycle) * 0.03;
      } else {
        this._place(ped, elapsed, false);
      }
    }
  }
}
