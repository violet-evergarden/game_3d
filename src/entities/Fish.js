import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polarXZ, tangentYaw } from '../game/constants.js';
import { clamp, damp } from '../utils/math.js';
import { makeGlowTexture } from '../scene/textures.js';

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

const fishMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.34,
  metalness: 0.18,
  emissive: 0x1a1a22,
  emissiveIntensity: 0.22,
});

const geomCache = new Map();
let glowTex = null;

const FISH_STYLE = {
  small: {
    body: 0x3ec6f2,
    belly: 0xcdf3ff,
    fin: 0xffa53d,
    stripe: 0xf7fbff,
    eye: 0xffffff,
    pupil: 0x1c2430,
    scale: 1.0,
    glow: null,
    crown: false,
  },
  golden: {
    body: 0xffc531,
    belly: 0xfff0ad,
    fin: 0xff8a1f,
    stripe: 0xfff7d6,
    eye: 0xffffff,
    pupil: 0x3b2a0a,
    scale: 1.17,
    glow: { color: 0xffd45e, opacity: 0.5, size: 2.5 },
    crown: false,
  },
  special: {
    body: 0xff5b9d,
    belly: 0xffd0e2,
    fin: 0x38d6c4,
    stripe: 0xffe066,
    eye: 0xffffff,
    pupil: 0x2a1030,
    scale: 1.48,
    glow: { color: 0xff9ad5, opacity: 0.65, size: 3.5 },
    crown: true,
  },
};

/** Build the single vertex-coloured geometry for a fish species. */
export function getFishGeometry(type) {
  if (geomCache.has(type)) return geomCache.get(type);
  const s = FISH_STYLE[type] || FISH_STYLE.small;
  const sphere = new THREE.SphereGeometry(1, 12, 9);
  const cone = new THREE.ConeGeometry(1, 1, 6);
  const parts = [];
  const add = (geo, color, pos, scale, rot) => parts.push(colored(geo, color, pos, scale, rot));
  // Body
  add(sphere, s.body, [0, 0, 0], [0.16, 0.25, 0.42]);
  add(sphere, s.belly, [0, -0.075, 0.03], [0.135, 0.16, 0.33]);
  // Side stripes
  add(sphere, s.stripe, [0.108, 0.05, 0.02], [0.035, 0.055, 0.27]);
  add(sphere, s.stripe, [-0.108, 0.05, 0.02], [0.035, 0.055, 0.27]);
  // Tail fin (two splayed flukes)
  add(cone, s.fin, [0, 0, -0.55], [0.06, 0.34, 0.3], [-Math.PI / 2 - 0.45, 0, 0]);
  add(cone, s.fin, [0, 0, -0.55], [0.06, 0.34, 0.3], [-Math.PI / 2 + 0.45, 0, 0]);
  // Second pair for fancier fish
  if (type !== 'small') {
    add(cone, s.stripe, [0, 0.01, -0.5], [0.045, 0.3, 0.26], [-Math.PI / 2 - 0.15, 0, 0]);
    add(cone, s.stripe, [0, -0.01, -0.5], [0.045, 0.3, 0.26], [-Math.PI / 2 + 0.15, 0, 0]);
  }
  // Dorsal fin
  add(cone, s.fin, [0, 0.3, -0.04], [0.05, 0.26, 0.22], [-0.5, 0, 0]);
  // Pectoral fins
  add(cone, s.fin, [0.17, -0.08, 0.1], [0.045, 0.18, 0.1], [-0.8, 0, 1.0]);
  add(cone, s.fin, [-0.17, -0.08, 0.1], [0.045, 0.18, 0.1], [-0.8, 0, -1.0]);
  // Eyes
  for (const sx of [1, -1]) {
    add(sphere, s.eye, [sx * 0.115, 0.075, 0.25], [0.058, 0.062, 0.058]);
    add(sphere, s.pupil, [sx * 0.15, 0.08, 0.285], [0.03, 0.034, 0.03]);
  }
  // Lips
  add(sphere, s.fin, [0, -0.02, 0.405], [0.065, 0.04, 0.04]);
  if (s.crown) {
    add(new THREE.CylinderGeometry(0.11, 0.1, 0.07, 8), 0xffd23f, [0, 0.31, 0.06], [1, 1, 1]);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      add(cone, 0xffe066, [Math.cos(a) * 0.075, 0.41, 0.06 + Math.sin(a) * 0.075], [0.035, 0.15, 0.035]);
    }
  }
  const merged = mergeGeometries(parts, false);
  merged.computeBoundingSphere();
  geomCache.set(type, merged);
  return merged;
}

const glowMats = {};
function getGlowMat(type) {
  if (!glowTex) glowTex = makeGlowTexture(128, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0.35)');
  if (!glowMats[type]) {
    const s = FISH_STYLE[type].glow;
    glowMats[type] = new THREE.SpriteMaterial({
      map: glowTex,
      color: s.color,
      transparent: true,
      opacity: s.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }
  return glowMats[type];
}

let _fishUid = 0;

export class Fish {
  constructor() {
    this.id = ++_fishUid;
    this.active = false;
    this.type = 'small';
    this.score = 10;
    this.group = null;
    this.mesh = null;
    this.glow = null;
    this.angle = 0;
    this.radius = 18;
    this.baseRadius = 18;
    this.baseY = 0.9;
    this.phase = 0;
    this.pulled = false;
    this.spawnT = 0;
    this.collectT = 0;
    this.collecting = false;
    this._pos = new THREE.Vector3();
    this._lastElapsed = 0;
  }

  _ensureModel(type) {
    if (this.mesh && this.type === type) return;
    this.type = type;
    const style = FISH_STYLE[type];
    if (!this.mesh) {
      this.group = new THREE.Group();
      this.mesh = new THREE.Mesh(getFishGeometry(type), fishMat);
      this.mesh.castShadow = true;
      this.group.add(this.mesh);
    } else {
      this.mesh.geometry = getFishGeometry(type);
    }
    if (this.glow) {
      this.group.remove(this.glow);
      this.glow = null;
    }
    if (style.glow) {
      this.glow = new THREE.Sprite(getGlowMat(type));
      this.glow.scale.setScalar(style.glow.size);
      this.group.add(this.glow);
    }
    const baseScale = style.scale * 1.15;
    this.mesh.scale.setScalar(baseScale);
    this.baseScale = baseScale;
  }

  configure(type, angle, radius, score, { y = 0.95 } = {}) {
    this._ensureModel(type);
    this.active = true;
    this.score = score;
    this.angle = angle;
    this.radius = radius;
    this.baseRadius = radius;
    this.baseY = y;
    this.phase = Math.random() * Math.PI * 2;
    this.pulled = false;
    this.collecting = false;
    this.collectT = 0;
    this.spawnT = 0;
    this.mesh.scale.setScalar(0.001);
    this.mesh.rotation.z = 0;
    this.updateTransform();
    this.group.visible = true;
    return this;
  }

  deactivate() {
    this.active = false;
    if (this.group && this.group.parent) this.group.parent.remove(this.group);
  }

  updateTransform() {
    polarXZ(this.angle, this.radius, 0, this._pos);
    this.group.position.set(this._pos.x, this.baseY, this._pos.z);
    this.group.rotation.y = tangentYaw(this.angle);
  }

  /**
   * @param {number} dt
   * @param {number} elapsed
   * @param {{angle:number, radius:number}|null} player
   * @param {boolean} magnetActive
   */
  update(dt, elapsed, player, magnetActive = false) {
    if (!this.active) return;
    this._lastElapsed = elapsed;
    this.spawnT += dt;

    if (this.collecting) {
      // Quick pop before deactivation
      this.collectT -= dt;
      const k = clamp(this.collectT / 0.16, 0, 1);
      this.mesh.scale.setScalar(this.baseScale * (0.4 + k * 1.3));
      this.group.position.y += dt * 2.6;
      if (this.collectT <= 0) {
        this.active = false;
        if (this.group.parent) this.group.parent.remove(this.group);
      }
      return;
    }

    // Pop-in scale
    const pop = clamp(this.spawnT / 0.28, 0, 1);
    const easedPop = pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.18 - (1 - pop) * 0.96 : 1;
    this.mesh.scale.setScalar(Math.max(0.001, this.baseScale * (pop < 1 ? easedPop : 1)));

    // Magnet pull toward the player's polar coordinates
    if (magnetActive && player) {
      const da = player.angle - this.angle;
      const dr = player.radius - this.radius;
      // da = player.angle - fish.angle: fish ahead of the player are negative.
      // Pull fish up to ~1.25 rad ahead and a little behind, within ~10 m radially.
      if (!this.pulled && da > -1.25 && da < 0.35 && Math.abs(dr) < 10) {
        this.pulled = true;
      }
      if (this.pulled) {
        const k = 1 - Math.exp(-7.5 * dt);
        this.angle += da * k;
        this.radius += dr * k;
        this.baseY = damp(this.baseY, 1.25, 6, dt);
        this.spawnT = 1;
      }
    } else if (this.pulled) {
      this.pulled = false;
    }

    if (!this.pulled) {
      this.radius = this.baseRadius;
    }

    const bob = Math.sin(elapsed * 2.6 + this.phase) * 0.14;
    const sway = Math.sin(elapsed * 1.9 + this.phase * 0.7);
    this.mesh.rotation.set(0.08 * Math.sin(elapsed * 3 + this.phase), 0, sway * 0.16);
    this.mesh.rotation.y = Math.sin(elapsed * 1.4 + this.phase) * 0.18;

    polarXZ(this.angle, this.radius, 0, this._pos);
    this.group.position.set(this._pos.x, this.baseY + bob + (this.pulled ? 0.25 : 0), this._pos.z);
    this.group.rotation.y = tangentYaw(this.angle) + sway * 0.2;
    if (this.glow) {
      const pulse = 1 + 0.12 * Math.sin(elapsed * 4.5 + this.phase);
      this.glow.scale.setScalar(FISH_STYLE[this.type].glow.size * pulse);
    }
  }

  beginCollect() {
    this.collecting = true;
    this.collectT = 0.16;
    this.pulled = false;
  }
}
