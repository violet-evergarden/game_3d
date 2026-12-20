import * as THREE from 'three';
import { GeometryBatch, roundedBox } from '../utils/three.js';
import { makeRoundedSignTexture } from './textures.js';

const _matCache = new Map();
function mat(hex, o = {}) {
  const key = `${hex}|${JSON.stringify(o)}`;
  if (!_matCache.has(key)) _matCache.set(key, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.82, metalness: 0.02, ...o }));
  return _matCache.get(key);
}

/** The 6 enterable interior scenes, their street doors & in-room service pads. */
export const INTERIOR_LIST = [
  {
    id: 'shop24', name: '鲜果便利店', sub: '24H CONVENIENCE', color: '#20b56a', idx: 0,
    door: { x: 55.95, z: -7.05, yaw: 0 },
    theme: { floor: 0x8fa69b, wall: 0xb9c8bf, accent: 0x1f9e5c, trim: 0xe8b93c, ceil: 0x99a8a0 },
    pads: [
      { x: -6.2, z: -5.2, action: 'buySnack', cost: 20, label: '鱼干便当 ¥20 · +25 HP', kind: 'shop', color: 0xff8a3c },
      { x: 6.2, z: -5.2, action: 'luckySnack', cost: 35, label: '幸运鱼干 ¥35 · 随机道具', kind: 'shop', color: 0xffd166 },
      { x: 0, z: 8.1, action: 'exit', label: '离开便利店', kind: 'exit', color: 0x38bdf8 },
    ],
  },
  {
    id: 'diner', name: '海港快餐', sub: 'PELICAN DINER', color: '#f25c3a', idx: 1,
    door: { x: 21.95, z: -7.05, yaw: 0 },
    theme: { floor: 0x9a7c5c, wall: 0xc9ac84, accent: 0xd94a30, trim: 0x2f7fa8, ceil: 0xa88f70 },
    pads: [
      { x: 0, z: -4.6, action: 'buyMeal', cost: 35, label: '海鲜大餐 ¥35 · 回满生命值', kind: 'food', color: 0xff6b4a },
      { x: 0, z: 8.1, action: 'exit', label: '离开快餐店', kind: 'exit', color: 0x38bdf8 },
    ],
  },
  {
    id: 'boutique', name: '鹈鹕服装店', sub: 'FEATHER FASHION', color: '#b05cf2', idx: 2,
    door: { x: 46.05, z: 7.05, yaw: Math.PI },
    theme: { floor: 0x8f7aa0, wall: 0xb59fc4, accent: 0x9a4be0, trim: 0xe8749a, ceil: 0x9483a2 },
    pads: [
      { x: 0, z: -4.8, action: 'openOutfits', label: '试衣间 · 购买 / 更换装扮', kind: 'cloth', color: 0xff6ad5 },
      { x: 0, z: 8.1, action: 'exit', label: '离开服装店', kind: 'exit', color: 0x38bdf8 },
    ],
  },
  {
    id: 'arcade', name: '星光电玩城', sub: 'STARLIGHT ARCADE', color: '#7b5cff', idx: 3,
    door: { x: -89.95, z: -75.05, yaw: 0 },
    theme: { floor: 0x1c1e33, wall: 0x272a4a, accent: 0x7b5cff, trim: 0xff5ad1, ceil: 0x15172a },
    pads: [
      { x: 0, z: -4.8, action: 'arcade', cost: 10, label: '街机挑战 ¥10 · 赢金币大奖', kind: 'arcade', color: 0x5ce1ff },
      { x: 0, z: 8.1, action: 'exit', label: '离开电玩城', kind: 'exit', color: 0x38bdf8 },
    ],
  },
  {
    id: 'garage', name: '修车厂 · 地下车库', sub: 'GARAGE & TUNING', color: '#2f8fb8', idx: 4,
    door: { x: 256.0, z: -26.6, yaw: 0 },
    theme: { floor: 0x4b5059, wall: 0x77808c, accent: 0x2f8fb8, trim: 0xffb347, ceil: 0x363a43 },
    pads: [
      { x: -5.8, z: -5.0, action: 'openGarage', label: '车库终端 · 提车 / 升级 / 车行', kind: 'garage', color: 0xffb347 },
      { x: 0, z: -5.2, action: 'openWeapons', label: '工具柜 · 近战武器', kind: 'weapon', color: 0xff6b6b },
      { x: 5.8, z: -5.0, action: 'rest', cost: 15, label: '休息沙发 ¥15 · +30 HP', kind: 'rest', color: 0x53c26b },
      { x: 0, z: 8.1, action: 'exit', label: '离开车库', kind: 'exit', color: 0x38bdf8 },
    ],
  },
  {
    id: 'parking', name: '立体停车楼 · B1 停车场', sub: 'PARKING GARAGE', color: '#2f8fb8', idx: 5,
    door: { x: 256.0, z: 43.4, yaw: 0 },
    theme: { floor: 0x474c56, wall: 0x747d8c, accent: 0x2f8fb8, trim: 0xffc23c, ceil: 0x32363f },
    pads: [
      { x: -6.5, z: 0.8, action: 'rest', cost: 10, label: '在车里小憩 ¥10 · +30 HP', kind: 'rest', color: 0x53c26b },
      { x: 0, z: 8.1, action: 'exit', label: '离开停车场', kind: 'exit', color: 0x38bdf8 },
    ],
  },
];
export const INTERIOR_BY_ID = Object.fromEntries(INTERIOR_LIST.map((it) => [it.id, it]));

export const INTERIOR_Y = 0.8;
const ROOM_BASE_X = 640;
const ROOM_BASE_Z = -420;
const ROOM_STEP = 46;
const ROOM_HW = 14.5; // half width (x)
const ROOM_HD = 9.5; // half depth (z)
const W_CEIL = 3.7;

export class Interiors {
  constructor(scene) {
    this.scene = scene;
    this.rooms = new Map();
    this.blockers = new Map();
    this.clerkAnims = [];
    this.activeId = null;
    this.time = 0;

    // street doors & glowing markers
    this.doorsGroup = new THREE.Group();
    this.doorsGroup.name = 'InteriorDoors';
    scene.add(this.doorsGroup);
    this._buildDoors();

    // hidden interior rooms
    this.roomsGroup = new THREE.Group();
    this.roomsGroup.name = 'InteriorRooms';
    this.roomsGroup.position.y = INTERIOR_Y;
    scene.add(this.roomsGroup);
    for (const def of INTERIOR_LIST) this._buildRoom(def);
    this.roomsGroup.visible = false;
    // 4.3: two permanent interior point lights (intensity 0 when outside) live on the scene,
    // so entering / leaving a shop never changes the scene light count (no shader recompiles).
    this.roomLights = [
      new THREE.PointLight(0xffe2b0, 0, 28, 1.5),
      new THREE.PointLight(0xffffff, 0, 24, 1.6),
    ];
    for (const l of this.roomLights) { l.position.set(0, -200, 0); scene.add(l); }
  }

  originOf(def) {
    return { x: ROOM_BASE_X + def.idx * ROOM_STEP, z: ROOM_BASE_Z };
  }

  _buildDoors() {
    this.doorMarkers = [];
    for (const def of INTERIOR_LIST) {
      const g = new THREE.Group();
      const d = def.door;
      g.position.set(d.x, 0, d.z);
      g.rotation.y = d.yaw;
      const col = new THREE.Color(def.color);
      // glowing portal frame around a dark doorway
      const frameMat = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.6), toneMapped: false });
      const frame = new THREE.Group();
      const mkBox = (w, h, dep, x, y, z, m) => { const mm = new THREE.Mesh(new THREE.BoxGeometry(w, h, dep), m); mm.position.set(x, y, z); frame.add(mm); };
      mkBox(0.28, 3.3, 0.34, -1.35, 1.75, 0.12, frameMat);
      mkBox(0.28, 3.3, 0.34, 1.35, 1.75, 0.12, frameMat);
      mkBox(3.0, 0.28, 0.36, 0, 3.45, 0.12, frameMat);
      // dark doorway panel
      mkBox(2.5, 3.1, 0.12, 0, 1.65, 0.06, mat(0x1f2a3a, { roughness: 0.6 }));
      // door sign
      const tex = makeRoundedSignTexture({ text: def.name, sub: def.sub, bg: '#162233', fg: '#ffffff', border: def.color, w: 512, h: 128 });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true, alphaTest: 0.05, color: new THREE.Color(1.3, 1.3, 1.3) }));
      sign.position.set(0, 4.35, 0.25);
      g.add(sign);
      // glowing entry mat on the ground
      const padMat = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.2), transparent: true, opacity: 0.75, toneMapped: false, side: THREE.DoubleSide });
      const pad = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.2, 28), padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(0, 0.13, 1.5);
      g.add(pad);
      g.add(frame);
      this.doorsGroup.add(g);
      this.doorMarkers.push({ def, group: g, pad, padMat, frameMat, sign });
    }
  }

  _buildRoom(def) {
    const { x: ox, z: oz } = this.originOf(def);
    const th = def.theme;
    const g = new THREE.Group();
    g.position.set(ox, 0, oz);
    g.name = `Interior-${def.id}`;
    const blockers = [];
    const b = new GeometryBatch();
    const W = 3.7; // ceiling height
    const mFloor = mat(th.floor, { roughness: 0.7 });
    const mWall = mat(th.wall, { roughness: 0.92 });
    const mCeil = mat(th.ceil, { roughness: 0.95 });
    const mAccent = mat(th.accent, { roughness: 0.62 });
    const mTrim = mat(th.trim, { roughness: 0.6 });
    const mDark = mat(0x2b3340, { roughness: 0.65 });
    const mWhite = mat(0xfafaf6, { roughness: 0.6 });
    const mWood = mat(0xc58a54, { roughness: 0.82 });
    const mGlass = mat(0x9adcf7, { roughness: 0.15, metalness: 0.25, transparent: true, opacity: 0.45 });
    const mWarm = mat(0xfff1bf, { emissive: 0xffd477, emissiveIntensity: 1.6, roughness: 0.4 });
    const bAdd = (w, h, d, m, pos, rot) => b.addBox(w, h, d, m, { pos, rot });
    // floor & ceiling
    bAdd(ROOM_HW * 2 + 1, 0.2, ROOM_HD * 2 + 1, mFloor, [0, -0.1, 0]);
    bAdd(ROOM_HW * 2 + 1, 0.2, ROOM_HD * 2 + 1, mCeil, [0, W + 0.1, 0]);
    // walls
    bAdd(ROOM_HW * 2 + 1, W, 0.4, mWall, [0, W / 2, -ROOM_HD - 0.2]);
    bAdd(ROOM_HW * 2 + 1, W, 0.4, mWall, [0, W / 2, ROOM_HD + 0.2]);
    bAdd(0.4, W, ROOM_HD * 2 + 1, mWall, [-ROOM_HW - 0.2, W / 2, 0]);
    bAdd(0.4, W, ROOM_HD * 2 + 1, mWall, [ROOM_HW + 0.2, W / 2, 0]);
    // skirting + ceiling light panels
    bAdd(ROOM_HW * 2, 0.25, 0.1, mDark, [0, 0.14, -ROOM_HD + 0.05]);
    for (const lx of [-8, 0, 8]) bAdd(3.2, 0.08, 0.7, mWarm, [lx, W - 0.06, -1 + (lx === 0 ? 0 : 0)]);

    const clerk = (cx, cz, shirt, apron) => {
      const c = new THREE.Group();
      c.position.set(cx, 0, cz);
      const bb = new GeometryBatch();
      bb.addBox(0.5, 0.62, 0.32, mat(shirt), { pos: [0, 1.05, 0] });
      bb.addBox(0.54, 0.3, 0.34, mat(apron), { pos: [0, 0.82, 0.02] });
      bb.addBox(0.42, 0.36, 0.3, mat(0x334155), { pos: [0, 0.52, 0] });
      bb.addSphere(0.2, mat(0xffd7b5), { pos: [0, 1.6, 0], segments: 14 });
      bb.addSphere(0.21, mat(0x3b2a20), { pos: [0, 1.68, -0.02], scale: [1, 0.72, 1], segments: 12 });
      bb.addBox(0.09, 0.48, 0.09, mat(shirt), { pos: [-0.31, 1.05, 0.06], rot: [0.5, 0, 0.12] });
      bb.addBox(0.09, 0.48, 0.09, mat(shirt), { pos: [0.31, 1.05, 0.06], rot: [0.5, 0, -0.12] });
      c.add(bb.build({ castShadow: false, receiveShadow: false, name: 'Clerk' }));
      g.add(c);
      this.clerkAnims.push({ g: c, baseY: 0, phase: Math.random() * 6 });
      return c;
    };

    if (def.id === 'shop24') {
      // shelves along both walls with colourful products
      const prodCols = [0xff6b6b, 0xffd23f, 0x38bdf8, 0x53c26b, 0xff8fb3, 0xff9f43, 0xa78bfa];
      for (const sx of [-1, 1]) {
        for (let r = 0; r < 3; r++) {
          const rx = sx * (ROOM_HW - 2.2);
          const rz = -4.5 + r * 4.2;
          bAdd(1.3, 2.2, 3.2, mWhite, [rx, 1.1, rz]);
          for (let lv = 0; lv < 3; lv++) {
            for (let k = 0; k < 5; k++) {
              const colm = mat(prodCols[(r * 3 + lv * 2 + k + (sx > 0 ? 1 : 0)) % prodCols.length]);
              b.addBox(0.5, 0.42, 0.72, colm, { pos: [rx - sx * 0.72, 0.55 + lv * 0.62, rz - 1.2 + k * 0.6] });
            }
          }
          blockers.push({ x0: rx - 1.0, x1: rx + 1.0, z0: rz - 1.9, z1: rz + 1.9 });
        }
      }
      // back wall fridges (emissive cool doors)
      for (let i = 0; i < 4; i++) {
        bAdd(2.4, 2.5, 0.7, mWhite, [-5.4 + i * 3.6, 1.45, -ROOM_HD + 0.8]);
        bAdd(2.0, 2.1, 0.06, mat(0xbfeaff, { emissive: 0x7fd4ff, emissiveIntensity: 0.8, roughness: 0.2 }), [-5.4 + i * 3.6, 1.45, -ROOM_HD + 1.18]);
      }
      blockers.push({ x0: -8.5, x1: 8.5, z0: -ROOM_HD, z1: -ROOM_HD + 1.5 });
      // checkout counter + clerk
      bAdd(7.4, 0.95, 1.1, mAccent, [0, 0.5, -3.2]);
      bAdd(7.6, 0.12, 1.3, mWood, [0, 1.02, -3.2]);
      bAdd(0.7, 0.45, 0.5, mDark, [2.2, 1.3, -3.1]);
      blockers.push({ x0: -4.2, x1: 4.2, z0: -4.2, z1: -2.3 });
      clerk(0.2, -4.7, 0x20b56a, 0xffffff);
      // posters & sign
      bAdd(5.2, 0.9, 0.12, mAccent, [0, 3.2, -ROOM_HD + 0.26]);
    } else if (def.id === 'diner') {
      // checkered floor tiles (visual stripe boxes)
      for (let i = -6; i <= 6; i++) for (let k = -3; k <= 3; k++) {
        if ((i + k) % 2 === 0) b.addBox(2.1, 0.02, 2.1, mat(0xe9d6b4), { pos: [i * 2.1, 0.012, k * 2.5] });
      }
      // counter + stools
      bAdd(11, 1.05, 1.4, mAccent, [0, 0.55, -4.6]);
      bAdd(11.2, 0.12, 1.6, mWhite, [0, 1.12, -4.6]);
      blockers.push({ x0: -5.8, x1: 5.8, z0: -5.8, z1: -3.7 });
      for (let i = 0; i < 5; i++) { b.addCylinder(0.32, 0.32, 0.14, mTrim, { pos: [-4.4 + i * 2.2, 0.82, -3.1], segments: 10 }); b.addCylinder(0.06, 0.08, 0.78, mDark, { pos: [-4.4 + i * 2.2, 0.42, -3.1], segments: 8 }); }
      // tables + benches
      for (const [tx, tz] of [[-8.5, 2.2], [8.5, 2.2], [-8.5, -1.2], [8.5, -1.2]]) {
        b.addCylinder(1.05, 1.05, 0.12, mWhite, { pos: [tx, 0.92, tz], segments: 16 });
        b.addCylinder(0.09, 0.12, 0.86, mDark, { pos: [tx, 0.45, tz], segments: 8 });
        b.addBox(1.5, 0.5, 0.5, mAccent, { pos: [tx - 1.75, 0.42, tz] });
        b.addBox(1.5, 0.5, 0.5, mAccent, { pos: [tx + 1.75, 0.42, tz] });
        blockers.push({ x0: tx - 1.2, x1: tx + 1.2, z0: tz - 1.2, z1: tz + 1.2 });
      }
      // kitchen window + menu boards
      bAdd(8, 1.6, 0.12, mat(0x3a4b5c, { roughness: 0.4 }), [0, 2.3, -ROOM_HD + 0.26]);
      for (let i = 0; i < 3; i++) bAdd(2.4, 0.9, 0.14, i === 1 ? mTrim : mAccent, [-4.2 + i * 4.2, 3.15, -ROOM_HD + 0.34]);
      clerk(0.4, -5.8, 0xfff1d6, 0xf25c3a);
    } else if (def.id === 'boutique') {
      // clothing racks
      for (const sx of [-1, 1]) {
        for (let r = 0; r < 2; r++) {
          const rx = sx * (ROOM_HW - 3.0);
          const rz = -2.4 + r * 5.2;
          b.addCylinder(0.06, 0.06, 3.6, mAccent, { pos: [rx, 2.0, rz], rot: [Math.PI / 2, 0, 0], segments: 8 });
          b.addCylinder(0.05, 0.05, 1.9, mDark, { pos: [rx, 1.02, rz - 1.7], segments: 6 });
          b.addCylinder(0.05, 0.05, 1.9, mDark, { pos: [rx, 1.02, rz + 1.7], segments: 6 });
          const cols = [0xff8fb3, 0x38bdf8, 0xffd166, 0xb05cf2, 0x53c26b, 0xff7a59];
          for (let k = 0; k < 6; k++) b.addRoundedBox(0.16, 0.95, 0.62, 0.06, mat(cols[(k + r + (sx > 0 ? 2 : 0)) % cols.length]), { pos: [rx, 1.42, rz - 1.35 + k * 0.54] });
          blockers.push({ x0: rx - 0.7, x1: rx + 0.7, z0: rz - 2.0, z1: rz + 2.0 });
        }
      }
      // mirror + counter + mannequins
      bAdd(5.0, 2.4, 0.1, mat(0xd8f1ff, { roughness: 0.05, metalness: 0.9 }), [0, 1.7, -ROOM_HD + 0.28]);
      bAdd(5.4, 2.7, 0.08, mTrim, [0, 1.7, -ROOM_HD + 0.22]);
      bAdd(5.2, 0.95, 1.1, mAccent, [0, 0.5, -3.4]);
      blockers.push({ x0: -3.0, x1: 3.0, z0: -4.4, z1: -2.5 });
      for (const [mx, mz, c] of [[-7, 4.5, 0xff6ad5], [7, 4.5, 0x38bdf8]]) {
        b.addCylinder(0.55, 0.5, 0.12, mWhite, { pos: [mx, 0.06, mz], segments: 14 });
        b.addRoundedBox(0.5, 1.0, 0.3, 0.12, mat(c), { pos: [mx, 1.15, mz] });
        b.addSphere(0.2, mWhite, { pos: [mx, 1.85, mz], segments: 12 });
      }
      clerk(0.4, -4.6, 0xb05cf2, 0xff8fb3);
    } else if (def.id === 'arcade') {
      // neon floor strips & rows of arcade cabinets with glowing screens
      bAdd(ROOM_HW * 2 - 2, 0.02, 0.3, mat(0xff5ad1, { emissive: 0xff3fc0, emissiveIntensity: 1.2 }), [0, 0.02, 0]);
      const scrCols = [0x5ce1ff, 0xff5ad1, 0xffd166, 0x7dffb2, 0xb28cff];
      let ci = 0;
      for (const rowZ of [-6.6, -1.2, 4.2]) {
        for (let k = 0; k < 5; k++) {
          if (rowZ === 4.2 && k === 2) continue; // aisle gap
          const cx = -9 + k * 4.5 + (rowZ === -1.2 ? 2.0 : 0);
          if (Math.abs(cx) > ROOM_HW - 2.2) continue;
          bAdd(1.5, 2.3, 1.0, mDark, [cx, 1.15, rowZ]);
          bAdd(1.3, 1.0, 0.08, mat(scrCols[ci % scrCols.length], { emissive: scrCols[ci % scrCols.length], emissiveIntensity: 1.5, roughness: 0.3 }), [cx, 1.55, rowZ + 0.54]);
          bAdd(1.3, 0.16, 0.5, mAccent, [cx, 0.98, rowZ + 0.76]);
          bAdd(1.3, 0.16, 0.08, mat(scrCols[(ci + 2) % scrCols.length], { emissive: scrCols[(ci + 2) % scrCols.length], emissiveIntensity: 1.3 }), [cx, 2.42, rowZ + 0.42]);
          blockers.push({ x0: cx - 0.95, x1: cx + 0.95, z0: rowZ - 0.8, z1: rowZ + 0.95 });
          ci++;
        }
      }
      // prize counter
      bAdd(7, 0.95, 1.1, mAccent, [0, 0.5, -8.0]);
      blockers.push({ x0: -4, x1: 4, z0: -ROOM_HD, z1: -7.1 });
      clerk(0.4, -8.8, 0x7b5cff, 0xff5ad1);
      // ceiling stars
      for (let i = 0; i < 7; i++) b.addSphere(0.16, mat(scrCols[i % scrCols.length], { emissive: scrCols[i % scrCols.length], emissiveIntensity: 2.0 }), { pos: [-10 + i * 3.3, 3.3, (i % 2 ? 1 : -1) * 2], segments: 8 });
    } else if (def.id === 'parking') {
      // B1 parking garage: bays, boxy parked cars, hazard-striped pillars, pipes & exit sign
      for (let i = 0; i <= 4; i++) bAdd(0.12, 0.02, 5.8, mTrim, [-10 + i * 5.0, 0.02, -5.6]);
      const carCols = [0x2f8fb8, 0xd94a30, 0xe8b93c];
      for (let i = 0; i < 4; i++) {
        const cx = -10 + i * 5.0 + 2.5;
        if (i === 3) continue;
        bAdd(2.0, 0.62, 4.2, mat(carCols[i % 3], { roughness: 0.4, metalness: 0.3 }), [cx, 0.56, -5.4]);
        bAdd(1.72, 0.5, 2.0, mat(0x22364e, { roughness: 0.2, metalness: 0.4 }), [cx, 1.1, -4.9]);
        bAdd(1.6, 0.12, 0.1, mat(0xfff3c4, { emissive: 0xffe08a, emissiveIntensity: 1.4 }), [cx, 0.62, -3.26]);
        for (const wx of [-0.95, 0.95]) for (const wz of [-1.25, 1.25]) b.addCylinder(0.36, 0.36, 0.26, mDark, { pos: [cx + wx, 0.36, -5.4 + wz], rot: [0, 0, Math.PI / 2], segments: 10 });
        blockers.push({ x0: cx - 1.25, x1: cx + 1.25, z0: -7.7, z1: -3.0 });
      }
      for (const [px, pz] of [[-12.6, -1.2], [12.6, -1.2], [-12.6, 5.6], [12.6, 5.6], [0, 1.4]]) {
        bAdd(0.75, W, 0.75, mat(0xb7bec8), [px, W / 2, pz]);
        bAdd(0.82, 0.9, 0.82, mTrim, [px, 0.48, pz]);
        blockers.push({ x0: px - 0.55, x1: px + 0.55, z0: pz - 0.5, z1: pz + 0.5 });
      }
      for (const pz of [-6.5, -2.5]) bAdd(ROOM_HW * 2 - 2, 0.16, 0.2, mat(0xd94a30, { roughness: 0.5 }), [0, W - 0.35, pz]);
      bAdd(5.4, 0.42, 0.12, mat(0x1f9e5c, { emissive: 0x1f9e5c, emissiveIntensity: 1.1 }), [0, 3.0, -ROOM_HD + 0.36]);
      bAdd(2.2, 0.04, 5.2, mat(0xffd23f, { roughness: 0.6 }), [0, 0.035, 5.4]);
      for (const lx of [-7, 0, 7]) bAdd(3.4, 0.09, 0.55, mat(0xeaf2ff, { emissive: 0xdceaff, emissiveIntensity: 1.3 }), [lx, W - 0.07, 0]);
    } else {
      // garage: concrete floor with parking bays / pillars / workbench / car on lift
      for (let i = 0; i < 6; i++) bAdd(0.16, 0.02, 7, mTrim, [-10.5 + i * 4.2, 0.02, 2.6]);
      for (const px of [-11, 0, 11]) for (const pz of [-2.5, 5.5]) {
        b.addCylinder(0.5, 0.55, 3.7, mat(0xaab2bc), { pos: [px, 1.85, pz], segments: 12 });
        blockers.push({ x0: px - 0.7, x1: px + 0.7, z0: pz - 0.7, z1: pz + 0.7 });
      }
      // parked car silhouette on a lift (simple blocky car)
      bAdd(4.2, 0.35, 2.2, mDark, [3.6, 0.25, 1.8]);
      bAdd(4.0, 0.7, 2.0, mat(0x2f8fb8, { roughness: 0.35, metalness: 0.3 }), [3.6, 0.95, 1.8]);
      bAdd(2.1, 0.6, 1.8, mat(0x263e5a, { roughness: 0.2, metalness: 0.4 }), [3.3, 1.55, 1.8]);
      bAdd(0.3, 1.1, 0.3, mTrim, [-1.9, 1.1, 1.8]);
      bAdd(0.3, 1.1, 0.3, mTrim, [9.1, 1.1, 1.8]);
      for (const [wx, wz] of [[2.3, 1.0], [2.3, 2.6], [4.9, 1.0], [4.9, 2.6]]) b.addCylinder(0.42, 0.42, 0.3, mDark, { pos: [wx, 0.68, wz], rot: [Math.PI / 2, 0, 0], segments: 12 });
      blockers.push({ x0: 1.0, x1: 6.2, z0: 0.0, z1: 3.6 });
      // workbench + tool wall + tires
      bAdd(7.4, 0.95, 1.1, mat(0x6b7480), [-7.4, 0.5, -8.2]);
      bAdd(7.6, 0.12, 1.3, mWood, [-7.4, 1.02, -8.2]);
      blockers.push({ x0: -11.3, x1: -3.5, z0: -ROOM_HD, z1: -7.4 });
      for (let i = 0; i < 5; i++) bAdd(0.5, 0.7, 0.1, i % 2 ? mAccent : mTrim, [-10.4 + i * 1.5, 2.3, -ROOM_HD + 0.3]);
      for (const [tx, ty, tz] of [[8.5, 0.52, -7.8], [10.1, 0.52, -7.8], [9.3, 1.36, -7.8], [12.6, 0.52, -7.8]]) b.addCylinder(0.52, 0.52, 0.34, mDark, { pos: [tx, ty, tz], rot: [Math.PI / 2, 0, 0], segments: 14 });
      for (const lx of [-7, 0, 7]) bAdd(3.4, 0.09, 0.55, mat(0xeaf2ff, { emissive: 0xdceaff, emissiveIntensity: 1.5 }), [lx, W - 0.07, 0]);
      bAdd(6.2, 0.9, 0.12, mAccent, [0, 3.05, -ROOM_HD + 0.28]);
    }

    // exit door visual on the front wall
    bAdd(2.6, 2.9, 0.16, mat(0x1f2a3a, { roughness: 0.5 }), [0, 1.5, ROOM_HD - 0.08]);
    bAdd(3.0, 0.2, 0.2, mat(0x58d7ff, { emissive: 0x2aa8d8, emissiveIntensity: 1.0 }), [0, 3.05, ROOM_HD - 0.12]);
    // glowing service pads on the floor
    for (const p of def.pads) {
      const pm = new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).multiplyScalar(1.15), transparent: true, opacity: 0.72, toneMapped: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 1.05, 26), pm);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, 0.045, p.z);
      g.add(ring);
      p._mat = pm;
      p._ring = ring;
    }

    const mesh = b.build({ castShadow: false, receiveShadow: false, name: `${def.id}Room` });
    g.add(mesh);
    // floating label sign above pads (plane sprites)
    for (const p of def.pads) {
      const tex = makeRoundedSignTexture({ text: p.label, bg: '#142235', fg: '#ffffff', border: '#' + new THREE.Color(p.color).getHexString(), w: 512, h: 96 });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.86), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, toneMapped: false, color: new THREE.Color(1.25, 1.25, 1.25), side: THREE.DoubleSide }));
      sign.position.set(p.x, 2.25, p.z - 0.35);
      sign.rotation.x = -0.12;
      g.add(sign);
    }

    this.rooms.set(def.id, g);
    this.blockers.set(def.id, blockers);
    this.roomsGroup.add(g);
  }

  /** CityLifeManager: mark shops that are closed at the current hour (dim their door markers). */
  setClosed(set) {
    this.closedIds = set || new Set();
  }

  /** Street door near (x,z) within radius, or null. */
  doorNear(x, z, r = 2.6) {
    for (const m of this.doorMarkers) {
      const d = m.def.door;
      if (Math.hypot(x - d.x, z - d.z) < r) return m.def;
    }
    return null;
  }

  /** Enter an interior: shows the room and returns where the pelican appears. */
  enter(id) {
    const def = INTERIOR_BY_ID[id];
    if (!def) return null;
    this.activeId = id;
    this.roomsGroup.visible = true;
    for (const [rid, g] of this.rooms) g.visible = rid === id;
    const { x: ox, z: oz } = this.originOf(def);
    // move the two shared interior lights into this room
    const th = def.theme || {};
    const [l1, l2] = this.roomLights || [];
    if (l1) {
      l1.color.set(th.accent === 0x7b5cff ? 0x9b7bff : 0xffe2b0);
      l1.intensity = 7.5; l1.distance = 28; l1.decay = 1.5;
      l1.position.set(ox, INTERIOR_Y + 3.2, oz);
    }
    if (l2) {
      l2.color.set(0xffffff);
      l2.intensity = 3.6; l2.distance = 24; l2.decay = 1.6;
      l2.position.set(ox, INTERIOR_Y + 3.1, oz + 5);
    }
    return { x: ox, z: oz + 3.2, yaw: Math.PI, y: INTERIOR_Y };
  }

  leave() {
    this.activeId = null;
    this.roomsGroup.visible = false;
    for (const l of this.roomLights || []) { l.intensity = 0; l.position.set(0, -200, 0); }
  }

  /** Camera bounds of the active room (keeps the chase camera inside the walls). */
  camBounds() {
    if (!this.activeId) return null;
    const def = INTERIOR_BY_ID[this.activeId];
    const { x: ox, z: oz } = this.originOf(def);
    return { minX: ox - ROOM_HW + 0.9, maxX: ox + ROOM_HW - 0.9, minZ: oz - ROOM_HD + 0.9, maxZ: oz + ROOM_HD - 0.9, ceil: INTERIOR_Y + W_CEIL - 0.35 };
  }

  /** Which room contains world (x,z) (for safe teleports), or null. */
  roomAt(x, z) {
    for (const def of INTERIOR_LIST) {
      const { x: ox, z: oz } = this.originOf(def);
      if (Math.abs(x - ox) < ROOM_HW + 1 && Math.abs(z - oz) < ROOM_HD + 1) return def.id;
    }
    return null;
  }

  /** Collision inside the active room (local bounds + furniture footprints). */
  canWalk(x, z, radius = 0.36) {
    if (!this.activeId) return false;
    const def = INTERIOR_BY_ID[this.activeId];
    const { x: ox, z: oz } = this.originOf(def);
    const lx = x - ox, lz = z - oz;
    if (Math.abs(lx) > ROOM_HW - 0.5 - radius || Math.abs(lz) > ROOM_HD - 0.5 - radius) return false;
    const bl = this.blockers.get(this.activeId) || [];
    for (const r of bl) {
      if (lx > r.x0 - radius && lx < r.x1 + radius && lz > r.z0 - radius && lz < r.z1 + radius) return false;
    }
    return true;
  }

  /** Closest usable pad in the active room, with distance in local space. */
  nearestPad(x, z, range = 1.7) {
    if (!this.activeId) return null;
    const def = INTERIOR_BY_ID[this.activeId];
    const { x: ox, z: oz } = this.originOf(def);
    const lx = x - ox, lz = z - oz;
    let best = null, bd = range;
    for (const p of def.pads) {
      const d = Math.hypot(p.x - lx, p.z - lz);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) return { ...best, def, lx, lz };
    // the exit doorway itself also works without standing exactly on the pad
    return null;
  }

  update(dt, elapsed, night = 0) {
    this.time += dt;
    for (const m of this.doorMarkers) {
      m.pad.scale.setScalar(1 + Math.sin(elapsed * 3 + m.def.idx) * 0.08);
      const closed = this.closedIds && this.closedIds.has(m.def.id);
      m.padMat.opacity = (0.55 + 0.3 * Math.sin(elapsed * 3 + m.def.idx) * 0.5 + night * 0.15) * (closed ? 0.3 : 1);
      if (m.signMat !== undefined) {
        const sm = m.sign.material;
        const k = closed ? 0.5 : 1.3;
        if (m._signK !== k) { m._signK = k; sm.color.setScalar(k); }
      }
    }
    for (const c of this.clerkAnims) {
      c.g.position.y = Math.sin(elapsed * 2.2 + c.phase) * 0.015;
      c.g.rotation.y = Math.sin(elapsed * 0.7 + c.phase) * 0.16;
    }
    if (this.activeId) {
      const def = INTERIOR_BY_ID[this.activeId];
      for (const p of def.pads) {
        if (p._ring) p._ring.scale.setScalar(1 + Math.sin(elapsed * 3.2 + p.x) * 0.07);
      }
    }
  }
}
