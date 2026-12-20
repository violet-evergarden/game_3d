import * as THREE from 'three';
import { GeometryBatch, mergeStaticMeshes } from '../utils/three.js';
import { STUNT_RAMPS } from '../game/Stunts.js';
import { STUNT_CHALLENGES } from '../game/StuntChallenge.js';
import { makeRoundedSignTexture } from './textures.js';
import { groundHeightAt } from '../game/walkArea.js';

/**
 * Pelican City Ride 4.2 — wooden stunt ramps at the beach, harbor quay and
 * basketball court. Each ramp is one batched mesh group; launching is handled
 * by StuntManager (ramp data shared from game/Stunts.js).
 * 4.7 adds the wooden stunt-challenge sign next to the beach ramp.
 * 4.8 adds a matching challenge sign at all three ramps (beach / quay / court).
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
    // 4.7/4.8: wooden "<site>挑战 · <duration> 秒" sign beside every stunt ramp at
    // its challenge interaction spot, angled toward the ramp's approach / start area.
    // The wood reuses the ramp materials (merged below); only the textured face adds
    // a draw call. Collision / interaction are handled elsewhere (no footprint added).
    const lean = -0.12; // board leans back slightly so the face tilts up toward the reader
    for (const cfg of STUNT_CHALLENGES) {
      const spot = cfg.spot;
      const sgy = groundHeightAt(spot.x, spot.z);
      const signYaw = Math.atan2(cfg.start.x - spot.x, cfg.start.z - spot.z);
      const sb = new GeometryBatch();
      sb.addBox(1.96, 0.12, 0.5, woodDark, { pos: [0, 0.06, 0] }); // ground foot
      for (const sx of [-0.82, 0.82]) {
        sb.addBox(0.16, 2.5, 0.16, woodDark, { pos: [sx, 1.25, 0] }); // posts
        sb.addBox(0.1, 1.7, 0.1, wood, { pos: [sx, 0.8, -0.26], rot: [0.32, 0, 0] }); // rear braces
      }
      sb.addBox(2.16, 0.18, 0.22, coral, { pos: [0, 2.55, 0] }); // top beam
      sb.addBox(2.06, 0.94, 0.1, woodDark, { pos: [0, 1.9, 0.1], rot: [lean, 0, 0] }); // leaning board
      sb.addBox(2.12, 0.08, 0.14, yellow, { pos: [0, 2.36, 0.06], rot: [lean, 0, 0] }); // yellow cap trim
      // pole + pennant (same style as the ramp flags)
      sb.addCylinder(0.045, 0.05, 0.95, frame, { pos: [0, 2.98, 0], segments: 6 });
      sb.addBox(0.62, 0.3, 0.05, yellow, { pos: [0.33, 3.22, 0] });

      const sign = sb.build({ castShadow: true, receiveShadow: true, name: `StuntChallengeSign_${cfg.id}` });
      const signTex = makeRoundedSignTexture({
        text: `${cfg.shortName}挑战 · ${cfg.duration} 秒`,
        sub: `${cfg.name} · 按 F 报名`,
        bg: '#e85d33',
        fg: '#ffffff',
        border: '#ffd447',
        w: 512,
        h: 192,
      });
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(1.94, 1.94 * (192 / 512)),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6, transparent: true, alphaTest: 0.05 }),
      );
      face.name = `StuntChallengeSignFace_${cfg.id}`;
      face.position.set(0, 1.9, 0.18);
      face.rotation.x = lean;
      face.castShadow = false;
      face.receiveShadow = false;
      sign.add(face);
      sign.position.set(spot.x, sgy, spot.z);
      sign.rotation.y = signYaw;
      this.group.add(sign);
    }

    // 4.3: all three ramps share the same six materials → collapse 18 meshes into 6.
    // 4.7: the sign's wooden parts join the same material buckets; its face stays as one extra mesh.
    // 4.8: all three signs' wood joins those buckets too → 6 buckets + 3 textured faces = 9 meshes.
    mergeStaticMeshes(this.group, { name: 'StuntRampsMerged' });
    scene.add(this.group);
  }

  update() { /* static; launching is driven by StuntManager */ }
}
