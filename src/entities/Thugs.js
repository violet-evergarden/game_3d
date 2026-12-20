import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox } from '../utils/three.js';
import { clamp, damp, TAU, wrapAngle } from '../utils/math.js';
import { groundHeightAt, isCityWalkable } from '../game/walkArea.js';

const SHIRTS = [0x2f3a52, 0x4a2f52, 0x5a2f2f, 0x27384a, 0x3b3b3b];
const PANTS = [0x1f2937, 0x2b2f3a, 0x33302e];
const SKIN = [0xf1b98f, 0xd99a6c, 0xffd7b5, 0xa86b47];
const BANDANA = [0xe23b3b, 0x2d6cdf, 0x23a06b, 0xf2a51f];

function tintGeo(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (g.attributes.uv) g.deleteAttribute('uv');
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}
function placed(geo, hex, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const g = tintGeo(geo, hex);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
  g.applyMatrix4(m);
  return g;
}

const thugMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
const geoCache = new Map();

function getThugGeos(variant) {
  if (geoCache.has(variant)) return geoCache.get(variant);
  const shirt = SHIRTS[variant % SHIRTS.length];
  const pants = PANTS[variant % PANTS.length];
  const skin = SKIN[variant % SKIN.length];
  const band = BANDANA[(variant * 3 + 1) % BANDANA.length];

  // Body: legs + torso + head + bandana + belt, merged into one mesh
  const bodyParts = [];
  for (const sx of [-0.13, 0.13]) {
    bodyParts.push(placed(roundedBox(0.2, 0.66, 0.24, 0.06, 2), pants, [sx, 0.36, 0]));
    bodyParts.push(placed(roundedBox(0.22, 0.13, 0.34, 0.05, 2), 0x1c1f26, [sx, 0.07, 0.05])); // shoes
  }
  bodyParts.push(placed(roundedBox(0.56, 0.66, 0.36, 0.14, 2), shirt, [0, 1.02, 0]));
  bodyParts.push(placed(roundedBox(0.6, 0.14, 0.4, 0.06, 2), 0x161a22, [0, 0.72, 0])); // belt
  bodyParts.push(placed(new THREE.SphereGeometry(0.2, 14, 10), skin, [0, 1.56, 0.02]));
  bodyParts.push(placed(new THREE.SphereGeometry(0.215, 14, 8, 0, TAU, 0, Math.PI * 0.52), band, [0, 1.6, 0.0], [-0.15, 0, 0]));
  bodyParts.push(placed(new THREE.BoxGeometry(0.3, 0.09, 0.06), band, [0, 1.52, 0.17])); // bandana mask
  bodyParts.push(placed(new THREE.BoxGeometry(0.09, 0.05, 0.03), 0x1a1d24, [-0.075, 1.62, 0.194]));
  bodyParts.push(placed(new THREE.BoxGeometry(0.09, 0.05, 0.03), 0x1a1d24, [0.075, 1.62, 0.194]));
  const bodyGeo = mergeGeometries(bodyParts, false);

  // Arm (pivot at shoulder, hangs down -Y), merged sleeve + fist
  const armParts = [
    placed(new THREE.CapsuleGeometry(0.085, 0.34, 3, 8), shirt, [0, -0.24, 0]),
    placed(new THREE.SphereGeometry(0.11, 10, 8), skin, [0, -0.5, 0]),
  ];
  const armGeo = mergeGeometries(armParts, false);
  const geos = { bodyGeo, armGeo };
  geoCache.set(variant, geos);
  return geos;
}

const THUG_HOMES = [
  // Street court crew (west district)
  { x: -88.2, z: 14.2, yaw: 0.6 }, { x: -81.8, z: 14.8, yaw: Math.PI - 0.5 }, { x: -85.0, z: 20.6, yaw: Math.PI },
  // Construction site lookout (east district)
  { x: 74.6, z: 13.8, yaw: 2.4 },
  // Car park loiterer
  { x: -17.6, z: 16.6, yaw: 0.2 },
  // Arcade alley (north-west outer district)
  { x: -82.6, z: -74.35, yaw: -0.3 },
  // Cinema sidewalk (south-east)
  { x: 53.4, z: 40.3, yaw: Math.PI / 2 },
];

/**
 * Street thugs for GTA-style brawling. Each one is a chunky low-poly tough
 * (body + two swingable arms) that loiters at a hangout, chases the walking
 * pelican, telegraphs a punch, staggers when hit and gets knocked out for a while.
 */
export class Thugs {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Thugs';
    scene.add(this.group);
    this.list = THUG_HOMES.map((home, i) => {
      const geos = getThugGeos(i);
      const root = new THREE.Group();
      root.name = `Thug-${i}`;
      const body = new THREE.Mesh(geos.bodyGeo, thugMat);
      body.castShadow = true;
      const armL = new THREE.Group();
      armL.position.set(0.37, 1.33, 0);
      const armR = new THREE.Group();
      armR.position.set(-0.37, 1.33, 0);
      const mL = new THREE.Mesh(geos.armGeo, thugMat);
      const mR = new THREE.Mesh(geos.armGeo, thugMat);
      mL.castShadow = true; mR.castShadow = true;
      armL.add(mL); armR.add(mR);
      armL.rotation.z = 0.12; armR.rotation.z = -0.12;
      root.add(body, armL, armR);
      this.group.add(root);
      const t = {
        id: i, home, x: home.x, z: home.z, yaw: home.yaw, hp: 3, maxHp: 3,
        state: 'idle', stateT: 0, koT: 0, root, body, armL, armR, phase: i * 1.7,
        kx: 0, kz: 0, bob: 0, hitFlash: 0, lastHitT: -10,
      };
      this._place(t, 0);
      return t;
    });
  }

  reset() {
    for (const t of this.list) {
      t.x = t.home.x; t.z = t.home.z; t.yaw = t.home.yaw;
      t.hp = t.maxHp; t.state = 'idle'; t.stateT = 0; t.koT = 0; t.kx = 0; t.kz = 0;
      t.root.visible = true;
      t.body.rotation.set(0, 0, 0);
      t.root.position.y = groundHeightAt(t.x, t.z);
      this._place(t, 0);
    }
  }

  _place(t, dt) {
    const gy = groundHeightAt(t.x, t.z);
    t.root.position.set(t.x, gy + t.bob, t.z);
    t.root.rotation.y = t.yaw;
  }

  /** Damage a thug from a player punch. Returns { ko, x, z }. */
  hitByPlayer(thug, dirX, dirZ, dmg = 1, opts = {}) {
    if (thug.state === 'ko') return { ko: false, x: thug.x, z: thug.z };
    const knock = Number.isFinite(opts.knock) ? Math.max(0.5, opts.knock) : 3.6;
    const stun = Number.isFinite(opts.stun) && opts.stun > 0 ? opts.stun : 0;
    thug.hp -= dmg;
    thug.kx = dirX * knock;
    thug.kz = dirZ * knock;
    thug.stateT = stun > 0 ? stun : 0.42;
    thug.hitFlash = stun > 0 ? 0.45 : 0.2;
    if (thug.hp <= 0) {
      thug.state = 'ko';
      thug.koT = 13;
      thug.kx = dirX * Math.max(10, knock * 1.6);
      thug.kz = dirZ * Math.max(10, knock * 1.6);
      return { ko: true, x: thug.x, z: thug.z };
    }
    thug.state = 'stagger';
    return { ko: false, x: thug.x, z: thug.z };
  }

  /** Push a thug around when hit by a car. */
  hitByCar(thug, dirX, dirZ, strong = 1) {
    if (thug.state === 'ko') return false;
    thug.hp -= strong > 0.6 ? 2 : 1;
    thug.kx = dirX * 12;
    thug.kz = dirZ * 12;
    thug.hitFlash = 0.2;
    if (thug.hp <= 0) { thug.state = 'ko'; thug.koT = 13; return true; }
    thug.state = 'stagger';
    thug.stateT = 0.5;
    return false;
  }

  /** Closest living thug in a melee cone in front of the player. */
  findPunchTarget(px, pz, yaw, range = 2.15, halfAngle = 0.95) {
    let best = null;
    let bd = range * range;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    for (const t of this.list) {
      if (t.state === 'ko') continue;
      const dx = t.x - px;
      const dz = t.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 > bd) continue;
      const d = Math.sqrt(d2) || 1;
      const dot = (dx * fx + dz * fz) / d;
      if (dot < Math.cos(halfAngle)) continue;
      bd = d2;
      best = t;
    }
    return best;
  }

  nearest(x, z, maxDist = 5) {
    let best = null;
    let bd = maxDist * maxDist;
    for (const t of this.list) {
      if (t.state === 'ko') continue;
      const dx = t.x - x;
      const dz = t.z - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  update(dt, elapsed, game) {
    const p = game.player;
    const foot = p.mode === 'foot' && !game.dying;
    for (const t of this.list) {
      if (t.state === 'ko') {
        // knocked out: slide with friction, lie down, respawn after a while
        t.koT -= dt;
        const k = Math.exp(-4.5 * dt);
        t.kx *= k; t.kz *= k;
        this._moveThug(t, t.kx * dt, t.kz * dt);
        t.body.rotation.x = damp(t.body.rotation.x, -1.25, 10, dt);
        t.armL.rotation.x = damp(t.armL.rotation.x, -2.3, 8, dt);
        t.armR.rotation.x = damp(t.armR.rotation.x, -2.0, 8, dt);
        if (t.koT <= 0) {
          t.x = t.home.x; t.z = t.home.z; t.yaw = t.home.yaw; t.hp = t.maxHp;
          t.state = 'idle'; t.stateT = 0;
          t.body.rotation.x = 0; t.armL.rotation.x = 0; t.armR.rotation.x = 0;
          t.root.visible = true;
        }
        t.bob = 0.06;
        this._place(t, dt);
        continue;
      }

      const dx = p.x - t.x;
      const dz = p.z - t.z;
      const dist = Math.hypot(dx, dz);
      const aggroRange = 5.4;
      if (t.state === 'idle' || t.state === 'return') {
        // loiter around home with a slow look-around
        const hd = Math.hypot(t.home.x - t.x, t.home.z - t.z);
        if (hd > 0.4 && t.state === 'return') {
          t.yaw = Math.atan2(t.home.x - t.x, t.home.z - t.z);
          this._moveThug(t, Math.sin(t.yaw) * 2.2 * dt, Math.cos(t.yaw) * 2.2 * dt);
          t.bob = Math.abs(Math.sin(elapsed * 8 + t.phase)) * 0.04;
          if (hd < 0.5) { t.state = 'idle'; t.stateT = 0; }
        } else {
          t.state = 'idle';
          const baseYaw = t.home.yaw + Math.sin(elapsed * 0.6 + t.phase) * 0.7;
          t.yaw += wrapAngle(baseYaw - t.yaw) * Math.min(1, dt * 4);
          t.bob = Math.sin(elapsed * 2 + t.phase) * 0.012;
        }
        if (foot && dist < aggroRange && Math.abs(p.x) < 112 && Math.abs(p.z) < 112) {
          t.state = 'chase';
          t.stateT = 0;
        }
      } else if (t.state === 'chase') {
        if (!foot || dist > 24) {
          t.state = 'return'; t.stateT = 0;
        } else {
          t.yaw = Math.atan2(dx, dz);
          if (dist > 1.45) {
            this._moveThug(t, Math.sin(t.yaw) * 4.35 * dt, Math.cos(t.yaw) * 4.35 * dt);
            t.bob = Math.abs(Math.sin(elapsed * 11 + t.phase)) * 0.06;
          } else {
            // start a telegraphed punch
            t.state = 'windup'; t.stateT = 0.42; t.hitDone = false;
          }
        }
      } else if (t.state === 'windup') {
        t.stateT -= dt;
        t.yaw += wrapAngle(Math.atan2(dx, dz) - t.yaw) * Math.min(1, dt * 8);
        t.bob = -0.03;
        t.armR.rotation.x = damp(t.armR.rotation.x, -2.5, 14, dt); // wind up the right arm
        t.body.rotation.x = damp(t.body.rotation.x, -0.14, 10, dt);
        if (t.stateT <= 0) {
          t.state = 'punch'; t.stateT = 0.24; t.hitDone = false;
        }
      } else if (t.state === 'punch') {
        t.stateT -= dt;
        t.armR.rotation.x = damp(t.armR.rotation.x, 1.35, 26, dt);
        t.body.rotation.x = damp(t.body.rotation.x, 0.24, 18, dt);
        if (!t.hitDone) {
          t.hitDone = true;
          // lunge check: player in front within reach
          const fdot = (dx * Math.sin(t.yaw) + dz * Math.cos(t.yaw)) / (dist || 1);
          if (foot && dist < 1.95 && fdot > 0.35) game._onThugHitsPlayer(t, dx / (dist || 1), dz / (dist || 1));
          else game.audio.sfxPunch(false);
        }
        if (t.stateT <= 0) { t.state = 'recover'; t.stateT = 0.42; }
      } else if (t.state === 'recover') {
        t.stateT -= dt;
        t.armR.rotation.x = damp(t.armR.rotation.x, 0, 8, dt);
        t.body.rotation.x = damp(t.body.rotation.x, 0, 8, dt);
        if (t.stateT <= 0) { t.state = dist < 14 && foot ? 'chase' : 'return'; t.stateT = 0; }
      } else if (t.state === 'stagger') {
        t.stateT -= dt;
        const k = Math.exp(-5 * dt);
        t.kx *= k; t.kz *= k;
        this._moveThug(t, t.kx * dt, t.kz * dt);
        t.body.rotation.x = damp(t.body.rotation.x, -0.32, 14, dt);
        t.armL.rotation.x = damp(t.armL.rotation.x, 0.9, 10, dt);
        t.armR.rotation.x = damp(t.armR.rotation.x, 0.9, 10, dt);
        t.bob = 0.02;
        if (t.stateT <= 0) {
          t.armL.rotation.x = 0; t.armR.rotation.x = 0;
          if (t.hp <= 0) { t.state = 'ko'; t.koT = 13; t.kx = 0; t.kz = 0; }
          else { t.state = 'chase'; t.stateT = 0; }
        }
      }

      // Blend arm idle pose back when not attacking
      if (t.state !== 'windup' && t.state !== 'punch' && t.state !== 'stagger') {
        t.armL.rotation.x = damp(t.armL.rotation.x, Math.sin(elapsed * 7 + t.phase) * (t.state === 'chase' ? 0.7 : 0.08), 10, dt);
        t.armR.rotation.x = damp(t.armR.rotation.x, -Math.sin(elapsed * 7 + t.phase) * (t.state === 'chase' ? 0.7 : 0.08), 10, dt);
        t.body.rotation.x = damp(t.body.rotation.x, t.state === 'chase' ? 0.1 : 0, 8, dt);
      }
      if (t.hitFlash > 0) t.hitFlash -= dt;
      this._place(t, dt);
    }
  }

  _moveThug(t, dx, dz) {
    const nx = t.x + dx;
    const nz = t.z + dz;
    if (isCityWalkable(nx, nz, 0.38)) { t.x = nx; t.z = nz; return; }
    if (isCityWalkable(nx, t.z, 0.38)) { t.x = nx; return; }
    if (isCityWalkable(t.x, nz, 0.38)) { t.z = nz; }
  }
}
