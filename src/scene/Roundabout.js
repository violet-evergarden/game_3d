import * as THREE from 'three';
import {
  ROAD_INNER,
  ROAD_OUTER,
  LANE_WIDTH,
  LANE_RADII,
  NUM_LANES,
  ENTRY_ANGLES,
  APPROACH_HALF_WIDTH,
  polarXZ,
  tangentYaw,
} from '../game/constants.js';
import { GeometryBatch, makeCurveTube } from '../utils/three.js';
import { mulberry32, TAU } from '../utils/math.js';
import {
  makeTrafficSignTexture,
  makeDirectionSignTexture,
  makeGlowTexture,
  makeRoundedSignTexture,
} from './textures.js';
import {
  createTree,
  createFlowerInstances,
  batchBench,
  batchParkLamp,
  batchStreetLamp,
  batchBush,
  batchBollard,
  batchTrashBin,
} from './props.js';

const ISLAND_SIDEWALK_OUTER = 11.95;
const ISLAND_SIDEWALK_INNER = 10.25;
const OUTER_WALK_INNER = ROAD_OUTER + 0.55; // 24.15
const OUTER_WALK_OUTER = ROAD_OUTER + 4.25; // 27.85
const GT = Math.PI / 2;

function makeFlatRing(r0, r1, material, y, { thetaStart = 0, thetaLength = TAU, segments = 128 } = {}) {
  const geo = new THREE.RingGeometry(r0, r1, segments, 1, thetaStart, thetaLength);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

function makeArcWall(radius, height, material, aStart, aLength, yBase = 0, segments = 48) {
  const geo = new THREE.CylinderGeometry(radius, radius, height, segments, 1, true, aStart + GT, aLength);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = yBase + height / 2;
  mesh.receiveShadow = true;
  return mesh;
}

function localPolarToWorld(a, r, lx, lz, y = 0, out = new THREE.Vector3()) {
  // Local +X = tangent (forward), local +Z = outward radial.
  const tx = -Math.sin(a);
  const tz = -Math.cos(a);
  const ox = Math.cos(a);
  const oz = -Math.sin(a);
  return out.set(Math.cos(a) * r + tx * lx + ox * lz, y, -Math.sin(a) * r + tz * lx + oz * lz);
}

function makeArrowGeometry() {
  // Shape in XY pointing toward -Y; rotateX(-PI/2) maps tip to +Z (forward). Lies flat, normal up.
  const s = new THREE.Shape();
  s.moveTo(0, -1.25);
  s.lineTo(0.5, -0.28);
  s.lineTo(0.19, -0.28);
  s.lineTo(0.19, 0.92);
  s.lineTo(-0.19, 0.92);
  s.lineTo(-0.19, -0.28);
  s.lineTo(-0.5, -0.28);
  s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

export class Roundabout {
  constructor(scene, palette, { quality = 'high' } = {}) {
    this.scene = scene;
    this.palette = palette;
    this.quality = quality;
    this.group = new THREE.Group();
    this.group.name = 'Roundabout';
    scene.add(this.group);
    this.swayItems = [];
    this.fountainDrops = [];
    this.time = 0;
    this.glowPoints = [];

    this._buildRoad();
    this._buildApproachRoads();
    this._buildSidewalks();
    this._buildIsland();
    this._buildStreetFurniture();
    this._buildSigns();
    this._buildFountain();
    this.flowers = createFlowerInstances(this.palette, this.flowerSpots, this.flowerColors);
    this.group.add(this.flowers);
    this._buildGlowPoints();
  }

  /* ------------------------------------------------------------------ */
  /* Road ring + lane paint                                               */
  /* ------------------------------------------------------------------ */

  _buildRoad() {
    const p = this.palette;
    const ringGeo = (r0, r1, seg) => {
      const g = new THREE.RingGeometry(r0, r1, seg, 1);
      g.rotateX(-Math.PI / 2);
      return g;
    };
    // Road base + surface merged into one mesh per material.
    const roadBatch = new GeometryBatch();
    roadBatch.add(ringGeo(ROAD_INNER - 0.4, ROAD_OUTER + 0.5, 160), p.asphaltRing, { pos: [0, -0.03, 0] });
    roadBatch.add(ringGeo(ROAD_INNER, ROAD_OUTER, 160), p.asphaltRing, { pos: [0, 0, 0] });
    this.group.add(roadBatch.build({ castShadow: false, receiveShadow: true, name: 'RoadRing' }));

    // Painted lines: solid edge lines + dashed lane dividers + arrows.
    const warmBatch = new GeometryBatch();
    warmBatch.add(ringGeo(ROAD_INNER + 0.36, ROAD_INNER + 0.48, 160), p.paintWarm, { pos: [0, 0.012, 0] });
    this.group.add(warmBatch.build({ castShadow: false, receiveShadow: true, name: 'InnerEdgeLine' }));

    const paintBatch = new GeometryBatch();
    paintBatch.add(ringGeo(ROAD_OUTER - 0.48, ROAD_OUTER - 0.36, 160), p.paint, { pos: [0, 0.012, 0] });
    // Dashed lane dividers at radii between lanes.
    for (let i = 1; i < NUM_LANES; i++) {
      const r = ROAD_INNER + LANE_WIDTH * i;
      const count = Math.round((TAU * r) / 4.3);
      for (let k = 0; k < count; k++) {
        const a = (k / count) * TAU;
        const pos = polarXZ(a, r, 0.017);
        paintBatch.add(new THREE.BoxGeometry(1.75, 0.02, 0.15), p.paint, {
          pos: [pos.x, pos.y, pos.z],
          rot: [0, a + GT, 0],
        });
      }
    }

    // Direction arrows in every lane, staggered around the ring.
    const arrowGeo = makeArrowGeometry();
    for (let lane = 0; lane < NUM_LANES; lane++) {
      const r = LANE_RADII[lane];
      const count = 9;
      for (let k = 0; k < count; k++) {
        const a = (k / count) * TAU + lane * 0.17 + 0.22;
        const pos = polarXZ(a, r, 0.022);
        paintBatch.add(arrowGeo, p.paint, {
          pos: [pos.x, pos.y, pos.z],
          rot: [0, tangentYaw(a), 0],
          scale: 0.92,
        });
      }
    }

    // A few "slow down" diamonds near each entry on outer and middle lane
    const diamond = new THREE.PlaneGeometry(0.8, 1.5);
    diamond.rotateX(-Math.PI / 2);
    for (const entry of ENTRY_ANGLES) {
      for (const lane of [1, 2]) {
        for (let k = 0; k < 2; k++) {
          const a = entry + 0.26 + k * 0.25 - (lane === 1 ? 0.12 : 0);
          const pos = polarXZ(a, LANE_RADII[lane], 0.022);
          paintBatch.add(diamond, p.paint, {
            pos: [pos.x, pos.y, pos.z],
            rot: [0, tangentYaw(a) + Math.PI / 4, 0],
            scale: [0.6, 1, 1],
          });
        }
      }
    }

    const paint = paintBatch.build({ castShadow: false, receiveShadow: true, name: 'RoadPaint' });
    this.group.add(paint);
  }

  _buildApproachRoads() {
    const p = this.palette;
    const paintBatch = new GeometryBatch();
    const sidewalkBatch = new GeometryBatch();
    const startR = 23.15;
    const endR = 152;
    const length = endR - startR;
    const midR = (startR + endR) / 2;
    const roadBatch = new GeometryBatch();
    const roadGeo = new THREE.BoxGeometry(APPROACH_HALF_WIDTH * 2 + 0.5, 0.08, length);

    for (const a of ENTRY_ANGLES) {
      const yaw = a + GT; // local +X = tangent, local +Z = outward
      const center = polarXZ(a, midR, 0);
      // Asphalt slab (merged across all four approaches)
      roadBatch.add(roadGeo, p.asphaltRoad, { pos: [center.x, -0.015, center.z], rot: [0, yaw, 0] });

      const addPaint = (w, len, lx, r, mat = p.paint) => {
        const pos = localPolarToWorld(a, r, lx, 0, 0.032);
        paintBatch.add(new THREE.BoxGeometry(w, 0.02, len), mat, { pos: [pos.x, pos.y, pos.z], rot: [0, yaw, 0] });
      };

      // Solid edge lines, broken where the avenue crosses Ring Avenue (r ≈ 64–77).
      for (const sx of [-1, 1]) {
        addPaint(0.14, 27.2, sx * (APPROACH_HALF_WIDTH - 0.32), 49.0);
        addPaint(0.14, 73.2, sx * (APPROACH_HALF_WIDTH - 0.32), 114.8);
      }
      // Dashed centre line (skipping the Ring Avenue junction)
      for (let r = 34.5; r < 151; r += 4.4) {
        const rc = r + 0.95;
        if (rc > 62.4 && rc < 79.2) continue;
        addPaint(0.16, 1.9, 0, rc);
      }
      // Stop line across the incoming half (local +X)
      addPaint(4.1, 0.34, 2.15, 32.05);
      // Give-way dashed line on incoming half
      for (let i = 0; i < 5; i++) addPaint(0.55, 0.22, 0.45 + i * 0.85, 32.45);
      // Zebra crossing
      for (let i = 0; i < 9; i++) {
        addPaint(0.5, 3.1, -3.8 + i * 0.95, 29.25);
      }
      // Entry arrows on incoming lane pointing toward the roundabout (inward)
      const arrowGeo = makeArrowGeometry();
      for (const rr of [37.5, 54, 88, 112, 135]) {
        const pos = localPolarToWorld(a, rr, 2.25, 0, 0.035);
        paintBatch.add(arrowGeo, p.paint, { pos: [pos.x, pos.y, pos.z], rot: [0, yaw + Math.PI, 0], scale: 0.95 });
      }

      // Approach sidewalks + kerbs — inner stretch and outer stretch, split at Ring Avenue.
      const stretches = [
        { center: 47.65, len: 30.1 },
        { center: 114.9, len: 73.2 },
      ];
      for (const { center: rc, len } of stretches) {
        for (const sx of [-1, 1]) {
          const swCenter = localPolarToWorld(a, rc, sx * (APPROACH_HALF_WIDTH + 1.15), 0, 0.08);
          sidewalkBatch.add(new THREE.BoxGeometry(2.2, 0.17, len), p.curbCream, {
            pos: [swCenter.x, swCenter.y, swCenter.z],
            rot: [0, yaw, 0],
          });
          const curbCenter = localPolarToWorld(a, rc, sx * (APPROACH_HALF_WIDTH + 0.07), 0, 0.09);
          sidewalkBatch.add(new THREE.BoxGeometry(0.22, 0.2, len), p.stoneShade, {
            pos: [curbCenter.x, curbCenter.y, curbCenter.z],
            rot: [0, yaw, 0],
          });
        }
      }
    }

    const paint = paintBatch.build({ castShadow: false, receiveShadow: true, name: 'ApproachPaint' });
    this.group.add(paint);
    const walks = sidewalkBatch.build({ castShadow: false, receiveShadow: true, name: 'ApproachSidewalks' });
    this.group.add(walks);
    this.group.add(roadBatch.build({ castShadow: false, receiveShadow: true, name: 'ApproachRoads' }));
  }

  /* ------------------------------------------------------------------ */
  /* Sidewalks & kerbs                                                    */
  /* ------------------------------------------------------------------ */

  _buildSidewalks() {
    const p = this.palette;
    const gap = (APPROACH_HALF_WIDTH + 2.25) / ((OUTER_WALK_INNER + OUTER_WALK_OUTER) / 2);
    const curbWallMat = p.curbCream.clone();
    curbWallMat.side = THREE.DoubleSide;

    const swBatch = new GeometryBatch();
    const kerbBatch = new GeometryBatch();
    const wallBatch = new GeometryBatch();
    const stripeBatch = new GeometryBatch();

    for (const entry of ENTRY_ANGLES) {
      const aStart = entry + gap;
      const aLen = Math.PI / 2 - gap * 2;
      const g1 = new THREE.RingGeometry(OUTER_WALK_INNER + 0.3, OUTER_WALK_OUTER, 40, 1, aStart, aLen);
      g1.rotateX(-Math.PI / 2);
      swBatch.add(g1, p.paving, { pos: [0, 0.145, 0] });
      const g2 = new THREE.RingGeometry(ROAD_OUTER + 0.08, OUTER_WALK_INNER + 0.32, 40, 1, aStart, aLen);
      g2.rotateX(-Math.PI / 2);
      kerbBatch.add(g2, p.curbCream, { pos: [0, 0.18, 0] });
      const g3 = new THREE.RingGeometry(OUTER_WALK_OUTER - 0.45, OUTER_WALK_OUTER - 0.25, 40, 1, aStart, aLen);
      g3.rotateX(-Math.PI / 2);
      stripeBatch.add(g3, p.stoneShade, { pos: [0, 0.152, 0] });
      // Kerb wall faces (seen from the road & the city side)
      wallBatch.add(new THREE.CylinderGeometry(ROAD_OUTER + 0.1, ROAD_OUTER + 0.1, 0.19, 40, 1, true, aStart + GT, aLen), curbWallMat, { pos: [0, 0.095, 0] });
      wallBatch.add(new THREE.CylinderGeometry(OUTER_WALK_OUTER, OUTER_WALK_OUTER, 0.16, 40, 1, true, aStart + GT, aLen), curbWallMat, { pos: [0, 0.08, 0] });
    }
    this.group.add(swBatch.build({ castShadow: false, receiveShadow: true, name: 'OuterSidewalk' }));
    this.group.add(kerbBatch.build({ castShadow: false, receiveShadow: true, name: 'OuterKerb' }));
    this.group.add(stripeBatch.build({ castShadow: false, receiveShadow: true, name: 'SidewalkBorder' }));
    this.group.add(wallBatch.build({ castShadow: false, receiveShadow: false, name: 'KerbWalls' }));

    // Round corner fillers where the ring sidewalk meets approach sidewalks
    const cornerBatch = new GeometryBatch();
    for (const a of ENTRY_ANGLES) {
      for (const sx of [-1, 1]) {
        const pos = localPolarToWorld(a, 27.1, sx * (APPROACH_HALF_WIDTH + 1.8), 0, 0.08);
        cornerBatch.addRoundedBox(3.6, 0.16, 5.9, 0.12, p.curbCream, {
          pos: [pos.x, pos.y, pos.z],
          rot: [0, a + GT, 0],
        });
      }
    }
    this.group.add(cornerBatch.build({ castShadow: false, receiveShadow: true, name: 'CornerKerbs' }));
  }

  /* ------------------------------------------------------------------ */
  /* Central island                                                       */
  /* ------------------------------------------------------------------ */

  _buildIsland() {
    const p = this.palette;
    const rng = mulberry32(2025);

    // Lawn
    const grass = new THREE.Mesh(new THREE.CircleGeometry(ISLAND_SIDEWALK_INNER, 84), p.grass);
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = 0.2;
    grass.receiveShadow = true;
    this.group.add(grass);

    // Lawns' raised lip ring
    this.group.add(makeFlatRing(ISLAND_SIDEWALK_INNER - 0.12, ISLAND_SIDEWALK_INNER + 0.04, p.stone, 0.215, { segments: 96 }));

    // Inner sidewalk ring (paving with smaller tile repeat)
    const pavingTex = p.textures.sidewalkTex.clone();
    pavingTex.wrapS = pavingTex.wrapT = THREE.RepeatWrapping;
    pavingTex.repeat.set(3.5, 3.5);
    pavingTex.needsUpdate = true;
    const islandPaving = new THREE.MeshStandardMaterial({ map: pavingTex, roughness: 0.92 });
    this.group.add(makeFlatRing(ISLAND_SIDEWALK_INNER, ISLAND_SIDEWALK_OUTER, islandPaving, 0.195, { segments: 96 }));

    // Curb wall + alternating coral/cream kerb blocks
    const islandWallMat = p.curbCream.clone();
    islandWallMat.side = THREE.DoubleSide;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(ROAD_INNER, ROAD_INNER, 0.27, 128, 1, true), islandWallMat);
    wall.position.y = 0.135;
    wall.receiveShadow = true;
    this.group.add(wall);

    const curbBatch = new GeometryBatch();
    const blocks = 44;
    const blockLen = (TAU * 12.04) / blocks;
    for (let i = 0; i < blocks; i++) {
      const a = (i / blocks) * TAU;
      const pos = polarXZ(a, 12.04, 0.25);
      curbBatch.addRoundedBox(blockLen * 0.94, 0.26, 0.34, 0.05, i % 2 === 0 ? p.curbCream : p.curbCoral, {
        pos: [pos.x, pos.y - 0.13, pos.z],
        rot: [0, a + GT, 0],
      });
    }
    this.group.add(curbBatch.build({ castShadow: true, receiveShadow: true, name: 'IslandKerb' }));

    // Plaza ring around the fountain + circular walking path
    const plazaTex = p.textures.plazaTex.clone();
    plazaTex.wrapS = plazaTex.wrapT = THREE.RepeatWrapping;
    plazaTex.repeat.set(1.4, 1.4);
    plazaTex.needsUpdate = true;
    const plazaMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.88 });
    this.group.add(makeFlatRing(3.22, 5.15, plazaMat, 0.235, { segments: 72 }));

    const plazaTex2 = p.textures.plazaTex.clone();
    plazaTex2.wrapS = plazaTex2.wrapT = THREE.RepeatWrapping;
    plazaTex2.repeat.set(1.6, 1.6);
    plazaTex2.needsUpdate = true;
    const pathMat = new THREE.MeshStandardMaterial({ map: plazaTex2, roughness: 0.9, color: 0xfff2df });
    this.group.add(makeFlatRing(5.05, 6.15, pathMat, 0.228, { segments: 84 }));
    // Path edging
    this.group.add(makeFlatRing(5.0, 5.1, p.stone, 0.238, { segments: 84 }));
    this.group.add(makeFlatRing(6.1, 6.2, p.stone, 0.238, { segments: 84 }));

    // Flower beds at the diagonals
    const flowerSpots = [];
    const flowerColors = [0xff7aa8, 0xffd447, 0xff7a59, 0xfff8ec, 0xb28cff, 0xff9f43];
    const bedBatch = new GeometryBatch();
    const borderGeo = new THREE.TorusGeometry(1.06, 0.085, 7, 26);
    borderGeo.rotateX(-Math.PI / 2);
    const soilGeo = new THREE.CylinderGeometry(1.0, 1.0, 0.2, 22);

    for (let b = 0; b < 4; b++) {
      const ab = Math.PI / 4 + (b * Math.PI) / 2;
      const rb = 7.95;
      const yaw = ab + GT;
      const center = polarXZ(ab, rb, 0.3);
      const sx = 1.04;
      const sz = 1.52;
      bedBatch.add(borderGeo, p.stone, { pos: [center.x, center.y - 0.03, center.z], rot: [0, yaw, 0], scale: [sx * 1.03, 1, sz * 1.03] });
      bedBatch.add(soilGeo, p.soil, { pos: [center.x, center.y - 0.05, center.z], rot: [0, yaw, 0], scale: [sx * 0.97, 1, sz * 0.97] });

      // Rounded hedge puffs along the outer rim of each bed
      for (let hI = 0; hI < 6; hI++) {
        const ang = (hI / 6) * TAU + b * 0.4;
        const lx = Math.cos(ang) * sx * 1.04;
        const lz = Math.sin(ang) * sz * 1.04;
        const wp = localPolarToWorld(ab, rb, lx, lz, 0.44);
        batchBush(bedBatch, hI % 2 === 0 ? p.hedgeLight : p.hedge, [wp.x, wp.y, wp.z], 0.26 + rng() * 0.07, b * 10 + hI);
      }

      // Flowers scattered inside the bed
      for (let f = 0; f < 24; f++) {
        const ang = rng() * TAU;
        const rr = Math.sqrt(rng()) * 0.82;
        const lx = Math.cos(ang) * rr * sx;
        const lz = Math.sin(ang) * rr * sz;
        const wp = localPolarToWorld(ab, rb, lx, lz, 0.32);
        flowerSpots.push({ x: wp.x, y: wp.y, z: wp.z, scale: 0.85 + rng() * 0.55 });
      }
    }
    this.group.add(bedBatch.build({ castShadow: true, receiveShadow: true, name: 'FlowerBeds' }));

    // Extra flowers sprinkled along the inner lawn edge and around tree bases
    for (let i = 0; i < 34; i++) {
      const a = rng() * TAU;
      const r = 6.6 + rng() * 3.4;
      // avoid beds
      const rel = ((a - Math.PI / 4) % (Math.PI / 2) + Math.PI / 2) % (Math.PI / 2);
      if (Math.abs(rel - Math.PI / 4) < 0.22 && r > 6.3 && r < 9.6) continue;
      const wp = polarXZ(a, r, 0.22);
      flowerSpots.push({ x: wp.x, y: wp.y, z: wp.z, scale: 0.8 + rng() * 0.5 });
    }

    // Import lazily to avoid circular deps is unnecessary; use prop helper.
    this.flowerSpots = flowerSpots;
    this.flowerColors = flowerColors;

    // Trees at four cardinal points
    const treeSpecs = [
      { a: 0, r: 8.75, height: 8.4, leaf: p.leafTeal, blossom: p.leafBlossom, trunk: p.trunk, scale: 1.0, seed: 1 },
      { a: Math.PI / 2, r: 8.9, height: 6.3, leaf: p.leafGreen, blossom: null, trunk: p.trunk, scale: 1.0, seed: 2 },
      { a: Math.PI, r: 8.85, height: 6.9, leaf: p.leafLight, blossom: p.leafAutumn, trunk: p.trunkLight, scale: 1.0, seed: 3 },
      { a: (Math.PI * 3) / 2, r: 8.9, height: 5.9, leaf: p.leafLight, blossom: null, trunk: p.trunk, scale: 1.0, seed: 4 },
    ];
    this.trees = [];
    for (const spec of treeSpecs) {
      const tree = createTree(p, {
        height: spec.height,
        leafMat: spec.leaf,
        blossomMat: spec.blossom,
        trunkMat: spec.trunk,
        seed: spec.seed,
      });
      const pos = polarXZ(spec.a, spec.r, 0.2);
      tree.group.position.copy(pos);
      this.group.add(tree.group);
      this.swayItems.push({ canopy: tree.canopy, phase: spec.seed * 1.7, amp: 0.022 + spec.seed * 0.003, speed: 0.75 + spec.seed * 0.08 });
      this.trees.push(tree);
      // Little flower ring around the trunk
      for (let i = 0; i < 5; i++) {
        const aa = (i / 5) * TAU + spec.a;
        const fp = polarXZ(spec.a, spec.r, 0.22);
        fp.x += Math.cos(aa) * 0.75;
        fp.z += Math.sin(aa) * 0.75;
        flowerSpots.push({ x: fp.x, y: fp.y, z: fp.z, scale: 0.8 });
      }
    }

    // A couple of low bushes on the lawn
    const bushBatch = new GeometryBatch();
    for (const [a, r, s] of [
      [0.5, 9.9, 0.55],
      [1.0, 9.6, 0.42],
      [2.2, 9.85, 0.5],
      [2.7, 9.9, 0.38],
      [3.6, 9.75, 0.52],
      [4.4, 9.85, 0.44],
      [5.25, 9.85, 0.5],
      [5.9, 9.7, 0.4],
    ]) {
      const wp = polarXZ(a, r, 0.2);
      batchBush(bushBatch, s > 0.45 ? p.hedge : p.hedgeLight, [wp.x, wp.y, wp.z], s, a * 10);
    }
    this.group.add(bushBatch.build({ castShadow: true, receiveShadow: true, name: 'IslandBushes' }));

    // Benches on the plaza facing the fountain
    const benchBatch = new GeometryBatch();
    for (const a of [Math.PI / 4, (Math.PI * 3) / 4, (Math.PI * 5) / 4, (Math.PI * 7) / 4]) {
      const pos = polarXZ(a, 4.78, 0.24);
      const yaw = Math.atan2(-Math.cos(a), Math.sin(a)); // face the centre
      batchBench(benchBatch, p, [pos.x, pos.y, pos.z], yaw, 0.92);
    }
    this.group.add(benchBatch.build({ castShadow: true, receiveShadow: true, name: 'IslandBenches' }));

    // Park lamps along the circular path
    const lampBatch = new GeometryBatch();
    const globeBatch = new GeometryBatch();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      const pos = polarXZ(a, 5.58, 0.24);
      batchParkLamp(lampBatch, globeBatch, p, [pos.x, pos.y, pos.z]);
      this._queueGlow(polarXZ(a, 5.58, 3.86), 1.25, 0.34);
    }
    this.group.add(lampBatch.build({ castShadow: true, receiveShadow: true, name: 'ParkLamps' }));
    this.group.add(globeBatch.build({ castShadow: false, receiveShadow: false, name: 'ParkLampGlobes' }));
  }

  _queueGlow(pos) {
    this.glowPoints.push(pos.clone());
  }

  _buildGlowPoints() {
    if (!this.glowPoints.length) return;
    this._glowTex = makeGlowTexture(128, 'rgba(255,244,205,1)', 'rgba(255,214,120,0.45)');
    const geo = new THREE.BufferGeometry().setFromPoints(this.glowPoints);
    const mat = new THREE.PointsMaterial({
      map: this._glowTex,
      color: 0xffe3a0,
      size: 2.4,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.name = 'LampGlows';
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    this.group.add(pts);
    this.glowMaterial = mat;
  }

  /* ------------------------------------------------------------------ */
  /* Street furniture on outer sidewalk                                   */
  /* ------------------------------------------------------------------ */

  _buildStreetFurniture() {
    const p = this.palette;
    const metalBatch = new GeometryBatch();
    const glowBatch = new GeometryBatch();

    // Street lamps around the outer sidewalk
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      const pos = polarXZ(a, 27.0, 0.15);
      batchStreetLamp(metalBatch, glowBatch, p, [pos.x, pos.y, pos.z], a + GT, { height: 6.6 });
      // Warm lamp glows
      const gp = localPolarToWorld(a, 27.0, 0, 0, 0);
      localPolarToWorld(a, 27.0, 0, -2.4, 6.85, gp);
      this._queueGlow(gp.clone(), 1.8, 0.28);
    }
    this.group.add(metalBatch.build({ castShadow: true, receiveShadow: true, name: 'StreetLamps' }));
    this.group.add(glowBatch.build({ castShadow: false, receiveShadow: false, name: 'StreetLampHeads' }));

    // Bus shelter on the outer sidewalk (south-east arc)
    const shelterA = (Math.PI * 7) / 4;
    const shelterR = 26.55;
    const syaw = shelterA + GT;
    const sb = new GeometryBatch();
    const addLocal = (w, h, d, x, y, z, mat, rounded = 0.08) => {
      const wp = localPolarToWorld(shelterA, shelterR, x, z, 0.15 + y);
      if (rounded > 0) sb.addRoundedBox(w, h, d, rounded, mat, { pos: [wp.x, wp.y, wp.z], rot: [0, syaw, 0] });
      else sb.addBox(w, h, d, mat, { pos: [wp.x, wp.y, wp.z], rot: [0, syaw, 0] });
    };
    // back glass + frame
    addLocal(3.6, 2.0, 0.08, 0, 1.25, 0.62, p.glass, 0.02);
    for (const x of [-1.8, 0, 1.8]) addLocal(0.12, 2.2, 0.14, x, 1.2, 0.62, p.metalDark, 0.03);
    // roof
    addLocal(4.2, 0.14, 1.7, 0, 2.48, 0.12, p.coral, 0.06);
    addLocal(4.0, 0.08, 1.45, 0, 2.58, 0.12, p.curbCream, 0.04);
    // bench
    addLocal(2.8, 0.1, 0.46, 0, 0.58, 0.36, p.wood, 0.04);
    for (const x of [-1.1, 1.1]) addLocal(0.1, 0.5, 0.42, x, 0.3, 0.36, p.metalDark, 0.02);
    // ad panel on the left
    addLocal(0.14, 1.5, 0.95, -1.9, 1.25, 0.15, p.coral, 0.05);
    addLocal(0.16, 1.14, 0.66, -1.9, 1.25, 0.15, p.emissiveWarm, 0.03);
    // bus stop pole with sign
    const poleWp = localPolarToWorld(shelterA - 0.11, 25.4, 0, 0, 0.15);
    sb.addCylinder(0.05, 0.055, 2.7, p.metalDark, { pos: [poleWp.x, poleWp.y + 1.35, poleWp.z], segments: 8 });
    this.group.add(sb.build({ castShadow: true, receiveShadow: true, name: 'BusShelter' }));
    // Bus sign disc
    const busTex = makeRoundedSignTexture({ text: 'BUS', bg: '#1d8fe1', fg: '#ffffff', w: 256, h: 128 });
    const busPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 0.42),
      new THREE.MeshBasicMaterial({ map: busTex, side: THREE.DoubleSide }),
    );
    busPlate.position.copy(poleWp).setY(0.15 + 2.55);
    busPlate.rotation.y = shelterA + GT;
    this.group.add(busPlate);

    // Bollards along kerb segments
    const bollardBatch = new GeometryBatch();
    for (const entry of ENTRY_ANGLES) {
      for (const off of [0.42, 0.68, 0.94]) {
        for (const sign of [-1, 1]) {
          const a = entry + sign * (off + 0.24);
          const pos = polarXZ(a, OUTER_WALK_INNER + 0.55, 0.17);
          batchBollard(bollardBatch, p, [pos.x, pos.y, pos.z]);
        }
      }
    }
    this.group.add(bollardBatch.build({ castShadow: true, receiveShadow: true, name: 'Bollards' }));

    // Trash bins & planter tubs on the outer sidewalk
    const binBatch = new GeometryBatch();
    const tubBatch = new GeometryBatch();
    for (let q = 0; q < 4; q++) {
      const mid = Math.PI / 4 + (q * Math.PI) / 2;
      // trash bins near both ends
      for (const off of [-0.42, 0.42]) {
        const bp = polarXZ(mid + off, OUTER_WALK_INNER + 0.75, 0.15);
        batchTrashBin(binBatch, p, [bp.x, bp.y, bp.z]);
      }
      // planter tubs (colorful, low-poly shrubs) at quadrant midpoints
      const tp = polarXZ(mid, OUTER_WALK_OUTER - 0.8, 0.15);
      tubBatch.addCylinder(0.62, 0.5, 0.55, q % 2 === 0 ? p.coral : p.roofTeal, { pos: [tp.x, tp.y + 0.3, tp.z], segments: 12 });
      tubBatch.addCylinder(0.68, 0.66, 0.12, p.stone, { pos: [tp.x, tp.y + 0.6, tp.z], segments: 12 });
      batchBush(tubBatch, q % 2 === 0 ? p.leafGreen : p.leafLight, [tp.x, tp.y + 0.45, tp.z], 0.62, q + 4);
    }
    this.group.add(binBatch.build({ castShadow: true, receiveShadow: true, name: 'TrashBins' }));
    this.group.add(tubBatch.build({ castShadow: true, receiveShadow: true, name: 'PlanterTubs' }));
  }

  /* ------------------------------------------------------------------ */
  /* Road signs                                                           */
  /* ------------------------------------------------------------------ */

  _buildSigns() {
    const p = this.palette;
    const postBatch = new GeometryBatch();
    const signDefs = [
      { key: 'roundabout', tex: makeTrafficSignTexture('roundabout'), w: 0.92, h: 0.92, items: [] },
      { key: 'yield', tex: makeTrafficSignTexture('yield'), w: 0.86, h: 0.86, items: [] },
      { key: 'crossing', tex: makeTrafficSignTexture('crossing'), w: 0.76, h: 0.76, items: [] },
      { key: 'speed', tex: makeTrafficSignTexture('speed'), w: 0.74, h: 0.74, items: [] },
    ];
    const addSign = (idx, pos, yaw) => signDefs[idx].items.push({ pos: pos.clone(), yaw });
    const dirMats = [
      makeDirectionSignTexture(['市中心', '海滨大道']),
      makeDirectionSignTexture(['鹈鹕广场', '喷泉花园']),
      makeDirectionSignTexture(['鱼市', '老城区']),
      makeDirectionSignTexture(['海滨公园', '码头']),
    ].map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, side: THREE.DoubleSide }));

    ENTRY_ANGLES.forEach((a, idx) => {
      const yaw = a + GT; // facing outward, toward oncoming traffic
      // Main entry sign cluster (right side of incoming lane, before the crossing)
      const base = localPolarToWorld(a, 32.6, APPROACH_HALF_WIDTH + 1.45, 0, 0.17);
      postBatch.addCylinder(0.055, 0.065, 3.9, p.metalLight, { pos: [base.x, base.y + 1.95, base.z], segments: 8 });
      addSign(0, base.clone().setY(base.y + 3.42), yaw);
      addSign(1, base.clone().setY(base.y + 2.45), yaw);

      // Crosswalk signs on both sides
      for (const side of [-1, 1]) {
        const cp = localPolarToWorld(a, 29.2, side * (APPROACH_HALF_WIDTH + 1.25), 0, 0.17);
        postBatch.addCylinder(0.045, 0.055, 2.7, p.metalLight, { pos: [cp.x, cp.y + 1.35, cp.z], segments: 8 });
        addSign(2, cp.clone().setY(cp.y + 2.45), yaw);
      }

      // Speed limit sign further down the road
      const sp = localPolarToWorld(a, 49, APPROACH_HALF_WIDTH + 1.35, 0, 0.17);
      postBatch.addCylinder(0.045, 0.055, 2.8, p.metalLight, { pos: [sp.x, sp.y + 1.4, sp.z], segments: 8 });
      addSign(3, sp.clone().setY(sp.y + 2.55), yaw);

      // Big green direction sign on two posts
      const dp = localPolarToWorld(a, 41, APPROACH_HALF_WIDTH + 1.9, 0, 0.17);
      for (const off of [-1.15, 1.15]) {
        const pp = localPolarToWorld(a, 41, APPROACH_HALF_WIDTH + 1.9 + off, 0, 0.17);
        postBatch.addCylinder(0.06, 0.07, 3.6, p.metalLight, { pos: [pp.x, pp.y + 1.8, pp.z], segments: 8 });
      }
      const dirMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.94), dirMats[idx]);
      dirMesh.position.copy(dp).setY(dp.y + 3.25);
      dirMesh.rotation.y = yaw;
      this.group.add(dirMesh);
    });

    // Repeated traffic signs drawn with one InstancedMesh per kind.
    const dummy = new THREE.Object3D();
    for (const def of signDefs) {
      if (!def.items.length) continue;
      const mat = new THREE.MeshBasicMaterial({ map: def.tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
      const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(def.w, def.h), mat, def.items.length);
      def.items.forEach((it, i) => {
        dummy.position.copy(it.pos);
        dummy.rotation.set(0, it.yaw, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.name = `Signs-${def.key}`;
      this.group.add(inst);
    }

    this.group.add(postBatch.build({ castShadow: true, receiveShadow: true, name: 'SignPosts' }));
  }

  /* ------------------------------------------------------------------ */
  /* Fountain + landmark golden fish                                      */
  /* ------------------------------------------------------------------ */

  _buildFountain() {
    const p = this.palette;
    const group = new THREE.Group();
    group.name = 'Fountain';
    this.group.add(group);
    this.fountainGroup = group;

    const waterUniforms = {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0x1c8ad9) },
      uColorB: { value: new THREE.Color(0x9be7ff) },
    };
    this.waterUniforms = waterUniforms;
    const waterMat = new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float w = sin(p.x * 24.0 + uTime * 1.9) + sin(p.y * 21.0 - uTime * 1.5) + sin((p.x + p.y) * 17.0 + uTime * 2.3);
          float k = 0.5 + 0.5 * sin(w * 1.4 + r * 14.0 - uTime * 2.4);
          vec3 col = mix(uColorA, uColorB, clamp(k * 0.6 + (1.0 - r) * 0.22, 0.0, 1.0));
          float sparkle = smoothstep(0.86, 1.0, sin(p.x * 46.0 + uTime * 2.6) * sin(p.y * 41.0 - uTime * 2.1));
          col += vec3(1.0, 0.98, 0.9) * sparkle * 0.45;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });

    // Main basin
    const b = new GeometryBatch();
    b.addCylinder(3.42, 3.58, 0.72, p.stone, { pos: [0, 0.6, 0], segments: 40 });
    b.addCylinder(3.28, 3.28, 0.04, p.stoneShade, { pos: [0, 0.3, 0], segments: 40 });
    const rimGeo = new THREE.TorusGeometry(3.32, 0.2, 8, 48);
    rimGeo.rotateX(-Math.PI / 2);
    b.add(rimGeo, p.curbCream, { pos: [0, 0.96, 0] });
    // Pedestal & tiered bowls
    b.addCylinder(0.72, 0.95, 1.45, p.stone, { pos: [0, 1.55, 0], segments: 14 });
    b.addCylinder(0.98, 0.98, 0.12, p.stoneShade, { pos: [0, 2.28, 0], segments: 16 });
    b.addCylinder(1.24, 0.78, 0.28, p.curbCream, { pos: [0, 2.44, 0], segments: 24 });
    b.addCylinder(1.12, 1.18, 0.08, p.stone, { pos: [0, 2.31, 0], segments: 24 });
    b.addCylinder(0.24, 0.36, 0.86, p.stone, { pos: [0, 3.0, 0], segments: 12 });
    b.addCylinder(0.58, 0.38, 0.18, p.curbCream, { pos: [0, 3.44, 0], segments: 18 });
    // Decorative fluting spheres around pedestal
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      b.addSphere(0.11, p.gold, { pos: [Math.cos(a) * 0.92, 1.72, Math.sin(a) * 0.92], segments: 8 });
    }
    group.add(b.build({ castShadow: true, receiveShadow: true, name: 'FountainStone' }));

    // Water surfaces
    const lowerWater = new THREE.Mesh(new THREE.CircleGeometry(3.22, 48), waterMat);
    lowerWater.rotation.x = -Math.PI / 2;
    lowerWater.position.y = 0.93;
    group.add(lowerWater);
    const midWater = new THREE.Mesh(new THREE.CircleGeometry(1.1, 28), waterMat);
    midWater.rotation.x = -Math.PI / 2;
    midWater.position.y = 2.57;
    group.add(midWater);
    const topWater = new THREE.Mesh(new THREE.CircleGeometry(0.48, 20), waterMat);
    topWater.rotation.x = -Math.PI / 2;
    topWater.position.y = 3.53;
    group.add(topWater);

    // Lily pads + lotus
    const lilies = new GeometryBatch();
    const padGeo = new THREE.CylinderGeometry(1, 1, 0.025, 12);
    const lotusGeo = new THREE.ConeGeometry(0.12, 0.2, 6);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + 0.3;
      const r = 2.05 + (i % 3) * 0.38;
      const s = 0.2 + (i % 4) * 0.035;
      lilies.add(padGeo, p.lilyPad, { pos: [Math.cos(a) * r, 0.955, Math.sin(a) * r], scale: [s, 1, s] });
      if (i % 3 === 0) {
        lilies.add(lotusGeo, i % 2 === 0 ? p.flowerPink : p.flowerYellow, {
          pos: [Math.cos(a) * r, 1.05, Math.sin(a) * r],
          rot: [0.2, i, 0.1],
        });
      }
    }
    group.add(lilies.build({ castShadow: false, receiveShadow: true, name: 'Lilies' }));

    // Golden leaping fish landmark
    const fish = new THREE.Group();
    fish.position.set(0, 4.25, 0);
    const fishBatch = new GeometryBatch();
    const bodyGeo = new THREE.SphereGeometry(0.42, 18, 14);
    fishBatch.add(bodyGeo, p.gold, { scale: [0.72, 1.32, 0.6], rot: [0.18, 0, 0.22] });
    // Tail fin: two flattened cones
    fishBatch.add(new THREE.ConeGeometry(0.3, 0.62, 8), p.gold, { pos: [0.16, -0.72, -0.12], rot: [0.25, 0, 0.75], scale: [1, 1, 0.3] });
    fishBatch.add(new THREE.ConeGeometry(0.28, 0.58, 8), p.gold, { pos: [-0.1, -0.7, -0.12], rot: [0.25, 0, -0.7], scale: [1, 1, 0.3] });
    // Dorsal fin
    fishBatch.add(new THREE.ConeGeometry(0.2, 0.5, 6), p.gold, { pos: [0.02, 0.42, -0.22], rot: [0.4, 0, 0.1], scale: [0.4, 1, 1] });
    // Side fins
    fishBatch.add(new THREE.ConeGeometry(0.15, 0.42, 6), p.gold, { pos: [0.34, -0.05, 0.05], rot: [0, 0, -1.25], scale: [0.35, 1, 1] });
    fishBatch.add(new THREE.ConeGeometry(0.15, 0.42, 6), p.gold, { pos: [-0.3, 0.05, 0.05], rot: [0, 0, 1.25], scale: [0.35, 1, 1] });
    // Lips
    fishBatch.add(new THREE.TorusGeometry(0.11, 0.045, 6, 12), p.gold, { pos: [0.26, 0.46, 0.13], rot: [0, 0.3, 0.2] });
    // Eyes
    fishBatch.addSphere(0.075, p.white, { pos: [0.11, 0.3, 0.24], segments: 8 });
    fishBatch.addSphere(0.075, p.white, { pos: [-0.13, 0.24, 0.22], segments: 8 });
    fishBatch.addSphere(0.04, p.black, { pos: [0.13, 0.3, 0.3], segments: 6 });
    fishBatch.addSphere(0.04, p.black, { pos: [-0.11, 0.24, 0.28], segments: 6 });
    const fishMesh = fishBatch.build({ castShadow: true, receiveShadow: true, name: 'GoldenFish' });
    fish.add(fishMesh);
    group.add(fish);
    this.fishStatue = fish;

    // Water droplets (instanced)
    const dropGeo = new THREE.SphereGeometry(0.075, 6, 5);
    const dropMat = new THREE.MeshStandardMaterial({
      color: 0xd9f5ff,
      emissive: 0x3f9fe0,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      transparent: true,
      opacity: 0.9,
    });
    const drops = [];
    // Top central plume
    for (let i = 0; i < 18; i++) {
      drops.push({ kind: 'center', phase: i / 18, ang: i * 2.399 });
    }
    // 4 side arcs from the middle bowl
    for (let arc = 0; arc < 4; arc++) {
      for (let i = 0; i < 8; i++) {
        drops.push({ kind: 'arc', phase: i / 8, ang: (arc / 4) * TAU });
      }
    }
    const inst = new THREE.InstancedMesh(dropGeo, dropMat, drops.length);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.frustumCulled = false;
    inst.name = 'FountainDrops';
    group.add(inst);
    this.fountainDrops = { inst, drops };
    this._dropDummy = new THREE.Object3D();
    this._updateFountainDrops(0);
  }

  _updateFountainDrops(time) {
    const { inst, drops } = this.fountainDrops;
    if (!inst) return;
    const dummy = this._dropDummy;
    const g = 9.8;
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      let x, y, z, s;
      if (d.kind === 'center') {
        const T = 1.25;
        const t = ((time + d.phase * T) % T + T) % T;
        const vy = 5.6;
        const y0 = 4.55;
        const h = y0 + vy * t - 0.5 * g * t * t;
        const spread = 0.06 + t * 0.26;
        x = Math.cos(d.ang + time * 0.9) * spread;
        z = Math.sin(d.ang + time * 0.9) * spread;
        y = Math.max(0.95, h);
        s = 0.75 + 0.4 * Math.sin(t * Math.PI);
      } else {
        const T = 0.86;
        const t = ((time + d.phase * T) % T + T) % T;
        const vUp = 2.7;
        const y0 = 2.58;
        const r0 = 1.06;
        const vOut = 1.35;
        const h = y0 + vUp * t - 0.5 * g * t * t;
        const r = r0 + vOut * t;
        x = Math.cos(d.ang) * r;
        z = Math.sin(d.ang) * r;
        y = Math.max(0.96, h);
        s = 0.8 + 0.35 * Math.sin(Math.min(1, t / 0.86) * Math.PI);
      }
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(s);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  /* ------------------------------------------------------------------ */
  /* Update                                                               */
  /* ------------------------------------------------------------------ */

  update(dt, elapsed) {
    this.time += dt;
    const t = this.time;

    // Trees swaying in the breeze
    for (const item of this.swayItems) {
      item.canopy.rotation.z = Math.sin(t * item.speed + item.phase) * item.amp;
      item.canopy.rotation.x = Math.cos(t * item.speed * 0.8 + item.phase) * item.amp * 0.6;
    }

    // Fountain animation
    if (this.waterUniforms) this.waterUniforms.uTime.value = t;
    this._updateFountainDrops(t);
    if (this.fishStatue) {
      this.fishStatue.rotation.y = Math.sin(t * 0.35) * 0.5 + 0.4;
      this.fishStatue.position.y = 4.25 + Math.sin(t * 1.6) * 0.04;
    }

    // Subtle lamp shimmer (single Points cloud)
    if (this.glowMaterial) this.glowMaterial.opacity = 0.32 + 0.035 * Math.sin(t * 2.2);
  }

  dispose() {
    this._disposed = true;
  }
}
