import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { CameraController } from '../../src/scene/CameraController.js';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../../src/utils/storage.js';
import { normalizeSettings, parseImportPayload } from '../../src/game/saveData.js';
import { SaveSystem } from '../../src/game/SaveSystem.js';

class MemStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

const SETTINGS_KEY = 'pelican_roundabout_settings_v1';
let storage;

function setViewport(w, h) {
  globalThis.window.innerWidth = w;
  globalThis.window.innerHeight = h;
}

beforeEach(() => {
  storage = new MemStorage();
  globalThis.window = { localStorage: storage, innerWidth: 1280, innerHeight: 720 };
});

describe('camera comfort settings defaults & persistence (4.17)', () => {
  it('DEFAULT_SETTINGS includes cameraShake=standard and steadyCamera=false', () => {
    expect(DEFAULT_SETTINGS.cameraShake).toBe('standard');
    expect(DEFAULT_SETTINGS.steadyCamera).toBe(false);
  });

  it('loadSettings falls back to defaults when no save exists', () => {
    const s = loadSettings();
    expect(s.cameraShake).toBe('standard');
    expect(s.steadyCamera).toBe(false);
  });

  it('loadSettings is backward compatible with old localStorage missing the new fields', () => {
    storage.setItem(SETTINGS_KEY, JSON.stringify({
      music: false, sfx: true, quality: 'high', leftHanded: true, lowHpFx: false,
    }));
    const s = loadSettings();
    expect(s.music).toBe(false);
    expect(s.quality).toBe('high');
    expect(s.leftHanded).toBe(true);
    expect(s.lowHpFx).toBe(false);
    expect(s.cameraShake).toBe('standard');
    expect(s.steadyCamera).toBe(false);
  });

  it('loadSettings validates invalid cameraShake / steadyCamera values', () => {
    storage.setItem(SETTINGS_KEY, JSON.stringify({ cameraShake: 'violent', steadyCamera: 'true' }));
    let s = loadSettings();
    expect(s.cameraShake).toBe('standard');
    expect(s.steadyCamera).toBe(false);

    storage.setItem(SETTINGS_KEY, JSON.stringify({ cameraShake: 'gentle', steadyCamera: 1 }));
    s = loadSettings();
    expect(s.cameraShake).toBe('gentle');
    expect(s.steadyCamera).toBe(false);

    storage.setItem(SETTINGS_KEY, JSON.stringify({ cameraShake: 'off', steadyCamera: true }));
    s = loadSettings();
    expect(s.cameraShake).toBe('off');
    expect(s.steadyCamera).toBe(true);
  });

  it('saveSettings / loadSettings round-trips the new fields', () => {
    saveSettings({ ...DEFAULT_SETTINGS, cameraShake: 'gentle', steadyCamera: true });
    const s = loadSettings();
    expect(s.cameraShake).toBe('gentle');
    expect(s.steadyCamera).toBe(true);
  });

  it('loadSettings survives malformed JSON', () => {
    storage.setItem(SETTINGS_KEY, '{not json');
    const s = loadSettings();
    expect(s.cameraShake).toBe('standard');
    expect(s.steadyCamera).toBe(false);
  });

  it('normalizeSettings validates both fields like loadSettings', () => {
    expect(normalizeSettings({}).cameraShake).toBe('standard');
    expect(normalizeSettings({}).steadyCamera).toBe(false);
    expect(normalizeSettings({ cameraShake: 'gentle', steadyCamera: true })).toMatchObject({
      cameraShake: 'gentle', steadyCamera: true,
    });
    expect(normalizeSettings({ cameraShake: 'loud', steadyCamera: 'yes' })).toMatchObject({
      cameraShake: 'standard', steadyCamera: false,
    });
    expect(normalizeSettings(null)).toMatchObject({ cameraShake: 'standard', steadyCamera: false });
  });

  it('parseImportPayload normalizes settings from an exported payload', () => {
    const payload = {
      game: 'pelican-city-ride-save',
      profile: { saveVersion: 4, coins: 100 },
      settings: { cameraShake: 'off', steadyCamera: true },
    };
    const out = parseImportPayload(JSON.stringify(payload));
    expect(out.settings.cameraShake).toBe('off');
    expect(out.settings.steadyCamera).toBe(true);
  });
});

describe('CameraController comfort API (4.17)', () => {
  it('initializes with standard shake scale and steady off', () => {
    const cc = new CameraController(new THREE.PerspectiveCamera());
    expect(cc.shakeScale).toBe(1);
    expect(cc.steady).toBe(false);
  });

  it('applyComfort maps cameraShake to the shake multiplier', () => {
    const cc = new CameraController(new THREE.PerspectiveCamera());
    cc.applyComfort({ cameraShake: 'standard' });
    expect(cc.shakeScale).toBe(1);
    cc.applyComfort({ cameraShake: 'gentle' });
    expect(cc.shakeScale).toBeCloseTo(0.35, 5);
    cc.applyComfort({ cameraShake: 'off' });
    expect(cc.shakeScale).toBe(0);
    cc.applyComfort({ cameraShake: 'bogus' });
    expect(cc.shakeScale).toBe(1);
    cc.applyComfort();
    expect(cc.shakeScale).toBe(1);
    expect(cc.steady).toBe(false);
  });

  it('applyComfort only enables steady for strict boolean true', () => {
    const cc = new CameraController(new THREE.PerspectiveCamera());
    cc.applyComfort({ steadyCamera: true });
    expect(cc.steady).toBe(true);
    cc.applyComfort({ steadyCamera: 1 });
    expect(cc.steady).toBe(false);
    cc.applyComfort({ steadyCamera: 'true' });
    expect(cc.steady).toBe(false);
  });

  it('addShake scales with cameraShake strength', () => {
    const cc = new CameraController(new THREE.PerspectiveCamera());
    cc.applyComfort({ cameraShake: 'standard' });
    cc.addShake(0.4);
    expect(cc.shake).toBeCloseTo(0.4, 6);

    cc.shake = 0;
    cc.applyComfort({ cameraShake: 'gentle' });
    cc.addShake(0.4);
    expect(cc.shake).toBeCloseTo(0.14, 6);

    cc.shake = 0;
    cc.applyComfort({ cameraShake: 'off' });
    cc.addShake(1);
    expect(cc.shake).toBe(0);
  });

  it('turning shake off clears any lingering shake', () => {
    const cc = new CameraController(new THREE.PerspectiveCamera());
    cc.addShake(0.8);
    expect(cc.shake).toBeGreaterThan(0);
    cc.applyComfort({ cameraShake: 'off' });
    expect(cc.shake).toBe(0);
  });

  it('update runs without throwing for all shake settings', () => {
    const cc = new CameraController(new THREE.PerspectiveCamera());
    cc.resetChase({ x: 0, z: 0, yaw: 0, speed: 0, mode: 'foot', aspect: 16 / 9 }, true);
    for (const cameraShake of ['standard', 'gentle', 'off']) {
      cc.applyComfort({ cameraShake, steadyCamera: false });
      cc.addShake(0.6);
      expect(() => cc.update(0.016, { x: 0, z: 0, yaw: 0, speed: 0, mode: 'foot', aspect: 16 / 9 })).not.toThrow();
    }
  });
});

describe('steadyCamera disables motion-sickening dynamics (4.17)', () => {
  const mk = () => new CameraController(new THREE.PerspectiveCamera());

  it('default (steady off) keeps foot FOV=50 and roll=0 at rest (city416 baseline)', () => {
    setViewport(1280, 720);
    const cc = mk();
    const state = { x: 0, z: 0, yaw: 0, speed: 0, boost: 0, steer: 0, mode: 'foot', aspect: 16 / 9 };
    cc.resetChase(state, true);
    expect(cc.curFov).toBeCloseTo(50, 6);
    expect(cc.curRoll).toBe(0);
  });

  it('default (steady off) still breathes FOV with speed / boost', () => {
    setViewport(1280, 720);
    const cc = mk();
    cc.boostVis = 1;
    cc.steerVis = 1;
    const state = { x: 0, z: 0, yaw: 0, speed: 18, boost: 1, steer: 1, mode: 'car', aspect: 16 / 9 };
    cc.resetChase(state, true);
    expect(cc.curFov).toBeGreaterThan(56);
    expect(Math.abs(cc.curRoll)).toBeGreaterThan(0);
  });

  it('steady fixes FOV per mode in landscape', () => {
    setViewport(1280, 720);
    const cc = mk();
    cc.applyComfort({ steadyCamera: true });
    const cases = [
      ['car', 56],
      ['bike', 55],
      ['foot', 50],
    ];
    for (const [mode, expected] of cases) {
      cc.resetChase({ x: 0, z: 0, yaw: 0, speed: 0, boost: 0, steer: 0, mode, aspect: 16 / 9 }, true);
      expect(cc.curFov).toBeCloseTo(expected, 6);
      cc.resetChase({ x: 0, z: 0, yaw: 0, speed: 25, boost: 1, steer: 1, mode, aspect: 16 / 9 }, true);
      expect(cc.curFov).toBeCloseTo(expected, 6);
      expect(cc.curRoll).toBe(0);
    }
  });

  it('steady fixes FOV per mode in portrait (mobile)', () => {
    setViewport(390, 844);
    const cc = mk();
    cc.applyComfort({ steadyCamera: true });
    const cases = [
      ['car', 60],
      ['bike', 60],
      ['foot', 54],
    ];
    const aspect = 390 / 844;
    for (const [mode, expected] of cases) {
      cc.resetChase({ x: 0, z: 0, yaw: 0, speed: 25, boost: 1, steer: 1, mode, aspect }, true);
      expect(cc.curFov).toBeCloseTo(expected, 6);
      expect(cc.curRoll).toBe(0);
    }
  });

  it('steady removes steering sideways shift / look-side offset', () => {
    setViewport(1280, 720);
    const cc = mk();
    const base = { x: 4, z: -3, yaw: 0.7, speed: 10, boost: 0.5, mode: 'car', aspect: 16 / 9 };
    // Default: steering visibly shifts the camera rig.
    cc.steerVis = 1;
    cc.resetChase({ ...base, steer: 1 }, true);
    const pRight = cc.curPos.clone();
    cc.steerVis = -1;
    cc.resetChase({ ...base, steer: -1 }, true);
    const pLeft = cc.curPos.clone();
    expect(pRight.distanceTo(pLeft)).toBeGreaterThan(0.1);

    // Steady: steering must not move the camera sideways.
    cc.applyComfort({ steadyCamera: true });
    cc.steerVis = 1;
    cc.resetChase({ ...base, steer: 1 }, true);
    const sRight = cc.curPos.clone();
    const lRight = cc.curLook.clone();
    cc.steerVis = -1;
    cc.resetChase({ ...base, steer: -1 }, true);
    const sLeft = cc.curPos.clone();
    const lLeft = cc.curLook.clone();
    expect(sRight.distanceTo(sLeft)).toBeCloseTo(0, 6);
    expect(lRight.distanceTo(lLeft)).toBeCloseTo(0, 6);
  });

  it('steady update keeps position follow and fixed FOV/roll over time', () => {
    setViewport(1280, 720);
    const cam = new THREE.PerspectiveCamera();
    const cc = mk();
    cc.camera = cam;
    cc.applyComfort({ steadyCamera: true, cameraShake: 'off' });
    const state = { x: 0, z: 0, yaw: 0, speed: 15, boost: 1, steer: 1, mode: 'bike', aspect: 16 / 9 };
    cc.resetChase(state, true);
    for (let i = 0; i < 30; i++) {
      cc.update(0.016, { ...state, x: i * 0.5, z: i * 0.2 });
    }
    expect(cam.fov).toBeCloseTo(55, 4);
    expect(cc.curRoll).toBe(0);
    expect(cc.curPos.x).toBeGreaterThan(0); // position follow retained
  });
});

describe('SaveSystem import applies camera comfort (4.17)', () => {
  it('importString merges settings and calls cameraCtrl.applyComfort', () => {
    const applied = [];
    const game = {
      settings: { ...DEFAULT_SETTINGS },
      economy: { importProfile: () => {}, data: {} },
      cameraCtrl: { applyComfort: (s) => applied.push(s) },
    };
    const sys = new SaveSystem(game);
    const payload = {
      game: 'pelican-city-ride-save',
      profile: { saveVersion: 4, coins: 777 },
      settings: { cameraShake: 'gentle', steadyCamera: true },
    };
    sys.importString(JSON.stringify(payload));
    expect(game.settings.cameraShake).toBe('gentle');
    expect(game.settings.steadyCamera).toBe(true);
    expect(applied).toHaveLength(1);
    expect(applied[0].cameraShake).toBe('gentle');
    expect(applied[0].steadyCamera).toBe(true);
  });

  it('importString works with a fake game that has no cameraCtrl', () => {
    const game = {
      settings: { ...DEFAULT_SETTINGS },
      economy: { importProfile: () => {}, data: {} },
    };
    const sys = new SaveSystem(game);
    const payload = { game: 'pelican-city-ride-save', profile: { saveVersion: 4, coins: 10 }, settings: {} };
    expect(() => sys.importString(JSON.stringify(payload))).not.toThrow();
  });
});
