import { buildExportPayload, parseImportPayload, normalizeSlot, SAVE_VERSION } from './saveData.js';
import { saveSettings, saveBestScore, loadStats, saveStats } from '../utils/storage.js';

/**
 * Pelican City Ride 4.0 — save export / import orchestration.
 *
 * Export bundles: profile (save v4) + settings + best score + lifetime stats.
 * Import validates the payload, runs the versioned migrations, applies every
 * piece to the live game (economy, settings, audio, quality, HUD…) and returns
 * a summary. Throws Error with a readable message when the payload is invalid.
 */
export class SaveSystem {
  constructor(game) {
    this.game = game;
    this.lastExport = null;
    this.lastImport = null;
  }

  exportObject() {
    const g = this.game;
    const payload = buildExportPayload({
      profile: g.economy.data,
      settings: g.settings,
      best: g.score?.best ?? 0,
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
    const { profile, settings, best, stats } = parseImportPayload(text);
    g.economy.importProfile(profile);
    if (settings) {
      g.settings = { ...g.settings, ...settings };
      saveSettings(g.settings);
      g.audio?.setMusicEnabled?.(g.settings.music);
      g.audio?.setSfxEnabled?.(g.settings.sfx);
      g._applyQuality?.(g.settings.quality);
      g._applyLeftHanded?.();
    }
    if (best != null) {
      if (g.score) g.score.best = best;
      saveBestScore(best);
      g.hud?.setBest?.(best);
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
    if (g.state === 'MENU') g.menu?.sync?.(g.settings, g.score?.best ?? 0);
    g._syncSettingsUI?.();
    if (g.state === 'PLAYING' || g.state === 'PAUSED') g.startRun(true); // force a clean fresh run with the restored profile
  }

  /** Trigger a browser download of the save file. Returns the generated filename. */
  download() {
    const str = this.exportString();
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const filename = `pelican-city-ride-save-v${SAVE_VERSION}-${stamp}.json`;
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
