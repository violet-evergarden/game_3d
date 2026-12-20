import * as THREE from 'three';
import { GeometryBatch } from '../utils/three.js';
import { makeRoundedSignTexture } from '../scene/textures.js';
import { groundHeightAt, isCityWalkable } from './walkArea.js';
import { ROAD_HALF } from './cityLayout.js';
import { clamp } from '../utils/math.js';
import { getCarPrototype, getWheelGeometry } from '../entities/TrafficCar.js';

/**
 * Pelican City 3.0 — DynamicEventManager
 *
 * The unified city event scheduler + the live events themselves. Every event is
 * a small self-contained "episode" with a priority, a lifecycle (spawn → active
 * → cleanup → cooldown), a position & radius, and a simulation tier:
 *   - NEAR the player (< 80 m): full fidelity — every frame, particles, sounds,
 *     player participation checks, real routed cars / dispatched units.
 *   - FAR  (>= 80 m): coarse fidelity — stepped ~2.5×/s, no particles, fewer checks.
 * Dedupe: one active event per type, per-type cooldowns, minimum distance between
 * event centres, and a global concurrency cap. Events are recycled on expiry.
 *
 * Event types: 街头赛车 street_race · 车辆事故 accident · 交通堵塞 jam ·
 * 小偷抢劫 robbery · 街头斗殴 fight · 警察追捕 police_chase · 消防车出勤 fire ·
 * 救护车救援 ambulance · 城市节日 festival · 随机天气 weather.
 */

const NEAR_DIST = 80;
const FAR_STEP = 0.4;

const TITLES = {
  street_race: { title: '街头赛车', hint: '街上有跑车在飙车！开上一辆车靠近起点就能加入比赛', icon: 'car' },
  accident: { title: '车辆事故', hint: '前方发生追尾事故，车辆正在排队绕行', icon: 'info' },
  jam: { title: '交通堵塞', hint: '路段拥堵，车流正在尝试绕路', icon: 'info' },
  robbery: { title: '小偷抢劫', hint: '有小偷抢了钱包正在逃跑——步行追上或出拳抓住他！', icon: 'coin' },
  fight: { title: '街头斗殴', hint: '有人在街边打架，过去出拳制止（或叫警察来）', icon: 'fist' },
  police_chase: { title: '警察追捕', hint: '警车正在追捕一辆逃窜的跑车，可以旁观或开车帮忙拦截', icon: 'shield' },
  fire: { title: '消防车出勤', hint: '街边起火了，消防车正鸣笛赶赴现场', icon: 'bolt' },
  ambulance: { title: '救护车救援', hint: '有路人晕倒在路边，救护车正在赶来', icon: 'heart' },
  festival: { title: '城市节日庆典', hint: '中央公园举办节日活动——到舞台前一起庆祝可领金币红包！', icon: 'sparkles' },
  weather: { title: '随机天气事件', hint: '天气突变！', icon: 'flag' },
};

export const EVENT_DEFS = {
  festival: { priority: 95, cooldown: 140, weight: 6, hours: [9, 23.5] },
  fire: { priority: 88, cooldown: 80, weight: 7 },
  police_chase: { priority: 82, cooldown: 85, weight: 8 },
  ambulance: { priority: 74, cooldown: 75, weight: 8 },
  street_race: { priority: 66, cooldown: 95, weight: 9 },
  robbery: { priority: 58, cooldown: 65, weight: 10 },
  fight: { priority: 52, cooldown: 70, weight: 10 },
  accident: { priority: 46, cooldown: 55, weight: 12 },
  jam: { priority: 38, cooldown: 60, weight: 10 },
  weather: { priority: 30, cooldown: 120, weight: 6 },
};

const _pose = { x: 0, z: 0, yaw: 0 };
let _towWheelGeo = null;
let _towWheelMat = null;
const _matCache = new Map();
function mat(hex, o = {}) {
  const key = `${hex}|${JSON.stringify(o)}`;
  if (!_matCache.has(key)) _matCache.set(key, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75, metalness: 0.05, ...o }));
  return _matCache.get(key);
}
function lightMat(hex, k = 1.4) {
  const key = `L${hex}|${k}`;
  if (!_matCache.has(key)) _matCache.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false }));
  return _matCache.get(key);
}

export class DynamicEventManager {
  constructor(game) {
    this.game = game;
    this.events = [];
    this.cooldowns = {};
    this.history = [];
    this.log = [];
    this.uid = 0;
    this.elapsed = 0;
    this.nextAuto = 16.0;
    this.maxActive = 3;
    this.minGap = 52;
    this.autoSpawn = true;
    this.stats = { spawned: 0, completed: 0, expired: 0, byType: {} };
    this._mats = null;
    // 4.3: pooled point lights permanently in the scene (intensity 0 when idle) so festival / fire
    // events never add or remove lights — the scene light count stays constant (no shader recompiles).
    this._lightPool = [];
    this._lightBusy = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 22, 1.5);
      l.position.set(0, -200, 0);
      game.sm.scene.add(l);
      this._lightPool.push(l);
      this._lightBusy.push(false);
    }
  }

  /** Borrow a pooled event point light (returns null if both are in use). */
  _acquireLight(color, intensity, distance, decay, x, y, z) {
    for (let i = 0; i < this._lightPool.length; i++) {
      if (this._lightBusy[i]) continue;
      const l = this._lightPool[i];
      this._lightBusy[i] = true;
      l.color.set(color);
      l.intensity = intensity;
      l.distance = distance;
      l.decay = decay;
      l.position.set(x, y, z);
      return l;
    }
    return null;
  }

  /** Return a pooled event light (kept in the scene at intensity 0). */
  _releaseLight(light) {
    if (!light) return;
    const i = this._lightPool.indexOf(light);
    if (i < 0) return;
    light.intensity = 0;
    light.position.set(0, -200, 0);
    this._lightBusy[i] = false;
  }

  reset() {
    for (const ev of [...this.events]) {
      try { ev.def.cleanup(ev); } catch { /* ignore */ }
      this.game.policeDispatch?.releaseEvent(ev);
    }
    this.events.length = 0;
    this.cooldowns = {};
    this.history.length = 0;
    this.log.length = 0;
    this.nextAuto = 16.0;
    this.stats = { spawned: 0, completed: 0, expired: 0, byType: {} };
  }

  /* ------------------------------ scheduler -------------------------------- */

  defOf(type) { return EVENT_DEFS[type]; }

  isActive(type) { return this.events.some((e) => e.type === type); }

  nearPlayer(ev, maxDist = NEAR_DIST) {
    const p = this.game.player;
    return Math.hypot(p.x - ev.x, p.z - ev.z) <= maxDist;
  }

  update(dt, elapsed) {
    this.elapsed = elapsed;
    const g = this.game;
    // auto scheduler
    if (this.autoSpawn) {
      this.nextAuto -= dt;
      if (this.nextAuto <= 0) {
        this.nextAuto = 10 + Math.random() * 9;
        this.trySpawnAuto();
      }
    }
    // lifecycle + LOD
    for (let i = this.events.length - 1; i >= 0; i--) {
      const ev = this.events[i];
      ev.age += dt;
      const near = this.nearPlayer(ev);
      ev.near = near;
      ev.tier = near ? 'near' : 'far';
      if (near) {
        ev.def.update(ev, dt, true);
      } else {
        ev._farAcc = (ev._farAcc || 0) + dt;
        if (ev._farAcc >= FAR_STEP) {
          const step = ev._farAcc;
          ev._farAcc = 0;
          ev.def.update(ev, step, false);
        }
      }
      if (ev.done || ev.age >= ev.ttl) this.finish(ev, ev.done ? (ev.doneReason || 'done') : 'expired');
    }
  }

  /** Weighted pick respecting hour, cooldowns, dedupe & weather. */
  trySpawnAuto() {
    if (this.events.length >= this.maxActive) return null;
    if (this.game.player.inside) return null;
    const g = this.game;
    const hour = g.sky?.hour ?? 12;
    const weather = g.sky?.weather;
    const night = hour >= 20 || hour < 5;
    let total = 0;
    const cands = [];
    for (const [type, def] of Object.entries(EVENT_DEFS)) {
      if (this.isActive(type)) continue;
      if ((this.cooldowns[type] || 0) > this.elapsed) continue;
      if (def.hours && (hour < def.hours[0] || hour > def.hours[1])) continue;
      if (type === 'weather' && (weather === 'fog' && Math.random() < 0.5)) { /* ok */ }
      let w = def.weight;
      if (type === 'robbery' || type === 'fight') w *= night ? 1.7 : (hour >= 11 && hour < 22 ? 1.1 : 0.6);
      if (type === 'street_race') w *= night ? 1.5 : 1;
      if (type === 'accident' || type === 'jam') w *= (hour >= 7 && hour < 20) ? 1.2 : 0.7;
      total += w;
      cands.push([type, w]);
    }
    for (let attempt = 0; attempt < 4 && cands.length; attempt++) {
      let roll = Math.random() * total;
      let pick = cands[0][0];
      for (const [type, w] of cands) { roll -= w; if (roll <= 0) { pick = type; break; } }
      const ev = this.trigger(pick);
      if (ev) return ev;
      const idx = cands.findIndex((c) => c[0] === pick);
      total -= cands[idx][1];
      cands.splice(idx, 1);
    }
    return null;
  }

  /**
   * Spawn an event. opts: { force, x, z, edge, s } — `force` bypasses cooldown,
   * dedupe & concurrency limits (used by tests and scripted moments).
   */
  trigger(type, opts = {}) {
    const def = EVENT_DEFS[type];
    const impl = this.defs[type];
    if (!def || !impl) return null;
    if (!opts.force) {
      if (this.isActive(type)) return null; // no duplicates of the same event
      if ((this.cooldowns[type] || 0) > this.elapsed) return null;
      if (this.events.length >= this.maxActive) return null;
    }
    const ev = {
      id: ++this.uid, type, def: impl, priority: def.priority, cooldown: def.cooldown,
      title: TITLES[type].title, hint: TITLES[type].hint, icon: TITLES[type].icon,
      x: 0, z: 0, radius: 14, ttl: 30, age: 0, state: 'spawning', done: false, doneReason: '',
      near: true, tier: 'near', data: {}, _farAcc: 0, announced: false,
    };
    let ok = false;
    try { ok = this.defs[type].spawn(ev, opts); } catch (e) { console.warn('[event]', type, e); ok = false; }
    if (!ok) return null;
    // spatial separation from other active events
    if (!opts.force && !opts.x) {
      for (const o of this.events) {
        if (Math.hypot(o.x - ev.x, o.z - ev.z) < this.minGap) {
          try { this.defs[type].cleanup(ev); } catch { /* ignore */ }
          return null;
        }
      }
    }
    ev.state = 'active';
    this.events.push(ev);
    this.stats.spawned++;
    this.stats.byType[type] = (this.stats.byType[type] || 0) + 1;
    this.log.push({ t: +this.elapsed.toFixed(1), type, action: 'spawn', x: +ev.x.toFixed(1), z: +ev.z.toFixed(1) });
    const g = this.game;
    const pp = g.player;
    const d = Math.hypot(pp.x - ev.x, pp.z - ev.z);
    ev.announced = true;
    const toastT = ev.title, toastS = ev.hint;
    g.hud?.toast?.({ title: toastT, sub: toastS, icon: ev.icon, variant: type === 'fight' || type === 'robbery' || type === 'fire' || type === 'accident' ? 'wanted' : 'info', duration: 3000 });
    if (d < 120) g.audio?.sfxWanted?.();
    return ev;
  }

  finish(ev, reason = 'expired') {
    const i = this.events.indexOf(ev);
    if (i < 0) return;
    ev.state = 'done';
    this.events.splice(i, 1);
    try { ev.def.cleanup(ev); } catch (e) { console.warn('[event-cleanup]', ev.type, e); }
    this.game.policeDispatch?.releaseEvent(ev);
    this.cooldowns[ev.type] = this.elapsed + (ev.cooldown || ev.def.cooldown || 60);
    if (reason === 'done' || reason === 'success') this.stats.completed++; else this.stats.expired++;
    this.history.push({ type: ev.type, reason, age: +ev.age.toFixed(1) });
    if (this.history.length > 40) this.history.shift();
    this.log.push({ t: +this.elapsed.toFixed(1), type: ev.type, action: 'finish', reason });
    if (this.log.length > 160) this.log.shift();
    return ev;
  }

  /** Player punch hook (called from Game.tryAttack). Returns true if it hit an event target. */
  onPlayerAttack(x, z, yaw) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const ev of this.events) {
      if (ev.type === 'robbery' && ev.data.thief && ev.data.thief.alive) {
        const th = ev.data.thief;
        const dx = th.x - x, dz = th.z - z;
        const d = Math.hypot(dx, dz);
        if (d < 2.7 && (dx * fx + dz * fz) / (d || 1) > 0.25) { this._catchThief(ev, true); return true; }
      } else if (ev.type === 'fight' && ev.data.brawlers) {
        for (const b of ev.data.brawlers) {
          if (b.hp <= 0) continue;
          const dx = b.x - x, dz = b.z - z;
          const d = Math.hypot(dx, dz);
          if (d < 2.5 && (dx * fx + dz * fz) / (d || 1) > 0.2) {
            b.hp -= 1;
            b.kx = fx * 2.2; b.kz = fz * 2.2;
            b.hitT = 0.35;
            this.game.audio?.sfxPunch?.(true);
            this.game.cameraCtrl?.addShake?.(0.2);
            this.game.effects?.burst(this.game._v.hit.set(b.x, 1.15, b.z), { count: 8, colors: [0xffe066, 0xffffff, 0xff8a5c], speed: [2, 4.5], up: 3, size: [0.14, 0.28], life: [0.25, 0.45], gravity: 6, radius: 0.3 });
            if (b.hp <= 0) this._endFight(ev, 'player');
            return true;
          }
        }
      }
    }
    return false;
  }

  /** Nearest active event info for the HUD banner. */
  hudInfo() {
    let best = null, bd = 100;
    for (const ev of this.events) {
      const d = Math.hypot(this.game.player.x - ev.x, this.game.player.z - ev.z);
      if (d < bd) { bd = d; best = ev; }
    }
    if (!best) return null;
    const hintFn = best.def.hint;
    const hint = hintFn ? hintFn(best) : best.hint;
    return {
      id: best.id, type: best.type, title: best.title, hint, icon: best.icon, priority: best.priority,
      remaining: Math.max(0, best.ttl - best.age), distance: Math.round(bd), near: best.near, tier: best.tier,
      joined: Boolean(best.data && best.data.joined),
    };
  }

  radarInfo() {
    return this.events.map((ev) => ({ x: ev.x, z: ev.z, type: ev.type, priority: ev.priority }));
  }

  /* --------------------------- shared spawn helpers ------------------------ */

  _pickSpot(rMin, rMax, { sidewalk = false, minLen = 12, allowRing = false, tries = 16 } = {}) {
    const g = this.game;
    const traffic = g.traffic;
    const graph = traffic.graph;
    const player = g.player;
    // three passes: preferred → wider radius → accept ring roads / blocked-free fallback
    const passes = [
      { rMin, rMax, minLen, allowRing, blocked: true, n: tries },
      { rMin: Math.max(18, rMin - 12), rMax: rMax + 22, minLen: Math.min(minLen, 14), allowRing, blocked: true, n: tries },
      { rMin: Math.max(16, rMin - 16), rMax: rMax + 34, minLen: Math.min(minLen, 12), allowRing: true, blocked: false, n: 12 },
    ];
    for (const pass of passes) {
    for (let attempt = 0; attempt < pass.n; attempt++) {
      const prMin = pass.rMin, prMax = pass.rMax, pMinLen = pass.minLen, pAllowRing = pass.allowRing, pBlocked = pass.blocked;
      const pt = graph.pickPointNear(player.x, player.z, prMin, prMax, Math.random, (e, x, z) => {
        if (e.length < pMinLen) return false;
        if (!pAllowRing && e.kind === 'ring') return false;
        if (pBlocked && traffic._edgeBlocked(e)) return false;
        return true;
      }, 3.5, 6);
      if (!pt) continue;
      const edge = pt.edge;
      const s = clamp(pt.s, 5, edge.length - 5);
      graph.posOnEdge(edge, s, _pose);
      const out = { x: _pose.x, z: _pose.z, yaw: _pose.yaw, edge, s, laneX: _pose.x, laneZ: _pose.z };
      if (sidewalk) {
        // step onto the pavement on either side of the lane
        const sx = -Math.cos(_pose.yaw), sz = Math.sin(_pose.yaw);
        const off = ROAD_HALF + 1.9;
        let found = null;
        for (const sign of [1, -1]) {
          const wx = _pose.x + sx * off * sign, wz = _pose.z + sz * off * sign;
          if (isCityWalkable(wx, wz, 0.45, 0)) { found = { x: wx, z: wz }; break; }
        }
        if (!found) continue;
        out.x = found.x; out.z = found.z;
      }
      if (out.edge.kind !== 'ring' && Math.hypot(out.x - player.x, out.z - player.z) < rMin - 8) continue;
      if (out.edge.kind === 'ring' && !sidewalk) {
        // ring arcs are fine for lane events; sidewalk offsets don't apply on the ring
      }
      return out;
    }
    }
    return null;
  }

  _makePerson(shirt, pants, opts = {}) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.46, 3, 8), mat(shirt));
    body.position.y = 1.08;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), mat(opts.skin ?? 0xffd7b5));
    head.position.y = 1.62;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(opts.cap ?? 0x262b38));
    cap.position.y = 1.65;
    const legL = new THREE.Group(), legR = new THREE.Group();
    for (const [leg, sx] of [[legL, -1], [legR, 1]]) {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.4, 3, 6), mat(pants));
      m.position.y = -0.28;
      leg.add(m);
      leg.position.set(sx * 0.11, 0.62, 0);
      g.add(leg);
    }
    const armL = new THREE.Group(), armR = new THREE.Group();
    for (const [arm, sx] of [[armL, -1], [armR, 1]]) {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.38, 3, 6), mat(shirt));
      m.position.y = -0.22;
      arm.add(m);
      arm.position.set(sx * 0.29, 1.3, 0);
      g.add(arm);
    }
    g.add(body, head, cap);
    if (opts.bag) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.16), mat(0xffd447, { roughness: 0.5 }));
      bag.position.set(0.34, 1.02, -0.08);
      g.add(bag);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    return { group: g, legL, legR, armL, armR };
  }

  _animPerson(person, x, z, yaw, phase, moving = 1, y = null) {
    const gy = y == null ? groundHeightAt(x, z, 0) : y;
    const sw = Math.sin(phase) * 0.55 * moving;
    person.group.position.set(x, gy, z);
    person.group.rotation.y = yaw;
    person.legL.rotation.x = sw;
    person.legR.rotation.x = -sw;
    person.armL.rotation.x = -sw * 0.7;
    person.armR.rotation.x = sw * 0.7;
    person.group.position.y += Math.abs(Math.sin(phase)) * 0.04 * moving;
  }

  _addMesh(group) { this.game.sm.scene.add(group); return group; }
  _removeMesh(group) { if (group && group.parent) group.parent.remove(group); }

  _moveActor(actor, dx, dz, radius = 0.3) {
    const nx = actor.x + dx, nz = actor.z + dz;
    if (isCityWalkable(nx, nz, radius, 0)) { actor.x = nx; actor.z = nz; return true; }
    if (isCityWalkable(nx, actor.z, radius, 0)) { actor.x = nx; return true; }
    if (isCityWalkable(actor.x, nz, radius, 0)) { actor.z = nz; return true; }
    return false;
  }

  _reward(ev, coins, score, title, sub) {
    const g = this.game;
    if (coins > 0) { g.economy?.addCoins?.(coins); g.audio?.sfxCash?.(); }
    if (score > 0) {
      if (g.score?.addStunt) g.score.addStunt(score);
    }
    g.lastHappyT = g.elapsed;
    g.hud?.toast?.({ title, sub, icon: 'trophy', variant: 'combo', duration: 2600 });
    ev.data.rewarded = true;
  }

  /* ============================== EVENT DEFS =============================== */

  get defs() {
    if (this._defs) return this._defs;
    const self = this;
    this._defs = {
      /* ------------------------------ festival ----------------------------- */
      festival: {
        spawn(ev) {
          const g = self.game;
          const cands = [[21, 21], [17, 25.8], [13.5, 20], [21, 14.5], [13, 14.5], [17, 8.2]];
          let spot = null;
          for (const [x, z] of cands) {
            let ok = isCityWalkable(x, z, 0.6, 0.2) && Math.hypot(x, z) < 40;
            if (ok) for (const [ox, oz] of [[-3.2, 0], [3.2, 0], [0, -3.2], [0, 3.2], [-4.5, 3.5], [4.5, 3.5]]) if (!isCityWalkable(x + ox, z + oz, 0.3, 0.2)) { ok = false; break; }
            if (ok) { spot = { x, z }; break; }
          }
          if (!spot) return false;
          const gy = groundHeightAt(spot.x, spot.z, 0.2);
          ev.x = spot.x; ev.z = spot.z; ev.ttl = 48; ev.radius = 9;
          const grp = new THREE.Group();
          grp.name = 'EventFestival';
          grp.position.set(spot.x, gy, spot.z);
          const b = new GeometryBatch();
          const red = mat(0xe6453c), cream = mat(0xfff1d0), wood = mat(0xb9743a), gold = lightMat(0xffd447, 1.25), cyan = lightMat(0x5ce1ff, 1.3), pink = lightMat(0xff6ad5, 1.25), green = lightMat(0x7dffb2, 1.2);
          // stage
          b.addBox(6.4, 0.5, 3.4, wood, { pos: [0, 0.25, -4.2] });
          b.addBox(6.0, 0.06, 3.0, red, { pos: [0, 0.53, -4.2] });
          for (const sx of [-3.0, 3.0]) b.addCylinder(0.1, 0.12, 4.4, mat(0x2b3445), { pos: [sx, 2.2, -5.5], segments: 8 });
          b.addBox(6.4, 0.3, 0.24, red, { pos: [0, 4.4, -5.5] });
          // bunting flags
          const cols = [0xff6b6b, 0xffd166, 0x5ce1ff, 0x7dffb2, 0xb28cff];
          for (let i = 0; i < 11; i++) b.addBox(0.34, 0.36, 0.05, lightMat(cols[i % cols.length], 1.1), { pos: [-3 + i * 0.6, 4.1 - Math.sin((i / 10) * Math.PI) * 0.25, -5.32] });
          // stalls
          for (const sx of [-7.2, 7.2]) {
            b.addBox(2.4, 1.05, 1.5, cream, { pos: [sx, 0.55, -2.4] });
            for (let i = 0; i < 4; i++) b.addBox(0.62, 0.14, 2.0, i % 2 ? red : cream, { pos: [sx - 0.93 + i * 0.62, 2.15, -2.4], rot: [0, 0, 0] });
            for (const cx of [-1.1, 1.1]) b.addBox(0.1, 1.5, 0.1, mat(0x2b3445), { pos: [sx + cx, 1.5, -2.9] });
          }
          // balloons + lanterns
          for (let i = 0; i < 9; i++) {
            const a = (i / 9) * Math.PI * 2 + 0.4;
            const bx = Math.cos(a) * 6.2, bz = Math.sin(a) * 6.2 - 1.0;
            b.addCylinder(0.02, 0.02, 2.4, mat(0x94a3b8), { pos: [bx, 1.2, bz], segments: 5 });
            b.addSphere(0.34, lightMat(cols[i % cols.length], 1.15), { pos: [bx, 2.6 + (i % 3) * 0.18, bz], scale: [1, 1.18, 1], segments: 10 });
          }
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            b.addCylinder(0.025, 0.025, 2.8, mat(0x2b3445), { pos: [Math.cos(a) * 4.6, 1.4, Math.sin(a) * 4.6 - 1.5], segments: 5 });
            b.addSphere(0.22, gold, { pos: [Math.cos(a) * 4.6, 2.85, Math.sin(a) * 4.6 - 1.5], segments: 8 });
          }
          grp.add(b.build({ castShadow: true, receiveShadow: false, name: 'FestivalProps' }));
          const tex = makeRoundedSignTexture({ text: '城市节日 · CITY FESTIVAL', sub: 'PELICAN CITY', bg: '#b3261e', fg: '#fff3c4', border: '#ffd447', w: 640, h: 128 });
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, toneMapped: false, color: new THREE.Color(1.2, 1.2, 1.2), side: THREE.DoubleSide }));
          sign.position.set(0, 3.7, -5.35);
          grp.add(sign);
          const light = self._acquireLight(0xffd08a, 6, 22, 1.5, spot.x, gy + 3.2, spot.z - 2.0);
          self._addMesh(grp);
          ev.data = { group: grp, light, t: 0, fun: 0, joined: false, confettiT: 0, rewardT: 0 };
          g.npcSchedule?.setFestival(spot.x, spot.z, 9, true);
          return true;
        },
        hint(ev) {
          const d = ev.data;
          if (d.rewarded) return '节日庆典仍在继续，尽情享受吧！';
          if (d.joined) return `在舞台前一起庆祝… ${Math.min(6, Math.round(d.fun))} / 6 秒即可领取节日红包！`;
          return '中央公园正在举办节日活动——走到舞台前庆祝 6 秒可领金币红包！';
        },
        update(ev, dt, near) {
          const d = ev.data;
          d.t += dt;
          if (d.light) d.light.intensity = 5.2 + Math.sin(d.t * 6) * 1.4;
          if (!near) return;
          const g = self.game;
          const p = g.player;
          d.confettiT -= dt;
          if (d.confettiT <= 0) {
            d.confettiT = 2.6;
            g.effects.confetti(g._v.hit.set(ev.x + (Math.random() - 0.5) * 5, groundHeightAt(ev.x, ev.z, 0.2) + 3.6, ev.z - 3 + (Math.random() - 0.5) * 2));
          }
          const dist = Math.hypot(p.x - ev.x, p.z - ev.z + 1.5);
          if (dist < 7 && !p.inside && p.mode === 'foot') {
            d.joined = true;
            d.fun += dt;
            if (d.fun >= 6 && !d.rewarded) {
              ev.data.rewarded = true;
              d.rewardT = 0.6;
              self._reward(ev, 60, 60, '节日快乐！领取节日红包', '在城市节日庆典中尽情庆祝 · +¥60 金币');
            }
          }
        },
        cleanup(ev) {
          const d = ev.data || {};
          self._releaseLight(d.light);
          d.light = null;
          self._removeMesh(d.group);
          self.game.npcSchedule?.setFestival(0, 0, 0, false);
        },
      },

      /* -------------------------------- fire ------------------------------- */
      fire: {
        spawn(ev) {
          const g = self.game;
          const spot = self._pickSpot(34, 80, { sidewalk: true, minLen: 16 });
          if (!spot) return false;
          Object.assign(ev, { x: spot.x, z: spot.z, ttl: 32, radius: 12 });
          const gy = groundHeightAt(spot.x, spot.z, 0);
          // burning stall / crates
          const grp = new THREE.Group();
          grp.position.set(spot.x, gy, spot.z);
          const b = new GeometryBatch();
          b.addBox(1.3, 1.0, 1.1, mat(0x7a5230), { pos: [0, 0.5, 0] });
          b.addBox(1.0, 0.8, 0.9, mat(0x9a6a3c), { pos: [1.1, 0.4, 0.5], rot: [0, 0.4, 0] });
          b.addCylinder(0.38, 0.38, 1.0, mat(0x3f4a5c), { pos: [-1.0, 0.5, 0.3], segments: 10 });
          b.addBox(0.22, 0.7, 0.22, mat(0x1f2530), { pos: [0.3, 1.2, 0.2] });
          grp.add(b.build({ castShadow: true, receiveShadow: false, name: 'FireWreck' }));
          const light = self._acquireLight(0xff7a1a, 9, 20, 1.6, spot.x, gy + 1.6, spot.z);
          self._addMesh(grp);
          const obstacle = g.traffic.registerObstacle(spot.laneX, spot.laneZ, 3.0, 30, { edge: spot.edge, s: spot.s, kind: 'fire' });
          const d = { group: grp, light, obstacle, state: 'burning', smokeT: 0, t: 0, units: [], extinguish: 0 };
          ev.data = d;
          ev.radius = 12;
          d.units = g.policeDispatch.dispatchTo(ev, {
            kind: 'firetruck', count: 1, speed: 7.4, arriveRadius: 11.5, dwell: 5.2,
            onArrive: (u) => { ev.data.state = 'spraying'; ev.data.extinguish = 0; if (ev.near) g.hud.toast({ title: '消防车到达现场！', sub: '水枪正在扑救…', icon: 'bolt', variant: 'info', duration: 1700 }); },
            onScene: (u, step) => {
              const d = ev.data;
              d.extinguish = Math.min(1, d.extinguish + step / 3.2);
              if (d.light) d.light.intensity = 9 * (1 - d.extinguish) + 1.2;
              if (ev.near) {
                const fx = Math.sin(u.car.yaw), fz = Math.cos(u.car.yaw);
                g.effects.burst(g._v.hit.set(u.car.x + fx * (u.car.halfLength + 1.2), 1.2, u.car.z + fz * (u.car.halfLength + 1.2)), { count: 2, colors: [0x7be8ff, 0xffffff, 0xbfeaff], speed: [1.5, 3], up: 1.2, size: [0.12, 0.22], life: [0.3, 0.5], gravity: 5, radius: 0.3 });
              }
            },
            onDone: () => {
              if (d.light) d.light.intensity = 0;
              self.finish(ev, 'done');
              g.hud.toast({ title: '火已扑灭！', sub: '消防车收拾水带准备归队', icon: 'check', variant: 'combo', duration: 2000 });
            },
          });
          g.audio.sfxWanted?.();
          return true;
        },
        hint(ev) {
          const d = ev.data;
          return d.state === 'burning' ? '街边起火了！消防车正鸣笛赶赴现场' : '消防车已到场，水枪正在扑救…';
        },
        update(ev, dt, near) {
          const d = ev.data;
          d.t += dt;
          if (d.state !== 'burning') return;
          if (ev.age > ev.ttl - 4) { self.finish(ev, 'expired'); return; }
          if (!near) return;
          const g = self.game;
          const gy = groundHeightAt(ev.x, ev.z, 0);
          d.smokeT -= dt;
          if (d.smokeT <= 0) {
            d.smokeT = 0.12;
            for (let i = 0; i < 2; i++) g.effects.flame(g._v.hit.set(ev.x + (Math.random() - 0.5) * 0.9, gy + 0.7 + Math.random() * 0.4, ev.z + (Math.random() - 0.5) * 0.8));
            if (Math.random() < 0.6) g.effects.smoke(g._v.hit.set(ev.x, gy + 1.6, ev.z), 0x374151, 0.6);
          }
          if (d.light) d.light.intensity = 8 + Math.sin(d.t * 17) * 2;
        },
        cleanup(ev) {
          const d = ev.data || {};
          self._releaseLight(d.light);
          d.light = null;
          self._removeMesh(d.group);
          if (d.obstacle) self.game.traffic.clearObstacle(d.obstacle);
        },
      },

      /* ---------------------------- police_chase --------------------------- */
      police_chase: {
        spawn(ev) {
          const g = self.game;
          const spot = self._pickSpot(34, 82, { minLen: 18 });
          if (!spot) return false;
          Object.assign(ev, { x: spot.x, z: spot.z, ttl: 34, radius: 16 });
          const suspect = g.traffic.addScriptedCar('sport', Math.floor(Math.random() * 2), spot.edge, spot.s, {
            speed: 7.6, ignoreSignals: true, ignoreYield: true,
            chooser: (e) => g.spawn.graph.pickNext(e, Math.random),
          });
          suspect.emergency = true;
          suspect.fleeing = true;
          suspect.ignoreFollow = true;
          const d = { suspect, units: [], caught: false, assisted: false, nearT: 0, t: 0 };
          ev.data = d;
          d.units = g.policeDispatch.dispatchTo(ev, {
            kind: 'police', count: 2, speed: 9.0, arriveRadius: 4.8, dwell: 5.5,
            fromX: suspect.x, fromZ: suspect.z,
            onArrive: (u) => { if (!d.caught) { d.caught = true; d.caughtBy = 'police'; suspect.skid(); g.audio.sfxCrash?.(); } },
            track: () => ({ x: suspect.x, z: suspect.z, node: suspect.active && suspect.edge ? suspect.edge.toNode.id : null }),
          });
          g.audio.sfxWanted?.();
          return true;
        },
        hint(ev) {
          const d = ev.data;
          if (d.caught) return '嫌犯已被截停！';
          return '警车正在追捕一辆逃窜的跑车——可以旁观，或开车上前帮忙拦截';
        },
        update(ev, dt, near) {
          const g = self.game;
          const d = ev.data;
          const suspect = d.suspect;
          d.t += dt;
          if (!suspect.active) { d.caught = true; d.caughtBy = d.caughtBy || 'police'; }
          // player can help by ramming / blocking the suspect with their car
          if (!d.caught && near) {
            const v = g.vehicle;
            const p = g.player;
            if (p.mode === 'car' && v && Math.abs(v.speed) > 3.5) {
              const dist = Math.hypot(v.x - suspect.x, v.z - suspect.z);
              if (dist < 4.4 && d.t > 2.5) {
                d.caught = true; d.caughtBy = 'player';
                suspect.skid(); suspect.baseSpeed = 0; suspect.speed = Math.min(suspect.speed, 2);
                g.audio.sfxCrash?.(); g.cameraCtrl.addShake(0.5);
                g.effects.crash(g._v.hit.set(suspect.x, 0.9, suspect.z));
              }
            }
            // update event centre to follow the chase
            if (suspect.edge) { ev.x = suspect.x; ev.z = suspect.z; }
          }
          if (d.caught) {
            d.endT = (d.endT || 0) + dt;
            if (d.endT > 1.6) {
              if (d.caughtBy === 'player') {
                self._reward(ev, 80, 40, '协助警方拦截成功！', '你开车截停了逃窜的嫌犯 · +¥80 金币');
              } else if (near) {
                g.hud.toast({ title: '嫌犯落网！', sub: '警车成功截停了逃窜的跑车', icon: 'shield', variant: 'combo', duration: 2000 });
                g.lastHappyT = g.elapsed;
              }
              self.finish(ev, 'done');
            }
            return;
          }
          if (ev.age > ev.ttl - 1) {
            if (near) g.hud.toast({ title: '嫌犯甩掉了警车…', sub: '跑车消失在了街角', icon: 'info', variant: 'info', duration: 1800 });
            self.finish(ev, 'expired');
          }
        },
        cleanup(ev) {
          const d = ev.data || {};
          if (d.suspect) self.game.traffic.releaseCar(d.suspect);
        },
      },

      /* ------------------------------ ambulance ---------------------------- */
      ambulance: {
        spawn(ev) {
          const g = self.game;
          const spot = self._pickSpot(34, 82, { sidewalk: true, minLen: 14 });
          if (!spot) return false;
          Object.assign(ev, { x: spot.x, z: spot.z, ttl: 32, radius: 12 });
          const gy = groundHeightAt(spot.x, spot.z, 0);
          const person = self._makePerson(0x53c26b, 0x334155, { cap: 0x334155 });
          // lying down on the pavement
          person.group.position.set(spot.x, gy + 0.25, spot.z);
          person.group.rotation.set(Math.PI / 2, spot.yaw + 0.6, 0, 'YXZ');
          self._addMesh(person.group);
          const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x5ce1ff).multiplyScalar(1.4), transparent: true, opacity: 0.8, toneMapped: false, side: THREE.DoubleSide });
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.05, 24), ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(spot.x, gy + 0.08, spot.z);
          self._addMesh(ring);
          const d = { person, ring, ringMat, state: 'waiting', t: 0, units: [], treat: 0 };
          ev.data = d;
          d.units = g.policeDispatch.dispatchTo(ev, {
            kind: 'ambulance', count: 1, speed: 7.3, arriveRadius: 10.5, dwell: 4.6,
            onArrive: (u) => {
              d.state = 'treating'; d.treat = 0;
              if (ev.near) g.hud.toast({ title: '救护车到达现场！', sub: '医护人员正在救治伤员…', icon: 'heart', variant: 'info', duration: 1700 });
            },
            onScene: (u, step) => {
              d.treat += step;
              if (ev.near && d.treat < 2.6) g.effects.burst(g._v.hit.set(spot.x, gy + 0.8, spot.z), { count: 2, colors: [0x5ce1ff, 0xffffff, 0x53c26b], speed: [1, 2.2], up: 2.2, size: [0.1, 0.2], life: [0.3, 0.55], gravity: 3, radius: 0.5 });
            },
            onDone: () => {
              d.state = 'rescued';
              if (ev.near) g.hud.toast({ title: '伤员已送医！', sub: '救护车鸣笛驶离现场', icon: 'check', variant: 'combo', duration: 2000 });
              g.lastHappyT = g.elapsed;
              self.finish(ev, 'done');
            },
          });
          return true;
        },
        hint(ev) {
          const d = ev.data;
          return d.state === 'waiting' ? '有路人晕倒在路边，救护车正在赶来' : d.state === 'treating' ? '医护人员正在现场救治…' : '伤员已送医';
        },
        update(ev, dt, near) {
          const d = ev.data;
          d.t += dt;
          const gy = groundHeightAt(ev.x, ev.z, 0);
          d.ring.position.y = gy + 0.1 + Math.sin(d.t * 4) * 0.03;
          d.ring.scale.setScalar(1 + Math.sin(d.t * 4) * 0.1);
          if (d.state === 'treating') {
            const k = clamp(d.treat / 2.2, 0, 1);
            d.person.group.rotation.x = (Math.PI / 2) * (1 - k);
            d.person.group.position.y = gy + 0.25 * (1 - k);
          }
          if (ev.age > ev.ttl - 3 && d.state !== 'rescued') {
            if (near) self.game.hud.toast({ title: '救护车离开了现场', sub: '伤员已无大碍', icon: 'heart', variant: 'info', duration: 1700 });
            self.finish(ev, 'expired');
          }
        },
        cleanup(ev) {
          const d = ev.data || {};
          self._removeMesh(d.person?.group);
          self._removeMesh(d.ring);
        },
      },

      /* ----------------------------- street_race --------------------------- */
      street_race: {
        spawn(ev) {
          const g = self.game;
          const traffic = g.traffic;
          const graph = traffic.graph;
          // find a start edge with room for a 3-car grid
          let spot = null;
          for (let attempt = 0; attempt < 12 && !spot; attempt++) {
            const s = self._pickSpot(36, 78, { minLen: 20 });
            if (!s) continue;
            // pick a destination 70–140 m away in the same component
            let best = null;
            for (let k = 0; k < 10; k++) {
              const dest = traffic._pickDestination({}, s.edge.toNode);
              const ids = traffic.planRoute(s.edge.toNode.id, dest.id);
              if (!ids || ids.length < 3) continue;
              let len = 0;
              for (const id of ids) len += graph.edgesById.get(id).length;
              if (len >= 62 && len <= 210) { best = { dest, ids, len }; break; }
            }
            if (best) spot = { ...s, ...best };
          }
          if (!spot) return false;
          Object.assign(ev, { x: spot.x, z: spot.z, ttl: 56, radius: 16 });
          // checkpoints along the race path
          const path = spot.ids;
          let total = 0;
          const lens = path.map((id) => { const e = graph.edgesById.get(id); total += e.length; return total; });
          const checkpoints = [];
          for (const frac of [0.25, 0.5, 0.75, 1.0]) {
            const target = total * frac;
            let idx = lens.findIndex((l) => l >= target - 0.01);
            if (idx < 0) idx = path.length - 1;
            const prev = idx > 0 ? lens[idx - 1] : 0;
            const e = graph.edgesById.get(path[idx]);
            const sOn = clamp(target - prev, 0.5, e.length - 0.5);
            const pose = graph.posOnEdge(e, sOn, { x: 0, z: 0, yaw: 0 });
            checkpoints.push({ x: pose.x, z: pose.z, ring: null });
          }
          // checkpoint rings
          const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd447).multiplyScalar(1.5), toneMapped: false, transparent: true, opacity: 0.85 });
          for (const cp of checkpoints) {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.16, 8, 22), ringMat);
            ring.position.set(cp.x, groundHeightAt(cp.x, cp.z, 0) + 1.6, cp.z);
            ring.rotation.x = Math.PI / 2;
            self._addMesh(ring);
            cp.ring = ring;
          }
          // racers: pole-sitter on the start edge, the others already rolling on the
          // next edges of the route so the pack is spread out and accelerates cleanly.
          const racers = [];
          const variants = [0, 1, 0];
          const s0 = clamp(spot.s, 12, Math.max(12, spot.edge.length - 8.2));
          const speeds = [7.9, 7.5, 7.2];
          for (let i = 0; i < 3; i++) {
            let edgeI = spot.edge, sI = s0;
            if (i > 0) {
              const pe = graph.edgesById.get(path[Math.min(i - 1, path.length - 1)]);
              if (!pe || pe.length < 10) { edgeI = spot.edge; sI = Math.max(1.5, s0 - i * 5.2); }
              else { edgeI = pe; sI = pe.length * (0.55 - i * 0.08); }
            }
            const car = traffic.addScriptedCar('sport', variants[i], edgeI, sI, {
              speed: speeds[i], ignoreSignals: true, ignoreYield: true,
              chooser: (e) => self._followPath(ev, car, e, path),
            });
            car.emergency = true;
            car.ignoreFollow = true;
            racers.push(car);
          }
          ev.data = {
            start: { x: spot.x, z: spot.z }, racers, path, checkpoints, joined: false, cpIdx: 0, rewarded: false,
            finishOrder: [], racerT: 0, playerT: 0, hintT: 0,
          };
          return true;
        },
        hint(ev) {
          const d = ev.data;
          if (d.rewarded) return '比赛结束！';
          if (d.joined) return `已加入比赛！依次穿过金色检查点 ${d.cpIdx} / ${d.checkpoints.length}`;
          if (ev.age < 14) return '发车倒计时中——开任意一辆车靠近起点的跑车即可加入比赛！';
          return '赛车已经出发，可以在路边围观';
        },
        update(ev, dt, near) {
          const g = self.game;
          const d = ev.data;
          if (d.start) { ev.x = d.start.x; ev.z = d.start.z; }
          // racers finishing
          for (const c of d.racers) {
            if (c.raceFinished && !c._counted) {
              c._counted = true;
              d.finishOrder.push(c.id);
            }
          }
          // player joining / checkpoints
          if (near) {
            const p = g.player;
            const v = g.vehicle;
            if (!d.joined && ev.age < 14 && p.mode === 'car' && v) {
              if (Math.hypot(v.x - d.start.x, v.z - d.start.z) < 18) {
                d.joined = true; d.playerT = 0; g.lastHappyT = g.elapsed;
                g.audio.sfxStunt?.(); g.audio.sfxCoin?.();
                g.hud.toast({ title: '加入街头赛车！', sub: '依次穿过 4 个金色检查点，抢在对手前面冲线！', icon: 'car', variant: 'boost', duration: 2400 });
                g.effects.ring(g._v.hit.set(v.x, 1.2, v.z), [0xffd447, 0xffffff], 2.4, 14);
              }
            }
            if (d.joined && !d.rewarded) {
              d.playerT += dt;
              // keep the event centred on the player's car while racing
              if (v && p.mode === 'car') { ev.x = v.x; ev.z = v.z; }
              const cp = d.checkpoints[d.cpIdx];
              if (cp && v && p.mode === 'car') {
                if (Math.hypot(v.x - cp.x, v.z - cp.z) < 6.0) {
                  if (cp.ring) { self._removeMesh(cp.ring); cp.ring = null; }
                  d.cpIdx++;
                  g.audio.sfxCollect?.('golden');
                  g.effects.ring(g._v.hit.set(cp.x, 1.6, cp.z), [0xffd447, 0xffffff], 2.2, 12);
                  g.score.addStunt(10);
                  if (d.cpIdx >= d.checkpoints.length) {
                    self._reward(ev, 160, 60, '街头赛车冠军！', `用时 ${d.playerT.toFixed(1)} 秒冲线 · +¥160 金币`);
                    self.finish(ev, 'done');
                    return;
                  }
                  g.hud.toast({ title: `检查点 ${d.cpIdx} / ${d.checkpoints.length}`, sub: '继续加速，别被对手超过！', icon: 'flag', variant: 'lap', duration: 1100 });
                }
              }
            }
          }
          // end when all racers finished or time runs out
          const allDone = d.racers.every((c) => c.raceFinished || !c.active);
          if (allDone || ev.age > ev.ttl - 2) {
            if (!d.joined) g.hud.toast({ title: '街头赛车结束', sub: '冠军已经冲线，下次早点到起点加入吧', icon: 'flag', variant: 'info', duration: 1900 });
            self.finish(ev, 'expired');
          }
        },
        cleanup(ev) {
          const d = ev.data || {};
          for (const c of d.racers || []) self.game.traffic.releaseCar(c);
          for (const cp of d.checkpoints || []) if (cp.ring) self._removeMesh(cp.ring);
        },
      },

      /* ------------------------------- robbery ----------------------------- */
      robbery: {
        spawn(ev) {
          const g = self.game;
          const spot = self._pickSpot(34, 74, { sidewalk: true, minLen: 14 });
          if (!spot) return false;
          Object.assign(ev, { x: spot.x, z: spot.z, ttl: 20, radius: 10 });
          const p = g.player;
          const person = self._makePerson(0x2b2f45, 0x1c1f2c, { cap: 0x111827, bag: true });
          const th = {
            x: spot.x, z: spot.z, yaw: Math.atan2(spot.x - p.x, spot.z - p.z), speed: 4.7, phase: 0,
            alive: true, t: 0, turnT: 0, person,
          };
          self._animPerson(person, th.x, th.z, th.yaw, 0, 0);
          self._addMesh(person.group);
          g.pedestrians?.alarm(spot.x, spot.z, 10, 5);
          ev.data = { thief: th, caught: false };
          g.audio.sfxWanted?.();
          return true;
        },
        hint(ev) {
          return ev.data.thief.alive ? '小偷抢了钱包正在逃跑——步行追上他（1.7 米内）或出拳抓住他！' : '抓住了！';
        },
        update(ev, dt, near) {
          const g = self.game;
          const d = ev.data;
          const th = d.thief;
          if (!th.alive) return;
          th.t += dt;
          if (near) {
            const p = g.player;
            // run away from the player, sliding along walls; occasionally sidestep
            let ax = th.x - p.x, az = th.z - p.z;
            const al = Math.hypot(ax, az) || 1;
            ax /= al; az /= al;
            if (th.turnT > 0) th.turnT -= dt;
            else if (Math.random() < 0.02) { th.turnT = 0.7; th.side = Math.random() < 0.5 ? 1 : -1; }
            let dx = ax, dz = az;
            if (th.turnT > 0) {
              const s = th.side || 1;
              dx = ax * 0.45 + (az * s) * 0.9;
              dz = az * 0.45 + (-ax * s) * 0.9;
            }
            const dl = Math.hypot(dx, dz) || 1;
            const step = th.speed * dt;
            if (!self._moveActor(th, (dx / dl) * step, (dz / dl) * step, 0.3)) {
              // blocked: slide along the wall
              if (!self._moveActor(th, ax * step, 0, 0.3) && !self._moveActor(th, 0, az * step, 0.3)) {
                th.turnT = 0.6; th.side = -(th.side || 1);
              }
            }
            th.yaw = Math.atan2(dx, dz);
            th.phase += dt * 11;
            self._animPerson(th.person, th.x, th.z, th.yaw, th.phase, 1.25);
            ev.x = th.x; ev.z = th.z;
            const pd = Math.hypot(p.x - th.x, p.z - th.z);
            if (pd < 1.7 && p.mode === 'foot' && !p.inside && th.t > 0.8) { self._catchThief(ev, false); return; }
            if (ev.age > ev.ttl - 1.5) {
              th.alive = false;
              self._removeMesh(th.person.group);
              g.hud.toast({ title: '小偷溜走了…', sub: '下次看到可疑的人靠近，记得及时出手', icon: 'info', variant: 'info', duration: 1800 });
              self.finish(ev, 'expired');
            }
          } else {
            // far: simple straight run burst
            if (ev.age > ev.ttl - 1.5) {
              th.alive = false;
              self.finish(ev, 'expired');
            }
          }
        },
        cleanup(ev) {
          const d = ev.data || {};
          if (d.thief) self._removeMesh(d.thief.person.group);
        },
      },

      /* -------------------------------- fight ------------------------------ */
      fight: {
        spawn(ev) {
          const g = self.game;
          const spot = self._pickSpot(32, 68, { sidewalk: true, minLen: 14 });
          if (!spot) return false;
          Object.assign(ev, { x: spot.x, z: spot.z, ttl: 26, radius: 10 });
          const a = self._makePerson(0xef4444, 0x334155, { cap: 0x1f2937 });
          const b = self._makePerson(0x3b82f6, 0x1e3a8a, { cap: 0x111827 });
          const d = {
            brawlers: [
              { x: spot.x - 0.7, z: spot.z, yaw: Math.PI / 2, hp: 3, hitT: 0, kx: 0, kz: 0, phase: 0, person: a, swing: 0 },
              { x: spot.x + 0.7, z: spot.z, yaw: -Math.PI / 2, hp: 3, hitT: 0, kx: 0, kz: 0, phase: 0, person: b, swing: 0 },
            ],
            swingT: 0.5, swinger: 0, ended: false, units: [], policeArrived: false, t: 0,
          };
          ev.data = d;
          self._refreshBrawlers(d);
          self._addMesh(a.group); self._addMesh(b.group);
          g.pedestrians?.alarm(spot.x, spot.z, 11, 6);
          d.units = g.policeDispatch.dispatchTo(ev, {
            kind: 'police', count: 1, speed: 7.4, arriveRadius: 8.5, dwell: 5.0,
            onArrive: () => { d.policeArrived = true; },
          });
          return true;
        },
        hint(ev) {
          const d = ev.data;
          return d.policeArrived ? '警察赶到了，斗殴即将平息' : '有人在街边打架——上前按 J 出拳制止，或者等警察来处理';
        },
        update(ev, dt, near) {
          const g = self.game;
          const d = ev.data;
          if (d.ended) return;
          d.t += dt;
          const [a, b] = d.brawlers;
          // knockback decay
          for (const br of d.brawlers) {
            if (br.hitT > 0) br.hitT -= dt;
            if (Math.abs(br.kx) + Math.abs(br.kz) > 0.02) {
              self._moveActor(br, br.kx * dt, br.kz * dt, 0.3);
              const k = Math.exp(-6 * dt);
              br.kx *= k; br.kz *= k;
            } else { br.kx = 0; br.kz = 0; }
            if (br.swing > 0) br.swing -= dt;
            br.phase += dt * 8;
          }
          // keep them facing each other
          for (let i = 0; i < 2; i++) {
            const me = d.brawlers[i], other = d.brawlers[1 - i];
            if (me.hp > 0) me.yaw = Math.atan2(other.x - me.x, other.z - me.z);
          }
          d.swingT -= dt;
          if (d.swingT <= 0 && a.hp > 0 && b.hp > 0) {
            d.swingT = 0.62 + Math.random() * 0.25;
            const atk = d.brawlers[d.swinger], def = d.brawlers[1 - d.swinger];
            d.swinger = 1 - d.swinger;
            atk.swing = 0.3;
            const dist = Math.hypot(atk.x - def.x, atk.z - def.z);
            if (near) g.audio.sfxPunch?.(false);
            if (dist < 1.9 && Math.random() < 0.78) {
              def.hp -= 1;
              def.hitT = 0.35;
              const dx = def.x - atk.x, dz = def.z - atk.z, dl = Math.hypot(dx, dz) || 1;
              def.kx = (dx / dl) * 1.6; def.kz = (dz / dl) * 1.6;
              if (near) g.effects.burst(g._v.hit.set(def.x, 1.25, def.z), { count: 6, colors: [0xffffff, 0xffe066, 0xff8a5c], speed: [1.5, 3], up: 2.4, size: [0.12, 0.22], life: [0.25, 0.4], gravity: 6, radius: 0.25 });
              if (def.hp <= 0) { self._endFight(ev, 'brawl'); return; }
            }
          }
          self._refreshBrawlers(d);
          ev.x = (a.x + b.x) / 2; ev.z = (a.z + b.z) / 2;
          if (d.policeArrived) {
            self._endFight(ev, 'police');
            return;
          }
          if (ev.age > ev.ttl - 3) self._endFight(ev, 'expired');
        },
        cleanup(ev) {
          const d = ev.data || {};
          for (const br of d.brawlers || []) self._removeMesh(br.person.group);
        },
      },

      /* ------------------------------- accident ---------------------------- */
      accident: {
        spawn(ev) {
          const g = self.game;
          const traffic = g.traffic;
          const spot = self._pickSpot(34, 84, { minLen: 22 });
          if (!spot) return false;
          Object.assign(ev, { x: spot.x, z: spot.z, ttl: 30, radius: 12 });
          const edge = spot.edge;
          const sA = clamp(spot.s, 6, edge.length - 8);
          const sB = Math.min(edge.length - 2.2, sA + 3.6);
          const stopChooser = (e) => e.rev || e.toNode.out[0] || e;
          const carA = traffic.addScriptedCar('sedan', 3, edge, sA, { speed: 0, ignoreSignals: true, ignoreYield: true, chooser: stopChooser });
          const carB = traffic.addScriptedCar('delivery', 0, edge, sB, { speed: 0, ignoreSignals: true, ignoreYield: true, chooser: stopChooser });
          for (const c of [carA, carB]) { c.baseSpeed = 0; c.speed = 0; c.emergency = true; }
          const graph = traffic.graph;
          const pose = graph.posOnEdge(edge, sA, { x: 0, z: 0, yaw: 0 });
          const obstacle = traffic.registerObstacle(pose.x, pose.z, 3.3, 34, { edge, s: sA, kind: 'accident' });
          const d = { carA, carB, obstacle, smokeT: 0, t: 0, units: [], baseYaw: pose.yaw, edge, sA, tow: null, towDone: false };
          ev.data = d;
          ev.x = pose.x; ev.z = pose.z;
          // ambulance + police respond
          d.units = g.policeDispatch.dispatchTo(ev, { kind: 'police', count: 1, speed: 7.2, arriveRadius: 9.5, dwell: 4.2 });
          g.policeDispatch.dispatchTo(ev, { kind: 'ambulance', count: 1, speed: 7.0, arriveRadius: 10.5, dwell: 4.2 });
          if (ev.near) g.effects.crash(g._v.hit.set(pose.x, 0.9, pose.z));
          g.pedestrians?.alarm(pose.x, pose.z, 10, 4);
          return true;
        },
        hint() { return '前方发生追尾事故，后车正在减速排队并尝试绕行'; },
        update(ev, dt, near) {
          const g = self.game;
          const d = ev.data;
          d.t += dt;
          const A = d.carA, B = d.carB;
          // keep the crashed cars visually crumpled at an angle (GridCar re-syncs every frame)
          if (A && A.active && A.group) {
            A.group.rotation.set(0, A.yaw - 0.22, 0.05);
          }
          if (B && B.active && B.group) {
            B.group.position.x += 0.45 * Math.cos(d.baseYaw);
            B.group.position.z -= 0.45 * Math.sin(d.baseYaw);
            B.group.rotation.set(0, B.yaw + 0.8, -0.06);
          }
          // 4.1: after the responders finish, a real tow truck arrives, hooks both wrecks & drives off
          const towStart = ev.ttl - 11;
          if (!d.tow && !d.towDone && ev.age > towStart) self._spawnTow(ev);
          if (d.tow) self._updateTow(ev, dt, near);
          if (d.towDone || (!d.tow && ev.age > ev.ttl - 3)) {
            if (near) g.hud.toast({ title: '事故处理完毕', sub: '拖车清理了现场，道路恢复通行', icon: 'check', variant: 'combo', duration: 1900 });
            self.finish(ev, 'done');
            return;
          }
          if (!near) return;
          d.smokeT -= dt;
          if (d.smokeT <= 0) {
            d.smokeT = 0.22;
            const wreck = d.carA || d.carB;
            if (wreck) {
              g.effects.smoke(g._v.hit.set(ev.x, 1.1, ev.z), 0x4b5563, 0.5);
              if (Math.random() < 0.5) g.effects.smoke(g._v.hit.set(ev.x + 0.6, 0.9, ev.z + 0.4), 0x9ca3af, 0.35);
              if (d.t < 5 && Math.random() < 0.35) g.effects.flame(g._v.hit.set(ev.x, 0.7, ev.z));
            }
          }
        },
        cleanup(ev) {
          const d = ev.data || {};
          if (d.obstacle) self.game.traffic.clearObstacle(d.obstacle);
          if (d.carA) self.game.traffic.releaseCar(d.carA);
          if (d.carB) self.game.traffic.releaseCar(d.carB);
          if (d.tow) self._removeTow(d);
        },
      },

      /* --------------------------------- jam ------------------------------- */
      jam: {
        spawn(ev) {
          const g = self.game;
          const traffic = g.traffic;
          const graph = traffic.graph;
          const spot = self._pickSpot(34, 80, { minLen: 20 });
          if (!spot) return false;
          const edge = spot.edge;
          const sHead = edge.length - 3.0; // queue forms just before the junction
          const pose = graph.posOnEdge(edge, sHead, { x: 0, z: 0, yaw: 0 });
          Object.assign(ev, { x: pose.x, z: pose.z, ttl: 24, radius: 12 });
          const obstacle = traffic.registerObstacle(pose.x, pose.z, 2.4, 26, { edge, s: sHead, kind: 'jam' });
          const types = ['sedan', 'taxi', 'suv', 'delivery', 'sedan'];
          const jamCars = [];
          for (let i = 0; i < types.length; i++) {
            const s = sHead - 4.6 * (i + 1) - 1.2;
            if (s < 2.2) break;
            const car = traffic.addScriptedCar(types[i], i % 3, edge, s, { speed: 0.5, ignoreSignals: false, ignoreYield: false });
            car.jamCrawler = true;
            jamCars.push(car);
          }
          ev.data = { obstacle, jamCars, honkT: 1.2, t: 0 };
          return true;
        },
        hint() { return '路段拥堵，排队车辆正在缓慢挪动，后面的车流开始绕路'; },
        update(ev, dt, near) {
          const g = self.game;
          const d = ev.data;
          d.t += dt;
          if (near) {
            d.honkT -= dt;
            if (d.honkT <= 0) { d.honkT = 2.2 + Math.random() * 3; g.audio.sfxHorn?.(0.14, false, 0, true); }
          }
          if (ev.age > ev.ttl - 3) {
            // release: dissolve the obstacle and adopt the queued cars into normal traffic
            g.traffic.clearObstacle(d.obstacle);
            d.obstacle = null;
            for (const c of d.jamCars) {
              if (!c.active) continue;
              c.scripted = false;
              c.noDespawn = false;
              c.jamCrawler = false;
              c.baseSpeed = 3.4 + Math.random() * 1.6;
              if (!c.route || !c.route.length) g.traffic._planFrom(c, c.edge.toNode);
            }
            if (near) g.hud.toast({ title: '拥堵缓解', sub: '车流重新动起来了', icon: 'check', variant: 'combo', duration: 1700 });
            self.finish(ev, 'done');
          }
        },
        cleanup(ev) {
          const d = ev.data || {};
          if (d.obstacle) self.game.traffic.clearObstacle(d.obstacle);
          for (const c of d.jamCars || []) {
            if (c.active && c.scripted) self.game.traffic.releaseCar(c);
          }
        },
      },

      /* -------------------------------- weather ---------------------------- */
      weather: {
        spawn(ev) {
          const g = self.game;
          const cur = g.sky?.weather || 'sunny';
          const opts = (cur === 'sunny' || cur === 'cloudy') ? ['rain', 'storm', 'fog'] : (cur === 'fog' ? ['sunny', 'rain'] : ['sunny', 'cloudy', 'fog']);
          const next = opts[Math.floor(Math.random() * opts.length)];
          const meta = {
            rain: { title: '突发降雨', hint: '雨云压境，路面很快会积水反光，骑车开车小心打滑', icon: 'flag' },
            storm: { title: '雷暴来袭', hint: '雷暴天气！注意闪电与湿滑的路面', icon: 'bolt' },
            fog: { title: '大雾弥漫', hint: '浓雾笼罩城市，能见度骤降', icon: 'info' },
            sunny: { title: '雨过天晴', hint: '云开雾散，阳光重新洒满街道', icon: 'sparkles' },
            cloudy: { title: '云层转厚', hint: '天空阴沉下来，可能要下雨了', icon: 'flag' },
          }[next];
          ev.x = g.player.x; ev.z = g.player.z; ev.ttl = 14; ev.radius = 999;
          ev.title = meta.title; ev.hint = meta.hint; ev.icon = meta.icon;
          ev.data = { weather: next };
          g.sky.setWeather(next, false);
          g.audio.sfxWanted?.();
          return true;
        },
        hint(ev) { return ev.hint; },
        update(ev, dt) { ev.t = (ev.t || 0) + dt; },
        cleanup() {},
      },
    };
    return this._defs;
  }

  /* ------------------------ event-internal callbacks ----------------------- */

  /* ------------------------- 4.1 accident tow truck ------------------------ */

  _spawnTow(ev) {
    const g = this.game;
    const d = ev.data;
    if (!d.edge) return;
    try {
      const proto = getCarPrototype('tow', 0);
      const group = proto.group.clone(true);
      group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
      if (!_towWheelGeo) _towWheelGeo = getWheelGeometry(1, 0.72);
      if (!_towWheelMat) _towWheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.12 });
      const wheels = [];
      for (const w of proto.wheels) {
        const wm = new THREE.Mesh(_towWheelGeo, _towWheelMat);
        wm.scale.setScalar(proto.wheelRadius);
        wm.position.set(w[0], proto.wheelRadius, w[1]);
        wm.castShadow = true;
        group.add(wm);
        wheels.push(wm);
      }
      const pose = g.traffic.graph.posOnEdge(d.edge, Math.max(1, d.sA - 18), _pose);
      group.position.set(pose.x, 0.03, pose.z);
      group.rotation.set(0, pose.yaw, 0);
      g.sm.scene.add(group);
      d.tow = { group, wheels, s: Math.max(1, d.sA - 18), stopS: Math.max(2, d.sA - 4.8), phase: 'arrive', t: 0, wheelR: proto.wheelRadius };
      if (ev.near && g.hud) g.hud.toast({ title: '拖车赶到现场', sub: '正在清理事故车辆，道路即将恢复通行', icon: 'car', variant: 'info', duration: 2000 });
    } catch (e) {
      console.warn('[tow] spawn failed', e);
      d.tow = null;
    }
  }

  _updateTow(ev, dt, near) {
    const g = this.game;
    const d = ev.data;
    const tow = d.tow;
    const edge = d.edge;
    if (!tow || !edge) return;
    tow.t += dt;
    let speed = 0;
    if (tow.phase === 'arrive') {
      speed = 5.6;
      tow.s = Math.min(tow.stopS, tow.s + speed * dt);
      if (tow.s >= tow.stopS - 0.03) { tow.phase = 'dwell'; tow.t = 0; }
    } else if (tow.phase === 'dwell') {
      if (tow.t > 0.8 && d.carB) {
        g.traffic.releaseCar(d.carB);
        d.carB = null;
        if (near) g.effects.ring(g._v.hit.set(ev.x, 1.0, ev.z), [0xffd447, 0xffffff], 2.0, 10);
      }
      if (tow.t > 1.5 && d.carA) {
        g.traffic.releaseCar(d.carA);
        d.carA = null;
        if (near) g.effects.smoke(g._v.hit.set(ev.x, 0.8, ev.z), 0xd1d5db, 0.6);
      }
      if (tow.t > 2.5) { tow.phase = 'leave'; tow.t = 0; }
    } else if (tow.phase === 'leave') {
      speed = 6.2;
      tow.s += speed * dt;
      if (tow.t > 2.9) d.towDone = true;
    }
    const pose = g.traffic.graph.posOnEdge(edge, Math.min(edge.length - 1.2, Math.max(0.5, tow.s)), _pose);
    tow.group.position.set(pose.x, 0.03, pose.z);
    tow.group.rotation.set(0, pose.yaw, 0);
    if (speed > 0) {
      const spin = (speed * dt) / (tow.wheelR || 0.46);
      for (const w of tow.wheels) w.rotation.x += spin;
    }
  }

  _removeTow(d) {
    const tow = d.tow;
    d.tow = null;
    if (!tow) return;
    if (tow.group && tow.group.parent) tow.group.parent.remove(tow.group);
  }

  _followPath(ev, car, edge, path) {
    const i = path.indexOf(edge.id);
    if (i >= 0 && i + 1 < path.length) {
      const out = edge.toNode.out.find((o) => o.id === path[i + 1]);
      if (out) return out;
    }
    car.raceFinished = true;
    car.baseSpeed = 0;
    car.route = null;
    return edge.rev || edge.toNode.out[0] || edge;
  }

  _catchThief(ev, byPunch) {
    const g = this.game;
    const d = ev.data;
    const th = d.thief;
    if (!th.alive) return;
    th.alive = false;
    d.caught = true;
    this._removeMesh(th.person.group);
    g.effects.ring(g._v.hit.set(th.x, 1.2, th.z), [0xffd447, 0xffffff], 2.0, 12);
    g.audio.sfxPunch?.(true);
    this._reward(ev, 40, 30, byPunch ? '一拳抓住小偷！' : '抓住小偷！', '追回被抢的钱包 · +¥40 金币');
    this.finish(ev, 'done');
  }

  _endFight(ev, how) {
    const g = this.game;
    const d = ev.data;
    if (d.ended) return;
    d.ended = true;
    d.endT = 0;
    if (how === 'player') {
      this._reward(ev, 30, 40, '你平息了街头斗殴！', '一拳定音，街坊们纷纷叫好 · +¥30 金币');
      g.economy?.bump?.('ko', 1);
    } else if (how === 'police') {
      g.hud.toast({ title: '警察赶到，斗殴平息', sub: '闹事的人被带走了，街道恢复秩序', icon: 'shield', variant: 'combo', duration: 2100 });
      g.economy?.bump?.('ko', 1);
    } else if (how === 'brawl') {
      g.hud.toast({ title: '斗殴结束', sub: '其中一人被打跑，围观人群渐渐散去', icon: 'info', variant: 'info', duration: 1900 });
    }
    this.finish(ev, how === 'expired' ? 'expired' : 'done');
  }

  _refreshBrawlers(d) {
    for (const br of d.brawlers) {
      const gy = groundHeightAt(br.x, br.z, 0);
      const p = br.person;
      p.group.position.set(br.x, gy + (br.hitT > 0 ? Math.abs(Math.sin(br.hitT * 14)) * 0.12 : 0), br.z);
      p.group.rotation.set(0, br.yaw, 0);
      const swingK = br.swing > 0 ? Math.sin((1 - br.swing / 0.3) * Math.PI) : 0;
      p.armR.rotation.x = -swingK * 1.9 + 0.5;
      p.armL.rotation.x = 0.6 - swingK * 0.4;
      const bob = br.hp > 0 ? Math.sin(br.phase) * 0.12 : 0;
      p.legL.rotation.x = bob; p.legR.rotation.x = -bob;
      if (br.hp <= 0) p.group.rotation.x = -1.2;
    }
  }
}
