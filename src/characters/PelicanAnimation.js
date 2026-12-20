import { setCapsuleBetween, solveTwoBoneIK } from '../utils/three.js';
import { clamp, damp, saturate, smoothstep, lerp } from '../utils/math.js';
import { PELICAN_SCALE } from '../game/constants.js';

const BODY_BASE_Y = 1.235;
const BODY_WALK_Y = 0.985;
const HEAD_BASE = { y: 2.40, z: 0.08 };

/**
 * All procedural animation for the pelican + bicycle rig:
 * wheel & crank drive, pedalling legs and gripping wings (two-bone IK), body bob,
 * lean into corners, acceleration pitch, blinking, chomping, collision bounce,
 * fluttering scarf and the shield bubble.
 */
export class PelicanAnimator {
  constructor(pelican) {
    this.ped = pelican;
    this._lastPhi = 0;
  }

  update(dt, params = {}) {
    const ped = this.ped;
    const anim = ped.anim;
    const bike = ped.bike;
    const menuIdle = Boolean(params.menu);
    const t = (anim.time += dt);

    // ---------- Smoothed inputs ----------
    const targetSteer = clamp(params.steer || 0, -1, 1); // +1 = right / outer lane
    const targetAccel = clamp(params.accel || 0, -1, 1); // +1 = pedalling harder, -1 = braking
    anim.steer = damp(anim.steer, targetSteer, 9, dt);
    anim.accel = damp(anim.accel, targetAccel, 5.5, dt);
    anim.boost = damp(anim.boost, params.boosting ? 1 : 0, 6, dt);

    // ---------- Drive train ----------
    const speed = params.speed ?? 8.6;
    const modelSpeed = speed / PELICAN_SCALE;
    const pedaling = clamp(1 - Math.max(0, -anim.accel) * 0.7, 0.25, 1);
    bike.updateDrive(dt, modelSpeed, menuIdle ? 0.9 : pedaling);
    const phi = bike.crankAngle;
    const steerNoise = menuIdle ? Math.sin(t * 0.9) * 0.035 : Math.sin(phi) * 0.012 + Math.sin(t * 2.1) * 0.008;
    bike.setSteer(-anim.steer * 0.24 + steerNoise);
    bike.updateBell(dt);

    // ---------- Timers ----------
    anim.blinkTimer -= dt;
    if (anim.blinkTimer <= 0 && anim.blinkT <= 0) {
      anim.blinkT = 0.16;
      anim.blinkTimer = 2.2 + Math.random() * 3.4;
    }
    let blink = 0;
    if (anim.blinkT > 0) {
      anim.blinkT = Math.max(0, anim.blinkT - dt);
      const bp = 1 - anim.blinkT / 0.16;
      blink = Math.sin(bp * Math.PI);
    }
    if (anim.chompT > 0) anim.chompT = Math.max(0, anim.chompT - dt);
    if (anim.hitT > 0) anim.hitT = Math.max(0, anim.hitT - dt);
    anim.shieldPulse = damp(anim.shieldPulse, 0, 6, dt);
    if (anim.landT > 0) anim.landT = Math.max(0, anim.landT - dt);

    const cp = anim.chompT > 0 ? 1 - anim.chompT / anim.chompDur : -1;
    let chompOpen = 0;
    let chompDip = 0;
    let chompBulge = 0;
    if (cp >= 0) {
      const big = anim.chompBig ? 1.2 : 1;
      chompOpen = smoothstep(0, 0.2, cp) * (1 - smoothstep(0.34, 0.52, cp)) * big;
      chompDip = smoothstep(0, 0.26, cp) * (1 - smoothstep(0.42, 0.86, cp));
      chompBulge = Math.sin(saturate((cp - 0.3) / 0.58) * Math.PI);
    }

    // ---------- Jump / landing pose ----------
    const airborne = params.grounded === false;
    const jumpVel = params.jumpVel || 0;
    const airPitch = airborne ? -clamp(jumpVel / 8.4, -1, 1) * 0.23 : 0;
    const landP = anim.landT > 0 ? anim.landT / 0.24 : 0;
    const landSquash = Math.sin(landP * Math.PI);

    // ---------- Body pivot (bob, lean, sway) ----------
    const bodyPivot = ped.bodyPivot;
    const pedalPulse = Math.abs(Math.sin(phi));
    const accelUp = Math.max(0, anim.accel);
    const brakeDown = Math.max(0, -anim.accel);
    const bob = (0.014 + 0.026 * anim.boost) * pedalPulse + 0.004 * Math.sin(t * 2.1);
    bodyPivot.position.y = BODY_BASE_Y + bob - 0.02 * accelUp - landSquash * 0.062 - (airborne ? 0.025 : 0);

    let hitP = -1;
    let hitAmp = 1;
    if (anim.hitT > 0) {
      hitP = 1 - anim.hitT / anim.hitDur;
      hitAmp = anim.hitDur < 0.6 ? 0.62 : 1.0;
    }

    const basePitch = 0.035 + accelUp * 0.1 - brakeDown * 0.06 + anim.boost * 0.16;
    bodyPivot.rotation.x = basePitch - (hitP >= 0 ? Math.sin(hitP * Math.PI) * 0.22 * hitAmp : 0);
    bodyPivot.rotation.z = anim.steer * 0.085 + Math.sin(phi) * 0.034 + Math.sin(t * 1.1) * 0.008;
    bodyPivot.rotation.y = -anim.steer * 0.13 + Math.sin(phi) * 0.022;

    // ---------- Head, eyes, beak, pouch ----------
    const headPivot = ped.headPivot;
    const idleLook = menuIdle ? Math.sin(t * 0.62) * 0.32 + Math.sin(t * 1.3) * 0.06 : 0;
    headPivot.position.set(
      Math.sin(phi) * 0.012,
      HEAD_BASE.y - chompDip * 0.07 + anim.boost * 0.015 + bob * 0.35,
      HEAD_BASE.z + chompDip * 0.115 + anim.boost * 0.055 + Math.sin(t * 1.6) * 0.012 + (menuIdle ? Math.sin(t * 0.8) * 0.03 : 0),
    );
    let headPitch =
      -0.03 +
      Math.sin(t * 1.7) * 0.03 +
      Math.sin(phi * 2) * 0.022 +
      accelUp * 0.05 +
      anim.boost * 0.1 +
      chompDip * 0.4;
    let headYaw = -anim.steer * 0.3 + idleLook + chompDip * 0.06;
    let headRoll = -anim.steer * 0.07 + Math.sin(t * 1.25) * 0.016;
    if (hitP >= 0) {
      headRoll += Math.sin(hitP * Math.PI * 6) * (1 - hitP) * 0.32 * hitAmp;
      headPitch -= Math.sin(hitP * Math.PI) * 0.14 * hitAmp;
    }
    headPivot.rotation.set(headPitch, headYaw, headRoll);

    const jawOpen = chompOpen * (anim.chompBig ? 0.52 : 0.44) + anim.boost * 0.07 + (menuIdle ? 0.02 + 0.018 * Math.sin(t * 2.2) : 0.012);
    ped.jawPivot.rotation.x = jawOpen;
    // 4.0: breathing / speed driven throat-pouch wobble (jiggle)
    const pouchSag = 0.022 * Math.sin(t * 2.1) + clamp(modelSpeed / 14, 0, 1) * 0.05 + anim.boost * 0.07 + landSquash * 0.06 + chompBulge * 0.12;
    ped.jawPivot.scale.set(
      1 + chompBulge * 0.1 + pouchSag * 0.22,
      1 + chompBulge * 0.22 + anim.boost * 0.03 + pouchSag * 0.62,
      1 + chompBulge * 0.03 + pouchSag * 0.1,
    );
    ped.upperBeak.rotation.x = -chompOpen * 0.055;

    // The little fish held in the beak shrinks as it is gulped down.
    const fish = ped.chompFish;
    if (fish.visible) {
      if (cp >= 0) {
        const gulp = smoothstep(0.26, 0.56, cp);
        const sc = Math.max(0.001, (1 - gulp) * (anim.chompBig ? 1.06 : 0.86));
        fish.scale.setScalar(sc);
        fish.rotation.z = 0.25 + Math.sin(t * 26) * 0.15;
        fish.position.y = 2.45 - 0.085 - gulp * 0.06;
        if (gulp > 0.97) fish.visible = false;
      } else {
        fish.visible = false;
      }
    }

    this._applyEyes(ped, anim, t, blink, chompDip, cp, hitP, params.emotion || 'neutral', menuIdle);

    // ---------- Scarf flutter (4.0: layered wave + springy tip flick + steering sway) ----------
    const speedFactor = clamp(modelSpeed / 11, 0, 1.6);
    for (let ti = 0; ti < ped.scarfTails.length; ti++) {
      const tail = ped.scarfTails[ti];
      const freq = 4.2 + speedFactor * 4.6 + anim.boost * 5.5;
      const segN = tail.segs.length;
      for (let i = 0; i < segN; i++) {
        const seg = tail.segs[i];
        const phase = t * freq - i * 0.85 + ti * 1.4;
        const wave = Math.sin(phase);
        const wave2 = Math.sin(phase * 1.63 + 0.9 + i * 0.3);
        const tipK = i === segN - 1 ? 1 : 0;
        const lift = 0.4 + speedFactor * 0.15 + anim.boost * 0.22 + (airborne ? 0.16 : 0) - (menuIdle ? 0.12 : 0);
        seg.pivot.rotation.x = (i === 0 ? lift * 0.55 : i === 1 ? lift * 0.35 : 0.02) + wave * (0.14 + speedFactor * 0.08 + anim.boost * 0.06) + tipK * wave2 * (0.1 + speedFactor * 0.14 + anim.boost * 0.2) - 0.03;
        seg.pivot.rotation.y = -0.3 + Math.sin(phase * 0.83 + 1.1) * (0.16 + speedFactor * 0.09) + anim.steer * 0.1 + ti * 0.12 + tipK * Math.cos(phase * 1.3) * 0.12 * speedFactor;
        seg.pivot.rotation.z = Math.cos(phase * 0.7) * 0.08 + (i === 0 ? -anim.steer * 0.07 : 0);
        seg.mesh.scale.x = 1 + wave * 0.06 + tipK * 0.05 * wave2;
        seg.mesh.scale.y = 1 - tipK * 0.22 * Math.abs(wave2) * (0.4 + speedFactor);
      }
    }

    // ---------- Tilt (lean into the curve + lane change + hit bounce) ----------
    let tiltZ = -0.085 + anim.steer * 0.285 + Math.sin(phi) * 0.012;
    let tiltX = -anim.accel * 0.022 - anim.boost * 0.03 + airPitch + landSquash * 0.055;
    let bounceY = 0;
    if (hitP >= 0) {
      bounceY += Math.sin(Math.min(1, hitP) * Math.PI) * 0.52 * hitAmp + Math.abs(Math.sin(hitP * Math.PI * 2)) * 0.16 * (1 - hitP) * hitAmp;
      tiltZ += Math.sin(hitP * Math.PI * 4) * (1 - hitP) * 0.34 * hitAmp;
      tiltX -= Math.sin(hitP * Math.PI) * 0.22 * hitAmp;
      bodyPivot.position.y -= bounceY * 0.42;
      bodyPivot.rotation.z += Math.sin(hitP * Math.PI * 5) * (1 - hitP) * 0.2 * hitAmp;
    }
    if (anim.vaultT > 0) {
      // forward somersault vault over low obstacles
      const k = 1 - anim.vaultT / 0.55;
      tiltX += k * Math.PI * 2;
      const hop = Math.sin(k * Math.PI);
      bounceY += hop * 0.22;
      bodyPivot.position.y += hop * 0.3;
      bodyPivot.rotation.x -= hop * 0.4;
    }
    if (anim.tumbleT > 0.02) {
      // knocked flying: spins head-over-heels before landing
      const k = anim.tumbleT;
      tiltX -= k * Math.PI * 1.8;
      tiltZ += Math.sin(k * Math.PI) * 0.45 * Math.sin(t * 17);
    }
    ped.tilt.position.y = bounceY;
    ped.tilt.rotation.z = tiltZ;
    ped.tilt.rotation.x = tiltX;

    // ---------- Shield bubble ----------
    const shieldTarget = params.shield ? 1 : 0;
    anim.shieldVisible = damp(anim.shieldVisible, shieldTarget, 11, dt);
    const sm = ped.shieldMesh;
    if (anim.shieldVisible > 0.015) {
      sm.visible = true;
      const pulse = anim.shieldPulse;
      const s = 1 + 0.018 * Math.sin(t * 5.2) + pulse * 0.16;
      sm.scale.set(1.0 * s, 1.12 * s, 1.42 * s);
      ped.shieldUniforms.uTime.value = t;
      ped.shieldUniforms.uOpacity.value = anim.shieldVisible * (0.82 + pulse * 1.2);
    } else {
      sm.visible = false;
    }

    // ---------- IK limbs ----------
    const tilt = ped.tilt;
    tilt.updateMatrixWorld(true);
    const V = ped._v;

    for (const key of ['L', 'R']) {
      const side = key === 'L' ? 1 : -1;

      // --- Wing / arm reaching for the handlebar grip ---
      const shoulderAnchor = key === 'L' ? ped.shoulderL : ped.shoulderR;
      shoulderAnchor.getWorldPosition(V.a);
      tilt.worldToLocal(V.a);
      const gripObj = key === 'L' ? bike.gripL : bike.gripR;
      gripObj.getWorldPosition(V.b);
      tilt.worldToLocal(V.b);
      V.pole.set(side * 1.0, -0.32, -0.55);
      solveTwoBoneIK(V.a, V.b, 0.4, 0.44, V.pole, V.elbow);
      setCapsuleBetween(ped.armUpper[key], V.a, V.elbow, 0.105);
      setCapsuleBetween(ped.armFore[key], V.elbow, V.b, 0.084);
      ped.elbow[key].position.copy(V.elbow);
      const hand = ped.hands[key];
      hand.position.set(V.b.x, V.b.y + 0.028, V.b.z + 0.015);
      hand.rotation.set(0.12 + Math.sin(phi + (side > 0 ? 0 : Math.PI)) * 0.04, -anim.steer * 0.28, side * 0.2);

      // --- Legs pedalling on the pedals ---
      const hipAnchor = key === 'L' ? ped.hipL : ped.hipR;
      hipAnchor.getWorldPosition(V.a);
      tilt.worldToLocal(V.a);
      const pedal = key === 'L' ? bike.pedals[0] : bike.pedals[1];
      const pp = pedal.position;
      const foot = ped.feet[key];
      foot.position.set(pp.x + side * 0.012, pp.y + 0.058, pp.z + 0.02);
      const crankPhase = phi + (side > 0 ? 0 : Math.PI);
      foot.rotation.set(0.04 + Math.sin(crankPhase) * 0.15, side * -0.07, 0);
      // Ankle sits above the heel of the webbed foot
      V.b.set(foot.position.x - side * 0.008, foot.position.y + 0.075, foot.position.z - 0.05);
      V.pole.set(side * 0.45, 0.32, 1.0);
      solveTwoBoneIK(V.a, V.b, 0.57, 0.6, V.pole, V.knee);
      setCapsuleBetween(ped.thigh[key], V.a, V.knee, 0.095);
      setCapsuleBetween(ped.shin[key], V.knee, V.b, 0.046);
      ped.knee[key].position.copy(V.knee);
    }
  }

  /** Emotion-driven eyes, brows & beak: neutral / happy / angry / scared / hurt / sleepy. */
  _applyEyes(ped, anim, t, blink, chompDip, cp, hitP, emotion = 'neutral', idle = false) {
    let eyeY = 1 - blink * 0.93;
    let eyeXZ = 1;
    let lift = 0;
    let rot = 0;
    let jawMin = 0;
    switch (emotion) {
      case 'happy':
        eyeY *= 0.58 + 0.08 * Math.sin(t * 9);
        lift += 0.022;
        jawMin = 0.11 + 0.03 * Math.sin(t * 6);
        break;
      case 'angry':
        eyeY *= 0.9;
        lift -= 0.016;
        rot += 0.3;
        jawMin = 0.05;
        break;
      case 'scared':
        eyeXZ = 1.14;
        lift += 0.032;
        rot -= 0.08;
        jawMin = 0.07 + 0.02 * Math.sin(t * 14);
        break;
      case 'hurt':
        eyeY *= 0.42;
        lift -= 0.01;
        rot -= 0.22;
        jawMin = 0.06;
        break;
      case 'sleepy':
        eyeY *= 0.48;
        lift -= 0.012;
        break;
      default:
        break;
    }
    for (const eye of ped.eyes) {
      const sy = Math.max(0.06, eyeY);
      eye.ball.scale.set(eyeXZ, sy, eyeXZ);
      eye.ball.position.y = -chompDip * 0.012;
      const browLift = chompDip * 0.03 + (cp >= 0 ? 0.025 : 0) - anim.boost * 0.04 + (hitP >= 0 ? 0.035 : 0) + (idle ? 0.01 * Math.sin(t * 1.4) : 0) + lift;
      eye.brow.position.y = eye.baseBrowY + browLift;
      eye.brow.rotation.z = eye.side * (-0.16 + anim.boost * 0.42 - chompDip * 0.16 + (hitP >= 0 ? -0.2 : 0) + rot);
    }
    // reset eye scale if no emotion active to keep the plain look
    if (emotion === 'neutral' && anim._eyeReset !== true) {
      for (const eye of ped.eyes) eye.ball.scale.set(1, 1, 1);
    }
    return jawMin;
  }

  /**
   * On-foot (GTA-style) mode: the bicycle is hidden and the pelican walks / runs
   * on its own two webbed feet. Reuses the same rig (IK limbs, head, scarf, shield).
   */
  updateOnFoot(dt, params = {}) {
    const ped = this.ped;
    const anim = ped.anim;
    const t = (anim.time += dt);

    // ---------- Smoothed inputs ----------
    const targetSteer = clamp(params.steer || 0, -1, 1);
    const targetAccel = clamp(params.accel || 0, -1, 1);
    anim.steer = damp(anim.steer, targetSteer, 10, dt);
    anim.accel = damp(anim.accel, targetAccel, 6, dt);
    anim.boost = damp(anim.boost, params.boosting ? 1 : 0, 6, dt);

    const driving = Boolean(params.driving);
    const speed = driving ? 0 : params.speed ?? 0;
    const speedAbs = Math.abs(speed);
    const dirSign = speed < -0.25 ? -1 : 1;
    const moveAmt = clamp(speedAbs / 4.6, 0, 1.35);
    const strideAmt = Math.min(1.15, moveAmt);
    const driveLean = driving ? clamp(params.steer || 0, -1, 1) : 0;
    if (speedAbs > 0.18) anim.walkPhase = (anim.walkPhase || 0) + dt * (3.3 + speedAbs * 1.25) * (dirSign < 0 ? 0.8 : 1);
    const phi = anim.walkPhase || 0;
    anim.boostVis = anim.boost;

    // ---------- Timers ----------
    anim.blinkTimer -= dt;
    if (anim.blinkTimer <= 0 && anim.blinkT <= 0) {
      anim.blinkT = 0.16;
      anim.blinkTimer = 2.2 + Math.random() * 3.4;
    }
    let blink = 0;
    if (anim.blinkT > 0) {
      anim.blinkT = Math.max(0, anim.blinkT - dt);
      const bp = 1 - anim.blinkT / 0.16;
      blink = Math.sin(bp * Math.PI);
    }
    if (anim.chompT > 0) anim.chompT = Math.max(0, anim.chompT - dt);
    if (anim.hitT > 0) anim.hitT = Math.max(0, anim.hitT - dt);
    anim.shieldPulse = damp(anim.shieldPulse, 0, 6, dt);
    if (anim.landT > 0) anim.landT = Math.max(0, anim.landT - dt);

    const cp = anim.chompT > 0 ? 1 - anim.chompT / anim.chompDur : -1;
    let chompOpen = 0;
    let chompDip = 0;
    let chompBulge = 0;
    if (cp >= 0) {
      const big = anim.chompBig ? 1.2 : 1;
      chompOpen = smoothstep(0, 0.2, cp) * (1 - smoothstep(0.34, 0.52, cp)) * big;
      chompDip = smoothstep(0, 0.26, cp) * (1 - smoothstep(0.42, 0.86, cp));
      chompBulge = Math.sin(saturate((cp - 0.3) / 0.58) * Math.PI);
    }

    // ---------- Jump / landing / punch ----------
    const airborne = params.grounded === false;
    const jumpVel = params.jumpVel || 0;
    const airPitch = airborne ? -clamp(jumpVel / 5.2, -1, 1) * 0.16 : 0;
    if (anim.punchT > 0) anim.punchT = Math.max(0, anim.punchT - dt);
    const punchP = anim.punchT > 0 ? 1 - anim.punchT / anim.punchDur : -1;
    const punchOut = punchP >= 0 ? Math.sin(Math.min(1, punchP * 1.15) * Math.PI) : 0;
    const landP = anim.landT > 0 ? anim.landT / 0.24 : 0;
    const landSquash = Math.sin(landP * Math.PI);
    const swimming = !driving && Boolean(params.swimming);
    const sitting = !driving && !swimming && Boolean(params.sitting);
    const tumble = Boolean(params.tumble);
    anim.tumbleT = damp(anim.tumbleT || 0, tumble ? 1 : 0, tumble ? 8 : 12, dt);
    if (anim.vaultT > 0) anim.vaultT = Math.max(0, anim.vaultT - dt);

    // ---------- Body pivot ----------
    const bodyPivot = ped.bodyPivot;
    const accelUp = Math.max(0, anim.accel);
    const brakeDown = Math.max(0, -anim.accel);
    const stepBob = Math.abs(Math.sin(phi)) * 0.042 * strideAmt;
    const bob = stepBob + 0.007 * Math.sin(t * 2.2) + 0.014 * anim.boost;
    bodyPivot.position.y = BODY_WALK_Y + bob - 0.02 * accelUp - landSquash * 0.07 - (airborne ? 0.03 : 0);

    let hitP = -1;
    let hitAmp = 1;
    if (anim.hitT > 0) {
      hitP = 1 - anim.hitT / anim.hitDur;
      hitAmp = anim.hitDur < 0.6 ? 0.62 : 1.0;
    }

    const basePitch = 0.055 + accelUp * 0.1 - brakeDown * 0.05 + anim.boost * 0.18 + moveAmt * 0.035 + (punchP >= 0 ? punchOut * 0.22 : 0);
    bodyPivot.rotation.x = basePitch + airPitch - (hitP >= 0 ? Math.sin(hitP * Math.PI) * 0.24 * hitAmp : 0);
    bodyPivot.rotation.z = anim.steer * 0.07 + Math.sin(phi) * 0.055 * strideAmt * dirSign + Math.sin(t * 1.1) * 0.008 + driveLean * 0.05;
    bodyPivot.rotation.y = -anim.steer * 0.11 + Math.sin(phi) * 0.075 * strideAmt * dirSign;
    if (swimming) {
      // float on the water: body pitches forward, gentle bobbing
      bodyPivot.position.y = BODY_WALK_Y - 0.46 + Math.sin(t * 4.4) * 0.035;
      bodyPivot.rotation.x = 0.98 + Math.sin(t * 3.1) * 0.05;
      bodyPivot.rotation.z = Math.sin(t * 2.6) * 0.09;
    } else if (sitting) {
      // perched on a bench: hips drop onto the seat, gentle breathing sway
      bodyPivot.position.y = BODY_WALK_Y - 0.3 + Math.sin(t * 1.9) * 0.012;
      bodyPivot.rotation.x = -0.05 + Math.sin(t * 1.3) * 0.02;
      bodyPivot.rotation.z = Math.sin(t * 1.1) * 0.015;
      bodyPivot.rotation.y = 0;
    }

    // ---------- Head / eyes / beak ----------
    const headPivot = ped.headPivot;
    headPivot.position.set(
      Math.sin(phi) * 0.014 * strideAmt,
      HEAD_BASE.y - chompDip * 0.07 + anim.boost * 0.015 + stepBob * 0.4,
      HEAD_BASE.z + chompDip * 0.115 + anim.boost * 0.055 + Math.sin(t * 1.6) * 0.012,
    );
    let headPitch = -0.035 + Math.sin(t * 1.7) * 0.03 + Math.sin(phi * 2) * 0.024 * strideAmt + accelUp * 0.04 + anim.boost * 0.09 + chompDip * 0.4;
    const headYaw = -anim.steer * 0.32 + chompDip * 0.06;
    let headRoll = -anim.steer * 0.06 + Math.sin(t * 1.25) * 0.016 + Math.sin(phi) * 0.035 * strideAmt;
    if (hitP >= 0) {
      headRoll += Math.sin(hitP * Math.PI * 6) * (1 - hitP) * 0.32 * hitAmp;
      headPitch -= Math.sin(hitP * Math.PI) * 0.14 * hitAmp;
    }
    headPivot.rotation.set(headPitch, headYaw, headRoll);

    const emoJaw = this._applyEyes(ped, anim, t, blink, chompDip, cp, hitP, params.emotion || 'neutral', false);
    const jawOpen = Math.max(emoJaw, chompOpen * (anim.chompBig ? 0.52 : 0.44) + anim.boost * 0.07 + 0.012 + 0.015 * Math.sin(t * 1.9) * (1 - strideAmt * 0.5));
    if (swimming) headPivot.position.y -= 0.22;
    ped.jawPivot.rotation.x = jawOpen;
    // 4.0: throat-pouch wobble — breathes at rest, sways with stride & boost, jiggles on landing
    const pouchSag = 0.022 * Math.sin(t * 2.1) + clamp(speedAbs / 10, 0, 1) * 0.055 + anim.boost * 0.07 + landSquash * 0.08 + chompBulge * 0.12 + Math.sin(phi * 2) * 0.012 * strideAmt;
    ped.jawPivot.scale.set(
      1 + chompBulge * 0.1 + pouchSag * 0.22,
      1 + chompBulge * 0.22 + anim.boost * 0.03 + pouchSag * 0.62,
      1 + chompBulge * 0.03 + pouchSag * 0.1,
    );
    ped.upperBeak.rotation.x = -chompOpen * 0.055;

    const fish = ped.chompFish;
    if (fish.visible) {
      if (cp >= 0) {
        const gulp = smoothstep(0.26, 0.56, cp);
        const sc = Math.max(0.001, (1 - gulp) * (anim.chompBig ? 1.06 : 0.86));
        fish.scale.setScalar(sc);
        fish.rotation.z = 0.25 + Math.sin(t * 26) * 0.15;
        fish.position.y = 2.45 - 0.085 - gulp * 0.06;
        if (gulp > 0.97) fish.visible = false;
      } else {
        fish.visible = false;
      }
    }


    // ---------- Scarf flutter (4.0: layered wave + springy tip flick + steering sway) ----------
    const speedFactor = clamp(speedAbs / 8.2, 0, 1.5);
    for (let ti = 0; ti < ped.scarfTails.length; ti++) {
      const tail = ped.scarfTails[ti];
      const freq = 3.2 + speedFactor * 5.6 + anim.boost * 5.0;
      const segN = tail.segs.length;
      for (let i = 0; i < segN; i++) {
        const seg = tail.segs[i];
        const phase = t * freq - i * 0.85 + ti * 1.4;
        const wave = Math.sin(phase);
        const wave2 = Math.sin(phase * 1.63 + 0.9 + i * 0.3);
        const tipK = i === segN - 1 ? 1 : 0;
        const lift = 0.3 + speedFactor * 0.2 + anim.boost * 0.22 + (airborne ? 0.16 : 0) - (sitting ? 0.16 : 0);
        seg.pivot.rotation.x = (i === 0 ? lift * 0.55 : i === 1 ? lift * 0.35 : 0.02) + wave * (0.13 + speedFactor * 0.09 + anim.boost * 0.06) + tipK * wave2 * (0.1 + speedFactor * 0.14 + anim.boost * 0.2) - 0.03;
        seg.pivot.rotation.y = -0.3 + Math.sin(phase * 0.83 + 1.1) * (0.16 + speedFactor * 0.09) + anim.steer * 0.1 + ti * 0.12 + tipK * Math.cos(phase * 1.3) * 0.12 * speedFactor;
        seg.pivot.rotation.z = Math.cos(phase * 0.7) * 0.08 + (i === 0 ? -anim.steer * 0.07 : 0);
        seg.mesh.scale.x = 1 + wave * 0.06 + tipK * 0.05 * wave2;
        seg.mesh.scale.y = 1 - tipK * 0.22 * Math.abs(wave2) * (0.4 + speedFactor);
      }
    }

    // ---------- Tilt / bounce ----------
    let tiltZ = anim.steer * 0.15 + Math.sin(phi) * 0.018 * strideAmt;
    let tiltX = -anim.accel * 0.02 - anim.boost * 0.03 + airPitch + landSquash * 0.05;
    let bounceY = 0;
    if (hitP >= 0) {
      bounceY += Math.sin(Math.min(1, hitP) * Math.PI) * 0.5 * hitAmp + Math.abs(Math.sin(hitP * Math.PI * 2)) * 0.15 * (1 - hitP) * hitAmp;
      tiltZ += Math.sin(hitP * Math.PI * 4) * (1 - hitP) * 0.34 * hitAmp;
      tiltX -= Math.sin(hitP * Math.PI) * 0.22 * hitAmp;
      bodyPivot.position.y -= bounceY * 0.4;
    }
    if (anim.vaultT > 0) {
      // forward somersault vault over low obstacles
      const k = 1 - anim.vaultT / 0.55;
      tiltX += k * Math.PI * 2;
      const hop = Math.sin(k * Math.PI);
      bounceY += hop * 0.22;
      bodyPivot.position.y += hop * 0.3;
      bodyPivot.rotation.x -= hop * 0.4;
    }
    if (anim.tumbleT > 0.02) {
      // knocked flying: spins head-over-heels before landing
      const k = anim.tumbleT;
      tiltX -= k * Math.PI * 1.8;
      tiltZ += Math.sin(k * Math.PI) * 0.45 * Math.sin(t * 17);
    }
    ped.tilt.position.y = bounceY;
    ped.tilt.rotation.z = tiltZ;
    ped.tilt.rotation.x = tiltX;

    // ---------- Shield bubble ----------
    const shieldTarget = params.shield ? 1 : 0;
    anim.shieldVisible = damp(anim.shieldVisible, shieldTarget, 11, dt);
    const sm = ped.shieldMesh;
    if (anim.shieldVisible > 0.015) {
      sm.visible = true;
      const pulse = anim.shieldPulse;
      const sc = 1 + 0.018 * Math.sin(t * 5.2) + pulse * 0.16;
      sm.scale.set(1.0 * sc, 1.12 * sc, 1.42 * sc);
      ped.shieldUniforms.uTime.value = t;
      ped.shieldUniforms.uOpacity.value = anim.shieldVisible * (0.82 + pulse * 1.2);
    } else {
      sm.visible = false;
    }

    // ---------- Feet & legs (IK walking cycle) ----------
    const tilt = ped.tilt;
    tilt.updateMatrixWorld(true);
    const V = ped._v;
    const stride = 0.36 * strideAmt;
    const lift = 0.22 * Math.min(1.1, moveAmt);

    for (const key of ['L', 'R']) {
      const side = key === 'L' ? 1 : -1;
      const legPhase = phi + (side > 0 ? 0 : Math.PI);
      const legZ = Math.sin(legPhase) * stride * dirSign;
      const liftY = Math.max(0, Math.cos(legPhase)) * lift;
      const footX = side * 0.2;
      let footY = 0.066 + liftY;
      let footZ = 0.015 + legZ;
      if (swimming) {
        const kick = Math.sin(t * 8 + (side > 0 ? 0 : Math.PI));
        footY = 0.14 + kick * 0.08;
        footZ = 0.22 + kick * 0.22;
      } else if (sitting) {
        const sway = Math.sin(t * 2.2 + (side > 0 ? 0 : 0.7)) * 0.035;
        footY = 0.42 + sway * 0.4;
        footZ = 0.4 + sway;
      }
      const foot = ped.feet[key];
      // 4.0: webbed-foot flex — toes splay & flatten on push-off, curl while lifted, squash on landing
      const liftK = lift > 0.001 ? clamp(liftY / lift, 0, 1) : 0;
      foot.position.set(footX, footY, footZ);
      foot.rotation.set(
        liftY * 0.8 + Math.sin(legPhase) * 0.1 * dirSign * strideAmt - (swimming ? 0.22 : 0) + Math.max(0, Math.sin(legPhase + Math.PI)) * 0.12 * strideAmt,
        side * (-0.06 - (swimming ? Math.sin(t * 8 + side) * 0.16 : 0)),
        side * 0.05 * Math.sin(legPhase + 0.5) * strideAmt,
      );
      foot.scale.set(1 + liftK * 0.06 + landSquash * 0.08, 1 - landSquash * 0.15, 1 + liftK * 0.1 - landSquash * 0.05);

      const hipAnchor = key === 'L' ? ped.hipL : ped.hipR;
      hipAnchor.getWorldPosition(V.a);
      tilt.worldToLocal(V.a);
      V.b.set(footX - side * 0.01, footY + 0.075, footZ - 0.04);
      V.pole.set(side * 0.28, 0.25, 1.0);
      solveTwoBoneIK(V.a, V.b, 0.57, 0.6, V.pole, V.knee);
      setCapsuleBetween(ped.thigh[key], V.a, V.knee, 0.095);
      setCapsuleBetween(ped.shin[key], V.knee, V.b, 0.046);
      ped.knee[key].position.copy(V.knee);
    }

    // ---------- Wings / arms (hang at the sides & swing) ----------
    for (const key of ['L', 'R']) {
      const side = key === 'L' ? 1 : -1;
      const armPhase = phi + (side > 0 ? Math.PI : 0);
      const swing = Math.sin(armPhase) * 0.2 * strideAmt * dirSign + 0.03 * Math.sin(t * 1.4 + side);
      const shoulderAnchor = key === 'L' ? ped.shoulderL : ped.shoulderR;
      shoulderAnchor.getWorldPosition(V.a);
      tilt.worldToLocal(V.a);
      if (driving) {
        // both wings forward gripping the steering wheel / handlebars of the car
        V.b.set(side * 0.2, 1.12 + 0.04 * Math.sin(t * 5 + side), 0.36);
        V.pole.set(side * 0.9, -0.1, -0.5);
      } else if (sitting) {
        // wings resting on the lap / bench
        V.b.set(side * 0.3, 0.82 + Math.sin(t * 1.6 + side) * 0.02, 0.36);
        V.pole.set(side * 0.9, -0.2, -0.6);
      } else if (swimming) {
        // wing-paddling through the water
        const pad = t * 6.5 + (side > 0 ? 0 : Math.PI);
        V.b.set(side * (0.58 + 0.1 * Math.sin(pad)), 1.0 + 0.12 * Math.cos(pad), 0.3 + 0.42 * Math.sin(pad));
        V.pole.set(side * 0.9, 0.1, -0.5);
      } else {
        // 4.0: wings spread a little wider while airborne / boosting for a livelier silhouette
        const flare = (airborne ? 0.13 : 0) + anim.boost * 0.12;
        V.b.set(side * (0.56 + 0.025 * Math.sin(t * 1.2 + side) + flare), 1.0 + Math.abs(swing) * 0.22 + (airborne ? 0.16 : 0) + anim.boost * 0.14 + flare * 0.4, 0.03 + swing * 1.65 + anim.boost * 0.1);
        if (punchP >= 0 && key === 'R') {
          // right wing throws a quick jab forward
          V.b.x = lerp(V.b.x, 0.14, punchOut);
          V.b.y += 0.16 * punchOut;
          V.b.z += 0.62 * punchOut;
        }
        V.pole.set(side * 0.9, -0.12, -0.7);
      }
      solveTwoBoneIK(V.a, V.b, 0.4, 0.44, V.pole, V.elbow);
      setCapsuleBetween(ped.armUpper[key], V.a, V.elbow, 0.105);
      setCapsuleBetween(ped.armFore[key], V.elbow, V.b, 0.084);
      ped.elbow[key].position.copy(V.elbow);
      const hand = ped.hands[key];
      hand.position.set(V.b.x, V.b.y + 0.02, V.b.z + 0.02);
      hand.rotation.set(
        0.16 + swing * 0.9 + anim.boost * 0.3 + (punchP >= 0 && key === 'R' ? 0.5 * punchOut : 0) + (airborne ? -0.25 : 0),
        side * (0.12 + (airborne ? 0.2 : 0) + anim.boost * 0.16),
        side * (0.16 + (airborne ? 0.28 : 0) + anim.boost * 0.18),
      );
    }

    // ---------- Held weapon (4.8): shown only on foot, swings with triggerPunch() ----------
    const heldRig = ped.heldWeaponRig;
    if (heldRig) {
      const holding = Boolean(ped.onFoot) && !driving && ped.heldWeapon !== 'fists';
      heldRig.setVisible(holding);
      // Only swing the prop while the right wing is actually throwing the jab
      // (not while sitting, swimming or gripping a steering wheel).
      const swingP = holding && punchP >= 0 && !sitting && !swimming ? punchP : -1;
      heldRig.updatePose(swingP, t);
    }
  }
}
