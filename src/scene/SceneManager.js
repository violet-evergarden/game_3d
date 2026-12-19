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
    pixelRatioCap: 2.0, shadows: true, shadowSize: 2048, shadowEvery: 1, antialias: true,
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

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.pixelRatio = 1;
    this._frameIndex = 0;
    this.frameInfo = { calls: 0, triangles: 0, points: 0, lines: 0 };
    this.post = new PostFX(this.renderer, this.scene, this.camera, { quality: this.quality });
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
    this.post?.setQuality(quality);
    this._applyPixelRatio();
    return true;
  }

  _applyPixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    // Reduce resolution automatically when frame rate is poor on large screens.
    const cap = this.preset.pixelRatioCap * (this._dynamicScale || 1);
    this.pixelRatio = Math.max(0.6, Math.min(dpr, cap));
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    this.post?.setSize(this.width, this.height, this.pixelRatio);
  }

  /** Dynamically lower the render resolution if the device is struggling. */
  setDynamicScale(scale) {
    const next = Math.max(0.6, Math.min(1, scale));
    if (Math.abs(next - (this._dynamicScale || 1)) < 0.06) return;
    this._dynamicScale = next;
    this._applyPixelRatio();
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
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
    // Shadow map refresh cadence (low: every 3rd frame, medium: every 2nd, high/ultra: every frame)
    if (p.shadows) {
      this.renderer.shadowMap.needsUpdate = p.shadowEvery <= 1 || (this._frameIndex % p.shadowEvery) === 0;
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
