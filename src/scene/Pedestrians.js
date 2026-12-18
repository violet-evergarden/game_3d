import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polarXZ, tangentYaw } from '../game/constants.js';
import { roundedBox } from '../utils/three.js';
import { TAU, wrapAngle } from '../utils/math.js';
import { BLOCK_CENTERS } from '../game/cityLayout.js';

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
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Pedestrians';
    scene.add(this.group);
    this.list = [];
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
      { ax: B[3] - 7.4, az: B[2] - o, bx: B[3] + 7.4, bz: B[2] - o, y: 0.2, speed: 1.08, phase: 5.1 },
      { ax: B[0] - 7.4, az: B[3] + o, bx: B[0] + 7.4, bz: B[3] + o, y: 0.2, speed: 0.92, phase: 0.9 },
      { ax: B[3] - o, az: B[3] - 7.4, bx: B[3] - o, bz: B[3] + 7.4, y: 0.2, speed: 1.06, phase: 2.8 },
      // Central park paths (walking through the flower-lined park)
      { ax: 11.2, az: 13.4, bx: 22.8, bz: 13.4, y: 0.28, speed: 0.8, phase: 0.4 },
      { ax: 20.6, az: 11.2, bx: 20.6, bz: 22.8, y: 0.28, speed: 0.78, phase: 2.4 },
    ];
    for (const d of defs) {
      const model = buildPedestrian(this.list.length + 1, rng);
      this.group.add(model.root);
      const p = { ...d, ...model, yaw: 0, cycle: rng() * TAU };
      p.yaw = Math.atan2(d.bx - d.ax, d.bz - d.az);
      p.root.position.set(d.ax, d.y, d.az);
      p.root.rotation.y = p.yaw;
      this.list.push(p);
    }
  }

  update(dt, elapsed) {
    for (const p of this.list) {
      const dx = p.bx - p.ax;
      const dz = p.bz - p.az;
      const len = Math.hypot(dx, dz) || 1;
      const ph = (elapsed * p.speed * Math.PI) / len + p.phase;
      const k = 0.5 - 0.5 * Math.cos(ph);
      const dir = Math.sin(ph) >= 0 ? 1 : -1;
      const x = p.ax + dx * k;
      const z = p.az + dz * k;
      const targetYaw = Math.atan2(dx * dir, dz * dir);
      p.yaw += wrapAngle(targetYaw - p.yaw) * Math.min(1, dt * 10);
      const moving = Math.min(1, Math.abs(Math.sin(ph)) * 2.2 + 0.12);
      p.cycle += p.speed * 4.1 * moving * dt;
      const sw = Math.sin(p.cycle) * 0.56 * moving;
      const bob = Math.abs(Math.sin(p.cycle)) * 0.045 * moving;
      p.root.position.set(x, p.y + bob, z);
      p.root.rotation.y = p.yaw;
      p.legL.rotation.x = sw;
      p.legR.rotation.x = -sw;
      p.armL.rotation.x = -sw * 0.8;
      p.armR.rotation.x = sw * 0.8;
      p.body.position.y = bob;
      p.body.rotation.z = Math.sin(p.cycle) * 0.035 * moving;
      p.body.rotation.x = 0.05;
      p.headGroup.rotation.z = -Math.sin(p.cycle) * 0.03 * moving;
    }
  }
}
