import {
  STREETS,
  ROAD_HALF,
  LANE_OFFSET,
  CONNECTOR_END,
  RING_LANE_RADII,
  RING_GATES,
  RING_MID,
} from './cityLayout.js';
import { wrapAngle } from '../utils/math.js';
import { OUTER } from './outerZones.js';

const HALF_PI = Math.PI / 2;
/** Ring arc edges start/end a few metres after each gate so turn curves can blend smoothly. */
const RING_SHIFT = 0.055;
const CURVE_SAMPLES = 14;

function dirOfYaw(yaw) {
  return { x: Math.sin(yaw), z: Math.cos(yaw) };
}

function makeLineEdge({ id, kind, physId, from, to, p0, p1, yaw, meta = {} }) {
  const length = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  return {
    id, kind, physId, from, to,
    linear: true,
    p0, p1, yaw0: yaw, yaw1: yaw,
    x0: p0.x, z0: p0.z, x1: p1.x, z1: p1.z,
    length,
    ...meta,
  };
}

function makeArcEdge({ id, physId, from, to, r, a0, a1, meta = {} }) {
  return {
    id, kind: 'ring', physId, from, to,
    linear: false,
    r, a0, a1,
    p0: { x: Math.cos(a0) * r, z: -Math.sin(a0) * r },
    p1: { x: Math.cos(a1) * r, z: -Math.sin(a1) * r },
    yaw0: a0 + Math.PI,
    yaw1: a1 + Math.PI,
    length: r * (a1 - a0),
    ...meta,
  };
}

/** A smooth cubic-Bézier connector between the end of one lane and the start of the next. */
function buildCurve(e0, e1) {
  const p0x = e0.p1.x;
  const p0z = e0.p1.z;
  const p3x = e1.p0.x;
  const p3z = e1.p0.z;
  const dist = Math.hypot(p3x - p0x, p3z - p0z);
  const d0 = dirOfYaw(e0.yaw1);
  const d1 = dirOfYaw(e1.yaw0);
  if (dist < 0.08) {
    return { zero: true, length: 0, x: p3x, z: p3z, yaw: e1.yaw0, xs: null, zs: null, ys: null, ss: null };
  }
  // Straight-through lanes: if headings agree and points line up, the Bézier is a straight line.
  const h = Math.min(dist * 0.45, 14);
  const c1x = p0x + d0.x * h;
  const c1z = p0z + d0.z * h;
  const c2x = p3x - d1.x * h;
  const c2z = p3z - d1.z * h;

  const xs = new Float32Array(CURVE_SAMPLES + 1);
  const zs = new Float32Array(CURVE_SAMPLES + 1);
  const ys = new Float32Array(CURVE_SAMPLES + 1);
  const ss = new Float32Array(CURVE_SAMPLES + 1);
  let px = p0x;
  let pz = p0z;
  let total = 0;
  for (let i = 0; i <= CURVE_SAMPLES; i++) {
    const t = i / CURVE_SAMPLES;
    const u = 1 - t;
    const b0 = u * u * u;
    const b1 = 3 * u * u * t;
    const b2 = 3 * u * t * t;
    const b3 = t * t * t;
    let x = b0 * p0x + b1 * c1x + b2 * c2x + b3 * p3x;
    let z = b0 * p0z + b1 * c1z + b2 * c2z + b3 * p3z;
    if (i > 0) total += Math.hypot(x - px, z - pz);
    xs[i] = x;
    zs[i] = z;
    ss[i] = total;
    px = x;
    pz = z;
  }
  for (let i = 0; i <= CURVE_SAMPLES; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(CURVE_SAMPLES, i + 1);
    let dx = xs[b] - xs[a];
    let dz = zs[b] - zs[a];
    if (Math.abs(dx) + Math.abs(dz) < 1e-5) {
      dx = d1.x;
      dz = d1.z;
    }
    ys[i] = Math.atan2(dx, dz);
  }
  return { zero: false, length: total, xs, zs, ys, ss, x: p3x, z: p3z, yaw: e1.yaw0 };
}

/**
 * Directed lane graph of the whole city: grid lanes, connector avenues and
 * three ring lanes. Traffic and roadwork carts follow edges and take smooth
 * cached turn curves at nodes.
 */
export class RoadGraph {
  constructor() {
    this.nodes = new Map();
    this.edges = [];
    this.edgesById = new Map();
    this._curves = new Map();
    this._buildNodes();
    this._buildGridEdges();
    this._buildConnectorEdges();
    this._buildRingEdges();
    this._buildOuterEdges();
    this._finalize();
  }

  /* ------------------------------ construction ----------------------------- */

  _addNode(id, x, z, kind, extra = {}) {
    const node = { id, x, z, kind, out: [], in: [], ...extra };
    this.nodes.set(id, node);
    return node;
  }

  _addEdge(edge) {
    edge.fromNode = this.nodes.get(edge.from);
    edge.toNode = this.nodes.get(edge.to);
    edge.fromNode.out.push(edge);
    edge.toNode.in.push(edge);
    this.edges.push(edge);
    this.edgesById.set(edge.id, edge);
    return edge;
  }

  _buildNodes() {
    for (const x of STREETS) for (const z of STREETS) this._addNode(`g:${x}:${z}`, x, z, 'grid');
    for (const { id, a } of RING_GATES) {
      this._addNode(`j:${id}`, Math.cos(a) * RING_MID, -Math.sin(a) * RING_MID, 'ring', { gate: id, angle: a });
    }
  }

  _buildGridEdges() {
    const OFF = LANE_OFFSET;
    const R = ROAD_HALF;
    // Vertical streets (x = sx): northbound lanes are at x = sx + OFF, southbound at x = sx − OFF.
    for (const sx of STREETS) {
      for (let i = 0; i < STREETS.length - 1; i++) {
        const zA = STREETS[i];
        const zB = STREETS[i + 1];
        const phys = `v:${sx}:${zA}`;
        // Northbound: from south node (zB) to north node (zA)
        this._addEdge(makeLineEdge({
          id: `g:v:${sx}:${zB}->${zA}:N`, kind: 'grid', physId: phys,
          from: `g:${sx}:${zB}`, to: `g:${sx}:${zA}`,
          p0: { x: sx + OFF, z: zB - R }, p1: { x: sx + OFF, z: zA + R }, yaw: Math.PI,
          meta: { axis: 'z', street: sx, dirSign: -1, fixed: sx + OFF, laneKey: `v${sx}+` },
        }));
        // Southbound: from north node (zA) to south node (zB)
        this._addEdge(makeLineEdge({
          id: `g:v:${sx}:${zA}->${zB}:S`, kind: 'grid', physId: phys,
          from: `g:${sx}:${zA}`, to: `g:${sx}:${zB}`,
          p0: { x: sx - OFF, z: zA + R }, p1: { x: sx - OFF, z: zB - R }, yaw: 0,
          meta: { axis: 'z', street: sx, dirSign: 1, fixed: sx - OFF, laneKey: `v${sx}-` },
        }));
      }
    }
    // Horizontal streets (z = sz): eastbound lanes at z = sz + OFF, westbound at z = sz − OFF.
    for (const sz of STREETS) {
      for (let i = 0; i < STREETS.length - 1; i++) {
        const xA = STREETS[i];
        const xB = STREETS[i + 1];
        const phys = `h:${sz}:${xA}`;
        // Eastbound: from west node (xA) to east node (xB)
        this._addEdge(makeLineEdge({
          id: `g:h:${sz}:${xA}->${xB}:E`, kind: 'grid', physId: phys,
          from: `g:${xA}:${sz}`, to: `g:${xB}:${sz}`,
          p0: { x: xA + R, z: sz + OFF }, p1: { x: xB - R, z: sz + OFF }, yaw: HALF_PI,
          meta: { axis: 'x', street: sz, dirSign: 1, fixed: sz + OFF, laneKey: `h${sz}+` },
        }));
        // Westbound: from east node (xB) to west node (xA)
        this._addEdge(makeLineEdge({
          id: `g:h:${sz}:${xB}->${xA}:W`, kind: 'grid', physId: phys,
          from: `g:${xB}:${sz}`, to: `g:${xA}:${sz}`,
          p0: { x: xB - R, z: sz - OFF }, p1: { x: xA + R, z: sz - OFF }, yaw: -HALF_PI,
          meta: { axis: 'x', street: sz, dirSign: -1, fixed: sz - OFF, laneKey: `h${sz}-` },
        }));
      }
    }
  }

  _buildConnectorEdges() {
    const OFF = LANE_OFFSET;
    const R = ROAD_HALF;
    const END = CONNECTOR_END;
    const E = STREETS[STREETS.length - 1]; // 68
    const defs = [
      // North gate: vertical street x = 0
      {
        gate: 'N', street: 0, axis: 'z',
        out: { from: `g:0:${-E}`, p0: { x: OFF, z: -E - R }, p1: { x: OFF, z: -END }, yaw: Math.PI, dirSign: -1, fixed: OFF },
        in: { to: `g:0:${-E}`, p0: { x: -OFF, z: -END }, p1: { x: -OFF, z: -E - R }, yaw: 0, dirSign: 1, fixed: -OFF },
      },
      // South gate
      {
        gate: 'S', street: 0, axis: 'z',
        out: { from: `g:0:${E}`, p0: { x: -OFF, z: E + R }, p1: { x: -OFF, z: END }, yaw: 0, dirSign: 1, fixed: -OFF },
        in: { to: `g:0:${E}`, p0: { x: OFF, z: END }, p1: { x: OFF, z: E + R }, yaw: Math.PI, dirSign: -1, fixed: OFF },
      },
      // East gate: horizontal street z = 0
      {
        gate: 'E', street: 0, axis: 'x',
        out: { from: `g:${E}:0`, p0: { x: E + R, z: OFF }, p1: { x: END, z: OFF }, yaw: HALF_PI, dirSign: 1, fixed: OFF },
        in: { to: `g:${E}:0`, p0: { x: END, z: -OFF }, p1: { x: E + R, z: -OFF }, yaw: -HALF_PI, dirSign: -1, fixed: -OFF },
      },
      // West gate
      {
        gate: 'W', street: 0, axis: 'x',
        out: { from: `g:${-E}:0`, p0: { x: -E - R, z: -OFF }, p1: { x: -END, z: -OFF }, yaw: -HALF_PI, dirSign: -1, fixed: -OFF },
        in: { to: `g:${-E}:0`, p0: { x: -END, z: OFF }, p1: { x: -E - R, z: OFF }, yaw: HALF_PI, dirSign: 1, fixed: OFF },
      },
    ];
    for (const d of defs) {
      const phys = `c:${d.gate}`;
      const meta = { axis: d.axis, street: d.street, gate: d.gate };
      this._addEdge(makeLineEdge({
        id: `c:${d.gate}:out`, kind: 'connector', physId: phys, outbound: true,
        from: d.out.from, to: `j:${d.gate}`,
        p0: d.out.p0, p1: d.out.p1, yaw: d.out.yaw,
        meta: { ...meta, dirSign: d.out.dirSign, fixed: d.out.fixed, laneKey: `c${d.gate}out` },
      }));
      this._addEdge(makeLineEdge({
        id: `c:${d.gate}:in`, kind: 'connector', physId: phys, outbound: false,
        from: `j:${d.gate}`, to: d.in.to,
        p0: d.in.p0, p1: d.in.p1, yaw: d.in.yaw,
        meta: { ...meta, dirSign: d.in.dirSign, fixed: d.in.fixed, laneKey: `c${d.gate}in` },
      }));
    }
  }

  _buildRingEdges() {
    const gates = RING_GATES;
    for (let lane = 0; lane < RING_LANE_RADII.length; lane++) {
      const r = RING_LANE_RADII[lane];
      for (let i = 0; i < gates.length; i++) {
        const g0 = gates[i];
        const g1 = gates[(i + 1) % gates.length];
        const a0 = g0.a + RING_SHIFT;
        // Unwrap so S→E sweeps 3π/2 → 2π.
        const a1 = (i === gates.length - 1 ? g1.a + Math.PI * 2 : g1.a) + RING_SHIFT;
        this._addEdge(makeArcEdge({
          id: `ring:${lane}:${g0.id}->${g1.id}`, physId: `ring:${lane}:${g0.id}`,
          from: `j:${g0.id}`, to: `j:${g1.id}`, r, a0, a1,
          meta: { laneIndex: lane, laneKey: `ring${lane}` },
        }));
      }
    }
  }

  /**
   * 2.0: harbor / industrial outer road grid (east of the ring). It is a separate
   * component of the lane graph, so traffic and cruising patrols spawned near the
   * player in the harbor circulate on its streets and turn at its crossroads.
   */
  _buildOuterEdges() {
    const OFF = LANE_OFFSET;
    const R = OUTER.roadHalf;
    const XS = OUTER.roadsV; // 196, 236, 276
    const ZS = OUTER.roadsH; // -60, 0, 60, 120, 180
    for (const x of XS) for (const z of ZS) this._addNode(`o:${x}:${z}`, x, z, 'outer');
    // Vertical roads (x = sx): northbound at x + OFF, southbound at x - OFF.
    for (const sx of XS) {
      for (let i = 0; i < ZS.length - 1; i++) {
        const zA = ZS[i];
        const zB = ZS[i + 1];
        const phys = `ov:${sx}:${zA}`;
        this._addEdge(makeLineEdge({
          id: `o:v:${sx}:${zB}->${zA}:N`, kind: 'outer', physId: phys,
          from: `o:${sx}:${zB}`, to: `o:${sx}:${zA}`,
          p0: { x: sx + OFF, z: zB - R }, p1: { x: sx + OFF, z: zA + R }, yaw: Math.PI,
          meta: { axis: 'z', street: sx, dirSign: -1, fixed: sx + OFF, laneKey: `ov${sx}+` },
        }));
        this._addEdge(makeLineEdge({
          id: `o:v:${sx}:${zA}->${zB}:S`, kind: 'outer', physId: phys,
          from: `o:${sx}:${zA}`, to: `o:${sx}:${zB}`,
          p0: { x: sx - OFF, z: zA + R }, p1: { x: sx - OFF, z: zB - R }, yaw: 0,
          meta: { axis: 'z', street: sx, dirSign: 1, fixed: sx - OFF, laneKey: `ov${sx}-` },
        }));
      }
    }
    // Horizontal roads (z = sz): eastbound at z + OFF, westbound at z - OFF.
    for (const sz of ZS) {
      for (let i = 0; i < XS.length - 1; i++) {
        const xA = XS[i];
        const xB = XS[i + 1];
        const phys = `oh:${sz}:${xA}`;
        this._addEdge(makeLineEdge({
          id: `o:h:${sz}:${xA}->${xB}:E`, kind: 'outer', physId: phys,
          from: `o:${xA}:${sz}`, to: `o:${xB}:${sz}`,
          p0: { x: xA + R, z: sz + OFF }, p1: { x: xB - R, z: sz + OFF }, yaw: HALF_PI,
          meta: { axis: 'x', street: sz, dirSign: 1, fixed: sz + OFF, laneKey: `oh${sz}+` },
        }));
        this._addEdge(makeLineEdge({
          id: `o:h:${sz}:${xB}->${xA}:W`, kind: 'outer', physId: phys,
          from: `o:${xB}:${sz}`, to: `o:${xA}:${sz}`,
          p0: { x: xB - R, z: sz - OFF }, p1: { x: xA + R, z: sz - OFF }, yaw: -HALF_PI,
          meta: { axis: 'x', street: sz, dirSign: -1, fixed: sz - OFF, laneKey: `oh${sz}-` },
        }));
      }
    }
  }

  _finalize() {
    // Reverse edge lookup (same physical segment, opposite direction).
    const byPhys = new Map();
    for (const e of this.edges) {
      if (e.kind === 'ring') { e.rev = null; continue; }
      let arr = byPhys.get(e.physId);
      if (!arr) { arr = []; byPhys.set(e.physId, arr); }
      arr.push(e);
    }
    for (const arr of byPhys.values()) {
      for (const e of arr) e.rev = arr.find((o) => o !== e) || null;
    }
  }

  /* -------------------------------- queries -------------------------------- */

  /** Write { x, z, yaw } for distance s along an edge. */
  posOnEdge(edge, s, out) {
    if (edge.linear) {
      const t = edge.length > 0 ? Math.min(1, Math.max(0, s / edge.length)) : 0;
      out.x = edge.x0 + (edge.x1 - edge.x0) * t;
      out.z = edge.z0 + (edge.z1 - edge.z0) * t;
      out.yaw = edge.yaw0;
    } else {
      const a = edge.a0 + s / edge.r;
      out.x = Math.cos(a) * edge.r;
      out.z = -Math.sin(a) * edge.r;
      out.yaw = a + Math.PI;
    }
    return out;
  }

  /** Sample a turned connector curve. */
  curveAt(curve, s, out) {
    if (curve.zero) {
      out.x = curve.x; out.z = curve.z; out.yaw = curve.yaw;
      return out;
    }
    const ss = curve.ss;
    const n = ss.length - 1;
    let sc = Math.min(curve.length, Math.max(0, s));
    let lo = 0;
    let hi = n;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (ss[mid] <= sc) lo = mid; else hi = mid;
    }
    const seg = ss[hi] - ss[lo] || 1;
    const t = (sc - ss[lo]) / seg;
    out.x = curve.xs[lo] + (curve.xs[hi] - curve.xs[lo]) * t;
    out.z = curve.zs[lo] + (curve.zs[hi] - curve.zs[lo]) * t;
    out.yaw = curve.ys[lo] + wrapAngle(curve.ys[hi] - curve.ys[lo]) * t;
    return out;
  }

  getCurve(prevEdge, nextEdge) {
    const key = `${prevEdge.id}>${nextEdge.id}`;
    let c = this._curves.get(key);
    if (!c) {
      c = buildCurve(prevEdge, nextEdge);
      this._curves.set(key, c);
    }
    return c;
  }

  /** Choose the next edge at the node where `edge` ends. */
  pickNext(edge, random = Math.random) {
    const node = edge.toNode;
    const outs = node.out;

    if (node.kind === 'ring') {
      const lane = edge.kind === 'ring' ? edge.laneIndex : -1;
      if (lane >= 0) {
        const cont = outs.find((o) => o.kind === 'ring' && o.laneIndex === lane && o.from === node.id);
        const exit = outs.find((o) => o.kind === 'connector' && !o.outbound);
        if (cont && exit) return random() < 0.76 ? cont : exit;
        return cont || exit || outs[0];
      }
      // Entering the ring from a connector: pick a lane (favour middle / outer).
      const lanes = outs.filter((o) => o.kind === 'ring').sort((a, b) => a.laneIndex - b.laneIndex);
      if (lanes.length >= 3) {
        const r = random();
        return r < 0.24 ? lanes[0] : r < 0.62 ? lanes[1] : lanes[2];
      }
      return lanes[0] || outs[0];
    }

    // Grid node: straight / right / left, never a U-turn onto the same road.
    const cands = [];
    for (const o of outs) {
      if (o.physId === edge.physId) continue;
      const d = wrapAngle(o.yaw0 - edge.yaw1);
      let w;
      if (Math.abs(d) < 0.6) w = 0.54;
      else if (d < 0) w = 0.26; // right turn (yaw decreases)
      else w = 0.20; // left turn
      cands.push({ edge: o, w });
    }
    if (!cands.length) return edge.rev || outs[0];
    let total = 0;
    for (const c of cands) total += c.w;
    let roll = random() * total;
    for (const c of cands) {
      roll -= c.w;
      if (roll <= 0) return c.edge;
    }
    return cands[cands.length - 1].edge;
  }

  /**
   * Find a random drivable point whose distance to (px,pz) lies in [rMin, rMax].
   * Returns { edge, s, x, z, yaw, dist } or null.
   */
  pickPointNear(px, pz, rMin, rMax, random = Math.random, accept = null, margin = 2.5, samples = 7) {
    const hits = [];
    const minR2 = rMin * rMin;
    const maxR2 = rMax * rMax;
    for (const e of this.edges) {
      const s0 = margin;
      const s1 = e.length - margin;
      if (s1 <= s0) continue;
      for (let i = 0; i < samples; i++) {
        const s = s0 + (s1 - s0) * ((i + random()) / samples);
        const a = e.a0 !== undefined ? e.a0 + s / e.r : 0;
        const x = e.linear ? e.x0 + (e.x1 - e.x0) * (s / e.length) : Math.cos(a) * e.r;
        const z = e.linear ? e.z0 + (e.z1 - e.z0) * (s / e.length) : -Math.sin(a) * e.r;
        const dx = x - px;
        const dz = z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 < minR2 || d2 > maxR2) continue;
        if (accept && !accept(e, x, z)) continue;
        hits.push({ edge: e, s, x, z, dist: Math.sqrt(d2) });
      }
    }
    if (!hits.length) return null;
    return hits[Math.floor(random() * hits.length)];
  }
}

export { RING_SHIFT };

/**
 * Advance a routed agent (car / roadwork cart) by `step` metres along the graph.
 * Agent fields: edge, s, mode ('edge'|'turn'), turn, turnS, nextEdge.
 * `pickNext(edge)` is called when an edge ends. Returns nothing; the caller reads
 * pose via `agentPose(agent, graph, out)`.
 */
export function advanceAgent(agent, step, graph, pickNext) {
  let remaining = Math.max(0, step);
  let guard = 0;
  while (guard++ < 6) {
    if (agent.mode === 'edge') {
      const room = agent.edge.length - agent.s;
      if (remaining < room) {
        agent.s += remaining;
        break;
      }
      remaining -= room;
      agent.s = agent.edge.length;
      const next = pickNext(agent.edge);
      const curve = graph.getCurve(agent.edge, next);
      agent.prevEdge = agent.edge;
      agent.nextEdge = next;
      if (curve.zero) {
        agent.edge = next;
        agent.s = 0;
        agent.mode = 'edge';
        agent.turn = null;
        if (remaining <= 1e-6) break;
        continue;
      }
      agent.mode = 'turn';
      agent.turn = curve;
      agent.turnS = 0;
      if (remaining <= 1e-6) break;
    } else {
      const room = agent.turn.length - agent.turnS;
      if (remaining < room) {
        agent.turnS += remaining;
        break;
      }
      remaining -= room;
      agent.edge = agent.nextEdge;
      agent.mode = 'edge';
      agent.turn = null;
      agent.turnS = 0;
      agent.s = 0;
      if (remaining <= 1e-6) break;
    }
  }
}

/** Current world pose of a routed agent. */
export function agentPose(agent, graph, out) {
  if (agent.mode === 'turn' && agent.turn) return graph.curveAt(agent.turn, agent.turnS, out);
  return graph.posOnEdge(agent.edge, agent.s, out);
}
