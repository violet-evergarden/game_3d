const BEST_KEY = 'pelican_roundabout_best_v1';
const SETTINGS_KEY = 'pelican_roundabout_settings_v1';
const STATS_KEY = 'pelican_roundabout_stats_v1';

function safeGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export const DEFAULT_SETTINGS = {
  music: true,
  sfx: true,
  quality: 'auto', // 'auto' | 'low' | 'medium' | 'high' | 'ultra'
  leftHanded: false,
};

export function loadBestScore() {
  const raw = safeGet(BEST_KEY);
  const n = raw == null ? 0 : parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function saveBestScore(score) {
  safeSet(BEST_KEY, String(Math.max(0, Math.floor(score))));
}

export function loadSettings() {
  const raw = safeGet(SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw);
    return {
      music: parsed.music !== false,
      sfx: parsed.sfx !== false,
      quality: ['auto', 'low', 'medium', 'high', 'ultra'].includes(parsed.quality) ? parsed.quality : 'auto',
      leftHanded: parsed.leftHanded === true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  safeSet(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadStats() {
  const raw = safeGet(STATS_KEY);
  if (!raw) return { games: 0, totalFish: 0, totalDiscover: 0 };
  try {
    const p = JSON.parse(raw);
    return {
      games: p.games || 0,
      totalFish: p.totalFish || 0,
      // Older saves stored discovered crossroads as totalLaps.
      totalDiscover: p.totalDiscover || p.totalLaps || 0,
    };
  } catch {
    return { games: 0, totalFish: 0, totalDiscover: 0 };
  }
}

export function saveStats(stats) {
  safeSet(STATS_KEY, JSON.stringify(stats));
}
