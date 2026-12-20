import { damp } from '../utils/math.js';

/**
 * Time-based difficulty curve:
 *  0–30s    入门阶段
 *  30–60s   增加汽车数量
 *  60–120s  提高车辆速度
 *  120–180s 增加特殊障碍
 *  180s+    高速挑战模式
 */
export const DIFFICULTY_PHASES = [
  {
    id: 0,
    start: 0,
    name: '入门阶段',
    hint: '先熟悉一下城市街道吧',
    targetCars: 6,
    speedMul: 1.0,
    spawnInterval: 1.55,
    mergeChance: 0.08,
    hazardChance: 0,
    sportChance: 0,
    busChance: 0.06,
    fishGap: 0.9,
    powerupInterval: 14,
  },
  {
    id: 1,
    start: 30,
    name: '车流增多',
    hint: '汽车变多了，注意转向躲避',
    targetCars: 9,
    speedMul: 1.07,
    spawnInterval: 1.05,
    mergeChance: 0.24,
    hazardChance: 0,
    sportChance: 0.03,
    busChance: 0.12,
    fishGap: 0.8,
    powerupInterval: 13,
  },
  {
    id: 2,
    start: 60,
    name: '车流提速',
    hint: '车辆开始加速啦',
    targetCars: 11,
    speedMul: 1.2,
    spawnInterval: 0.9,
    mergeChance: 0.3,
    hazardChance: 0,
    sportChance: 0.06,
    busChance: 0.15,
    fishGap: 0.7,
    powerupInterval: 12,
  },
  {
    id: 3,
    start: 120,
    name: '特殊障碍',
    hint: '小心移动的施工路障车',
    targetCars: 13,
    speedMul: 1.34,
    spawnInterval: 0.78,
    mergeChance: 0.3,
    hazardChance: 0.2,
    sportChance: 0.12,
    busChance: 0.15,
    fishGap: 0.62,
    powerupInterval: 11,
  },
  {
    id: 4,
    start: 180,
    name: '高速挑战',
    hint: '全速前进，探索整座城市',
    targetCars: 16,
    speedMul: 1.48,
    spawnInterval: 0.66,
    mergeChance: 0.28,
    hazardChance: 0.28,
    sportChance: 0.18,
    busChance: 0.13,
    fishGap: 0.55,
    powerupInterval: 10,
  },
];

export class DifficultySystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.elapsed = 0;
    this.phaseIndex = 0;
    this.phaseChanged = false;
    this._applyPhase(0, true);
  }

  _applyPhase(index, initial = false) {
    const prev = DIFFICULTY_PHASES[this.phaseIndex];
    const phase = DIFFICULTY_PHASES[index];
    this.phaseIndex = index;
    this.targetCars = phase.targetCars;
    this.spawnInterval = phase.spawnInterval;
    this.mergeChance = phase.mergeChance;
    this.hazardChance = phase.hazardChance;
    this.sportChance = phase.sportChance;
    this.busChance = phase.busChance;
    this.fishGap = phase.fishGap;
    this.powerupInterval = phase.powerupInterval;
    if (initial) this.trafficSpeedMul = phase.speedMul;
    return prev;
  }

  /** @returns {object|null} the new phase when the phase just changed */
  update(dt, elapsed) {
    this.elapsed = elapsed;
    let newPhase = null;
    let idx = 0;
    for (let i = 0; i < DIFFICULTY_PHASES.length; i++) {
      if (elapsed >= DIFFICULTY_PHASES[i].start) idx = i;
    }
    if (idx !== this.phaseIndex) {
      const prev = this._applyPhase(idx);
      newPhase = prev !== DIFFICULTY_PHASES[idx] ? DIFFICULTY_PHASES[idx] : null;
    }
    // Smoothly ramp speed so transitions never feel abrupt.
    this.trafficSpeedMul = damp(this.trafficSpeedMul, DIFFICULTY_PHASES[idx].speedMul, 0.32, dt);
    return newPhase;
  }

  get phase() {
    return DIFFICULTY_PHASES[this.phaseIndex];
  }

  get nextPhase() {
    return DIFFICULTY_PHASES[this.phaseIndex + 1] || null;
  }

  get secondsToNext() {
    const next = this.nextPhase;
    return next ? Math.max(0, next.start - this.elapsed) : 0;
  }

  /** 0..1 progress through the whole difficulty curve for the HUD meter. */
  get progress() {
    return Math.min(1, this.elapsed / DIFFICULTY_PHASES[DIFFICULTY_PHASES.length - 1].start);
  }
}
