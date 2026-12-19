import * as THREE from 'three';
import { mulberry32, TAU } from '../utils/math.js';
import { STREETS, ROAD_HALF } from '../game/cityLayout.js';
import { OUTER } from '../game/outerZones.js';
import { makeGlowTexture } from './textures.js';
import { QUALITY_PRESETS } from './SceneManager.js';
import { MAT } from './MaterialLibrary.js';

const MAX_DROPS = 1500;
const MAX_SPLASH = 320;
const MAX_RIPPLES = 64;

function makeRippleTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.lineWidth = 4;
  g.beginPath(); g.arc(32, 32, 24, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = 2;
  g.beginPath(); g.arc(32, 32, 16, 0, TAU); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dynamic weather effects: wind-blown rain streaks, splash droplets, expanding
 * rain ripples on the ground, reflective puddles that fill while it rains and
 * dry out afterwards, plus wet-surface PBR response on every road material.
 */
export class WeatherFx {
  constructor(scene, { quality = 'high' } = {}) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'WeatherFx';
    scene.add(this.group);
    this.time = 0;
    this.preset = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;
    this.maxDrops = Math.min(MAX_DROPS, this.preset.rain || 1000);
    this.maxRipples = quality === 'low' ? 22 : quality === 'medium' ? 40 : MAX_RIPPLES;
    this._buildRain();
    this._buildRipples();
    this._buildPuddles();
    this.rainLevel = 0;
    this.wetLevel = 0;
    this._wetT = 0;
  }

  setQuality(quality) {
    const p = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;
    this.preset = p;
    this.maxDrops = Math.min(MAX_DROPS, p.rain || 1000);
    this.maxRipples = quality === 'low' ? 22 : quality === 'medium' ? 40 : MAX_RIPPLES;
  }

  _buildRain() {
    const n = MAX_DROPS;
    const pos = new Float32Array(n * 6);
    this._drop = new Float32Array(n * 4); // x, y, z, speed
    const rng = mulberry32(2024);
    for (let i = 0; i < n; i++) {
      this._drop[i * 4] = (rng() - 0.5) * 58;
      this._drop[i * 4 + 1] = rng() * 26;
      this._drop[i * 4 + 2] = (rng() - 0.5) * 58;
      this._drop[i * 4 + 3] = 18 + rng() * 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.rainMat = new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.0, depthWrite: false, fog: false, toneMapped: false });
    this.rain = new THREE.LineSegments(geo, this.rainMat);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.group.add(this.rain);

    // splash droplets (soft round sprites) near the ground around the camera
    const sp = new Float32Array(MAX_SPLASH * 3);
    this._splash = new Float32Array(MAX_SPLASH * 4); // x, z, life, maxLife
    for (let i = 0; i < MAX_SPLASH; i++) {
      this._splash[i * 4] = (rng() - 0.5) * 48;
      this._splash[i * 4 + 1] = (rng() - 0.5) * 48;
      this._splash[i * 4 + 2] = rng() * 0.5;
      this._splash[i * 4 + 3] = 0.26 + rng() * 0.2;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage));
    const splashTex = makeGlowTexture(64, 'rgba(232,246,255,0.95)', 'rgba(190,224,255,0)');
    this.splashMat = new THREE.PointsMaterial({
      map: splashTex, color: 0xe4f3ff, size: 0.26, transparent: true, opacity: 0.0, depthWrite: false,
      sizeAttenuation: true, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    this.splash = new THREE.Points(sg, this.splashMat);
    this.splash.frustumCulled = false;
    this.splash.visible = false;
    this.group.add(this.splash);
  }

  /** Expanding ripple rings where raindrops hit the ground. */
  _buildRipples() {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const tex = makeRippleTexture();
    this.rippleMat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, opacity: 0.0, toneMapped: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true,
    });
    this.rippleMesh = new THREE.InstancedMesh(geo, this.rippleMat, MAX_RIPPLES);
    this.rippleMesh.frustumCulled = false;
    this.rippleMesh.renderOrder = 4;
    this.rippleMesh.name = 'RainRipples';
    this.rippleMesh.visible = false;
    this._ripples = Array.from({ length: MAX_RIPPLES }, () => ({ age: 1, life: 0.5, x: 0, z: 0, size: 1 }));
    this._rippleCursor = 0;
    this._rippleAcc = 0;
    this._rippleDummy = new THREE.Object3D();
    this._rippleCol = new THREE.Color();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_RIPPLES; i++) {
      this.rippleMesh.setMatrixAt(i, zero);
      this.rippleMesh.setColorAt(i, this._rippleCol.setRGB(0, 0, 0));
    }
    this.rippleMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.rippleMesh);
  }

  _buildPuddles() {
    const rng = mulberry32(9001);
    const spots = [];
    // city streets: scatter along the grid streets (in the asphalt lanes)
    const S = STREETS;
    for (let k = 0; k < 46; k++) {
      const along = (rng() - 0.5) * 200;
      const st = S[Math.floor(rng() * S.length)];
      const off = (rng() * 2 - 1) * (ROAD_HALF - 1.6);
      if (rng() < 0.5) spots.push([along, st + off]);
      else spots.push([st + off, along]);
    }
    // outer district road puddles
    for (let k = 0; k < 22; k++) {
      const zr = OUTER.roadsH[Math.floor(rng() * OUTER.roadsH.length)];
      const x = 190 + rng() * 92;
      spots.push([x, zr + (rng() * 2 - 1) * 3.4]);
    }
    for (let k = 0; k < 14; k++) {
      const xr = OUTER.roadsV[Math.floor(rng() * OUTER.roadsV.length)];
      const z = -54 + rng() * 250;
      spots.push([xr + (rng() * 2 - 1) * 3.4, z]);
    }
    this.puddleMat = new THREE.MeshStandardMaterial({
      color: 0x1b2c44,
      roughness: 0.025,
      metalness: 0.9,
      envMapIntensity: 1.9,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const geo = new THREE.CircleGeometry(1, 20);
    geo.rotateX(-Math.PI / 2);
    this.puddles = new THREE.InstancedMesh(geo, this.puddleMat, spots.length);
    const dummy = new THREE.Object3D();
    spots.forEach(([x, z], i) => {
      const sx = 0.9 + rng() * 1.9;
      const sz = 0.6 + rng() * 1.1;
      dummy.position.set(x, 0.048, z);
      dummy.rotation.set(0, rng() * TAU, 0);
      dummy.scale.set(sx, 1, sz);
      dummy.updateMatrix();
      this.puddles.setMatrixAt(i, dummy.matrix);
    });
    this.puddles.instanceMatrix.needsUpdate = true;
    this.puddles.renderOrder = 2;
    this.puddles.visible = false;
    this.puddles.frustumCulled = false;
    this.group.add(this.puddles);
  }

  _spawnRipple(x, z, size = 1) {
    const r = this._ripples[this._rippleCursor];
    this._rippleCursor = (this._rippleCursor + 1) % Math.max(1, this.maxRipples);
    r.age = 0;
    r.life = 0.42 + Math.random() * 0.3;
    r.x = x;
    r.z = z;
    r.size = size;
  }

  /** Called each frame with the weather state from SkySystem. */
  update(dt, elapsed, camera, { rain = 0, wetness = 0, wind = 0.6, storm = 0 } = {}) {
    this.time += dt;
    const targetRain = Math.min(1.6, rain);
    this.rainLevel += (targetRain - this.rainLevel) * Math.min(1, dt * 1.6);
    this.wetLevel += (Math.min(1, wetness) - this.wetLevel) * Math.min(1, dt * 2.4);
    const rv = this.rainLevel;

    // ---- wet PBR response on roads / paving / roofs (MaterialLibrary) ----
    this._wetT += dt;
    if (this._wetT > 0.06) {
      this._wetT = 0;
      MAT.setWetness(this.wetLevel);
    }

    const cx = camera.position.x;
    const cz = camera.position.z;
    const heavy = Math.min(1, rv);
    const visible = rv > 0.03;
    this.rain.visible = visible;
    this.splash.visible = visible && rv > 0.2;
    this.rippleMesh.visible = visible && rv > 0.15;

    if (visible) {
      this.rainMat.opacity = Math.min(0.88, 0.64 * rv);
      this.splashMat.opacity = Math.min(0.75, 0.55 * rv);
      this.rippleMat.opacity = Math.min(0.55, 0.42 * rv);
      const n = Math.floor(this.maxDrops * (0.4 + 0.6 * heavy));
      const pos = this.rain.geometry.attributes.position.array;
      const drop = this._drop;
      const half = 23;
      const fall = 1 + storm * 0.28;
      const windX = wind * 3.1;
      for (let i = 0; i < MAX_DROPS; i++) {
        if (i >= n) {
          if (i === n) {
            // only clear the tail once when n shrinks
            for (let k = n; k < Math.min(MAX_DROPS, n + 8); k++) {
              pos[k * 6 + 1] = -50; pos[k * 6 + 4] = -50;
            }
          }
          continue;
        }
        let x = drop[i * 4];
        let y = drop[i * 4 + 1] - drop[i * 4 + 3] * fall * dt;
        let z = drop[i * 4 + 2];
        x += windX * dt;
        if (y < 0) {
          if (i % 5 === 0 && this.rippleMesh.visible) {
            const wx = cx + x, wz = cz + z;
            if (Math.abs(wx) < 380 && Math.abs(wz) < 380 && Math.random() < 0.55) this._spawnRipple(wx, wz, 0.7 + Math.random() * 0.6);
          }
          y = 22 + Math.random() * 4;
          x = (Math.random() - 0.5) * half * 2;
          z = (Math.random() - 0.5) * half * 2;
        }
        if (x > half) x -= half * 2; else if (x < -half) x += half * 2;
        drop[i * 4] = x; drop[i * 4 + 1] = y; drop[i * 4 + 2] = z;
        const wx = cx + x;
        const wz = cz + z;
        const len = (0.85 + rv * 0.6) * (1 + storm * 0.25);
        pos[i * 6] = wx; pos[i * 6 + 1] = y; pos[i * 6 + 2] = wz;
        pos[i * 6 + 3] = wx - windX * 0.04; pos[i * 6 + 4] = y - len; pos[i * 6 + 5] = wz;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;

      // splash droplets
      const sp = this.splash.geometry.attributes.position.array;
      const spl = this._splash;
      const activeSplash = Math.floor(MAX_SPLASH * Math.min(1, 0.4 + rv * 0.6));
      for (let i = 0; i < activeSplash; i++) {
        spl[i * 4 + 2] += dt;
        if (spl[i * 4 + 2] > spl[i * 4 + 3]) {
          spl[i * 4 + 2] = 0;
          spl[i * 4] = (Math.random() - 0.5) * 48;
          spl[i * 4 + 1] = (Math.random() - 0.5) * 48;
        }
        const lf = spl[i * 4 + 2] / spl[i * 4 + 3];
        sp[i * 3] = cx + spl[i * 4];
        sp[i * 3 + 1] = 0.09 + lf * 0.22;
        sp[i * 3 + 2] = cz + spl[i * 4 + 1];
      }
      for (let i = activeSplash; i < MAX_SPLASH; i++) sp[i * 3 + 1] = -50;
      this.splash.geometry.attributes.position.needsUpdate = true;

      // expanding ground ripples
      if (this.rippleMesh.visible) {
        this._rippleAcc += dt * (26 + 30 * heavy);
        let guard = 0;
        while (this._rippleAcc >= 1 && guard++ < 4) {
          this._rippleAcc -= 1;
          this._spawnRipple(cx + (Math.random() - 0.5) * 42, cz + (Math.random() - 0.5) * 42, 0.7 + Math.random() * 0.8);
        }
        const d = this._rippleDummy;
        const col = this._rippleCol;
        for (let i = 0; i < MAX_RIPPLES; i++) {
          const r = this._ripples[i];
          if (i >= this.maxRipples) { d.position.set(0, -50, 0); d.scale.setScalar(0.0001); d.updateMatrix(); this.rippleMesh.setMatrixAt(i, d.matrix); continue; }
          if (r.age >= r.life) { d.position.set(0, -50, 0); d.scale.setScalar(0.0001); d.updateMatrix(); this.rippleMesh.setMatrixAt(i, d.matrix); col.setRGB(0, 0, 0); this.rippleMesh.setColorAt(i, col); continue; }
          r.age += dt;
          const t = Math.min(1, r.age / r.life);
          const scale = (0.25 + t * 1.5) * r.size;
          d.position.set(r.x, 0.062, r.z);
          d.rotation.set(0, 0, 0);
          d.scale.set(scale, 1, scale);
          d.updateMatrix();
          this.rippleMesh.setMatrixAt(i, d.matrix);
          const fade = (1 - t) * (0.55 + 0.45 * heavy);
          col.setRGB(0.62 * fade, 0.8 * fade, 1.0 * fade);
          this.rippleMesh.setColorAt(i, col);
        }
        this.rippleMesh.instanceMatrix.needsUpdate = true;
        if (this.rippleMesh.instanceColor) this.rippleMesh.instanceColor.needsUpdate = true;
      }
    }

    // ---- puddles: fill with rain, dry slowly ----
    const pv = this.wetLevel > 0.04;
    this.puddles.visible = pv;
    if (pv) {
      this.puddleMat.opacity = Math.min(0.86, 0.1 + this.wetLevel * 0.76);
      // faint shimmer from falling drops
      this.puddleMat.roughness = 0.025 + Math.sin(this.time * 7.3) * 0.008 + rv * 0.02;
    }
  }
}
