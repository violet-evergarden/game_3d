import * as THREE from 'three';
import { GeometryBatch } from '../utils/three.js';
import { ROAD_HALF } from './cityLayout.js';
import { makeRoundedSignTexture } from '../scene/textures.js';
import { clamp, wrapAngle } from '../utils/math.js';
import { GridCar } from '../entities/GridCar.js';
import { isCityWalkable, groundHeightAt } from './walkArea.js';
import { emergencySignalPriority } from './SpikeStrips.js';

/**
 * Pelican City 3.0 — TrafficManager
 *
 * Turns the old "random walk" traffic into a routed, rule-following traffic
 * simulation:
 *   - every managed car has a destination and a Dijkstra-planned route over the
 *     lane graph (city grid + connectors + ring + harbor roads)
 *   - real traffic lights (CityGrid.signalState) hold cars at the stop line
 *   - cars keep headway to the leader (SpawnSystem) and brake for pedestrians
 *   - accidents / road closures register obstacles that queue cars and raise
 *     edge congestion, so upstream cars pick alternative routes
 *   - fixed bus lines with named stops: buses dwell at stops and resume
 *   - ambient traffic density follows the time of day (CityLifeManager)
 *
 * Only `managed` cars (spawned by SpawnSystem or added via addScriptedCar) are
 * driven by this manager; police cruisers keep their own chooser.
 */

export const BUS_LINES = [
  {
    id: 'L1', name: '1 路 · 市中心环线', speed: 4.5, variant: 0,
    stops: [
      { node: 'g:0:-68', label: '北区大道' },
      { node: 'g:0:-34', label: '中央公园北' },
      { node: 'g:0:0', label: '中央广场' },
      { node: 'g:0:34', label: '中央公园' },
      { node: 'g:0:68', label: '南区大道' },
      { node: 'g:68:68', label: '东南街口' },
      { node: 'g:68:34', label: '东区商业街' },
      { node: 'g:68:0', label: '星光影院' },
      { node: 'g:68:-34', label: '东区大道' },
      { node: 'g:68:-68', label: '警察局' },
      { node: 'g:34:-68', label: '东北街口' },
    ],
  },
  {
    id: 'L2', name: 'H1 · 海港线', speed: 4.1, variant: 1,
    stops: [
      { node: 'o:196:-60', label: '港口仓库' },
      { node: 'o:236:-60', label: '冷链仓库' },
      { node: 'o:276:-60', label: '灯塔路口' },
      { node: 'o:276:0', label: '码头广场' },
      { node: 'o:276:60', label: '沙滩步道' },
      { node: 'o:236:60', label: '集装箱码头' },
      { node: 'o:196:60', label: '加油站' },
      { node: 'o:196:0', label: '修车厂' },
    ],
  },
];

const SIGNAL_STOP_BACK = 0.75; // front bumper stops this far before the intersection
// Approach gain for stop-line braking. GridCar damps speed at 2.6/s; gain 1.0 keeps the
// closed loop overdamped so cars settle on the line without oscillating past it.
const STOP_GAIN = 1.0;
const PED_YIELD_LOOK = 8.0; // metres ahead a car scans for pedestrians
const obstacleTmp = { x: 0, z: 0 };

function pointSegDist(px, pz, x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0;
  const l2 = dx * dx + dz * dz || 1;
  let t = ((px - x0) * dx + (pz - z0) * dz) / l2;
  t = Math.max(0, Math.min(1, t));
  const cx = x0 + dx * t, cz = z0 + dz * t;
  return { d: Math.hypot(px - cx, pz - cz), t };
}

function edgePointAt(e, s01, out) {
  if (e.linear) {
    out.x = e.x0 + (e.x1 - e.x0) * s01;
    out.z = e.z0 + (e.z1 - e.z0) * s01;
  } else {
    const a = e.a0 + (e.a1 - e.a0) * s01;
    out.x = Math.cos(a) * e.r;
    out.z = -Math.sin(a) * e.r;
  }
  return out;
}

export class TrafficManager {
  constructor(game, graph) {
    this.game = game;
    this.graph = graph;
    this.spawn = game.spawn;
    this.cityGrid = game.cityGrid;
    this.time = 0;

    this.obstacles = [];
    this._obsId = 0;
    this.congestion = new Map(); // edgeId -> 0..1
    this.stats = { plans: 0, reroutes: 0, yieldStops: 0, signalStops: 0, obstacleStops: 0, arrived: 0, cars: 0 };
    this.busStats = { stops: 0, boardings: 0, buses: 0 };
    this.buses = [];
    this.extraTarget = 0;
    this.lines = BUS_LINES;
    this.linePaths = new Map();
    this.enabled = true;

    this._congT = 0;
    this._busTimer = 1.4;
    this._pedCells = new Map();
    this._tmpPose = { x: 0, z: 0, yaw: 0 };
    this._tmpA = { x: 0, z: 0 };
    this._tmpB = { x: 0, z: 0 };

    // connected components (city+ring vs. harbor grid) so destinations stay reachable
    this._buildComponents();
    this._buildBusStops();
    this._ensureLinePaths();
  }

  /* ------------------------------ construction ----------------------------- */

  _buildComponents() {
    const parent = new Map();
    const find = (id) => {
      let p = parent.get(id);
      if (p === undefined) { parent.set(id, id); return id; }
      while (p !== parent.get(p)) p = parent.get(p);
      let c = id;
      while (c !== p) { const n = parent.get(c); parent.set(c, p); c = n; }
      return p;
    };
    for (const n of this.graph.nodes.values()) find(n.id);
    for (const e of this.graph.edges) {
      const a = find(e.from), b = find(e.to);
      if (a !== b) parent.set(a, b);
    }
    this._compParent = parent;
    this._comp = new Map();
    for (const id of this.graph.nodes.keys()) this._comp.set(id, find(id));
  }

  sameComponent(aId, bId) {
    return this._comp.get(aId) === this._comp.get(bId);
  }

  _buildBusStops() {
    this.stopGroup = new THREE.Group();
    this.stopGroup.name = 'BusStops';
    this.busStops = [];
    const poleBatch = new GeometryBatch();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b3445, roughness: 0.6, metalness: 0.35 });
    const stops = [];
    for (const line of BUS_LINES) {
      for (const st of line.stops) {
        const n = this.graph.nodes.get(st.node);
        if (!n) continue;
        if (stops.some((o) => o.node === st.node)) continue;
        stops.push({ node: st.node, label: st.label, lineId: line.id, x: n.x, z: n.z });
      }
    }
    for (let i = 0; i < stops.length; i++) {
      const st = stops[i];
      // sign stands on the sidewalk at the south-east corner of the stop node
      let sx = st.x + ROAD_HALF + 2.3, sz = st.z + ROAD_HALF + 2.4;
      if (!isCityWalkable(sx, sz, 0.25)) { sx = st.x + ROAD_HALF + 1.9; sz = st.z - ROAD_HALF - 2.2; }
      if (!isCityWalkable(sx, sz, 0.25)) { sx = st.x + ROAD_HALF + 2.0; sz = st.z + ROAD_HALF + 1.6; }
      const gy = groundHeightAt(sx, sz, 0);
      st.px = sx; st.pz = sz;
      poleBatch.addCylinder(0.055, 0.07, 2.7, poleMat, { pos: [sx, gy + 1.35, sz], segments: 8 });
      const tex = makeRoundedSignTexture({ text: st.label, sub: `公交站 · ${st.lineId}`, bg: '#163a6b', fg: '#ffffff', border: '#ffd447', w: 384, h: 160 });
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.62),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.28 }),
      );
      sign.position.set(sx, gy + 2.55, sz);
      sign.rotation.y = Math.atan2(st.x - sx, st.z - sz);
      sign.name = `BusStop-${st.lineId}-${st.label}`;
      this.stopGroup.add(sign);
      // a small blue/white bus-stop post box
      // 4.0: post box merged into the shared pole batch (was one material + mesh per stop)
      if (!this._busPostMat) this._busPostMat = new THREE.MeshStandardMaterial({ color: 0x2f6fd0, roughness: 0.5 });
      const scy = Math.cos(sign.rotation.y), ssy = Math.sin(sign.rotation.y);
      poleBatch.addBox(0.36, 0.5, 0.12, this._busPostMat, { pos: [sx - ssy * 0.05, gy + 1.55, sz - scy * 0.05], rot: [0, sign.rotation.y, 0] });
      st.sign = sign;
    }
    this.stopGroup.add(poleBatch.build({ castShadow: false, receiveShadow: false, name: 'BusStopPoles' }));
    this.game.sm.scene.add(this.stopGroup);
    this.busStops = stops;
  }

  _ensureLinePaths() {
    for (const line of BUS_LINES) {
      if (line._path) continue;
      const edges = [];
      const stopEdges = Object.create(null);
      let ok = true;
      for (let i = 0; i < line.stops.length; i++) {
        const a = line.stops[i].node;
        const b = line.stops[(i + 1) % line.stops.length].node;
        const seg = this.planRoute(a, b, { static: true });
        if (!seg || !seg.length) { ok = false; break; }
        for (const id of seg) edges.push(id);
        if (stopEdges[seg[seg.length - 1]] === undefined) stopEdges[seg[seg.length - 1]] = (i + 1) % line.stops.length;
      }
      line._path = ok ? edges : null;
      line._stopEdges = stopEdges;
      if (ok) this.linePaths.set(line.id, edges);
    }
  }

  /* -------------------------------- routing -------------------------------- */

  _edgeBlocked(e) {
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (o.edgeId === e.id) return true;
      const d = this.edgeDistanceTo(e, o.x, o.z);
      if (d < o.r + 0.8) return true;
    }
    return false;
  }

  edgeDistanceTo(e, px, pz) {
    if (e.linear) return pointSegDist(px, pz, e.x0, e.z0, e.x1, e.z1).d;
    let best = Infinity;
    for (let i = 0; i <= 4; i++) {
      edgePointAt(e, i / 4, obstacleTmp);
      const d = Math.hypot(px - obstacleTmp.x, pz - obstacleTmp.z);
      if (d < best) best = d;
    }
    return best;
  }

  /**
   * Dijkstra over graph nodes. Cost = length, inflated by live congestion and
   * penalties for U-turns, sharp turns and obstacles so cars detour around jams.
   */
  planRoute(fromId, toId, opts = {}) {
    if (fromId === toId) return [];
    const nodes = this.graph.nodes;
    if (!nodes.has(fromId) || !nodes.has(toId)) return null;
    const dist = new Map([[fromId, 0]]);
    const prev = new Map();
    const done = new Set();
    for (;;) {
      let u = null, ud = Infinity;
      for (const [id, d] of dist) {
        if (!done.has(id) && d < ud) { ud = d; u = id; }
      }
      if (u === null) break;
      if (u === toId) break;
      done.add(u);
      const node = nodes.get(u);
      const pe = prev.get(u)?.edge || null;
      for (let k = 0; k < node.out.length; k++) {
        const e = node.out[k];
        let cost = e.length;
        if (!opts.static) {
          const cg = this.congestion.get(e.id) || 0;
          cost *= 1 + 3.2 * cg;
          if (this._edgeBlocked(e)) cost += 420;
        }
        if (pe) {
          if (e.physId === pe.physId) cost += opts.uturn ?? 60; // U-turn onto the reverse lane (emergency units: cheap)
          else {
            const turn = wrapAngle(e.yaw0 - pe.yaw1);
            if (Math.abs(turn) > 0.6) cost += 4 + (turn > 0 ? 1.5 : 0);
          }
        }
        if (e.kind === 'ring' && pe && pe.kind === 'ring' && e.laneIndex !== pe.laneIndex) cost += 2;
        const v = e.to;
        const nd = ud + cost;
        const old = dist.get(v);
        if (old === undefined || nd < old) {
          dist.set(v, nd);
          prev.set(v, { edge: e, from: u });
        }
      }
    }
    if (!prev.has(toId)) return null;
    const out = [];
    let cur = toId;
    while (cur !== fromId) {
      const p = prev.get(cur);
      if (!p) return null;
      out.push(p.edge.id);
      cur = p.from;
    }
    out.reverse();
    return out;
  }

  _pickDestination(car, fromNode) {
    const comp = this._comp.get(fromNode.id);
    const pool = [];
    for (const n of this.graph.nodes.values()) {
      if (this._comp.get(n.id) !== comp || n.id === fromNode.id) continue;
      const d = Math.hypot(n.x - fromNode.x, n.z - fromNode.z);
      const outer = fromNode.kind === 'outer';
      if (outer) { if (d >= 26 && d <= 150) pool.push(n); }
      else if (d >= 55 && d <= 260) pool.push(n);
    }
    if (!pool.length) {
      for (const n of this.graph.nodes.values()) if (this._comp.get(n.id) === comp && n.id !== fromNode.id) pool.push(n);
    }
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : fromNode;
  }

  _planFrom(car, fromNode) {
    let dest = this._pickDestination(car, fromNode);
    let ids = this.planRoute(fromNode.id, dest.id);
    if (!ids || !ids.length) {
      // fall back to any reachable neighbour
      dest = this._pickDestination(car, fromNode);
      ids = this.planRoute(fromNode.id, dest.id);
    }
    car.route = ids || [];
    car.routeIdx = -1;
    car.destNode = dest.id;
    car.dest = { node: dest.id, x: dest.x, z: dest.z };
    car.routePlans = (car.routePlans || 0) + 1;
    this.stats.plans++;
  }

  /** Called by SpawnSystem for every ambient traffic car it (re)spawns. */
  onCarSpawned(car) {
    car.managed = true;
    car.tmCap = Infinity;
    car.rerouteRequested = false;
    car.stuckT = 0;
    car._yielding = false;
    car.chooser = (e) => this.chooseNext(car, e);
    if (car.edge) this._planFrom(car, car.edge.toNode);
    return car;
  }

  /** Call whenever a car changes its mind at the node where `edge` ends. */
  chooseNext(car, edge) {
    if (car.isBus) return this.busNext(car, edge);
    const node = edge.toNode;
    if (car.rerouteRequested) {
      car.rerouteRequested = false;
      const destId = car.fixedDestNode || car.destNode;
      if (destId && destId !== node.id && node.out.length > 1) {
        const ids = this.planRoute(node.id, destId);
        if (ids && ids.length) {
          const prevNext = car.route && car.route[car.routeIdx + 1];
          if (ids[0] !== prevNext) this.stats.reroutes++;
          car.route = ids;
          car.routeIdx = -1;
        }
      }
    }
    const followRoute = () => {
      let route = car.route;
      if (!route || route[car.routeIdx] !== edge.id) {
        const idx = route ? route.indexOf(edge.id, Math.max(0, car.routeIdx)) : -1;
        if (idx >= 0) car.routeIdx = idx;
        else {
          if (car.fixedDestNode) {
            const ids = this.planRoute(node.id, car.fixedDestNode, car.emergency ? { uturn: 6 } : undefined);
            car.route = ids || [];
            car.routeIdx = -1;
          } else this._planFrom(car, node);
          route = car.route;
        }
      }
      route = car.route;
      if (route && car.routeIdx + 1 < route.length) {
        const out = node.out.find((o) => o.id === route[car.routeIdx + 1]);
        if (out) { car.routeIdx++; return out; }
      }
      // route finished (or broken): plan the next leg
      if (car.fixedDestNode) {
        const ids = this.planRoute(node.id, car.fixedDestNode, car.emergency ? { uturn: 6 } : undefined);
        if (ids && ids.length) {
          const out = node.out.find((o) => o.id === ids[0]);
          if (out) { car.route = ids; car.routeIdx = 0; return out; }
        }
        return edge.rev || node.out[0] || edge;
      }
      this.stats.arrived++;
      this._planFrom(car, node);
      const r2 = car.route;
      const out2 = r2 && r2.length ? node.out.find((o) => o.id === r2[0]) : null;
      car.routeIdx = 0;
      return out2 || edge.rev || node.out[0] || edge;
    };
    return followRoute();
  }

  nearestEdge(x, z, maxDist = 12) {
    let best = null, bd = maxDist;
    for (const e of this.graph.edges) {
      const d = this.edgeDistanceTo(e, x, z);
      if (d < bd) {
        bd = d;
        let s = 0;
        if (e.linear) {
          const r = pointSegDist(x, z, e.x0, e.z0, e.x1, e.z1);
          s = r.t * e.length;
        } else {
          let bd2 = Infinity;
          for (let i = 0; i <= 16; i++) {
            edgePointAt(e, i / 16, obstacleTmp);
            const dd = Math.hypot(x - obstacleTmp.x, z - obstacleTmp.z);
            if (dd < bd2) { bd2 = dd; s = (i / 16) * e.length; }
          }
        }
        best = { edge: e, s, dist: bd };
      }
    }
    return best;
  }

  /* ------------------------------- obstacles ------------------------------- */

  /**
   * Mark a blocked stretch of road (accident, jam, roadwork). Cars queue behind
   * it and routing penalises the blocked edge so upstream traffic detours.
   */
  registerObstacle(x, z, radius = 3.2, ttl = 30, opts = {}) {
    let edge = opts.edge || null;
    let s = opts.s;
    if (!edge) {
      const near = this.nearestEdge(x, z, 14);
      if (near) { edge = near.edge; s = near.s; }
    }
    if (s === undefined && edge) s = edge.length * 0.5;
    const obs = {
      x, z, r: radius, until: this.time + ttl, edgeId: edge ? edge.id : null, edge: edge || null, s: s ?? 0,
      kind: opts.kind || 'block',
    };
    this._obsId = this._obsId || 0;
    obs.id = ++this._obsId;
    this.obstacles.push(obs);
    if (edge) this.congestion.set(edge.id, Math.max(this.congestion.get(edge.id) || 0, 0.75));
    return obs;
  }

  clearObstacle(obs) {
    const i = this.obstacles.indexOf(obs);
    if (i >= 0) this.obstacles.splice(i, 1);
  }

  /* --------------------------------- buses --------------------------------- */

  _spawnBus(line, player) {
    if (!line._path || !line._path.length) return null;
    const edges = line._path;
    // choose a start edge on the line near the player (26–90 m, inside the despawn range)
    // — only while the player is actually in the neighbourhood of this line.
    const cands = [];
    for (let i = 0; i < edges.length; i++) {
      const e = this.graph.edgesById.get(edges[i]);
      if (!e) continue;
      if (line._stopEdges && line._stopEdges[e.id] !== undefined) continue; // don't spawn right on a stop
      edgePointAt(e, 0.5, this._tmpA);
      const d = Math.hypot(this._tmpA.x - player.x, this._tmpA.z - player.z);
      if (!(d > 26 && d < 90)) continue;
      if (this.buses.some((b) => b.active && b.busLine === line.id && Math.hypot(b.x - this._tmpA.x, b.z - this._tmpA.z) < 22)) continue;
      cands.push({ i, d });
    }
    if (!cands.length) return null;
    const idx = cands[Math.floor(Math.random() * cands.length)].i;
    const edge = this.graph.edgesById.get(edges[idx]);
    if (!edge || edge.length < 12) return null;
    const s = edge.length * (0.3 + Math.random() * 0.35);
    const car = this.spawn.carPool.pop() || new GridCar();
    car.configure({ type: 'bus', variant: line.variant || 0, edge, s, speed: line.speed, graph: this.graph });
    car.baseSpeed = line.speed;
    car.isBus = true;
    car.busLine = line.id;
    car.busPath = edges;
    car.busStopEdges = line._stopEdges;
    car.busIdx = idx;
    car.dwellT = 0;
    car.busLastDwell = null;
    car.noDespawn = false;
    car.managed = true;
    car.tmCap = Infinity;
    car.ignoreYield = false;
    car.chooser = (e) => this.busNext(car, e);
    this.spawn.group.add(car.group);
    this.spawn.cars.push(car);
    this.buses.push(car);
    this.busStats.buses++;
    return car;
  }

  busNext(car, edge) {
    const node = edge.toNode;
    const path = car.busPath;
    if (path && path.length > 1) {
      const i = path.indexOf(edge.id, Math.max(0, car.busIdx - 1));
      if (i >= 0) {
        const nextIdx = (i + 1) % path.length;
        const out = node.out.find((o) => o.id === path[nextIdx]);
        if (out) { car.busIdx = nextIdx; car.busLastDwell = null; return out; }
      }
    }
    // path broken: rejoin the line by heading to the next stop node
    const line = BUS_LINES.find((l) => l.id === car.busLine);
    if (line) {
      const cursor = (car.busStopCursor || 0) % line.stops.length;
      const stop = line.stops[cursor];
      const ids = this.planRoute(node.id, stop.node, { static: true });
      if (ids && ids.length) {
        const out = node.out.find((o) => o.id === ids[0]);
        if (out) {
          car.busPath = ids.slice();
          car.busIdx = 0;
          car.busLastDwell = null;
          car.busStopEdges = { [ids[ids.length - 1]]: cursor };
          return out;
        }
      }
    }
    // last resort: leave the line and drive as normal traffic
    car.isBus = false;
    car.busLine = null;
    car.busPath = null;
    car.chooser = (e) => this.chooseNext(car, e);
    this._planFrom(car, node);
    const r = car.route;
    const out2 = r && r.length ? node.out.find((o) => o.id === r[0]) : null;
    car.routeIdx = 0;
    return out2 || edge.rev || node.out[0] || edge;
  }

  _updateBuses(dt, player) {
    // drop buses that were despawned / stolen / recycled
    for (let i = this.buses.length - 1; i >= 0; i--) {
      const b = this.buses[i];
      if (!b.active || this.spawn.cars.indexOf(b) < 0) {
        if (b.active) { b.isBus = false; }
        this.buses.splice(i, 1);
      }
    }
    const life = this.game.cityLife;
    const want = life ? life.busService : { L1: 3, L2: 1 };
    this._busTimer -= dt;
    if (this._busTimer <= 0) {
      this._busTimer = 1.0;
      for (const line of BUS_LINES) {
        const target = (want && want[line.id]) || 0;
        let have = 0;
        for (const b of this.buses) if (b.active && b.busLine === line.id) have++;
        if (have < target && this.spawn.cars.length < this.spawn.maxCars - 2) this._spawnBus(line, player);
      }
    }
    // dwell at stops
    for (const b of this.buses) {
      if (!b.active) continue;
      if (b.dwellT > 0) {
        b.dwellT -= dt;
        b.tmCap = 0;
        b.stopReason = 'stop';
        if (b.dwellT <= 0) { b.dwellT = 0; b.speed = Math.min(b.speed, 1.5); }
        continue;
      }
      if (b.mode === 'edge' && b.edge && b.busStopEdges && b.busStopEdges[b.edge.id] !== undefined && b.busLastDwell !== b.edge.id) {
        if (b.edge.length - (b.s + b.halfLength) < 1.9 && b.speed < 3.2) {
          b.dwellT = 2.6;
          b.busLastDwell = b.edge.id;
          b.tmCap = 0;
          b.stopReason = 'stop';
          this.busStats.stops++;
          const d = player ? Math.hypot(b.x - player.x, b.z - player.z) : 999;
          if (d < 40) {
            const idx = b.busStopEdges[b.edge.id];
            const line = BUS_LINES.find((l) => l.id === b.busLine);
            const label = line?.stops?.[idx]?.label || '';
            this.game.audio?.sfxDoor?.();
            this.game.hud?.toast?.({ title: `公交车到站 · ${label}`, sub: `${line?.name || '公交'} 正在上下客`, icon: 'flag', variant: 'info', duration: 1500 });
          }
        }
      }
    }
  }

  /* ------------------------------ scripted cars ----------------------------- */

  /** Create a manager-driven car for events (race, dispatch, accident). */
  addScriptedCar(type, variant, edge, s, opts = {}) {
    const car = this.spawn.carPool.pop() || new GridCar();
    car.configure({ type, variant, edge, s, speed: opts.speed ?? 4, graph: this.graph });
    car.baseSpeed = opts.speed ?? 4;
    car.managed = true;
    car.scripted = true;
    car.noDespawn = opts.noDespawn !== false;
    car.ignoreSignals = Boolean(opts.ignoreSignals);
    car.ignoreYield = Boolean(opts.ignoreYield);
    car.ignoreFollow = Boolean(opts.ignoreFollow);
    car.tmCap = Infinity;
    car.fixedDestNode = opts.fixedDestNode || null;
    car.tx = opts.tx ?? 0;
    car.tz = opts.tz ?? 0;
    car.hasDest = Boolean(opts.fixedDestNode);
    car.chooser = opts.chooser || ((e) => this.chooseNext(car, e));
    car.route = opts.route ? opts.route.slice() : null;
    car.routeIdx = -1;
    if (!car.fixedDestNode && !car.route) this._planFrom(car, car.edge.toNode);
    this.spawn.group.add(car.group);
    this.spawn.cars.push(car);
    return car;
  }

  releaseCar(car) {
    if (!car) return;
    const i = this.spawn.cars.indexOf(car);
    if (i >= 0) this.spawn.cars.splice(i, 1);
    car.scripted = false;
    car.managed = false;
    car.noDespawn = false;
    car.fixedDestNode = null;
    car.ignoreSignals = false;
    car.ignoreYield = false;
    car.ignoreFollow = false;
    car.chooser = null;
    car.route = null;
    car.tmCap = Infinity;
    if (car.active) car.deactivate();
    if (this.spawn.carPool.indexOf(car) < 0) this.spawn.carPool.push(car);
  }

  /* --------------------------------- update -------------------------------- */

  reset() {
    for (const o of this.obstacles) { /* nothing attached */ }
    this.obstacles.length = 0;
    this.congestion.clear();
    for (const b of this.buses) { if (b.active) { b.isBus = false; b.active = false; b.detach?.(); } }
    this.buses.length = 0;
    this.extraTarget = 0;
    this._busTimer = 2.8;
    this._congT = 0;
    this.time = 0;
    this.stats = { plans: 0, reroutes: 0, yieldStops: 0, signalStops: 0, obstacleStops: 0, arrived: 0, cars: 0 };
    this.busStats = { stops: 0, boardings: 0, buses: 0 };
  }

  signalState(axis) {
    return this.cityGrid?.signalState ? this.cityGrid.signalState(axis) : 'green';
  }

  _pedBuckets(peds, player) {
    const cells = this._pedCells;
    cells.clear();
    const add = (x, z, obj) => {
      const k = (Math.floor(x / 8) + 512) * 1024 + (Math.floor(z / 8) + 512); // numeric key (no string churn)
      let arr = cells.get(k);
      if (!arr) { arr = []; cells.set(k, arr); }
      arr.push(obj);
    };
    if (peds) {
      for (let i = 0; i < peds.length; i++) {
        const p = peds[i];
        if (p.hidden) continue;
        add(p.wx, p.wz, p);
      }
    }
    if (player && player.mode === 'foot' && !player.inside && !this.game.dying) {
      add(player.x, player.z, { wx: player.x, wz: player.z, isPlayer: true });
    }
    return cells;
  }

  update(dt, elapsed, player, ctx = {}) {
    this.time += dt;
    if (!this.enabled) return;
    this.spawn.extraTarget = this.extraTarget;
    const cars = this.spawn.cars;
    const sf = this.game.difficulty?.trafficSpeedMul || 1;
    const peds = ctx.peds || this.game.pedestrians?.list || null;
    const cells = this._pedBuckets(peds, player);
    // 4.1 adaptive signals: feed per-axis approach demand + emergency pre-emption to CityGrid
    if (this.cityGrid?.setSignalDemand) {
      let dz = 0, dx = 0, prio = null;
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        if (!c.active || c.mode !== 'edge' || !c.edge || c.edge.kind !== 'grid' || !c.edge.toNode || c.edge.toNode.kind !== 'grid') continue;
        const stopS = c.edge.length - SIGNAL_STOP_BACK;
        const d = stopS - (c.s + c.halfLength);
        if (!c.ignoreSignals && d > -1.2 && d < 26) {
          if (c.edge.axis === 'z') dz++; else dx++;
        }
        if (prio === null && c.emergency && c.speed > 1.2 && d > -2 && d < 46) prio = c.edge.axis;
      }
      // 4.4: the player driving an emergency vehicle (police / ambulance / firetruck)
      // toward a grid crossroads pre-empts the lights on their travel axis too — AI
      // emergency units keep precedence (prio ?? pAxis) and null means normal control.
      const pl = this.game.player;
      const pv = this.game.vehicle;
      let pAxis = null;
      if (pv && pl && pl.mode === 'car' && !this.game.dying) {
        pAxis = emergencySignalPriority(pv, pv.x, pv.z, Math.sin(pv.yaw), Math.cos(pv.yaw), pv.speed);
      }
      this.cityGrid.setSignalDemand(dz, dx);
      this.cityGrid.setSignalPriority(prio ?? pAxis);
    }
    const signalZ = this.signalState('z');
    const signalX = this.signalState('x');
    // expire obstacles
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      if (this.obstacles[i].until <= this.time) this.obstacles.splice(i, 1);
    }

    let managed = 0;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!c.active) continue;
      if (!c.managed && c.tmCap === undefined) continue;
      if (c.skidded) { c.tmCap = Infinity; continue; }
      if (!c.managed) continue;
      managed++;
      let cap = Infinity;
      let reason = null;
      const edge = c.edge;

      // ---- 1. traffic lights (city grid crossroads) ----
      if (!c.ignoreSignals && c.mode === 'edge' && edge && edge.kind === 'grid' && edge.toNode && edge.toNode.kind === 'grid') {
        const state = edge.axis === 'z' ? signalZ : signalX;
        if (state !== 'green') {
          const stopS = edge.length - SIGNAL_STOP_BACK;
          const front = c.s + c.halfLength;
          const d = stopS - front;
          const canStop = state === 'red' || d > 1.4;
          if (canStop && d > -0.35) {
            const c2 = d <= 0.06 ? 0 : d * STOP_GAIN;
            if (c2 < cap) { cap = c2; reason = 'signal'; }
          }
        }
      }

      // ---- 2. bus stop approach ----
      if (c.isBus && c.mode === 'edge' && edge && c.busStopEdges && c.busStopEdges[edge.id] !== undefined && c.busLastDwell !== edge.id) {
        const stopS = edge.length - 0.8;
        const front = c.s + c.halfLength;
        const d = stopS - front;
        if (d > -0.4) {
          const c2 = d <= 0.06 ? 0 : d * STOP_GAIN;
          if (c2 < cap) { cap = c2; reason = 'stop'; }
        }
      }

      // ---- 3. road obstacles ahead on the current edge ----
      if (c.mode === 'edge' && edge) {
        for (let k = 0; k < this.obstacles.length; k++) {
          const o = this.obstacles[k];
          if (o.edgeId !== edge.id) {
            if (Math.abs(o.x - c.x) > 26 || Math.abs(o.z - c.z) > 26) continue;
            if (this.edgeDistanceTo(edge, o.x, o.z) > o.r + 0.6) continue;
          }
          // obstacle must be ahead of the car on this edge
          let obsS = o.edgeId === edge.id ? o.s : null;
          if (obsS === null) {
            if (edge.linear) obsS = pointSegDist(o.x, o.z, edge.x0, edge.z0, edge.x1, edge.z1).t * edge.length;
            else obsS = o.s ?? edge.length * 0.5;
          }
          if (obsS > c.s - 1.5) {
            const d = obsS - o.r - (c.s + c.halfLength) - 0.5;
            const c2 = d <= 0.06 ? 0 : d * STOP_GAIN;
            if (c2 < cap) { cap = c2; reason = 'obstacle'; }
          }
        }
      }

      // ---- 4. yield to pedestrians (and the walking pelican) ----
      if (!c.ignoreYield && !c.isBus && c.speed > 0.15) {
        const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
        const look = c.halfLength + PED_YIELD_LOOK;
        // yield box = lane corridor directly ahead; players peds-table uses 8 m cells
        const cx0 = Math.floor((c.x + fx * (look * 0.5) - look) / 8), cx1 = Math.floor((c.x + fx * (look * 0.5) + look) / 8);
        const cz0 = Math.floor((c.z + fz * (look * 0.5) - look) / 8), cz1 = Math.floor((c.z + fz * (look * 0.5) + look) / 8);
        for (let gx = cx0; gx <= cx1 && cap > 0.2; gx++) {
          for (let gz = cz0; gz <= cz1 && cap > 0.2; gz++) {
            const arr = cells.get((gx + 512) * 1024 + (gz + 512));
            if (!arr) continue;
            for (let a = 0; a < arr.length; a++) {
              const p = arr[a];
              const dx = p.wx - c.x, dz = p.wz - c.z;
              const fwd = dx * fx + dz * fz;
              if (fwd <= c.halfLength * 0.5 || fwd > look) continue;
              const lat = Math.abs(dx * fz - dz * fx);
              if (lat > c.halfWidth + 0.8) continue;
              const d = fwd - c.halfLength - 0.7;
              const c2 = d <= 0.06 ? 0 : d * STOP_GAIN;
              if (c2 < cap) { cap = c2; reason = 'ped'; }
            }
          }
        }
      }

      c.tmCap = cap;
      c.stopReason = reason;
    }
    this.stats.cars = managed;

    // dwell overrides for buses & event hold (set after caps so they win)
    this._updateBuses(dt, player);
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!c.active) continue;
      if (c.holdCap !== undefined && c.holdCap !== null) { c.tmCap = Math.min(c.tmCap ?? Infinity, c.holdCap); }
      if (c.stopReason === 'ped' && c.tmCap < 0.3 && c.speed < 0.25 && !c._yielding) { c._yielding = true; this.stats.yieldStops++; }
      if (c.stopReason !== 'ped' && c.speed > 1.5) c._yielding = false;
      if (c.stopReason === 'signal' && c.tmCap < 0.2 && c.speed < 0.2 && !c._sigStopped) { c._sigStopped = true; this.stats.signalStops++; }
      if (c.speed > 1.5 || c.stopReason !== 'signal') c._sigStopped = false;
    }

    // ---- congestion map + stuck detection / rerouting ----
    this._congT -= dt;
    if (this._congT <= 0) {
      this._congT = 0.4;
      const acc = new Map();
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        if (!c.active || c.skidded || !c.managed || !c.edge) continue;
        const r = clamp(c.speed / Math.max(1.2, (c.baseSpeed || 4) * sf), 0, 1.1);
        let a = acc.get(c.edge.id);
        if (!a) { a = { n: 0, sum: 0 }; acc.set(c.edge.id, a); }
        a.n++; a.sum += r;
      }
      for (const [id, a] of acc) {
        let target = a.n >= 2 ? clamp(1 - a.sum / a.n, 0, 1) : (a.sum < 0.45 ? 0.3 : 0);
        if (a.sum / a.n < 0.05) target = 1;
        const cur = this.congestion.get(id) || 0;
        this.congestion.set(id, cur + (target - cur) * 0.5);
      }
      for (const [id, v] of this.congestion) {
        if (!acc.has(id)) {
          const nv = v * 0.82;
          if (nv < 0.03) this.congestion.delete(id); else this.congestion.set(id, nv);
        }
      }
    }
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!c.active || !c.managed || c.ignoreSignals || c.isBus || c.skidded) continue;
      if (c.edge) {
        const cg = this.congestion.get(c.edge.id) || 0;
        const blocked = c.stopReason === 'obstacle' || (cg > 0.62 && c.speed < 0.9 && !c.ignoreYield);
        if (blocked && c.mode === 'edge') {
          c.stuckT = (c.stuckT || 0) + dt;
          if (c.stuckT > 2.0) {
            c.stuckT = 0;
            c.rerouteRequested = true;
          }
        } else if (c.stuckT > 0) c.stuckT = Math.max(0, c.stuckT - dt * 2);
      }
    }
  }

  /** Active bus line snapshot for HUD / tests. */
  busesInfo() {
    return this.buses.filter((b) => b.active).map((b) => ({
      line: b.busLine, x: +b.x.toFixed(1), z: +b.z.toFixed(1), speed: +b.speed.toFixed(1), dwelling: b.dwellT > 0,
    }));
  }
}
