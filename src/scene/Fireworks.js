import * as THREE from 'three';
import { TAU, mulberry32 } from '../utils/math.js';

/**
 * Pelican City Ride 4.4 — 海滨嘉年华夜间烟花秀.
 *
 * Self-contained, pooled fireworks system driven by Carnival.update(dt, time, night).
 * - Pure data + scheduling helpers are exported for Node unit tests (no WebGL / DOM).
 * - Rendering is two additive Points draw calls (burst pool + rocket pool) backed by
 *   typed arrays; no per-frame allocations.
 * - Respects game.sm.quality, game.state, player proximity/indoors and never assumes
 *   game.player / game.audio / game.effects / game.sm exist.
 */

/** Festive shell palette (sRGB hex). */
export const FIREWORKS_PALETTE = Object.freeze([
  0xffd447, 0xff6b6b, 0x5ce1ff, 0x7dffb2, 0xb28cff, 0xff6ad5, 0xffffff,
]);

/** Launch spots on open beach sand around the carnival (kept clear of the tunnel rock, ocean & props). */
export const FIREWORKS_SPOTS = Object.freeze([
  Object.freeze({ x: 284.0, z: 220.6 }),
  Object.freeze({ x: 294.4, z: 219.4 }),
  Object.freeze({ x: 284.0, z: 232.6 }),
  Object.freeze({ x: 291.8, z: 234.0 }),
  Object.freeze({ x: 296.0, z: 233.4 }), // 4.7: kept north of the rings stall footprint (z 235.5–237.7)
]);

/** Tunables & performance limits. */
export const FIREWORKS = Object.freeze({
  nightThreshold: 0.55,
  minDelay: 3.5,
  maxDelay: 6.5,
  rideDelayScale: 0.55,
  rideDoubleChance: 0.35,
  minParticles: 36,
  maxParticles: 64,
  maxLiveParticles: 500,
  maxRockets: 10,
  trailPoints: 6,
  minBurstY: 14,
  maxBurstY: 22,
  minRise: 1.0,
  maxRise: 1.3,
  minLife: 1.1,
  maxLife: 1.6,
  minSpeed: 5.5,
  maxSpeed: 10.5,
  gravity: 3.4,
  drag: 1.15,
  audioRange: 95,
  cullRange: 150,
  center: Object.freeze({ x: 290.5, z: 227.0 }),
});

/** Per-quality scaling: low tier halves particles and stretches the cadence. */
export const FIREWORKS_QUALITY = Object.freeze({
  low: Object.freeze({ particleScale: 0.5, delayScale: 1.8 }),
  medium: Object.freeze({ particleScale: 0.75, delayScale: 1.2 }),
  high: Object.freeze({ particleScale: 1, delayScale: 1 }),
  ultra: Object.freeze({ particleScale: 1, delayScale: 1 }),
});

export function fireworkQuality(quality) {
  return FIREWORKS_QUALITY[quality] || FIREWORKS_QUALITY.high;
}

/** Deterministic RNG helper (mulberry32) so tests can seed the show. */
export function createFireworkRng(seed = 1) {
  return mulberry32(seed);
}

const sample = (rand) => {
  const v = typeof rand === 'function' ? rand() : Math.random();
  return v < 0 ? 0 : v > 1 ? 1 : v;
};

/** Seconds until the next rocket launch. Riding the Ferris wheel compresses the interval. */
export function nextFireworkDelay(rand = Math.random, rideActive = false) {
  const base = FIREWORKS.minDelay + sample(rand) * (FIREWORKS.maxDelay - FIREWORKS.minDelay);
  return base * (rideActive ? FIREWORKS.rideDelayScale : 1);
}

/** Burst particle count (36–64 before quality scaling). */
export function burstParticleCount(quality = 'high', rand = Math.random) {
  const base = Math.min(
    FIREWORKS.maxParticles,
    FIREWORKS.minParticles + Math.floor(sample(rand) * (FIREWORKS.maxParticles - FIREWORKS.minParticles + 1)),
  );
  const scaled = Math.round(base * fireworkQuality(quality).particleScale);
  return Math.max(1, Math.min(FIREWORKS.maxParticles, scaled));
}

/** Clamp a desired burst so total live particles never exceed the pool cap. */
export function capBurstCount(desired, live = 0, maxLive = FIREWORKS.maxLiveParticles) {
  const room = Math.max(0, maxLive - Math.max(0, live));
  return Math.max(0, Math.min(Math.round(desired), room));
}

export function nextBurstHeight(rand = Math.random) {
  return FIREWORKS.minBurstY + sample(rand) * (FIREWORKS.maxBurstY - FIREWORKS.minBurstY);
}

export function nextRiseTime(rand = Math.random) {
  return FIREWORKS.minRise + sample(rand) * (FIREWORKS.maxRise - FIREWORKS.minRise);
}

export function nextParticleLife(rand = Math.random) {
  return FIREWORKS.minLife + sample(rand) * (FIREWORKS.maxLife - FIREWORKS.minLife);
}

/**
 * Build spherical burst velocities into a Float32Array (x, y, z per particle).
 * Pass `out` to reuse a scratch buffer (no allocation). Magnitudes stay within
 * [minSpeed, maxSpeed]; the distribution is slightly biased upward.
 */
export function buildBurstVelocities(count, rand = Math.random, out = null) {
  const n = Math.max(0, Math.floor(count));
  const arr = out && out.length >= n * 3 ? out : new Float32Array(n * 3);
  const rnd = typeof rand === 'function' ? rand : Math.random;
  const { minSpeed, maxSpeed } = FIREWORKS;
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1;
    const phi = rnd() * TAU;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    let dx = Math.cos(phi) * s;
    let dz = Math.sin(phi) * s;
    let dy = u * 0.92 + 0.1;
    const len = Math.hypot(dx, dy, dz) || 1;
    const sp = minSpeed + rnd() * (maxSpeed - minSpeed);
    const k = sp / len;
    const i3 = i * 3;
    arr[i3] = dx * k;
    arr[i3 + 1] = dy * k;
    arr[i3 + 2] = dz * k;
  }
  return arr;
}

const PARTICLE_VERT = /* glsl */ `
  attribute float size;
  attribute float alpha;
  attribute vec3 color;
  uniform float uScale;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = alpha;
    vColor = color;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(size * uScale / max(0.15, -mv.z), 1.0, 160.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.24, d);
    float inner = smoothstep(0.22, 0.0, d);
    vec3 col = vColor + inner * 0.3;
    gl_FragColor = vec4(col, core * vAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Pooled fireworks show. Owns two additive Points meshes (bursts + rockets),
 * scheduled from update(dt, time, night) — safe to construct headless for tests.
 */
export class Fireworks {
  constructor(game = null, { scene = null, rand = Math.random } = {}) {
    this.game = game;
    this.scene = scene || game?.sm?.scene || null;
    this._rand = typeof rand === 'function' ? rand : Math.random;

    // ---- debug / test surface ----
    this.burstsLaunched = 0;
    this.activeParticles = 0;
    this.rocketsActive = 0;
    this.launchSpots = FIREWORKS_SPOTS;
    this.palette = FIREWORKS_PALETTE;

    // ---- scheduling ----
    this._timer = 1.1;
    this._lastSpot = -1;
    this._colorCursor = Math.floor(this._rand() * FIREWORKS_PALETTE.length) % FIREWORKS_PALETTE.length;

    // ---- linear-space colour cache (no per-burst allocations) ----
    this._paletteLin = FIREWORKS_PALETTE.map((hex) => {
      const c = new THREE.Color(hex);
      return [c.r, c.g, c.b];
    });
    const head = new THREE.Color(0xfff3c4);
    this._headR = head.r; this._headG = head.g; this._headB = head.b;
    const trail = new THREE.Color(0xffc76b);
    this._trailR = trail.r; this._trailG = trail.g; this._trailB = trail.b;
    const white = new THREE.Color(0xffffff);
    this._whiteLin = [white.r * 1.4, white.g * 1.4, white.b * 1.4];

    // ---- burst particle pool (typed arrays, ring buffer) ----
    const MAX = FIREWORKS.maxLiveParticles;
    this.maxParticles = MAX;
    this._px = new Float32Array(MAX);
    this._py = new Float32Array(MAX);
    this._pz = new Float32Array(MAX);
    this._vx = new Float32Array(MAX);
    this._vy = new Float32Array(MAX);
    this._vz = new Float32Array(MAX);
    this._life = new Float32Array(MAX);
    this._maxLife = new Float32Array(MAX);
    this._cr = new Float32Array(MAX);
    this._cg = new Float32Array(MAX);
    this._cb = new Float32Array(MAX);
    this._s0 = new Float32Array(MAX);
    this._s1 = new Float32Array(MAX);
    this._pCursor = 0;
    this._alive = 0;
    this._anyLive = false;
    this._hadParticles = false;

    this._positions = new Float32Array(MAX * 3);
    this._colors = new Float32Array(MAX * 3);
    this._sizes = new Float32Array(MAX);
    this._alphas = new Float32Array(MAX);

    // ---- rocket pool ----
    this._rPositions = new Float32Array(FIREWORKS.maxRockets * FIREWORKS.trailPoints * 3);
    this._rColors = new Float32Array(FIREWORKS.maxRockets * FIREWORKS.trailPoints * 3);
    this._rSizes = new Float32Array(FIREWORKS.maxRockets * FIREWORKS.trailPoints);
    this._rAlphas = new Float32Array(FIREWORKS.maxRockets * FIREWORKS.trailPoints);
    this._hadRockets = false;
    this.rockets = Array.from({ length: FIREWORKS.maxRockets }, () => ({
      active: false, delay: 0, t: 0, rise: 1.15,
      x: 0, z: 0, y0: 0.12, y1: 18, arcX: 0, arcZ: 0,
      colorA: 0, colorB: 1, count: 48,
    }));
    this._velScratch = new Float32Array(FIREWORKS.maxParticles * 3);

    // ---- GPU resources (shared material, two draw calls) ----
    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
    });

    const mkPoints = (positions, colors, sizes, alphas, name, order) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1).setUsage(THREE.DynamicDrawUsage));
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 10, 0), 400);
      const pts = new THREE.Points(geo, this.material);
      pts.frustumCulled = false;
      pts.renderOrder = order;
      pts.name = name;
      pts.visible = false;
      return pts;
    };
    this.points = mkPoints(this._positions, this._colors, this._sizes, this._alphas, 'FireworksBursts', 6);
    this.rocketPoints = mkPoints(this._rPositions, this._rColors, this._rSizes, this._rAlphas, 'FireworksRockets', 6);
    if (this.scene) {
      this.scene.add(this.points);
      this.scene.add(this.rocketPoints);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Runtime                                                              */
  /* ------------------------------------------------------------------ */

  update(dt, time = 0, night = 0) {
    const step = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
    this._syncUniforms();
    this._syncSchedule(step, Number.isFinite(night) ? night : 0);
    this._updateRockets(step, time || 0);
    this._updateParticles(step);
  }

  _syncUniforms() {
    const sm = this.game?.sm;
    if (!sm) return;
    const hPix = sm.renderer?.domElement?.height || 900;
    const fovDeg = sm.camera?.fov ?? 56;
    const tan = Math.tan((fovDeg * Math.PI) / 360) || Math.tan((56 * Math.PI) / 360);
    this.material.uniforms.uScale.value = hPix / (2 * tan);
  }

  _playerDistance(p) {
    const px = Number.isFinite(p.x) ? p.x : FIREWORKS.center.x;
    const pz = Number.isFinite(p.z) ? p.z : FIREWORKS.center.z;
    return Math.hypot(px - FIREWORKS.center.x, pz - FIREWORKS.center.z);
  }

  _syncSchedule(step, night) {
    const g = this.game;
    if (!(night > FIREWORKS.nightThreshold)) {
      // Daytime: keep the timer primed so the first rocket arrives soon after dusk.
      this._timer = Math.max(this._timer, 0.6);
      return;
    }
    const p = g?.player;
    const playing = g?.state === 'PLAYING';
    const inside = Boolean(p && p.inside);
    const far = Boolean(p && this._playerDistance(p) > FIREWORKS.cullRange);
    if (!playing || inside || far) {
      this._timer = Math.max(this._timer, 0.5);
      return;
    }
    if (!(step > 0)) return;
    this._timer -= step;
    if (this._timer > 0) return;

    const qualityKey = g?.sm?.quality;
    const quality = fireworkQuality(qualityKey);
    const rideActive = p?.ride?.id === 'ferris';
    this._timer += nextFireworkDelay(this._rand, rideActive) * quality.delayScale;
    if (this._timer < 0.15) this._timer = 0.15;

    const launched = this._launchRocket(qualityKey, 0);
    if (launched && rideActive && this._rand() < FIREWORKS.rideDoubleChance) {
      // Occasional double burst while watching from the Ferris wheel.
      this._launchRocket(qualityKey, 0.14 + this._rand() * 0.26);
    }
  }

  _launchRocket(qualityKey, delay) {
    let rocket = null;
    for (let i = 0; i < this.rockets.length; i++) {
      if (!this.rockets[i].active) { rocket = this.rockets[i]; break; }
    }
    if (!rocket) return false;

    const n = FIREWORKS_SPOTS.length;
    let idx = Math.floor(this._rand() * n) % n;
    if (idx === this._lastSpot) idx = (idx + 1) % n;
    this._lastSpot = idx;
    const spot = FIREWORKS_SPOTS[idx];

    const palLen = FIREWORKS_PALETTE.length;
    this._colorCursor = (this._colorCursor + 1 + Math.floor(this._rand() * (palLen - 1))) % palLen;
    const colorA = this._colorCursor;
    const colorB = (colorA + 1 + Math.floor(this._rand() * (palLen - 1))) % palLen;

    rocket.active = true;
    rocket.delay = delay || 0;
    rocket.t = 0;
    rocket.rise = nextRiseTime(this._rand);
    rocket.x = spot.x;
    rocket.z = spot.z;
    rocket.y0 = 0.12;
    rocket.y1 = nextBurstHeight(this._rand);
    rocket.arcX = (this._rand() - 0.5) * 1.6;
    rocket.arcZ = (this._rand() - 0.5) * 1.6;
    rocket.colorA = colorA;
    rocket.colorB = colorB;
    rocket.count = burstParticleCount(qualityKey, this._rand);

    // Cheap launch puff on the sand (uses Effects' existing ripple pool when present).
    this.game?.effects?.waterRipple?.(spot.x, 0.17, spot.z, 1.6, FIREWORKS_PALETTE[colorA]);
    return true;
  }

  _updateRockets(step, time) {
    const TRAIL = FIREWORKS.trailPoints;
    const rPos = this._rPositions, rCol = this._rColors, rSize = this._rSizes, rAlpha = this._rAlphas;
    let active = 0;

    for (let i = 0; i < this.rockets.length; i++) {
      const r = this.rockets[i];
      if (!r.active) continue;
      const base = i * TRAIL;
      if (r.delay > 0) {
        r.delay -= step;
        if (r.delay > 0) {
          for (let k = 0; k < TRAIL; k++) { rSize[base + k] = 0; rAlpha[base + k] = 0; }
          continue;
        }
      }
      r.t += step;
      const dur = r.rise || 1.15;
      const u = Math.min(1, r.t / dur);
      const e = 1 - (1 - u) * (1 - u); // ease-out: slows toward the apex
      const hx = r.x + r.arcX * e;
      const hy = r.y0 + (r.y1 - r.y0) * e;
      const hz = r.z + r.arcZ * e;
      const spread = 0.55 * (1.35 - 0.5 * u);
      const driftX = r.arcX * 0.55;
      const driftZ = r.arcZ * 0.55;

      for (let k = 0; k < TRAIL; k++) {
        const f = k / (TRAIL - 1);
        const idx = (base + k) * 3;
        rPos[idx] = hx - driftX * f + Math.sin(time * 23 + k * 1.9 + i * 2.1) * 0.07 * f;
        rPos[idx + 1] = hy - f * spread;
        rPos[idx + 2] = hz - driftZ * f + Math.cos(time * 19 + k * 2.3 + i * 1.3) * 0.07 * f;
        if (k === 0) {
          rCol[idx] = this._headR; rCol[idx + 1] = this._headG; rCol[idx + 2] = this._headB;
          rSize[base] = 0.95;
          rAlpha[base] = 1;
        } else {
          const fade = 1 - f;
          const b = fade * 0.9;
          rCol[idx] = this._trailR * b; rCol[idx + 1] = this._trailG * b; rCol[idx + 2] = this._trailB * b;
          rSize[base + k] = 0.12 + 0.42 * fade;
          rAlpha[base + k] = fade * 0.85;
        }
      }

      if (r.t >= dur) {
        r.active = false;
        for (let k = 0; k < TRAIL; k++) { rSize[base + k] = 0; rAlpha[base + k] = 0; }
        this._burst(r, hx, hy, hz);
      } else {
        active++;
      }
    }

    this.rocketsActive = active;
    if (active > 0 || this._hadRockets) {
      const geo = this.rocketPoints.geometry;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      geo.attributes.size.needsUpdate = true;
      geo.attributes.alpha.needsUpdate = true;
    }
    this.rocketPoints.visible = active > 0;
    this._hadRockets = active > 0;
  }

  _burst(r, x, y, z) {
    const max = FIREWORKS.maxLiveParticles;
    const count = capBurstCount(r.count, this._alive, max);
    if (count <= 0) return;

    const vel = buildBurstVelocities(count, this._rand, this._velScratch);
    const palA = this._paletteLin[r.colorA];
    const palB = this._paletteLin[r.colorB];
    const white = this._whiteLin;

    for (let i = 0; i < count; i++) {
      const slot = this._pCursor;
      this._pCursor = (this._pCursor + 1) % max;
      const i3 = i * 3;
      this._px[slot] = x + (this._rand() - 0.5) * 0.3;
      this._py[slot] = y + (this._rand() - 0.5) * 0.3;
      this._pz[slot] = z + (this._rand() - 0.5) * 0.3;
      this._vx[slot] = vel[i3];
      this._vy[slot] = vel[i3 + 1];
      this._vz[slot] = vel[i3 + 2];
      const life = nextParticleLife(this._rand);
      this._life[slot] = life;
      this._maxLife[slot] = life;
      const roll = this._rand();
      const c = roll < 0.08 ? white : roll < 0.26 ? palB : palA;
      const b = 0.85 + this._rand() * 0.3;
      this._cr[slot] = c[0] * b;
      this._cg[slot] = c[1] * b;
      this._cb[slot] = c[2] * b;
      const sz = 0.55 + this._rand() * 0.4;
      this._s0[slot] = sz;
      this._s1[slot] = sz * 0.2;
    }
    this._anyLive = true;
    this._alive = Math.min(max, this._alive + count);
    this.burstsLaunched++;

    // One-shot boom when the player is near enough (missing audio is fine).
    const g = this.game;
    const p = g?.player;
    if (g?.audio?.sfxFirework) {
      let gain = 1;
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) {
        const d = Math.hypot(p.x - x, p.z - z);
        gain = d > FIREWORKS.audioRange ? 0 : Math.max(0.3, 1 - 0.6 * (d / FIREWORKS.audioRange));
      }
      if (gain > 0) g.audio.sfxFirework(gain);
    }

    // 4.5: night-Ferris fireworks achievement — notify once per burst while riding the wheel.
    if (p?.ride?.id === 'ferris') g?.achievements?.notify?.('ferrisFireworks', 1);
  }

  _updateParticles(step) {
    const MAX = FIREWORKS.maxLiveParticles;
    if (!this._anyLive) {
      this.activeParticles = 0;
      if (this._hadParticles) {
        this.points.visible = false;
        this._hadParticles = false;
      }
      return;
    }
    if (!(step > 0)) return;

    const damp = Math.exp(-FIREWORKS.drag * step);
    const dampY = Math.exp(-FIREWORKS.drag * 0.6 * step);
    const grav = FIREWORKS.gravity * step;
    const pos = this._positions, col = this._colors, sizes = this._sizes, alphas = this._alphas;
    let alive = 0;

    for (let i = 0; i < MAX; i++) {
      let life = this._life[i];
      if (life <= 0) continue;
      life -= step;
      if (life <= 0) {
        this._life[i] = 0;
        sizes[i] = 0;
        alphas[i] = 0;
        continue;
      }
      this._life[i] = life;

      let vx = this._vx[i] * damp;
      let vy = this._vy[i] * dampY - grav;
      let vz = this._vz[i] * damp;
      this._vx[i] = vx; this._vy[i] = vy; this._vz[i] = vz;

      let x = this._px[i] + vx * step;
      let y = this._py[i] + vy * step;
      let z = this._pz[i] + vz * step;
      if (y < 0.25) { // soft bounce on the sand
        y = 0.25;
        vy = -vy * 0.25;
        vx *= 0.7;
        vz *= 0.7;
        this._vy[i] = vy; this._vx[i] = vx; this._vz[i] = vz;
      }
      this._px[i] = x; this._py[i] = y; this._pz[i] = z;

      const t = 1 - life / this._maxLife[i];
      const fadeIn = t < 0.04 ? t / 0.04 : 1;
      const fadeOut = t > 0.55 ? Math.max(0, 1 - (t - 0.55) / 0.45) : 1;
      const twinkle = t > 0.6 ? 0.72 + 0.28 * Math.sin(life * 34 + i * 1.7) : 1;
      alphas[i] = fadeIn * fadeOut * twinkle;
      const tt = t * t;
      sizes[i] = this._s0[i] + (this._s1[i] - this._s0[i]) * tt;

      const i3 = i * 3;
      pos[i3] = x; pos[i3 + 1] = y; pos[i3 + 2] = z;
      col[i3] = this._cr[i]; col[i3 + 1] = this._cg[i]; col[i3 + 2] = this._cb[i];
      alive++;
    }

    this._alive = alive;
    this._anyLive = alive > 0;
    this.activeParticles = alive;
    if (alive > 0 || this._hadParticles) {
      const geo = this.points.geometry;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      geo.attributes.size.needsUpdate = true;
      geo.attributes.alpha.needsUpdate = true;
    }
    this.points.visible = alive > 0;
    this._hadParticles = alive > 0;
  }
}
