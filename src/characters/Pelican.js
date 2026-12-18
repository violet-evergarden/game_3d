import * as THREE from 'three';
import { createBicycle } from './Bicycle.js';
import { PelicanAnimator } from './PelicanAnimation.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox, makeLimbGeometry, GeometryBatch } from '../utils/three.js';
import { polarXZ, PELICAN_SCALE } from '../game/constants.js';

/** Head/beak anchor points in model space (before root scaling). */
export const HEAD_CENTER = new THREE.Vector3(0, 2.49, 0.19);
export const BEAK_PIVOT = new THREE.Vector3(0, 2.45, 0.39);

const BODY_PIVOT_POS = new THREE.Vector3(0, 1.235, -0.34);
const HEAD_PIVOT_POS = new THREE.Vector3(0, 2.40, 0.08);

/** Merge several primitives with per-part colours into one vertex-coloured geometry. */
function buildColoredGeometry(parts) {
  const geos = [];
  for (const p of parts) {
    let g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    g.deleteAttribute('uv');
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(p.pos?.[0] || 0, p.pos?.[1] || 0, p.pos?.[2] || 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rot?.[0] || 0, p.rot?.[1] || 0, p.rot?.[2] || 0)),
      new THREE.Vector3(p.scale?.[0] ?? 1, p.scale?.[1] ?? 1, p.scale?.[2] ?? 1),
    );
    g.applyMatrix4(m);
    const c = new THREE.Color(p.color);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false);
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Build a closed lofted tube along +Z from elliptical sections.
 * Each section: { z, cy, hw, hh }. colorFn(y, z, u) returns a THREE.Color.
 */
function makeLoftGeometry(sections, radialSegments, colorFn) {
  const positions = [];
  const colors = [];
  const indices = [];
  const ringCount = radialSegments + 1;
  const zMin = sections[0].z;
  const zMax = sections[sections.length - 1].z;
  const col = new THREE.Color();
  for (let s = 0; s < sections.length; s++) {
    const sec = sections[s];
    const u = (sec.z - zMin) / (zMax - zMin);
    for (let j = 0; j < ringCount; j++) {
      const t = (j / radialSegments) * Math.PI * 2;
      const x = Math.cos(t) * sec.hw;
      const y = sec.cy + Math.sin(t) * sec.hh;
      positions.push(x, y, sec.z);
      if (colorFn) {
        colorFn(x, y, sec.z, u, sec, col);
        colors.push(col.r, col.g, col.b);
      }
    }
  }
  for (let s = 0; s < sections.length - 1; s++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = s * ringCount + j;
      const b = (s + 1) * ringCount + j;
      const c = s * ringCount + j + 1;
      const d = (s + 1) * ringCount + j + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // End caps
  const addCap = (secIndex, flip) => {
    const sec = sections[secIndex];
    const centerIndex = positions.length / 3;
    positions.push(0, sec.cy, sec.z);
    if (colorFn) {
      colorFn(0, sec.cy, sec.z, (sec.z - zMin) / (zMax - zMin), sec, col);
      colors.push(col.r, col.g, col.b);
    }
    for (let j = 0; j < radialSegments; j++) {
      const a = secIndex * ringCount + j;
      const b = secIndex * ringCount + j + 1;
      if (flip) indices.push(centerIndex, b, a);
      else indices.push(centerIndex, a, b);
    }
  };
  addCap(0, true);
  addCap(sections.length - 1, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (colorFn) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function buildUpperBeakGeometry() {
  const sections = [
    { z: -0.04, cy: 0.035, hw: 0.115, hh: 0.078 },
    { z: 0.15, cy: 0.05, hw: 0.15, hh: 0.074 },
    { z: 0.37, cy: 0.048, hw: 0.142, hh: 0.064 },
    { z: 0.58, cy: 0.028, hw: 0.12, hh: 0.055 },
    { z: 0.78, cy: 0.002, hw: 0.094, hh: 0.048 },
    { z: 0.92, cy: -0.028, hw: 0.065, hh: 0.042 },
    { z: 0.995, cy: -0.078, hw: 0.032, hh: 0.035 },
    { z: 1.025, cy: -0.132, hw: 0.008, hh: 0.018 },
  ];
  const c0 = new THREE.Color(0xffc63a);
  const c1 = new THREE.Color(0xff9c1e);
  const c2 = new THREE.Color(0xfc7e1c);
  const c3 = new THREE.Color(0xf25c26);
  const c4 = new THREE.Color(0xde3f2b);
  return makeLoftGeometry(sections, 12, (x, y, z, u, sec, out) => {
    if (u < 0.35) out.copy(c0).lerp(c1, u / 0.35);
    else if (u < 0.68) out.copy(c1).lerp(c2, (u - 0.35) / 0.33);
    else if (u < 0.9) out.copy(c2).lerp(c3, (u - 0.68) / 0.22);
    else out.copy(c3).lerp(c4, (u - 0.9) / 0.1);
    // Slightly brighter ridge along the top of the bill.
    const top = Math.max(0, (y - sec.cy) / sec.hh);
    out.offsetHSL(0, 0, top * 0.035);
  });
}

function buildPouchGeometry() {
  const zs = [-0.03, 0.1, 0.28, 0.46, 0.62, 0.78, 0.9, 0.98, 1.01];
  const tops = [-0.005, -0.008, -0.004, -0.01, -0.02, -0.035, -0.062, -0.105, -0.125];
  const depths = [0.09, 0.33, 0.405, 0.335, 0.24, 0.14, 0.068, 0.028, 0.01];
  const hws = [0.1, 0.148, 0.165, 0.146, 0.112, 0.08, 0.05, 0.03, 0.012];
  const sections = zs.map((z, i) => ({
    z,
    cy: tops[i] - depths[i] / 2,
    hh: depths[i] / 2,
    hw: hws[i],
  }));
  const topC = new THREE.Color(0xff922c);
  const midC = new THREE.Color(0xf14d38);
  const botC = new THREE.Color(0xd0284b);
  return makeLoftGeometry(sections, 14, (x, y, z, u, sec, out) => {
    const v = THREE.MathUtils.clamp((y - (sec.cy - sec.hh)) / (2 * sec.hh), 0, 1);
    if (v < 0.5) out.copy(botC).lerp(midC, v / 0.5);
    else out.copy(midC).lerp(topC, (v - 0.5) / 0.5);
    // Deeper red toward the hanging bottom-front belly of the pouch.
    const front = Math.sin(Math.min(1, z / 0.5) * Math.PI);
    out.lerp(botC, (1 - v) * front * 0.24);
  });
}

export class Pelican {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'PelicanRider';
    this.root.scale.setScalar(PELICAN_SCALE);

    this.tilt = new THREE.Group();
    this.tilt.name = 'Tilt';
    this.root.add(this.tilt);

    // ---------- Bicycle ----------
    this.bike = createBicycle();
    this.tilt.add(this.bike.group);

    // ---------- Materials ----------
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, ...o });
    const mats = {
      feather: std({ color: 0xfffaf0, roughness: 0.78 }),
      featherCream: std({ color: 0xfff0d8, roughness: 0.82 }),
      featherShade: std({ color: 0xeef2f1, roughness: 0.8 }),
      featherDark: std({ color: 0x4d5a74, roughness: 0.75 }),
      brow: std({ color: 0x394150, roughness: 0.7 }),
      beak: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.02 }),
      pouch: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.02 }),
      eyeWhite: std({ color: 0xffffff, roughness: 0.22 }),
      iris: std({ color: 0x2b7bc9, roughness: 0.25 }),
      pupil: std({ color: 0x10151d, roughness: 0.18 }),
      highlight: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      eye: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.0 }),
      leg: std({ color: 0xffa41f, roughness: 0.58 }),
      foot: std({ color: 0xffb226, roughness: 0.62 }),
      scarf: std({ color: 0xe63c48, roughness: 0.72 }),
      scarfTip: std({ color: 0xfff3da, roughness: 0.75 }),
      nostril: std({ color: 0x8a3a16, roughness: 0.5 }),
    };
    this.mats = mats;

    // ---------- Rider (pelican body) ----------
    this.rider = new THREE.Group();
    this.rider.name = 'PelicanBody';
    this.tilt.add(this.rider);

    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.copy(BODY_PIVOT_POS);
    this.rider.add(this.bodyPivot);
    this.bodyInner = new THREE.Group();
    this.bodyInner.position.copy(BODY_PIVOT_POS).multiplyScalar(-1);
    this.bodyPivot.add(this.bodyInner);

    // Torso — a plump forward-leaning egg
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 26, 20), mats.feather);
    torso.scale.set(0.96, 1.08, 1.14);
    torso.position.set(0, 1.64, -0.31);
    torso.rotation.x = -0.34;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyInner.add(torso);

    // Layered back feathers break up the round silhouette from the chase camera (merged)
    const backBatch = new GeometryBatch();
    const backFeatherDefs = [
      [0, 1.89, -0.48, 0.2, 0.48, 0],
      [0.17, 1.8, -0.44, 0.3, 0.6, 0.36],
      [-0.17, 1.8, -0.44, 0.3, 0.6, -0.36],
      [0.08, 1.66, -0.52, 0.55, 0.7, 0.18],
      [-0.09, 1.62, -0.5, 0.6, 0.7, -0.2],
    ];
    for (const [bx, by, bz, brx, brz, bry] of backFeatherDefs) {
      backBatch.addSphere(0.16, mats.featherCream, {
        pos: [bx, by, bz],
        scale: [1.0, 0.32, 1.25],
        rot: [brx, bry, brz * 0.4],
        segments: 12,
      });
    }
    this.bodyInner.add(backBatch.build({ castShadow: false, receiveShadow: false, name: 'BackFeathers' }));

    // Tail feathers (merged into one mesh)
    const tailBatch = new GeometryBatch();
    for (let i = -1; i <= 1; i++) {
      tailBatch.add(new THREE.ConeGeometry(0.085, 0.4, 6), mats.featherCream, {
        pos: [i * 0.12, 1.52 + (i === 0 ? 0.03 : 0), -0.685],
        rot: [-1.22, 0, i * 0.28],
        scale: [1, 1, 0.55 + (i === 0 ? 0.1 : 0)],
      });
    }
    this.bodyInner.add(tailBatch.build({ castShadow: true, receiveShadow: false, name: 'TailFeathers' }));

    // Fluffy shoulder puffs (static part of wings, merged)
    this.shoulderL = new THREE.Object3D();
    this.shoulderL.position.set(0.36, 1.875, -0.11);
    this.shoulderR = new THREE.Object3D();
    this.shoulderR.position.set(-0.36, 1.875, -0.11);
    this.bodyInner.add(this.shoulderL, this.shoulderR);
    const puffBatch = new GeometryBatch();
    for (const sx of [1, -1]) {
      puffBatch.addSphere(0.155, mats.feather, { pos: [sx * 0.36, 1.875, -0.11], scale: [0.95, 1.0, 1.08], segments: 14 });
    }
    this.bodyInner.add(puffBatch.build({ castShadow: true, receiveShadow: true, name: 'ShoulderPuffs' }));

    // Hip anchors
    this.hipL = new THREE.Object3D();
    this.hipL.position.set(0.185, 1.385, -0.27);
    this.hipR = new THREE.Object3D();
    this.hipR.position.set(-0.185, 1.385, -0.27);
    this.bodyInner.add(this.hipL, this.hipR);

    // Neck (S-curved tube + base puff, merged)
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.94, -0.15),
      new THREE.Vector3(0, 2.1, -0.1),
      new THREE.Vector3(0, 2.26, -0.035),
      new THREE.Vector3(0, 2.39, 0.05),
    ]);
    const neckBatch = new GeometryBatch();
    neckBatch.add(new THREE.TubeGeometry(neckCurve, 16, 0.118, 11, false), mats.feather);
    neckBatch.addSphere(0.17, mats.feather, { pos: [0, 1.93, -0.16], scale: [1.22, 0.72, 1.1], segments: 14 });
    this.bodyInner.add(neckBatch.build({ castShadow: true, receiveShadow: true, name: 'Neck' }));

    // Scarf collar + knot
    const collarGeo = new THREE.TorusGeometry(0.135, 0.052, 8, 20);
    const collar = new THREE.Mesh(collarGeo, mats.scarf);
    collar.position.set(0, 2.025, -0.11);
    collar.rotation.x = Math.PI / 2 - 0.25;
    collar.castShadow = true;
    this.bodyInner.add(collar);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), mats.scarf);
    knot.position.set(0.115, 2.03, -0.235);
    knot.scale.set(1.1, 0.9, 0.85);
    knot.castShadow = true;
    this.bodyInner.add(knot);

    // Scarf tails (chain of segments waving behind the pelican)
    this.scarfTails = [];
    const buildTail = (offsetX, segCount, width, length) => {
      const segs = [];
      let parent = this.bodyInner;
      for (let i = 0; i < segCount; i++) {
        const pivot = new THREE.Group();
        if (i === 0) pivot.position.set(offsetX, 2.02, -0.265);
        else pivot.position.set(0, 0, -length);
        parent.add(pivot);
        const mesh = new THREE.Mesh(roundedBox(width, 0.024, length * 0.96, 0.012, 1), i === segCount - 1 ? mats.scarfTip : mats.scarf);
        mesh.position.z = -length * 0.5;
        mesh.castShadow = i < 2;
        pivot.add(mesh);
        segs.push({ pivot, mesh, baseZ: i === 0 ? offsetX : 0 });
        parent = pivot;
      }
      this.scarfTails.push({ segs, length, width });
    };
    buildTail(0.135, 5, 0.108, 0.16);
    buildTail(0.065, 4, 0.088, 0.145);

    // ---------- Head ----------
    this.headPivot = new THREE.Group();
    this.headPivot.position.copy(HEAD_PIVOT_POS);
    this.bodyInner.add(this.headPivot);
    this.headInner = new THREE.Group();
    this.headInner.position.copy(HEAD_PIVOT_POS).multiplyScalar(-1);
    this.headPivot.add(this.headInner);

    const HC = HEAD_CENTER;
    const headBatch = new GeometryBatch();
    headBatch.addSphere(0.27, mats.feather, { pos: [HC.x, HC.y, HC.z], scale: [1.0, 0.97, 1.02], segments: 26 });
    for (let i = -1; i <= 1; i++) {
      headBatch.add(new THREE.ConeGeometry(0.05, 0.22 - Math.abs(i) * 0.035, 6), mats.feather, {
        pos: [i * 0.065, HC.y + 0.205, HC.z - 0.135],
        rot: [-0.95, 0, i * -0.32],
      });
    }
    const headMesh = headBatch.build({ castShadow: true, receiveShadow: true, name: 'Head' });
    this.headInner.add(headMesh);

    // Eyes — each eyeball (sclera + iris + pupil + glints) merged into one mesh
    this.eyes = [];
    for (const side of [1, -1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.148, HC.y + 0.058, HC.z + 0.178);
      eyeGroup.rotation.y = side * 0.46;
      const eyeGeo = buildColoredGeometry([
        { geo: new THREE.SphereGeometry(0.094, 18, 14), color: 0xffffff, scale: [0.86, 1.0, 0.5] },
        { geo: new THREE.SphereGeometry(0.06, 14, 10), color: 0x2b7bc9, pos: [side * -0.008, 0.0, 0.036], scale: [0.95, 1.0, 0.5] },
        { geo: new THREE.SphereGeometry(0.04, 12, 9), color: 0x10151d, pos: [side * -0.01, 0.0, 0.057], scale: [0.95, 1.0, 0.45] },
        { geo: new THREE.SphereGeometry(0.016, 8, 6), color: 0xffffff, pos: [side * -0.01 + 0.022, 0.026, 0.072] },
        { geo: new THREE.SphereGeometry(0.008, 6, 5), color: 0xffffff, pos: [side * -0.01 - 0.018, -0.02, 0.07] },
      ]);
      const ball = new THREE.Mesh(eyeGeo, mats.eye);
      ball.castShadow = false;
      eyeGroup.add(ball);
      const brow = new THREE.Mesh(roundedBox(0.112, 0.03, 0.05, 0.014, 1), mats.brow);
      brow.position.set(side * 0.004, 0.108, 0.05);
      brow.rotation.z = side * -0.16;
      brow.castShadow = false;
      eyeGroup.add(brow);
      this.headInner.add(eyeGroup);
      this.eyes.push({ group: eyeGroup, ball, brow, side, baseBrowY: 0.108 });
    }

    // Beak (upper mandible)
    const upperBeak = new THREE.Mesh(buildUpperBeakGeometry(), mats.beak);
    upperBeak.position.copy(BEAK_PIVOT);
    upperBeak.castShadow = true;
    this.headInner.add(upperBeak);
    this.upperBeak = upperBeak;
    // Nostrils (merged)
    const nostrilBatch = new GeometryBatch();
    for (const side of [1, -1]) {
      nostrilBatch.addSphere(0.022, mats.nostril, {
        pos: [side * 0.072, BEAK_PIVOT.y + 0.098, BEAK_PIVOT.z + 0.17],
        scale: [1, 0.55, 1.6],
        segments: 8,
      });
    }
    this.headInner.add(nostrilBatch.build({ castShadow: false, receiveShadow: false, name: 'Nostrils' }));

    // Lower jaw + the iconic stretchy red throat pouch
    this.jawPivot = new THREE.Group();
    this.jawPivot.position.copy(BEAK_PIVOT);
    this.headInner.add(this.jawPivot);
    this.jawInner = new THREE.Group();
    this.jawInner.position.copy(BEAK_PIVOT).multiplyScalar(-1);
    this.jawPivot.add(this.jawInner);
    const pouch = new THREE.Mesh(buildPouchGeometry(), mats.pouch);
    pouch.position.copy(BEAK_PIVOT);
    pouch.castShadow = true;
    this.jawInner.add(pouch);
    this.pouch = pouch;

    // Lower mandible rim hugging the top edges of the pouch (both sides merged)
    const rimBatch = new GeometryBatch();
    for (const side of [1, -1]) {
      const stripGeo = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.105, 0.008, -0.02),
          new THREE.Vector3(side * 0.142, 0.012, 0.15),
          new THREE.Vector3(side * 0.134, 0.022, 0.37),
          new THREE.Vector3(side * 0.112, 0.004, 0.58),
          new THREE.Vector3(side * 0.086, -0.022, 0.78),
          new THREE.Vector3(side * 0.056, -0.052, 0.92),
          new THREE.Vector3(side * 0.022, -0.095, 1.0),
        ]),
        14,
        0.024,
        6,
        false,
      );
      rimBatch.add(stripGeo, mats.leg, { pos: [BEAK_PIVOT.x, BEAK_PIVOT.y, BEAK_PIVOT.z] });
    }
    this.jawInner.add(rimBatch.build({ castShadow: false, receiveShadow: false, name: 'LowerMandible' }));

    // Little fish that appears in the beak when collecting (one vertex-coloured mesh,
    // tinted via material.color so every fish species looks different).
    const fishMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, vertexColors: true, roughness: 0.4, metalness: 0.1 });
    const fishGeo = buildColoredGeometry([
      { geo: new THREE.SphereGeometry(0.11, 12, 9), color: 0xffffff, scale: [0.72, 1.0, 1.75] },
      { geo: new THREE.ConeGeometry(0.09, 0.18, 5), color: 0xffffff, pos: [0, 0, -0.23], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.45] },
      { geo: new THREE.ConeGeometry(0.06, 0.14, 5), color: 0xffffff, pos: [0, 0.12, 0.02], scale: [0.4, 1, 1] },
      { geo: new THREE.SphereGeometry(0.018, 6, 5), color: 0x0c1016, pos: [0.065, 0.03, 0.14] },
      { geo: new THREE.SphereGeometry(0.018, 6, 5), color: 0x0c1016, pos: [-0.065, 0.03, 0.14] },
    ]);
    const fish = new THREE.Mesh(fishGeo, fishMat);
    fish.position.set(BEAK_PIVOT.x, BEAK_PIVOT.y - 0.085, BEAK_PIVOT.z + 0.56);
    fish.rotation.set(0.12, 0, 0.25);
    fish.visible = false;
    fish.castShadow = false;
    this.jawInner.add(fish);
    this.chompFish = fish;
    this.chompFishMat = fishMat;

    // ---------- Limbs (IK-driven, live directly under rider) ----------
    const limbGroup = new THREE.Group();
    limbGroup.name = 'Limbs';
    this.rider.add(limbGroup);

    const armGeoCache = new Map();
    const limbed = (radius, mat) => {
      if (!armGeoCache.has(radius)) armGeoCache.set(radius, makeLimbGeometry(radius, 10, 4));
      const mesh = new THREE.Mesh(armGeoCache.get(radius), mat);
      mesh.castShadow = true;
      return mesh;
    };
    this.armUpper = { L: limbed(0.105, mats.feather), R: limbed(0.105, mats.feather) };
    this.armFore = { L: limbed(0.084, mats.feather), R: limbed(0.084, mats.feather) };
    this.thigh = { L: limbed(0.095, mats.feather), R: limbed(0.095, mats.feather) };
    this.shin = { L: limbed(0.046, mats.leg), R: limbed(0.046, mats.leg) };
    this.knee = {};
    this.elbow = {};
    for (const k of ['L', 'R']) {
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), mats.leg);
      knee.castShadow = true;
      this.knee[k] = knee;
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), mats.feather);
      elbow.castShadow = true;
      this.elbow[k] = elbow;
      limbGroup.add(this.armUpper[k], this.armFore[k], elbow, this.thigh[k], this.shin[k], knee);
    }

    // Wing-tip "mitten" hands (palm + merged finger tips = 2 meshes per hand)
    const handGeo = new THREE.SphereGeometry(0.12, 14, 11);
    handGeo.scale(1.05, 0.92, 1.28);
    const tipParts = [];
    for (let i = -1; i <= 1; i++) {
      const g = new THREE.ConeGeometry(0.04, 0.21, 6);
      g.applyMatrix4(
        new THREE.Matrix4().compose(
          new THREE.Vector3(i * 0.055, 0.035, -0.155),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.72, 0, i * 0.2)),
          new THREE.Vector3(1, 1, 1),
        ),
      );
      tipParts.push(g);
    }
    const tipsGeo = mergeGeometries(tipParts, false);
    this.hands = {};
    for (const k of ['L', 'R']) {
      const hand = new THREE.Group();
      const palm = new THREE.Mesh(handGeo, mats.featherShade);
      palm.castShadow = true;
      const tips = new THREE.Mesh(tipsGeo, mats.featherDark);
      tips.castShadow = false;
      hand.add(palm, tips);
      this.hands[k] = hand;
      limbGroup.add(hand);
    }

    // Webbed feet
    let footGeo;
    {
      const b = new GeometryBatch();
      b.addSphere(1, mats.foot, { scale: [0.125, 0.042, 0.17], pos: [0, 0, 0.02], segments: 10 });
      b.addSphere(1, mats.foot, { scale: [0.045, 0.036, 0.125], pos: [0.078, -0.004, 0.15], rot: [0, 0.38, 0], segments: 8 });
      b.addSphere(1, mats.foot, { scale: [0.045, 0.036, 0.14], pos: [0, -0.004, 0.18], segments: 8 });
      b.addSphere(1, mats.foot, { scale: [0.045, 0.036, 0.125], pos: [-0.078, -0.004, 0.15], rot: [0, -0.38, 0], segments: 8 });
      b.addSphere(1, mats.foot, { scale: [0.12, 0.018, 0.09], pos: [0, -0.014, 0.135], segments: 8 });
      const merged = b.build({ castShadow: true, receiveShadow: false, name: 'foot' });
      footGeo = merged.children[0].geometry;
    }
    this.feet = {};
    for (const k of ['L', 'R']) {
      const foot = new THREE.Mesh(footGeo, mats.foot);
      foot.castShadow = true;
      this.feet[k] = foot;
      limbGroup.add(foot);
    }

    // ---------- Shield bubble ----------
    this.shieldUniforms = {
      uColor: { value: new THREE.Color(0x58d7ff) },
      uOpacity: { value: 0.0 },
      uTime: { value: 0 },
    };
    const shieldMat = new THREE.ShaderMaterial({
      uniforms: this.shieldUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vPos;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          vPos = position;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vPos;
        void main() {
          float fres = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.4);
          float hex = 0.5 + 0.5 * sin(vPos.y * 12.0 + uTime * 4.0 + sin(vPos.x * 10.0 + uTime * 3.0));
          float a = (0.08 + fres * 0.72 + hex * 0.03) * uOpacity;
          vec3 col = mix(uColor, vec3(1.0), fres * 0.55);
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.58, 26, 18), shieldMat);
    this.shieldMesh.position.set(0, 1.6, -0.08);
    this.shieldMesh.scale.set(1.0, 1.12, 1.42);
    this.shieldMesh.visible = false;
    this.shieldMesh.renderOrder = 20;
    this.tilt.add(this.shieldMesh);

    // State for the animator
    this.anim = {
      time: 0,
      steer: 0,
      accel: 0,
      boost: 0,
      blinkTimer: 2.2,
      blinkT: 0,
      chompT: 0,
      chompDur: 0.62,
      hitT: 0,
      hitDur: 0.95,
      bounceT: 0,
      landT: 0,
      shieldPulse: 0,
      shieldVisible: 0,
      dry: 0,
      wheelSpin: 0,
      airT: 0,
      walkPhase: 0,
      punchT: 0,
      punchDur: 0.3,
    };
    this.onFoot = false;
    this.animator = new PelicanAnimator(this);

    // scratch vectors for IK targets
    this._v = {
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      c: new THREE.Vector3(),
      elbow: new THREE.Vector3(),
      knee: new THREE.Vector3(),
      pole: new THREE.Vector3(),
    };
  }

  /** Position on the roundabout. radialVel = dr/dt, forwardSpeed = tangential speed. */
  placeOnRoundabout(angle, radius, radialVel = 0, forwardSpeed = 0) {
    polarXZ(angle, radius, 0, this.root.position);
    if (forwardSpeed === 0 && radialVel === 0) {
      this.root.rotation.y = angle + Math.PI;
      return;
    }
    const vx = -Math.sin(angle) * forwardSpeed + Math.cos(angle) * radialVel;
    const vz = -Math.cos(angle) * forwardSpeed - Math.sin(angle) * radialVel;
    this.root.rotation.y = Math.atan2(vx, vz);
  }

  triggerChomp(color = '#38bdf8', big = false) {
    this.anim.chompT = this.anim.chompDur;
    this.chompFish.visible = true;
    this.chompFishMat.color.set(color);
    this.chompFish.scale.setScalar(big ? 1.3 : 1.0);
    this.anim.chompBig = big;
  }

  triggerHit() {
    this.anim.hitT = this.anim.hitDur;
  }

  triggerBlock() {
    this.anim.hitT = 0.42;
    this.anim.shieldPulse = 1;
  }

  triggerLand() {
    this.anim.landT = 0.24;
  }

  triggerBoost() {
    this.anim.boost = Math.max(this.anim.boost, 0.35);
  }

  triggerPunch() {
    this.anim.punchT = this.anim.punchDur;
  }

  ringBell() {
    this.bike.ringBell();
  }

  /** Switch the rig between riding the bicycle and walking on foot (hides / shows the bike). */
  setOnFoot(onFoot) {
    const v = Boolean(onFoot);
    if (this.onFoot === v) return;
    this.onFoot = v;
    this.bike.group.visible = !v;
    this.anim.landT = 0;
    this.anim.walkPhase = 0;
    this.tilt.position.set(0, 0, 0);
    this.tilt.rotation.set(0, 0, 0);
    if (v) this.bike.group.visible = false;
  }

  update(dt, params = {}) {
    if (params.onFoot) this.animator.updateOnFoot(dt, params);
    else this.animator.update(dt, params);
  }
}
