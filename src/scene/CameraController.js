import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../utils/math.js';
import { isStructureBlocked, TREE_CANOPIES } from '../game/walkArea.js';

const _dPos = new THREE.Vector3();
const _dLook = new THREE.Vector3();
const _chasePos = new THREE.Vector3();
const _chaseLook = new THREE.Vector3();
const _overPos = new THREE.Vector3();
const _overLook = new THREE.Vector3();

/** Camera collision: inside the city bounds the camera must not sit inside a building / the fountain. */
function camBlocked(x, z) {
  if (Math.abs(x) > 76 || Math.abs(z) > 76) return false;
  return isStructureBlocked(x, z, 0.25);
}

/** Push the camera horizontally out of any tree canopy it has drifted into. */
function pushOutOfCanopy(pos) {
  let hit = false;
  for (let i = 0; i < TREE_CANOPIES.length; i++) {
    const c = TREE_CANOPIES[i];
    if (pos.y > c.top || pos.y < c.bottom) continue;
    const dx = pos.x - c.x;
    const dz = pos.z - c.z;
    const r = c.r + 0.15;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    const d = Math.sqrt(d2);
    if (d < 0.05) {
      // Camera is dead-centre under the canopy: nudge it back behind the rider
      pos.x = c.x;
      pos.z = c.z - 1;
    } else {
      pos.x = c.x + (dx / d) * r;
      pos.z = c.z + (dz / d) * r;
    }
    hit = true;
  }
  return hit;
}

/** Third-person free-roam camera, menu hero orbit and full-city overhead view. */
export class CameraController {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'menu';
    this.overhead = false;
    this.overheadBlend = 0;
    this.zoom = 1;

    this.fx = 0;
    this.fz = 0;
    this.fyaw = 0;
    this.fspeed = 7;
    this.boostVis = 0;
    this.steerVis = 0;
    this._hasState = false;
    this._snapFollow = true;

    this.curPos = new THREE.Vector3(0, 12, 34);
    this.curLook = new THREE.Vector3(0, 2, 0);
    this.curFov = 54;
    this.curRoll = 0;

    this.shake = 0;
    this.time = 0;
    this.menuTime = 0;
    this._snapNext = true;
    this._targetFov = 54;
    this._rollTarget = 0;

    // 4.17 camera comfort: shake strength multiplier + steady (motion-sickness friendly) view
    this.shakeScale = 1;
    this.steady = false;
  }

  /**
   * 4.17 camera comfort settings.
   * `cameraShake`: 'standard' (×1) | 'gentle' (×0.35) | 'off' (×0); invalid → 'standard'.
   * `steadyCamera`: true disables speed/boost FOV breathing, steering roll & lateral sway.
   */
  applyComfort(settings = {}) {
    const s = settings && typeof settings === 'object' ? settings : {};
    const shake = s.cameraShake === 'gentle' ? 0.35 : s.cameraShake === 'off' ? 0 : 1;
    this.shakeScale = shake;
    if (shake === 0) this.shake = 0;
    this.steady = s.steadyCamera === true;
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    if (mode === 'menu') {
      this.menuTime = 0;
      this.overhead = false;
      this.overheadBlend = 0;
    }
    if (mode === 'chase') this._snapFollow = true;
  }

  resetChase(state, hard = false) {
    this._snapFollow = true;
    this.overhead = false;
    this.overheadBlend = 0;
    this.shake = 0;
    this.mode = 'chase';
    if (hard && state) {
      this.fx = state.x;
      this.fz = state.z;
      this.fyaw = state.yaw;
      this.fspeed = state.speed || 0;
      this._snapFollow = false;
      this._computeDesired(state);
      this.curPos.copy(_dPos);
      this.curLook.copy(_dLook);
      this.curFov = this._targetFov;
      this.curRoll = this._rollTarget;
      this._snapNext = false;
    }
  }

  toggleView() {
    this.overhead = !this.overhead;
    return this.overhead;
  }

  setOverhead(v) {
    this.overhead = Boolean(v);
  }

  zoomBy(deltaY, amount = 0.0009) {
    this.zoom = clamp(this.zoom + deltaY * amount, 0.78, 1.34);
  }

  addShake(amount) {
    this.shake = Math.min(1.35, this.shake + amount * this.shakeScale);
  }

  _updateFollow(state, dt, snap = false) {
    if (snap || this._snapFollow || !this._hasState) {
      this.fx = state.x;
      this.fz = state.z;
      this.fyaw = state.yaw;
      this.fspeed = state.speed || 0;
      this._snapFollow = false;
    } else {
      // 4.16: on foot the camera rig tracks position / heading more tightly so the
      // view feels responsive and lag-free; bike & car keep their original feel.
      const foot = state.mode === 'foot';
      const posLambda = foot ? 18 : 12;
      const yawLambda = foot ? 15 : 9.5;
      this.fx = damp(this.fx, state.x, posLambda, dt);
      this.fz = damp(this.fz, state.z, posLambda, dt);
      this.fyaw += wrapAngle(state.yaw - this.fyaw) * (1 - Math.exp(-yawLambda * dt));
      this.fspeed = damp(this.fspeed, state.speed || 0, 5.5, dt);
    }
    this.boostVis = damp(this.boostVis, state.boost || 0, 6, dt);
    this.steerVis = damp(this.steerVis, state.steer || 0, 8, dt);
    this._hasState = true;
  }

  _computeDesired(state) {
    const aspect = state.aspect || 1;
    const portrait = window.innerWidth <= 720 && window.innerHeight > window.innerWidth;
    const px = state.x;
    const pz = state.z;
    const yaw = state.yaw;

    if (this.mode === 'menu') {
      const t = this.menuTime;
      const fwdX = Math.sin(yaw);
      const fwdZ = Math.cos(yaw);
      const rightX = -Math.cos(yaw);
      const rightZ = Math.sin(yaw);
      const ahead = (portrait ? 4.7 : 4.1) + Math.sin(t * 0.23) * 0.45;
      // Negative lateral keeps the hero camera on the outer (building) side of the
      // loop instead of brushing through the central park's tree canopies.
      const lateral = -(portrait ? 1.15 : 2.15) + Math.sin(t * 0.19) * 0.4;
      const distH = (portrait ? 6.0 : 5.65) * this.zoom;
      let dx = fwdX * ahead + rightX * lateral;
      let dz = fwdZ * ahead + rightZ * lateral;
      const hl = Math.hypot(dx, dz) || 1;
      dx /= hl;
      dz /= hl;
      const camY = (portrait ? 2.72 : 2.42) + Math.sin(t * 0.3) * 0.2;
      _dPos.set(px + dx * distH, camY, pz + dz * distH);
      // camera → pelican horizontal forward/right
      const fx2 = -dx;
      const fz2 = -dz;
      const rcx = -fz2;
      const rcz = fx2;
      const baseFov = portrait ? 55 : 46;
      _dLook.set(px, 1.92, pz);
      if (portrait) {
        _dLook.y -= 1.0;
      } else {
        const halfW = distH * Math.tan((baseFov * Math.PI) / 360) * aspect;
        const shift = 0.28 * halfW;
        _dLook.x -= rcx * shift;
        _dLook.z -= rcz * shift;
        _dLook.y -= 0.08;
      }
      this._targetFov = baseFov;
      this._rollTarget = 0;
      return;
    }

    // --- Chase camera ---
    const fX = Math.sin(this.fyaw);
    const fZ = Math.cos(this.fyaw);
    const rX = -Math.cos(this.fyaw);
    const rZ = Math.sin(this.fyaw);
    // On-foot (GTA-style) camera is closer & lower; the car camera is wider & higher
    const foot = state.mode === 'foot';
    const inCar = state.mode === 'car';
    const groundY = (state.groundY || 0) * 0.75;
    const sp = inCar
      ? clamp((this.fspeed - 2) / 15.5, 0, 1.25)
      : foot ? clamp((this.fspeed - 0.4) / 8.4, 0, 1.25) : clamp((this.fspeed - 3) / (17.5 - 3), 0, 1.25);
    const jumpY = state.jumpY || 0;
    // Tall screens (phones / tablets in portrait) need a longer lens distance on foot so the pelican stays framed nicely
    const tall = aspect < 0.9;
    const inside = Boolean(state.inside);
    // 4.16: on-foot dolly / boom barely react to speed so starting & stopping no longer
    // pumps the camera in and out (motion-sickness fix).
    const footDist = inside ? 3.8 + sp * 0.12 : (tall ? 6.7 : 5.3) + sp * 0.25;
    const footH = inside ? 2.5 + sp * 0.05 : (tall ? 3.85 : 3.05) + sp * 0.12;
    const carDist = 8.6 + sp * 1.8;
    const carH = 4.35 + sp * 0.8;
    const dist = (inCar ? carDist : foot ? footDist : 7.9 + sp * 1.9) * this.zoom;
    const camH = (inCar ? carH : foot ? footH : 4.55 + sp * 0.8) * (0.87 + 0.13 * this.zoom) + jumpY * 0.2 + groundY;
    // 4.16: minimal lateral sway & shoulder peek on foot; vehicles keep the full shift.
    // 4.17: steady camera zeroes steering sway / shoulder peek.
    const steer = this.steady ? 0 : this.steerVis;
    const sideShift = foot ? 0.15 : inCar ? 1.0 : 1.2;
    _chasePos.set(
      this.fx - fX * dist + rX * steer * sideShift,
      camH,
      this.fz - fZ * dist + rZ * steer * sideShift,
    );
    const ahead = inCar
      ? 5.4 + sp * 3.2 + this.boostVis * 1.2
      : foot ? (tall ? 3.4 : 2.5) + sp * 0.35 + this.boostVis * 0.4 : 4.3 + sp * 2.8 + this.boostVis * 1.0;
    const lookSide = foot ? 0.35 : inCar ? 1.6 : 2.1;
    _chaseLook.set(
      this.fx + fX * ahead + rX * steer * lookSide,
      (inCar ? 1.9 + sp * 0.3 : foot ? 1.45 + sp * 0.05 : 1.7 + sp * 0.3) + jumpY * 0.3 + groundY,
      this.fz + fZ * ahead + rZ * steer * lookSide,
    );
    if (inside && state.camBounds) {
      const cb = state.camBounds;
      _chasePos.x = clamp(_chasePos.x, cb.minX, cb.maxX);
      _chasePos.z = clamp(_chasePos.z, cb.minZ, cb.maxZ);
      _chasePos.y = Math.min(_chasePos.y, cb.ceil);
    }
    // Keep the camera out of buildings (pull in) and tree canopies (slide around them)
    if (!inside) {
      for (let i = 0; i < 6; i++) {
        if (camBlocked(_chasePos.x, _chasePos.z)) {
          _chasePos.x = lerp(_chasePos.x, this.fx, 0.26);
          _chasePos.z = lerp(_chasePos.z, this.fz, 0.26);
        } else if (!pushOutOfCanopy(_chasePos)) {
          break;
        }
      }
    }

    _dPos.copy(_chasePos);
    _dLook.copy(_chaseLook);
    // 4.16: on-foot FOV is fixed at 50° (speed no longer breathes the lens; only a slight
    // 3° sprint push-in via boostVis) and steering causes no roll on foot.
    let fovChase;
    if (this.steady) {
      // 4.17: fixed base FOV — no speed / boost lens breathing.
      fovChase = inCar
        ? 56 + (portrait ? 4 : 0)
        : foot
          ? 50 + (portrait ? 4 : 0)
          : 55 + (portrait ? 5 : 0);
    } else {
      fovChase = inCar
        ? 56 + sp * 7 + this.boostVis * 7.5 + (portrait ? 4 : 0)
        : foot
          ? 50 + this.boostVis * 3 + (portrait ? 4 : 0)
          : 55 + sp * 6.5 + this.boostVis * 8.5 + (portrait ? 5 : 0);
    }
    let fov = fovChase;
    let roll = this.steady || foot ? 0 : -this.steerVis * 0.035;

    if (this.overhead) {
      const fovOver = 46;
      const tanH = Math.tan((fovOver * Math.PI) / 360);
      let baseH;
      // Fit the whole expanded city grid + ring boulevard (radius ≈ 176.6 m) at any aspect ratio.
      if (aspect >= 1) baseH = Math.max(380, 235 / (tanH * aspect));
      else baseH = Math.max(150, 209 / (tanH * aspect));
      const oh = baseH * (0.84 + 0.16 * this.zoom) * this.zoom;
      _overPos.set(0, oh, oh * 0.14);
      _overLook.set(0, 0.4, 1.0);
      const b = smoothstep(0, 1, this.overheadBlend);
      _dPos.lerpVectors(_chasePos, _overPos, b);
      _dLook.lerpVectors(_chaseLook, _overLook, b);
      fov = lerp(fovChase, fovOver, b);
      roll *= 1 - b;
    }

    this._targetFov = fov;
    this._rollTarget = roll;
  }

  update(dt, state) {
    this.time += dt;
    this.menuTime += dt;
    // 4.16: frame-hitch guard — smoothing uses a dt clamped to ≤ 50 ms (real dt still
    // drives time / menuTime), preventing multi-metre camera jumps after a long frame.
    const sdt = Math.min(Math.max(dt, 0), 0.05);
    this.overheadBlend = damp(this.overheadBlend, this.overhead ? 1 : 0, 3.8, sdt);
    this.shake = damp(this.shake, 0, 5.2, sdt);
    this._updateFollow(state, sdt);

    const snap = this._snapNext;
    this._computeDesired(state);
    if (snap) {
      this.curPos.copy(_dPos);
      this.curLook.copy(_dLook);
      this.curFov = this._targetFov;
      this.curRoll = this._rollTarget;
      this._snapNext = false;
    } else {
      // 4.16: tighter position / look smoothing on foot so the camera keeps up with the
      // pelican and turns without trailing; menu & vehicles keep the original lambdas.
      const menu = this.mode === 'menu';
      const foot = !menu && state.mode === 'foot';
      const posLambda = menu ? 4.4 : foot ? 19 : 15;
      const lookLambda = menu ? 5.2 : foot ? 17 : 14;
      this.curPos.lerp(_dPos, 1 - Math.exp(-posLambda * sdt));
      this.curLook.lerp(_dLook, 1 - Math.exp(-lookLambda * sdt));
      this.curFov = damp(this.curFov, this._targetFov, 4.5, sdt);
      this.curRoll = damp(this.curRoll, this._rollTarget ?? 0, 7, sdt);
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
    if (this.boostVis > 0.02 && this.mode === 'chase' && !this.overhead && this.shakeScale > 0) {
      const b = this.boostVis * this.shakeScale;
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
