import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';

/**
 * Lightweight post-processing stack: bloom for neon / tail lights / sun glints
 * plus FXAA. Controlled by the quality setting:
 *   high   → Render + Bloom + Output + FXAA
 *   medium → Render + Output + FXAA
 *   low    → direct render (no extra passes)
 */
export class PostFX {
  constructor(renderer, scene, camera, { quality = 'high' } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.composer = null;
    this.bloom = null;
    this.fxaa = null;
    this._w = 1;
    this._h = 1;
    this._pr = 1;
    this.failed = false;
    this.bloomStrength = 0.3;
    this._build();
  }

  _build() {
    this._dispose();
    if (this.quality === 'low' || this.failed) return;
    try {
      const composer = new EffectComposer(this.renderer);
      const renderPass = new RenderPass(this.scene, this.camera);
      composer.addPass(renderPass);
      if (this.quality === 'high') {
        const size = new THREE.Vector2(this._w, this._h);
        const bloom = new UnrealBloomPass(size, this.bloomStrength, 0.5, 1.32);
        composer.addPass(bloom);
        this.bloom = bloom;
      }
      const output = new OutputPass();
      composer.addPass(output);
      const fxaa = new FXAAPass();
      composer.addPass(fxaa);
      this.fxaa = fxaa;
      this.composer = composer;
      this.setSize(this._w, this._h, this._pr);
    } catch (err) {
      console.warn('[PostFX] disabled:', err);
      this.failed = true;
      this.composer = null;
    }
  }

  _dispose() {
    if (this.composer) {
      for (const p of this.composer.passes) p.dispose?.();
      this.composer.dispose?.();
    }
    this.composer = null;
    this.bloom = null;
    this.fxaa = null;
  }

  setQuality(q) {
    if (q === this.quality) return;
    this.quality = q;
    this._build();
  }

  setBloom(strength) {
    this.bloomStrength = strength;
    if (this.bloom) this.bloom.strength = strength;
  }

  setSize(w, h, pixelRatio = 1) {
    this._w = Math.max(1, w);
    this._h = Math.max(1, h);
    this._pr = Math.max(0.5, pixelRatio || 1);
    if (this.composer) {
      this.composer.setPixelRatio(this._pr);
      this.composer.setSize(this._w, this._h);
    }
  }

  render(dt = 0.016) {
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this._dispose();
  }
}
