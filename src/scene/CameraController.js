import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../utils/math.js';
import { polarXZ } from '../game/constants.js';

const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _chasePos = new THREE.Vector3();
const _chaseLook = new THREE.Vector3();
const _overPos = new THREE.Vector3();
const _overLook = new THREE.Vector3();
const _tmp = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/**
 * Handles the menu hero orbit, the third-person chase camera and the toggleable
 * overhead view, with smooth damping, speed FOV kicks, zoom and collision shake.
 */
export class CameraController {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'menu'; // 'menu' | 'chase'
    this.overhead = false;
    this.overheadBlend = 0;
    this.zoom = 1;

    this.followAngle = 0;
    this.followRadius = 17.9;
    this.followSpeed = 8.6;
    this.boostVis = 0;
    this.steerVis = 0;

    this.curPos = new THREE.Vector3(0, 12, 34);
    this.curLook = new THREE.Vector3(0, 2, 0);
    this.curFov = 54;
    this.curRoll = 0;

    this.shake = 0;
    this.time = 0;
    this.menuTime = 0;
    this._snapNext = true;
    this._menuSnap = true;
    this._hasState = false;
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    if (mode === 'menu') {
      this.menuTime = 0;
      this._menuSnap = true;
      this.overhead = false;
      this.overheadBlend = 0;
    }
    if (mode === 'chase') {
      // Snap the logical follow point to the player but keep the physical camera
      // where it is so the view swoops smoothly into the chase position.
      this._snapFollow = true;
    }
  }

  /** Called when a new run starts: snap follow and optionally the physical camera. */
  resetChase(state, hard = false) {
    this._snapFollow = true;
    this.overhead = false;
    this.overheadBlend = 0;
    this.shake = 0;
    this.mode = 'chase';
    if (hard && state) {
      this._updateFollow(state, 0, true);
      this._computeDesired(state, 1 / 60, true);
      this.curPos.copy(_desiredPos);
      this.curLook.copy(_desiredLook);
      this.curFov = this._targetFov;
      this._snapNext = false;
    }
  }

  toggleView() {
    this.overhead = !this.overhead;
    return this.overhead;
  }

  setOverhead(value) {
    this.overhead = Boolean(value);
  }

  zoomBy(deltaY, amount = 0.0009) {
    this.zoom = clamp(this.zoom + deltaY * amount, 0.78, 1.34);
  }

  addShake(amount) {
    this.shake = Math.min(1.35, this.shake + amount);
  }

  _updateFollow(state, dt, snap = false) {
    if (snap || this._snapFollow || !this._hasState) {
      this.followAngle = state.angle;
      this.followRadius = state.radius;
      this.followSpeed = state.speed;
      this._snapFollow = false;
    } else {
      this.followAngle = damp(this.followAngle, state.angle, 12, dt);
      this.followRadius = damp(this.followRadius, state.radius, 8.5, dt);
      this.followSpeed = damp(this.followSpeed, state.speed, 5.5, dt);
    }
    this.boostVis = damp(this.boostVis, state.boost || 0, 6, dt);
    this.steerVis = damp(this.steerVis, state.steer || 0, 8, dt);
    this._hasState = true;
  }

  _computeDesired(state, dt, snap = false) {
    const aspect = state.aspect || 1;
    // Matches the CSS mobile breakpoint: bottom-sheet menu + upper-centre hero.
    const portrait = window.innerWidth <= 720 && window.innerHeight > window.innerWidth;

    if (this.mode === 'menu') {
      // Hero orbit around the cycling pelican.
      const angle = state.angle;
      const radius = state.radius;
      const t = this.menuTime;
      const portrait = window.innerWidth <= 720 && window.innerHeight > window.innerWidth;
      const ahead = portrait ? 0.5 + Math.sin(t * 0.21) * 0.1 : 0.37 + Math.sin(t * 0.23) * 0.11;
      const lateral = portrait ? 0.8 + Math.sin(t * 0.17) * 0.4 : 1.9 + Math.sin(t * 0.19) * 0.55;
      const camR = radius + lateral;
      const px = Math.cos(angle) * radius;
      const pz = -Math.sin(angle) * radius;
      const cx = Math.cos(angle + ahead) * camR;
      const cz = -Math.sin(angle + ahead) * camR;
      let dx = cx - px;
      let dz = cz - pz;
      const hd = Math.hypot(dx, dz) || 1;
      dx /= hd;
      dz /= hd;
      const narrow = !portrait && aspect < 1.15;
      const baseFov = portrait ? 55 : 46;
      const distH = (portrait ? 6.2 : narrow ? 7.05 : 5.85) * this.zoom;
      const camY = (portrait ? 2.75 : 2.42) + Math.sin(t * 0.3) * (portrait ? 0.18 : 0.2);
      _desiredPos.set(px + dx * distH, camY, pz + dz * distH);

      // Horizontal forward vector camera → pelican
      _fwd.set(px - _desiredPos.x, 0, pz - _desiredPos.z).normalize();
      _right.crossVectors(_fwd, _up).normalize();
      // In menu mode the camera sits a little ahead of the rider, so use the
      // rider's chest (not the camera) as the screen-space anchor.
      _desiredLook.set(px, 1.92, pz);
      if (portrait) {
        _desiredLook.y -= 1.0;
      } else {
        // Shift the composition by a fixed fraction of the view width so the
        // pelican always sits around 64% from the left — room for the left-side
        // menu and no cropping on narrow/portrait tablets.
        const halfW = distH * Math.tan((baseFov * Math.PI) / 360) * aspect;
        _desiredLook.addScaledVector(_right, -0.28 * halfW);
        _desiredLook.y -= 0.08;
      }
      this._targetFov = baseFov;
      this._rollTarget = 0;
      return;
    }

    // --- Chase camera ---
    const angle = this.followAngle;
    const r = this.followRadius;
    const sp = clamp((this.followSpeed - 6) / (17 - 6), 0, 1.25);
    const dist = (8.5 + sp * 1.9) * this.zoom;
    const behindAngle = dist / Math.max(13.5, r);
    const camA = angle - behindAngle;
    const camR = lerp(r, 18.4, 0.24) + this.steerVis * 0.28;
    const jumpY = state.jumpY || 0;
    const camH = (4.35 + sp * 0.8) * (0.86 + 0.14 * this.zoom) + jumpY * 0.2;
    polarXZ(camA, camR, camH, _chasePos);

    const ahead = (3.3 + sp * 2.7 + this.boostVis * 1.0) / Math.max(13, r);
    const lookR = lerp(r, 16.8, 0.2) + this.steerVis * 0.55;
    polarXZ(angle + ahead, lookR, 1.75 + sp * 0.25 + jumpY * 0.3, _chaseLook);

    _desiredPos.copy(_chasePos);
    _desiredLook.copy(_chaseLook);

    const fovChase = 55 + sp * 6.5 + this.boostVis * 8.5 + (portrait ? 5 : 0);
    let fov = fovChase;
    let roll = -(0.012 + sp * 0.012) + this.steerVis * 0.045;

    if (this.overhead) {
      // Overhead: fit the whole roundabout nicely for any aspect ratio.
      const fovOver = 46;
      const tanH = Math.tan((fovOver * Math.PI) / 360);
      let baseH;
      // Frame the roundabout, Ring Avenue and the outer shopping row together.
      if (aspect >= 1) baseH = Math.max(118, 62 / (tanH * aspect));
      else baseH = 24.5 / aspect / tanH;
      baseH = Math.max(62, baseH);
      const oh = baseH * (0.84 + 0.16 * this.zoom) * this.zoom;
      _overPos.set(0, oh, oh * 0.27);
      _overLook.set(0, 0.6, 1.4);
      const b = smoothstep(0, 1, this.overheadBlend);
      _desiredPos.lerpVectors(_chasePos, _overPos, b);
      _desiredLook.lerpVectors(_chaseLook, _overLook, b);
      fov = lerp(fovChase, fovOver, b);
      roll *= 1 - b;
    }

    this._targetFov = fov;
    this._rollTarget = roll;
  }

  update(dt, state) {
    this.time += dt;
    this.menuTime += dt;
    this.overheadBlend = damp(this.overheadBlend, this.overhead ? 1 : 0, 3.8, dt);
    this.shake = damp(this.shake, 0, 5.2, dt);
    this._updateFollow(state, dt);

    const snap = this._snapNext;
    this._computeDesired(state, dt, snap);

    if (snap) {
      this.curPos.copy(_desiredPos);
      this.curLook.copy(_desiredLook);
      this.curFov = this._targetFov;
      this.curRoll = this._rollTarget;
      this._snapNext = false;
    } else {
      const posLambda = this.mode === 'menu' ? 4.2 : 15;
      const lookLambda = this.mode === 'menu' ? 5.2 : 14;
      const kPos = 1 - Math.exp(-posLambda * dt);
      const kLook = 1 - Math.exp(-lookLambda * dt);
      this.curPos.lerp(_desiredPos, kPos);
      this.curLook.lerp(_desiredLook, kLook);
      this.curFov = damp(this.curFov, this._targetFov, 4.5, dt);
      this.curRoll = damp(this.curRoll, this._rollTarget ?? 0, 7, dt);
    }

    const cam = this.camera;
    cam.position.copy(this.curPos);
    if (this.shake > 0.002) {
      const t = this.time;
      const s = this.shake;
      cam.position.x += (Math.sin(t * 61.3) + Math.sin(t * 37.1) * 0.6) * 0.16 * s;
      cam.position.y += (Math.sin(t * 53.7 + 1.3) + Math.sin(t * 29.4) * 0.5) * 0.14 * s;
      cam.position.z += Math.sin(t * 47.9 + 2.1) * 0.12 * s;
    }
    // Subtle rumble while boosting
    if (this.boostVis > 0.02 && this.mode === 'chase') {
      const b = this.boostVis;
      cam.position.x += Math.sin(this.time * 44) * 0.012 * b;
      cam.position.y += Math.sin(this.time * 52) * 0.014 * b;
    }
    cam.lookAt(this.curLook);
    let roll = this.curRoll;
    if (this.shake > 0.002) roll += Math.sin(this.time * 41.7) * 0.02 * this.shake;
    if (Math.abs(roll) > 0.0002) cam.rotateZ(roll);
    if (Math.abs(cam.fov - this.curFov) > 0.01) {
      cam.fov = this.curFov;
      cam.updateProjectionMatrix();
    }
  }
}
