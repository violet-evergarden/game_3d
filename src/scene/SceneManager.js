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
    // pixelRatio is the canvas backing-store ratio (tier-capped DPR); renderPixelRatio
    // is the ratio of the post-processing render targets (canvas ratio × dynamicScale).
    this.pixelRatio = 1;
    this.renderPixelRatio = 1;
    this._appliedPR = 0;
    this._appliedRenderPR = 0;
    this._appliedW = 0;
    this._appliedH = 0;
    this._frameIndex = 0;
    this._shadowDirty = true;
    this.warmed = false;
    this.frameInfo = { calls: 0, triangles: 0, points: 0, lines: 0 };
    // Hand the real initial size/ratio to PostFX so the first build already allocates
    // full-size bloom/AA targets (no tiny placeholder targets before the first resize).
    this.post = new PostFX(this.renderer, this.scene, this.camera, {
      quality: this.quality,
      width: this.width,
      height: this.height,
      pixelRatio: this._computeRenderRatio(),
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
    // created directly at the new resolution (PostFX._build reads _w/_h/_pr; setSize
    // updates _pr even when the current tier has no composer).
    this._applyPixelRatio(true);
    this.post?.setQuality(quality);
    if (this.post) {
      if (this.post.composer) {
        // A chain rebuilt from direct-render values (low → medium/high/ultra) picks up
        // the current dynamic render ratio here; no-op when nothing changed.
        this._applyPixelRatio();
      } else {
        // Direct render (low tier or failed chain): the dynamic multiplier is ignored
        // and the canvas stays at base, so keep the reported render ratio in sync.
        const basePR = this._computeBaseRatio();
        this._appliedRenderPR = basePR;
        this.renderPixelRatio = basePR;
        this.post.setSize(this.width, this.height, basePR);
      }
    }
    return true;
  }

  /** Canvas backing-store ratio: device DPR capped by the quality tier (1/100 steps). */
  _computeBaseRatio() {
    const dpr = window.devicePixelRatio || 1;
    const base = Math.min(dpr, this.preset.pixelRatioCap);
    // Quantise (1/100 steps) so fractional DPRs don't cause aimless sub-pixel resizes.
    return Math.max(0.5, Math.round(base * 100) / 100);
  }

  /**
   * Dynamic-resolution multiplier applied to the post-processing render targets:
   * base ratio × _dynamicScale, quantised to 1/100 with an absolute 0.6 floor.
   */
  _computeRenderRatio() {
    const base = this._computeBaseRatio();
    const pr = base * (this._dynamicScale || 1);
    return Math.max(0.6, Math.min(base, Math.round(pr * 100) / 100));
  }

  _applyPixelRatio(force = false) {
    const basePR = this._computeBaseRatio();
    const hasComposer = !!this.post?.composer;
    // Adaptive resolution only resizes the composer render targets (~0.2 ms). Without
    // a composer (low tier or PostFX failure) the scene renders straight to the canvas,
    // so the dynamic multiplier is ignored there (resizing the canvas backing store
    // stalls 36–510 ms) and the effective render ratio stays at base.
    const renderPR = hasComposer ? this._computeRenderRatio() : basePR;
    const sizeChanged = this.width !== this._appliedW || this.height !== this._appliedH;
    const baseChanged = force || basePR !== this._appliedPR || sizeChanged;
    if (baseChanged) {
      this._appliedPR = basePR;
      this._appliedW = this.width;
      this._appliedH = this.height;
      this.pixelRatio = basePR;
      this.renderer.setPixelRatio(basePR);
      this.renderer.setSize(this.width, this.height, false);
    }
    if (baseChanged || renderPR !== this._appliedRenderPR) {
      this._appliedRenderPR = renderPR;
      this.renderPixelRatio = renderPR;
      this.post?.setSize(this.width, this.height, renderPR);
    }
  }

  /** Dynamically lower the render resolution if the device is struggling. */
  setDynamicScale(scale) {
    const s = Number.isFinite(scale) ? scale : 1;
    // Clamp 0.6..1 and snap to 1/50 steps: avoids micro-resizes / thrash between
    // nearly identical scale requests while keeping the existing 0.6 floor.
    const next = Math.max(0.6, Math.min(1, Math.round(s * 50) / 50));
    if (Math.abs(next - (this._dynamicScale || 1)) < 0.02) return;
    this._dynamicScale = next;
    // Low tier / failed PostFX has no composer: only record the scale for telemetry
    // and future quality switches. Never resize the canvas here (36–510 ms stall);
    // renderPixelRatio stays equal to the canvas base ratio.
    if (!this.post?.composer) return;
    // medium/high/ultra: canvas base ratio is unchanged, so _applyPixelRatio() leaves
    // renderer.setPixelRatio/setSize untouched and only resizes the composer targets.
    this._applyPixelRatio();
  }

  resize() {
    const w = Math.max(1, Math.round(window.innerWidth || 1));
    const h = Math.max(1, Math.round(window.innerHeight || 1));
    const basePR = this._computeBaseRatio();
    const renderPR = this.post?.composer ? this._computeRenderRatio() : basePR;
    // Skip redundant work (ResizeObserver + resize events often fire together, and
    // DPR-only changes keep w/h identical).
    if (
      w === this.width && h === this.height &&
      basePR === this._appliedPR && renderPR === this._appliedRenderPR &&
      w === this._appliedW && h === this._appliedH
    ) return;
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

  /**
   * One-time boot warm-up: upload all scene textures, compile every material variant
   * and render one 32×32 off-screen frame from above the city with shadows disabled.
   * This pulls the lazy first-turn GPU work (geometry/texture uploads, shader
   * compiles) into the loading phase instead of hitching on the first camera turn.
   * `extraGroups` (e.g. car prototype groups) are cloned into a temporary group so
   * their shared geometry/materials/textures are warmed without re-parenting them.
   * Never throws; failures only log a warning. Does not run post-processing.
   */
  warmup(extraGroups = []) {
    const restoreFrustum = [];
    const restoreVisible = [];
    let tempGroup = null;
    let rt = null;
    let prevTarget = null;
    let targetSaved = false;
    let cameraSaved = false;
    let shadowSaved = false;
    let savedShadowAuto = false;
    let savedShadowNeeds = false;
    const savedPos = new THREE.Vector3();
    const savedQuat = new THREE.Quaternion();
    const isDrawable = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite;
    try {
      // 1) Un-hide + disable culling for everything currently in the scene so hidden
      // markers, collectible rings, traffic-light lenses etc. compile and upload too.
      this.scene.traverse((obj) => {
        if (obj.visible === false) {
          restoreVisible.push(obj);
          obj.visible = true;
        }
        if (obj.frustumCulled === true && isDrawable(obj)) {
          restoreFrustum.push(obj);
          obj.frustumCulled = false;
        }
      });

      // 2) Clone extra groups (car prototypes) into a throwaway group. Clones share
      // geometry/material/texture with the prototypes; originals stay untouched.
      if (Array.isArray(extraGroups) && extraGroups.length > 0) {
        const group = new THREE.Group();
        group.name = '__warmup_extra__';
        for (const src of extraGroups) {
          if (!src || typeof src.clone !== 'function') continue;
          const clone = src.clone(true);
          clone.traverse((obj) => {
            if (obj.visible === false) obj.visible = true;
            if (obj.frustumCulled === true && isDrawable(obj)) obj.frustumCulled = false;
          });
          group.add(clone);
        }
        if (group.children.length > 0) {
          tempGroup = group;
          this.scene.add(tempGroup);
        }
      }

      // 3) Upload every material texture (own enumerable props + shader uniforms)
      // before compiling so compile/render hit resident GPU textures.
      const textures = new Set();
      const collectMaterial = (mat) => {
        if (!mat) return;
        for (const key of Object.keys(mat)) {
          const val = mat[key];
          if (val && val.isTexture) textures.add(val);
        }
        const uniforms = mat.uniforms;
        if (uniforms) {
          for (const key of Object.keys(uniforms)) {
            const u = uniforms[key];
            const val = u && u.value;
            if (val && val.isTexture) {
              textures.add(val);
            } else if (Array.isArray(val)) {
              for (const item of val) if (item && item.isTexture) textures.add(item);
            }
          }
        }
      };
      const seenMats = new Set();
      this.scene.traverse((obj) => {
        const mat = obj.material;
        if (!mat) return;
        if (Array.isArray(mat)) {
          for (const m of mat) {
            if (m && !seenMats.has(m)) {
              seenMats.add(m);
              collectMaterial(m);
            }
          }
        } else if (!seenMats.has(mat)) {
          seenMats.add(mat);
          collectMaterial(mat);
        }
      });
      for (const tex of textures) {
        try { this.renderer.initTexture(tex); } catch { /* best-effort per texture */ }
      }

      // 4) Compile every shader variant against the live scene lighting.
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch (err) {
        console.warn('[SceneManager] warmup compile failed:', err);
      }

      // 5) Render one off-screen frame (32×32, shadows off, camera overhead) to force
      // GPU upload of geometry / texture mips and remaining pipeline state once.
      const shadowMap = this.renderer.shadowMap;
      prevTarget = this.renderer.getRenderTarget();
      targetSaved = true;
      savedPos.copy(this.camera.position);
      savedQuat.copy(this.camera.quaternion);
      cameraSaved = true;
      savedShadowAuto = shadowMap.autoUpdate;
      savedShadowNeeds = shadowMap.needsUpdate;
      shadowSaved = true;
      rt = new THREE.WebGLRenderTarget(32, 32, { depthBuffer: true });
      this.camera.position.set(0, 120, 0);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld();
      shadowMap.autoUpdate = false;
      shadowMap.needsUpdate = false;
      this.renderer.setRenderTarget(rt);
      this.renderer.render(this.scene, this.camera);
      this.renderer.setRenderTarget(prevTarget ?? null);
      targetSaved = false;
    } catch (err) {
      console.warn('[SceneManager] warmup failed:', err);
    } finally {
      try {
        if (targetSaved) this.renderer.setRenderTarget(prevTarget ?? null);
        if (rt) {
          rt.dispose();
          rt = null;
        }
        if (cameraSaved) {
          this.camera.position.copy(savedPos);
          this.camera.quaternion.copy(savedQuat);
          this.camera.updateMatrixWorld();
        }
        if (shadowSaved) {
          this.renderer.shadowMap.autoUpdate = savedShadowAuto;
          this.renderer.shadowMap.needsUpdate = savedShadowNeeds;
        }
        if (tempGroup) {
          this.scene.remove(tempGroup);
          tempGroup = null;
        }
        for (const obj of restoreFrustum) obj.frustumCulled = true;
        for (const obj of restoreVisible) obj.visible = false;
        restoreFrustum.length = 0;
        restoreVisible.length = 0;
        this._shadowDirty = true;
        this.renderer.info.reset();
      } catch (err) {
        console.warn('[SceneManager] warmup cleanup failed:', err);
      }
    }
    this.warmed = true;
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    this._resizeObserver?.disconnect();
    this.post?.dispose();
    this.renderer.dispose();
  }
}
