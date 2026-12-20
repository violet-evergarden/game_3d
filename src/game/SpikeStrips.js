import * as THREE from 'three';
import { GeometryBatch } from '../utils/three.js';
import { isRoad, STREETS, ROAD_HALF, RING_INNER, RING_OUTER, RING_MID } from './cityLayout.js';
import { isOuterRoad, OUTER } from './outerZones.js';
import { groundHeightAt } from './walkArea.js';

/**
 * Pelican City Ride 4.4 — police tactics, part 1: spike strips (钉刺带).
 *
 * During a wanted chase at 3+ stars the police periodically drop a low-profile
 * spike strip on the road 34–46 m ahead of the player's car (along its current
 * travel direction). Driving over one at speed punctures the tyres:
 * `DriveCar.tireFlatT` is set to TIRE_FLAT_TIME seconds (Game applies the
 * handling penalty; DriveCar ticks the timer + adds the visual wobble) and the
 * strip is flattened / spent.
 *
 * Design notes:
 *  - Player car only. Ambient traffic / police AI cars are intentionally NOT
 *    tested against strips (they would constantly flatten themselves and the
 *    player would barely notice); documented for simplicity.
 *  - The pure helpers (resolveSpikePlacement, spikeHit, spikeSweep,
 *    emergencySignalPriority) are exported and unit-tested in Node without
 *    creating any meshes.
 *  - Part 2 of the file: `emergencySignalPriority` — when the player drives an
 *    emergency vehicle (police / ambulance / firetruck), TrafficManager feeds
 *    this to CityGrid.setSignalPriority so the lights ahead turn / stay green.
 */

/* ------------------------------- tuning -------------------------------- */

export const SPIKE_WIDTH = 3.6; // metres across the travel direction (lane width)
export const SPIKE_DEPTH = 0.6; // metres along the travel direction
export const SPIKE_LIFETIME = 22; // seconds before a strip is removed
export const SPIKE_MIN_SPEED = 2.5; // |speed| needed to trigger a hit (m/s)
export const SPIKE_MIN_STARS = 3; // wanted stars required to deploy
export const SPIKE_DEPLOY_SPEED = 4; // player car must be moving faster than this (m/s)
export const SPIKE_AHEAD_MIN = 34; // deployment distance ahead of the car (m)
export const SPIKE_AHEAD_MAX = 46;
export const SPIKE_MAX_ACTIVE = 2; // at most 2 strips (live + spent) at once
export const SPIKE_COOLDOWN_MIN = 14; // seconds between deployments
export const SPIKE_COOLDOWN_MAX = 20;
export const TIRE_FLAT_TIME = 7; // seconds of punctured-tyre handling penalty

const AHEAD_TOL = 4; // tolerance around [AHEAD_MIN, AHEAD_MAX] after snapping
const LATERAL_LIMIT = ROAD_HALF + 1;
const SNAP_REACH = 0.6; // how far off a street centreline a target may be and still snap
const MIN_RETRY_CD = 2.5; // short retry delay when no valid spot could be found
const EDGE_MARGIN = 0.55; // wheel-safe asphalt margin used for the strip centre
const END_MARGIN = 0.15; // strip ends must still lie on the asphalt

/* ----------------------------- pure helpers ----------------------------- */

function onAsphalt(x, z, margin = EDGE_MARGIN) {
  return isRoad(x, z, margin) || isOuterRoad(x, z, margin);
}

function nearestLine(values, v) {
  let best = values[0];
  let bd = Math.abs(v - best);
  for (let i = 1; i < values.length; i++) {
    const d = Math.abs(v - values[i]);
    if (d < bd) { bd = d; best = values[i]; }
  }
  return { value: best, dist: bd };
}

/**
 * Pick a valid spike-strip spot `dist` metres ahead of (px,pz) along unit
 * travel direction (fx,fz). Snaps to the nearest city-grid street centreline,
 * outer-district road centreline, or the ring-boulevard centreline (aligned
 * radially across the lanes); falls back to the raw point (connector avenues).
 * Returns `{ x, z, fx, fz, along, lateral }` or null when the snapped spot is
 * not on drivable asphalt, not far enough ahead, or too far off the travel line.
 */
export function resolveSpikePlacement(px, pz, fx, fz, dist) {
  if (!Number.isFinite(px) || !Number.isFinite(pz) || !Number.isFinite(fx) || !Number.isFinite(fz) || !Number.isFinite(dist)) return null;
  const fl = Math.hypot(fx, fz);
  if (fl < 1e-4 || dist <= 0) return null;
  fx /= fl;
  fz /= fl;
  const tx = px + fx * dist;
  const tz = pz + fz * dist;
  const alongZ = Math.abs(fz) >= Math.abs(fx); // dominant travel axis
  const cands = [];

  // 1. city grid street centreline (streets run along z at x = sx, or along x at z = sz)
  {
    const ns = nearestLine(STREETS, alongZ ? tx : tz);
    if (ns.dist <= ROAD_HALF + SNAP_REACH) {
      if (alongZ) cands.push({ x: ns.value, z: tz, fx, fz });
      else cands.push({ x: tx, z: ns.value, fx, fz });
    }
  }
  // 2. outer-district road centreline (harbor / industrial grid)
  {
    const ns = nearestLine(alongZ ? OUTER.roadsV : OUTER.roadsH, alongZ ? tx : tz);
    if (ns.dist <= OUTER.roadHalf + SNAP_REACH) {
      if (alongZ) cands.push({ x: ns.value, z: tz, fx, fz });
      else cands.push({ x: tx, z: ns.value, fx, fz });
    }
  }
  // 3. ring boulevard: pull onto the centreline and lay the strip across the lanes
  //    (only when the car is actually travelling along the ring, not cutting across it)
  {
    const r = Math.hypot(tx, tz);
    if (r >= RING_INNER - 2 && r <= RING_OUTER + 8 && tx <= OUTER.minX) {
      const a = Math.atan2(-tz, tx);
      let tfx = -Math.sin(a);
      let tfz = -Math.cos(a);
      const dot = tfx * fx + tfz * fz;
      if (Math.abs(dot) >= 0.85) {
        if (dot < 0) { tfx = -tfx; tfz = -tfz; }
        cands.push({ x: Math.cos(a) * RING_MID, z: -Math.sin(a) * RING_MID, fx: tfx, fz: tfz });
      }
    }
  }
  // 4. raw target (e.g. on a radial connector avenue)
  cands.push({ x: tx, z: tz, fx, fz });

  const halfW = SPIKE_WIDTH / 2;
  const halfD = SPIKE_DEPTH / 2;
  for (const c of cands) {
    if (!onAsphalt(c.x, c.z, EDGE_MARGIN)) continue;
    // the strip lies perpendicular to its own travel dir: local +X = (fz, -fx)
    const ax = c.fz;
    const az = -c.fx;
    if (!onAsphalt(c.x + ax * (halfW - 0.2), c.z + az * (halfW - 0.2), END_MARGIN)) continue;
    if (!onAsphalt(c.x - ax * (halfW - 0.2), c.z - az * (halfW - 0.2), END_MARGIN)) continue;
    if (!onAsphalt(c.x + c.fx * halfD * 0.9, c.z + c.fz * halfD * 0.9, END_MARGIN)) continue;
    if (!onAsphalt(c.x - c.fx * halfD * 0.9, c.z - c.fz * halfD * 0.9, END_MARGIN)) continue;
    const dx = c.x - px;
    const dz = c.z - pz;
    const along = dx * fx + dz * fz;
    const lateral = Math.abs(dx * fz - dz * fx);
    if (along < SPIKE_AHEAD_MIN - AHEAD_TOL || along > SPIKE_AHEAD_MAX + AHEAD_TOL) continue;
    if (lateral > LATERAL_LIMIT) continue;
    return { x: c.x, z: c.z, fx: c.fx, fz: c.fz, along, lateral };
  }
  return null;
}

/** Local strip coordinates: along = travel dir of the strip, across = lane width. */
function stripLocal(strip, x, z) {
  const dx = x - strip.x;
  const dz = z - strip.z;
  return {
    along: dx * strip.fx + dz * strip.fz,
    across: dx * strip.fz - dz * strip.fx,
  };
}

/**
 * True when a car centre at (x,z) is within the strip's half extents and moving
 * faster than SPIKE_MIN_SPEED. A strip triggers only once (`strip.spent`).
 */
export function spikeHit(strip, x, z, speed) {
  if (!strip || strip.spent) return false;
  if (!(Math.abs(speed) > SPIKE_MIN_SPEED)) return false;
  const p = stripLocal(strip, x, z);
  const halfW = strip.halfW ?? SPIKE_WIDTH / 2;
  const halfD = strip.halfD ?? SPIKE_DEPTH / 2;
  return Math.abs(p.along) <= halfD && Math.abs(p.across) <= halfW;
}

/**
 * Swept version of spikeHit for the per-frame runtime check: catches fast cars
 * that would otherwise tunnel straight through the 0.6 m deep strip between two
 * frames. Returns true if the segment (x0,z0)→(x1,z1) crosses the strip.
 */
export function spikeSweep(strip, x0, z0, x1, z1, speed) {
  if (spikeHit(strip, x1, z1, speed)) return true;
  if (!strip || strip.spent) return false;
  if (!(Math.abs(speed) > SPIKE_MIN_SPEED)) return false;
  if (!Number.isFinite(x0) || !Number.isFinite(z0)) return false;
  const a0 = stripLocal(strip, x0, z0).along;
  const a1 = stripLocal(strip, x1, z1).along;
  const halfD = strip.halfD ?? SPIKE_DEPTH / 2;
  if ((a0 > halfD && a1 > halfD) || (a0 < -halfD && a1 < -halfD)) return false;
  const denom = a0 - a1;
  if (Math.abs(denom) < 1e-6) return false;
  const t = a0 / denom; // where the car crosses the strip centreline
  if (t < 0 || t > 1) return false;
  const c0 = stripLocal(strip, x0, z0).across;
  const c1 = stripLocal(strip, x1, z1).across;
  const c = c0 + (c1 - c0) * t;
  return Math.abs(c) <= (strip.halfW ?? SPIKE_WIDTH / 2);
}

/* --------------------- emergency vehicle signal priority ------------------ */

export const EMERGENCY_TYPES = new Set(['police', 'ambulance', 'firetruck']);
export const SIGNAL_LOOKAHEAD = 26; // metres to the next grid crossroads ahead
export const SIGNAL_MIN_SPEED = 1.5; // m/s

/**
 * Player emergency-vehicle pre-emption.
 *
 * When the player drives a police car / ambulance / firetruck faster than
 * SIGNAL_MIN_SPEED on a grid street and a grid crossroads lies ahead within
 * SIGNAL_LOOKAHEAD metres (or the car is still inside the junction box), return
 * the traffic axis matching the dominant travel direction:
 *   'z' = north-south streets (grid edges with axis 'z', travel along world z)
 *   'x' = east-west streets (grid edges with axis 'x', travel along world x)
 * — the same axis strings TrafficManager counts demand for and CityGrid uses
 * for `signalState(axis)` / `setSignalPriority(axis)`. Returns null otherwise.
 *
 * @param {string|{type?:string}} vehicle vehicle type or an object with `.type`
 * @param {number} x @param {number} z player car position
 * @param {number} fx @param {number} fz forward vector (sin yaw, cos yaw)
 * @param {number} speed signed speed along the forward vector (m/s)
 */
export function emergencySignalPriority(vehicle, x, z, fx, fz, speed) {
  const type = typeof vehicle === 'string' ? vehicle : vehicle && vehicle.type;
  if (!type || !EMERGENCY_TYPES.has(type)) return null;
  if (!(speed > SIGNAL_MIN_SPEED)) return null;
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(fx) || !Number.isFinite(fz)) return null;
  const fl = Math.hypot(fx, fz);
  if (fl < 1e-4) return null;
  fx /= fl;
  fz /= fl;
  const alongZ = Math.abs(fz) >= Math.abs(fx); // dominant travel direction
  // must be on a grid street: cross-axis coordinate within ROAD_HALF of a STREETS line
  const cross = alongZ ? x : z;
  if (nearestLine(STREETS, cross).dist > ROAD_HALF) return null;
  const alongCoord = alongZ ? z : x;
  const forward = alongZ ? fz : fx;
  // is there a crossroads ahead (or right under the car) within the lookahead?
  for (let i = 0; i < STREETS.length; i++) {
    const d = (STREETS[i] - alongCoord) * forward; // signed distance ahead, + = ahead
    if (d >= -ROAD_HALF && d <= SIGNAL_LOOKAHEAD) return alongZ ? 'z' : 'x';
  }
  return null;
}

/* ------------------------------ runtime class ---------------------------- */

export class SpikeStrips {
  constructor(game) {
    this.game = game;
    this.strips = [];
    this.cooldown = 0;
    this.group = new THREE.Group();
    this.group.name = 'SpikeStrips';
    const scene = game && game.sm && game.sm.scene;
    if (scene) scene.add(this.group);
    this._prevX = null;
    this._prevZ = null;
    this._v = new THREE.Vector3();
    // shared static materials + lamp geometry (only the merged strip geometries
    // and the per-strip blinking lamp material are disposed with each strip)
    this._mats = {
      yellow: new THREE.MeshStandardMaterial({ color: 0xffc81f, roughness: 0.55, metalness: 0.1 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 0.75, metalness: 0.2 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xb9c2cc, roughness: 0.35, metalness: 0.75 }),
    };
    this._lampGeo = new THREE.SphereGeometry(0.095, 8, 6);
  }

  _buildStripMesh() {
    const m = this._mats;
    const hw = SPIKE_WIDTH / 2;
    const hd = SPIKE_DEPTH / 2;
    const batch = new GeometryBatch();
    // dark base plate sitting on the asphalt
    batch.addBox(SPIKE_WIDTH, 0.05, SPIKE_DEPTH, m.dark, { pos: [0, 0.035, 0] });
    // yellow / black hazard segments across the lane
    const segs = 6;
    const sw = SPIKE_WIDTH / segs;
    for (let i = 0; i < segs; i++) {
      batch.addBox(sw - 0.04, 0.05, SPIKE_DEPTH - 0.08, i % 2 === 0 ? m.yellow : m.dark, { pos: [-hw + sw * (i + 0.5), 0.078, 0] });
    }
    // two rows of low-poly steel teeth
    for (const z of [-0.17, 0.17]) {
      for (let i = 0; i < 9; i++) {
        const x = -hw + 0.2 + i * ((SPIKE_WIDTH - 0.4) / 8);
        batch.addCylinder(0.026, 0.07, 0.2, m.metal, { pos: [x, 0.18, z], segments: 6 });
      }
    }
    // end posts that carry the warning lamps
    for (const sx of [-hw + 0.09, hw - 0.09]) {
      batch.addBox(0.14, 0.34, 0.14, m.dark, { pos: [sx, 0.2, 0] });
    }
    const body = batch.build({ castShadow: true, receiveShadow: false, name: 'SpikeStripBody' });
    const mesh = new THREE.Group();
    mesh.name = 'SpikeStrip';
    mesh.add(body);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffb020, toneMapped: false });
    const bulbs = [];
    for (const sx of [-hw + 0.09, hw - 0.09]) {
      const bulb = new THREE.Mesh(this._lampGeo, lampMat);
      bulb.position.set(sx, 0.45, 0);
      bulb.castShadow = false;
      mesh.add(bulb);
      bulbs.push(bulb);
    }
    const geos = body.children.map((c) => c.geometry);
    return { mesh, body, lampMat, bulbs, geos };
  }

  _spawnStrip(spot) {
    const built = this._buildStripMesh();
    const strip = {
      x: spot.x,
      z: spot.z,
      y: groundHeightAt(spot.x, spot.z, 0) + 0.02,
      fx: spot.fx,
      fz: spot.fz,
      halfW: SPIKE_WIDTH / 2,
      halfD: SPIKE_DEPTH / 2,
      age: 0,
      ttl: SPIKE_LIFETIME,
      spent: false,
      mesh: built.mesh,
      body: built.body,
      lampMat: built.lampMat,
      bulbs: built.bulbs,
      geos: built.geos,
    };
    built.mesh.position.set(strip.x, strip.y, strip.z);
    built.mesh.rotation.y = Math.atan2(strip.fx, strip.fz);
    this.group.add(built.mesh);
    this.strips.push(strip);
    return strip;
  }

  _remove(strip) {
    const i = this.strips.indexOf(strip);
    if (i >= 0) this.strips.splice(i, 1);
    if (strip.mesh && strip.mesh.parent) strip.mesh.parent.remove(strip.mesh);
    if (strip.geos) for (const g of strip.geos) g.dispose();
    if (strip.lampMat) strip.lampMat.dispose();
    strip.mesh = null;
    strip.body = null;
    strip.geos = null;
    strip.lampMat = null;
    strip.bulbs = null;
  }

  /** Try to drop a strip 34–46 m ahead along the car's current travel direction. */
  _deploy(v) {
    const sgn = v.speed >= 0 ? 1 : -1;
    const yaw = v.velYaw ?? v.yaw;
    const fx = Math.sin(yaw) * sgn;
    const fz = Math.cos(yaw) * sgn;
    const base = SPIKE_AHEAD_MIN + Math.random() * (SPIKE_AHEAD_MAX - SPIKE_AHEAD_MIN);
    const offsets = [0, -5, 5, -9, 9];
    for (let i = 0; i < offsets.length; i++) {
      const dist = Math.max(SPIKE_AHEAD_MIN, Math.min(SPIKE_AHEAD_MAX, base + offsets[i]));
      const spot = resolveSpikePlacement(v.x, v.z, fx, fz, dist);
      if (!spot) continue;
      if (this.strips.some((s) => Math.hypot(s.x - spot.x, s.z - spot.z) < 10)) continue;
      this._spawnStrip(spot);
      const g = this.game;
      g.hud?.toast?.({ title: '前方路面有钉刺带！', sub: '警察在前方撒下了钉刺带——变道或减速绕开', icon: 'warn', variant: 'wanted', duration: 2100 });
      g.cameraCtrl?.addShake?.(0.1);
      return true;
    }
    return false;
  }

  _trigger(strip, v) {
    strip.spent = true;
    // flattened visual + dead lamps
    if (strip.body) strip.body.scale.y = 0.28;
    if (strip.lampMat) strip.lampMat.color.setHex(0x3a2a10);
    if (strip.bulbs) for (const b of strip.bulbs) b.scale.setScalar(0.72);
    const g = this.game;
    const fx = strip.fx;
    const fz = strip.fz;
    const gy = (v.y || 0) + 0.3;
    const effects = g.effects;
    if (effects) {
      // burst / sparks at the wheels (slightly behind the car centre), rubber smoke on the strip
      if (effects.burst) effects.burst(this._v.set(v.x - fx * 1.5, gy, v.z - fz * 1.5), { count: 12, colors: [0xffd23f, 0xffffff, 0xff8a3c], speed: [2, 5], up: 3, size: [0.12, 0.26], life: [0.25, 0.5], gravity: 8, radius: 0.3 });
      if (effects.sparks) effects.sparks(this._v.set(v.x - fx * 1.6, gy, v.z - fz * 1.6), { count: 22, dirX: -fx, dirZ: -fz, power: 1.15 });
      if (effects.smoke) {
        effects.smoke(this._v.set(strip.x, (strip.y ?? 0) + 0.35, strip.z), 0xd1d5db, 0.6);
        effects.smoke(this._v.set(v.x - fx * 1.7, gy + 0.1, v.z - fz * 1.7), 0x9ca3af, 0.5);
      }
    }
    g.audio?.sfxCrash?.();
    g.audio?.sfxSkid?.(0.45);
    g.cameraCtrl?.addShake?.(0.6);
    v.shakeT = Math.max(v.shakeT || 0, 0.55);
    v.impact?.(0.8);
    if (!(v.tireFlatT > 0)) {
      v.tireFlatT = TIRE_FLAT_TIME;
      g.hud?.toast?.({ title: '轮胎被钉刺带扎破！', sub: '抓地力与极速下降 7 秒——稳住方向，别猛打方向', icon: 'warn', variant: 'wanted', duration: 2400 });
    }
  }

  /** Age / blink / remove strips, test the player car for hits, deploy new ones. */
  update(dt, elapsed = 0) {
    // expire old strips and animate warning lamps
    for (let i = this.strips.length - 1; i >= 0; i--) {
      const s = this.strips[i];
      s.age += dt;
      if (s.age >= s.ttl) { this._remove(s); continue; }
      if (!s.spent && s.lampMat) s.lampMat.color.setHex(Math.sin(elapsed * 13) > 0 ? 0xffb020 : 0x40260a);
    }
    const g = this.game;
    if (this.cooldown > 0) this.cooldown -= dt;
    if (!g) { this._prevX = null; this._prevZ = null; return; }
    const p = g.player;
    const v = g.vehicle;
    const driving = Boolean(p && p.mode === 'car' && v && !g.dying);
    // ---- hit detection: player car only (traffic AI cars intentionally ignored) ----
    if (driving) {
      const x1 = v.x;
      const z1 = v.z;
      const x0 = this._prevX;
      const z0 = this._prevZ;
      const swept = x0 !== null && x0 !== undefined && Math.hypot(x1 - x0, z1 - z0) <= 8;
      for (let i = 0; i < this.strips.length; i++) {
        const s = this.strips[i];
        if (s.spent) continue;
        const hit = swept ? spikeSweep(s, x0, z0, x1, z1, v.speed) : spikeHit(s, x1, z1, v.speed);
        if (hit) this._trigger(s, v);
      }
      this._prevX = x1;
      this._prevZ = z1;
    } else {
      this._prevX = null;
      this._prevZ = null;
    }
    // ---- deployment: 3+ stars, driving a car faster than SPIKE_DEPLOY_SPEED ----
    const stars = g.wantedStars || 0;
    if (stars >= SPIKE_MIN_STARS && driving && Math.abs(v.speed) > SPIKE_DEPLOY_SPEED) {
      if (this.cooldown <= 0 && this.strips.length < SPIKE_MAX_ACTIVE) {
        if (this._deploy(v)) this.cooldown = SPIKE_COOLDOWN_MIN + Math.random() * (SPIKE_COOLDOWN_MAX - SPIKE_COOLDOWN_MIN);
        else this.cooldown = MIN_RETRY_CD;
      }
    }
  }

  /** Active (untriggered) strips for radar markers: [{ x, z }]. */
  radarInfo() {
    const out = [];
    for (let i = 0; i < this.strips.length; i++) {
      const s = this.strips[i];
      if (!s.spent) out.push({ x: s.x, z: s.z });
    }
    return out;
  }

  /** Remove every strip (disposing merged geometries + lamp materials) and reset timers. */
  clear() {
    for (const s of [...this.strips]) this._remove(s);
    this.strips.length = 0;
    this.cooldown = 0;
    this._prevX = null;
    this._prevZ = null;
  }
}
