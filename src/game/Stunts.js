/**
 * Pelican City Ride 4.2 — 街头特技系统.
 *
 * While airborne on a bike the player can spin (A/D) and backflip (S). On
 * landing, completed 360° rotations are converted into score, XP, statistics
 * and achievement events. Three stunt ramps around the city launch riders
 * higher so multi-trick combos are possible.
 *
 * The trick math is pure and unit-testable; StuntManager wires it to the game.
 */
export const TRICK = {
  SPIN_RATE: 10.5, // rad/s at full steer input while airborne
  FLIP_RATE: 8.8, // rad/s while holding brake airborne
  SPIN_POINTS: 50,
  FLIP_POINTS: 120,
  COMBO_BONUS: 30, // per extra trick beyond the first in one landing
  RAMP_LAUNCH_BIKE: 12.6,
  RAMP_LAUNCH_FOOT: 9.2,
  RAMP_MIN_SPEED: 4.2,
  RAMP_COOLDOWN: 1.6,
  SPIN_GRACE: 0.12, // radians of landing forgiveness (~7°)
};

/**
 * Stunt ramps: `x, z` is the low (launch-trigger) end of the ramp, `yaw` is the
 * direction the ramp faces (forward = sin(yaw), cos(yaw)).
 */
export const STUNT_RAMPS = [
  { id: 'beach', name: '沙滩飞坡', x: 291.5, z: 178, yaw: Math.PI, w: 3.6, l: 5.2, h: 1.5 },
  { id: 'quay', name: '码头飞坡', x: 291, z: -32, yaw: 0, w: 3.6, l: 5.2, h: 1.5 },
  { id: 'court', name: '球场飞坡', x: -89.2, z: 13.5, yaw: Math.PI / 2, w: 3.6, l: 5.2, h: 1.5 },
];

const TAU = Math.PI * 2;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Human-readable trick name, e.g. "720° 转体 + 后空翻". */
export function trickLabel(spins, flips) {
  const parts = [];
  if (spins > 0) parts.push(`${spins * 360}° 转体`);
  if (flips > 0) parts.push(flips > 1 ? `${flips} 周后空翻` : '后空翻');
  return parts.join(' + ');
}

/** Convert accumulated air rotations (radians) into completed tricks and rewards. */
export function evaluateLanding({ spin = 0, flip = 0 } = {}) {
  const spins = Math.floor((Math.abs(num(spin)) + TRICK.SPIN_GRACE) / TAU);
  const flips = Math.floor((Math.abs(num(flip)) + TRICK.SPIN_GRACE) / TAU);
  const tricks = spins + flips;
  if (tricks <= 0) return { spins: 0, flips: 0, tricks: 0, points: 0, xp: 0, label: '' };
  const comboBonus = (tricks - 1) * TRICK.COMBO_BONUS;
  const points = spins * TRICK.SPIN_POINTS + flips * TRICK.FLIP_POINTS + comboBonus;
  const xp = 6 + tricks * 4 + (tricks >= 2 ? 4 : 0);
  return { spins, flips, tricks, points, xp, label: trickLabel(spins, flips) };
}

/** Distance test: is (x, z) inside the launch zone of a ramp, heading into it? */
export function rampTrigger(ramp, x, z, yaw, speedSigned) {
  const dx = x - ramp.x;
  const dz = z - ramp.z;
  const sin = Math.sin(ramp.yaw);
  const cos = Math.cos(ramp.yaw);
  const along = dx * sin + dz * cos;
  const lat = dx * cos - dz * sin;
  if (along < -0.5 || along > 2.2 || Math.abs(lat) > 2.1) return false;
  const dir = speedSigned >= 0 ? 1 : -1;
  const vx = Math.sin(yaw) * dir;
  const vz = Math.cos(yaw) * dir;
  return vx * sin + vz * cos >= 0.3;
}

export class StuntManager {
  constructor(game) {
    this.game = game;
    this.eco = game.economy;
    this._rampCd = new Map();
    this._tipShown = false;
  }

  get stats() { return this.eco.data.stats; }
  get records() { return this.eco.data.records; }

  /**
   * Called from Game._onLand for every landing. Evaluates the rotations
   * accumulated in the air (bike only) and applies rewards / stats / events.
   */
  onLand(p) {
    const spin = p.trickSpin || 0;
    const flip = p.trickFlip || 0;
    p.trickSpin = 0;
    p.trickFlip = 0;
    if (!p || p.mode !== 'bike') return null;
    const res = evaluateLanding({ spin, flip });
    if (res.tricks <= 0) return null;
    const g = this.game;
    const st = this.stats;
    st.stunts = num(st.stunts) + res.tricks;
    st.trickSpins = num(st.trickSpins) + res.spins;
    st.trickFlips = num(st.trickFlips) + res.flips;
    st.trickBestCombo = Math.max(num(st.trickBestCombo), res.tricks);
    this.records.trickScore = num(this.records.trickScore) + res.points;
    this.eco.save();
    g.score?.addStunt(res.points);
    g.achievements?.notify('stunt', res.tricks);
    if (res.spins) g.achievements?.notify('stuntSpin', res.spins);
    if (res.flips) g.achievements?.notify('stuntFlip', res.flips);
    if (res.tricks >= 2) g.achievements?.notify('stuntCombo', res.tricks);
    if (res.xp > 0) g.addXp(res.xp, 'stunt');
    const gy = (p.groundY || 0) + 0.35;
    const pos = g._v.hit.set(p.x, gy, p.z);
    g.audio?.sfxStunt?.();
    g.effects?.ring?.(pos, [0xffe066, 0xff9a3c, 0xffffff], 1.6 + res.tricks * 0.5, 10 + res.tricks * 4);
    g.effects?.burst?.(pos, { count: 8 + res.tricks * 5, colors: [0xffe066, 0xff9a3c, 0xffffff], speed: [1.6, 4], up: 3.4, size: [0.12, 0.28], life: [0.35, 0.7], gravity: 5, radius: 0.5 });
    g.cameraCtrl?.addShake?.(0.12 + 0.05 * res.tricks);
    g.lastHappyT = g.elapsed;
    g._floaterWorld?.({ text: res.label, sub: `+${res.points} 分 · +${res.xp} EXP`, variant: 'bonus', world: g._v.hit.set(p.x, gy + 1.9, p.z), lift: 1.5 });
    if (res.tricks >= 2) {
      g.hud?.toast({ title: `特技连击 ×${res.tricks}！`, sub: `${res.label} · +${res.points} 分`, icon: 'bolt', variant: 'combo', duration: 1900 });
    }
    return res;
  }

  /** Launch the rider when crossing a stunt ramp at speed (bike or on foot). */
  checkRamps(p) {
    if (!p || p.inside || p.ride || p.mode === 'car' || !p.grounded) return null;
    const g = this.game;
    if (g.dying) return null;
    const sp = Math.abs(p.speed);
    if (sp < TRICK.RAMP_MIN_SPEED) return null;
    for (const r of STUNT_RAMPS) {
      if ((this._rampCd.get(r.id) || 0) > 0) continue;
      if (!rampTrigger(r, p.x, p.z, p.yaw, p.speed || 1)) continue;
      this._rampCd.set(r.id, TRICK.RAMP_COOLDOWN);
      p.grounded = false;
      p.jumpVel = p.mode === 'bike' ? TRICK.RAMP_LAUNCH_BIKE : TRICK.RAMP_LAUNCH_FOOT;
      p.jumpCount = 1;
      p.trickSpin = 0;
      p.trickFlip = 0;
      g._jumpOver?.clear?.();
      if (p.mode === 'bike') g.achievements?.notify('bikeJump', 1);
      g.audio?.sfxBoost?.();
      g.audio?.sfxJump?.();
      g.pelican?.triggerBoost?.();
      g.cameraCtrl?.addShake?.(0.2);
      const gy = (p.groundY || 0) + 0.6;
      const pos = g._v.hit.set(p.x, gy, p.z);
      g.effects?.jumpDust?.(g._v.hit.set(p.x, (p.groundY || 0) + 0.05, p.z), 14, 1.35);
      g.effects?.ring?.(pos, [0xffe066, 0xff9a3c, 0xffffff], 2.4, 14);
      g.effects?.confetti?.(pos, [0xffd447, 0xff9a3c, 0x7be8ff, 0xffffff]);
      g._floaterWorld?.({ text: `${r.name} 起飞！`, sub: '空中按住 A/D 转体 · 按住 S 后空翻', variant: 'bonus', world: g._v.hit.set(p.x, gy + 1.6, p.z), lift: 1.4 });
      return r;
    }
    return null;
  }

  update(dt) {
    for (const [id, cd] of this._rampCd) {
      const left = cd - dt;
      if (left <= 0) this._rampCd.delete(id);
      else this._rampCd.set(id, left);
    }
  }

  resetRamps() { this._rampCd.clear(); }

  /** One-time tutorial hint the first time the player jumps on a bike. */
  hintOnce() {
    if (this._tipShown) return;
    this._tipShown = true;
    this.game.hud?.toast({ title: '特技提示', sub: '骑车腾空时按住 A/D 转体 360°、按住 S 后空翻，落地结算分数与经验；沙滩 / 码头 / 球场的飞坡能跳得更高', icon: 'bolt', variant: 'info', duration: 3200 });
  }
}
