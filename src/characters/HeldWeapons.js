import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox } from '../utils/three.js';
import { smoothstep } from '../utils/math.js';

/**
 * Pelican City Ride 4.8/4.11 — held weapon props for the pelican's right wing.
 * 4.11 adds the wooden V boomerang (5th prop) with a discus-style throw pose.
 *
 * Every prop hangs under one shared mount that is parented to the right
 * "mitten" hand (pelican.hands.R), so it automatically follows the IK arm swing
 * and the triggerPunch() jab. Each weapon is built lazily on first use and
 * cached; switching weapons only toggles visibility (no geometry / material
 * churn, 3–4 low-poly meshes per prop, no shadow casting).
 *
 * Local space: grip centred near the origin, +Z = out of the fist along the
 * weapon's length (forward while walking), +Y = up, +X = the pelican's left.
 * Model units are scaled by PELICAN_SCALE (1.15) at the pelican root.
 */

/** Accepted ids (anything else normalises to 'fists'). */
export const HELD_WEAPON_IDS = Object.freeze(['fists', 'bat', 'crowbar', 'stunRod', 'slingshot', 'boomerang']);
const KNOWN_IDS = new Set(HELD_WEAPON_IDS);

/** Normalize any weapon id: unknown / non-string / junk values become 'fists'. */
export function normalizeHeldWeaponId(id) {
  return typeof id === 'string' && KNOWN_IDS.has(id) ? id : 'fists';
}

/* -------------------------------------------------------------------------- */
/* Geometry helpers                                                           */
/* -------------------------------------------------------------------------- */

/** Z-aligned cylinder: radius `rEnd` at zEnd, `rStart` at zStart. */
function zCylinder(rEnd, rStart, zStart, zEnd, radialSegments = 8) {
  const g = new THREE.CylinderGeometry(rEnd, rStart, Math.abs(zEnd - zStart), radialSegments, 1);
  g.rotateX(Math.PI / 2); // +Y (radiusTop) → +Z
  g.translate(0, 0, (zStart + zEnd) / 2);
  return g;
}

const _UP = new THREE.Vector3(0, 1, 0);
const _beamDir = new THREE.Vector3();

/** Cylinder geometry running from point a → b (used for slingshot bands). */
function beamGeometry(a, b, radius, radialSegments = 5) {
  _beamDir.subVectors(b, a);
  const len = _beamDir.length();
  const g = new THREE.CylinderGeometry(radius, radius, len, radialSegments, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(_UP, _beamDir.normalize());
  g.applyQuaternion(q);
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/* -------------------------------------------------------------------------- */
/* Materials (created once per rig, shared by every prop)                     */
/* -------------------------------------------------------------------------- */

function makeHeldWeaponMaterials() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    batWood: std({ color: 0xc98b4c, roughness: 0.58, metalness: 0.02 }), // warm maple barrel
    batGrip: std({ color: 0x4a2e1a, roughness: 0.88, metalness: 0.0 }),  // taped handle / knob
    steel: std({ color: 0x5a6779, roughness: 0.28, metalness: 0.82 }),   // forged crowbar steel
    rubber: std({ color: 0x23262d, roughness: 0.9, metalness: 0.04 }),   // crowbar grip sleeve
    rodGrip: std({ color: 0x1f242c, roughness: 0.68, metalness: 0.2 }),  // stun-rod dark handle
    rodMetal: std({ color: 0x3b4552, roughness: 0.34, metalness: 0.7 }), // stun-rod shaft / collar
    stunGlow: std({
      color: 0x0d3f4a,
      emissive: 0x25e8ff,
      emissiveIntensity: 1.5,
      roughness: 0.32,
      metalness: 0.15,
    }), // cyan electrodes + coils
    slingWood: std({ color: 0x8a5a2e, roughness: 0.62, metalness: 0.02 }), // slingshot Y fork
    slingBand: std({ color: 0x33261f, roughness: 0.86, metalness: 0.0 }),  // elastic bands
    slingPouch: std({ color: 0x5c3b28, roughness: 0.82, metalness: 0.0 }), // leather pouch
    // 4.11 boomerang: warm maple arms, red-brown grip wrap, cream tip bands (matches the thrown prop palette)
    boomWood: std({ color: 0xe0a458, roughness: 0.55, metalness: 0.12, emissive: 0x4a2a00, emissiveIntensity: 0.3 }),
    boomGrip: std({ color: 0x6b2c1e, roughness: 0.85, metalness: 0.02 }),
    boomStripe: std({ color: 0xfff3df, roughness: 0.6, metalness: 0.0 }),
  };
}

/* -------------------------------------------------------------------------- */
/* Weapon builders                                                            */
/* -------------------------------------------------------------------------- */

/** Wooden baseball bat: thin taped handle + knob + gradually widening barrel. */
function buildBat(mats) {
  const group = new THREE.Group();
  group.name = 'HeldWeapon_bat';

  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), mats.batGrip);
  knob.scale.set(1, 1, 0.72);
  knob.position.z = -0.062;

  const handle = new THREE.Mesh(zCylinder(0.027, 0.025, -0.06, 0.19, 8), mats.batGrip);

  const barrel = new THREE.Mesh(zCylinder(0.05, 0.027, 0.19, 0.49, 10), mats.batWood);

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6), mats.batWood);
  cap.scale.set(1, 1, 0.42);
  cap.position.z = 0.49;

  group.add(knob, handle, barrel, cap);
  return { group };
}

/** Deep steel crowbar: rubber grip, long shaft and a hooked claw at the far end. */
function buildCrowbar(mats) {
  const group = new THREE.Group();
  group.name = 'HeldWeapon_crowbar';

  const grip = new THREE.Mesh(zCylinder(0.029, 0.026, -0.05, 0.12, 8), mats.rubber);
  const shaft = new THREE.Mesh(zCylinder(0.019, 0.021, 0.1, 0.49, 8), mats.steel);

  // Claw: quarter-ish torus arc arching over the shaft tip and curling back.
  const hookR = 0.07;
  const hookArc = Math.PI * 0.68;
  const hookGeo = new THREE.TorusGeometry(hookR, 0.018, 6, 12, hookArc);
  hookGeo.rotateY(-Math.PI / 2); // ring plane XY → YZ, arc starts at +Z
  hookGeo.translate(0, 0, 0.49 - hookR);
  // Cap the open tube end with a small sphere (same steel material, merged in).
  const tipGeo = new THREE.SphereGeometry(0.018, 6, 5);
  tipGeo.translate(0, Math.sin(hookArc) * hookR, 0.49 - hookR + Math.cos(hookArc) * hookR);
  const hook = new THREE.Mesh(mergeGeometries([hookGeo, tipGeo], false), mats.steel);

  group.add(grip, shaft, hook);
  return { group };
}

/** Stun rod: charcoal grip, dark metal shaft, glowing cyan coils + electrode orb. */
function buildStunRod(mats) {
  const group = new THREE.Group();
  group.name = 'HeldWeapon_stunRod';

  const grip = new THREE.Mesh(zCylinder(0.031, 0.028, -0.06, 0.14, 8), mats.rodGrip);

  // Guard collar + slim shaft share the metal material → one mesh.
  const collar = zCylinder(0.038, 0.038, 0.135, 0.175, 10);
  const shaft = zCylinder(0.016, 0.019, 0.17, 0.47, 8);
  const body = new THREE.Mesh(mergeGeometries([collar, shaft], false), mats.rodMetal);

  // Three glowing torus coils wrapped around the shaft → one merged mesh.
  const rings = [];
  for (const z of [0.295, 0.35, 0.405]) {
    const ring = new THREE.TorusGeometry(0.03, 0.0115, 6, 12);
    ring.translate(0, 0, z);
    rings.push(ring);
  }
  const coils = new THREE.Mesh(mergeGeometries(rings, false), mats.stunGlow);

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), mats.stunGlow);
  orb.position.z = 0.502;

  group.add(grip, body, coils, orb);
  return { group };
}

/** Wooden Y slingshot: handle + V fork + dark elastic bands + leather pouch. */
function buildSlingshot(mats) {
  const group = new THREE.Group();
  group.name = 'HeldWeapon_slingshot';

  const handle = new THREE.Mesh(zCylinder(0.03, 0.027, -0.06, 0.17, 8), mats.slingWood);

  // Y fork: two mirrored prongs splayed in the XZ plane, merged into one mesh.
  const phi = 0.52;
  const prongLen = 0.2;
  const baseX = 0.022;
  const baseZ = 0.15;
  const prongs = [];
  for (const sx of [1, -1]) {
    const g = new THREE.CylinderGeometry(0.019, 0.023, prongLen, 7, 1);
    g.rotateX(Math.PI / 2); // along +Z, centred
    g.translate(0, 0, prongLen / 2); // base at 0 → tip at prongLen
    g.rotateY(sx * phi); // splay outwards
    g.translate(sx * baseX, 0, baseZ);
    prongs.push(g);
  }
  const fork = new THREE.Mesh(mergeGeometries(prongs, false), mats.slingWood);

  // Band + pouch rig anchored on the fork-tip line (z = 0 locally), so scaling
  // its Z stretches the bands backwards and draws the pouch back without
  // detaching them from the prongs.
  const tipX = baseX + Math.sin(phi) * prongLen;
  const tipZ = baseZ + Math.cos(phi) * prongLen;
  const bandRoot = new THREE.Group();
  bandRoot.name = 'HeldWeapon_slingshotBand';
  bandRoot.position.set(0, 0, tipZ);

  const pouchX = 0.038;
  const pouchZ = -0.072;
  const bands = [];
  for (const sx of [1, -1]) {
    bands.push(
      beamGeometry(
        new THREE.Vector3(sx * tipX, 0, 0),
        new THREE.Vector3(sx * pouchX, 0, pouchZ),
        0.0095,
        5,
      ),
    );
  }
  const bandMesh = new THREE.Mesh(mergeGeometries(bands, false), mats.slingBand);
  const pouch = new THREE.Mesh(roundedBox(0.072, 0.026, 0.09, 0.012, 1), mats.slingPouch);
  pouch.position.set(0, 0, -0.082);
  bandRoot.add(bandMesh, pouch);

  group.add(handle, fork, bandRoot);
  return { group, bandRoot };
}

/** Wooden V boomerang: two maple arms meeting at a wrapped grip + cream tip bands. */
function buildBoomerang(mats) {
  const group = new THREE.Group();
  group.name = 'HeldWeapon_boomerang';

  const armGeo = roundedBox(0.117, 0.075, 0.46, 0.03, 1);
  const bandGeo = roundedBox(0.126, 0.088, 0.05, 0.022, 1);
  const phi = Math.PI / 4;
  const armLen = 0.22; // centre of each arm sits half-way along the V prong
  for (const sx of [1, -1]) {
    const arm = new THREE.Mesh(armGeo, mats.boomWood);
    arm.position.set(sx * Math.sin(phi) * armLen, 0, Math.cos(phi) * armLen);
    arm.rotation.y = sx * phi;
    group.add(arm);
    // Cream band near the tip of each prong
    const band = new THREE.Mesh(bandGeo, mats.boomStripe);
    const tipT = 0.365;
    band.position.set(sx * Math.sin(phi) * tipT, 0, Math.cos(phi) * tipT);
    band.rotation.y = sx * phi;
    group.add(band);
  }
  // Grip wrap at the V vertex (near the mitten)
  const grip = new THREE.Mesh(roundedBox(0.095, 0.095, 0.16, 0.03, 1), mats.boomGrip);
  grip.position.set(0, 0, -0.012);
  group.add(grip);

  return { group };
}

/* -------------------------------------------------------------------------- */
/* Rig                                                                        */
/* -------------------------------------------------------------------------- */

/** Resting orientation of the mount relative to the right hand. */
const BASE_ROT = Object.freeze({ x: -0.32, y: 0, z: 0 });
/** Push the grip towards the front of the mitten so the prop reads clearly. */
const MOUNT_Z = 0.08;

/** Swing amplitudes (radians at full swing) for each melee prop. */
const MELEE_SWING = {
  bat: { lift: 0.9, sweep: 0.85 },
  crowbar: { lift: 0.98, sweep: 0.92 },
  stunRod: { lift: 0.72, sweep: 0.7 },
};

export class HeldWeaponRig {
  constructor(hand) {
    this.mats = makeHeldWeaponMaterials();

    this.root = new THREE.Group();
    this.root.name = 'HeldWeapons';
    this.root.position.set(0, 0, MOUNT_Z);
    this.root.visible = false;
    this.root.userData.heldWeapon = 'fists';

    this.mount = new THREE.Group();
    this.mount.name = 'HeldWeaponMount';
    this.root.add(this.mount);

    if (hand) hand.add(this.root);

    this.weapons = {}; // id → { group, ...extras }
    this.activeId = 'fists';
    this.shown = false;
    this.suppressed = false; // 4.12: temporarily hidden while the thrown boomerang is in flight
    this._resetPose();
  }

  /** Choose the equipped prop (normalised, idempotent). Visibility is gated by `setVisible`. */
  select(id) {
    const next = normalizeHeldWeaponId(id);
    if (next !== this.activeId) {
      this.activeId = next;
      this._resetPose();
    }
    if (next !== 'fists') this._ensureWeapon(next);
    this._applyVisibility();
    return this.activeId;
  }

  /** Master switch: the rig is only shown while walking on foot. */
  setVisible(shown) {
    const v = Boolean(shown);
    if (this.shown === v) return;
    this.shown = v;
    this._applyVisibility();
  }

  /**
   * 4.12: temporarily hide the prop while the boomerang (or another thrown
   * prop) is in flight. Keeps `shown` intact so the prop reappears on catch /
   * expiry without resetting the pose.
   */
  setSuppressed(suppressed) {
    const v = Boolean(suppressed);
    if (this.suppressed === v) return;
    this.suppressed = v;
    this._applyVisibility();
  }

  /** Lazily build + cache one prop (safe to call repeatedly). */
  _ensureWeapon(id) {
    const cached = this.weapons[id];
    if (cached) return cached;
    let w = null;
    switch (id) {
      case 'bat': w = buildBat(this.mats); break;
      case 'crowbar': w = buildCrowbar(this.mats); break;
      case 'stunRod': w = buildStunRod(this.mats); break;
      case 'slingshot': w = buildSlingshot(this.mats); break;
      case 'boomerang': w = buildBoomerang(this.mats); break;
      default: return null;
    }
    w.group.visible = false;
    w.group.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    this.mount.add(w.group);
    this.weapons[id] = w;
    return w;
  }

  _applyVisibility() {
    const id = this.activeId;
    const show = Boolean(this.shown) && !this.suppressed && id !== 'fists';
    this.root.visible = show;
    this.root.userData.heldWeapon = id;
    for (const [key, w] of Object.entries(this.weapons)) {
      w.group.visible = show && key === id;
    }
  }

  _resetPose() {
    this.mount.rotation.set(BASE_ROT.x, BASE_ROT.y, BASE_ROT.z);
    this.mount.position.set(0, 0, 0);
    const sling = this.weapons.slingshot;
    if (sling?.bandRoot) sling.bandRoot.scale.z = 1;
  }

  /**
   * Drive the swing / draw pose from the punch timer.
   * @param {number} punchP 0..1 progress through triggerPunch(), or -1 when idle
   * @param {number} time   elapsed animation time (for the stun-rod glow pulse)
   */
  updatePose(punchP = -1, time = 0) {
    const id = this.activeId;
    const glow = this.mats.stunGlow;
    const wave = punchP >= 0 ? Math.sin(Math.min(1, punchP) * Math.PI) : 0;
    glow.emissiveIntensity = 1.45 + 0.35 * Math.sin(time * 13) + (id === 'stunRod' && this.shown ? 0.9 * wave : 0);

    if (!this.shown || id === 'fists') {
      this._resetPose();
      return;
    }

    // Wind-up (pull back / raise) → strike (swing through) → follow-through.
    let wind = 0;
    let strike = 0;
    if (punchP >= 0) {
      wind = smoothstep(0, 0.18, punchP) * (1 - smoothstep(0.18, 0.34, punchP));
      strike = smoothstep(0.18, 0.46, punchP) * (1 - smoothstep(0.62, 0.92, punchP));
    }

    if (id === 'slingshot') {
      const w = this.weapons.slingshot;
      // Draw the band back and tilt up, then snap forward on release.
      this.mount.rotation.set(
        BASE_ROT.x - 0.38 * wind + 0.55 * strike,
        BASE_ROT.y - 0.24 * wind + 0.2 * strike,
        BASE_ROT.z + 0.12 * wind - 0.14 * strike,
      );
      this.mount.position.set(0, 0, -0.035 * wind + 0.03 * strike);
      if (w?.bandRoot) w.bandRoot.scale.z = 1 + 0.95 * wind;
      return;
    }

    if (id === 'boomerang') {
      // 4.11 discus-style throw: pull the V back & open to the right, then sweep it forward with a spin.
      this.mount.rotation.set(
        BASE_ROT.x - 0.35 * wind + 0.5 * strike,
        BASE_ROT.y + 0.85 * wind - 1.15 * strike,
        BASE_ROT.z + 0.45 * wind - 0.55 * strike,
      );
      this.mount.position.set(0, 0.02 * wind + 0.05 * strike, -0.05 * wind + 0.07 * strike);
      return;
    }

    const s = MELEE_SWING[id] || MELEE_SWING.bat;
    this.mount.rotation.set(
      BASE_ROT.x - s.lift * wind + (s.lift + 0.26) * strike,
      BASE_ROT.y - 0.55 * s.sweep * wind + 0.62 * s.sweep * strike,
      BASE_ROT.z + 0.18 * wind - 0.28 * strike,
    );
    this.mount.position.set(0, 0, 0);
  }
}
