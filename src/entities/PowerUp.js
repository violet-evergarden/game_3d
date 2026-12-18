import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polarXZ, POWERUP_TYPES } from '../game/constants.js';
import { makeGlowTexture } from '../scene/textures.js';
import { clamp } from '../utils/math.js';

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

function extrudeShape(shape, depth = 0.14) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

function buildIconGeometry(type) {
  const parts = [];
  if (type === 'boost') {
    const s = new THREE.Shape();
    s.moveTo(0.1, 0.5);
    s.lineTo(-0.3, 0.02);
    s.lineTo(-0.04, 0.02);
    s.lineTo(-0.14, -0.52);
    s.lineTo(0.3, 0.0);
    s.lineTo(0.03, 0.0);
    s.closePath();
    parts.push(colored(extrudeShape(s, 0.14), 0xffd23f));
    // small white chevrons to accent speed
    parts.push(colored(new THREE.BoxGeometry(0.16, 0.05, 0.18), 0xffffff, [0.38, -0.26, 0], [1, 1, 1], [0, 0, -0.7]));
    parts.push(colored(new THREE.BoxGeometry(0.13, 0.045, 0.18), 0xffffff, [-0.38, 0.28, 0], [1, 1, 1], [0, 0, -0.7]));
  } else if (type === 'shield') {
    const s = new THREE.Shape();
    s.moveTo(0, 0.5);
    s.quadraticCurveTo(0.2, 0.42, 0.4, 0.36);
    s.lineTo(0.4, 0.04);
    s.quadraticCurveTo(0.36, -0.32, 0, -0.52);
    s.quadraticCurveTo(-0.36, -0.32, -0.4, 0.04);
    s.lineTo(-0.4, 0.36);
    s.quadraticCurveTo(-0.2, 0.42, 0, 0.5);
    parts.push(colored(extrudeShape(s, 0.14), 0x3bb9f5));
    // inner highlight shield
    const s2 = new THREE.Shape();
    s2.moveTo(0, 0.36);
    s2.quadraticCurveTo(0.14, 0.3, 0.28, 0.26);
    s2.lineTo(0.28, 0.04);
    s2.quadraticCurveTo(0.25, -0.2, 0, -0.36);
    s2.quadraticCurveTo(-0.25, -0.2, -0.28, 0.04);
    s2.lineTo(-0.28, 0.26);
    s2.quadraticCurveTo(-0.14, 0.3, 0, 0.36);
    parts.push(colored(extrudeShape(s2, 0.06), 0xd9f4ff, [0, 0, 0.075]));
    // white cross
    parts.push(colored(new THREE.BoxGeometry(0.09, 0.3, 0.08), 0xffffff, [0, 0.02, 0.12]));
    parts.push(colored(new THREE.BoxGeometry(0.24, 0.09, 0.08), 0xffffff, [0, 0.06, 0.12]));
  } else if (type === 'magnet') {
    const arc = new THREE.TorusGeometry(0.27, 0.105, 8, 18, Math.PI);
    parts.push(colored(arc, 0xee3f55, [0, -0.06, 0], [1, 1, 0.85], [0, 0, Math.PI]));
    // pole tips (white/silver) at both upper ends
    parts.push(colored(new THREE.BoxGeometry(0.21, 0.22, 0.22), 0xf7fbff, [-0.27, 0.13, 0]));
    parts.push(colored(new THREE.BoxGeometry(0.21, 0.22, 0.22), 0xf7fbff, [0.27, 0.13, 0]));
    parts.push(colored(new THREE.BoxGeometry(0.22, 0.08, 0.23), 0xff6b7a, [-0.27, 0.09, 0]));
    parts.push(colored(new THREE.BoxGeometry(0.22, 0.08, 0.23), 0xff6b7a, [0.27, 0.09, 0]));
    // little lightning sparks
    parts.push(colored(new THREE.BoxGeometry(0.07, 0.18, 0.1), 0xffe066, [-0.27, 0.34, 0], [1, 1, 1], [0, 0, 0.3]));
    parts.push(colored(new THREE.BoxGeometry(0.07, 0.18, 0.1), 0xffe066, [0.27, 0.34, 0], [1, 1, 1], [0, 0, -0.3]));
  } else if (type === 'banana') {
    const arc = new THREE.TorusGeometry(0.3, 0.09, 7, 16, 2.25);
    parts.push(colored(arc, 0xffd21f, [0, -0.06, 0], [1, 1, 0.82], [0, 0, -0.85]));
    // brown tips
    const a0 = -0.85;
    const a1 = 2.25 - 0.85;
    parts.push(colored(new THREE.SphereGeometry(0.06, 7, 6), 0x8a5a2b, [Math.cos(a0) * 0.3, -0.06 + Math.sin(a0) * 0.3, 0]));
    parts.push(colored(new THREE.SphereGeometry(0.06, 7, 6), 0x8a5a2b, [Math.cos(a1) * 0.3, -0.06 + Math.sin(a1) * 0.3, 0]));
    // little peel flaps
    parts.push(colored(new THREE.ConeGeometry(0.07, 0.26, 5), 0xffe066, [0.02, 0.14, 0.02], [1, 1, 0.6], [0.2, 0, 0.15]));
    parts.push(colored(new THREE.ConeGeometry(0.06, 0.2, 5), 0xffe066, [-0.12, 0.05, -0.03], [1, 1, 0.6], [0.2, 0, 0.8]));
  }
  const merged = mergeGeometries(parts, false);
  merged.computeBoundingSphere();
  return merged;
}

const iconGeos = {};
const iconMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25, emissive: 0x222222, emissiveIntensity: 0.25 });
let glowTex = null;
const bubbleMats = {};
const glowMats = {};
const ringMats = {};

function ensureShared(type) {
  if (!glowTex) glowTex = makeGlowTexture(128, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.4)');
  if (!bubbleMats[type]) {
    const c = new THREE.Color(POWERUP_TYPES[type].color);
    bubbleMats[type] = new THREE.MeshStandardMaterial({
      color: c,
      transparent: true,
      opacity: 0.2,
      roughness: 0.08,
      metalness: 0.1,
      depthWrite: false,
      emissive: c,
      emissiveIntensity: 0.25,
    });
    glowMats[type] = new THREE.SpriteMaterial({
      map: glowTex,
      color: c,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    ringMats[type] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 });
  }
  if (!iconGeos[type]) {
    iconGeos[type] = buildIconGeometry(type);
  }
}

const bubbleGeo = new THREE.SphereGeometry(0.68, 20, 14);
const ringGeo = new THREE.TorusGeometry(0.82, 0.035, 6, 28);
ringGeo.rotateX(Math.PI / 2);

let _puid = 0;

export class PowerUp {
  constructor() {
    this.id = ++_puid;
    this.active = false;
    this.mode = 'ring';
    this.x = 0;
    this.z = 0;
    this.type = 'shield';
    this.angle = 0;
    this.radius = 18;
    this.group = null;
    this.phase = 0;
    this.spawnT = 0;
    this._pos = new THREE.Vector3();
  }

  _build(type) {
    ensureShared(type);
    if (this.group) {
      if (this.group.parent) this.group.parent.remove(this.group);
    }
    this.type = type;
    const group = new THREE.Group();
    group.name = `PowerUp-${type}`;
    const bubble = new THREE.Mesh(bubbleGeo, bubbleMats[type]);
    bubble.renderOrder = 2;
    const icon = new THREE.Mesh(iconGeos[type], iconMat);
    icon.castShadow = true;
    const ring = new THREE.Mesh(ringGeo, ringMats[type]);
    ring.position.y = -0.86;
    const glow = new THREE.Sprite(glowMats[type]);
    glow.scale.setScalar(2.9);
    glow.position.y = -0.05;
    group.add(bubble, icon, ring, glow);
    this.group = group;
    this.bubble = bubble;
    this.icon = icon;
    this.ring = ring;
    this.glow = glow;
  }

  configure(type, angle, radius, y = 1.15) {
    this.mode = 'ring';
    this._build(type);
    this.active = true;
    this.angle = angle;
    this.radius = radius;
    this.baseY = y;
    this.phase = Math.random() * Math.PI * 2;
    this.spawnT = 0;
    this.update(0, 0);
    return this;
  }

  /** Free-roam city mode: fixed Cartesian position (x, z). */
  configureGrid(type, x, z, y = 1.15) {
    this.mode = 'grid';
    this._build(type);
    this.active = true;
    this.x = x;
    this.z = z;
    this.baseY = y;
    this.phase = Math.random() * Math.PI * 2;
    this.spawnT = 0;
    this.update(0, 0);
    return this;
  }

  deactivate() {
    this.active = false;
    if (this.group && this.group.parent) this.group.parent.remove(this.group);
  }

  update(dt, elapsed) {
    if (!this.active) return;
    this.spawnT += dt;
    const pop = clamp(this.spawnT / 0.32, 0, 1);
    const scale = pop < 1 ? 0.2 + (1 + Math.sin(pop * Math.PI) * 0.2) * 0.8 * pop : 1;
    const bob = Math.sin(elapsed * 2.2 + this.phase) * 0.16;
    if (this.mode === 'grid') this._pos.set(this.x, 0, this.z);
    else polarXZ(this.angle, this.radius, 0, this._pos);
    this.group.position.set(this._pos.x, this.baseY + bob, this._pos.z);
    this.group.scale.setScalar(scale);
    this.icon.rotation.y = elapsed * 2.1 + this.phase;
    this.icon.rotation.z = Math.sin(elapsed * 1.4 + this.phase) * 0.12;
    this.ring.rotation.y = -elapsed * 1.8;
    this.ring.position.y = -0.88 + Math.sin(elapsed * 3 + this.phase) * 0.06;
    this.bubble.scale.setScalar(1 + 0.035 * Math.sin(elapsed * 3.4 + this.phase));
    if (this.glow) this.glow.material.opacity = 0.48 + 0.12 * Math.sin(elapsed * 4 + this.phase);
  }
}
