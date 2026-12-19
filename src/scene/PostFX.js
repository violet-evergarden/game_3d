import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

const _tint = new THREE.Vector3(1, 1, 1);
const _lift = new THREE.Vector3(0, 0, 0);

/**
 * Colour-grade pass (runs after OutputPass, in display space):
 * gentle filmic contrast, saturation lift, cool-shadow / warm-highlight tint
 * and a soft vignette. Values are driven by SkySystem.grade every frame.
 */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.06 },
    uSaturation: { value: 1.08 },
    uVignette: { value: 0.22 },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform vec3 uTint;
    uniform vec3 uLift;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      // saturation around perceptual luma
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      // contrast around mid-grey in display space
      col = (col - 0.5) * uContrast + 0.5;
      // split-tone tint + lift
      col *= uTint;
      col += uLift;
      // soft radial vignette
      vec2 q = vUv - 0.5;
      float v = smoothstep(0.32, 0.82, length(q) * 1.25);
      col *= 1.0 - v * uVignette;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), tex.a);
    }
  `,
};

/**
 * Post-processing profiles by quality tier:
 *   low    → direct render (no extra passes)
 *   medium → Render + Output + FXAA
 *   high   → Render + Bloom + Output + Grade + FXAA
 *   ultra  → Render + Bloom (2× buffer) + Output + Grade + SMAA
 * Any failure falls back gracefully (bloom/AA dropped, then direct render).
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
    this.smaa = null;
    this.grade = null;
    this._w = 1;
    this._h = 1;
    this._pr = 1;
    this.failed = false;
    this.bloomStrength = 0.26;
    this._bloomBase = 0.26;
    this._mood = { night: 0, storm: 0, cloudy: 0 };
    this._build();
  }

  _profile() {
    switch (this.quality) {
      case 'ultra': return { bloom: true, bloomScale: 2.0, fxaa: false, smaa: true, grade: true };
      case 'high': return { bloom: true, bloomScale: 1.0, fxaa: true, smaa: false, grade: true };
      case 'medium': return { bloom: false, bloomScale: 1.0, fxaa: true, smaa: false, grade: false };
      default: return null;
    }
  }

  _build() {
    this._dispose();
    if (this.failed) return;
    const profile = this._profile();
    if (!profile) return;
    try {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      if (profile.bloom) {
        const bw = Math.max(2, Math.round(this._w * this._pr * profile.bloomScale * 0.5));
        const bh = Math.max(2, Math.round(this._h * this._pr * profile.bloomScale * 0.5));
        const bloom = new UnrealBloomPass(new THREE.Vector2(bw, bh), this.bloomStrength, 0.5, 1.32);
        composer.addPass(bloom);
        this.bloom = bloom;
        this._bloomBase = this.bloomStrength;
      }
      composer.addPass(new OutputPass());
      if (profile.grade) {
        const grade = new ShaderPass(GradeShader);
        composer.addPass(grade);
        this.grade = grade;
      }
      if (profile.smaa) {
        try {
          const smaa = new SMAAPass();
          composer.addPass(smaa);
          this.smaa = smaa;
        } catch (err) {
          console.warn('[PostFX] SMAA unavailable, using FXAA:', err);
          const fxaa = new FXAAPass();
          composer.addPass(fxaa);
          this.fxaa = fxaa;
        }
      } else if (profile.fxaa) {
        const fxaa = new FXAAPass();
        composer.addPass(fxaa);
        this.fxaa = fxaa;
      }
      this.composer = composer;
      this.setSize(this._w, this._h, this._pr);
    } catch (err) {
      console.warn('[PostFX] disabled:', err);
      // graceful fallback: try plain FXAA, otherwise direct render
      this.composer = null;
      this.bloom = null;
      this.grade = null;
      this.smaa = null;
      if (this.quality !== 'low') {
        try {
          const composer = new EffectComposer(this.renderer);
          composer.addPass(new RenderPass(this.scene, this.camera));
          composer.addPass(new OutputPass());
          const fxaa = new FXAAPass();
          composer.addPass(fxaa);
          this.fxaa = fxaa;
          this.composer = composer;
          this.setSize(this._w, this._h, this._pr);
          return;
        } catch { /* fall through to direct render */ }
      }
      this.fxaa = null;
      this.failed = true;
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
    this.smaa = null;
    this.grade = null;
  }

  setQuality(q) {
    if (q === this.quality) return;
    this.quality = q;
    this.failed = false;
    this._build();
  }

  setBloom(strength) {
    this.bloomStrength = strength;
    if (this.bloom) this.bloom.strength = strength;
  }

  /**
   * Mood-driven grading: SkySystem produces { contrast, saturation, vignette, tint:[r,g,b], lift:[r,g,b] }
   * and the current night factor. Keeps day punchy, cloudy soft, rain muted & night cool.
   */
  setMood(grade, night = 0) {
    this._mood.night = night;
    if (this.grade) {
      const u = this.grade.uniforms;
      if (grade) {
        u.uContrast.value += (grade.contrast - u.uContrast.value) * 0.08;
        u.uSaturation.value += (grade.saturation - u.uSaturation.value) * 0.08;
        u.uVignette.value += (grade.vignette - u.uVignette.value) * 0.08;
        if (grade.tint) u.uTint.value.lerp(_tint.set(grade.tint[0], grade.tint[1], grade.tint[2]), 0.08);
        if (grade.lift) u.uLift.value.lerp(_lift.set(grade.lift[0], grade.lift[1], grade.lift[2]), 0.08);
      } else {
        u.uContrast.value += (1.06 - u.uContrast.value) * 0.08;
        u.uSaturation.value += (1.08 - u.uSaturation.value) * 0.08;
        u.uVignette.value += (0.22 - u.uVignette.value) * 0.08;
        u.uTint.value.lerp(_tint.set(1, 1, 1), 0.08);
        u.uLift.value.lerp(_lift.set(0, 0, 0), 0.08);
      }
    }
    if (this.bloom) {
      // Lights pop more at night; storms dim the glow slightly
      this.bloom.strength = this._bloomBase * (0.72 + 0.5 * Math.max(0, Math.min(1, night)));
    }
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
