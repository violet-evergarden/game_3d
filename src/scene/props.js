import * as THREE from 'three';
import { GeometryBatch } from '../utils/three.js';
import { rand, TAU } from '../utils/math.js';

const shared = {
  ico1: new THREE.IcosahedronGeometry(1, 1),
  ico0: new THREE.IcosahedronGeometry(1, 0),
  blob: new THREE.SphereGeometry(1, 10, 8),
  trunk: new THREE.CylinderGeometry(0.16, 0.28, 1, 8, 1),
  trunkThin: new THREE.CylinderGeometry(0.1, 0.17, 1, 7, 1),
  cone: new THREE.ConeGeometry(1, 1.7, 7, 1),
};

/** Shared unit geometries for tree instancing (same primitives createTree uses; do not mutate). */
export const treeGeometries = {
  trunk: shared.trunk,
  leaf: shared.ico1,
  blossom: shared.ico0,
};

/** Deterministic canopy-blob layout for a tree (shared by createTree & instanced park trees). */
export function treeBlobParts(height, seed = 1) {
  const rng = (n) => {
    const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const R = height * 0.34;
  const blobs = [
    [0, R * 0.65, 0, R * 1.05],
    [R * 0.72, R * 0.25, R * 0.15, R * 0.78],
    [-R * 0.68, R * 0.28, -R * 0.12, R * 0.8],
    [R * 0.1, R * 0.3, -R * 0.62, R * 0.72],
    [-R * 0.12, R * 0.38, R * 0.58, R * 0.7],
  ];
  return blobs.map(([x, y, z, s]) => ({
    pos: [x, y, z],
    rot: [rng(s) * 0.6, rng(s + 3) * TAU, rng(s + 7) * 0.5],
    scale: [s * 1.04, s * 0.92, s * 1.02],
  }));
}

/** Deterministic blossom layout for a tree (7 small icosahedron puffs). */
export function treeBlossomParts(height, seed = 1) {
  const rng = (n) => {
    const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const R = height * 0.34;
  const count = 7;
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + rng(i) * 0.5;
    const rr = R * (0.78 + rng(i + 5) * 0.35);
    const yy = R * (0.45 + rng(i + 11) * 0.85);
    const s = R * (0.2 + rng(i + 17) * 0.12);
    out.push({
      pos: [Math.cos(a) * rr * 0.72, yy, Math.sin(a) * rr * 0.72],
      scale: s,
      rot: [i, i * 1.7, 0],
    });
  }
  return out;
}

/**
 * Low-poly round tree made of a tapered trunk and clustered faceted canopy blobs.
 * Returns { group, canopy, crown } — canopy can be gently swayed in update().
 */
export function createTree(palette, {
  height = 5,
  trunkMat = palette.trunk,
  leafMat = palette.leafGreen,
  blossomMat = null,
  scale = 1,
  seed = 1,
} = {}) {
  const group = new THREE.Group();
  const trunkH = height * 0.52;
  const trunk = new THREE.Mesh(shared.trunk, trunkMat);
  trunk.scale.set(scale * (1.35 + height * 0.07), trunkH, scale * (1.35 + height * 0.07));
  trunk.position.y = trunkH * 0.5 + 0.1;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const canopy = new THREE.Group();
  canopy.position.y = trunkH;
  group.add(canopy);

  const leafBatch = new GeometryBatch();
  for (const part of treeBlobParts(height, seed)) {
    leafBatch.add(shared.ico1, leafMat, part);
  }
  const leaves = leafBatch.build({ castShadow: true, receiveShadow: true });
  canopy.add(leaves);

  if (blossomMat) {
    const bBatch = new GeometryBatch();
    for (const part of treeBlossomParts(height, seed)) {
      bBatch.add(shared.ico0, blossomMat, part);
    }
    const blossoms = bBatch.build({ castShadow: false, receiveShadow: true });
    canopy.add(blossoms);
  }

  group.scale.setScalar(scale);
  return { group, canopy, trunk };
}

/** Deterministic bush puff layout (3 icosahedron puffs) for batchBush / tinted instancing. */
export function bushParts(pos, radius = 0.6, seed = 1) {
  const rng = (n) => {
    const x = Math.sin(seed * 91.17 + n * 37.31) * 43758.5453;
    return x - Math.floor(x);
  };
  return [
    {
      pos: [pos[0], pos[1] + radius * 0.55, pos[2]],
      scale: [radius * 1.15, radius * 0.95, radius * 1.1],
      rot: [rng(1), rng(2) * TAU, rng(3)],
    },
    {
      pos: [pos[0] + radius * 0.7, pos[1] + radius * 0.38, pos[2] + radius * 0.2],
      scale: radius * 0.68,
      rot: [rng(4), rng(5) * TAU, rng(6)],
    },
    {
      pos: [pos[0] - radius * 0.6, pos[1] + radius * 0.4, pos[2] - radius * 0.25],
      scale: radius * 0.72,
      rot: [rng(7), rng(8) * TAU, rng(9)],
    },
  ];
}

/** Add a cluster of faceted canopy puffs to a static geometry batch. */
export function batchBush(batch, leafMat, pos, radius = 0.6, seed = 1) {
  for (const part of bushParts(pos, radius, seed)) batch.add(shared.ico0, leafMat, part);
}

/** Classic park bench facing local +Z. Adds to a static batch. */
export function batchBench(batch, palette, pos, yaw, scale = 1) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const xf = (x, y, z) => [pos[0] + (x * c + z * s) * scale, pos[1] + y * scale, pos[2] + (-x * s + z * c) * scale];
  const rot = [0, yaw, 0];
  // Seat slats
  for (let i = 0; i < 3; i++) {
    batch.addRoundedBox(1.5 * scale, 0.05 * scale, 0.13 * scale, 0.02 * scale, palette.wood, {
      pos: xf(0, 0.48, -0.12 + i * 0.15),
      rot,
    });
  }
  // Back slats
  for (let i = 0; i < 2; i++) {
    const bx = xf(0, 0.74 + i * 0.2, -0.28 - i * 0.035);
    batch.add(new THREE.BoxGeometry(1.5 * scale, 0.14 * scale, 0.045 * scale), palette.wood, {
      pos: bx,
      rot: [0.2, yaw, 0],
    });
  }
  // Metal legs / arm rests
  for (const sx of [-0.62, 0.62]) {
    batch.addBox(0.08 * scale, 0.48 * scale, 0.42 * scale, palette.metalGreen, {
      pos: xf(sx, 0.24, 0),
      rot,
    });
    batch.addBox(0.07 * scale, 0.52 * scale, 0.07 * scale, palette.metalGreen, {
      pos: xf(sx, 0.74, -0.3),
      rot: [-0.2, yaw, 0],
    });
    batch.addRoundedBox(0.07 * scale, 0.06 * scale, 0.5 * scale, 0.025 * scale, palette.metalGreen, {
      pos: xf(sx, 0.67, -0.03),
      rot,
    });
  }
  // Cross bar
  batch.addBox(0.08 * scale, 0.06 * scale, 0.36 * scale, palette.metalGreen, {
    pos: xf(0, 0.3, 0),
    rot,
  });
}

/** Park lamp: dark green pole with a warm glowing globe. */
export function batchParkLamp(batch, glowBatch, palette, pos) {
  batch.addCylinder(0.07, 0.11, 3.3, palette.metalGreen, { pos: [pos[0], pos[1] + 1.65, pos[2]], segments: 8 });
  batch.addCylinder(0.19, 0.24, 0.32, palette.metalGreen, { pos: [pos[0], pos[1] + 0.16, pos[2]], segments: 10 });
  batch.addCylinder(0.14, 0.08, 0.14, palette.metalGreen, { pos: [pos[0], pos[1] + 3.34, pos[2]], segments: 8 });
  batch.addCylinder(0.02, 0.26, 0.16, palette.metalGreen, { pos: [pos[0], pos[1] + 3.82, pos[2]], segments: 8 });
  glowBatch.addSphere(0.27, palette.emissiveWarm, { pos: [pos[0], pos[1] + 3.6, pos[2]], segments: 12 });
}

/**
 * Tall double-arm street lamp on the outer sidewalk. Arms extend toward local -Z
 * (which is oriented toward the road by the caller).
 */
export function batchStreetLamp(batch, glowBatch, palette, pos, yaw, { height = 6.6 } = {}) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const xf = (x, y, z) => [pos[0] + x * c + z * s, pos[1] + y, pos[2] - x * s + z * c];
  batch.addCylinder(0.09, 0.15, height, palette.metalDark, { pos: xf(0, height / 2, 0), segments: 8 });
  batch.addCylinder(0.2, 0.28, 0.45, palette.metalDark, { pos: xf(0, 0.225, 0), segments: 10 });
  // Two arms arching toward the road (-Z local) and one shorter toward sidewalk (+Z local)
  for (const dir of [-1, 1]) {
    const reach = dir < 0 ? 2.0 : 1.0;
    batch.addBeam(
      new THREE.Vector3(...xf(0, height - 0.15, 0)),
      new THREE.Vector3(...xf(0, height + 0.38, dir * reach * 0.55)),
      0.06,
      palette.metalDark,
    );
    batch.addBeam(
      new THREE.Vector3(...xf(0, height + 0.38, dir * reach * 0.55)),
      new THREE.Vector3(...xf(0, height + 0.22, dir * reach)),
      0.055,
      palette.metalDark,
    );
    // Lamp head
    batch.addRoundedBox(0.34, 0.14, 0.62, 0.06, palette.metalDark, {
      pos: xf(0, height + 0.16, dir * (reach + 0.18)),
      rot: [0, yaw, 0],
    });
    glowBatch.addRoundedBox(0.24, 0.07, 0.46, 0.03, palette.emissiveWarm, {
      pos: xf(0, height + 0.065, dir * (reach + 0.18)),
      rot: [0, yaw, 0],
    });
  }
  // Small finial
  batch.addSphere(0.11, palette.metalDark, { pos: xf(0, height + 0.08, 0), segments: 8 });
}

/**
 * Instanced flowers (stems + colorful petal heads with per-instance colors).
 * @param {THREE.Material} palette
 * @param {Array<{x:number,y:number,z:number,scale?:number}>} spots
 * @param {number[]} colors hex palette
 */
export function createFlowerInstances(palette, spots, colors, headColors) {
  const group = new THREE.Group();
  const stemGeo = new THREE.CylinderGeometry(0.022, 0.03, 0.34, 5);
  stemGeo.translate(0, 0.17, 0);
  const stems = new THREE.InstancedMesh(stemGeo, palette.flowerStem, spots.length);
  const headGeo = new THREE.IcosahedronGeometry(0.13, 0);
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, flatShading: true, emissive: 0x221111, emissiveIntensity: 0.15 });
  const heads = new THREE.InstancedMesh(headGeo, petalMat, spots.length);
  const centerGeo = new THREE.SphereGeometry(0.055, 6, 5);
  const centers = new THREE.InstancedMesh(centerGeo, new THREE.MeshStandardMaterial({ color: 0xffe07a, roughness: 0.7 }), spots.length);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  spots.forEach((p, i) => {
    const s = p.scale || 1;
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set((i % 3) * 0.15, i * 1.3, (i % 5) * 0.1);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    stems.setMatrixAt(i, dummy.matrix);
    dummy.position.y = p.y + 0.33 * s;
    dummy.scale.set(s * (0.9 + ((i * 7) % 5) * 0.05), s * 0.85, s * 0.9);
    dummy.updateMatrix();
    heads.setMatrixAt(i, dummy.matrix);
    dummy.position.y = p.y + 0.39 * s;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    centers.setMatrixAt(i, dummy.matrix);
    col.setHex(colors[i % colors.length]);
    heads.setColorAt(i, col);
  });
  stems.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  heads.instanceColor.needsUpdate = true;
  centers.instanceMatrix.needsUpdate = true;
  stems.castShadow = false;
  stems.receiveShadow = true;
  heads.castShadow = true;
  heads.receiveShadow = true;
  centers.castShadow = false;
  stems.name = 'FlowerStems';
  heads.name = 'FlowerHeads';
  centers.name = 'FlowerCenters';
  group.add(stems, heads, centers);
  return group;
}

/** Simple low-poly trash bin. */
export function batchTrashBin(batch, palette, pos) {
  batch.addCylinder(0.24, 0.2, 0.72, palette.metalGreen, { pos: [pos[0], pos[1] + 0.36, pos[2]], segments: 10 });
  batch.addCylinder(0.27, 0.27, 0.07, palette.metalDark, { pos: [pos[0], pos[1] + 0.75, pos[2]], segments: 10 });
}

/** Short bollard with reflective band. */
export function batchBollard(batch, palette, pos) {
  batch.addCylinder(0.075, 0.095, 0.72, palette.metalDark, { pos: [pos[0], pos[1] + 0.36, pos[2]], segments: 8 });
  batch.addSphere(0.09, palette.metalDark, { pos: [pos[0], pos[1] + 0.74, pos[2]], segments: 8 });
  batch.addCylinder(0.082, 0.09, 0.1, palette.paintWarm, { pos: [pos[0], pos[1] + 0.58, pos[2]], segments: 8 });
}

export function randomBetween(a, b) {
  return rand(a, b);
}
