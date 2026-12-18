import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox } from '../utils/three.js';
import { TAU, wrapAngle, damp } from '../utils/math.js';
import { BLOCK_CENTERS } from '../game/cityLayout.js';
import { groundHeightAt } from '../game/walkArea.js';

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
  // Eyes merged into a single geometry
  const e1 = new THREE.SphereGeometry(0.026, 8, 6).toNonIndexed();
  e1.translate(-0.065, 0, 0);
  const e2 = new THREE.SphereGeometry(0.026, 8, 6).toNonIndexed();
  e2.translate(0.065, 0, 0);
  const eyes = mergeGeometries([e1, e2], false);
  const bag = roundedBox(0.32, 0.36, 0.16, 0.06, 2);
  // Pre-merged hats (crown + brim) so each hat is a single geometry
  const capCrownM = capCrown.clone().translate(0, 0.15, 0);
  const capBrimM = capBrim.clone().rotateX(0.08).translate(0, 0.1, 0.19);
  const capFull = mergeGeometries([capCrownM.toNonIndexed(), capBrimM.toNonIndexed()], false);
  const hatBrimM2 = hatBrim.clone().translate(0, 0.11, 0);
  const hatCrownM = hatCrown.clone().translate(0, 0.2, 0);
  const hatFull = mergeGeometries([hatBrimM2.toNonIndexed(), hatCrownM.toNonIndexed()], false);
  geos = { leg, arm, torso, head, hair, bun, capFull, hatFull, eyes, bag };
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
const _s1 = new THREE.Vector3(1, 1, 1);
const _one = new THREE.Vector3(1, 1, 1);

function trs(out, x, y, z, rx, ry, rz) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return out.compose(_v.set(x, y, z), _q, _one);
}

/**
 * Charming low-poly townsfolk strolling along block sidewalks and park paths.
 * Every body part is an InstancedMesh with per-instance colour, so all ten
 * pedestrians together cost only ~10 draw calls and 1 material.
 */
export class Pedestrians {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Pedestrians';
    scene.add(this.group);
    const g = getGeos();
    this.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

    let seed = 1;
    const rng = () => {
      seed += 0.618;
      return seed - Math.floor(seed);
    };
    const B = BLOCK_CENTERS;
    const o = 10.7;
    const defs = [
      { ax: B[0] - 7.4, az: B[0] - o, bx: B[0] + 7.4, bz: B[0] - o, y: 0.2, speed: 1.05, phase: 0.3 },
      { ax: B[1] + o, az: B[0] - 7.4, bx: B[1] + o, bz: B[0] + 7.4, y: 0.2, speed: 0.95, phase: 2.1 },
      { ax: B[2] - 7.4, az: B[0] + o, bx: B[2] + 7.4, bz: B[0] + o, y: 0.2, speed: 1.12, phase: 4.0 },
      { ax: B[3] - o, az: B[0] - 7.4, bx: B[3] - o, bz: B[0] + 7.4, y: 0.2, speed: 0.9, phase: 1.2 },
      { ax: B[0] + o, az: B[1] - 7.4, bx: B[0] + o, bz: B[1] + 7.4, y: 0.2, speed: 1.0, phase: 3.3 },
      // Central park paths (walking through the flower-lined park)
      { ax: 11.2, az: 13.4, bx: 22.8, bz: 13.4, y: 0.28, speed: 0.8, phase: 0.4 },
      { ax: 20.6, az: 11.2, bx: 20.6, bz: 22.8, y: 0.28, speed: 0.78, phase: 2.4 },
      { ax: B[3] - 7.4, az: B[2] - o, bx: B[3] + 7.4, bz: B[2] - o, y: 0.2, speed: 1.08, phase: 5.1 },
      { ax: B[0] - 7.4, az: B[3] + o, bx: B[0] + 7.4, bz: B[3] + o, y: 0.2, speed: 0.92, phase: 0.9 },
      { ax: B[3] - o, az: B[3] - 7.4, bx: B[3] - o, bz: B[3] + 7.4, y: 0.2, speed: 1.06, phase: 2.8 },
    ];
    const n = defs.length;
    const make = (geo, count, castShadow) => {
      const mesh = new THREE.InstancedMesh(geo, this.material, count);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    const styles = defs.map((_, i) => (i + 1) % 4);
    const bunCount = styles.filter((s) => s === 1).length;
    const capCount = styles.filter((s) => s === 2).length;
    const hatCount = styles.filter((s) => s === 3).length;
    const bagCount = defs.map((_, i) => i + 1).filter((s) => s % 3 === 0).length;
    this.meshes = {
      legs: make(g.leg, n * 2, true),
      arms: make(g.arm, n * 2, false),
      torso: make(g.torso, n, true),
      head: make(g.head, n, true),
      hair: make(g.hair, n, false),
      eyes: make(g.eyes, n, false),
      bun: make(g.bun, Math.max(1, bunCount), false),
      cap: make(g.capFull, Math.max(1, capCount), false),
      hat: make(g.hatFull, Math.max(1, hatCount), false),
      bag: make(g.bag, Math.max(1, bagCount), false),
    };
    // Hide unused optional instances
    const hidden = new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001);
    const m = this.meshes;
    for (let i = bunCount; i < m.bun.count; i++) m.bun.setMatrixAt(i, hidden);
    for (let i = capCount; i < m.cap.count; i++) m.cap.setMatrixAt(i, hidden);
    for (let i = hatCount; i < m.hat.count; i++) m.hat.setMatrixAt(i, hidden);
    for (let i = bagCount; i < m.bag.count; i++) m.bag.setMatrixAt(i, hidden);

    const col = new THREE.Color();
    const setC = (mesh, idx, hex) => mesh.setColorAt(idx, col.setHex(hex));
    let bi = 0;
    let ci = 0;
    let hi = 0;
    let bgi = 0;
    this.list = [];
    defs.forEach((d, i) => {
      const s = i + 1;
      const skinHex = SKIN[s % SKIN.length];
      const hairHex = HAIR[(s * 3 + 1) % HAIR.length];
      const shirtHex = SHIRTS[(s * 5 + 2) % SHIRTS.length];
      const pantsHex = PANTS[(s * 2 + 1) % PANTS.length];
      setC(m.legs, i * 2, pantsHex); setC(m.legs, i * 2 + 1, pantsHex);
      setC(m.arms, i * 2, shirtHex); setC(m.arms, i * 2 + 1, shirtHex);
      setC(m.torso, i, shirtHex);
      setC(m.head, i, skinHex);
      setC(m.hair, i, hairHex);
      setC(m.eyes, i, DARK);
      const style = styles[i];
      const idx = { bun: -1, cap: -1, hat: -1, bag: -1 };
      if (style === 1) { idx.bun = bi; setC(m.bun, bi++, hairHex); }
      else if (style === 2) { idx.cap = ci; setC(m.cap, ci++, HATS[(s + 1) % HATS.length]); }
      else if (style === 3) { idx.hat = hi; setC(m.hat, hi++, HATS[s % HATS.length]); }
      if (s === 3 || s === 6 || s === 9) { idx.bag = bgi; setC(m.bag, bgi++, SHIRTS[(s * 7 + 3) % SHIRTS.length]); }
      const scale = 0.92 + rng() * 0.16;
      const p = { ...d, yaw: 0, cycle: rng() * TAU, scale, style, idx, item: i, wx: 0, wz: 0, wy: d.y, fleeT: 0, hitCd: 0 };
      p.yaw = Math.atan2(d.bx - d.ax, d.bz - d.az);
      const len0 = Math.hypot(d.bx - d.ax, d.bz - d.az) || 1;
      const k0 = 0.5 - 0.5 * Math.cos(p.phase);
      p.wx = p.ax + (d.bx - d.ax) * k0;
      p.wz = p.az + (d.bz - d.az) * k0;
      this.list.push(p);
    });
    for (const mesh of Object.values(this.meshes)) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.update(0, 0);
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
      if (p.hitCd > 0) continue;
      const dx = p.wx - x;
      const dz = p.wz - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  update(dt, elapsed, player = null) {
    const m = this.meshes;
    for (const p of this.list) {
      const i = p.item;
      if (p.hitCd > 0) p.hitCd -= dt;
      let x;
      let z;
      let y = p.y;
      let moving;
      if (p.fleeT > 0) {
        // panic: sprint away from the threat, dodging around buildings
        p.fleeT -= dt;
        const tx = player ? player.x : p.wx - Math.sin(p.yaw);
        const tz = player ? player.z : p.wz - Math.cos(p.yaw);
        const ax = p.wx - tx;
        const az = p.wz - tz;
        const al = Math.hypot(ax, az) || 1;
        const fx = ax / al + Math.sin(elapsed * 3 + p.phase) * 0.25;
        const fz = az / al + Math.cos(elapsed * 3 + p.phase) * 0.25;
        const fl = Math.hypot(fx, fz) || 1;
        const step = 5.4 * dt;
        let nx = Math.max(-112, Math.min(112, p.wx + (fx / fl) * step));
        let nz = Math.max(-112, Math.min(112, p.wz + (fz / fl) * step));
        p.wx = nx;
        p.wz = nz;
        p.wy = damp(p.wy, groundHeightAt(nx, nz), 12, dt);
        y = p.wy;
        x = nx;
        z = nz;
        const targetYaw = Math.atan2(fx / fl, fz / fl);
        p.yaw += wrapAngle(targetYaw - p.yaw) * Math.min(1, dt * 12);
        moving = 1.45;
        p.cycle += 10.5 * dt;
      } else {
        const dx = p.bx - p.ax;
        const dz = p.bz - p.az;
        const len = Math.hypot(dx, dz) || 1;
        const ph = (elapsed * p.speed * Math.PI) / len + p.phase;
        const k = 0.5 - 0.5 * Math.cos(ph);
        const dir = Math.sin(ph) >= 0 ? 1 : -1;
        x = p.ax + dx * k;
        z = p.az + dz * k;
        p.wx = x;
        p.wz = z;
        p.wy = p.y;
        const targetYaw = Math.atan2(dx * dir, dz * dir);
        p.yaw += wrapAngle(targetYaw - p.yaw) * Math.min(1, dt * 10);
        moving = Math.min(1, Math.abs(Math.sin(ph)) * 2.2 + 0.12);
        p.cycle += p.speed * 4.1 * moving * dt;
      }
      const sw = Math.sin(p.cycle) * 0.56 * moving;
      const bob = Math.abs(Math.sin(p.cycle)) * 0.045 * Math.min(1.2, moving);
      const rollBody = Math.sin(p.cycle) * 0.035 * moving;

      // root → body
      trs(_mRoot, x, y + bob, z, 0, p.yaw, 0);
      _mRoot.scale(_v.set(p.scale, p.scale, p.scale));
      trs(_mBody, 0, bob, 0, 0.05, 0, rollBody);
      _mBody.premultiply(_mRoot);

      // legs (pivot at hip)
      for (const side of [-1, 1]) {
        const rot = side < 0 ? sw : -sw;
        trs(_mLocal, side * 0.105, 0.7, 0, rot, 0, 0);
        _mOut.multiplyMatrices(_mBody, _mLocal);
        m.legs.setMatrixAt(i * 2 + (side < 0 ? 0 : 1), _mOut);
      }
      // arms (pivot at shoulder, slight outward tilt)
      for (const side of [-1, 1]) {
        const rotX = side < 0 ? -sw * 0.8 : sw * 0.8;
        const rotZ = side < 0 ? 0.12 : -0.12;
        trs(_mLocal, side * 0.285, 1.22, 0, rotX, 0, rotZ);
        _mOut.multiplyMatrices(_mBody, _mLocal);
        m.arms.setMatrixAt(i * 2 + (side < 0 ? 0 : 1), _mOut);
      }
      // torso
      trs(_mLocal, 0, 1.0, 0, 0, 0, 0);
      _mOut.multiplyMatrices(_mBody, _mLocal);
      m.torso.setMatrixAt(i, _mOut);

      // head group (nods slightly while walking) + attachments
      trs(_mLocal, 0, 1.47, 0, 0, 0, -Math.sin(p.cycle) * 0.03 * moving);
      _mHead.multiplyMatrices(_mBody, _mLocal);
      m.head.setMatrixAt(i, _mHead);
      trs(_mLocal, 0, p.style === 3 ? 0.02 : 0.025, p.style === 3 ? -0.05 : -0.02, 0, 0, 0);
      _mOut.multiplyMatrices(_mHead, _mLocal);
      m.hair.setMatrixAt(i, _mOut);
      trs(_mLocal, 0, 0.02, 0.172, 0, 0, 0);
      _mOut.multiplyMatrices(_mHead, _mLocal);
      m.eyes.setMatrixAt(i, _mOut);
      if (p.idx.bun >= 0) {
        trs(_mLocal, 0, 0.13, -0.17, 0, 0, 0);
        _mOut.multiplyMatrices(_mHead, _mLocal);
        m.bun.setMatrixAt(p.idx.bun, _mOut);
      } else if (p.idx.cap >= 0) {
        m.cap.setMatrixAt(p.idx.cap, _mHead);
      } else if (p.idx.hat >= 0) {
        m.hat.setMatrixAt(p.idx.hat, _mHead);
      }
      if (p.idx.bag >= 0) {
        trs(_mLocal, 0, 1.02, -0.2, 0, 0, 0);
        _mOut.multiplyMatrices(_mBody, _mLocal);
        m.bag.setMatrixAt(p.idx.bag, _mOut);
      }
    }
    for (const mesh of Object.values(m)) mesh.instanceMatrix.needsUpdate = true;
  }
}
