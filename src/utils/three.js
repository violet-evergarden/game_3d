import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _up = new THREE.Vector3(0, 1, 0);

/**
 * Collects geometries per material and merges each bucket into a single mesh.
 * Huge draw-call saver for static scenery, markings, props and vehicles.
 */
export class GeometryBatch {
  constructor() {
    this.buckets = new Map();
  }

  /**
   * @param {THREE.BufferGeometry} geometry
   * @param {THREE.Material} material
   * @param {{pos?:number[], rot?:number[], scale?:number[]|number, quat?:THREE.Quaternion}} [opts]
   */
  add(geometry, material, opts = {}) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    // Keep only the attributes shared by every primitive so merging never fails.
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') {
        g.deleteAttribute(name);
      }
    }
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    const pos = opts.pos || [0, 0, 0];
    const rot = opts.rot || [0, 0, 0];
    const scl = opts.scale === undefined ? 1 : opts.scale;
    _e.set(rot[0], rot[1], rot[2]);
    if (typeof scl === 'number') _s.set(scl, scl, scl);
    else _s.set(scl[0], scl[1], scl[2]);
    if (opts.quat) _q.copy(opts.quat);
    else _q.setFromEuler(_e);
    _m.compose(_v.set(pos[0], pos[1], pos[2]), _q, _s);
    g.applyMatrix4(_m);
    let list = this.buckets.get(material);
    if (!list) {
      list = [];
      this.buckets.set(material, list);
    }
    list.push(g);
    return this;
  }

  addBox(w, h, d, material, opts = {}) {
    return this.add(new THREE.BoxGeometry(w, h, d), material, opts);
  }

  addRoundedBox(w, h, d, radius, material, opts = {}) {
    const seg = opts.segments ?? 2;
    return this.add(new RoundedBoxGeometry(w, h, d, seg, radius), material, opts);
  }

  addCylinder(rTop, rBottom, h, material, opts = {}) {
    const seg = opts.segments ?? 10;
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, opts.open || false), material, opts);
  }

  addSphere(radius, material, opts = {}) {
    const seg = opts.segments ?? 12;
    return this.add(new THREE.SphereGeometry(radius, seg, Math.max(6, Math.floor(seg * 0.75))), material, opts);
  }

  addTube(geometry, material, opts = {}) {
    return this.add(geometry, material, opts);
  }

  /** Add a cylinder stretched between two points. */
  addBeam(a, b, radius, material, opts = {}) {
    const dir = _v.copy(b).sub(a);
    const len = dir.length();
    if (len < 1e-5) return this;
    const g = new THREE.CylinderGeometry(radius, radius, len, opts.radialSegments || 8, 1);
    const quat = new THREE.Quaternion().setFromUnitVectors(_up, dir.clone().normalize());
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    let gg = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(gg.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') gg.deleteAttribute(name);
    }
    const m = new THREE.Matrix4().compose(mid, quat, _s.set(1, 1, 1));
    gg.applyMatrix4(m);
    let list = this.buckets.get(material);
    if (!list) {
      list = [];
      this.buckets.set(material, list);
    }
    list.push(gg);
    return this;
  }

  build({ castShadow = true, receiveShadow = true, name = 'batch' } = {}) {
    const group = new THREE.Group();
    group.name = name;
    for (const [material, list] of this.buckets) {
      if (!list.length) continue;
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      group.add(mesh);
    }
    this.buckets.clear();
    return group;
  }
}

export function roundedBox(w, h, d, radius = 0.08, segments = 2) {
  return new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
}

/** Create a cylinder mesh running from point a to point b. */
export function makeBeam(a, b, radius, material, radialSegments = 8) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegments, 1);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(_up, dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Create a tube mesh following a smooth curve through the supplied points. */
export function makeCurveTube(points, radius, material, tubularSegments = 16, radialSegments = 8) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Orient a capsule (built along +Y, total length = 1 + 2*radius) so that it spans a → b.
 * The caps keep their radius while the cylindrical part stretches.
 */
export function setCapsuleBetween(mesh, a, b, radius) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  mesh.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
  _v.set(dx / (len || 1), dy / (len || 1), dz / (len || 1));
  mesh.quaternion.setFromUnitVectors(_up, _v);
  mesh.scale.set(1, Math.max(0.02, len - radius * 2), 1);
  return mesh;
}

/** Create a capsule geometry with a 1-unit cylindrical section for limb IK. */
export function makeLimbGeometry(radius, radialSegments = 10, capSegments = 4) {
  return new THREE.CapsuleGeometry(radius, 1, capSegments, radialSegments);
}

/**
 * Analytic two-bone IK. Returns the joint position that connects root→joint→target.
 * `pole` is a direction hint (world/model space) telling the joint where to bend toward.
 */
export function solveTwoBoneIK(root, target, l1, l2, pole, outJoint = new THREE.Vector3()) {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const dz = target.z - root.z;
  let dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const maxReach = (l1 + l2) * 0.999;
  if (dist > maxReach) dist = maxReach;
  if (dist < 1e-4) dist = 1e-4;
  const inv = 1 / dist;
  const ux = dx * inv;
  const uy = dy * inv;
  const uz = dz * inv;
  // Distance along root→target line where the joint projects.
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  let h2 = l1 * l1 - a * a;
  if (h2 < 0) h2 = 0;
  const h = Math.sqrt(h2);
  // Bend direction perpendicular to the root→target line.
  const dot = pole.x * ux + pole.y * uy + pole.z * uz;
  let px = pole.x - ux * dot;
  let py = pole.y - uy * dot;
  let pz = pole.z - uz * dot;
  const plen = Math.sqrt(px * px + py * py + pz * pz) || 1;
  px /= plen;
  py /= plen;
  pz /= plen;
  outJoint.set(root.x + ux * a + px * h, root.y + uy * a + py * h, root.z + uz * a + pz * h);
  return outJoint;
}

/** Dispose geometry & material of a throwaway object (shared resources untouched). */
export function disposeObject(obj, disposeMaterials = false) {
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (disposeMaterials && child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m.map) m.map.dispose();
        m.dispose();
      }
    }
  });
}

/** Enable shadows on an object and its descendants. */
export function enableShadows(obj, cast = true, receive = true) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
  return obj;
}

/**
 * Merge static meshes under `root` that share the same material + shadow flags
 * into single draw calls. Dynamic objects (excluded set or shader materials /
 * additive glows) are left untouched. Returns { removed, created }.
 */
export function mergeStaticMeshes(root, { exclude = new Set(), skip = null, name = 'Merged' } = {}) {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const excluded = (o) => {
    let p = o;
    while (p && p !== root) {
      if (exclude.has(p)) return true;
      p = p.parent;
    }
    return false;
  };
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    if (o.visible === false) return;
    if (Array.isArray(o.material) || !o.material || o.material.isShaderMaterial) return;
    if (o.material.transparent && o.material.depthWrite === false) return;
    if (excluded(o)) return;
    if (skip && skip(o)) return;
    const g = o.geometry;
    if (!g || !g.attributes || !g.attributes.position || !g.attributes.normal) return;
    if (g.attributes.color) return;
    const key = `${o.material.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}|${o.renderOrder || 0}|${o.frustumCulled ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = { material: o.material, castShadow: o.castShadow, receiveShadow: o.receiveShadow, renderOrder: o.renderOrder, frustumCulled: o.frustumCulled, meshes: [] };
      buckets.set(key, b);
    }
    b.meshes.push(o);
  });
  let removed = 0;
  let created = 0;
  let idx = 0;
  const rel = new THREE.Matrix4();
  for (const b of buckets.values()) {
    if (b.meshes.length < 2) continue;
    const list = [];
    for (const m of b.meshes) {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') g.deleteAttribute(attr);
      }
      if (!g.attributes.uv) {
        const n = g.attributes.position.count;
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      }
      rel.multiplyMatrices(rootInv, m.matrixWorld);
      g.applyMatrix4(rel);
      list.push(g);
    }
    const merged = mergeGeometries(list, false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, b.material);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    mesh.renderOrder = b.renderOrder;
    mesh.frustumCulled = b.frustumCulled;
    mesh.name = `${name}_${idx++}`;
    for (const m of b.meshes) {
      if (m.parent) m.parent.remove(m);
      removed++;
    }
    root.add(mesh);
    created++;
  }
  return { removed, created };
}

/** Deterministic hash-based value noise for shader-free decoration. */
export function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
