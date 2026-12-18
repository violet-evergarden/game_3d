import * as THREE from 'three';
import { getFishGeometry } from './Fish.js';
import { makeGlowTexture } from '../scene/textures.js';
import { clamp, damp } from '../utils/math.js';

const STYLE = {
  small: { scale: 1.12, glow: null },
  golden: { scale: 1.32, glow: { color: 0xffd45e, opacity: 0.52, size: 2.6 } },
  special: { scale: 1.68, glow: { color: 0xff9ad5, opacity: 0.66, size: 3.6 } },
};

const fishMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.18, emissive: 0x1a1a22, emissiveIntensity: 0.22 });
let glowTex = null;
const glowMats = {};
function glowMat(type) {
  if (!glowTex) glowTex = makeGlowTexture(128, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0.35)');
  if (!glowMats[type]) {
    const g = STYLE[type].glow;
    glowMats[type] = new THREE.SpriteMaterial({ map: glowTex, color: g.color, transparent: true, opacity: g.opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  }
  return glowMats[type];
}

/** Collectible fish floating over the city streets (free-roam Cartesian coords). */
export class GridFish {
  constructor() {
    this.active = false;
    this.type = 'small';
    this.score = 10;
    this.group = null;
    this.mesh = null;
    this.glow = null;
    this.x = 0;
    this.z = 0;
    this.baseY = 0.95;
    this.phase = 0;
    this.facing = 0;
    this.pulled = false;
    this.collecting = false;
    this.collectT = 0;
    this.spawnT = 0;
    this.baseScale = 1.1;
  }

  _ensure(type) {
    if (this.mesh && this.type === type) return;
    this.type = type;
    const s = STYLE[type];
    if (!this.mesh) {
      this.group = new THREE.Group();
      this.mesh = new THREE.Mesh(getFishGeometry(type), fishMat);
      this.mesh.castShadow = false;
      this.group.add(this.mesh);
    } else {
      this.mesh.geometry = getFishGeometry(type);
    }
    if (this.glow) {
      this.group.remove(this.glow);
      this.glow = null;
    }
    if (s.glow) {
      this.glow = new THREE.Sprite(glowMat(type));
      this.group.add(this.glow);
    }
    this.baseScale = s.scale;
    this.mesh.scale.setScalar(0.001);
  }

  configure(type, x, z, score, { y = 0.95, facing = 0 } = {}) {
    this._ensure(type);
    this.active = true;
    this.score = score;
    this.x = x;
    this.z = z;
    this.baseY = y;
    this.facing = facing;
    this.phase = Math.random() * Math.PI * 2;
    this.pulled = false;
    this.collecting = false;
    this.collectT = 0;
    this.spawnT = 0;
    this.group.position.set(x, y, z);
    this.group.rotation.y = facing;
    this.group.visible = true;
    return this;
  }

  deactivate() {
    this.active = false;
    if (this.group && this.group.parent) this.group.parent.remove(this.group);
  }

  beginCollect() {
    this.collecting = true;
    this.collectT = 0.16;
    this.pulled = false;
  }

  update(dt, elapsed, player, magnetActive = false) {
    if (!this.active) return;
    this.spawnT += dt;
    if (this.collecting) {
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
    const pop = clamp(this.spawnT / 0.28, 0, 1);
    const eased = pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.18 - (1 - pop) * 0.96 : 1;
    this.mesh.scale.setScalar(Math.max(0.001, this.baseScale * eased));

    if (magnetActive && player) {
      const dx = player.x - this.x;
      const dz = player.z - this.z;
      const d2 = dx * dx + dz * dz;
      if (!this.pulled && d2 < 13 * 13) this.pulled = true;
      if (this.pulled) {
        // Aim slightly ahead of the moving bike so fish meet the beak instead of
        // trailing forever behind a cruising pelican.
        const lead = 1.6;
        const yaw = player.yaw || 0;
        const tx = player.x + Math.sin(yaw) * lead;
        const tz = player.z + Math.cos(yaw) * lead;
        const k = 1 - Math.exp(-9 * dt);
        this.x += (tx - this.x) * k;
        this.z += (tz - this.z) * k;
        this.baseY = damp(this.baseY, 1.25, 6, dt);
        this.spawnT = 1;
      }
    } else if (this.pulled) {
      this.pulled = false;
    }

    const bob = Math.sin(elapsed * 2.6 + this.phase) * 0.14;
    const sway = Math.sin(elapsed * 1.9 + this.phase * 0.7);
    this.mesh.rotation.set(0.08 * Math.sin(elapsed * 3 + this.phase), Math.sin(elapsed * 1.4 + this.phase) * 0.18, sway * 0.16);
    this.group.position.set(this.x, this.baseY + bob + (this.pulled ? 0.25 : 0), this.z);
    this.group.rotation.y = this.facing + sway * 0.2;
    if (this.glow) this.glow.scale.setScalar(STYLE[this.type].glow.size * (1 + 0.12 * Math.sin(elapsed * 4.5 + this.phase)));
  }
}
