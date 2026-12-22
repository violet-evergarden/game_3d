import * as THREE from 'three';
import { PostFX } from './PostFX.js';

/**
 * Four quality tiers — low / medium / high / ultra.
 * Every tier scales the same knobs so the game can run on phones and still
 * look rich on a desktop GPU:
 *   pixelRatioCap  render resolution ceiling (dynamic resolution may lower it)
 *   shadowSize     sun/moon shadow map resolution
 *   shadowEvery    how many frames between shadow-map refreshes
 *   post           post-processing profile handled by PostFX
 *   particles      particle budget for Effects
 *   rain           rain streak budget for WeatherFx
 *   clouds         drifting cloud count
 *   cloudShadows   whether clouds cast moving shadows on the ground
 *   envInterval    seconds between sky IBL (PMREM) refreshes
 *   halos          headlight / tail-light glow billboards
 *   lights         extra ground light pools under street lamps
 */
export const QUALITY_PRESETS = {
  low: {
    pixelRatioCap: 1.0, shadows: true, shadowSize: 1024, shadowEvery: 3, antialias: false,
    post: 'low', particles: 190, rain: 360, clouds: 6, cloudShadows: false, envInterval: 6.0,
    halos: false, lightPools: false, envIntensity: 0.34, label: '流畅',
  },
  medium: {
    pixelRatioCap: 1.25, shadows: true, shadowSize: 1536, shadowEvery: 2, antialias: true,
    post: 'medium', particles: 300, rain: 720, clouds: 8, cloudShadows: true, envInterval: 4.0,
    halos: false, lightPools: true, envIntensity: 0.42, label: '均衡',
  },
  high: {
    pixelRatioCap: 2.0, shadows: true, shadowSize: 2048, shadowEvery: 2, antialias: true,
    post: 'high', particles: 480, rain: 1100, clouds: 10, cloudShadows: true, envInterval: 2.4,
    halos: true, lightPools: true, envIntensity: 0.5, label: '精致',
  },
  ultra: {
    pixelRatioCap: 2.0, shadows: true, shadowSize: 4096, shadowEvery: 1, antialias: true,
    post: 'ultra', particles: 640, rain: 1500, clouds: 13, cloudShadows: true, envInterval: 1.4,
    halos: true, lightPools: true, envIntensity: 0.56, label: '极致',
  },
};
export const QUALITY_ORDER = ['low', 'medium', 'high', 'ultra'];

export class SceneManager {
  constructor(canvas, { quality = 'high' } = {}) {
    this.canvas = canvas;
    this.quality = QUALITY_PRESETS[quality] ? quality : 'high';
    this.preset = QUALITY_PRESETS[this.quality];

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.preset.antialias,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    // ---- colour pipeline: linear working space → ACES filmic → sRGB output ----
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = this.preset.shadows;
    // r187: PCFShadowMap with per-light shadow.radius gives the soft filtered look
    // (PCFSoftShadowMap was removed upstream).
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // refreshed on a per-quality cadence in render()
    this.renderer.setClearColor(0xcdeaf8, 1);
    // Accumulate draw-call stats across every pass of a frame (HUD / profiler).
    this.renderer.info.autoReset = false;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xcdeaf8, 118, 380);
    if ('environmentIntensity' in this.scene) this.scene.environmentIntensity = this.preset.envIntensity;

    this.camera = new THREE.PerspectiveCamera(56, 1, 0.15, 3200);
    this.camera.position.set(0, 14, 34);

    this.width = Math.max(1, Math.round(window.innerWidth || 1));
    this.height = Math.max(1, Math.round(window.innerHeight || 1));
    this._dynamicScale = 1;
    this.pixelRatio = 1;
    this._appliedPR = 0;
    this._appliedW = 0;
    this._appliedH = 0;
    this._frameIndex = 0;
    this._shadowDirty = true;
    this.frameInfo = { calls: 0, triangles: 0, points: 0, lines: 0 };
    // Hand the real initial size/ratio to PostFX so the first build already allocates
    // full-size bloom/AA targets (no tiny placeholder targets before the first resize).
    this.post = new PostFX(this.renderer, this.scene, this.camera, {
      quality: this.quality,
      width: this.width,
      height: this.height,
      pixelRatio: this._computePixelRatio(),
    });
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(this._onResize);
      this._resizeObserver.observe(canvas);
    }
    this.resize();
  }

  setQuality(quality) {
    if (!QUALITY_PRESETS[quality]) return false;
    this.quality = quality;
    this.preset = QUALITY_PRESETS[quality];
    this.renderer.shadowMap.enabled = this.preset.shadows;
    if ('environmentIntensity' in this.scene) this.scene.environmentIntensity = this.preset.envIntensity;
    this._frameIndex = 0;
    this._shadowDirty = true;
    // Update the pixel ratio / stored post size first so the rebuilt pass chain is
    // created directly at the new resolution (never rebuilt twice).
    this._applyPixelRatio();
    this.post?.setQuality(quality);
    return true;
  }

  _computePixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    // Apply the tier ceiling first (low ≤ 1.0, medium ≤ 1.25, high/ultra ≤ 2.0), then
    // the dynamic-resolution multiplier. Multiplying afterwards means adaptive scaling
    // also lowers resolution on 1× displays, where min(dpr, cap) alone never drops.
    const base = Math.min(dpr, this.preset.pixelRatioCap);
    const pr = Math.max(0.6, base * (this._dynamicScale || 1));
    // Quantise (1/100 steps) so fractional DPRs don't cause aimless sub-pixel resizes.
    return Math.round(pr * 100) / 100;
  }

  _applyPixelRatio(force = false) {
    const pr = this._computePixelRatio();
    if (!force && pr === this._appliedPR && this.width === this._appliedW && this.height === this._appliedH) return;
    this._appliedPR = pr;
    this._appliedW = this.width;
    this._appliedH = this.height;
    this.pixelRatio = pr;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(this.width, this.height, false);
    this.post?.setSize(this.width, this.height, pr);
  }

  /** Dynamically lower the render resolution if the device is struggling. */
  setDynamicScale(scale) {
    const s = Number.isFinite(scale) ? scale : 1;
    // Clamp 0.6..1 and snap to 1/50 steps: avoids micro-resizes / thrash between
    // nearly identical scale requests while keeping the existing 0.6 floor.
    const next = Math.max(0.6, Math.min(1, Math.round(s * 50) / 50));
    if (Math.abs(next - (this._dynamicScale || 1)) < 0.02) return;
    this._dynamicScale = next;
    this._applyPixelRatio();
  }

  resize() {
    const w = Math.max(1, Math.round(window.innerWidth || 1));
    const h = Math.max(1, Math.round(window.innerHeight || 1));
    const pr = this._computePixelRatio();
    // Skip redundant work (ResizeObserver + resize events often fire together, and
    // DPR-only changes keep w/h identical).
    if (w === this.width && h === this.height && pr === this._appliedPR && w === this._appliedW && h === this._appliedH) return;
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this._applyPixelRatio();
  }

  get aspect() {
    return this.width / this.height;
  }

  render(dt = 0.016) {
    const p = this.preset;
    this._frameIndex++;
    this.renderer.info.reset();
    // Shadow map refresh cadence (low: every 3rd frame, medium/high: every 2nd,
    // ultra: every frame). The first frame after construction / a quality switch is
    // always refreshed so shadows are never stale for more than one frame.
    if (p.shadows) {
      const every = p.shadowEvery || 1;
      this.renderer.shadowMap.needsUpdate = this._shadowDirty || every <= 1 || (this._frameIndex % every) === 1;
      this._shadowDirty = false;
    } else {
      this.renderer.shadowMap.needsUpdate = false;
    }
    if (this.post) this.post.render(dt);
    else this.renderer.render(this.scene, this.camera);
    const info = this.renderer.info.render;
    this.frameInfo.calls = info.calls;
    this.frameInfo.triangles = info.triangles;
    this.frameInfo.points = info.points;
    this.frameInfo.lines = info.lines;
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    this._resizeObserver?.disconnect();
    this.post?.dispose();
    this.renderer.dispose();
  }
}
