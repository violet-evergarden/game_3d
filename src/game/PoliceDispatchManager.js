/**
 * Pelican City 3.0 — PoliceDispatchManager
 *
 * Two jobs:
 *  1. Staffing: keeps the number of cruising patrol cruisers in sync with the
 *     city's daily rhythm (more patrols in the evening & at night) and reports
 *     the night-patrol target to PoliceSystem.
 *  2. Dispatch: sends emergency units (police / ambulance / firetruck) to
 *     dynamic events. Units are real routed GridCars driven by TrafficManager
 *     (they ignore red lights like emergency vehicles), ease to a stop on scene,
 *     dwell while the event plays out, and are recycled afterwards.
 */

const UNIT_TYPE = { police: 'police', ambulance: 'ambulance', firetruck: 'firetruck' };
const UNIT_DWELL = { police: 5.0, ambulance: 4.0, firetruck: 5.5 };

export class PoliceDispatchManager {
  constructor(game) {
    this.game = game;
    this.units = [];
    this.patrolTarget = 2;
    this.stats = { dispatched: 0, arrived: 0, active: 0 };
    this._uid = 0;
  }

  reset() {
    for (const u of [...this.units]) this.releaseUnit(u);
    this.units.length = 0;
    this.patrolTarget = 2;
    this.stats = { dispatched: 0, arrived: 0, active: 0 };
    if (this.game.police) this.game.police.patrolTarget = 2;
  }

  /** Pick a road point 22–50 m from (cx, cz) that can route to destNodeId. */
  _pickStart(cx, cz, destNodeId) {
    const graph = this.game.traffic.graph;
    for (const [rMin, rMax] of [[22, 50], [14, 70], [30, 90]]) {
      for (let attempt = 0; attempt < 20; attempt++) {
        const pt = graph.pickPointNear(cx, cz, rMin, rMax, Math.random, (e, x, z) => {
          if (!this.game.traffic.sameComponent(e.to, destNodeId)) return false;
          if (Math.hypot(x - cx, z - cz) < 15) return false;
          return true;
        }, 4, 6);
        if (!pt) continue;
        const route = this.game.traffic.planRoute(pt.edge.to, destNodeId);
        if (route) return pt;
      }
    }
    return null;
  }

  _destNodeFor(traffic, x, z) {
    const near = traffic.nearestEdge(x, z, 24);
    if (near) {
      // nearest graph node to the incident
      let best = null, bd = Infinity;
      for (const id of [near.edge.from, near.edge.to]) {
        const n = traffic.graph.nodes.get(id);
        if (!n) continue;
        const d = Math.hypot(n.x - x, n.z - z);
        if (d < bd) { bd = d; best = n; }
      }
      if (best) return best;
    }
    let best = null, bd = Infinity;
    for (const n of traffic.graph.nodes.values()) {
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  /**
   * Send emergency unit(s) to an incident.
   * opts: { kind:'police'|'ambulance'|'firetruck', count, speed, arriveRadius, dwell,
   *         onArrive(unit), onScene(unit, dt), onDone(unit), track() → {x,z,node}, spawnRadius }
   */
  dispatchTo(ev, opts = {}) {
    const game = this.game;
    const traffic = game.traffic;
    const player = game.player;
    const kind = opts.kind || 'police';
    const count = opts.count || 1;
    const tx = opts.x ?? ev.x, tz = opts.z ?? ev.z;
    const destNode = opts.destNode || this._destNodeFor(traffic, tx, tz);
    if (!destNode) return [];
    const cx = opts.fromX ?? tx, cz = opts.fromZ ?? tz;
    const out = [];
    for (let i = 0; i < count; i++) {
      const pt = this._pickStart(cx, cz, destNode.id);
      if (!pt) continue;
      const type = UNIT_TYPE[kind] || 'police';
      const speed = (opts.speed ?? (kind === 'police' ? 7.6 : kind === 'firetruck' ? 7.2 : 7.0)) * (1 + i * 0.03);
      const car = traffic.addScriptedCar(type, i % 2, pt.edge, pt.s, {
        speed, ignoreSignals: true, ignoreYield: true, fixedDestNode: destNode.id, tx, tz,
      });
      car.emergency = true;
      car.ignoreFollow = true;
      car.holdCap = null;
      const unit = {
        id: ++this._uid, kind, type, ev, car, tx, tz, destNode: destNode.id,
        arriveRadius: opts.arriveRadius ?? (kind === 'police' ? 9 : 10),
        dwell: opts.dwell ?? (UNIT_DWELL[kind] || 4),
        state: 'enroute', t: 0, onArrive: opts.onArrive || null, onScene: opts.onScene || null,
        onDone: opts.onDone || null, track: opts.track || null, lastTrack: -9,
      };
      this.units.push(unit);
      out.push(unit);
      this.stats.dispatched++;
    }
    if (out.length) this.game.audio?.sfxWanted?.();
    return out;
  }

  releaseUnit(u) {
    if (!u || u.released) return;
    u.released = true;
    if (u.car) {
      u.car.holdCap = null;
      this.game.traffic?.releaseCar(u.car);
    }
    const i = this.units.indexOf(u);
    if (i >= 0) this.units.splice(i, 1);
  }

  /** Units belonging to an event (released when the event ends). */
  releaseEvent(ev) {
    for (const u of [...this.units]) if (u.ev === ev) this.releaseUnit(u);
  }

  update(dt, elapsed) {
    const game = this.game;
    const life = game.cityLife;
    // 1) patrol staffing follows the daily rhythm (more cruisers at night)
    this.patrolTarget = life ? life.nightPatrol : 2;
    if (game.police) game.police.patrolTarget = this.patrolTarget;

    // 2) dispatched units
    let active = 0;
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      const car = u.car;
      if (!car || !car.active) { this.units.splice(i, 1); continue; }
      active++;
      u.t += dt;
      // chase mode: follow a moving target
      if (u.track && u.state === 'enroute' && elapsed - u.lastTrack > 0.6) {
        u.lastTrack = elapsed;
        const tgt = u.track();
        if (tgt) {
          if (tgt.node && (tgt.node !== u.destNode || Math.hypot(tgt.x - u.tx, tgt.z - u.tz) > 12)) {
            u.destNode = tgt.node;
            u.tx = tgt.x; u.tz = tgt.z;
            car.fixedDestNode = tgt.node;
            car.tx = tgt.x; car.tz = tgt.z;
            car.route = null;
            car.routeIdx = -1;
            car.stuckT = 0;
          }
        }
      }
      const d = Math.hypot(car.x - u.tx, car.z - u.tz);
      const node = game.traffic.graph.nodes.get(u.destNode);
      const dNode = node ? Math.hypot(car.x - node.x, car.z - node.z) : Infinity;
      if (u.state === 'enroute') {
        // arrived when close to the incident OR when reaching the destination node
        // (the incident may sit on the pavement a dozen metres off the lane)
        const stopDist = u.track ? d - u.arriveRadius : Math.min(d - u.arriveRadius, dNode - 3.0);
        if (stopDist <= 0.6) {
          u.state = 'onScene';
          car.holdCap = 0;
          car.speed = Math.min(car.speed, 1.2);
          this.stats.arrived++;
          if (u.onArrive) u.onArrive(u);
        } else if (!u.track && stopDist < 22) {
          // ease to a halt at the scene
          car.holdCap = (stopDist + 1.0) * 1.05;
        } else {
          car.holdCap = null;
        }
      } else if (u.state === 'onScene') {
        car.holdCap = 0;
        u.dwell -= dt;
        if (u.onScene) u.onScene(u, dt);
        if (u.dwell <= 0) {
          u.state = 'done';
          if (u.onDone) { u.dwell = 0; u.onDone(u); }
          if (u.state === 'done' && this.units.indexOf(u) >= 0 && !u.keep) this.releaseUnit(u);
        }
      } else if (u.state === 'done') {
        // event code is responsible for releasing; drop stale ones
        u.dwell -= dt;
        if (u.dwell < -8) this.releaseUnit(u);
      }
    }
    this.stats.active = active;
  }

  describe() {
    return {
      patrolTarget: this.patrolTarget,
      active: this.stats.active,
      dispatched: this.stats.dispatched,
      arrived: this.stats.arrived,
      units: this.units.map((u) => ({ kind: u.kind, state: u.state, x: +u.car.x.toFixed(1), z: +u.car.z.toFixed(1), tx: +u.tx.toFixed(1), tz: +u.tz.toFixed(1) })),
    };
  }
}
