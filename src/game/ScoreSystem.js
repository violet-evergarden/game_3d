import { FISH_TYPES } from './constants.js';
import { loadBestScore, saveBestScore } from '../utils/storage.js';

export const LAP_BONUS = 100;
export const POINTS_PER_METRE = 0; // distance is tracked but not scored

export class ScoreSystem {
  constructor() {
    this.best = loadBestScore();
    this.reset();
  }

  reset() {
    this.score = 0;
    this.fishCount = 0;
    this.fishScore = 0;
    this.lapCount = 0;
    this.lapScore = 0;
    this.bonusScore = 0;
    this.stuntCount = 0;
    this.specialCount = 0;
    this.goldenCount = 0;
  }

  addFish(type) {
    const def = FISH_TYPES[type] || FISH_TYPES.small;
    this.fishCount++;
    if (type === 'golden') this.goldenCount++;
    if (type === 'special') this.specialCount++;
    this.fishScore += def.score;
    this.score = this.fishScore + this.lapScore + this.bonusScore;
    return def.score;
  }

  addLap() {
    this.lapCount++;
    this.lapScore += LAP_BONUS;
    this.score = this.fishScore + this.lapScore + this.bonusScore;
    return LAP_BONUS;
  }

  /** Bonus points for stunt jumps over vehicles / roadwork carts. */
  addStunt(points = 20) {
    this.stuntCount++;
    this.bonusScore += points;
    this.score = this.fishScore + this.lapScore + this.bonusScore;
    return points;
  }

  /** Finalise a run; persists the best score if beaten. */
  commit() {
    const isRecord = this.score > this.best;
    if (isRecord) {
      this.best = this.score;
      saveBestScore(this.best);
    }
    return isRecord;
  }

  wouldBeRecord() {
    return this.score > this.best;
  }
}
