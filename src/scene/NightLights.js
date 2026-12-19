import * as THREE from 'three';
import { mulberry32, TAU } from '../utils/math.js';
import { makeNeonTexture, makeGlowTexture } from './textures.js';

const LIT_COLORS = [0xffd98a, 0xffe8b0, 0xffc56b, 0xfff3d1, 0xfff0c2, 0xa9d4ff];
const _dummy = new THREE.Object3D();
const _col = new THREE.Color();
const _black = new THREE.Color(0x000000);

/**
 * Night-time lighting: randomly lit windows on every building facade (one
 * InstancedMesh, aligned to the facade atlas window grid), glowing street
 * lamps (shared emissive material) and neon signs around town.
 */
export class NightLights {
  constructor(scene, cityGrid, palette, outerWorld) {
    this.scene = scene;
    this.cityGrid = cityGrid;
    this.palette = palette;
    this.outer = outerWorld;
    this.group = new THREE.Group();
    this.group.name = 'NightLights';
    scene.add(this.group);
    this.time = 0;
    this.toggleT = 0;
    this._buildWindows();
    this._buildNeon();
    this._buildLightPools();
    this._dayGlow = palette.emissiveWarm.emissiveIntensity;
    this.update(0.016, { night: 0, daylight: 1 }, 0);
  }

  _buildWindows() {
    const rng = mulberry32(6161);
    const list = [];
    const pushWin = (b, face, uc, vc, wc, hc, colorHex, p, big = false) => {
      // canvas coords (256 x 384) → world on the given face
      const faceW = face.w;
      const ox = (uc / 256 - 0.5) * faceW;
      const oy = b.baseY + (1 - vc / 384) * b.h;
      const sw = (wc / 256) * faceW;
      const sh = (hc / 384) * b.h;
      if (sw <= 0.02 || sh <= 0.02) return;
      list.push({ b, face, ox, oy, sw, sh, colorHex, lit: rng() < p, big });
    };

    const addFace = (b, faceKind, faceW, isSide, prob, towerSkip) => {
      const groundFrac = b.shop ? 0.4 : 0.28;
      const groundC = 384 * groundFrac;
      const top = 22;
      const cols = isSide ? Math.max(2, b.cols - 1) : b.cols;
      const height = isSide ? 384 - groundC - top - 8 : 384 - groundC - top - 16;
      const upperFloors = Math.max(1, b.floors - 1);
      const floorH = height / upperFloors;
      const margin = 16;
      const usable = 256 - margin * 2;
      const cellW = usable / cols;
      const face = { kind: faceKind, w: faceW, d: b.d };
      for (let f = 0; f < upperFloors; f++) {
        const y0 = top + f * floorH;
        if (b.style === 'office') {
          const wx = 12, ww = 232;
          const wh = Math.min(floorH * 0.56, 44);
          const wy = y0 + (floorH - wh) / 2;
          const n = cols + 1;
          for (let k = 0; k < n; k++) {
            if (towerSkip && rng() > 0.5) continue;
            const sx = wx + (ww / n) * k + 4;
            pushWin(b, face, sx + (ww / n - 8) / 2, wy + wh / 2, ww / n - 8, wh * 0.86, LIT_COLORS[Math.floor(rng() * LIT_COLORS.length)], prob);
          }
        } else {
          for (let c = 0; c < cols; c++) {
            if (towerSkip && rng() > 0.5) continue;
            const ww = Math.min(40, cellW * 0.56);
            const wh = Math.min(floorH * 0.56, 58);
            const wx = margin + cellW * (c + 0.5) - ww / 2;
            const wy = y0 + (floorH - wh) * 0.52;
            pushWin(b, face, wx + ww / 2, wy + wh / 2, ww * 0.88, wh * 0.9, LIT_COLORS[Math.floor(rng() * LIT_COLORS.length)], prob);
          }
        }
      }
      // Ground-floor shop window (only on the street-facing front)
      if (!isSide && b.shop && !b.tower) {
        const wy = 384 - groundC + groundC * 0.22;
        const wh = groundC * 0.46;
        pushWin(b, face, 104, wy + wh / 2, 124, wh, 0xffd08a, 0.86, true);
      }
    };

    for (const b of this.cityGrid.buildings) {
      const prob = b.tower ? 0.4 : 0.46;
      addFace(b, 'front', b.w, false, prob, b.tower);
      addFace(b, 'right', b.d, true, prob * 0.92, b.tower);
      addFace(b, 'left', b.d, true, prob * 0.92, b.tower);
      if (!b.tower) addFace(b, 'back', b.w, true, prob * 0.8, false);
    }

    const count = list.length;
    this.winData = list;
    const geo = new THREE.PlaneGeometry(1, 1);
    this.winMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.6, 2.6, 2.6), transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.FrontSide, fog: true,
    });
    this.winMesh = new THREE.InstancedMesh(geo, this.winMat, count);
    this.winMesh.frustumCulled = false;
    this.winMesh.renderOrder = 4;
    this.winMesh.name = 'LitWindows';
    const cy = Math.cos;
    const sy = Math.sin;
    for (let i = 0; i < count; i++) {
      const it = list[i];
      const b = it.b;
      const face = it.face;
      const c = cy(b.yaw), s = sy(b.yaw);
      let lx = 0, lz = 0, ry = 0;
      if (face.kind === 'front') { lx = it.ox; lz = b.d / 2 + 0.045; ry = 0; }
      else if (face.kind === 'back') { lx = -it.ox; lz = -b.d / 2 - 0.045; ry = Math.PI; }
      else if (face.kind === 'right') { lx = b.w / 2 + 0.045; lz = -it.ox; ry = Math.PI / 2; }
      else { lx = -b.w / 2 - 0.045; lz = it.ox; ry = -Math.PI / 2; }
      const wx = b.x + lx * c + lz * s;
      const wz = b.z - lx * s + lz * c;
      _dummy.position.set(wx, it.oy, wz);
      _dummy.rotation.set(0, b.yaw + ry, 0);
      _dummy.scale.set(it.sw, it.sh, 1);
      _dummy.updateMatrix();
      this.winMesh.setMatrixAt(i, _dummy.matrix);
      _col.setHex(it.lit ? it.colorHex : 0x000000);
      this.winMesh.setColorAt(i, _col);
    }
    this.winMesh.instanceMatrix.needsUpdate = true;
    if (this.winMesh.instanceColor) this.winMesh.instanceColor.needsUpdate = true;
    this.group.add(this.winMesh);
  }

  _buildNeon() {
    this.neons = [];
    const defs = [
      // text, sub, color, bg, x, y, z, ry, w, h
      ['电玩城', 'ARCADE · 24H', '#ff5ad1', '#1b0f2e', -85, 8.6, -74.5, 0, 8.5, 2.1],
      ['星光影院', 'CINEMA', '#5ce1ff', '#0f1b2e', 55.2, 11.2, 41.3, 0, 7.6, 1.9],
      ['BAR', 'COCKTAILS', '#ff4d6d', '#220d18', 24.2, 7.4, -7.2, 0, 4.2, 1.5],
      ['HOTEL', '滨海旅馆', '#ffd166', '#1a1408', 285.2, 8.2, 70, -Math.PI / 2, 5.6, 1.6],
      ['OPEN', '便利店', '#7dffb2', '#0c1e16', 21, 4.6, 41.35, Math.PI, 3.2, 1.1],
      ['SEAFOOD', '海鲜大排档', '#ff9a3c', '#1c1008', 285.3, 6.4, 150, -Math.PI / 2, 6.2, 1.6],
      ['HARBOR', 'PORT · 港口', '#4dd8ff', '#081a26', 291.8, 16.2, -10, -Math.PI / 2, 8.4, 2.0],
      ['MOTEL', '汽车旅馆', '#ff6ad5', '#1a0c22', 285.2, 7.2, 214, -Math.PI / 2, 4.8, 1.4],
      ['KARAOKE', 'KTV', '#c08bff', '#140b26', -24.5, 7.6, 41.3, 0, 5.0, 1.5],
      ['PIZZA', '披萨屋', '#ff7b54', '#1e0f0a', 21.2, 7.0, -7.3, 0, 4.4, 1.4],
      ['REPAIR', '修车厂 · 改装', '#ffb347', '#1a1206', 256, 9.4, -26.8, 0, 6.4, 1.7],
      ['SUSHI', '寿司屋', '#ff8fb3', '#1e0c14', 12.8, 6.6, 41.35, Math.PI, 3.8, 1.2],
    ];
    for (const [text, sub, color, bg, x, y, z, ry, w, h] of defs) {
      const tex = makeNeonTexture({ text, sub, color, bg, w: 512, h: 160 });
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, side: THREE.DoubleSide });
      mat.color.setRGB(3.0, 3.0, 3.0);
      const glowMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, toneMapped: false, depthWrite: false, side: THREE.DoubleSide });
      glowMat.color.setRGB(3.2, 3.2, 3.2);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.18, h * 1.5), glowMat);
      glow.position.set(x, y, z);
      glow.rotation.y = ry;
      glow.translateZ(-0.05);
      mesh.renderOrder = 5;
      glow.renderOrder = 5;
      this.group.add(glow, mesh);
      this.neons.push({ mesh, glow, mat, glowMat, phase: Math.random() * TAU });
    }
  }

  /** Warm pools of light under every street lamp (1 InstancedMesh, additive). */
  _buildLightPools() {
    const pts = this.cityGrid.glowPoints || [];
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const tex = makeGlowTexture(128, 'rgba(255,214,140,0.85)', 'rgba(255,180,90,0)');
    this.poolMat = new THREE.MeshBasicMaterial({
      map: tex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const n = Math.max(1, pts.length);
    this.lightPools = new THREE.InstancedMesh(geo, this.poolMat, n);
    this.lightPools.frustumCulled = false;
    this.lightPools.renderOrder = 3;
    this.lightPools.name = 'LampLightPools';
    this.lightPools.visible = false;
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const p = pts[i] || { x: 0, y: 0, z: 0 };
      d.position.set(p.x, 0.26, p.z);
      d.rotation.set(0, (i * 1.7) % TAU, 0);
      d.scale.set(9.5, 1, 9.5);
      d.updateMatrix();
      this.lightPools.setMatrixAt(i, d.matrix);
      c.setHex(i % 3 === 0 ? 0xffd7a0 : 0xffe6c0);
      this.lightPools.setColorAt(i, c);
    }
    this.lightPools.instanceMatrix.needsUpdate = true;
    if (this.lightPools.instanceColor) this.lightPools.instanceColor.needsUpdate = true;
    this.group.add(this.lightPools);
  }

  update(dt, sky, elapsed, lightPoolsEnabled = true) {
    const nightK = sky?.night ?? 0;
    const vis = nightK > 0.04;
    // windows
    this.winMesh.visible = vis;
    if (vis) {
      this.winMat.opacity = Math.min(1, nightK * 0.95);
      this.toggleT -= dt;
      if (this.toggleT <= 0) {
        this.toggleT = 2.6 + Math.random() * 3.2;
        // toggle a small random subset of windows so the city feels alive
        const list = this.winData;
        const n = list.length;
        const flips = Math.min(90, Math.floor(n * 0.025));
        for (let k = 0; k < flips; k++) {
          const i = Math.floor(Math.random() * n);
          const it = list[i];
          it.lit = !it.lit;
          _col.setHex(it.lit ? it.colorHex : 0x000000);
          this.winMesh.setColorAt(i, _col);
        }
        this.winMesh.instanceColor.needsUpdate = true;
      }
    }
    // street lamps brighten at night, dim by day
    const lampMat = this.palette.emissiveWarm;
    lampMat.emissiveIntensity = 0.75 + nightK * 2.8;
    // additive halos around the lamp heads + warm pools on the ground below
    if (this.cityGrid.lampGlowMat) {
      this.cityGrid.lampGlowMat.opacity = 0.16 + nightK * 0.62;
      this.cityGrid.lampGlowMat.size = 2.2 + nightK * 1.1;
    }
    if (this.lightPools) {
      this.lightPools.visible = lightPoolsEnabled && nightK > 0.1;
      if (this.lightPools.visible) this.poolMat.opacity = Math.min(0.5, nightK * 0.46) * (0.85 + 0.15 * Math.sin(elapsed * 1.3));
    }
    // neon
    for (const n of this.neons) {
      if (vis) {
        const flick = 0.88 + 0.12 * Math.sin(elapsed * 9 + n.phase) * (Math.random() < 0.02 ? 0.2 : 1);
        n.mat.opacity = Math.min(1, nightK * 1.05) * flick;
        n.glowMat.opacity = nightK * 0.55 * flick;
      } else {
        n.mat.opacity = 0;
        n.glowMat.opacity = 0;
      }
    }
  }
}
