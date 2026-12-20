import * as THREE from 'three';
import { GeometryBatch, mergeStaticMeshes } from '../utils/three.js';
import { STUNT_RAMPS } from '../game/Stunts.js';
import { groundHeightAt } from '../game/walkArea.js';

/**
 * Pelican City Ride 4.2 — wooden stunt ramps at the beach, harbor quay and
 * basketball court. Each ramp is one batched mesh group; launching is handled
 * by StuntManager (ramp data shared from game/Stunts.js).
 */
export class StuntRamps {
  constructor(scene, palette) {
    const std = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...opts });
    const wood = std({ color: 0xd98b4a, roughness: 0.85 });
    const woodDark = std({ color: 0x8b5a34, roughness: 0.9 });
    const frame = palette?.metalDark || std({ color: 0x343c4b, roughness: 0.55, metalness: 0.35 });
    const yellow = std({ color: 0xffd447, roughness: 0.6, emissive: 0x4a3000, emissiveIntensity: 0.25 });
    const coral = std({ color: 0xff6b4a, roughness: 0.65 });
    const cream = std({ color: 0xfff3df, roughness: 0.8 });
    this.group = new THREE.Group();
    this.group.name = 'StuntRamps';
    for (const r of STUNT_RAMPS) {
      const b = new GeometryBatch();
      const { w, l, h } = r;
      const slope = Math.hypot(l, h);
      const ang = Math.atan2(h, l);
      const tilt = [-ang, 0, 0];
      const gy = groundHeightAt(r.x, r.z);

      // sloped deck (rises toward +z) + dark underside lip
      b.addBox(w, 0.16, slope, wood, { pos: [0, h / 2 + 0.02, l / 2], rot: tilt });
      b.addBox(w, 0.1, 0.28, woodDark, { pos: [0, h - 0.02, l - 0.1] });
      // yellow chevron strips across the deck
      for (const t of [0.28, 0.5, 0.72, 0.9]) {
        b.addBox(w * 0.86, 0.05, 0.22, yellow, { pos: [0, t * h + 0.13, t * l], rot: tilt });
      }
      // side rails
      for (const sx of [-1, 1]) {
        b.addBox(0.14, 0.26, slope, coral, { pos: [sx * (w / 2 + 0.07), h / 2 + 0.16, l / 2], rot: tilt });
        // flag pole + pennant at the lip
        b.addCylinder(0.05, 0.06, h + 2.1, frame, { pos: [sx * (w / 2 + 0.07), h + 1.05, l - 0.2], segments: 6 });
        b.addBox(0.72, 0.34, 0.05, sx < 0 ? yellow : coral, { pos: [sx * (w / 2 + 0.07) + 0.36, h + 1.9, l - 0.2] });
      }
      // support posts & back wall
      for (const t of [0.45, 0.78]) {
        for (const sx of [-1, 1]) {
          const ph = t * h;
          b.addBox(0.16, ph, 0.16, frame, { pos: [sx * (w / 2 - 0.12), ph / 2, t * l] });
        }
        b.addBox(w - 0.2, 0.12, 0.12, frame, { pos: [0, t * h - 0.14, t * l] });
      }
      b.addBox(w, h * 0.92, 0.2, woodDark, { pos: [0, h * 0.46, l - 0.24] });
      // red/white warning bands on the back wall
      for (let i = 0; i < 3; i++) {
        b.addBox(w * 0.94, 0.16, 0.06, i % 2 ? cream : coral, { pos: [0, h * 0.25 + i * 0.34, l - 0.12] });
      }
      // launch pad marking on the ground at the low end
      b.addBox(w + 0.5, 0.05, 0.5, yellow, { pos: [0, 0.04, -0.45] });
      b.addBox(w + 0.32, 0.04, 0.24, coral, { pos: [0, 0.045, -0.78] });

      const g = b.build({ castShadow: true, receiveShadow: true, name: `StuntRamp_${r.id}` });
      g.position.set(r.x, gy, r.z);
      g.rotation.y = r.yaw;
      this.group.add(g);
    }
    // 4.3: all three ramps share the same six materials → collapse 18 meshes into 6
    mergeStaticMeshes(this.group, { name: 'StuntRampsMerged' });
    scene.add(this.group);
  }

  update() { /* static; launching is driven by StuntManager */ }
}
