import { buildExportPayload, parseImportPayload, normalizeSlot, SAVE_VERSION, SLOT_COUNT } from './saveData.js';
import { saveSettings, loadStats, saveStats } from '../utils/storage.js';

/** localStorage key for custom save-slot names (local UI metadata, never part of the profile). */
export const SLOT_NAMES_KEY = 'pelican_roundabout_slot_names_v1';
/** Maximum length (Unicode code points) of a custom slot name. */
export const SLOT_NAME_MAX = 12;

/** Default display name for a slot (1-based; invalid slot ids fall back to 1). */
export function defaultSlotName(slot) {
  const n = normalizeSlot(slot) ?? 1;
  return `槽位 ${n}`;
}

/**
 * Sanitise a user-supplied slot name: drop control characters and HTML-sensitive
 * characters (`< > & " ' \``), collapse whitespace, trim and cap at SLOT_NAME_MAX
 * code points (Array.from keeps CJK / emoji intact). Returns '' when nothing remains.
 */
export function sanitizeSlotName(raw) {
  if (raw == null) return '';
  const cleaned = String(raw)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>&"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(cleaned).slice(0, SLOT_NAME_MAX).join('').trim();
}

/** Filename-safe segment derived from a slot name (falls back to 'save'). */
export function slotFileSegment(name) {
  const s = sanitizeSlotName(name)
    .replace(/[\\/:*?|]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');
  return s || 'save';
}

/**
 * Pelican City Ride 4.0 — save export / import orchestration.
 *
 * Export bundles: profile (save v4) + settings + lifetime stats.
 * Import validates the payload, runs the versioned migrations, applies every
 * piece to the live game (economy, settings, audio, quality, HUD…) and returns
 * a summary. Throws Error with a readable message when the payload is invalid.
 *
 * 4.8: save-slot custom names live in their own localStorage key (UI metadata),
 * so switching / resetting slots or importing a profile never wipes them.
 */
export class SaveSystem {
  constructor(game = {}) {
    this.game = game;
    this.lastExport = null;
    this.lastImport = null;
  }

  /* ---------------- 4.8 slot names (local UI metadata) ---------------- */

  _readSlotNames() {
    try {
      const raw = window.localStorage.getItem(SLOT_NAMES_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const out = {};
      for (let n = 1; n <= SLOT_COUNT; n++) {
        const v = Object.prototype.hasOwnProperty.call(parsed, n) ? parsed[n] : '';
        const clean = sanitizeSlotName(v);
        if (clean) out[n] = clean;
      }
      return out;
    } catch {
      return {};
    }
  }

  _writeSlotNames(names) {
    try {
      const clean = {};
      for (let n = 1; n <= SLOT_COUNT; n++) {
        if (names && names[n]) clean[n] = names[n];
      }
      if (Object.keys(clean).length) window.localStorage.setItem(SLOT_NAMES_KEY, JSON.stringify(clean));
      else window.localStorage.removeItem(SLOT_NAMES_KEY);
      return true;
    } catch {
      return false;
    }
  }

  /** Display name of a save slot: custom name when set, otherwise `槽位 N`. */
  slotName(n) {
    const slot = normalizeSlot(n) ?? 1;
    return this._readSlotNames()[slot] || defaultSlotName(slot);
  }

  /** Map of all slot display names: `{ 1: '…', 2: '…', 3: '…' }`. */
  slotNames() {
    const custom = this._readSlotNames();
    const out = {};
    for (let n = 1; n <= SLOT_COUNT; n++) out[n] = custom[n] || defaultSlotName(n);
    return out;
  }

  /**
   * Set (or clear) a slot's custom name. Empty after sanitising restores the
   * default `槽位 N`; other slots and the profile itself are untouched.
   * Returns the final display name.
   */
  setSlotName(n, raw) {
    const slot = normalizeSlot(n) ?? 1;
    const name = sanitizeSlotName(raw);
    const names = this._readSlotNames();
    if (name) names[slot] = name;
    else delete names[slot];
    this._writeSlotNames(names);
    return name || defaultSlotName(slot);
  }

  exportObject() {
    const g = this.game;
    const payload = buildExportPayload({
      profile: g.economy.data,
      settings: g.settings,
      stats: g.stats || loadStats(),
    });
    return payload;
  }

  exportString() {
    const str = JSON.stringify(this.exportObject(), null, 2);
    this.lastExport = { at: Date.now(), bytes: str.length };
    return str;
  }

  importString(text) {
    const g = this.game;
    // 4.6: legacy payloads may still carry a `best` field; it is ignored (score system retired).
    const { profile, settings, stats } = parseImportPayload(text);
    g.economy.importProfile(profile);
    if (settings) {
      g.settings = { ...g.settings, ...settings };
      saveSettings(g.settings);
      g.audio?.setMusicEnabled?.(g.settings.music);
      g.audio?.setSfxEnabled?.(g.settings.sfx);
      g._applyQuality?.(g.settings.quality);
      g._applyLeftHanded?.();
      g.hud?.setLowHpFxEnabled?.(g.settings.lowHpFx !== false);
      g.cameraCtrl?.applyComfort?.(g.settings);
    }
    if (stats) {
      const merged = { ...loadStats(), ...stats };
      g.stats = merged;
      saveStats(merged);
    }
    this._refreshLive();
    this.lastImport = { at: Date.now(), version: SAVE_VERSION };
    return { ok: true, profile: g.economy.data };
  }

  /**
   * Switch the active save slot (1..3). Persists the current slot, loads the target
   * and refreshes live systems (a clean run restarts when PLAYING / PAUSED).
   */
  switchSlot(n) {
    const g = this.game;
    const slot = normalizeSlot(n);
    if (!slot) throw new Error('无效的存档槽位（仅支持 1–3）');
    if (!g.economy.setSlot(slot)) throw new Error('无效的存档槽位（仅支持 1–3）');
    this._refreshLive();
    return { ok: true, slot: g.economy.slot, profile: g.economy.data };
  }

  /** Restore a backup (index 0 = newest / automatic). Throws when none exists. */
  restoreBackup(index = 0) {
    const g = this.game;
    const profile = g.economy.restoreBackup(index);
    if (!profile) throw new Error('没有可用的自动备份');
    this._refreshLive();
    const i = Number(index);
    this.lastImport = { at: Date.now(), version: SAVE_VERSION, backup: true, index: Number.isInteger(i) ? i : 0 };
    return { ok: true, profile };
  }

  /** Refresh live systems that depend on the profile after import / backup restore. */
  _refreshLive() {
    const g = this.game;
    g.collectibles?.sync?.();
    g.races?.reset?.();
    g.pauseMenu?.hide?.();
    g.menus?.close?.();
    if (g.state === 'MENU') g.menu?.sync?.(g.settings);
    g._syncSettingsUI?.();
    if (g.state === 'PLAYING' || g.state === 'PAUSED') g.startRun(true); // force a clean fresh run with the restored profile
  }

  /** Trigger a browser download of the save file. Returns the generated filename. */
  download() {
    const str = this.exportString();
    const slot = normalizeSlot(this.game?.economy?.slot) ?? 1;
    // 4.8: include the active slot id + custom slot name (filename-safe) in the download name
    const custom = this._readSlotNames()[slot];
    const label = slotFileSegment(custom || 'save');
    const filename = `pelican-city-ride-slot${slot}-${label}.json`;
    try {
      const blob = new Blob([str], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch { /* download unavailable: the textarea copy still works */ }
    return filename;
  }
}
