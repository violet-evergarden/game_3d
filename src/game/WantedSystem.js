/**
 * Pelican City Ride 4.11 — wanted / heat / escape state machine (extracted from Game.js).
 *
 * Thin game-wrapper (same pattern as RideSystem / WaypointSystem): the state
 * fields stay on the Game instance (`heat`, `wantedStars`, `lastCrimeT`,
 * `_disguiseT`, `_hiddenT`, `_wantedVehicleKey`, `_wantedEngaged`,
 * `_policePressureT`, `_wantedMaxStars`, `_searchOutsideTold`,
 * `_lastHeatToastT`, `wantedSearch`) so PoliceSystem, Missions, RaceManager and
 * the e2e tests can keep reading / seeding them directly. This class only owns
 * the behaviour: adding heat, resetting the wanted state and the per-frame
 * search-circle / decay / escape update.
 */
import {
  canEscapeWanted,
  updateWantedSearchState,
  resetWantedSearchState,
} from './WantedSearch.js';

export class WantedSystem {
  constructor(game) {
    this.g = game;
  }

  /** Raise heat by `amount` (0..5) and escalate the star rating / toast. */
  addHeat(amount, label = '') {
    const g = this.g;
    if (g.dying) return;
    const prevStars = g.wantedStars;
    g.heat = Math.min(5, g.heat + amount);
    g.lastCrimeT = g.elapsed;
    if (prevStars === 0) {
      const v = g.vehicle;
      g._wantedVehicleKey = v ? `${v.parkedId}:${v.type}:${v.variant}` : 'foot';
      g._disguiseT = 0;
      g._hiddenT = 0;
      // 4.10: a new wanted episode starts tracking from the crime scene
      if (g.police) {
        if (!g.police.lastSeen) g.police.lastSeen = { x: g.player.x, z: g.player.z };
        g.police.lastSeen.x = g.player.x;
        g.police.lastSeen.z = g.player.z;
        g.police._wasWanted = false;
        g.police.spotted = false;
      }
    }
    const stars = Math.min(5, Math.max(prevStars, Math.floor(g.heat + 1e-4)));
    if (stars > prevStars) {
      g.wantedStars = stars;
      g.hud.setWanted(stars, true);
      g.audio.sfxWanted();
      g.achievements?.notify('wanted', stars);
      g.hud.toast({ title: `通缉等级 ★${stars}`, sub: label || '警察正在赶来！', icon: 'star', variant: 'wanted', duration: 2300 });
      if (stars >= 3) g.cameraCtrl.addShake(0.12);
    } else if (label && g.elapsed - g._lastHeatToastT > 1.6) {
      g._lastHeatToastT = g.elapsed;
      g.hud.toast({ title: label, sub: `通缉热度 +${amount}`, icon: 'info', variant: 'wanted', duration: 1500 });
    }
    // 4.13: crimes witnessed by nearby pedestrians trigger a witness report (refreshes search target)
    g.police?.witnessReport?.(g.player.x, g.player.z);
  }

  /** Clear heat, stars, search circle and every related timer / flag. */
  reset() {
    const g = this.g;
    g.heat = 0;
    g.wantedStars = 0;
    g.lastCrimeT = -99;
    g._lastHeatToastT = -9;
    g._wantedEngaged = false;
    g._policePressureT = -99;
    g._hiddenT = 0;
    g._disguiseT = 0;
    g._wantedVehicleKey = null;
    if (g.wantedSearch) resetWantedSearchState(g.wantedSearch);
    if (g.police) { g.police.spotted = false; g.police._wasWanted = false; }
    g._wantedMaxStars = 0;
    g._searchOutsideTold = false;
    g.hud.setWanted(0);
    g.audio.setSiren(false, 0);
  }

  /** Per-frame wanted update: search circle, pressure timer, decay and escape. */
  update(dt) {
    const g = this.g;
    if (g.wantedStars <= 0 && g.heat <= 0) {
      if (g.wantedSearch?.active) resetWantedSearchState(g.wantedSearch);
      g._wantedMaxStars = 0;
      g._searchOutsideTold = false;
      return;
    }
    if (g._disguiseT > 0) g._disguiseT = Math.max(0, g._disguiseT - dt);
    const p = g.player;
    const hidden = Boolean(p.inside);
    const disguised = g._disguiseT > 0;
    if (g.wantedStars > 0) g._wantedMaxStars = Math.max(g._wantedMaxStars || 0, g.wantedStars);
    // 4.9: last-seen search circle — cruisers refresh it only while the player is
    // in the open and within sight range; hiding / disguise freezes the circle.
    const nearestPlayer = g.police?.nearestPlayer ?? g.police?.nearest ?? Infinity;
    const ws = updateWantedSearchState(g.wantedSearch, {
      stars: g.wantedStars, px: p.x, pz: p.z, hidden, disguised,
      canSee: g.police ? Boolean(g.police.spotted) : undefined,
      nearest: nearestPlayer, dt,
    });
    if (g.wantedStars > 0 && !hidden && !disguised) {
      if (ws.outside && !ws.spotted && !g._searchOutsideTold) {
        g._searchOutsideTold = true;
        g.hud.toast({ title: '已离开搜捕圈', sub: '保持低调 7 秒即可脱身，或躲进室内更快', icon: 'star', variant: 'info', duration: 2300 });
      } else if (ws.spotted) {
        g._searchOutsideTold = false;
      }
    }
    const decay = (rate) => {
      g.heat = Math.max(0, g.heat - dt * rate);
      const stars = Math.min(g.wantedStars, Math.floor(g.heat + 1e-4));
      if (stars !== g.wantedStars) {
        const prev = g.wantedStars;
        g.wantedStars = stars;
        g.hud.setWanted(stars, false);
        if (stars === 0 && prev > 0) {
          g.hud.toast({ title: '通缉解除！', sub: '风声过去了，继续在城市里自由行动吧', icon: 'check', variant: 'combo', duration: 2000 });
          g.audio.sfxClick();
          g.achievements?.notify('escaped', 1);
          if ((g._wantedMaxStars || 0) >= 5) g.achievements?.notify('escaped5', 1);
          g.economy.bump('escapes', 1);
          resetWantedSearchState(g.wantedSearch);
          g._wantedMaxStars = 0;
          g._searchOutsideTold = false;
        }
      }
    };
    // Hiding indoors: the police lose sight of you; after 4s out of view the heat cools fast.
    if (hidden) {
      g._wantedEngaged = true;
      g._hiddenT += dt;
      if (g._hiddenT > 4 && g.elapsed - g.lastCrimeT > 3) {
        decay(0.2);
      }
      return;
    }
    g._hiddenT = 0;
    const nearest = g.police?.nearestPlayer ?? g.police?.nearest ?? Infinity;
    // Police pressure: while a cruiser is closing in (or already on you) the
    // escape timer is frozen, so a wanted level never cools down before the
    // first responders actually arrive, nor while they keep you in sight.
    if (nearest < 18) {
      g._wantedEngaged = true;
      g._policePressureT = g.elapsed;
    }
    if (!g._wantedEngaged) {
      // No decay until the first cruiser has actually reached the player
      // (or, as a safety net, if no cruiser can be spawned at all).
      const anyCop = g.police.cars.some((c) => c.active && !c.spent);
      if (anyCop || g.elapsed - g.lastCrimeT < 12) return;
      g._wantedEngaged = true;
    }
    // 4.7/4.9: calm 7s (4s while disguised), distance from the nearest cruiser,
    // and outside the last-seen search circle (disguise waives the circle check).
    const calm = Math.min(g.elapsed - g.lastCrimeT, g.elapsed - g._policePressureT);
    if (canEscapeWanted(ws, { calm, disguised, nearest, hidden: false })) {
      decay(p.mode === 'car' ? 0.09 : 0.13);
    }
  }
}
