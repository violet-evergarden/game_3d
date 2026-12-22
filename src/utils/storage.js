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
  lowHpFx: true, // 4.12: screen-edge red pulse when HP <= 25%
  cameraShake: 'standard', // 4.17: 'standard' | 'gentle' | 'off'
  steadyCamera: false, // 4.17: disable speed/boost FOV breathing, roll & steering sway
};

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
      lowHpFx: parsed.lowHpFx !== false,
      cameraShake: ['standard', 'gentle', 'off'].includes(parsed.cameraShake) ? parsed.cameraShake : 'standard',
      steadyCamera: parsed.steadyCamera === true,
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
