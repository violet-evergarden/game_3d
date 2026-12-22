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

// Shared bloom tuning for the HDR bloom tiers (high = half-res base, ultra = full-res base).
// Threshold sits just above sunlit diffuse whites so only emissive lamps/neon, sun glints
// and hot speculars bloom — keeps daylight crisp instead of hazy.
const BLOOM_RADIUS = 0.52;
const BLOOM_THRESHOLD = 1.36;

// Grade defaults (used before SkySystem sends its first mood and when grade === null).
const GRADE_DEFAULTS = { contrast: 1.06, saturation: 1.08, vignette: 0.22, tint: [1, 1, 1], lift: [0, 0, 0] };

/**
 * Colour-grade pass (runs after OutputPass, in display space):
 * gentle filmic contrast, saturation lift, cool-shadow / warm-highlight tint
 * and a soft vignette. Values are driven by SkySystem.grade every frame.
 */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: GRADE_DEFAULTS.contrast },
    uSaturation: { value: GRADE_DEFAULTS.saturation },
    uVignette: { value: GRADE_DEFAULTS.vignette },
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
 * Combined FXAA + colour grade (single fullscreen pass, display space).
 * Runs the r187 FXAAShader algorithm on the OutputPass result, then applies the
 * exact same grade formula as GradeShader to the anti-aliased sample — so high
 * drops from 5 passes (Grade + FXAA) to 4, and medium gets the same mood/weather
 * grading for free on its existing FXAA pass. `uGradeMix` scales the grade from
 * identity (0) to full strength (1) so medium can stay lighter than high.
 */
const CombinedShader = {
  name: 'CombinedAAGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    resolution: { value: new THREE.Vector2(1 / 1024, 1 / 512) },
    uContrast: { value: GRADE_DEFAULTS.contrast },
    uSaturation: { value: GRADE_DEFAULTS.saturation },
    uVignette: { value: GRADE_DEFAULTS.vignette },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGradeMix: { value: 1.0 },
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
    uniform vec2 resolution;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform vec3 uTint;
    uniform vec3 uLift;
    uniform float uGradeMix;
    varying vec2 vUv;

    // ---- FXAA (NVIDIA algorithm, same implementation as three's FXAAShader) ----
    #define EDGE_STEP_COUNT 6
    #define EDGE_GUESS 8.0
    #define EDGE_STEPS 1.0, 1.5, 2.0, 2.0, 2.0, 4.0
    const float edgeSteps[EDGE_STEP_COUNT] = float[EDGE_STEP_COUNT]( EDGE_STEPS );

    float _ContrastThreshold = 0.0312;
    float _RelativeThreshold = 0.063;
    float _SubpixelBlending = 1.0;

    vec4 Sample( sampler2D tex2D, vec2 uv ) {
      return texture( tex2D, uv );
    }

    float SampleLuminance( sampler2D tex2D, vec2 uv ) {
      return dot( Sample( tex2D, uv ).rgb, vec3( 0.3, 0.59, 0.11 ) );
    }

    float SampleLuminance( sampler2D tex2D, vec2 texSize, vec2 uv, float uOffset, float vOffset ) {
      uv += texSize * vec2( uOffset, vOffset );
      return SampleLuminance( tex2D, uv );
    }

    struct LuminanceData {
      float m, n, e, s, w;
      float ne, nw, se, sw;
      float highest, lowest, contrast;
    };

    LuminanceData SampleLuminanceNeighborhood( sampler2D tex2D, vec2 texSize, vec2 uv ) {
      LuminanceData l;
      l.m = SampleLuminance( tex2D, uv );
      l.n = SampleLuminance( tex2D, texSize, uv,  0.0,  1.0 );
      l.e = SampleLuminance( tex2D, texSize, uv,  1.0,  0.0 );
      l.s = SampleLuminance( tex2D, texSize, uv,  0.0, -1.0 );
      l.w = SampleLuminance( tex2D, texSize, uv, -1.0,  0.0 );

      l.ne = SampleLuminance( tex2D, texSize, uv,  1.0,  1.0 );
      l.nw = SampleLuminance( tex2D, texSize, uv, -1.0,  1.0 );
      l.se = SampleLuminance( tex2D, texSize, uv,  1.0, -1.0 );
      l.sw = SampleLuminance( tex2D, texSize, uv, -1.0, -1.0 );

      l.highest = max( max( max( max( l.n, l.e ), l.s ), l.w ), l.m );
      l.lowest = min( min( min( min( l.n, l.e ), l.s ), l.w ), l.m );
      l.contrast = l.highest - l.lowest;
      return l;
    }

    bool ShouldSkipPixel( LuminanceData l ) {
      float threshold = max( _ContrastThreshold, _RelativeThreshold * l.highest );
      return l.contrast < threshold;
    }

    float DeterminePixelBlendFactor( LuminanceData l ) {
      float f = 2.0 * ( l.n + l.e + l.s + l.w );
      f += l.ne + l.nw + l.se + l.sw;
      f *= 1.0 / 12.0;
      f = abs( f - l.m );
      f = clamp( f / l.contrast, 0.0, 1.0 );

      float blendFactor = smoothstep( 0.0, 1.0, f );
      return blendFactor * blendFactor * _SubpixelBlending;
    }

    struct EdgeData {
      bool isHorizontal;
      float pixelStep;
      float oppositeLuminance, gradient;
    };

    EdgeData DetermineEdge( vec2 texSize, LuminanceData l ) {
      EdgeData e;
      float horizontal =
        abs( l.n + l.s - 2.0 * l.m ) * 2.0 +
        abs( l.ne + l.se - 2.0 * l.e ) +
        abs( l.nw + l.sw - 2.0 * l.w );
      float vertical =
        abs( l.e + l.w - 2.0 * l.m ) * 2.0 +
        abs( l.ne + l.nw - 2.0 * l.n ) +
        abs( l.se + l.sw - 2.0 * l.s );
      e.isHorizontal = horizontal >= vertical;

      float pLuminance = e.isHorizontal ? l.n : l.e;
      float nLuminance = e.isHorizontal ? l.s : l.w;
      float pGradient = abs( pLuminance - l.m );
      float nGradient = abs( nLuminance - l.m );

      e.pixelStep = e.isHorizontal ? texSize.y : texSize.x;

      if ( pGradient < nGradient ) {

        e.pixelStep = - e.pixelStep;
        e.oppositeLuminance = nLuminance;
        e.gradient = nGradient;

      } else {

        e.oppositeLuminance = pLuminance;
        e.gradient = pGradient;

      }

      return e;
    }

    float DetermineEdgeBlendFactor( sampler2D tex2D, vec2 texSize, LuminanceData l, EdgeData e, vec2 uv ) {
      vec2 uvEdge = uv;
      vec2 edgeStep;
      if ( e.isHorizontal ) {

        uvEdge.y += e.pixelStep * 0.5;
        edgeStep = vec2( texSize.x, 0.0 );

      } else {

        uvEdge.x += e.pixelStep * 0.5;
        edgeStep = vec2( 0.0, texSize.y );

      }

      float edgeLuminance = ( l.m + e.oppositeLuminance ) * 0.5;
      float gradientThreshold = e.gradient * 0.25;

      vec2 puv = uvEdge + edgeStep * edgeSteps[ 0 ];
      float pLuminanceDelta = SampleLuminance( tex2D, puv ) - edgeLuminance;
      bool pAtEnd = abs( pLuminanceDelta ) >= gradientThreshold;

      for ( int i = 1; i < EDGE_STEP_COUNT && ! pAtEnd; i ++ ) {

        puv += edgeStep * edgeSteps[ i ];
        pLuminanceDelta = SampleLuminance( tex2D, puv ) - edgeLuminance;
        pAtEnd = abs( pLuminanceDelta ) >= gradientThreshold;

      }

      if ( ! pAtEnd ) {

        puv += edgeStep * EDGE_GUESS;

      }

      vec2 nuv = uvEdge - edgeStep * edgeSteps[ 0 ];
      float nLuminanceDelta = SampleLuminance( tex2D, nuv ) - edgeLuminance;
      bool nAtEnd = abs( nLuminanceDelta ) >= gradientThreshold;

      for ( int i = 1; i < EDGE_STEP_COUNT && ! nAtEnd; i ++ ) {

        nuv -= edgeStep * edgeSteps[ i ];
        nLuminanceDelta = SampleLuminance( tex2D, nuv ) - edgeLuminance;
        nAtEnd = abs( nLuminanceDelta ) >= gradientThreshold;

      }

      if ( ! nAtEnd ) {

        nuv -= edgeStep * EDGE_GUESS;

      }

      float pDistance, nDistance;
      if ( e.isHorizontal ) {

        pDistance = puv.x - uv.x;
        nDistance = uv.x - nuv.x;

      } else {

        pDistance = puv.y - uv.y;
        nDistance = uv.y - nuv.y;

      }

      float shortestDistance;
      bool deltaSign;
      if ( pDistance <= nDistance ) {

        shortestDistance = pDistance;
        deltaSign = pLuminanceDelta >= 0.0;

      } else {

        shortestDistance = nDistance;
        deltaSign = nLuminanceDelta >= 0.0;

      }

      if ( deltaSign == ( l.m - edgeLuminance >= 0.0 ) ) {

        return 0.0;

      }

      return 0.5 - shortestDistance / ( pDistance + nDistance );
    }

    vec4 ApplyFXAA( sampler2D tex2D, vec2 texSize, vec2 uv ) {
      LuminanceData luminance = SampleLuminanceNeighborhood( tex2D, texSize, uv );
      if ( ShouldSkipPixel( luminance ) ) {

        return Sample( tex2D, uv );

      }

      float pixelBlend = DeterminePixelBlendFactor( luminance );
      EdgeData edge = DetermineEdge( texSize, luminance );
      float edgeBlend = DetermineEdgeBlendFactor( tex2D, texSize, luminance, edge, uv );
      float finalBlend = max( pixelBlend, edgeBlend );

      if ( edge.isHorizontal ) {

        uv.y += edge.pixelStep * finalBlend;

      } else {

        uv.x += edge.pixelStep * finalBlend;

      }

      return Sample( tex2D, uv );
    }

    // ---- colour grade (identical formula to GradeShader, scaled by uGradeMix) ----
    vec3 ApplyGrade( vec3 col, vec2 uv ) {
      float contrast = mix( 1.0, uContrast, uGradeMix );
      float saturation = mix( 1.0, uSaturation, uGradeMix );
      // saturation around perceptual luma
      float luma = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
      col = mix( vec3( luma ), col, saturation );
      // contrast around mid-grey in display space
      col = ( col - 0.5 ) * contrast + 0.5;
      // split-tone tint + lift
      col *= mix( vec3( 1.0 ), uTint, uGradeMix );
      col += uLift * uGradeMix;
      // soft radial vignette
      vec2 q = uv - 0.5;
      float v = smoothstep( 0.32, 0.82, length( q ) * 1.25 );
      col *= 1.0 - v * uVignette * uGradeMix;
      return col;
    }

    void main() {
      vec4 tex = ApplyFXAA( tDiffuse, resolution.xy, vUv );
      vec3 col = ApplyGrade( tex.rgb, vUv );
      // 1-LSB interleaved-gradient-noise dither: hides 8-bit banding in sky/vignette gradients
      float dither = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5;
      col += dither * ( 1.0 / 255.0 );
      gl_FragColor = vec4( clamp( col, 0.0, 1.0 ), tex.a );
    }
  `,
};

/** ShaderPass that keeps the FXAA `resolution` uniform in physical pixels on every resize. */
class CombinedAAGradePass extends ShaderPass {
  constructor(gradeMix = 1) {
    super(CombinedShader);
    if (this.uniforms.uGradeMix) this.uniforms.uGradeMix.value = gradeMix;
  }

  setSize(width, height) {
    this.uniforms.resolution.value.set(1 / Math.max(1, width), 1 / Math.max(1, height));
  }
}

/**
 * Post-processing profiles by quality tier:
 *   low    → direct render (no extra passes)
 *   medium → Render + Output + Combined (FXAA + light grade, uGradeMix 0.75)
 *   high   → Render + Bloom (half-res base) + Output + Combined (FXAA + full grade)
 *   ultra  → Render + Bloom (full-res base) + Output + Grade + SMAA
 * Any failure falls back gracefully (bloom/AA dropped, then direct render).
 */
export class PostFX {
  constructor(renderer, scene, camera, { quality = 'high', width, height, pixelRatio } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.composer = null;
    this.bloom = null;
    this.fxaa = null;
    this.smaa = null;
    this.grade = null;
    // Resolve an initial size up front so the very first build allocates the right
    // render targets (previously _w/_h stayed at 1 → tiny bloom mips until resize()).
    const rSize = typeof renderer.getSize === 'function' ? renderer.getSize(new THREE.Vector2()) : null;
    this._w = Math.max(1, Math.round(width || (rSize && rSize.x) || 1));
    this._h = Math.max(1, Math.round(height || (rSize && rSize.y) || 1));
    this._pr = Math.max(0.5, pixelRatio || (typeof renderer.getPixelRatio === 'function' ? renderer.getPixelRatio() : 1) || 1);
    this._sizeKey = '';
    this.failed = false;
    this.bloomStrength = 0.26;
    this._bloomBase = 0.26;
    this._mood = { night: 0, storm: 0, cloudy: 0 };
    this._moodGrade = null;
    this._moodApplied = false;
    this._build();
  }

  _profile() {
    switch (this.quality) {
      case 'ultra': return { bloom: true, bloomScale: 2.0, fxaa: false, smaa: true, grade: true, combined: false };
      case 'high': return { bloom: true, bloomScale: 1.0, fxaa: true, smaa: false, grade: true, gradeMix: 1.0, combined: true };
      case 'medium': return { bloom: false, bloomScale: 1.0, fxaa: true, smaa: false, grade: true, gradeMix: 0.75, combined: true };
      default: return null;
    }
  }

  /** Base (mip 0) bloom buffer size for the current profile: high = ½ res, ultra = full res. */
  _bloomBaseSize(scale) {
    const w = Math.max(2, Math.round(this._w * this._pr * scale));
    const h = Math.max(2, Math.round(this._h * this._pr * scale));
    return [Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))];
  }

  /**
   * UnrealBloomPass.setSize() always starts its mip chain at half of the size it is
   * given, which silently cancelled the per-tier `bloomScale` (composer passes the
   * full render size). Scale the argument instead so ultra really gets its 2× base.
   */
  _applyBloomScale(bloom, scale) {
    const s = scale > 0 ? scale : 1;
    bloom._bloomScale = s;
    const baseSetSize = bloom.setSize.bind(bloom);
    bloom.setSize = (w, h) => {
      baseSetSize(Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s)));
      const rt = bloom.renderTargetBright;
      bloom.resolution.set(rt.width, rt.height);
    };
    const rt = bloom.renderTargetBright;
    bloom.resolution.set(rt.width, rt.height);
  }

  _build() {
    this._dispose();
    if (this.failed) return;
    const profile = this._profile();
    if (!profile) return;
    try {
      const composer = new EffectComposer(this.renderer);
      // Size the composer before adding passes so every pass (and the read/write
      // buffers) is created at the final resolution — no placeholder 300×150 / 2×2
      // targets, and no resize churn right after a quality switch.
      composer._width = this._w;
      composer._height = this._h;
      composer._pixelRatio = this._pr;
      composer.setSize(this._w, this._h);
      composer.addPass(new RenderPass(this.scene, this.camera));
      if (profile.bloom) {
        const [mipW, mipH] = this._bloomBaseSize(profile.bloomScale);
        // constructor halves its `resolution` argument → pass 2× the wanted base mip
        const bloom = new UnrealBloomPass(
          new THREE.Vector2(mipW * 2, mipH * 2),
          this.bloomStrength, BLOOM_RADIUS, BLOOM_THRESHOLD,
        );
        this._applyBloomScale(bloom, profile.bloomScale);
        composer.addPass(bloom);
        this.bloom = bloom;
        this._bloomBase = this.bloomStrength;
      }
      composer.addPass(new OutputPass());
      if (profile.combined) {
        const aaGrade = new CombinedAAGradePass(profile.gradeMix ?? 1);
        composer.addPass(aaGrade);
        // Compatibility: `grade` drives setMood(); `fxaa` flags that AA is active.
        this.grade = aaGrade;
        if (profile.fxaa) this.fxaa = aaGrade;
      } else {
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
      }
      this.composer = composer;
      this._sizeKey = `${this._w}x${this._h}@${this._pr}`;
      // Restore the latest mood immediately so a quality switch doesn't flash defaults.
      if (this._moodApplied) {
        this._updateGrade(1);
        this._updateBloom();
      }
    } catch (err) {
      console.warn('[PostFX] disabled:', err);
      // graceful fallback: try plain FXAA, otherwise direct render
      this.composer = null;
      this.bloom = null;
      this.grade = null;
      this.smaa = null;
      this.fxaa = null;
      this._sizeKey = '';
      if (this.quality !== 'low') {
        try {
          const composer = new EffectComposer(this.renderer);
          composer._width = this._w;
          composer._height = this._h;
          composer._pixelRatio = this._pr;
          composer.setSize(this._w, this._h);
          composer.addPass(new RenderPass(this.scene, this.camera));
          composer.addPass(new OutputPass());
          const fxaa = new FXAAPass();
          composer.addPass(fxaa);
          this.fxaa = fxaa;
          this.composer = composer;
          this._sizeKey = `${this._w}x${this._h}@${this._pr}`;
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
    this._sizeKey = '';
  }

  setQuality(q) {
    if (q === this.quality) return;
    this.quality = q;
    this.failed = false;
    this._build();
  }

  setBloom(strength) {
    this.bloomStrength = strength;
    this._bloomBase = strength;
    if (this._moodApplied) this._updateBloom();
    else if (this.bloom) this.bloom.strength = strength;
  }

  /**
   * Mood-driven grading: SkySystem produces { contrast, saturation, vignette, tint:[r,g,b], lift:[r,g,b] }
   * and the current night factor. Keeps day punchy, cloudy soft, rain muted & night cool.
   */
  setMood(grade, night = 0) {
    this._mood.night = night;
    this._moodGrade = grade || null;
    this._moodApplied = true;
    this._updateGrade(0.08);
    this._updateBloom();
  }

  _updateGrade(k) {
    const pass = this.grade;
    if (!pass) return;
    const u = pass.uniforms;
    const g = this._moodGrade;
    const tContrast = g ? g.contrast : GRADE_DEFAULTS.contrast;
    const tSaturation = g ? g.saturation : GRADE_DEFAULTS.saturation;
    const tVignette = g ? g.vignette : GRADE_DEFAULTS.vignette;
    u.uContrast.value += (tContrast - u.uContrast.value) * k;
    u.uSaturation.value += (tSaturation - u.uSaturation.value) * k;
    u.uVignette.value += (tVignette - u.uVignette.value) * k;
    if (g && g.tint) u.uTint.value.lerp(_tint.set(g.tint[0], g.tint[1], g.tint[2]), k);
    else u.uTint.value.lerp(_tint.set(1, 1, 1), k);
    if (g && g.lift) u.uLift.value.lerp(_lift.set(g.lift[0], g.lift[1], g.lift[2]), k);
    else u.uLift.value.lerp(_lift.set(0, 0, 0), k);
  }

  _updateBloom() {
    if (!this.bloom) return;
    // Lights pop more at night (and the day gets a touch less haze): 0.68× day → 1.26× night
    const night = Math.max(0, Math.min(1, this._mood.night || 0));
    this.bloom.strength = this._bloomBase * (0.68 + 0.58 * night);
  }

  setSize(w, h, pixelRatio = 1) {
    const nw = Math.max(1, Math.round(w || 1));
    const nh = Math.max(1, Math.round(h || 1));
    const npr = Math.max(0.5, pixelRatio || 1);
    if (nw === this._w && nh === this._h && npr === this._pr) return;
    this._w = nw;
    this._h = nh;
    this._pr = npr;
    this._sizeComposer();
  }

  /** Resize render targets/passes once (no pass recreation). */
  _sizeComposer() {
    const c = this.composer;
    if (!c) return;
    const key = `${this._w}x${this._h}@${this._pr}`;
    if (key === this._sizeKey) return;
    this._sizeKey = key;
    // EffectComposer.setPixelRatio() resizes every pass, then setSize() resizes again;
    // set the ratio field and resize once instead.
    c._pixelRatio = this._pr;
    c.setSize(this._w, this._h);
  }

  render(dt = 0.016) {
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this._dispose();
  }
}
