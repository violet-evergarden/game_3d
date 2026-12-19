import * as THREE from 'three';
import { clamp, lerp, mulberry32, TAU } from '../utils/math.js';

/**
 * Environment states. Every weather defines its lighting multiplier, fog
 * range, wind, cloud coverage, palette tint and a post-grade profile:
 *   sunny  → bright key light, crisp shadows, punchy saturated colours
 *   cloudy → soft diffuse light, low contrast, muted palette
 *   rain   → dark wet look, strong fog pull-in, cool desaturated grade
 *   storm  → heavier rain + lightning + darkest grade
 *   fog    → milky close-range fog
 * (Night is layered on top as a time-of-day state: moon, stars, lamps, neon
 *  and windows take over as daylight fades.)
 */
export const WEATHERS = {
  sunny: {
    label: '晴天', icon: '☀', cloud: 0.2, rain: 0, storm: 0, fogNear: 1, fogFar: 1, sunMul: 1.0, dim: 1.0, wind: 0.6, tint: 0xffffff,
    grade: { contrast: 1.08, saturation: 1.12, vignette: 0.2, tint: [1.012, 1.0, 0.982], lift: [0.004, 0.004, 0.002] },
  },
  cloudy: {
    label: '阴天', icon: '☁', cloud: 0.95, rain: 0, storm: 0.1, fogNear: 0.85, fogFar: 0.85, sunMul: 0.3, dim: 0.84, wind: 1.0, tint: 0xb7c6d6,
    grade: { contrast: 0.955, saturation: 0.9, vignette: 0.14, tint: [0.98, 0.998, 1.025], lift: [0.014, 0.017, 0.022] },
  },
  rain: {
    label: '雨天', icon: '🌧', cloud: 1, rain: 1, storm: 0.38, fogNear: 0.64, fogFar: 0.55, sunMul: 0.18, dim: 0.62, wind: 1.5, tint: 0x8fa6bf,
    grade: { contrast: 0.945, saturation: 0.83, vignette: 0.27, tint: [0.945, 0.985, 1.045], lift: [0.006, 0.011, 0.02] },
  },
  storm: {
    label: '雷暴', icon: '⛈', cloud: 1, rain: 1.6, storm: 0.72, fogNear: 0.52, fogFar: 0.44, sunMul: 0.1, dim: 0.47, wind: 2.2, tint: 0x7889a3,
    grade: { contrast: 0.93, saturation: 0.77, vignette: 0.34, tint: [0.915, 0.965, 1.055], lift: [0.004, 0.01, 0.022] },
  },
  fog: {
    label: '雾天', icon: '🌫', cloud: 0.6, rain: 0, storm: 0.12, fogNear: 0.16, fogFar: 0.3, sunMul: 0.34, dim: 0.84, wind: 0.4, tint: 0xd0d9e0,
    grade: { contrast: 0.9, saturation: 0.85, vignette: 0.16, tint: [0.98, 0.995, 1.015], lift: [0.018, 0.021, 0.026] },
  },
};
export const WEATHER_ORDER = ['sunny', 'cloudy', 'rain', 'storm', 'fog'];

// Tuned for the ACES Filmic tone-mapping curve (slightly higher intensities & exposure
// than the old Neutral pipeline so the cartoon palette stays vivid).
const PHASE_KEYS = [
  // hour, skyTop, skyMid, skyHorizon, fog, sunColor, sunI, hemiSky, hemiGround, hemiI, ambI, fillI, rimI, exposure
  { h: 0.0, top: 0x060c22, mid: 0x0e1a3a, hor: 0x1b2c58, fog: 0x121b36, sun: 0x9db7ff, sunI: 0.44, hs: 0x2c4075, hg: 0x1a2238, hi: 0.62, amb: 0.19, fill: 0.16, rim: 0.1, exp: 1.06 },
  { h: 5.0, top: 0x0b1532, mid: 0x1d2d5c, hor: 0x3a4078, fog: 0x1e2648, sun: 0xa7b8ff, sunI: 0.46, hs: 0x34497e, hg: 0x232b46, hi: 0.66, amb: 0.19, fill: 0.18, rim: 0.12, exp: 1.06 },
  { h: 6.4, top: 0x3a5fa8, mid: 0x9a7bb8, hor: 0xffb27a, fog: 0xe8b79a, sun: 0xffb166, sunI: 1.35, hs: 0xb8c6ef, hg: 0x8a7f7a, hi: 0.8, amb: 0.2, fill: 0.26, rim: 0.3, exp: 1.0 },
  { h: 8.5, top: 0x2b8ee4, mid: 0x74c6ff, hor: 0xd8f1ff, fog: 0xc6e6f6, sun: 0xfff0d2, sunI: 2.12, hs: 0xd9f1ff, hg: 0x8fbf74, hi: 0.98, amb: 0.21, fill: 0.42, rim: 0.28, exp: 1.0 },
  { h: 12.5, top: 0x2585df, mid: 0x6cc2fc, hor: 0xddf3ff, fog: 0xc8e9f8, sun: 0xfff6e2, sunI: 2.3, hs: 0xdff4ff, hg: 0x94c47a, hi: 1.03, amb: 0.21, fill: 0.44, rim: 0.26, exp: 1.0 },
  { h: 16.5, top: 0x2b88da, mid: 0x82c6f4, hor: 0xffe9c4, fog: 0xd6e6ea, sun: 0xffe6b0, sunI: 2.1, hs: 0xd0e8ff, hg: 0x8fb878, hi: 0.97, amb: 0.2, fill: 0.4, rim: 0.3, exp: 1.0 },
  { h: 18.4, top: 0x4452a8, mid: 0xe07a8a, hor: 0xffb25e, fog: 0xf0b692, sun: 0xff9a55, sunI: 1.58, hs: 0xc0a0d0, hg: 0x8a6a60, hi: 0.86, amb: 0.21, fill: 0.28, rim: 0.38, exp: 1.02 },
  { h: 19.6, top: 0x1a2456, mid: 0x3d3a7e, hor: 0xb0638a, fog: 0x4a4470, sun: 0xff7a55, sunI: 0.62, hs: 0x5a5d96, hg: 0x3a3348, hi: 0.7, amb: 0.19, fill: 0.2, rim: 0.16, exp: 1.04 },
  { h: 21.0, top: 0x060c22, mid: 0x0e1a3a, hor: 0x1b2c58, fog: 0x121b36, sun: 0x9db7ff, sunI: 0.44, hs: 0x2c4075, hg: 0x1a2238, hi: 0.62, amb: 0.19, fill: 0.16, rim: 0.1, exp: 1.06 },
  { h: 24.0, top: 0x060c22, mid: 0x0e1a3a, hor: 0x1b2c58, fog: 0x121b36, sun: 0x9db7ff, sunI: 0.44, hs: 0x2c4075, hg: 0x1a2238, hi: 0.62, amb: 0.19, fill: 0.16, rim: 0.1, exp: 1.06 },
];
for (const k of PHASE_KEYS) {
  k.topC = new THREE.Color(k.top); k.midC = new THREE.Color(k.mid); k.horC = new THREE.Color(k.hor);
  k.fogC = new THREE.Color(k.fog); k.sunC = new THREE.Color(k.sun);
  k.hsC = new THREE.Color(k.hs); k.hgC = new THREE.Color(k.hg);
}
const _a = new THREE.Color();
const _b = new THREE.Color();
const _c = new THREE.Color();
const _d = new THREE.Color();
const _e = new THREE.Color();
const _tmpC = new THREE.Color();
const _oc1 = new THREE.Color();
const _oc2 = new THREE.Color();
const _ground = new THREE.Color();

/**
 * Day/night cycle + dynamic weather + mood grading.
 *  - 24h clock, default full day ~7 minutes; starts at 09:00 sunny.
 *  - phases: sunrise, day, golden hour, dusk, night with twinkling stars & moon.
 *  - weather: sunny / cloudy / rain / storm / fog; auto-changes every ~55-90s.
 *  - exposes daylight (0..1), night (0..1), wetness (0..1), weather info, grade.
 */
export class SkySystem {
  constructor(scene, lighting, env, { daySeconds = 420, startHour = 9.0 } = {}) {
    this.scene = scene;
    this.lighting = lighting;
    this.env = env;
    this.daySeconds = daySeconds;
    this.hour = startHour;
    this.time = 0;
    this.weather = 'sunny';
    this.prevWeather = 'sunny';
    this.weatherMix = 1;
    this.weatherTimer = 70;
    this.wetness = 0;
    this.lightningT = 5;
    this.flashT = 0;
    this.daylight = 1;
    this.night = 0;
    this.flash = 0;
    this.grade = { contrast: 1.08, saturation: 1.12, vignette: 0.2, tint: [1.012, 1.0, 0.982], lift: [0.004, 0.004, 0.002] };
    this.onThunder = null;
    this._buildCelestial();
    this._apply();
  }

  _buildCelestial() {
    const group = new THREE.Group();
    group.name = 'Celestial';
    this.scene.add(group);

    // ---- twinkling star field (single Points draw call, per-star size/colour/phase) ----
    const rng = mulberry32(31337);
    const N = 1200;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const phase = new Float32Array(N);
    const starCols = [0xffffff, 0xdfeaff, 0xbfd6ff, 0xfff1d6, 0xffe2c4, 0xcfe8ff];
    for (let i = 0; i < N; i++) {
      const u = rng() * 2 - 1;
      const phi = rng() * TAU;
      const y = Math.abs(u) * 0.94 + 0.05;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      pos[i * 3] = Math.cos(phi) * r * 1750;
      pos[i * 3 + 1] = y * 1750;
      pos[i * 3 + 2] = Math.sin(phi) * r * 1750;
      const c = _tmpC.setHex(starCols[Math.floor(rng() * starCols.length)]);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      const bright = rng();
      size[i] = 1.6 + bright * bright * 5.6;
      phase[i] = rng() * TAU;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    sg.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    sg.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    this.starMat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 }, uPixelRatio: { value: Math.min(2, window.devicePixelRatio || 1) } },
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 color;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vColor = color;
          vTwinkle = 0.72 + 0.28 * sin(uTime * 1.9 + aPhase);
          gl_PointSize = aSize * uPixelRatio * (0.8 + 0.2 * vTwinkle);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d > 0.5) discard;
          float core = smoothstep(0.5, 0.0, d);
          float spark = smoothstep(0.12, 0.0, d);
          gl_FragColor = vec4(vColor * (0.75 + spark * 0.9), core * uOpacity * vTwinkle);
        }
      `,
    });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -9;
    group.add(this.stars);

    // ---- moon + halo ----
    this.moonMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc, transparent: true, opacity: 0, fog: false, toneMapped: false });
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(36, 24, 16), this.moonMat);
    this.moon.frustumCulled = false;
    group.add(this.moon);
    this.moonGlowMat = new THREE.MeshBasicMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    this.moonGlow = new THREE.Mesh(new THREE.SphereGeometry(72, 16, 12), this.moonGlowMat);
    this.moonGlow.frustumCulled = false;
    group.add(this.moonGlow);
    this.celestial = group;
  }

  setTimeOfDay(h) {
    this.hour = ((h % 24) + 24) % 24;
    if (this.lighting) this.lighting._envClock = this.lighting.envInterval;
    this._apply();
  }

  setWeather(name, instant = false) {
    if (!WEATHERS[name]) return;
    this.prevWeather = instant ? name : this.weather;
    this.weather = name;
    this.weatherMix = instant ? 1 : 0;
    this.weatherTimer = 55 + Math.random() * 40;
    if (this.lighting) this.lighting._envClock = this.lighting.envInterval;
    if (instant) this._apply();
  }

  _pickWeather() {
    const r = Math.random();
    const cur = this.weather;
    if (cur === 'sunny') return r < 0.4 ? 'cloudy' : r < 0.7 ? 'sunny' : r < 0.86 ? 'fog' : r < 0.96 ? 'rain' : 'storm';
    if (cur === 'cloudy') return r < 0.42 ? 'sunny' : r < 0.72 ? 'rain' : r < 0.86 ? 'fog' : r < 0.95 ? 'cloudy' : 'storm';
    if (cur === 'rain') return r < 0.4 ? 'cloudy' : r < 0.62 ? 'storm' : r < 0.8 ? 'rain' : 'sunny';
    if (cur === 'storm') return r < 0.55 ? 'rain' : r < 0.8 ? 'cloudy' : 'fog';
    return r < 0.5 ? 'sunny' : r < 0.8 ? 'cloudy' : 'rain'; // fog
  }

  _sample(h) {
    const K = PHASE_KEYS;
    let i = 0;
    while (i < K.length - 2 && h > K[i + 1].h) i++;
    const a = K[i], b = K[i + 1];
    const t = clamp((h - a.h) / Math.max(0.001, b.h - a.h), 0, 1);
    const s = t * t * (3 - 2 * t);
    return { a, b, t: s };
  }

  _apply() {
    const { a, b, t } = this._sample(this.hour);
    const L = this.lighting;
    const env = this.env;
    // ---- interpolate phase colours ----
    const top = _a.copy(a.topC).lerp(b.topC, t);
    const mid = _b.copy(a.midC).lerp(b.midC, t);
    const hor = _c.copy(a.horC).lerp(b.horC, t);
    const fogC = _d.copy(a.fogC).lerp(b.fogC, t);
    const sunC = _e.copy(a.sunC).lerp(b.sunC, t);
    const hsC = new THREE.Color().copy(a.hsC).lerp(b.hsC, t);
    const hgC = new THREE.Color().copy(a.hgC).lerp(b.hgC, t);
    const sunI = lerp(a.sunI, b.sunI, t);
    const hi = lerp(a.hi, b.hi, t);
    const ambI = lerp(a.amb, b.amb, t);
    const fillI = lerp(a.fill, b.fill, t);
    const rimI = lerp(a.rim ?? 0.26, b.rim ?? 0.26, t);
    const exp = lerp(a.exp, b.exp, t);

    // ---- weather mix ----
    const wm = this.weatherMix;
    const wa = WEATHERS[this.prevWeather] || WEATHERS.sunny;
    const wb = WEATHERS[this.weather] || WEATHERS.sunny;
    const cloud = lerp(wa.cloud, wb.cloud, wm);
    const rain = lerp(wa.rain, wb.rain, wm);
    const storm = lerp(wa.storm, wb.storm, wm);
    const fogNearMul = lerp(wa.fogNear, wb.fogNear, wm);
    const fogFarMul = lerp(wa.fogFar, wb.fogFar, wm);
    const sunMul = lerp(wa.sunMul, wb.sunMul, wm);
    const dim = lerp(wa.dim ?? 1, wb.dim ?? 1, wm);
    const wind = lerp(wa.wind, wb.wind, wm);
    this.dim = dim;
    const tint = new THREE.Color(wa.tint).lerp(new THREE.Color(wb.tint), wm);
    this.cloud = cloud; this.rain = rain; this.storm = storm; this.wind = wind;
    this.sunMul = sunMul;

    // ---- day/night factors ----
    const h = this.hour;
    const dayT = (h - 6) / 13.2; // 0 at sunrise, 1 at sunset
    const sunY = Math.sin(clamp(dayT, -0.35, 1.35) * Math.PI);
    const dayK = clamp((sunY + 0.08) / 0.32, 0, 1); // 1 when sun is up
    const nightK = 1 - clamp((sunY + 0.12) / 0.3, 0, 1);
    this.daylight = dayK;
    this.night = nightK;

    // ---- sun / moon direction ----
    const sunEl = Math.max(0.06, sunY) * 1.05;
    const az = clamp(dayT, 0, 1) * Math.PI;
    const sd = this._sunDir || (this._sunDir = new THREE.Vector3());
    sd.set(Math.cos(az) * 0.95, Math.max(0.05, sunEl), 0.32 + Math.sin(az) * 0.34).normalize();
    const moonUp = dayK < 0.15;
    if (moonUp) {
      // moonlight from the opposite side at night
      sd.set(-Math.cos(az) * 0.65, 0.72, -0.25).normalize();
    }
    L.setSunDirection(sd);
    L.sun.color.copy(sunC);
    if (dayK < 0.2) {
      L.sun.intensity = (0.34 + 0.22 * nightK) * lerp(1, 0.45, storm);
    } else {
      L.sun.intensity = sunI * sunMul * lerp(0.35, 1, dayK);
    }
    L.hemi.color.copy(hsC);
    L.hemi.groundColor.copy(hgC);
    // Overcast = more diffuse bounce, less directional contrast
    const overcast = clamp(cloud * 0.6 + storm * 0.3, 0, 1);
    L.hemi.intensity = hi * lerp(0.62, 1, dayK) * dim * (1 + overcast * 0.12);
    L.ambient.intensity = ambI * lerp(0.85, 1, dayK) * (0.75 + 0.25 * dim) * (1 + overcast * 0.22);
    L.fill.intensity = fillI * lerp(0.32, 1, dayK) * lerp(0.55, 1, sunMul);
    if (L.rim) L.rim.intensity = rimI * lerp(0.3, 1, dayK);
    // ACES exposure: slightly brighter at night so lamps/neon read clearly
    L.renderer.toneMappingExposure = exp * lerp(0.94, 1, dayK) * lerp(0.86, 1, dim);
    const envBase = L.envIntensityBase ?? 0.5;
    this.scene.environmentIntensity = envBase * lerp(0.24, 1, dayK) * lerp(0.6, 1, dim);
    L.sun.castShadow = dayK > 0.12 || (nightK > 0.5 && overcast < 0.55);

    // ---- weather colour grading on sky & fog ----
    const greyK = clamp(cloud * 0.72 + storm * 0.4, 0, 0.95) * lerp(0.5, 1, dayK);
    const nightGrey = new THREE.Color(0x18203a);
    const sK = clamp(storm / 0.72, 0, 1);
    const ocTop = _oc1.setHex(0x4f6a86).lerp(_oc2.setHex(0x2f3b4f), sK).clone();
    const ocMid = _oc1.setHex(0x77899d).lerp(_oc2.setHex(0x475669), sK).clone();
    const ocHor = _oc1.setHex(0xa9b9c5).lerp(_oc2.setHex(0x6d7f8f), sK).clone();
    top.lerp(ocTop, greyK * 0.88);
    mid.lerp(ocMid, greyK * 0.86);
    hor.lerp(ocHor, greyK * 0.84);
    fogC.lerp(ocHor, greyK * 0.7);
    if (nightK > 0.5) {
      top.lerp(nightGrey, nightK * 0.4 * greyK);
      mid.lerp(nightGrey, nightK * 0.3 * greyK);
    }
    // ---- sky dome uniforms ----
    const su = env.skyDome?.material?.uniforms;
    if (su) {
      su.topColor.value.copy(top);
      su.midColor.value.copy(mid);
      su.horizonColor.value.copy(hor);
      su.bottomColor.value.copy(fogC);
      su.sunColor.value.copy(sunC).multiplyScalar(lerp(1, 0.22, greyK));
      su.sunDir.value.copy(sd);
      if (su.hazeColor) su.hazeColor.value.copy(hor).lerp(_tmpC.setHex(0xffffff), 0.22);
    }
    // ---- fog (layered distance range per weather) ----
    const fog = this.scene.fog;
    const baseNear = 118, baseFar = 470;
    this.fogNearBase = baseNear * fogNearMul * lerp(1, 0.82, storm);
    this.fogFarBase = baseFar * fogFarMul * lerp(1, 0.78, storm);
    if (fog) {
      fog.color.copy(fogC);
      fog.near = this.fogNearBase;
      fog.far = this.fogFarBase;
    }
    L.renderer.setClearColor(fogC, 1);

    // ---- clouds ----
    if (env.cloudMaterial) {
      env.cloudMaterial.opacity = 0.94;
      env.cloudMaterial.color.copy(lerpColor(new THREE.Color(0xffffff), tint, greyK * 0.75, _tmpC));
    }
    if (env.clouds) {
      const vis = lerp(0.55, 1, cloud);
      for (let i = 0; i < env.clouds.length; i++) {
        const c = env.clouds[i];
        if (!c.userData.baseScale) c.userData.baseScale = c.scale.x;
        const k = vis * (i < 3 ? 1.5 : 1);
        c.scale.setScalar(c.userData.baseScale * k);
      }
    }

    // ---- stars & moon ----
    if (this.starMat) {
      const starOp = clamp(nightK * 1.1 - greyK * 0.78, 0, 0.95);
      this.starMat.uniforms.uOpacity.value = starOp;
      this.starMat.uniforms.uTime.value = this.time;
      this.stars.visible = starOp > 0.02;
      const md = this._moonDir || (this._moonDir = new THREE.Vector3());
      md.set(-sd.x, Math.max(0.25, -sd.y + 0.55), -sd.z * 0.6 - 0.2).normalize();
      this.moon.position.copy(md).multiplyScalar(1650);
      this.moonGlow.position.copy(this.moon.position);
      const mo = clamp(nightK * 1.12 - greyK * 0.55, 0, 1);
      this.moonMat.opacity = mo;
      this.moon.visible = mo > 0.02;
      this.moonGlowMat.opacity = mo * 0.16;
      this.moonGlow.visible = mo > 0.02;
    }

    // ---- post-processing grade (blend weather profiles + night tint) ----
    const ga = wa.grade || WEATHERS.sunny.grade;
    const gb = wb.grade || WEATHERS.sunny.grade;
    let contrast = lerp(ga.contrast, gb.contrast, wm);
    let saturation = lerp(ga.saturation, gb.saturation, wm);
    let vignette = lerp(ga.vignette, gb.vignette, wm);
    const gTint = ga.tint.map((v, i) => lerp(v, gb.tint[i], wm));
    let liftR = lerp(ga.lift[0], gb.lift[0], wm);
    let liftG = lerp(ga.lift[1], gb.lift[1], wm);
    let liftB = lerp(ga.lift[2], gb.lift[2], wm);
    // Night: cool blue shadows, a touch more contrast and vignette for mystery
    contrast *= 1 + nightK * 0.02;
    saturation *= 1 + nightK * 0.04;
    vignette += nightK * 0.06;
    const nt = nightK * 0.9;
    const tintR = gTint[0] * (1 - nt) + 0.94 * nt;
    const tintG = gTint[1] * (1 - nt) + 0.985 * nt;
    const tintB = gTint[2] * (1 - nt) + 1.075 * nt;
    liftR += nightK * 0.004;
    liftG += nightK * 0.007;
    liftB += nightK * 0.016;
    this.grade = { contrast, saturation, vignette, tint: [tintR, tintG, tintB], lift: [liftR, liftG, liftB] };

    // ---- colours for the ocean & outer world ----
    this.out = {
      skyTop: top, skyHorizon: hor, mid, fogColor: fogC, sunDir: sd, sunColor: sunC,
      sunI: dayK * sunMul, storm: storm * 0.85, dayK, nightK, daylight: dayK, night: nightK,
      fogNear: this.fogNearBase, fogFar: this.fogFarBase, cloud, rain, wind,
    };

    // ---- refresh the live sky IBL (throttled by Lighting per quality tier) ----
    if (L.refreshEnvironment) {
      _ground.copy(hgC).lerp(_tmpC.setHex(0x5f9a52), 0.35);
      L.refreshEnvironment({
        top, mid, horizon: hor, ground: _ground, sunColor: sunC, sunDir: sd,
        sunPower: clamp(dayK * sunMul + nightK * 0.28, 0.05, 1.2), daylight: dayK, night: nightK,
      });
    }

    // ---- lightning flash ----
    let flash = 0;
    if (this.flashT > 0) {
      this.flashT -= 1 / 60;
      flash = clamp(this.flashT * 6, 0, 1) * (0.5 + 0.5 * Math.sin(this.flashT * 60));
    }
    if (flash > 0) {
      L.hemi.intensity += flash * 2.4;
      L.ambient.intensity += flash * 1.0;
      if (su) su.bottomColor.value.lerp(_tmpC.setHex(0xdfe9ff), flash * 0.7);
    }
    this.flash = flash;
  }

  update(dt, elapsed) {
    this.time += dt;
    // clock
    this.hour = (this.hour + (24 / this.daySeconds) * dt) % 24;
    // weather transition & auto cycle
    if (this.weatherMix < 1) this.weatherMix = Math.min(1, this.weatherMix + dt / 4.5);
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      const next = this._pickWeather();
      if (next !== this.weather) {
        this.prevWeather = this.weather;
        this.weather = next;
        this.weatherMix = 0;
      }
      this.weatherTimer = 55 + Math.random() * 40;
    }
    const targetWet = (this.weather === 'rain' || this.weather === 'storm' || this.prevWeather === 'rain' || this.prevWeather === 'storm') ? clamp(this.rain, 0, 1.4) : 0;
    const wetRate = targetWet > this.wetness ? 0.36 : 0.11;
    this.wetness = clamp(this.wetness + Math.sign(targetWet - this.wetness) * Math.min(Math.abs(targetWet - this.wetness), wetRate * dt), 0, 1.2);
    // lightning in storms
    const stormy = this.weather === 'storm' || (this.prevWeather === 'storm' && this.weatherMix < 0.6);
    if (stormy && this.rain > 0.9) {
      this.lightningT -= dt;
      if (this.lightningT <= 0) {
        this.lightningT = 3.5 + Math.random() * 6;
        this.flashT = 0.34;
        this.onThunder?.(Math.random());
      }
    }
    this.lighting?.tickEnvironment?.(dt);
    this._apply();
  }

  /** 0..1 progress through the 24h clock. */
  get clock01() { return this.hour / 24; }
  get hourLabel() {
    const h = Math.floor(this.hour);
    const m = Math.floor((this.hour - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  get phaseLabel() {
    const h = this.hour;
    if (h < 5) return '深夜';
    if (h < 7.5) return '日出';
    if (h < 11.5) return '上午';
    if (h < 13.5) return '正午';
    if (h < 17) return '午后';
    if (h < 19.2) return '黄昏';
    if (h < 21.5) return '夜晚';
    return '深夜';
  }
  get weatherDef() { return WEATHERS[this.weather] || WEATHERS.sunny; }
}

function lerpColor(a, b, t, out) {
  return out.copy(a).lerp(b, clamp(t, 0, 1));
}
