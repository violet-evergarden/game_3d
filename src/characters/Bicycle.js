import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox, makeBeam, makeCurveTube, GeometryBatch } from '../utils/three.js';
import { bikeType } from '../game/BikeTypes.js';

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
const wheelMatGold = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.82, emissive: 0x4a3200, emissiveIntensity: 0.3 });

/**
 * Whole wheel (tire, cream sidewalls, rim, spokes, hub, reflectors) baked into a
 * single vertex-coloured mesh so each wheel costs exactly one draw call.
 */
function makeWheel(style = {}) {
  const R = WHEEL_RADIUS;
  const parts = [];
  const m = new THREE.Matrix4();
  const rotY90 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
  const rotZ90 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
  const add = (geo, hex, pos = [0, 0, 0], quat = null) => {
    m.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), quat || new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    parts.push(tint(geo, hex, m.clone()));
  };

  // Tire (chunkier knobby tyre for mountain / BMX / stunt bikes; gold rim for the golden bike)
  const tireHex = style.tire ?? 0x252a33;
  add(new THREE.TorusGeometry(R - 0.065, style.chunky ? 0.086 : 0.066, 10, 30), tireHex, [0, 0, 0], rotY90);
  // Sidewall stripes (classic cream walls, or whitewalls on the retro bike)
  const wallHex = style.whitewall ? 0xffffff : 0xf7e8c9;
  add(new THREE.TorusGeometry(R - 0.118, style.whitewall ? 0.03 : 0.02, 6, 28), wallHex, [-0.048, 0, 0], rotY90);
  add(new THREE.TorusGeometry(R - 0.118, style.whitewall ? 0.03 : 0.02, 6, 28), wallHex, [0.048, 0, 0], rotY90);
  // Rim
  add(new THREE.TorusGeometry(R - 0.135, 0.022, 6, 28), style.metal ?? 0xd6dee8, [0, 0, 0], rotY90);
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
  const mesh = new THREE.Mesh(merged, style.gold ? wheelMatGold : wheelMat);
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
export function createBicycle(typeId = 'standard') {
  const tdef = bikeType(typeId);
  const st = tdef.style || {};
  const gold = Boolean(st.gold);
  const mats = {
    frame: new THREE.MeshStandardMaterial({ color: st.frame ?? 0x12a39c, roughness: gold ? 0.2 : 0.38, metalness: gold ? 0.88 : 0.35, emissive: gold ? 0x5a3a00 : 0x000000, emissiveIntensity: gold ? 0.3 : 0 }),
    frameDark: new THREE.MeshStandardMaterial({ color: st.frameDark ?? 0x0c7f7b, roughness: gold ? 0.24 : 0.42, metalness: gold ? 0.85 : 0.35 }),
    tire: new THREE.MeshStandardMaterial({ color: st.tire ?? 0x252a33, roughness: 0.95 }),
    cream: new THREE.MeshStandardMaterial({ color: st.cream ?? 0xf7e8c9, roughness: 0.62, metalness: st.cream != null ? 0.25 : 0 }),
    chrome: new THREE.MeshStandardMaterial({ color: st.metal ?? 0xd6dee8, roughness: 0.26, metalness: 0.8 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x3a4150, roughness: 0.48, metalness: 0.55 }),
    leather: new THREE.MeshStandardMaterial({ color: st.saddle ?? 0x8a5630, roughness: 0.8 }),
    leatherDark: new THREE.MeshStandardMaterial({ color: st.saddleDark ?? 0x6b4024, roughness: 0.8 }),
    reflector: new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xff6a00, emissiveIntensity: 0.45, roughness: 0.35 }),
    redLight: new THREE.MeshStandardMaterial({ color: 0xff4b3e, emissive: 0xff2010, emissiveIntensity: 1.0, roughness: 0.4 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd36b, emissiveIntensity: 1.2, roughness: 0.3 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xffcc45, roughness: 0.22, metalness: 0.85 }),
    accent: new THREE.MeshStandardMaterial({ color: st.accent ?? 0xffb020, roughness: 0.4, metalness: 0.3, emissive: st.accent ?? 0xffb020, emissiveIntensity: 0.18 }),
    blueLight: new THREE.MeshStandardMaterial({ color: 0x2f7bff, emissive: 0x1a55ff, emissiveIntensity: 1.4, roughness: 0.3 }),
  };

  const group = new THREE.Group();
  group.name = 'Bicycle';

  /* ---------------- Wheels ---------------- */
  const rearWheel = makeWheel(st);
  rearWheel.position.copy(REAR_HUB);
  group.add(rearWheel);
  if (st.discRear) {
    // racing bike: solid aero disc wheel cover
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_RADIUS - 0.12, WHEEL_RADIUS - 0.12, 0.035, 24), mats.frameDark);
    disc.rotation.z = Math.PI / 2;
    disc.castShadow = false;
    rearWheel.add(disc);
  }

  const steerPivot = new THREE.Group();
  steerPivot.position.copy(STEER_PIVOT);
  group.add(steerPivot);
  const steerGroup = new THREE.Group();
  steerPivot.add(steerGroup);
  const local = (x, y, z) => new THREE.Vector3(x - STEER_PIVOT.x, y - STEER_PIVOT.y, z - STEER_PIVOT.z);

  const frontWheel = makeWheel(st);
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
  // Rear fender + mud flap (not on mountain / road / BMX / stunt / racing bikes)
  if (st.fender !== false) frameBatch.add(makeFenderGeometry(-0.5), mats.cream, { pos: [REAR_HUB.x, REAR_HUB.y, REAR_HUB.z] });
  // Front fender lives on steering group below
  // Rear cargo rack
  if (st.rack !== false) {
    for (const sx of [-0.11, 0.11]) {
      frameBatch.addBeam(new THREE.Vector3(sx, WHEEL_RADIUS + 0.47, -0.35), new THREE.Vector3(sx, WHEEL_RADIUS + 0.47, -0.86), 0.017, mats.chrome);
      frameBatch.addBeam(new THREE.Vector3(sx, WHEEL_RADIUS + 0.47, -0.55), new THREE.Vector3(sx, WHEEL_RADIUS, -0.63), 0.015, mats.chrome);
      frameBatch.addBeam(new THREE.Vector3(sx, WHEEL_RADIUS + 0.47, -0.8), new THREE.Vector3(sx * 0.7, WHEEL_RADIUS, -0.68), 0.015, mats.chrome);
    }
    for (const zz of [-0.42, -0.58, -0.74, -0.86]) {
      frameBatch.addBeam(new THREE.Vector3(-0.11, WHEEL_RADIUS + 0.47, zz), new THREE.Vector3(0.11, WHEEL_RADIUS + 0.47, zz), 0.014, mats.chrome);
    }
  }
  // 4.0: frame accents — battery pack, gold/dark decal plates, reinforced gusset
  if (st.battery) {
    frameBatch.addRoundedBox(0.075, 0.13, 0.42, 0.03, mats.frameDark, { pos: [0, 0.68, 0.2], rot: [0.72, 0, 0] });
    frameBatch.addBox(0.06, 0.035, 0.12, mats.accent, { pos: [0, 0.73, 0.3], rot: [0.72, 0, 0] });
  }
  if (st.decal) {
    frameBatch.addRoundedBox(0.05, 0.09, 0.4, 0.02, mats.accent, { pos: [0, 0.71, 0.2], rot: [0.72, 0, 0] });
  }
  if (st.chunky) {
    frameBatch.addBox(0.11, 0.05, 0.2, mats.accent, { pos: [0, 0.9, 0.42], rot: [0.48, 0, 0] });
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

  // Chain guard with a frame-coloured pinstripe
  if (st.guard !== false) {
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
  }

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
  if (st.fender !== false) {
    const fFender = makeFenderGeometry(0.42);
    forkBatch.add(fFender, mats.cream, { pos: [local(0, WHEEL_RADIUS, FRONT_HUB.z).x, local(0, WHEEL_RADIUS, FRONT_HUB.z).y, local(0, WHEEL_RADIUS, FRONT_HUB.z).z] });
  }
  if (st.suspension) {
    // mountain bike: chunky fork sliders
    for (const sx of [-0.078, 0.078]) {
      forkBatch.addCylinder(0.05, 0.05, 0.3, mats.accent, { pos: [local(sx, 0.64, 0.545).x, local(sx, 0.64, 0.545).y, local(sx, 0.64, 0.545).z], rot: [0.28, 0, 0], segments: 8 });
    }
  }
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

  // Stem (taller riser stem for mountain / BMX / stunt bikes)
  const rise = st.riser ? 0.075 : 0;
  const stem = makeBeam(local(0, 1.09, 0.385), local(0, 1.265 + rise, 0.40), 0.034, mats.chrome);
  steerGroup.add(stem);

  // Handlebar silhouettes: swept city bar / drop racing bar / wide riser bar
  let gripPos;
  if (st.dropBar) {
    // 公路 / 赛车弯把
    const barPoints = [
      local(-0.34, 1.24, 0.2), local(-0.3, 1.275, 0.4), local(-0.2, 1.28, 0.5),
      local(0.2, 1.28, 0.5), local(0.3, 1.275, 0.4), local(0.34, 1.24, 0.2),
      local(0.34, 1.16, 0.3), local(0.32, 1.1, 0.48),
    ];
    const bar = makeCurveTube(barPoints, 0.02, mats.chrome, 28, 8);
    steerGroup.add(bar);
    // mirrored hook on the other side is implied by the symmetric tube above; add the left hook
    const hookL = makeCurveTube([local(-0.34, 1.24, 0.2), local(-0.34, 1.16, 0.3), local(-0.32, 1.1, 0.48)], 0.02, mats.chrome, 10, 8);
    steerGroup.add(hookL);
    gripPos = { x: 0.325, y: 1.235, z: 0.24 };
    for (const sx of [-1, 1]) {
      const grip = makeBeam(local(sx * 0.34, 1.235, 0.22), local(sx * 0.34, 1.2, 0.12), 0.036, mats.leather, 9);
      grip.castShadow = false;
      steerGroup.add(grip);
    }
  } else if (st.riser) {
    // 山地 / BMX / 特技高把
    const W = st.tallBar ? 0.4 : 0.36;
    const barPoints = [
      local(-W, 1.255 + rise, 0.3), local(-W * 0.72, 1.285 + rise, 0.4), local(-0.1, 1.272 + rise, 0.43),
      local(0.1, 1.272 + rise, 0.43), local(W * 0.72, 1.285 + rise, 0.4), local(W, 1.255 + rise, 0.3),
    ];
    const bar = makeCurveTube(barPoints, 0.024, mats.chrome, 22, 8);
    steerGroup.add(bar);
    // cross-brace for the tall bars
    steerGroup.add(makeBeam(local(-0.16, 1.31 + rise, 0.42), local(0.16, 1.31 + rise, 0.42), 0.02, mats.accent, 8));
    gripPos = { x: W * 0.95, y: 1.258 + rise, z: 0.29 };
    for (const sx of [-1, 1]) {
      const grip = makeBeam(local(sx * W * 0.88, 1.28 + rise, 0.34), local(sx * W, 1.255 + rise, 0.27), 0.04, mats.leather, 9);
      grip.castShadow = false;
      steerGroup.add(grip);
    }
  } else {
    // 经典后掠城市车把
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
    for (const sx of [-1, 1]) {
      const grip = makeBeam(local(sx * 0.305, 1.264, 0.305), local(sx * 0.352, 1.238, 0.20), 0.039, mats.leather, 9);
      grip.castShadow = false;
      steerGroup.add(grip);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 9, 7), mats.leatherDark);
      cap.castShadow = false;
      cap.position.copy(local(sx * 0.353, 1.237, 0.198));
      steerGroup.add(cap);
    }
    gripPos = { x: 0.327, y: 1.252, z: 0.262 };
  }

  // Hand grip markers (world-relative targets for the pelican's wings)
  const gripL = new THREE.Object3D();
  gripL.position.copy(local(gripPos.x, gripPos.y, gripPos.z));
  steerGroup.add(gripL);
  const gripR = new THREE.Object3D();
  gripR.position.copy(local(-gripPos.x, gripPos.y, gripPos.z));
  steerGroup.add(gripR);

  /* ---------------- 4.0 accessories (per bike type) ---------------- */
  if (st.basket) {
    // front wire basket
    const bw = st.bigBasket ? 0.46 : 0.36;
    const bh = st.bigBasket ? 0.3 : 0.24;
    const bd = st.bigBasket ? 0.32 : 0.26;
    const bb = new GeometryBatch();
    bb.addBox(bw, 0.03, bd, mats.cream, { pos: [0, 0.95, 0.66] });
    bb.addBox(bw, 0.03, bd, mats.leatherDark, { pos: [0, 0.95 + bh, 0.66] });
    for (const sx of [-1, 1]) {
      bb.addBox(0.025, bh, 0.025, mats.leatherDark, { pos: [sx * bw / 2, 0.95 + bh / 2, 0.66 + bd / 2] });
      bb.addBox(0.025, bh, 0.025, mats.leatherDark, { pos: [sx * bw / 2, 0.95 + bh / 2, 0.66 - bd / 2] });
    }
    for (const sz of [-1, 1]) bb.addBox(bw, bh, 0.02, mats.cream, { pos: [0, 0.95 + bh / 2, 0.66 + sz * bd / 2], scale: [1, 0.92, 1] });
    const basket = bb.build({ castShadow: true, receiveShadow: false, name: 'BikeBasket' });
    basket.position.set(0, 0, 0);
    const holder = new THREE.Group();
    holder.position.copy(local(0, 0, 0));
    holder.add(basket);
    steerGroup.add(holder);
  }
  if (st.pegs) {
    const pegMat = mats.darkMetal;
    for (const sx of [-1, 1]) {
      const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.24, 10), pegMat);
      rp.rotation.z = Math.PI / 2;
      rp.position.set(sx * 0.2, REAR_HUB.y, REAR_HUB.z);
      rp.castShadow = true;
      group.add(rp);
      const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.22, 10), mats.accent);
      fp.rotation.z = Math.PI / 2;
      fp.position.copy(local(sx * 0.18, 0.55, 0.54));
      fp.castShadow = true;
      steerGroup.add(fp);
    }
  }
  if (st.lightbar) {
    // police bike: red / blue strobes on a seat-post mast
    const mast = makeBeam(new THREE.Vector3(0, 1.0, -0.31), new THREE.Vector3(0, 1.36, -0.46), 0.018, mats.chrome, 6);
    group.add(mast);
    const red = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), mats.redLight);
    red.position.set(0.085, 1.39, -0.47);
    const blue = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), mats.blueLight);
    blue.position.set(-0.085, 1.39, -0.47);
    group.add(red, blue);
    // side pannier box
    const box = new THREE.Mesh(roundedBox(0.2, 0.24, 0.4, 0.04, 1), mats.frameDark);
    box.position.set(0, WHEEL_RADIUS + 0.6, -0.72);
    box.castShadow = true;
    group.add(box);
  }
  if (st.headlight) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), mats.lamp);
    hl.position.copy(local(0, 1.02, 0.56));
    steerGroup.add(hl);
  }
  if (st.gold) {
    // golden bike: bumper trim + glowing bell + sparkly streamers
    const trim = new THREE.Mesh(roundedBox(0.34, 0.03, 0.03, 0.012, 1), mats.gold);
    trim.position.set(0, 0.98, 0.48);
    group.add(trim);
  }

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
    type: tdef.id,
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
