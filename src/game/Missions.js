import * as THREE from 'three';
import { RING_MID } from './cityLayout.js';
import { HARBOR_POIS } from './outerZones.js';
import { clamp } from '../utils/math.js';

export const MISSION_CATEGORIES = {
  main: { label: '主线', color: '#ffd166' },
  side: { label: '支线', color: '#4ea8f5' },
  race: { label: '竞速', color: '#ff6b6b' },
  delivery: { label: '配送', color: '#53c26b' },
  challenge: { label: '挑战', color: '#b28cff' },
  explore: { label: '探索', color: '#22d3ee' },
  collect: { label: '收集', color: '#ff9f43' },
};

const ringPt = (a) => ({ x: Math.cos(a) * RING_MID, z: -Math.sin(a) * RING_MID });
const spire = (a) => ringPt(a);

/** All 13 playable missions. Coordinates are on roads / sidewalks / plazas. */
export const MISSIONS = [
  {
    id: 'main-1', cat: 'main', title: '初来乍到', reward: 180,
    desc: '熟悉这座 7×7 的海滨城市：去中央公园喷泉、西区街头球场和警察局门口各转一圈。',
    kind: 'visit',
    points: [
      { x: 17, z: 22.2, r: 5, label: '中央公园喷泉' },
      { x: -85, z: 17, r: 6, label: '街头球场' },
      { x: 85, z: -2.5, r: 6, label: '警察局门口' },
    ],
    hint: '跟着屏幕上的光柱与雷达上的金色标记走',
  },
  {
    id: 'main-2', cat: 'main', title: '送鱼小哥', reward: 280,
    desc: '从中央公园南侧取一箱鲜鱼，送到海港码头尽头。骑上自行车或开车都行！',
    kind: 'deliver', timeLimit: 100,
    points: [
      { x: 20.6, z: 26.95, r: 4, label: '取货：中央公园南侧' },
      { x: 318, z: 19, r: 6, label: '送达：码头尽头' },
    ],
    hint: '穿过中央大道与环城大道东口，沿海港大道一直往东到码头',
  },
  {
    id: 'main-3', cat: 'main', title: '海岸新生活', reward: 360,
    desc: '去海港区认认路：到加油站、修车厂、沙滩和灯塔各打个卡（开车去最方便）。',
    kind: 'visit',
    points: [
      { x: 216, z: 138, r: 8, label: '海港加油站' },
      { x: 256, z: -13, r: 7, label: '修车厂' },
      { x: 289, z: 150, r: 8, label: '阳光沙滩' },
      { x: 288, z: -92, r: 7, label: '海角灯塔' },
    ],
    hint: '从环城大道东口驶出即可进入海港区',
  },
  {
    id: 'side-1', cat: 'explore', title: '城市探索家', reward: 200,
    desc: '再发现 6 个新的路口或环城入口，把城市地图点亮更多。',
    kind: 'stat', event: 'discover', target: 6,
    hint: '把雷达上的黄色十字路口都走一遍吧',
  },
  {
    id: 'side-2', cat: 'challenge', title: '街头清道夫', reward: 260,
    desc: '教训街头的混混：步行按 J 出拳，三拳 KO 任意 3 个混混。',
    kind: 'stat', event: 'ko', target: 3,
    hint: '球场、停车场、工地、电玩城和影院门口都有混混',
  },
  {
    id: 'bike-1', cat: 'challenge', title: '飞跃达人', reward: 220,
    desc: '骑上自行车按空格飞跃轿车/出租车/跑车，完成 3 次漂亮的飞越。',
    kind: 'stat', event: 'flyover', target: 3, needMode: 'bike',
    hint: '在车流前方 4.5–8 米处起跳，公交车和快递车跳不过去',
  },
  {
    id: 'drive-1', cat: 'challenge', title: '极速漂移', reward: 300,
    desc: '开一辆车高速转弯甩尾，累计获得 120 点漂移积分（跑车和摩托车更容易滑起来）。',
    kind: 'stat', event: 'drift', target: 120, needMode: 'car',
    hint: '加速到高速后按住 A / D 急转，让车尾滑起来',
  },
  {
    id: 'race-1', cat: 'race', title: '环城大道计时赛', reward: 380,
    desc: '沿着三车道环城大道逆时针跑完 8 个检查点，越快越好！自行车或汽车均可。',
    kind: 'race', timeLimit: 95,
    points: [spire(-0.35), spire(0.435), spire(1.22), spire(2.006), spire(2.79), spire(3.577), spire(4.36), spire(5.15)].map((p, i) => ({ ...p, r: 13, label: `检查点 ${i + 1}` })),
    hint: '顺着逆时针车流方向松开方向键会自动沿弯道骑行',
  },
  {
    id: 'race-2', cat: 'race', title: '海港冲刺赛', reward: 450,
    desc: '驾驶汽车（或摩托）在海港区街道穿梭，依次冲过 8 个检查点！',
    kind: 'race', timeLimit: 80, needMode: 'car',
    points: [
      { x: 180, z: 0, r: 8, label: '起点 · 东口' },
      { x: 236, z: 0, r: 8, label: '港口大道' },
      { x: 236, z: 60, r: 8, label: '港口南街' },
      { x: 276, z: 60, r: 8, label: '滨海路口' },
      { x: 276, z: 120, r: 8, label: '水产市场' },
      { x: 276, z: 183, r: 8, label: '隧道南口' },
      { x: 236, z: 180, r: 8, label: '货运站' },
      { x: 196, z: 120, r: 8, label: '工厂区' },
    ],
    hint: '需要驾驶一辆汽车或摩托车',
  },
  {
    id: 'delivery-1', cat: 'delivery', title: '海鲜加急', reward: 420,
    desc: '限时 150 秒：从码头取海鲜，依次送到披萨快餐店、警察局门口和修车厂。',
    kind: 'deliver', timeLimit: 150,
    points: [
      { x: 322, z: 19, r: 6, label: '取货：码头渔船' },
      { x: 21.95, z: -6.3, r: 6, label: '送达：海港快餐' },
      { x: 85, z: -2.5, r: 6, label: '送达：警察局' },
      { x: 256, z: -14, r: 7, label: '送达：修车厂' },
    ],
    hint: '开快车走环城大道最快',
  },
  {
    id: 'chase-1', cat: 'challenge', title: '警匪追逐', reward: 520,
    desc: '接下挑战会立刻背上 ★★★ 通缉！在 160 秒内甩掉所有警察、解除通缉。',
    kind: 'escape', timeLimit: 160, startStars: 3,
    hint: '躲进建筑室内、换辆车或者开快车远离警车，7 秒不犯案热度才会下降',
  },
  {
    id: 'collect-1', cat: 'collect', title: '隐藏的金色纪念币', reward: 320,
    desc: '城市与海港的角落里藏着 5 枚金色纪念币，把它们全部找出来！',
    kind: 'collect',
    items: [
      { x: 17, z: 22.4, label: '中央公园喷泉' },
      { x: -85, z: 17, label: '街头球场' },
      { x: 328, z: 19, label: '码头尽头' },
      { x: 288, z: -92, label: '海角灯塔' },
      { x: 276, z: 221, label: '隧道南口' },
    ],
    hint: '雷达上的金色小点就是纪念币',
  },
  {
    id: 'tour-1', cat: 'explore', title: '鹈鹕游客', reward: 300,
    desc: '像游客一样打卡 6 个地标：海滩、码头尽头、灯塔、电玩城、街头球场和星光影院。',
    kind: 'visit',
    points: [
      { x: 289, z: 150, r: 8, label: '阳光沙滩' },
      { x: 328, z: 19, r: 6, label: '码头尽头' },
      { x: 288, z: -92, r: 7, label: '海角灯塔' },
      { x: -88, z: -72.5, r: 6, label: '星光电玩城' },
      { x: -85, z: 17, r: 6, label: '街头球场' },
      { x: 46.05, z: 38.2, r: 6, label: '星光影院' },
    ],
    hint: '慢慢逛，不限制时间',
  },
];

export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

/**
 * Mission board & runtime: accept, waypoint navigation (3D beacon + radar),
 * timers, progress, rewards and records. 13 missions of 6 different kinds.
 */
export class MissionSystem {
  constructor(game, economy) {
    this.game = game;
    this.economy = economy;
    this.active = null;
    this.time = 0;
    this.markers = new THREE.Group();
    this.markers.name = 'MissionMarkers';
    game.sm.scene.add(this.markers);
    // beacon (light pillar + ground ring)
    const c = new THREE.Color(0xffd447);
    this.beaconMat = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.2), transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 26, 16, 1, true), this.beaconMat);
    this.beacon.position.y = 13;
    this.beacon.visible = false;
    this.beacon.frustumCulled = false;
    this.ringMat = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.4), transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 30), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.16;
    this.ring.visible = false;
    this.markers.add(this.beacon, this.ring);

    // collectible souvenir coins (shown only during a collect mission)
    this.coins = [];
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xffd447, emissive: 0xffb020, emissiveIntensity: 1.1, roughness: 0.25, metalness: 0.75 });
    const coinGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.14, 20);
    coinGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(coinGeo, coinMat);
      m.rotation.x = Math.PI / 2;
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      m.add(glow);
      m.visible = false;
      m.frustumCulled = false;
      this.markers.add(m);
      this.coins.push(m);
    }
  }

  list() {
    return MISSIONS.map((m) => ({
      def: m,
      done: this.economy.isMissionDone(m.id),
      rec: this.economy.missionRecord(m.id),
      active: this.active && this.active.def.id === m.id,
    }));
  }

  accept(id) {
    const def = MISSION_BY_ID[id];
    if (!def) return false;
    if (this.active) this._cleanup();
    const rt = {
      def, t: 0, idx: 0, progress: 0, collected: new Set(), done: false, failed: false,
      startedAt: this.game.elapsed,
    };
    this.active = rt;
    if (def.kind === 'escape') {
      this.game._playerCrimeBump?.();
      this.game.heat = Math.max(this.game.heat, def.startStars || 3);
      this.game.wantedStars = Math.min(5, Math.max(this.game.wantedStars, def.startStars || 3));
      this.game.hud.setWanted(this.game.wantedStars, true);
      this.game.audio.sfxWanted();
      this.game.hud.toast({ title: `通缉等级 ★${this.game.wantedStars}`, sub: '警匪追逐挑战开始！甩掉所有警察', icon: 'star', variant: 'wanted', duration: 2600 });
      gameLastCrime(this.game);
    }
    if (def.kind === 'collect') {
      rt.items = def.items.map((it) => ({ ...it, got: false }));
    }
    this.game.audio.sfxButton();
    this.game.audio.sfxStart?.();
    this.game.hud.toast({ title: `任务接取：${def.title}`, sub: def.desc.slice(0, 26) + '…', icon: 'flag', variant: 'phase', duration: 2600 });
    this._refreshMarkers();
    return true;
  }

  abandon(silent = false) {
    if (!this.active) return;
    this._cleanup();
    if (!silent) this.game.hud.toast({ title: '已放弃任务', icon: 'info', variant: 'info', duration: 1400 });
  }

  _cleanup() {
    this.active = null;
    this.beacon.visible = false;
    this.ring.visible = false;
    for (const c of this.coins) c.visible = false;
  }

  _targetPoint() {
    const rt = this.active;
    if (!rt) return null;
    const d = rt.def;
    if (d.kind === 'visit' || d.kind === 'deliver' || d.kind === 'race') return d.points[rt.idx] || null;
    if (d.kind === 'collect') {
      for (let i = 0; i < rt.items.length; i++) if (!rt.items[i].got) return rt.items[i];
      return null;
    }
    if (d.kind === 'escape') {
      if (this.game.police.cars.length) {
        const c = this.game.police.cars[0];
        return { x: c.x, z: c.z, r: 2 };
      }
      return null;
    }
    return null;
  }

  _refreshMarkers() {
    const rt = this.active;
    if (!rt) return;
    const d = rt.def;
    const col = new THREE.Color(MISSION_CATEGORIES[d.cat]?.color || '#ffd447');
    this.beaconMat.color.copy(col).multiplyScalar(1.3);
    this.ringMat.color.copy(col).multiplyScalar(1.5);
    if (d.kind === 'collect') {
      rt.items.forEach((it, i) => {
        const m = this.coins[i];
        if (!m) return;
        m.visible = !it.got;
        m.position.set(it.x, 1.35, it.z);
      });
      const tp = this._targetPoint();
      if (tp) { this.beacon.visible = true; this.ring.visible = true; this.beacon.position.set(tp.x, 13 + 0.6, tp.z); this.ring.position.set(tp.x, 0.2, tp.z); this.beaconMat.opacity = 0.2; }
      else { this.beacon.visible = false; this.ring.visible = false; }
      return;
    }
    if (d.kind === 'stat' || d.kind === 'escape') {
      const tp = this._targetPoint();
      if (tp) {
        this.beacon.visible = true; this.ring.visible = true;
        this.beacon.position.set(tp.x, 13, tp.z);
        this.ring.position.set(tp.x, 0.2, tp.z);
        this.beaconMat.opacity = 0.24;
      } else { this.beacon.visible = false; this.ring.visible = false; }
      return;
    }
    const p = d.points[rt.idx];
    if (p) {
      this.beacon.visible = true; this.ring.visible = true;
      this.beacon.position.set(p.x, 13.5, p.z);
      this.ring.position.set(p.x, 0.2, p.z);
      this.beaconMat.opacity = 0.42;
      this.ring.scale.setScalar((p.r || 6) * 0.5);
    } else { this.beacon.visible = false; this.ring.visible = false; }
  }

  /** Gameplay events feed mission progress: 'fish','discover','flyover','ko','drift','deliverDone'... */
  notify(event, value = 1) {
    const rt = this.active;
    if (!rt) return;
    const d = rt.def;
    if (d.kind === 'stat' && d.event === event) {
      if (d.needMode && this.game.player.mode !== d.needMode) return;
      rt.progress += value;
      if (rt.progress >= d.target) this._complete();
    }
  }

  _complete() {
    const rt = this.active;
    if (!rt) return;
    const d = rt.def;
    const timeUsed = this.game.elapsed - rt.startedAt;
    this.economy.addCoins(d.reward);
    const best = d.kind === 'race' ? timeUsed : null;
    this.economy.recordMission(d.id, { reward: d.reward, best });
    if (d.kind === 'race') this.economy.setRecord('raceBest', timeUsed, false);
    this._cleanup();
    this.game.lastHappyT = this.game.elapsed;
    this.game.achievements?.notify('mission', 1);
    this.game.addXp?.(25 + Math.round((d.reward || 0) / 12), 'mission');
    this.game.audio.sfxMissionComplete();
    this.game.audio.sfxCash?.();
    this.game.hud.toast({ title: `任务完成：${d.title}`, sub: `奖励 +¥${d.reward}${best != null ? ` · 用时 ${best.toFixed(1)} 秒` : ''}`, icon: 'trophy', variant: 'combo', duration: 3200 });
    this.game._floaterWorld?.({ text: `+¥${d.reward}`, variant: 'golden', world: new THREE.Vector3(this.game.player.x, (this.game.player.groundY || 0) + 3.4, this.game.player.z), lift: 1.6 });
    const fxPos = new THREE.Vector3(this.game.player.x, (this.game.player.groundY || 0) + 2.0, this.game.player.z);
    if (this.game.effects.celebrate) this.game.effects.celebrate(fxPos);
    else this.game.effects.confetti?.(fxPos);
  }

  /** Public failure hook (e.g. being arrested by the police cancels the active mission). */
  fail(reason) { this._fail(reason); }

  _fail(reason) {
    const rt = this.active;
    if (!rt) return;
    const d = rt.def;
    this._cleanup();
    this.game.audio.sfxMissionFail();
    this.game.hud.toast({ title: `任务失败：${d.title}`, sub: reason || '时间到了——回任务面板可以重新接取', icon: 'close', variant: 'wanted', duration: 3000 });
  }

  update(dt, elapsed) {
    this.time = elapsed;
    const rt = this.active;
    // markers idle animation
    if (this.beacon.visible) {
      this.beacon.rotation.y += dt * 0.6;
      this.ring.scale.setScalar((this.ring.scale.x || 1));
      this.ringMat.opacity = 0.65 + 0.3 * Math.sin(elapsed * 4);
      this.beaconMat.opacity = 0.28 + 0.12 * Math.sin(elapsed * 3);
    }
    for (const c of this.coins) {
      if (!c.visible) continue;
      c.rotation.y += dt * 2.6;
      c.position.y = 1.35 + Math.sin(elapsed * 3 + c.position.x) * 0.16;
    }
    if (!rt) return;
    rt.t += dt;
    const d = rt.def;
    const g = this.game;
    const p = g.player;
    if (d.timeLimit && rt.t > d.timeLimit) { this._fail('时间到了！'); return; }
    if (d.kind === 'visit' || d.kind === 'deliver' || d.kind === 'race') {
      const pt = d.points[rt.idx];
      if (!pt) { this._complete(); return; }
      const inMode = !d.needMode || (d.needMode === 'car' ? p.mode === 'car' : p.mode === d.needMode);
      if (inMode && Math.hypot(p.x - pt.x, p.z - pt.z) < (pt.r || 6)) {
        rt.idx++;
        if (rt.idx >= d.points.length) { this._complete(); return; }
        g.audio.sfxLap();
        g.hud.toast({ title: `${pt.label} ✓`, sub: `${rt.idx + 1} / ${d.points.length}`, icon: 'flag', variant: 'phase', duration: 1300 });
        this._refreshMarkers();
      }
    } else if (d.kind === 'collect') {
      for (const it of rt.items) {
        if (it.got) continue;
        if (Math.hypot(p.x - it.x, p.z - it.z) < 2.4) {
          it.got = true;
          rt.progress++;
          g.audio.sfxCollect?.('golden');
          g.audio.sfxSecret?.();
          g.effects.collectFish(new THREE.Vector3(it.x, 1.4, it.z), 'golden');
          g.effects.coinBurst?.(new THREE.Vector3(it.x, 1.45, it.z));
          g.hud.toast({ title: '找到金色纪念币！', sub: `${it.label} · ${rt.progress} / ${rt.items.length}`, icon: 'trophy', variant: 'combo', duration: 1700 });
          if (rt.progress >= rt.items.length) { this._complete(); return; }
          this._refreshMarkers();
          break;
        }
      }
    } else if (d.kind === 'escape') {
      g._wantedEngagedChallenge = g._wantedEngaged;
      if (g.wantedStars === 0 && g.heat <= 0 && rt.t > 1.5) {
        this.economy.bump('escapes', 1);
        this.economy.setRecord('escapeBest', rt.t, false);
        this._complete();
        return;
      }
      this._refreshMarkers();
    }
  }

  /** Info for the HUD tracker panel. */
  hudInfo() {
    const rt = this.active;
    if (!rt) return null;
    const d = rt.def;
    const cat = MISSION_CATEGORIES[d.cat] || { label: '任务', color: '#ffd447' };
    let step = '';
    let progressText = '';
    let progress01 = 0;
    let targetDist = null;
    const p = this.game.player;
    if (d.kind === 'visit' || d.kind === 'deliver' || d.kind === 'race') {
      const pt = d.points[rt.idx];
      const total = d.points.length;
      step = pt ? pt.label : '';
      progressText = `${rt.idx} / ${total}`;
      progress01 = rt.idx / total;
      if (pt) targetDist = Math.hypot(p.x - pt.x, p.z - pt.z);
    } else if (d.kind === 'collect') {
      step = '寻找隐藏的金色纪念币';
      progressText = `${rt.progress} / ${rt.items.length}`;
      progress01 = rt.progress / rt.items.length;
      const tp = this._targetPoint();
      if (tp) targetDist = Math.hypot(p.x - tp.x, p.z - tp.z);
    } else if (d.kind === 'stat') {
      step = d.hint || '';
      const cur = Math.min(d.target, Math.floor(rt.progress));
      progressText = `${cur} / ${d.target}`;
      progress01 = clamp(rt.progress / d.target, 0, 1);
    } else if (d.kind === 'escape') {
      step = this.game.wantedStars > 0 ? '甩掉警车 · 躲藏或远离直到通缉解除' : '通缉解除中…';
      progressText = `★${this.game.wantedStars}`;
      progress01 = 1 - this.game.wantedStars / 5;
    }
    return {
      id: d.id, title: d.title, cat: cat.label, color: cat.color, step, progressText, progress01,
      reward: d.reward, timeLeft: d.timeLimit ? Math.max(0, d.timeLimit - rt.t) : null,
      timeLimit: d.timeLimit || null, dist: targetDist, needMode: d.needMode || null,
    };
  }

  radarInfo() {
    const rt = this.active;
    if (!rt) return null;
    const tp = this._targetPoint();
    const d = rt.def;
    return {
      target: tp ? { x: tp.x, z: tp.z, color: MISSION_CATEGORIES[d.cat]?.color || '#ffd447' } : null,
      coins: d.kind === 'collect' ? rt.items.filter((it) => !it.got).map((it) => ({ x: it.x, z: it.z })) : null,
    };
  }
}

function gameLastCrime(g) {
  g.lastCrimeT = g.elapsed;
  g._wantedEngaged = false;
}
