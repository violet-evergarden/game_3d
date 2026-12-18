import { FISH_TYPES } from './constants.js';
import { loadBestScore, saveBestScore } from '../utils/storage.js';

export const DISCOVER_BONUS = 20;
export const CITY_COMPLETE_BONUS = 200;

export class ScoreSystem {
  constructor() {
    this.best = loadBestScore();
    this.reset();
  }

  reset() {
    this.score = 0;
    this.fishCount = 0;
    this.fishScore = 0;
    this.discoverCount = 0;
    this.discoverScore = 0;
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
    this.score = this.fishScore + this.discoverScore + this.bonusScore;
    return def.score;
  }

  /** First visit to a city crossroads. */
  addDiscover(points = DISCOVER_BONUS) {
    this.discoverCount++;
    this.discoverScore += points;
    this.score = this.fishScore + this.discoverScore + this.bonusScore;
    return points;
  }

  /** Extra bonus points (stunt jumps over cars, full-city exploration). */
  addStunt(points = 20) {
    this.stuntCount++;
    this.bonusScore += points;
    this.score = this.fishScore + this.discoverScore + this.bonusScore;
    return points;
  }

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
