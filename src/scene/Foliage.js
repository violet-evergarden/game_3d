import * as THREE from 'three';
import { treeBlobParts, treeBlossomParts, treeGeometries } from './props.js';

const UP = new THREE.Vector3(0, 1, 0);
const IDENTITY_QUAT = new THREE.Quaternion();

const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _swayQuat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();
const _canopy = new THREE.Matrix4();

/** Local T*R*S matrix for one canopy blob / blossom puff (canopy-pivot space). */
function partMatrix(part) {
  _pos.set(part.pos[0], part.pos[1], part.pos[2]);
  _euler.set(part.rot[0], part.rot[1], part.rot[2], 'XYZ');
  _quat.setFromEuler(_euler);
  if (typeof part.scale === 'number') _scl.setScalar(part.scale);
  else _scl.set(part.scale[0], part.scale[1], part.scale[2]);
  return new THREE.Matrix4().compose(_pos, _quat, _scl);
}

/**
 * Instanced tree batch — replaces the per-tree meshes produced by createTree()
 * with one InstancedMesh per material bucket (trunks / leaves / blossoms) while
 * keeping the exact same tree layout, placement and canopy wind sway.
 *
 * Geometry is shared (treeGeometries); only the per-frame leaf + blossom
 * instance matrices are rewritten (trees × 5 leaf blobs + blossoms).
 */
export class FoliageBatch {
  /**
   * @param {{ swayXSpeed?: number, swayXAmp?: number }} [opts]
   *   swayXSpeed: multiplier for the X-axis sway angular speed (0.8 CityGrid / 0.83 City)
   *   swayXAmp: relative amplitude of the X-axis sway (0.6)
   */
  constructor({ swayXSpeed = 0.8, swayXAmp = 0.6 } = {}) {
    this.swayXSpeed = swayXSpeed;
    this.swayXAmp = swayXAmp;
    /** Sway descriptors — compatible with the legacy `swayItems` array ({ phase, amp, speed }). */
    this.items = [];
    this._trunkBuckets = new Map(); // material -> { key, entries: [{ matrix }] }
    this._leafBuckets = new Map(); // material -> { key, entries: [{ tree, local }] }
    this._blossomBuckets = new Map(); // material -> { key, entries: [{ tree, local }] }
    this._dynamicMeshes = [];
    this.group = null;
  }

  _bucket(map, mat, key) {
    let b = map.get(mat);
    if (!b) {
      b = { key: key || mat?.name || 'mat', entries: [] };
      map.set(mat, b);
    }
    return b;
  }

  /**
   * Register one tree. Placement is given in world space (root group at origin).
   * @returns {object} sway descriptor (also pushed to `this.items`)
   */
  addTree({
    position, yaw = 0, height = 5, scale = 1, seed = 1,
    leafMat, blossomMat = null, trunkMat,
    leafKey, blossomKey, trunkKey,
    phase = 0, amp = 0.028, speed = 0.8,
  }) {
    const trunkH = height * 0.52;
    const pos = new THREE.Vector3(position[0], position[1], position[2]);
    const yawQuat = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    const groupMatrix = new THREE.Matrix4().compose(
      pos,
      yawQuat,
      new THREE.Vector3(scale, scale, scale),
    );

    // Same chain as createTree(): group (pos/yaw/scale) → trunk position + scale.
    const rXZ = scale * (1.35 + height * 0.07);
    const trunkLocal = new THREE.Matrix4().compose(
      new THREE.Vector3(0, trunkH * 0.5 + 0.1, 0),
      IDENTITY_QUAT,
      new THREE.Vector3(rXZ, trunkH, rXZ),
    );
    const trunkMatrix = new THREE.Matrix4().multiplyMatrices(groupMatrix, trunkLocal);
    this._bucket(this._trunkBuckets, trunkMat, trunkKey).entries.push({ matrix: trunkMatrix });

    const item = {
      phase, amp, speed,
      // Canopy pivot (trunk top) in world space; uniform group scale folds into the sway matrix.
      _pivot: new THREE.Vector3(pos.x, pos.y + trunkH * scale, pos.z),
      _yaw: yawQuat,
      _scale: scale,
      _instances: [],
    };
    this.items.push(item);

    for (const part of treeBlobParts(height, seed)) {
      this._bucket(this._leafBuckets, leafMat, leafKey).entries.push({ tree: item, local: partMatrix(part) });
    }
    if (blossomMat) {
      for (const part of treeBlossomParts(height, seed)) {
        this._bucket(this._blossomBuckets, blossomMat, blossomKey).entries.push({ tree: item, local: partMatrix(part) });
      }
    }
    return item;
  }

  /** Create the InstancedMeshes (one per material bucket) under a new group in `parent`. */
  build(parent, { name = 'Foliage' } = {}) {
    if (this.group) return this.group;
    const group = new THREE.Group();
    group.name = name;
    this.group = group;

    // Trunks — static instances, one draw call per trunk material.
    for (const [mat, bucket] of this._trunkBuckets) {
      if (!bucket.entries.length) continue;
      const mesh = new THREE.InstancedMesh(treeGeometries.trunk, mat, bucket.entries.length);
      mesh.name = `TreeTrunks:${bucket.key}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      bucket.entries.forEach((e, i) => mesh.setMatrixAt(i, e.matrix));
      mesh.instanceMatrix.needsUpdate = true;
      group.add(mesh);
    }

    // Leaves & blossoms — dynamic instances (canopy sway rewrites their matrices in update()).
    const addDynamic = (buckets, geometry, { castShadow, receiveShadow, label }) => {
      for (const [mat, bucket] of buckets) {
        if (!bucket.entries.length) continue;
        const mesh = new THREE.InstancedMesh(geometry, mat, bucket.entries.length);
        mesh.name = `${label}:${bucket.key}`;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        bucket.entries.forEach((e, i) => {
          const item = e.tree;
          _canopy.compose(item._pivot, item._yaw, _scl.setScalar(item._scale));
          _mat.multiplyMatrices(_canopy, e.local);
          mesh.setMatrixAt(i, _mat);
          item._instances.push({ mesh, index: i, local: e.local });
        });
        mesh.instanceMatrix.needsUpdate = true;
        this._dynamicMeshes.push(mesh);
        group.add(mesh);
      }
    };
    addDynamic(this._leafBuckets, treeGeometries.leaf, { castShadow: true, receiveShadow: true, label: 'TreeLeaves' });
    addDynamic(this._blossomBuckets, treeGeometries.blossom, { castShadow: false, receiveShadow: true, label: 'TreeBlossoms' });

    this._trunkBuckets.clear();
    this._leafBuckets.clear();
    this._blossomBuckets.clear();
    parent.add(group);
    return group;
  }

  /** Recompute leaf/blossom instance matrices for time `t` (same sway as the old canopy groups). */
  update(t) {
    for (const item of this.items) {
      const rz = Math.sin(t * item.speed + item.phase) * item.amp;
      const rx = Math.cos(t * item.speed * this.swayXSpeed + item.phase) * item.amp * this.swayXAmp;
      _euler.set(rx, 0, rz, 'XYZ');
      _swayQuat.setFromEuler(_euler);
      _quat.copy(item._yaw).multiply(_swayQuat);
      _canopy.compose(item._pivot, _quat, _scl.setScalar(item._scale));
      for (const inst of item._instances) {
        _mat.multiplyMatrices(_canopy, inst.local);
        inst.mesh.setMatrixAt(inst.index, _mat);
      }
    }
    for (const mesh of this._dynamicMeshes) mesh.instanceMatrix.needsUpdate = true;
  }
}
