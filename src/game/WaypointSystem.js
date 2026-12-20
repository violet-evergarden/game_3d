import * as THREE from 'three';
import { groundHeightAt } from './walkArea.js';
import { clamp } from '../utils/math.js';

/**
 * Pelican City Ride 4.1/4.4 — custom radar waypoint.
 *
 * Extracted from Game.js (4.4 architecture split): owns the world beam / ring
 * marker, the HUD distance chip, radar click inverse-mapping and arrival
 * detection. Pure helpers are exported for unit tests.
 */

/** Radar range (metres) for a given movement mode — shared by drawing and click inverse-mapping. */
export function radarRangeForMode(mode) {
  return mode === 'car' ? 80 : mode === 'bike' ? 58 : 46;
}

/**
 * Map a radar-canvas pixel offset (dxs, dys from the radar centre) back to a
 * world-space offset (dx, dz) from the player, given the radar yaw and range.
 */
export function radarClickOffset(dxs, dys, radius, yaw, range) {
  const scale = (radius - 8) / range;
  const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
  const rX = -cosY * scale, rZ = sinY * scale;
  const bX = -sinY * scale, bZ = -cosY * scale;
  const det = rX * bZ - rZ * bX; // = scale²
  return {
    dx: (bZ * dxs - rZ * dys) / det,
    dz: (-bX * dxs + rX * dys) / det,
  };
}

export class WaypointSystem {
  constructor(game) {
    this.game = game;
    this.target = null;
    this._label = '';

    this.group = new THREE.Group();
    this.group.name = 'WaypointMarker';
    this.group.visible = false;
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x5ce1ff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95, 22, 12, 1, true), beamMat);
    this.beam.position.y = 11;
    this.beam.frustumCulled = false;
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.3, 30), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.14;
    this.group.add(this.beam, this.ring);
    game.sm.scene.add(this.group);

    this.chip = typeof document !== 'undefined' ? document.getElementById('wp-chip') : null;
    this.distEl = typeof document !== 'undefined' ? document.getElementById('wp-dist') : null;
    this._onChip = (e) => {
      e?.stopPropagation?.();
      this.clear();
    };
    this.chip?.addEventListener('click', this._onChip);
  }

  /** Radar pointerdown handler: place / toggle a waypoint from the clicked canvas position. */
  onRadarClick(e) {
    const g = this.game;
    const pl = g.player;
    const cvs = g.radar?.canvas;
    if (!cvs) return;
    const rect = cvs.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const S = g.radar.S;
    const sx = ((e.clientX - rect.left) / rect.width) * S;
    const sy = ((e.clientY - rect.top) / rect.height) * S;
    const R = S / 2;
    const dxs = sx - R, dys = sy - R;
    if (Math.hypot(dxs, dys) > R - 5) return; // clicked the rim → ignore
    const range = g._radarRange(pl.mode);
    const { dx, dz } = radarClickOffset(dxs, dys, R, pl.yaw || 0, range);
    const wx = clamp(pl.x + dx, -340, 345);
    const wz = clamp(pl.z + dz, -340, 345);
    if (this.target && Math.hypot(this.target.x - wx, this.target.z - wz) < 7) {
      this.clear();
      g.audio.sfxClick?.();
      g.audio.sfxBell?.();
      return;
    }
    this.set(wx, wz);
    g.audio.sfxClick?.();
    g.audio.sfxBell?.();
  }

  /** Set a waypoint at world (x, z); null clears silently (used by startRun / restore). */
  set(x, z) {
    if (x == null || z == null) {
      this._hide();
      return;
    }
    this.target = { x, z };
    const gy = groundHeightAt(x, z, 0);
    this.group.position.set(x, gy, z);
    this.group.visible = true;
    if (this.chip) this.chip.hidden = false;
  }

  /** User-initiated clear (HUD chip / radar re-click). */
  clear() {
    if (!this.target) return;
    this._hide();
    this.game.audio?.sfxClick?.();
  }

  _hide() {
    this.target = null;
    this.group.visible = false;
    if (this.chip) this.chip.hidden = true;
  }

  /** Per-frame: arrival detection, beam spin and HUD distance chip. */
  update(dt) {
    const wp = this.target;
    if (!wp) return;
    const g = this.game;
    const p = g.player;
    const d = Math.hypot(p.x - wp.x, p.z - wp.z);
    if (d < 5) {
      this._hide();
      g.audio.sfxBell?.();
      g.audio.sfxStunt?.();
      const gy = (p.groundY || 0) + 1.4;
      g.effects.ring(g._v.hit.set(p.x, gy, p.z), [0x5ce1ff, 0xffffff, 0xffe066], 2.2, 14);
      g.hud.toast({ title: '到达导航点！', sub: '已自动清除导航标记', icon: 'flag', variant: 'phase', duration: 1500 });
      return;
    }
    this.beam.rotation.y += dt * 0.8;
    this.ring.material.opacity = 0.65 + 0.3 * Math.sin((g.elapsed || 0) * 4);
    if (this.distEl) {
      const label = d < 100 ? `${Math.round(d)}m` : `${(d / 1000).toFixed(1)}km`;
      if (this._label !== label) { this._label = label; this.distEl.textContent = label; }
    }
  }

  destroy() {
    this.chip?.removeEventListener('click', this._onChip);
    this.group.parent?.remove(this.group);
  }
}
