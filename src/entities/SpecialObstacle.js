import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polarXZ, tangentYaw } from '../game/constants.js';
import { advanceAgent, agentPose } from '../game/roadGraph.js';
import { makeCanvas, toTexture } from '../scene/textures.js';

function colored(geometry, colorHex, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]) {
  let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  g.deleteAttribute('uv');
  const c = new THREE.Color(colorHex);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
  g.applyMatrix4(m);
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

const vertexMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.12 });
const lampMat = new THREE.MeshStandardMaterial({ color: 0xffc04d, emissive: 0xff8a00, emissiveIntensity: 1.8, roughness: 0.35 });

let barrierBoardMat = null;
function getBarrierBoardMat() {
  if (barrierBoardMat) return barrierBoardMat;
  const { canvas, ctx } = makeCanvas(256, 64);
  ctx.fillStyle = '#ff7a1a';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#fff7e6';
  for (let i = -2; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 48, 64);
    ctx.lineTo(i * 48 + 26, 64);
    ctx.lineTo(i * 48 + 26 + 34, 0);
    ctx.lineTo(i * 48 + 34, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#2b3340';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 58);
  barrierBoardMat = new THREE.MeshStandardMaterial({ map: toTexture(canvas), roughness: 0.6 });
  return barrierBoardMat;
}

let barrierGeo = null;
let conesGeo = null;

function buildBarrierGeometry() {
  const parts = [];
  // Low roadwork cart chassis carrying the barrier
  const deckY = 0.32;
  parts.push(colored(new THREE.BoxGeometry(2.78, 0.16, 1.05), 0x2f3744, [0, 0.3, 0]));
  for (const sz of [-0.53, 0.53]) parts.push(colored(new THREE.BoxGeometry(2.8, 0.1, 0.1), 0xffc93c, [0, 0.3, sz]));
  for (const sx of [-1.39, 1.39]) parts.push(colored(new THREE.BoxGeometry(0.1, 0.1, 1.0), 0xffc93c, [sx, 0.3, 0]));
  // Wheels
  for (const sx of [-1.0, 1.0]) {
    for (const sz of [-0.48, 0.48]) {
      parts.push(colored(new THREE.CylinderGeometry(0.2, 0.2, 0.17, 12), 0x23272f, [sx, 0.2, sz], [1, 1, 1], [0, 0, Math.PI / 2]));
      parts.push(colored(new THREE.CylinderGeometry(0.1, 0.1, 0.19, 8), 0xd6dee8, [sx, 0.2, sz], [1, 1, 1], [0, 0, Math.PI / 2]));
    }
  }
  // A-frame legs (lifted onto the deck)
  for (const sx of [-0.92, 0.92]) {
    parts.push(colored(new THREE.BoxGeometry(0.12, 1.02, 0.12), 0x394150, [sx, 0.5 + deckY, 0.18], [1, 1, 1], [0.32, 0, 0]));
    parts.push(colored(new THREE.BoxGeometry(0.12, 1.02, 0.12), 0x394150, [sx, 0.5 + deckY, -0.18], [1, 1, 1], [-0.32, 0, 0]));
    parts.push(colored(new THREE.BoxGeometry(0.42, 0.08, 0.7), 0x2b3340, [sx, 0.045 + deckY, 0]));
  }
  // lower rail
  parts.push(colored(new THREE.BoxGeometry(2.1, 0.14, 0.09), 0xff8a2a, [0, 0.36 + deckY, 0]));
  // lamp bases
  for (const sx of [-0.72, 0.72]) {
    parts.push(colored(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 8), 0x394150, [sx, 1.13 + deckY, 0]));
  }
  const merged = mergeGeometries(parts, false);
  merged.computeBoundingSphere();
  return merged;
}

function buildConesGeometry() {
  const parts = [];
  const deckY = 0.26;
  // Small cart deck carrying the cones
  parts.push(colored(new THREE.BoxGeometry(2.52, 0.14, 0.96), 0x2f3744, [0, deckY - 0.02, 0]));
  for (const sz of [-0.485, 0.485]) parts.push(colored(new THREE.BoxGeometry(2.54, 0.09, 0.09), 0xffc93c, [0, deckY - 0.02, sz]));
  for (const sx of [-1.25, 1.25]) parts.push(colored(new THREE.BoxGeometry(0.09, 0.09, 0.92), 0xffc93c, [sx, deckY - 0.02, 0]));
  for (const sx of [-0.86, 0.86]) {
    for (const sz of [-0.42, 0.42]) {
      parts.push(colored(new THREE.CylinderGeometry(0.17, 0.17, 0.15, 12), 0x23272f, [sx, 0.17, sz], [1, 1, 1], [0, 0, Math.PI / 2]));
      parts.push(colored(new THREE.CylinderGeometry(0.085, 0.085, 0.17, 8), 0xd6dee8, [sx, 0.17, sz], [1, 1, 1], [0, 0, Math.PI / 2]));
    }
  }
  const defs = [
    [-0.78, 0, 1.0],
    [0.0, 0.1, 1.1],
    [0.78, -0.04, 1.0],
  ];
  defs.forEach(([x, z, sc]) => {
    parts.push(colored(new THREE.BoxGeometry(0.46 * sc, 0.06, 0.46 * sc), 0x2f3744, [x, 0.03 + deckY, z]));
    parts.push(colored(new THREE.ConeGeometry(0.2 * sc, 0.62 * sc, 10), 0xff7a1a, [x, 0.37 * sc + deckY, z]));
    parts.push(colored(new THREE.CylinderGeometry(0.115 * sc, 0.14 * sc, 0.13 * sc, 10), 0xfff7e8, [x, 0.36 * sc + deckY, z]));
    parts.push(colored(new THREE.SphereGeometry(0.045 * sc, 6, 5), 0xffa53d, [x, 0.69 * sc + deckY, z]));
  });
  const merged = mergeGeometries(parts, false);
  merged.computeBoundingSphere();
  return merged;
}

let _ouid = 0;

export class SpecialObstacle {
  constructor() {
    this.id = ++_ouid;
    this.active = false;
    this.mode = 'ring';
    this.gx = 0;
    this.gz = 0;
    this.gyaw = 0;
    this.vx = 0;
    this.vz = 0;
    this.type = 'barrier';
    this.angle = 0;
    this.radius = 18;
    this.lane = 1;
    this.group = null;
    this.halfWidth = 1.25;
    this.halfLength = 0.45;
    this.phase = 0;
    this._pos = new THREE.Vector3();
    this.speed = 2;
    this._route = { mode: 'edge', edge: null, s: 0, turn: null, turnS: 0, prevEdge: null, nextEdge: null };
    if (!barrierGeo) barrierGeo = buildBarrierGeometry();
    if (!conesGeo) conesGeo = buildConesGeometry();
  }

  _build(type) {
    if (this.group) {
      if (this.group.parent) this.group.parent.remove(this.group);
    }
    this.type = type;
    const g = new THREE.Group();
    g.name = `Hazard-${type}`;
    if (type === 'barrier') {
      const frame = new THREE.Mesh(barrierGeo, vertexMat);
      frame.castShadow = true;
      frame.receiveShadow = true;
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.46, 0.11), getBarrierBoardMat());
      board.position.set(0, 0.82 + 0.32, 0);
      board.castShadow = true;
      g.add(frame, board);
      for (const sx of [-0.72, 0.72]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), lampMat);
        lamp.position.set(sx, 1.24 + 0.32, 0);
        g.add(lamp);
      }
      this.halfWidth = 1.4;
      this.halfLength = 0.58;
      this.clearHeight = 1.55;
    } else {
      const cones = new THREE.Mesh(conesGeo, vertexMat);
      cones.castShadow = true;
      cones.receiveShadow = true;
      g.add(cones);
      this.halfWidth = 1.27;
      this.halfLength = 0.54;
      this.clearHeight = 0.95;
    }
    this.group = g;
  }

  configure(type, angle, radius, lane, omega = 0.31) {
    this.mode = 'ring';
    this._build(type);
    this.active = true;
    this.isObstacle = true;
    this.angle = angle;
    this.radius = radius;
    this.lane = lane;
    this.omega = omega;
    this.phase = Math.random() * 6;
    this.hitT = 0;
    this.group.visible = true;
    this.group.scale.setScalar(1);
    this.update(0.001, 0, omega);
    return this;
  }

  /** City-street mode: roadwork cart drives straight along a lane at constant velocity. */
  configureGrid(type, x, z, yaw, speed = 2.2) {
    this.mode = 'grid';
    this._build(type);
    this.active = true;
    this.isObstacle = true;
    this.gx = x;
    this.gz = z;
    this.gyaw = yaw;
    this.vx = Math.sin(yaw) * speed;
    this.vz = Math.cos(yaw) * speed;
    this.phase = Math.random() * 6;
    this.hitT = 0;
    this.group.visible = true;
    this.group.scale.setScalar(1);
    this.group.position.set(x, 0, z);
    this.group.rotation.set(0, yaw, 0);
    return this;
  }

  /** City-street mode with graph routing: follow lanes & turns like traffic. */
  configureGridRoute(type, edge, s, speed, graph) {
    this.mode = 'grid';
    this._build(type);
    this.active = true;
    this.isObstacle = true;
    this.graph = graph;
    this.speed = speed;
    this.baseSpeed = speed;
    const r = this._route;
    r.mode = 'edge';
    r.edge = edge;
    r.s = s;
    r.turn = null;
    r.turnS = 0;
    r.prevEdge = null;
    r.nextEdge = null;
    this.phase = Math.random() * 6;
    this.hitT = 0;
    this.group.visible = true;
    this.group.scale.setScalar(1);
    const pose = agentPose(r, graph, { x: 0, z: 0, yaw: 0 });
    this.gx = pose.x;
    this.gz = pose.z;
    this.gyaw = pose.yaw;
    this.group.position.set(this.gx, 0, this.gz);
    this.group.rotation.set(0, this.gyaw, 0);
    return this;
  }

  deactivate() {
    this.active = false;
    if (this.group && this.group.parent) this.group.parent.remove(this.group);
  }

  /** Roadwork carts cruise along their lane with the same angular speed as traffic. */
  update(dt, elapsed, omega = this.omega) {
    if (!this.active) return;
    if (this.mode === 'grid') {
      if (this._route && this._route.edge && this.graph) {
        advanceAgent(this._route, this.speed * dt, this.graph, (e) => this.graph.pickNext(e));
        const pose = agentPose(this._route, this.graph, this._pose2 || (this._pose2 = { x: 0, z: 0, yaw: 0 }));
        this.gx = pose.x;
        this.gz = pose.z;
        this.gyaw = pose.yaw;
      }
      const hop = Math.abs(Math.sin(elapsed * 7.5 + this.phase)) * 0.014;
      this.group.position.set(this.gx, hop, this.gz);
      this.group.rotation.set(0, this.gyaw, Math.sin(elapsed * 7.5 + this.phase) * 0.008);
      return;
    }
    this.omega = omega;
    this.angle += this.omega * dt;
    polarXZ(this.angle, this.radius, 0, this._pos);
    this._pos.y = Math.abs(Math.sin(elapsed * 7.5 + this.phase)) * 0.014;
    this.group.position.copy(this._pos);
    this.group.rotation.set(0, tangentYaw(this.angle), Math.sin(elapsed * 7.5 + this.phase) * 0.008);
  }

  collidesCircle(px, pz, radius) {
    if (!this.active) return false;
    const x = this.group.position.x;
    const z = this.group.position.z;
    const dx = px - x;
    const dz = pz - z;
    const yaw = this.group.rotation.y;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const cx = Math.max(-this.halfWidth, Math.min(this.halfWidth, lx));
    const cz = Math.max(-this.halfLength, Math.min(this.halfLength, lz));
    const ex = lx - cx;
    const ez = lz - cz;
    return ex * ex + ez * ez < radius * radius;
  }
}
