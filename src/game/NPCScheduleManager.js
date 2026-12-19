import { BLOCK_CENTERS, ROAD_HALF } from './cityLayout.js';
import { groundHeightAt, isCityWalkable } from './walkArea.js';

/**
 * Pelican City 3.0 — NPCScheduleManager
 *
 * Gives the city a daily rhythm. Ambient citizens are assigned a "zone" that
 * follows the time of day (home / commercial / park / restaurant / entertainment
 * / harbor / bus stop / festival):
 *   morning   → residents leave home, commute & shop, queue at bus stops
 *   noon      → lunch crowd at the diner, tourists fill the park, busy shops
 *   afternoon → shoppers + harbor / industrial workers
 *   evening   → entertainment district & arcade liven up, residents head home
 *   night     → most residents are home (hidden), night owls & extra patrols out
 *
 * Switching zones is done off-screen (hidden or > 26 m from the player) so NPCs
 * never pop in front of the pelican. Routes are shared waypoint arrays (cheap);
 * Pedestrians renders every NPC through the same InstancedMeshes.
 */

const O = 10.7;
const ZONE_ORDER = ['home', 'commercial', 'park', 'restaurant', 'entertainment', 'harbor', 'busstop'];

function blockLoop(cx, cz, o = O) {
  return [
    [cx - 7.2, cz - o], [cx + o, cz - o], [cx + o, cz - 7.2], [cx + o, cz + 7.2],
    [cx + o, cz + o], [cx + 7.2, cz + o], [cx - 7.2, cz + o], [cx - o, cz + o],
    [cx - o, cz + 7.2], [cx - o, cz - 7.2], [cx - o, cz - o], [cx - 7.2, cz - o],
  ];
}
const line = (a, b) => [a, b];

function routeWalkable(pts, loop) {
  const n = pts.length;
  if (n === 1) return isCityWalkable(pts[0][0], pts[0][1], 0.3, 0.2);
  const segs = loop ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    for (let t = 0; t <= 1.001; t += 0.25) {
      const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      if (!isCityWalkable(x, z, 0.3, 0.2)) return false;
    }
  }
  return true;
}

let _cachedRoutes = null;
/** Build the shared zone route tables (validated against the walking collision map). */
export function buildZoneRoutes(traffic) {
  if (_cachedRoutes && !traffic) return _cachedRoutes;
  const loops = (blocks) => blocks.map(([cx, cz]) => ({ pts: blockLoop(cx, cz), loop: true })).filter((r) => routeWalkable(r.pts, true));
  const lines = (defs, loop = false) => defs.map((d) => ({ pts: d, loop })).filter((r) => routeWalkable(r.pts, r.loop));
  const BC = BLOCK_CENTERS;
  const b = (ix, iz) => [BC[ix], BC[iz]];
  const routes = {
    home: loops([b(5, 5), b(5, 2), b(2, 5), b(0, 5), b(0, 2), b(2, 0), b(5, 0), b(4, 4), b(1, 1), b(3, 3)]),
    commercial: loops([b(3, 3), b(4, 3), b(4, 4), b(3, 4), b(5, 4), b(2, 3), b(1, 3), b(4, 1)]),
    park: lines([
      [[11.2, 13.4], [22.8, 13.4]],
      [[20.6, 11.2], [20.6, 22.8]],
      [[18.6, 24.6], [23.5, 24.6]],
      [[22.8, 13.4], [22.8, 23.0]],
      [[11.2, 13.4], [11.2, 23.0]],
      [[11.2, 13.4], [22.8, 13.4], [22.8, 23.0], [11.2, 23.0]],
    ]),
    restaurant: lines([
      [[18.4, -6.35], [25.6, -6.35]],
      [[19.5, -6.9], [24.5, -6.9]],
      [[18.4, -6.35], [25.6, -6.35], [25.6, 6.5], [18.4, 6.5]],
    ]),
    entertainment: lines([
      [[-93, -72.5], [-79, -72.5]],
      [[40, 28], [58, 28]],
      [[44, 38.4], [58.5, 38.4]],
    ]).concat(loops([b(4, 4), b(3, 3)])),
    harbor: lines([
      [[263.5, -44], [263.5, 42]],
      [[282.4, 64], [282.4, 178]],
      [[294, 19], [312, 19]],
      [[285.2, 96], [285.2, 160]],
      [[189, -66], [189, 52]],
    ]).map((r) => ({ ...r, outdoor: true })),
    busstop: [],
    festival: [],
  };
  // bus stop queues: static spots beside each bus-stop sign
  if (traffic && traffic.busStops) {
    for (const st of traffic.busStops) {
      const pts = [[st.px - 0.9, st.pz + 0.6], [st.px - 1.6, st.pz + 1.2], [st.px + 0.8, st.pz + 1.4], [st.px - 0.4, st.pz + 1.9]];
      for (const p of pts) {
        if (isCityWalkable(p[0], p[1], 0.28, 0)) routes.busstop.push({ pts: [p], loop: false, outdoor: false, busStop: st.node });
      }
    }
  }
  // keep every zone non-empty
  for (const k of Object.keys(routes)) if (!routes[k].length) routes[k] = routes.commercial.length ? routes.commercial : routes.home;
  if (!traffic) _cachedRoutes = routes;
  return routes;
}

/** Ambient citizens appended to Pedestrians' instanced crowd. */
export function buildAmbientNpcDefs(count = 132) {
  const routes = buildZoneRoutes();
  const homes = routes.home;
  const defs = [];
  let seed = 1234567;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const r = i % 10;
    const role = r < 6 ? 'citizen' : r < 8 ? 'shopper' : r === 8 ? 'tourist' : 'citizen';
    const home = homes[i % homes.length];
    const pts = home.pts;
    defs.push({
      role,
      speed: 0.88 + rng() * 0.3,
      phase: rng() * 6.28,
      pts,
      loop: true,
      ambient: true,
      bag: role === 'shopper' || i % 3 === 0,
      camera: role === 'tourist' && i % 2 === 0,
    });
  }
  return defs;
}

/** Two extra foot-patrol officers that only walk the streets in the evening / night. */
export function buildNightOfficerDefs() {
  return [
    { role: 'officer', speed: 1.1, phase: 0.4, pts: [[11.5, 24.0], [22.5, 24.0]], loop: false, officer: true, cap: true, nightOnly: true },
    { role: 'officer', speed: 1.05, phase: 2.2, pts: [[282.4, 70], [282.4, 100]], loop: false, officer: true, cap: true, nightOnly: true, outdoor: true },
  ];
}

const PHASE_INDEX = { morning: 0, noon: 1, afternoon: 2, evening: 3, night: 4 };

export class NPCScheduleManager {
  constructor(game) {
    this.game = game;
    this.zoneRoutes = buildZoneRoutes(game.traffic);
    this.festival = null;
    this.phase = 'morning';
    this.inited = false;
    this.stats = { zones: {}, active: 0, hidden: 0, switched: 0, ambient: 0, officers: 0 };
    this.log = []; // recent zone switches (debug / tests)
  }

  init() {
    const peds = this.game.pedestrians?.list || [];
    let n = 0;
    for (const p of peds) {
      if (p.ambient) { p.schedSeed = n++; p.curZone = null; p.schedWait = 0; p.schedHidden = false; }
      else if (p.nightOnly) { p.schedSeed = 900 + n; p.curZone = null; p.schedWait = 0; p.schedHidden = true; p.hidden = true; }
    }
    this.stats.ambient = n;
    this.inited = true;
    this.reset();
  }

  reset() {
    this.festival = null;
    this.phase = 'morning';
    this.log.length = 0;
    this.stats = { zones: {}, active: 0, hidden: 0, switched: 0, ambient: this.stats.ambient, officers: 0 };
    const peds = this.game.pedestrians?.list || [];
    for (const p of peds) {
      if (p.ambient || p.nightOnly) {
        p.curZone = null;
        p.schedWait = 0;
        p.schedHidden = false;
        p.fleeT = 0; p.chatT = 0; p.pauseT = 0; p.photoT = 0;
        p.jobPin = false; p.jobState = null; p.jobTarget = null;
      }
    }
    const life = this.game.cityLife;
    const phase = life?.phase || 'morning';
    const dens = life?.density || DEFAULT_DENSITY.morning;
    this._applyAll(phase, dens, 0, true);
  }

  /** Active festival gathering point (or null). */
  setFestival(x, z, radius, active) {
    if (!active) {
      this.festival = null;
      this.zoneRoutes.festival = [];
    } else {
      const rings = [];
      for (const [rx, rz] of [[4.2, 3.2], [2.2, 1.8]]) {
        const ring = [[x - rx, z - rz], [x + rx, z - rz], [x + rx, z + rz], [x - rx, z + rz]];
        if (routeWalkable(ring, true)) rings.push({ pts: ring, loop: true });
      }
      if (!rings.length) rings.push({ pts: [[x - 1.2, z - 1.0], [x + 1.2, z - 1.0], [x + 1.2, z + 1.0], [x - 1.2, z + 1.0]], loop: true });
      this.zoneRoutes.festival = rings;
      this.festival = { x, z, radius };
    }
    // reschedule anyone currently in (or heading to) the festival
    for (const p of this.game.pedestrians?.list || []) {
      if (p.ambient && (p.curZone === 'festival' || (this.festival && p.curZone !== 'home'))) {
        // handled naturally by the next update; force festival-goers to re-pick
        if (p.curZone === 'festival') p.curZone = null;
      }
    }
  }

  _chooseZone(p, phase, densities) {
    if (this.festival && p.ambient) {
      const r = ((p.schedSeed * 0.618 + 0.21) % 1 + 1) % 1;
      const dist = Math.hypot(p.wx - this.festival.x, p.wz - this.festival.z);
      if (r < 0.34 && dist < 110) return 'festival';
    }
    const pi = PHASE_INDEX[phase] ?? 0;
    const roll = (((p.schedSeed * 0.6180339887 + pi * 0.37 + 0.13) % 1) + 1) % 1;
    let acc = 0;
    for (const z of ZONE_ORDER) {
      acc += densities[z] || 0;
      if (roll < acc) return z;
    }
    return 'home';
  }

  _pickRoute(zone, p) {
    const routes = this.zoneRoutes[zone];
    if (!routes || !routes.length) return null;
    return routes[Math.floor(p.schedSeed * 7 + 3) % routes.length];
  }

  _applyZone(p, zone, hidden, stats) {
    if (zone !== 'hidden') {
      const route = this._pickRoute(zone, p);
      if (route) {
        const pts = route.pts;
        p.pts = pts;
        p.loop = Boolean(route.loop);
        p.outdoor = Boolean(route.outdoor || zone === 'harbor');
        p.static = pts.length === 1;
        p.baseSpeed = 0.86 + (p.schedSeed % 6) * 0.055;
        p.speed = p.static ? 0 : p.baseSpeed;
        p.seg = pts.length > 1 ? 1 : 0;
        p.dir = 1;
        p.wx = pts[0][0];
        p.wz = pts[0][1];
        p.wy = groundHeightAt(p.wx, p.wz, 0);
        p.yaw = pts.length > 1 ? Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) : p.yaw;
        p.cycle = (p.schedSeed % 10) * 0.6;
        p.fleeT = 0; p.chatT = 0; p.pauseT = 0; p.photoT = 0; p.chaseT = 0;
        p.curZone = zone;
      }
    } else if (zone === 'hidden') {
      p.curZone = 'hidden';
    }
    p.schedHidden = Boolean(hidden);
    p.schedWait = 0;
    if (stats) {
      this.stats.switched++;
      this.log.push({ t: +this.game.time.toFixed(1), item: p.item, zone: p.curZone, phase: this.phase });
      if (this.log.length > 60) this.log.shift();
    }
  }

  _applyAll(phase, densities, rain, force) {
    const peds = this.game.pedestrians?.list || [];
    const player = this.game.player;
    this.phase = phase;
    let officers = 0;
    for (const p of peds) {
      if (p.nightOnly) {
        const onDuty = phase === 'night' || (phase === 'evening' && this.game.cityLife?.hour >= 20.5);
        p.schedHidden = !onDuty;
        p.hidden = !onDuty;
        if (onDuty) {
          officers++;
          if (p.curZone !== 'officer') {
            p.pts = p._basePts || p.pts;
            p.curZone = 'officer';
            p.schedWait = 0;
          }
        } else p.curZone = null;
        continue;
      }
      if (!p.ambient) continue;
      if (p.jobPin) continue;
      let zone = this._chooseZone(p, phase, densities);
      if (zone === 'festival' && !this.zoneRoutes.festival.length) zone = 'commercial';
      const hidden = zone === 'home' && phase === 'night';
      if (p.curZone === null || force) {
        this._applyZone(p, zone, hidden, force && p.curZone !== null);
      } else if (p.curZone !== zone) {
        const dist = player ? Math.hypot(p.wx - player.x, p.wz - player.z) : 999;
        const allowed = p.hidden || dist > 26 || (p.schedWait > 4.5 && dist > 13);
        if (allowed) this._applyZone(p, zone, hidden, true);
        else { p.schedWait += 0.016; if (!hidden) p.schedHidden = false; }
      } else {
        p.schedHidden = hidden;
      }
    }
    this.stats.officers = officers;
  }

  update(dt, elapsed) {
    if (!this.inited) return;
    const life = this.game.cityLife;
    if (!life) return;
    const phase = life.phase;
    const dens = life.density;
    const rain = this.game.sky?.rain || 0;
    this.phase = phase;
    const peds = this.game.pedestrians?.list || [];
    const player = this.game.player;
    const zones = {};
    let active = 0, hidden = 0, officers = 0;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.nightOnly) {
        const onDuty = phase === 'night' || (phase === 'evening' && (life.hour % 24) >= 20.5);
        const wasHidden = p.schedHidden;
        p.schedHidden = !onDuty;
        p.hidden = !onDuty;
        if (onDuty) {
          officers++;
          if (p.curZone !== 'officer') {
            p.curZone = 'officer';
            // send the officer to their beat
            p.seg = p.pts.length > 1 ? 1 : 0; p.dir = 1; p.static = false;
            p.wx = p.pts[0][0]; p.wz = p.pts[0][1]; p.wy = groundHeightAt(p.wx, p.wz, 0);
            if (p.pts.length > 1) p.yaw = Math.atan2(p.pts[1][0] - p.pts[0][0], p.pts[1][1] - p.pts[0][1]);
            p.fleeT = 0; p.chatT = 0; p.chaseT = 0;
          }
          zones.officer = (zones.officer || 0) + 1;
          active++;
        } else {
          p.curZone = null;
          hidden++;
        }
        continue;
      }
      if (!p.ambient) continue;
      // 4.1 city jobs: pedestrians pinned as taxi passengers are driven by JobsManager
      if (p.jobPin) { active++; zones.job = (zones.job || 0) + 1; continue; }
      let zone = this._chooseZone(p, phase, dens);
      if (zone === 'festival' && !this.zoneRoutes.festival.length) zone = 'commercial';
      const hide = zone === 'home' && phase === 'night';
      if (p.curZone === null || p.curZone === 'hidden') {
        this._applyZone(p, zone, hide, false);
      } else if (p.curZone !== zone) {
        const dist = player ? Math.hypot(p.wx - player.x, p.wz - player.z) : 999;
        p.schedWait += dt;
        const allowed = p.hidden || dist > 26 || (p.schedWait > 4.5 && dist > 13);
        if (allowed) this._applyZone(p, zone, hide, true);
        else if (!hide && p.schedHidden) p.schedHidden = false;
      } else {
        p.schedHidden = hide;
      }
      if (hide) hidden++;
      else {
        active++;
        const z = p.curZone || zone;
        zones[z] = (zones[z] || 0) + 1;
      }
    }
    this.stats.zones = zones;
    this.stats.active = active;
    this.stats.hidden = hidden;
    this.stats.officers = officers;
    this.stats.rain = rain;
  }

  /** Force all pending zone changes to apply immediately (debug / tests). */
  forceApply() {
    const life = this.game.cityLife;
    if (!life) return;
    this._applyAll(life.phase, life.density, this.game.sky?.rain || 0, true);
  }

  describe() {
    return {
      phase: this.phase,
      zones: { ...this.stats.zones },
      active: this.stats.active,
      hidden: this.stats.hidden,
      officers: this.stats.officers,
      ambient: this.stats.ambient,
      switched: this.stats.switched,
      festival: this.festival ? { x: this.festival.x, z: this.festival.z } : null,
    };
  }
}

export const DEFAULT_DENSITY = {
  morning: { home: 0.22, commercial: 0.26, park: 0.12, restaurant: 0.12, entertainment: 0.02, harbor: 0.2, busstop: 0.06 },
  noon: { home: 0.06, commercial: 0.28, park: 0.24, restaurant: 0.2, entertainment: 0.03, harbor: 0.1, busstop: 0.09 },
  afternoon: { home: 0.14, commercial: 0.28, park: 0.14, restaurant: 0.1, entertainment: 0.05, harbor: 0.25, busstop: 0.04 },
  evening: { home: 0.24, commercial: 0.12, park: 0.08, restaurant: 0.1, entertainment: 0.34, harbor: 0.11, busstop: 0.01 },
  night: { home: 0.56, commercial: 0.04, park: 0.03, restaurant: 0.03, entertainment: 0.24, harbor: 0.1, busstop: 0 },
};
