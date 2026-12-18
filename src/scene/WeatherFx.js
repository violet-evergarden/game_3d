import * as THREE from 'three';
import { mulberry32, TAU } from '../utils/math.js';
import { STREETS, ROAD_HALF } from '../game/cityLayout.js';
import { OUTER } from '../game/outerZones.js';

/**
 * Dynamic weather effects: rain streaks around the camera, splashes, and
 * reflective puddles on the roads that fill up while it rains and dry out.
 */
export class WeatherFx {
  constructor(scene, { quality = 'high' } = {}) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'WeatherFx';
    scene.add(this.group);
    this.time = 0;
    this.maxDrops = quality === 'low' ? 420 : quality === 'medium' ? 700 : 1000;
    this._buildRain();
    this._buildPuddles();
    this.rainLevel = 0;
    this.wetLevel = 0;
  }

  _buildRain() {
    const n = this.maxDrops;
    const pos = new Float32Array(n * 6);
    this._drop = new Float32Array(n * 4); // x, y, z, speed
    const rng = mulberry32(2024);
    for (let i = 0; i < n; i++) {
      this._drop[i * 4] = (rng() - 0.5) * 54;
      this._drop[i * 4 + 1] = rng() * 24;
      this._drop[i * 4 + 2] = (rng() - 0.5) * 54;
      this._drop[i * 4 + 3] = 17 + rng() * 9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainMat = new THREE.LineBasicMaterial({ color: 0xb9dcff, transparent: true, opacity: 0.0, depthWrite: false, fog: false });
    this.rain = new THREE.LineSegments(geo, this.rainMat);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.group.add(this.rain);
    // small splash points near the ground around the camera
    const sn = Math.floor(n / 5);
    const sp = new Float32Array(sn * 3);
    this._splash = new Float32Array(sn * 4); // x, z, life, maxLife
    for (let i = 0; i < sn; i++) {
      this._splash[i * 4] = (rng() - 0.5) * 44;
      this._splash[i * 4 + 1] = (rng() - 0.5) * 44;
      this._splash[i * 4 + 2] = rng() * 0.5;
      this._splash[i * 4 + 3] = 0.32 + rng() * 0.2;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.splashMat = new THREE.PointsMaterial({ color: 0xd7ecff, size: 0.16, transparent: true, opacity: 0.0, depthWrite: false, sizeAttenuation: true });
    this.splash = new THREE.Points(sg, this.splashMat);
    this.splash.frustumCulled = false;
    this.splash.visible = false;
    this.group.add(this.splash);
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
      color: 0x1d2f47,
      roughness: 0.04,
      metalness: 0.92,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const geo = new THREE.CircleGeometry(1, 18);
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

  /** Called each frame with the weather state from SkySystem. */
  update(dt, elapsed, camera, { rain = 0, wetness = 0, wind = 0.6, storm = 0 } = {}) {
    this.time += dt;
    const targetRain = Math.min(1.6, rain);
    this.rainLevel += (targetRain - this.rainLevel) * Math.min(1, dt * 1.6);
    this.wetLevel += (Math.min(1, wetness) - this.wetLevel) * Math.min(1, dt * 1.2);
    const rv = this.rainLevel;
    // ---- rain streaks ----
    const visible = rv > 0.03;
    this.rain.visible = visible;
    this.splash.visible = visible && rv > 0.2;
    if (visible) {
      this.rainMat.opacity = Math.min(0.62, 0.38 * rv);
      this.splashMat.opacity = Math.min(0.7, 0.5 * rv);
      const cx = camera.position.x;
      const cz = camera.position.z;
      const heavy = Math.min(1, rv);
      const n = Math.floor(this.maxDrops * (0.35 + 0.65 * heavy));
      const pos = this.rain.geometry.attributes.position.array;
      const drop = this._drop;
      const half = 27;
      const fall = 1 + storm * 0.25;
      const windX = wind * 2.6;
      for (let i = 0; i < this.maxDrops; i++) {
        if (i >= n) {
          pos[i * 6] = 0; pos[i * 6 + 1] = -50; pos[i * 6 + 2] = 0;
          pos[i * 6 + 3] = 0; pos[i * 6 + 4] = -50; pos[i * 6 + 5] = 0;
          continue;
        }
        let x = drop[i * 4];
        let y = drop[i * 4 + 1] - drop[i * 4 + 3] * fall * dt;
        let z = drop[i * 4 + 2];
        x += windX * dt;
        if (y < 0) {
          y = 20 + Math.random() * 4;
          x = (Math.random() - 0.5) * half * 2;
          z = (Math.random() - 0.5) * half * 2;
        }
        if (x > half) x -= half * 2; else if (x < -half) x += half * 2;
        drop[i * 4] = x; drop[i * 4 + 1] = y; drop[i * 4 + 2] = z;
        const wx = cx + x;
        const wz = cz + z;
        const len = 0.65 + rv * 0.35;
        pos[i * 6] = wx; pos[i * 6 + 1] = y; pos[i * 6 + 2] = wz;
        pos[i * 6 + 3] = wx - windX * 0.035; pos[i * 6 + 4] = y - len; pos[i * 6 + 5] = wz;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      // splashes
      const sp = this.splash.geometry.attributes.position.array;
      const spl = this._splash;
      const sn = spl.length / 4;
      for (let i = 0; i < sn; i++) {
        spl[i * 4 + 2] += dt;
        if (spl[i * 4 + 2] > spl[i * 4 + 3]) {
          spl[i * 4 + 2] = 0;
          spl[i * 4] = (Math.random() - 0.5) * 46;
          spl[i * 4 + 1] = (Math.random() - 0.5) * 46;
        }
        const lf = spl[i * 4 + 2] / spl[i * 4 + 3];
        sp[i * 3] = cx + spl[i * 4];
        sp[i * 3 + 1] = 0.1 + lf * 0.16;
        sp[i * 3 + 2] = cz + spl[i * 4 + 1];
      }
      this.splash.geometry.attributes.position.needsUpdate = true;
    }
    // ---- puddles ----
    const pv = this.wetLevel > 0.04;
    this.puddles.visible = pv;
    if (pv) this.puddleMat.opacity = Math.min(0.82, 0.12 + this.wetLevel * 0.72);
  }
}
