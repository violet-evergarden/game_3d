import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox, makeBeam, makeCurveTube, GeometryBatch } from '../utils/three.js';

export const WHEEL_RADIUS = 0.46;
export const CRANK_LENGTH = 0.19;
const BB = new THREE.Vector3(0, 0.45, -0.08); // bottom bracket
const REAR_HUB = new THREE.Vector3(0, WHEEL_RADIUS, -0.63);
const FRONT_HUB = new THREE.Vector3(0, WHEEL_RADIUS, 0.63);
const SEAT_CLUSTER = new THREE.Vector3(0, 1.0, -0.31);
const HEAD_BOTTOM = new THREE.Vector3(0, 0.84, 0.46);
const HEAD_TOP = new THREE.Vector3(0, 1.09, 0.38);
const STEER_PIVOT = new THREE.Vector3(0, 0.93, 0.43);

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

function tint(geometry, colorHex, matrix) {
  let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  g.deleteAttribute('uv');
  if (matrix) g.applyMatrix4(matrix);
  const c = new THREE.Color(colorHex);
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.28 });

/**
 * Whole wheel (tire, cream sidewalls, rim, spokes, hub, reflectors) baked into a
 * single vertex-coloured mesh so each wheel costs exactly one draw call.
 */
function makeWheel() {
  const R = WHEEL_RADIUS;
  const parts = [];
  const m = new THREE.Matrix4();
  const rotY90 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
  const rotZ90 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
  const add = (geo, hex, pos = [0, 0, 0], quat = null) => {
    m.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), quat || new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    parts.push(tint(geo, hex, m.clone()));
  };

  // Tire
  add(new THREE.TorusGeometry(R - 0.065, 0.066, 10, 30), 0x252a33, [0, 0, 0], rotY90);
  // Cream sidewall stripes
  add(new THREE.TorusGeometry(R - 0.118, 0.02, 6, 28), 0xf7e8c9, [-0.048, 0, 0], rotY90);
  add(new THREE.TorusGeometry(R - 0.118, 0.02, 6, 28), 0xf7e8c9, [0.048, 0, 0], rotY90);
  // Rim
  add(new THREE.TorusGeometry(R - 0.135, 0.022, 6, 28), 0xd6dee8, [0, 0, 0], rotY90);
  // Spokes
  const count = 12;
  for (let i = 0; i < count; i++) {
    const g = new THREE.CylinderGeometry(0.0075, 0.0075, R - 0.17, 5);
    g.translate(0, 0.055 + (R - 0.17) / 2, 0);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((i / count) * Math.PI * 2, 0, 0));
    add(g, i % 2 === 0 ? 0xd6dee8 : 0xb9c4d2, [i % 2 === 0 ? 0.03 : -0.03, 0, 0], q);
  }
  // Hub + axle caps
  add(new THREE.CylinderGeometry(0.058, 0.058, 0.16, 12), 0xc3ccd8, [0, 0, 0], rotZ90);
  add(new THREE.SphereGeometry(0.036, 8, 6), 0x3a4150, [-0.09, 0, 0]);
  add(new THREE.SphereGeometry(0.036, 8, 6), 0x3a4150, [0.09, 0, 0]);
  // Orange spoke reflectors (make the rotation readable)
  add(new THREE.BoxGeometry(0.03, 0.11, 0.05), 0xffb020, [0.055, R * 0.45, 0]);
  add(new THREE.BoxGeometry(0.03, 0.11, 0.05), 0xffb020, [-0.055, -R * 0.45, 0]);

  const merged = mergeGeometries(parts, false);
  merged.computeBoundingSphere();
  const mesh = new THREE.Mesh(merged, wheelMat);
  mesh.castShadow = true;
  return mesh;
}

function makeFenderGeometry(shift) {
  const arc = 2.05;
  const g = new THREE.TorusGeometry(0.535, 0.031, 6, 20, arc);
  g.rotateZ(Math.PI / 2 - arc / 2 + shift);
  g.rotateY(Math.PI / 2);
  return g;
}

/**
 * Procedurally models a charming city bicycle (teal frame, cream fenders,
 * spoked wheels, chain, saddle, swept handlebars and a brass bell).
 */
export function createBicycle() {
  const mats = {
    frame: new THREE.MeshStandardMaterial({ color: 0x12a39c, roughness: 0.38, metalness: 0.35 }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x0c7f7b, roughness: 0.42, metalness: 0.35 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x252a33, roughness: 0.95 }),
    cream: new THREE.MeshStandardMaterial({ color: 0xf7e8c9, roughness: 0.62 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd6dee8, roughness: 0.26, metalness: 0.8 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x3a4150, roughness: 0.48, metalness: 0.55 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x8a5630, roughness: 0.8 }),
    leatherDark: new THREE.MeshStandardMaterial({ color: 0x6b4024, roughness: 0.8 }),
    reflector: new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xff6a00, emissiveIntensity: 0.45, roughness: 0.35 }),
    redLight: new THREE.MeshStandardMaterial({ color: 0xff4b3e, emissive: 0xff2010, emissiveIntensity: 1.0, roughness: 0.4 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd36b, emissiveIntensity: 1.2, roughness: 0.3 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xffcc45, roughness: 0.22, metalness: 0.85 }),
  };

  const group = new THREE.Group();
  group.name = 'Bicycle';

  /* ---------------- Wheels ---------------- */
  const rearWheel = makeWheel();
  rearWheel.position.copy(REAR_HUB);
  group.add(rearWheel);

  const steerPivot = new THREE.Group();
  steerPivot.position.copy(STEER_PIVOT);
  group.add(steerPivot);
  const steerGroup = new THREE.Group();
  steerPivot.add(steerGroup);
  const local = (x, y, z) => new THREE.Vector3(x - STEER_PIVOT.x, y - STEER_PIVOT.y, z - STEER_PIVOT.z);

  const frontWheel = makeWheel();
  frontWheel.position.copy(local(FRONT_HUB.x, FRONT_HUB.y, FRONT_HUB.z));
  steerGroup.add(frontWheel);

  /* ---------------- Frame (static) ---------------- */
  const frameBatch = new GeometryBatch();
  frameBatch.addBeam(SEAT_CLUSTER, HEAD_TOP, 0.043, mats.frame); // top tube
  frameBatch.addBeam(HEAD_BOTTOM, BB, 0.048, mats.frame); // down tube
  frameBatch.addBeam(BB, SEAT_CLUSTER, 0.044, mats.frame); // seat tube
  frameBatch.addBeam(HEAD_BOTTOM, new THREE.Vector3(0, 1.11, 0.378), 0.055, mats.frameDark); // head tube
  // chain stays & seat stays (pairs)
  for (const sx of [-0.075, 0.075]) {
    frameBatch.addBeam(BB.clone().setX(sx * 0.6), REAR_HUB.clone().setX(sx), 0.026, mats.frame);
    frameBatch.addBeam(SEAT_CLUSTER.clone().setX(sx * 0.45), REAR_HUB.clone().setX(sx), 0.024, mats.frame);
  }
  // Bottom bracket shell
  frameBatch.addCylinder(0.065, 0.065, 0.19, mats.frameDark, { pos: [BB.x, BB.y, BB.z], rot: [0, 0, Math.PI / 2], segments: 12 });
  // Frame lugs / joints
  frameBatch.addSphere(0.06, mats.frameDark, { pos: [SEAT_CLUSTER.x, SEAT_CLUSTER.y, SEAT_CLUSTER.z], segments: 8 });
  frameBatch.addSphere(0.055, mats.frameDark, { pos: [HEAD_TOP.x, HEAD_TOP.y, HEAD_TOP.z], segments: 8 });
  // Rear fender + mud flap
  frameBatch.add(makeFenderGeometry(-0.5), mats.cream, { pos: [REAR_HUB.x, REAR_HUB.y, REAR_HUB.z] });
  // Front fender lives on steering group below
  // Rear cargo rack
  for (const sx of [-0.11, 0.11]) {
    frameBatch.addBeam(new THREE.Vector3(sx, WHEEL_RADIUS + 0.47, -0.35), new THREE.Vector3(sx, WHEEL_RADIUS + 0.47, -0.86), 0.017, mats.chrome);
    frameBatch.addBeam(new THREE.Vector3(sx, WHEEL_RADIUS + 0.47, -0.55), new THREE.Vector3(sx, WHEEL_RADIUS, -0.63), 0.015, mats.chrome);
    frameBatch.addBeam(new THREE.Vector3(sx, WHEEL_RADIUS + 0.47, -0.8), new THREE.Vector3(sx * 0.7, WHEEL_RADIUS, -0.68), 0.015, mats.chrome);
  }
  for (const zz of [-0.42, -0.58, -0.74, -0.86]) {
    frameBatch.addBeam(new THREE.Vector3(-0.11, WHEEL_RADIUS + 0.47, zz), new THREE.Vector3(0.11, WHEEL_RADIUS + 0.47, zz), 0.014, mats.chrome);
  }
  const frameMesh = frameBatch.build({ castShadow: true, receiveShadow: true, name: 'BikeFrame' });
  group.add(frameMesh);

  // Rear reflector / tail light on the fender
  const tailLight = new THREE.Mesh(roundedBox(0.075, 0.11, 0.05, 0.02, 1), mats.redLight);
  tailLight.position.set(0, WHEEL_RADIUS + 0.44, -1.055);
  tailLight.rotation.x = -0.35;
  group.add(tailLight);

  // Seat post + saddle
  group.add(makeBeam(new THREE.Vector3(0, 1.0, -0.31), new THREE.Vector3(0, 1.155, -0.355), 0.03, mats.chrome));
  const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12), mats.leather);
  saddle.scale.set(1.0, 0.42, 1.42);
  saddle.position.set(0, 1.175, -0.37);
  saddle.castShadow = true;
  group.add(saddle);
  const saddleNose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), mats.leatherDark);
  saddleNose.scale.set(0.85, 0.55, 1.35);
  saddleNose.position.set(0, 1.178, -0.29);
  group.add(saddleNose);

  /* ---------------- Drivetrain ---------------- */
  const crankGroup = new THREE.Group();
  crankGroup.position.copy(BB);
  group.add(crankGroup);

  // Chainring + crank arms (rotate with crankGroup around X)
  const ringBatch = new GeometryBatch();
  const ringGeo = new THREE.TorusGeometry(0.118, 0.022, 6, 22);
  ringGeo.rotateY(Math.PI / 2);
  ringBatch.add(ringGeo, mats.darkMetal, { pos: [-0.105, 0, 0] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ringBatch.addBeam(
      new THREE.Vector3(-0.105, 0, 0),
      new THREE.Vector3(-0.105, Math.cos(a) * 0.1, Math.sin(a) * 0.1),
      0.014,
      mats.chrome,
      6,
    );
  }
  // Crank arms: left arm up (+Y), right arm down (-Y) — 180° apart.
  ringBatch.addRoundedBox(0.036, CRANK_LENGTH + 0.06, 0.058, 0.015, mats.chrome, { pos: [0.135, CRANK_LENGTH / 2, 0] });
  ringBatch.addRoundedBox(0.036, CRANK_LENGTH + 0.06, 0.058, 0.015, mats.chrome, { pos: [-0.135, -CRANK_LENGTH / 2, 0] });
  ringBatch.addCylinder(0.03, 0.03, 0.3, mats.chrome, { rot: [0, 0, Math.PI / 2], segments: 8 });
  const crankMesh = ringBatch.build({ castShadow: true, receiveShadow: false, name: 'Crankset' });
  crankGroup.add(crankMesh);

  // Rear sprocket
  const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.035, 14), mats.darkMetal);
  sprocket.castShadow = false;
  sprocket.rotation.z = Math.PI / 2;
  sprocket.position.set(-0.105, REAR_HUB.y, REAR_HUB.z);
  group.add(sprocket);

  // Chain: top & bottom runs (right side, x = -0.105)
  const chainBatch = new GeometryBatch();
  chainBatch.addBeam(
    new THREE.Vector3(-0.105, BB.y + 0.118, BB.z),
    new THREE.Vector3(-0.105, REAR_HUB.y + 0.06, REAR_HUB.z),
    0.014,
    mats.darkMetal,
    6,
  );
  chainBatch.addBeam(
    new THREE.Vector3(-0.105, BB.y - 0.118, BB.z),
    new THREE.Vector3(-0.105, REAR_HUB.y - 0.06, REAR_HUB.z),
    0.014,
    mats.darkMetal,
    6,
  );
  group.add(chainBatch.build({ castShadow: false, receiveShadow: false, name: 'Chain' }));

  // Cream chain guard with a teal pinstripe
  const guard = new THREE.Mesh(roundedBox(0.035, 0.115, 0.66, 0.05, 2), mats.cream);
  guard.position.set(-0.15, BB.y + 0.08, (BB.z + REAR_HUB.z) / 2 - 0.01);
  guard.rotation.x = -0.06;
  guard.castShadow = true;
  group.add(guard);
  const guardStripe = new THREE.Mesh(new THREE.BoxGeometry(0.037, 0.024, 0.54), mats.frame);
  guardStripe.position.set(-0.152, BB.y + 0.106, (BB.z + REAR_HUB.z) / 2 - 0.01);
  guardStripe.rotation.x = -0.06;
  guardStripe.castShadow = false;
  group.add(guardStripe);

  // Pedals (kept level; positioned every frame by the animator)
  const pedals = [];
  for (let i = 0; i < 2; i++) {
    const pedal = new THREE.Group();
    const body = new THREE.Mesh(roundedBox(0.135, 0.04, 0.105, 0.018, 1), mats.darkMetal);
    body.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.014, 0.03), mats.reflector);
    stripe.position.y = 0;
    stripe.castShadow = false;
    pedal.add(body, stripe);
    group.add(pedal);
    pedals.push(pedal);
  }

  /* ---------------- Steering assembly ---------------- */
  // Fork crown & blades
  const forkBatch = new GeometryBatch();
  forkBatch.addRoundedBox(0.25, 0.065, 0.095, 0.03, mats.frameDark, {
    pos: [local(0, 0.87, 0.47).x, local(0, 0.87, 0.47).y, local(0, 0.87, 0.47).z],
  });
  for (const sx of [-0.078, 0.078]) {
    forkBatch.addBeam(local(sx, 0.86, 0.475), local(sx, WHEEL_RADIUS, FRONT_HUB.z), 0.027, mats.frame);
    forkBatch.addSphere(0.036, mats.chrome, { pos: [local(sx, WHEEL_RADIUS, FRONT_HUB.z).x, local(sx, WHEEL_RADIUS, FRONT_HUB.z).y, local(sx, WHEEL_RADIUS, FRONT_HUB.z).z], segments: 8 });
  }
  // Front fender
  const fFender = makeFenderGeometry(0.42);
  forkBatch.add(fFender, mats.cream, { pos: [local(0, WHEEL_RADIUS, FRONT_HUB.z).x, local(0, WHEEL_RADIUS, FRONT_HUB.z).y, local(0, WHEEL_RADIUS, FRONT_HUB.z).z] });
  // Headlamp housing on fork crown
  forkBatch.addCylinder(0.07, 0.055, 0.11, mats.frameDark, {
    pos: [local(0, 0.96, 0.53).x, local(0, 0.96, 0.53).y, local(0, 0.96, 0.53).z],
    rot: [Math.PI / 2, 0, 0],
    segments: 10,
  });
  steerGroup.add(forkBatch.build({ castShadow: true, receiveShadow: true, name: 'Fork' }));
  const lampLens = new THREE.Mesh(new THREE.CircleGeometry(0.058, 12), mats.lamp);
  lampLens.castShadow = false;
  lampLens.position.copy(local(0, 0.96, 0.588));
  steerGroup.add(lampLens);

  // Stem
  const stem = makeBeam(local(0, 1.09, 0.385), local(0, 1.265, 0.40), 0.034, mats.chrome);
  steerGroup.add(stem);

  // Swept-back city handlebar
  const barPoints = [
    local(-0.33, 1.245, 0.27),
    local(-0.25, 1.285, 0.375),
    local(-0.09, 1.272, 0.425),
    local(0.09, 1.272, 0.425),
    local(0.25, 1.285, 0.375),
    local(0.33, 1.245, 0.27),
  ];
  const bar = makeCurveTube(barPoints, 0.022, mats.chrome, 22, 8);
  steerGroup.add(bar);

  // Leather grips
  for (const sx of [-1, 1]) {
    const grip = makeBeam(local(sx * 0.305, 1.264, 0.305), local(sx * 0.352, 1.238, 0.20), 0.039, mats.leather, 9);
    grip.castShadow = false;
    steerGroup.add(grip);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 9, 7), mats.leatherDark);
    cap.castShadow = false;
    cap.position.copy(local(sx * 0.353, 1.237, 0.198));
    steerGroup.add(cap);
  }

  // Hand grip markers (world-relative targets for the pelican's wings)
  const gripL = new THREE.Object3D();
  gripL.position.copy(local(0.327, 1.252, 0.262));
  steerGroup.add(gripL);
  const gripR = new THREE.Object3D();
  gripR.position.copy(local(-0.327, 1.252, 0.262));
  steerGroup.add(gripR);

  // Brass bell on the left side of the bar
  const bell = new THREE.Group();
  bell.position.copy(local(0.165, 1.295, 0.415));
  const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.025, 10), mats.chrome);
  bellBase.position.y = 0.012;
  const bellDome = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.gold);
  bellDome.position.y = 0.022;
  bellDome.castShadow = true;
  const bellLever = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.016, 0.02), mats.chrome);
  bellLever.castShadow = false;
  bellLever.position.set(-0.055, 0.03, -0.02);
  bell.add(bellBase, bellDome, bellLever);
  bell.rotation.z = -0.2;
  steerGroup.add(bell);

  // Small front number plate / badge on the head tube
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.055, 14), mats.cream);
  badge.position.copy(local(0, 0.98, 0.462));
  badge.rotation.x = -0.48;
  badge.castShadow = false;
  steerGroup.add(badge);

  const api = {
    group,
    mats,
    steerGroup,
    steerPivot,
    rearWheel,
    frontWheel,
    crankGroup,
    pedals,
    gripL,
    gripR,
    bell,
    wheelRadius: WHEEL_RADIUS,
    crankLength: CRANK_LENGTH,
    bb: BB.clone(),
    frontHub: FRONT_HUB.clone(),
    rearHub: REAR_HUB.clone(),
    steerAngle: 0,
    crankAngle: 0,
    wheelAngle: 0,
    bellShake: 0,
  };

  /** Advance wheel + crank rotations and place pedals. */
  api.updateDrive = (dt, speed, pedaling = 1) => {
    // Angular velocity (rad/s) from linear speed; assumes caller passes model-space-ish speed.
    api.wheelAngle += (speed / WHEEL_RADIUS) * dt;
    const prevCrank = api.crankAngle;
    api.crankAngle += (speed / WHEEL_RADIUS) * 0.46 * dt * pedaling;
    api.rearWheel.rotation.x = api.wheelAngle;
    api.frontWheel.rotation.x = api.wheelAngle;
    api.crankGroup.rotation.x = api.crankAngle;
    const phi = api.crankAngle;
    const L = CRANK_LENGTH;
    // Left pedal (+X) at +Y arm, right pedal (-X) at -Y arm.
    _v1.set(0.155, BB.y + Math.cos(phi) * L, BB.z + Math.sin(phi) * L);
    _v2.set(-0.155, BB.y - Math.cos(phi) * L, BB.z - Math.sin(phi) * L);
    api.pedals[0].position.copy(_v1);
    api.pedals[1].position.copy(_v2);
    api.pedals[0].rotation.x = Math.sin(phi) * 0.18;
    api.pedals[1].rotation.x = -Math.sin(phi) * 0.18;
    return prevCrank;
  };

  api.setSteer = (angle) => {
    api.steerAngle = angle;
    steerGroup.rotation.y = angle;
  };

  api.ringBell = () => {
    api.bellShake = 1;
  };

  api.updateBell = (dt) => {
    if (api.bellShake > 0.001) {
      api.bellShake = Math.max(0, api.bellShake - dt * 2.6);
      bell.rotation.z = -0.2 + Math.sin(api.bellShake * 42) * 0.3 * api.bellShake;
    } else {
      bell.rotation.z = -0.2;
    }
  };

  return api;
}
