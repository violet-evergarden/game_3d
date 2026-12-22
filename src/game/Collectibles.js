import * as THREE from 'three';
import { GeometryBatch } from '../utils/three.js';
import { groundHeightAt } from './walkArea.js';
import { getParkedBikeGeometry } from '../entities/ParkedBike.js';
import { makeCarMesh, CAR_LABELS } from '../entities/DriveCar.js';
import { BIKE_TYPES } from './BikeTypes.js';

/**
 * Pelican City Ride 4.0 — city-wide collectibles.
 *
 *  - 8 hidden treasure chests (press F to open: coins + XP)
 *  - 10 city souvenirs hidden around landmarks (walk through to collect)
 *  - 3 special vehicles (golden bike, golden sports car, classic sedan) that
 *    unlock as owned garage / bike-shop rides when found (press F to collect)
 *  - fish collection lives in the economy stats (small / golden / rare fish king)
 *
 * Everything is wired into the live game loop: prompts, world props, radar
 * markers, persistence (save v4), XP, coins and achievements.
 */
export const FISH_BOOK = [
  { id: 'small', name: '银鳞小鱼', desc: '城市街道上最常见的小鱼', color: 0x38bdf8, icon: 'fish' },
  { id: 'golden', name: '金鱼', desc: '闪闪发光的稀有金鱼', color: 0xfbbf24, icon: 'fish' },
  { id: 'special', name: '稀有鱼王', desc: '传说中的城市鱼王，极其罕见', color: 0xf472b6, icon: 'trophy' },
];

export const CHEST_DEFS = [
  { id: 'chest_park', name: '公园角落的宝箱', hint: '中央公园西南角', x: 12.6, z: 21.6, coins: 60, xp: 30 },
  { id: 'chest_carpark', name: '停车场角落的宝箱', hint: '公共停车场西北角', x: -24.6, z: 25.2, coins: 65, xp: 30 },
  { id: 'chest_arcade', name: '电玩城后巷的宝箱', hint: '星光电玩城侧面的小巷', x: -91.5, z: -70.5, coins: 80, xp: 40 },
  { id: 'chest_quay', name: '海港码头的宝箱', hint: '海港码头入口附近', x: 283.5, z: 28.5, coins: 85, xp: 40 },
  { id: 'chest_pier', name: '栈桥尽头的宝箱', hint: '木栈码头的最深处', x: 331, z: 23.8, coins: 110, xp: 55 },
  { id: 'chest_beach', name: '沙滩上的宝箱', hint: '阳光沙滩南部椰树影里', x: 292.5, z: 178, coins: 90, xp: 45 },
  { id: 'chest_tunnel', name: '隧道口的宝箱', hint: '穿山隧道南出口外', x: 281.5, z: 222, coins: 95, xp: 45 },
  { id: 'chest_lighthouse', name: '灯塔下的宝箱', hint: '海角灯塔脚下', x: 288.5, z: -89, coins: 120, xp: 60 },
];

export const SOUVENIR_DEFS = [
  { id: 'souv_badge', name: '鹈鹕徽章', hint: '中央公园喷泉旁', x: 17, z: 22.6, coins: 35, xp: 25, color: 0x38bdf8, shape: 'badge' },
  { id: 'souv_lighthouse', name: '灯塔模型', hint: '海角灯塔下', x: 286.5, z: -91.5, coins: 45, xp: 30, color: 0xffe066, shape: 'tower' },
  { id: 'souv_anchor', name: '船锚挂件', hint: '木栈码头尽头', x: 326, z: 19.5, coins: 45, xp: 30, color: 0x94a3b8, shape: 'ring' },
  { id: 'souv_fishbox', name: '鱼干礼盒', hint: '鲜果便利店门口', x: 21.5, z: -6.5, coins: 30, xp: 20, color: 0xfb923c, shape: 'box' },
  { id: 'souv_token', name: '街机代币', hint: '星光电玩城门口', x: -88, z: -72.5, coins: 35, xp: 25, color: 0xc084fc, shape: 'coin' },
  { id: 'souv_ball', name: '签名棒球', hint: '西区街头球场', x: -85, z: 17, coins: 35, xp: 25, color: 0xffffff, shape: 'ball' },
  { id: 'souv_shell', name: '海螺摆件', hint: '阳光沙滩中部', x: 290, z: 145, coins: 40, xp: 25, color: 0xf9a8d4, shape: 'shell' },
  { id: 'souv_container', name: '集装箱模型', hint: '海港仓储区', x: 236, z: -74, coins: 45, xp: 30, color: 0x2f9d6b, shape: 'crate' },
  { id: 'souv_ticket', name: '电影票根', hint: '星光影院门口', x: 46, z: 38.4, coins: 35, xp: 25, color: 0x5ce1ff, shape: 'ticket' },
  { id: 'souv_stele', name: '金鱼雕像', hint: '立体停车楼南侧', x: 256, z: 44.5, coins: 50, xp: 35, color: 0xffc53d, shape: 'fish' },
];

export const SPECIAL_VEHICLE_DEFS = [
  {
    id: 'golden_bike', kind: 'bike', name: '黄金自行车', hint: '海角灯塔旁的岩石边', x: 286.5, z: -93, yaw: -Math.PI / 2,
    desc: '传说中的纯金座驾，全属性顶尖！', coins: 100, xp: 80, bike: 'golden',
  },
  {
    id: 'golden_sport', kind: 'car', carType: 'gold_sport', name: '黄金跑车', hint: '海港码头入口旁', x: 289.5, z: 34, yaw: 0,
    desc: '24K 金漆限定的超级跑车，已收入你的车库！', coins: 120, xp: 90,
  },
  {
    id: 'classic_sedan', kind: 'car', carType: 'classic_sedan', name: '经典老爷车', hint: '西区大道停车带', x: -51, z: 38.18, yaw: Math.PI / 2,
    desc: '复古酒红老爷车，城市收藏家的梦想！', coins: 120, xp: 90,
  },
];

const _c = new THREE.Color();

function makeSparkTex() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  grd.addColorStop(0, 'rgba(255,255,255,0.95)');
  grd.addColorStop(0.35, 'rgba(255,240,190,0.5)');
  grd.addColorStop(1, 'rgba(255,220,140,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const GOLD_MAT = new THREE.MeshStandardMaterial({ color: 0xffc93c, roughness: 0.22, metalness: 0.85, emissive: 0x8a4a00, emissiveIntensity: 0.35 });
const WOOD_MAT = new THREE.MeshStandardMaterial({ color: 0x9a5a2c, roughness: 0.75 });
const WOOD_DARK = new THREE.MeshStandardMaterial({ color: 0x5e3417, roughness: 0.8 });
const GLOW_RING_MAT = new THREE.MeshBasicMaterial({ color: 0xffd447, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const BEAM_MAT = new THREE.MeshBasicMaterial({ color: 0xffd447, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false });

export class CollectibleManager {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    this.group.name = 'Collectibles';
    game.sm.scene.add(this.group);
    this.chests = [];
    this.souvenirs = [];
    this.specials = [];
    this.log = [];
    this._sparkTex = makeSparkTex();
    this._sparkMat = new THREE.PointsMaterial({ map: this._sparkTex, size: 0.9, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: 0xffe9a8 });
    this._build();
  }

  get data() { return this.game.economy.data; }
  get collection() { return this.data.collection; }

  /* ------------------------------- building ------------------------------ */

  _build() {
    // ---- treasure chests ----
    for (const def of CHEST_DEFS) {
      const g = new THREE.Group();
      const gy = groundHeightAt(def.x, def.z, 0);
      g.position.set(def.x, gy, def.z);
      g.rotation.y = (def.x * 1.3 + def.z * 0.7) % (Math.PI * 2);
      const b = new GeometryBatch();
      b.addRoundedBox(0.78, 0.46, 0.56, 0.07, WOOD_MAT, { pos: [0, 0.23, 0] });
      b.addBox(0.82, 0.08, 0.6, GOLD_MAT, { pos: [0, 0.14, 0] });
      b.addBox(0.82, 0.07, 0.6, GOLD_MAT, { pos: [0, 0.4, 0] });
      b.addBox(0.13, 0.14, 0.1, GOLD_MAT, { pos: [0, 0.36, 0.3] });
      g.add(b.build({ castShadow: true, receiveShadow: true, name: 'ChestBody' }));
      // hinged lid
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.46, -0.28);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.78, 14, 1, false, 0, Math.PI), WOOD_DARK);
      lid.rotation.z = Math.PI / 2;
      lid.position.set(0, 0, 0.28);
      lid.castShadow = false; // 4.14: tiny hinged lid — skip a shadow draw per chest
      const lidBand = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.06), GOLD_MAT);
      lidBand.position.set(0, 0.2, 0.28);
      lidPivot.add(lid, lidBand);
      g.add(lidPivot);
      // glow ring + sparkle
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.82, 24), GLOW_RING_MAT);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      g.add(ring);
      g.visible = !this.collection.chests[def.id];
      this.group.add(g);
      this.chests.push({ def, group: g, lidPivot, ring, openT: 0, opened: Boolean(this.collection.chests[def.id]) });
    }

    // ---- city souvenirs (floating glowing trinkets) ----
    for (const def of SOUVENIR_DEFS) {
      const g = new THREE.Group();
      const gy = groundHeightAt(def.x, def.z, 0);
      g.position.set(def.x, gy + 1.05, def.z);
      const mat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.3, metalness: 0.45, emissive: def.color, emissiveIntensity: 0.45 });
      let mesh;
      switch (def.shape) {
        case 'badge': mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 18), mat); mesh.rotation.x = Math.PI / 2; break;
        case 'tower': mesh = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.62, 6), mat); break;
        case 'ring': mesh = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 8, 18), mat); break;
        case 'box': mesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.3), mat); break;
        case 'coin': mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 14), mat); mesh.rotation.x = Math.PI / 2; break;
        case 'ball': mesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), mat); break;
        case 'shell': mesh = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.42, 7), mat); mesh.rotation.x = Math.PI; break;
        case 'crate': mesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.3), mat); break;
        case 'ticket': mesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.26), mat); mesh.rotation.x = 0.3; break;
        default: mesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9), mat); mesh.scale.set(1.5, 0.85, 0.7); mesh.position.x = -0.08;
      }
      mesh.castShadow = false; // 4.14: floating souvenirs rely on their glow halo instead of casting shadows
      g.add(mesh);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 20), new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.98;
      g.add(ring);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._sparkTex, color: def.color, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      halo.scale.setScalar(1.5);
      g.add(halo);
      g.visible = !this.collection.souvenirs[def.id];
      this.group.add(g);
      this.souvenirs.push({ def, group: g, mesh, halo, ring });
    }

    // ---- special vehicles ----
    for (const def of SPECIAL_VEHICLE_DEFS) {
      const g = new THREE.Group();
      const gy = groundHeightAt(def.x, def.z, 0);
      g.position.set(def.x, gy, def.z);
      g.rotation.y = def.yaw;
      let size = 1.6;
      if (def.kind === 'bike') {
        const bike = new THREE.Mesh(getParkedBikeGeometry('gold'), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.75, emissive: 0x7a4a00, emissiveIntensity: 0.25 }));
        bike.scale.setScalar(1 / 1.15);
        bike.castShadow = true;
        g.add(bike);
      } else {
        const { group: carGroup } = makeCarMesh(def.carType, 0);
        g.add(carGroup);
        size = 3.2;
      }
      const ring = new THREE.Mesh(new THREE.RingGeometry(size * 0.85, size * 1.12, 28), GLOW_RING_MAT.clone());
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      g.add(ring);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.75, 7, 12, 1, true), BEAM_MAT.clone());
      beam.position.y = 3.6;
      g.add(beam);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._sparkTex, color: 0xffd447, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      halo.position.y = 2.2; halo.scale.setScalar(2.2);
      g.add(halo);
      g.visible = !this.collection.specialVehicles[def.id];
      this.group.add(g);
      this.specials.push({ def, group: g, ring, beam, halo });
    }

    // ---- sparkle particle pool (cheap single Points) ----
    this.sparkCount = 36;
    const sp = new Float32Array(this.sparkCount * 3);
    for (let i = 0; i < this.sparkCount; i++) sp[i * 3 + 1] = -100;
    const geoS = new THREE.BufferGeometry();
    geoS.setAttribute('position', new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage));
    this.sparks = new THREE.Points(geoS, this._sparkMat);
    this.sparks.frustumCulled = false;
    this.sparks.name = 'CollectibleSparks';
    this._sparkState = Array.from({ length: this.sparkCount }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vy: 0 }));
    this.group.add(this.sparks);
    this._sparkCursor = 0;
  }

  /** Re-sync visibility with saved collection state (restart / import / migrate). */
  sync() {
    for (const c of this.chests) { c.opened = Boolean(this.collection.chests[c.def.id]); c.group.visible = !c.opened; c.openT = 0; c.lidPivot.rotation.x = 0; }
    for (const s of this.souvenirs) s.group.visible = !this.collection.souvenirs[s.def.id];
    for (const s of this.specials) s.group.visible = !this.collection.specialVehicles[s.def.id];
  }

  /* ------------------------------- prompts ------------------------------- */

  findPrompt(px, pz, maxDist = 2.6) {
    let best = null;
    const consider = (label, icon, dist, kind, target) => {
      if (dist <= maxDist && (!best || dist < best.dist)) best = { kind: 'collectible', label, icon, dist, target, owner: 'collectibles' };
    };
    for (const c of this.chests) {
      if (c.opened) continue;
      consider('打开宝箱', 'trophy', Math.hypot(px - c.def.x, pz - c.def.z) - 0.5, 'chest', c);
    }
    for (const s of this.specials) {
      if (this.collection.specialVehicles[s.def.id]) continue;
      const label = s.def.kind === 'bike' ? '解锁黄金单车' : '收藏座驾';
      consider(label, s.def.kind === 'bike' ? 'bike' : 'car', Math.hypot(px - s.def.x, pz - s.def.z) - 1.1, 'special', s);
    }
    return best;
  }

  use(target) {
    if (!target) return false;
    if (target.def && target.def.kind) return this._collectSpecial(target);
    if (target.lidPivot) return this._openChest(target);
    return false;
  }

  _spawnSparkle(x, y, z, n = 8) {
    for (let k = 0; k < n; k++) {
      const s = this._sparkState[this._sparkCursor];
      this._sparkCursor = (this._sparkCursor + 1) % this.sparkCount;
      s.life = s.max = 0.5 + Math.random() * 0.5;
      s.x = x + (Math.random() - 0.5) * 0.6;
      s.y = y + Math.random() * 0.4;
      s.z = z + (Math.random() - 0.5) * 0.6;
      s.vy = 1.2 + Math.random() * 1.6;
    }
  }

  _openChest(c) {
    const g = this.game;
    const def = c.def;
    if (c.opened) return false;
    c.opened = true;
    c.openT = 0.001;
    this.collection.chests[def.id] = true;
    this.data.stats.chests = (this.data.stats.chests || 0) + 1;
    this.data.stats.earned = (this.data.stats.earned || 0) + def.coins;
    this.data.records.totalEarned = (this.data.records.totalEarned || 0) + def.coins;
    g.economy.addCoins(def.coins);
    g.economy.save();
    g.addXp(def.xp, 'chest');
    g.audio.sfxCash?.();
    g.effects.celebrate(new THREE.Vector3(def.x, 1.1, def.z));
    this._spawnSparkle(def.x, 0.9, def.z, 12);
    g.hud.toast({ title: `打开宝箱：${def.name}`, sub: `+¥${def.coins} · +${def.xp} EXP`, icon: 'trophy', variant: 'golden', duration: 2400 });
    g.achievements?.notify('chest', 1);
    this.log.push({ kind: 'chest', id: def.id, t: +g.elapsed.toFixed(1) });
    return true;
  }

  _collectSouvenir(s) {
    const g = this.game;
    const def = s.def;
    if (this.collection.souvenirs[def.id]) return false;
    this.collection.souvenirs[def.id] = true;
    this.data.stats.souvenirs = (this.data.stats.souvenirs || 0) + 1;
    this.data.stats.earned = (this.data.stats.earned || 0) + def.coins;
    this.data.records.totalEarned = (this.data.records.totalEarned || 0) + def.coins;
    g.economy.addCoins(def.coins);
    g.economy.save();
    g.addXp(def.xp, 'souvenir');
    s.group.visible = false;
    g.audio.sfxSecret?.() || g.audio.sfxCoin?.();
    g.effects.coinBurst(new THREE.Vector3(def.x, 1.2, def.z));
    this._spawnSparkle(def.x, 1.2, def.z, 8);
    const n = this.data.stats.souvenirs;
    g.hud.toast({ title: `收集到纪念品：${def.name}`, sub: `图鉴 ${n}/${SOUVENIR_DEFS.length} · +¥${def.coins} · +${def.xp} EXP`, icon: 'trophy', variant: 'combo', duration: 2400 });
    g.achievements?.notify('souvenir', 1);
    this.log.push({ kind: 'souvenir', id: def.id, t: +g.elapsed.toFixed(1) });
    return true;
  }

  _collectSpecial(s) {
    const g = this.game;
    const def = s.def;
    if (this.collection.specialVehicles[def.id]) return false;
    this.collection.specialVehicles[def.id] = true;
    let sub = `+¥${def.coins} · +${def.xp} EXP`;
    if (def.kind === 'bike') {
      g.economy.grantBike(def.bike);
      sub = `黄金自行车已加入单车行！${sub}`;
    } else {
      g.economy.grantVehicle(def.carType);
      sub = `${CAR_LABELS[def.carType] || def.name}已收入车库！${sub}`;
    }
    this.data.stats.earned = (this.data.stats.earned || 0) + def.coins;
    g.economy.addCoins(def.coins);
    g.economy.save();
    g.addXp(def.xp, 'special');
    s.group.visible = false;
    g.audio.sfxMissionComplete?.();
    g.lastHappyT = g.elapsed;
    g.effects.celebrate(new THREE.Vector3(def.x, 1.2, def.z));
    this._spawnSparkle(def.x, 1.5, def.z, 14);
    g.hud.toast({ title: `发现特殊载具：${def.name}！`, sub, icon: 'trophy', variant: 'golden', duration: 3200 });
    g.achievements?.notify('specialVehicle', 1);
    this.log.push({ kind: 'special', id: def.id, t: +g.elapsed.toFixed(1) });
    return true;
  }

  /* -------------------------------- update ------------------------------- */

  update(dt, elapsed, player) {
    const t = elapsed;
    // chests: gentle glow pulse + open-lid animation
    for (const c of this.chests) {
      if (c.openT > 0) {
        if (!c.group.visible) continue;
        c.openT += dt;
        const e = Math.min(1, c.openT * 2.4);
        c.lidPivot.rotation.x = -1.9 * (1 - (1 - e) * (1 - e));
        if (c.openT > 2.2) c.group.visible = false;
        continue;
      }
      if (!c.group.visible) continue;
      const near = player ? Math.hypot(player.x - c.def.x, player.z - c.def.z) < 26 : false;
      c.ring.visible = near;
      if (near) c.ring.scale.setScalar(1 + Math.sin(t * 3 + c.def.x) * 0.08);
    }
    // souvenirs: bob + spin + auto-pickup
    for (const s of this.souvenirs) {
      if (!s.group.visible) continue;
      const dx = s.def.x - (player?.x ?? 1e9), dz = s.def.z - (player?.z ?? 1e9);
      const d2 = dx * dx + dz * dz;
      if (d2 > 90 * 90) continue;
      s.mesh.rotation.y += dt * 1.8;
      s.group.position.y = groundHeightAt(s.def.x, s.def.z, 0) + 1.05 + Math.sin(t * 2.4 + s.def.x) * 0.14;
      s.halo.material.opacity = 0.55 + 0.25 * Math.sin(t * 4 + s.def.z);
      if (player && !player.inside && !this.game.dying && d2 < 1.7 * 1.7) this._collectSouvenir(s);
    }
    // special vehicles: pulse glow
    for (const s of this.specials) {
      if (!s.group.visible) continue;
      if (player && Math.hypot(player.x - s.def.x, player.z - s.def.z) > 80) continue;
      const p = 0.5 + 0.5 * Math.sin(t * 2.8 + s.def.x);
      s.ring.material.opacity = 0.3 + p * 0.45;
      s.beam.material.opacity = 0.1 + p * 0.12;
      s.halo.material.opacity = 0.6 + p * 0.35;
    }
    // sparkles
    const arr = this.sparks.geometry.attributes.position.array;
    let alive = false;
    for (let i = 0; i < this.sparkCount; i++) {
      const s = this._sparkState[i];
      if (s.life <= 0) { if (arr[i * 3 + 1] !== -100) { arr[i * 3 + 1] = -100; alive = true; } continue; }
      s.life -= dt;
      s.y += s.vy * dt;
      s.vy *= Math.exp(-1.2 * dt);
      arr[i * 3] = s.x; arr[i * 3 + 1] = s.y; arr[i * 3 + 2] = s.z;
      alive = true;
    }
    if (alive) this.sparks.geometry.attributes.position.needsUpdate = true;
  }

  /** Radar marker data for nearby uncollected items. */
  radarInfo(player, range = 70) {
    const out = [];
    for (const c of this.chests) {
      if (c.opened) continue;
      if (Math.hypot(c.def.x - player.x, c.def.z - player.z) <= range) out.push({ x: c.def.x, z: c.def.z, type: 'chest' });
    }
    for (const s of this.souvenirs) {
      if (this.collection.souvenirs[s.def.id]) continue;
      if (Math.hypot(s.def.x - player.x, s.def.z - player.z) <= range) out.push({ x: s.def.x, z: s.def.z, type: 'souvenir' });
    }
    for (const s of this.specials) {
      if (this.collection.specialVehicles[s.def.id]) continue;
      if (Math.hypot(s.def.x - player.x, s.def.z - player.z) <= range) out.push({ x: s.def.x, z: s.def.z, type: 'special' });
    }
    return out;
  }

  /** Collection progress snapshot for the collection book UI. */
  progress(economy) {
    const eco = economy || this.game.economy;
    const col = eco.data.collection;
    const st = eco.data.stats;
    const count = (o) => Object.values(o || {}).filter(Boolean).length;
    return {
      fish: { small: st.fish || 0, golden: st.goldenFish || 0, special: st.specialFish || 0 },
      chests: { got: count(col.chests), total: CHEST_DEFS.length },
      souvenirs: { got: count(col.souvenirs), total: SOUVENIR_DEFS.length },
      specials: { got: count(col.specialVehicles), total: SPECIAL_VEHICLE_DEFS.length },
      bikes: { got: (eco.data.bikes?.owned || []).length, total: Object.keys(BIKE_TYPES).length },
    };
  }
}
