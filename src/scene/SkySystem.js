import * as THREE from 'three';
import { clamp, lerp, mulberry32, TAU } from '../utils/math.js';

export const WEATHERS = {
  sunny: { label: '晴天', icon: '☀', cloud: 0.2, rain: 0, storm: 0, fogNear: 1, fogFar: 1, sunMul: 1.0, dim: 1.0, wind: 0.6, tint: 0xffffff },
  cloudy: { label: '阴天', icon: '☁', cloud: 0.95, rain: 0, storm: 0.1, fogNear: 0.85, fogFar: 0.85, sunMul: 0.62, dim: 0.86, wind: 1.0, tint: 0xcfd9e2 },
  rain: { label: '雨天', icon: '🌧', cloud: 1, rain: 1, storm: 0.38, fogNear: 0.68, fogFar: 0.62, sunMul: 0.34, dim: 0.68, wind: 1.4, tint: 0x9fb4c9 },
  storm: { label: '雷暴', icon: '⛈', cloud: 1, rain: 1.6, storm: 0.72, fogNear: 0.56, fogFar: 0.5, sunMul: 0.22, dim: 0.5, wind: 2.2, tint: 0x8797ad },
  fog: { label: '雾天', icon: '🌫', cloud: 0.6, rain: 0, storm: 0.12, fogNear: 0.16, fogFar: 0.34, sunMul: 0.5, dim: 0.82, wind: 0.4, tint: 0xd6dde2 },
};
export const WEATHER_ORDER = ['sunny', 'cloudy', 'rain', 'storm', 'fog'];

const PHASE_KEYS = [
  // hour, skyTop, skyMid, skyHorizon, fog, sunColor, sunI, hemiSky, hemiGround, hemiI, ambI, fillI, exposure
  { h: 0.0, top: 0x070d24, mid: 0x101c3d, hor: 0x1b2b55, fog: 0x111a33, sun: 0x9db7ff, sunI: 0.28, hs: 0x2a3d6b, hg: 0x1a2238, hi: 0.48, amb: 0.13, fill: 0.12, exp: 0.95 },
  { h: 5.0, top: 0x0b1430, mid: 0x1c2b58, hor: 0x3a3f72, fog: 0x1d2547, sun: 0xa7b8ff, sunI: 0.3, hs: 0x33477a, hg: 0x222a44, hi: 0.52, amb: 0.14, fill: 0.14, exp: 0.97 },
  { h: 6.4, top: 0x3a5fa8, mid: 0x9a7bb8, hor: 0xffb27a, fog: 0xe8b79a, sun: 0xffb166, sunI: 1.2, hs: 0xb8c6ef, hg: 0x8a7f7a, hi: 0.74, amb: 0.19, fill: 0.24, exp: 0.95 },
  { h: 8.5, top: 0x2f93e6, mid: 0x7ecbff, hor: 0xdff4ff, fog: 0xcdeaf8, sun: 0xfff1d6, sunI: 2.18, hs: 0xd9f1ff, hg: 0x8fbf74, hi: 1.0, amb: 0.2, fill: 0.46, exp: 0.95 },
  { h: 12.5, top: 0x2989e2, mid: 0x75c8ff, hor: 0xe4f6ff, fog: 0xcfeefb, sun: 0xfff6e2, sunI: 2.34, hs: 0xdff4ff, hg: 0x94c47a, hi: 1.05, amb: 0.2, fill: 0.48, exp: 0.96 },
  { h: 16.5, top: 0x2d8bdc, mid: 0x86c9f5, hor: 0xffe9c4, fog: 0xd8e8ec, sun: 0xffe9b8, sunI: 2.12, hs: 0xd0e8ff, hg: 0x8fb878, hi: 0.96, amb: 0.19, fill: 0.4, exp: 0.95 },
  { h: 18.4, top: 0x4452a8, mid: 0xe07a8a, hor: 0xffb25e, fog: 0xf0b692, sun: 0xff9a55, sunI: 1.45, hs: 0xc0a0d0, hg: 0x8a6a60, hi: 0.74, amb: 0.2, fill: 0.25, exp: 0.95 },
  { h: 19.6, top: 0x1a2456, mid: 0x3d3a7e, hor: 0xb0638a, fog: 0x4a4470, sun: 0xff7a55, sunI: 0.5, hs: 0x5a5d96, hg: 0x3a3348, hi: 0.6, amb: 0.16, fill: 0.16, exp: 0.97 },
  { h: 21.0, top: 0x080f28, mid: 0x121f42, hor: 0x1f2e5a, fog: 0x131c38, sun: 0x9db7ff, sunI: 0.28, hs: 0x2a3d6b, hg: 0x1a2238, hi: 0.48, amb: 0.13, fill: 0.12, exp: 0.95 },
  { h: 24.0, top: 0x070d24, mid: 0x101c3d, hor: 0x1b2b55, fog: 0x111a33, sun: 0x9db7ff, sunI: 0.28, hs: 0x2a3d6b, hg: 0x1a2238, hi: 0.48, amb: 0.13, fill: 0.12, exp: 0.95 },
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

/**
 * Day/night cycle + dynamic weather.
 *  - 24h clock, default full day ~7 minutes; starts at 09:00 sunny.
 *  - phases: sunrise, day, golden hour, dusk, night with stars & moon.
 *  - weather: sunny / cloudy / rain / storm / fog; auto-changes every ~55-90s.
 *  - exposes daylight (0..1), night (0..1), wetness (0..1), weather info.
 */
export class SkySystem {
  constructor(scene, lighting, env, { quality = 'high', daySeconds = 420, startHour = 9.0 } = {}) {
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
    this.onThunder = null;
    this._buildCelestial();
    this._apply();
  }

  _buildCelestial() {
    const group = new THREE.Group();
    group.name = 'Celestial';
    this.scene.add(group);
    // stars
    const rng = mulberry32(31337);
    const N = 700;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = rng() * 2 - 1;
      const phi = rng() * TAU;
      const y = Math.abs(u) * 0.92 + 0.06;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      pos[i * 3] = Math.cos(phi) * r * 1750;
      pos[i * 3 + 1] = y * 1750;
      pos[i * 3 + 2] = Math.sin(phi) * r * 1750;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 4.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    group.add(this.stars);
    // moon
    this.moonMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc, transparent: true, opacity: 0, fog: false, toneMapped: false });
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(34, 20, 14), this.moonMat);
    this.moon.frustumCulled = false;
    group.add(this.moon);
    this.moonGlowMat = new THREE.MeshBasicMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    this.moonGlow = new THREE.Mesh(new THREE.SphereGeometry(64, 16, 12), this.moonGlowMat);
    group.add(this.moonGlow);
    this.celestial = group;
  }

  setTimeOfDay(h) {
    this.hour = ((h % 24) + 24) % 24;
    this._apply();
  }

  setWeather(name, instant = false) {
    if (!WEATHERS[name]) return;
    this.prevWeather = instant ? name : this.weather;
    this.weather = name;
    this.weatherMix = instant ? 1 : 0;
    this.weatherTimer = 55 + Math.random() * 40;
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
    this._s = {
      top: _a.copy(a.topC).lerp(b.topC, s),
      mid: _b.copy(a.midC).lerp(b.midC, s),
      hor: _c.copy(a.horC).lerp(b.horC, s),
      fog: _d.copy(a.fogC).lerp(b.fogC, s),
      sunC: _c.clone ? _a : _a,
    };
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
    const sunC = new THREE.Color().copy(a.sunC).lerp(b.sunC, t);
    const hsC = new THREE.Color().copy(a.hsC).lerp(b.hsC, t);
    const hgC = new THREE.Color().copy(a.hgC).lerp(b.hgC, t);
    const sunI = lerp(a.sunI, b.sunI, t);
    const hi = lerp(a.hi, b.hi, t);
    const ambI = lerp(a.amb, b.amb, t);
    const fillI = lerp(a.fill, b.fill, t);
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
    if (dayK < 0.15) {
      // moonlight from the opposite side at night
      sd.set(-Math.cos(az) * 0.65, 0.72, -0.25).normalize();
    }
    L.setSunDirection(sd);
    L.sun.color.copy(sunC);
    const wDim = 0.55 + 0.45 * dim;
    if (dayK < 0.2) {
      L.sun.intensity = (0.2 + 0.1 * dayK) * lerp(1, 0.55, storm);
    } else {
      L.sun.intensity = sunI * sunMul * lerp(0.35, 1, dayK);
    }
    L.hemi.color.copy(hsC);
    L.hemi.groundColor.copy(hgC);
    L.hemi.intensity = hi * lerp(0.6, 1, dayK) * dim;
    L.ambient.intensity = ambI * lerp(0.8, 1, dayK) * (0.72 + 0.28 * dim);
    L.fill.intensity = fillI * lerp(0.3, 1, dayK) * sunMul;
    L.renderer.toneMappingExposure = exp * lerp(0.95, 1, dayK);
    this.scene.environmentIntensity = lerp(0.085, 0.38, dayK) * dim;
    L.sun.castShadow = dayK > 0.12;

    // ---- weather colour grading on sky & fog ----
    // blend sky toward grey/weather tint
    const greyK = clamp(cloud * 0.7 + storm * 0.4, 0, 0.95) * lerp(0.5, 1, dayK);
    const nightGrey = new THREE.Color(0x1a2238);
    const sK = clamp(storm / 0.72, 0, 1);
    // overcast sky targets (slate blue-grey, darker in storms) blended in by cloud/storm
    const ocTop = _oc1.setHex(0x5d7a99).lerp(_oc2.setHex(0x39465c), sK).clone();
    const ocMid = _oc1.setHex(0x8598ab).lerp(_oc2.setHex(0x55657a), sK).clone();
    const ocHor = _oc1.setHex(0xb7c5cf).lerp(_oc2.setHex(0x7f909e), sK).clone();
    top.lerp(ocTop, greyK * 0.88);
    mid.lerp(ocMid, greyK * 0.86);
    hor.lerp(ocHor, greyK * 0.84);
    fogC.lerp(ocHor, greyK * 0.7);
    if (nightK > 0.5) {
      // keep night sky deep blue even when overcast
      top.lerp(nightGrey, nightK * 0.4 * greyK);
    }
    // ---- sky dome uniforms ----
    const su = env.skyDome?.material?.uniforms;
    if (su) {
      su.topColor.value.copy(top);
      su.midColor.value.copy(mid);
      su.horizonColor.value.copy(hor);
      su.bottomColor.value.copy(fogC);
      su.sunColor.value.copy(sunC).multiplyScalar(lerp(1, 0.25, greyK));
      su.sunDir.value.copy(sd);
    }
    // ---- fog ----
    const fog = this.scene.fog;
    const baseNear = 135, baseFar = 410;
    this.fogNearBase = baseNear * fogNearMul * lerp(1, 0.85, storm);
    this.fogFarBase = baseFar * fogFarMul * lerp(1, 0.8, storm);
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
      if (!env._cloudBaseSet) env._cloudBaseSet = true;
    }
    // clouds should be denser in bad weather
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
      this.starMat.opacity = clamp(nightK * 1.1 - greyK * 0.75, 0, 0.95);
      this.stars.visible = this.starMat.opacity > 0.02;
      const md = this._moonDir || (this._moonDir = new THREE.Vector3());
      md.set(-sd.x, Math.max(0.25, -sd.y + 0.55), -sd.z * 0.6 - 0.2).normalize();
      this.moon.position.copy(md).multiplyScalar(1650);
      this.moonGlow.position.copy(this.moon.position);
      const mo = clamp(nightK * 1.1 - greyK * 0.6, 0, 1);
      this.moonMat.opacity = mo;
      this.moon.visible = mo > 0.02;
      this.moonGlowMat.opacity = mo * 0.18;
      this.moonGlow.visible = mo > 0.02;
    }
    // ---- colours for the ocean & others ----
    this.out = {
      skyTop: top, skyHorizon: hor, mid, fogColor: fogC, sunDir: sd, sunColor: sunC,
      sunI: dayK * sunMul, storm: storm * 0.85, dayK, nightK, fogNear: this.fogNearBase, fogFar: this.fogFarBase,
      cloud, rain, wind,
    };
    // ---- lightning flash ----
    let flash = 0;
    if (this.flashT > 0) {
      this.flashT -= 1 / 60;
      flash = clamp(this.flashT * 6, 0, 1) * (0.5 + 0.5 * Math.sin(this.flashT * 60));
    }
    if (flash > 0) {
      L.hemi.intensity += flash * 2.2;
      L.ambient.intensity += flash * 0.9;
      if (su) su.bottomColor.value.lerp(new THREE.Color(0xdfe9ff), flash * 0.7);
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
    const wetRate = targetWet > this.wetness ? 0.22 : 0.045;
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

const _tmpC = new THREE.Color();
const _oc1 = new THREE.Color();
const _oc2 = new THREE.Color();
function lerpColor(a, b, t, out) {
  return out.copy(a).lerp(b, clamp(t, 0, 1));
}
