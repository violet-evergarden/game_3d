import * as THREE from 'three';
import { PostFX } from './PostFX.js';

export const QUALITY_PRESETS = {
  low: { pixelRatioCap: 1.0, shadows: true, shadowSize: 1024, antialias: false, label: '流畅' },
  medium: { pixelRatioCap: 1.25, shadows: true, shadowSize: 1536, antialias: true, label: '均衡' },
  high: { pixelRatioCap: 2.0, shadows: true, shadowSize: 2048, antialias: true, label: '精致' },
};

export class SceneManager {
  constructor(canvas, { quality = 'high' } = {}) {
    this.canvas = canvas;
    this.quality = quality;
    this.preset = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.preset.antialias,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = this.preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = this.quality === 'high';
    this.renderer.setClearColor(0xcdeaf8, 1);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xcdeaf8, 118, 330);

    this.camera = new THREE.PerspectiveCamera(56, 1, 0.15, 3200);
    this.camera.position.set(0, 14, 34);

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.pixelRatio = 1;
    this.post = new PostFX(this.renderer, this.scene, this.camera, { quality });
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
    if (!QUALITY_PRESETS[quality]) return;
    this.quality = quality;
    this.preset = QUALITY_PRESETS[quality];
    this.renderer.shadowMap.autoUpdate = quality === 'high';
    this.post?.setQuality(quality);
    this._applyPixelRatio();
  }

  _applyPixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    // Reduce resolution automatically when frame rate is poor on large screens.
    const cap = this.preset.pixelRatioCap * (this._dynamicScale || 1);
    this.pixelRatio = Math.max(0.65, Math.min(dpr, cap));
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    this.post?.setSize(this.width, this.height, this.pixelRatio);
  }

  /** Dynamically lower the render resolution if the device is struggling. */
  setDynamicScale(scale) {
    const next = Math.max(0.6, Math.min(1, scale));
    if (Math.abs(next - (this._dynamicScale || 1)) < 0.08) return;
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
    if (this.post) this.post.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    this._resizeObserver?.disconnect();
    this.post?.dispose();
    this.renderer.dispose();
  }
}
