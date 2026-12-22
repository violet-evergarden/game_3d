import * as THREE from 'three';

/**
 * Pelican City — unified PBR material library.
 *
 * One place that owns every shared material so the whole scene speaks the same
 * PBR language (metalness / roughness / clearcoat / sheen / envMapIntensity):
 *   - cached MeshStandardMaterial / MeshPhysicalMaterial factories by key,
 *   - wet-surface registry (rain darkens & glosses roads, paving, roofs…),
 *   - glossy car paint, tinted glass, rubber, feather & emissive presets.
 *
 * Sharing cached materials also keeps GeometryBatch merging and GPU program
 * reuse intact (no extra draw calls introduced by the upgrade).
 */
const clamp01 = (v) => Math.max(0, Math.min(1, v));

class MaterialLibrary {
  constructor() {
    this._cache = new Map();
    this._wet = [];
    this._wetness = 0;
    this._envMapIntensity = 1;
  }

  /* --------------------------- cached factories --------------------------- */

  standard(key, params = {}) {
    const k = `std|${key}`;
    let m = this._cache.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...params });
      this._cache.set(k, m);
    }
    return m;
  }

  physical(key, params = {}) {
    const k = `phy|${key}`;
    let m = this._cache.get(k);
    if (!m) {
      m = new THREE.MeshPhysicalMaterial({ roughness: 0.6, metalness: 0, ...params });
      this._cache.set(k, m);
    }
    return m;
  }

  basic(key, params = {}) {
    const k = `bas|${key}`;
    let m = this._cache.get(k);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ ...params });
      this._cache.set(k, m);
    }
    return m;
  }

  /* ------------------------------ wet registry ---------------------------- */

  /**
   * Mark a material as rain-sensitive: as wetness rises its roughness drops
   * (specular sheen), metalness rises (sky/env reflection) and the albedo
   * darkens slightly — classic wet-asphalt look.
   */
  registerWet(mat, opts = {}) {
    if (!mat || mat.userData.__wet) return mat;
    mat.userData.__wet = true;
    const rec = {
      mat,
      dryRough: mat.roughness,
      dryMetal: mat.metalness ?? 0,
      wetRough: opts.wetRoughness ?? 0.42,
      wetMetal: opts.wetMetalness ?? 0.32,
      wetDarken: opts.wetDarken ?? 0.76,
      wetEnv: opts.wetEnv ?? 1.35,
      dryColor: mat.color ? mat.color.clone() : null,
    };
    this._wet.push(rec);
    if (this._wetness > 0.001) this._applyWet(rec, this._wetness);
    return mat;
  }

  _applyWet(rec, w) {
    const m = rec.mat;
    const k = clamp01(w);
    m.roughness = rec.dryRough + (rec.wetRough - rec.dryRough) * k;
    if ('metalness' in m) m.metalness = rec.dryMetal + (rec.wetMetal - rec.dryMetal) * k;
    if (rec.dryColor && m.color) m.color.copy(rec.dryColor).multiplyScalar(1 - (1 - rec.wetDarken) * k);
    if ('envMapIntensity' in m) m.envMapIntensity = 1 + (rec.wetEnv - 1) * k;
  }

  setWetness(w) {
    const next = clamp01(w);
    if (Math.abs(next - this._wetness) < 0.004) return;
    this._wetness = next;
    for (let i = 0; i < this._wet.length; i++) this._applyWet(this._wet[i], next);
  }

  get wetness() { return this._wetness; }

  /* ------------------------------ car presets ----------------------------- */

  /** Glossy clear-coated car paint (shared per colour + finish). */
  carPaint(hex, { rough = 0.34, metal = 0.3, coat = 0.92, name = '' } = {}) {
    const key = `paint:${hex}:${rough}:${metal}:${coat}:${name}`;
    return this.physical(key, {
      color: hex,
      roughness: rough,
      metalness: metal,
      clearcoat: coat,
      clearcoatRoughness: 0.045,
      envMapIntensity: 1.35,
    });
  }

  /** Tinted automotive glass with a crisp clear-coat reflection. */
  carGlass(color = 0x24415f, opacity = 0.74) {
    return this.physical(`carglass:${color}:${opacity}`, {
      color,
      roughness: 0.035,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity,
      depthWrite: false,
      envMapIntensity: 1.9,
    });
  }

  /** Soft rubber for tyres. */
  rubber() {
    return this.standard('rubber', { color: 0x1e2229, roughness: 0.94, metalness: 0.0 });
  }

  /** Emissive lamp material (headlights, tail lights, signal lamps). */
  lamp(color, emissive, intensity = 2.0, rough = 0.3) {
    return this.standard(`lamp:${color}:${emissive}:${intensity}:${rough}`, {
      color, emissive, emissiveIntensity: intensity, roughness: rough,
    });
  }

  /** Glowing feather material with soft velvet sheen for the pelican. */
  feather(color, { rough = 0.78, sheen = 0.55, sheenColor = 0xfff3e0 } = {}) {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: rough,
      metalness: 0,
      sheen,
      sheenRoughness: 0.55,
      sheenColor,
      envMapIntensity: 0.7,
    });
  }

  /** Clear-coated glossy material for eyes, bill & claws. */
  glossy(color, { rough = 0.22, coat = 0.85, coatRough = 0.06, vertexColors = false, clearcoat = coat } = {}) {
    return new THREE.MeshPhysicalMaterial({
      color,
      vertexColors,
      roughness: rough,
      metalness: 0.02,
      clearcoat,
      clearcoatRoughness: coatRough,
      envMapIntensity: 1.22,
    });
  }

  /** Drop cached entries (used when tearing down, e.g. between tests). */
  dispose() {
    for (const m of this._cache.values()) m.dispose?.();
    this._cache.clear();
    this._wet.length = 0;
  }
}

export const MAT = new MaterialLibrary();
export default MAT;
