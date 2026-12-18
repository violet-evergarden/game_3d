import { clamp, damp } from '../utils/math.js';

/** Per-type visual scale / glow configuration shared with the instanced renderer. */
export const FISH_STYLE = {
  small: { scale: 1.12, glow: 0 },
  golden: { scale: 1.32, glow: 0xffd45e },
  special: { scale: 1.68, glow: 0xff9ad5 },
};

/**
 * Collectible fish floating over the city streets (pure logic; rendered by
 * SpawnSystem through one InstancedMesh per fish type).
 */
export class GridFish {
  constructor() {
    this.active = false;
    this.type = 'small';
    this.score = 10;
    this.x = 0;
    this.z = 0;
    this.y = 0.95;
    this.baseY = 0.95;
    this.yaw = 0;
    this.facing = 0;
    this.pitch = 0;
    this.roll = 0;
    this.phase = 0;
    this.pulled = false;
    this.collecting = false;
    this.collectT = 0;
    this.spawnT = 0;
    this.baseScale = 1.1;
    this.scale = 0.001;
  }

  configure(type, x, z, score, { y = 0.95, facing = 0 } = {}) {
    this.type = type;
    this.active = true;
    this.score = score;
    this.x = x;
    this.z = z;
    this.baseY = y;
    this.y = y;
    this.facing = facing;
    this.yaw = facing;
    this.phase = Math.random() * Math.PI * 2;
    this.pulled = false;
    this.collecting = false;
    this.collectT = 0;
    this.spawnT = 0;
    this.baseScale = FISH_STYLE[type].scale;
    this.scale = 0.001;
    return this;
  }

  deactivate() {
    this.active = false;
    this.collecting = false;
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
      this.scale = this.baseScale * (0.4 + k * 1.3);
      this.y += dt * 2.6;
      if (this.collectT <= 0) this.active = false;
      return;
    }
    const pop = clamp(this.spawnT / 0.28, 0, 1);
    const eased = pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.18 - (1 - pop) * 0.96 : 1;
    this.scale = Math.max(0.001, this.baseScale * eased);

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
    this.pitch = 0.08 * Math.sin(elapsed * 3 + this.phase);
    this.roll = sway * 0.16;
    this.yaw = this.facing + sway * 0.2;
    this.y = this.baseY + bob + (this.pulled ? 0.25 : 0);
  }
}
