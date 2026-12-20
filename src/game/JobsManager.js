import * as THREE from 'three';
import { groundHeightAt, isCityWalkable } from './walkArea.js';
import { clamp } from '../utils/math.js';

/**
 * Pelican City Ride 4.1 — city jobs (职业系统).
 *
 *  • 出租车司机  — drive a taxi, pick up hailing citizens on the sidewalk,
 *                  drive them to their destination. Fare = base + distance
 *                  + safe-driving tip; a company taxi is provided if needed.
 *  • 快递配送    — accept food/parcel orders on a bike or car: ride to the
 *                  pickup point, then deliver before the timer runs out.
 *                  Consecutive deliveries build a combo that boosts the tip.
 *
 * Everything runs inside the live game loop: ambient pedestrians are pinned
 * as hailers / boarding / leaving passengers, a 3-D beacon + radar markers
 * guide the player, the HUD job tracker shows state / distance / timer /
 * potential payout, and results feed coins, XP, achievements and the v4 save.
 */

export const TAXI_DROPS = [
  { id: 'park', name: '中央公园', x: 17, z: 34, r: 9 },
  { id: 'plaza', name: '中央广场', x: 0, z: 17, r: 9 },
  { id: 'shopstreet', name: '商业街', x: 0, z: -17, r: 9 },
  { id: 'cinema', name: '星光影院', x: 51, z: 34, r: 9 },
  { id: 'eastave', name: '东区大道', x: 34, z: 0, r: 9 },
  { id: 'arcade', name: '星光电玩城', x: -68, z: -68, r: 9 },
  { id: 'court', name: '西区球场', x: -68, z: 34, r: 9 },
  { id: 'police', name: '警察局路口', x: 68, z: 0, r: 9 },
  { id: 'southave', name: '南区大道', x: 0, z: 68, r: 9 },
  { id: 'northave', name: '北区大道', x: 0, z: -68, r: 9 },
  { id: 'pier', name: '海港码头', x: 278, z: 20, r: 10 },
  { id: 'beach', name: '滨海沙滩', x: 276, z: 120, r: 10 },
  { id: 'lighthouse', name: '灯塔路口', x: 276, z: -90, r: 10 },
  { id: 'industrial', name: '工业区', x: 196, z: 120, r: 10 },
];

export const DELIVERY_SPOTS = [
  { id: 'shop24', name: '鲜果便利店', x: 0, z: 17, r: 8 },
  { id: 'diner', name: '海港快餐', x: 0, z: -17, r: 8 },
  { id: 'cinema', name: '星光影院', x: 51, z: 34, r: 8 },
  { id: 'arcade', name: '星光电玩城', x: -68, z: -68, r: 8 },
  { id: 'harbor', name: '海港码头', x: 278, z: 20, r: 10 },
  { id: 'beach', name: '滨海沙滩', x: 276, z: 120, r: 10 },
  { id: 'factory', name: '渔品加工厂', x: 236, z: 152, r: 9 },
  { id: 'warehouse', name: '港口仓储区', x: 236, z: -60, r: 9 },
  { id: 'depot', name: '货运站路口', x: 236, z: 180, r: 9 },
  { id: 'gas', name: '加油站路口', x: 196, z: 120, r: 9 },
];

export const JOBS = {
  taxi: {
    id: 'taxi', name: '出租车司机', icon: 'car', color: '#facc15',
    desc: '开着出租车在街头接客：留意路边挥手的乘客，靠边停车让他们上车，再平稳送到目的地。车费 = 起步价 ¥12 + 里程费，安全准时还有小费！',
    hint: '靠近挥手的乘客并减速停下（< 13 km/h）即可让其上车',
  },
  delivery: {
    id: 'delivery', name: '快递配送', icon: 'bolt', color: '#fb923c',
    desc: '骑上电动单车（或开车）接单跑腿：先到取货点取餐/取件，再在倒计时内送到顾客手中。连续准时送达会累积连击，每单小费递增！',
    hint: '准时送达可累积连击（每单额外 +¥2×连击），超时会中断连击',
  },
};

const _v = new THREE.Vector3();

function dist2(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }

export class JobsManager {
  constructor(game) {
    this.game = game;
    this.job = null; // { id:'taxi'|'delivery', state, ... }
    this.log = [];
    this.hailers = [];
    this.group = new THREE.Group();
    this.group.name = 'JobMarkers';
    game.sm.scene.add(this.group);
    // destination / pickup beacon
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0xffd447, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.8, 24, 16, 1, true), this.beaconMat);
    this.beacon.position.y = 12;
    this.beacon.visible = false;
    this.beacon.frustumCulled = false;
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.9, 32), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.group.add(this.beacon, this.ring);
    // hailer marker (floating yellow diamond + halo) above the waving pedestrian
    this.hailMat = new THREE.MeshBasicMaterial({ color: 0xffd447, toneMapped: false });
    this.hailMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), this.hailMat);
    this.hailMarker.visible = false;
    this.group.add(this.hailMarker);
    // parcel box carried on the bike while delivering
    const parcelGeo = new THREE.BoxGeometry(0.42, 0.32, 0.36);
    const parcelMat = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.8 });
    this.parcel = new THREE.Mesh(parcelGeo, parcelMat);
    this.parcel.castShadow = true;
    this.parcel.visible = false;
    this.group.add(this.parcel);
    this._releaseTimers = [];
    this.reset();
  }

  isActive() { return Boolean(this.job); }
  activeId() { return this.job?.id || null; }

  reset() {
    if (this.job) this._cleanup(false);
    for (const p of this.game.pedestrians?.list || []) {
      if (p.jobPin) { p.jobPin = false; p.jobState = null; p.jobTarget = null; }
    }
    this.hailers = [];
    this.job = null;
    this._releaseTimers = [];
    this.beacon.visible = false;
    this.ring.visible = false;
    this.hailMarker.visible = false;
    this.parcel.visible = false;
    this.log = [];
  }

  /* ------------------------------ start / stop ------------------------------ */

  start(id) {
    const def = JOBS[id];
    if (!def) return { ok: false, reason: '没有这个职业' };
    const g = this.game;
    const p = g.player;
    if (g.dying || g.state !== 'PLAYING') return { ok: false, reason: '现在无法开始工作' };
    // 4.7: a race / job replaces any active beach stunt challenge or ring-toss round
    g._cancelStuntChallenge?.({ silent: true });
    g._cancelRingToss?.({ silent: true });
    if (g.races?.isActive()) return { ok: false, reason: '比赛进行中，请先完成或放弃比赛' };
    this.abandon(true);
    if (p.ride) g.carnival?.cancelRide?.(); // 4.4: leave any carnival ride before starting
    if (p.inside) g._exitInterior?.();
    if (p.sitting) g.interactions?.standUp(true);

    if (id === 'taxi') {
      let loanerRec = null;
      if (!(p.mode === 'car' && g.vehicle && g.vehicle.type === 'taxi')) {
        if (p.mode === 'car') g._exitCar({ silent: true });
        if (p.mode === 'bike') g._dismountBike({ silent: true });
        // dispatch a company taxi to the nearest road point beside the player
        const traffic = g.traffic;
        const graph = traffic?.graph || g.spawn.graph;
        const pt = graph.pickPointNear(p.x, p.z, 4, 26, Math.random, (e, x, z) => {
          if (g.parkedCars?.hitTest(x, z, 3.2)) return false;
          for (const c of g.spawn.cars) if (c.active && Math.hypot(c.x - x, c.z - z) < 6) return false;
          return true;
        }, 2.5, 6);
        let sx = p.x, sz = p.z, syaw = p.yaw;
        if (pt) {
          const pose = graph.posOnEdge(pt.edge, pt.s, { x: 0, z: 0, yaw: 0 });
          sx = pose.x; sz = pose.z; syaw = pose.yaw;
        }
        const rec = g.parkedCars.add('taxi', 0, sx, sz, syaw, { temp: true, owned: true, loaner: true });
        loanerRec = rec;
        // walk the player over to the dispatched taxi & hop in
        p.x = sx; p.z = sz; p.groundY = groundHeightAt(sx, sz, 0);
        g.pelican.root.position.set(p.x, p.groundY, p.z);
        g._enterCar(rec, 'parked', { silent: true });
      }
      this.job = {
        id: 'taxi', state: 'idle', loanerCarId: loanerRec ? loanerRec.id : -1,
        hailer: null, hailerT: 0, hailerWait: 1.2, ped: null, dest: null,
        dist: 0, t: 0, lastHp: g.vehicle?.hp ?? 100, crashes: 0, timer: 0, totalEarned: 0, fares: 0,
      };
      g.hud.toast({ title: '开始工作：出租车司机', sub: '留意路边挥手的乘客，靠边减速停车接客（按 K → 职业 可结束工作）', icon: 'car', variant: 'phase', duration: 3000 });
    } else {
      let loanerBike = null;
      if (p.mode === 'foot') {
        const activeType = g.economy.data.bikes?.active || 'standard';
        const bike = g.bikes.addTemp(activeType === 'golden' ? 'golden' : activeType, p.x, p.z, p.yaw);
        bike.ownedRide = true;
        loanerBike = bike;
        g._mountBike(bike, { silent: true });
      }
      this.job = {
        id: 'delivery', state: 'pickup', loanerBike, pickup: null, dest: null,
        timer: 0, limit: 0, combo: 0, orderT: 0, totalEarned: 0, done: 0, orderDist: 0, lastHp: g.vehicle?.hp ?? 100,
      };
      this._newOrder();
      g.hud.toast({ title: '开始工作：快递配送', sub: '跟着橙色标记去取货，再在倒计时内送到目的地（按 K → 职业 可结束工作）', icon: 'bolt', variant: 'phase', duration: 3000 });
    }
    g.audio.sfxButton?.();
    g.audio.sfxStart?.();
    this.log.push({ kind: 'start', id, t: +g.elapsed.toFixed(1) });
    return { ok: true, job: this.job };
  }

  abandon(silent = false, reason = '') {
    if (!this.job) return false;
    const g = this.game;
    const id = this.job.id;
    this._cleanup(true);
    this.job = null;
    this.beacon.visible = false;
    this.ring.visible = false;
    this.hailMarker.visible = false;
    this.parcel.visible = false;
    this.log.push({ kind: 'stop', id, reason, t: +g.elapsed.toFixed(1) });
    if (!silent) g.hud.toast({ title: '已结束工作', sub: id === 'taxi' ? '出租车司机下班啦' : '配送员下班啦', icon: 'check', variant: 'info', duration: 1800 });
    return true;
  }

  _cleanup(removeLoaner) {
    const g = this.game;
    const job = this.job;
    if (!job) return;
    // release pinned pedestrians
    for (const p of this._pedList()) {
      if (p.jobPin) { p.jobPin = false; p.jobState = null; p.jobTarget = null; }
    }
    this.hailers = [];
    if (job.loanerCarId >= 0 && removeLoaner) {
      const rec = g.parkedCars.list.find((c) => c.id === job.loanerCarId);
      if (rec) {
        if (g.vehicle && g.vehicle.parkedId === rec.id) g._exitCar({ silent: true });
        g.parkedCars.removeById(rec.id);
      }
    }
    if (job.loanerBike && removeLoaner) {
      if (g.player.currentBike === job.loanerBike) g._dismountBike({ silent: true });
      g.bikes.removeTemp(job.loanerBike);
      job.loanerBike = null;
    }
    void _v;
  }

  _pedList() { return this.game.pedestrians?.list || []; }

  /* ------------------------------ passengers ------------------------------ */

  _pickHailer() {
    const g = this.game;
    const p = g.player;
    let best = null, bestScore = Infinity;
    for (const ped of this._pedList()) {
      if (!ped.ambient || ped.hidden || ped.jobPin || ped.nightOnly) continue;
      if (ped.fleeT > 0) continue;
      const d = dist2(ped.wx, ped.wz, p.x, p.z);
      if (d < 15 || d > 88) continue;
      if (!isCityWalkable(ped.wx, ped.wz, 0.3, 0)) continue;
      const score = Math.abs(d - 42);
      if (score < bestScore) { bestScore = score; best = ped; }
    }
    return best;
  }

  _spawnHailer(job) {
    const ped = this._pickHailer();
    if (!ped) return false;
    ped.jobPin = true;
    ped.jobState = 'hailing';
    ped.jobTarget = null;
    ped.pts = [[ped.wx, ped.wz]];
    ped.loop = false;
    ped.static = true;
    ped.speed = 0;
    ped.hideNow = false;
    ped.fleeT = 0; ped.chatT = 0; ped.photoT = 0; ped.pauseT = 0;
    job.hailer = ped;
    job.hailerT = 0;
    job.state = 'hailing';
    this.hailers = [ped];
    this.log.push({ kind: 'hail', t: +this.game.elapsed.toFixed(1), x: +ped.wx.toFixed(1), z: +ped.wz.toFixed(1) });
    return true;
  }

  _releaseHailer(job, leaving = false, farX = null, farZ = null) {
    const ped = job.hailer || job.ped;
    job.hailer = null;
    job.ped = null;
    this.hailers = [];
    if (!ped) return;
    if (leaving) {
      // place the passenger beside the car and let them walk off for a few seconds
      const tx = farX ?? ped.wx + 6;
      const tz = farZ ?? ped.wz + 4;
      ped.pts = [[ped.wx, ped.wz], [tx, tz]];
      ped.loop = false;
      ped.static = false;
      ped.seg = 1;
      ped.dir = 1;
      ped.baseSpeed = 1.3;
      ped.speed = 1.3;
      ped.jobState = 'leaving';
      ped.jobTarget = { x: tx, z: tz };
      ped.schedHidden = false;
      ped.hidden = true; // next Pedestrians.update unhides & resets to pts[0]
      this._releaseTimers.push({ ped, t: 5.5 });
    } else {
      ped.schedHidden = false;
      ped.hidden = false;
      ped.static = false;
      ped.speed = ped.baseSpeed || 0.9;
      ped.jobPin = false;
      ped.jobState = null;
      ped.jobTarget = null;
      ped.curZone = null;
    }
  }

  /* ------------------------------- delivery ------------------------------- */

  _pickSpot(list, avoid) {
    const g = this.game;
    const p = g.player;
    const pool = list.filter((s) => s !== avoid);
    let best = null, bestScore = Infinity;
    for (let i = 0; i < 6; i++) {
      const s = pool[Math.floor(Math.random() * pool.length)];
      const d = dist2(s.x, s.z, p.x, p.z);
      if (d < 55) continue;
      const score = Math.abs(d - 190) + Math.random() * 60;
      if (score < bestScore) { bestScore = score; best = s; }
    }
    return best || pool[0] || pool[pool.length - 1];
  }

  _newOrder() {
    const job = this.job;
    if (!job || job.id !== 'delivery') return;
    const pickup = this._pickSpot(DELIVERY_SPOTS, null);
    const dest = this._pickSpot(DELIVERY_SPOTS, pickup);
    job.pickup = pickup;
    job.dest = dest;
    job.state = 'pickup';
    job.timer = 0;
    job.limit = 0;
    job.orderT = 0;
    job.orderDist = dist2(pickup.x, pickup.z, dest.x, dest.z);
    this.log.push({ kind: 'order', pickup: pickup.id, dest: dest.id, t: +this.game.elapsed.toFixed(1) });
  }

  _finishDelivery(job) {
    const g = this.game;
    const dest = job.dest;
    const p = g.player;
    const timeBonus = Math.max(0, Math.round(job.timer * 0.18));
    const combo = job.combo;
    const comboBonus = combo * 2;
    const distFee = Math.round(job.orderDist * 0.09);
    const pay = 14 + distFee + timeBonus + comboBonus;
    job.combo = Math.min(10, combo + 1);
    job.done += 1;
    job.totalEarned += pay;
    const st = g.economy.data.stats;
    st.deliveries = (st.deliveries || 0) + 1;
    st.deliveryEarned = (st.deliveryEarned || 0) + pay;
    st.bestCombo = Math.max(st.bestCombo || 0, job.combo);
    g.economy.addCoins(pay);
    g.economy.save();
    const xp = 10 + job.combo * 2;
    g.addXp(xp, 'delivery');
    g.audio.sfxCash?.();
    g.audio.sfxCollect?.('small');
    g.effects.coinBurst(this.game._v.hit.set(p.x, (p.groundY || 0) + 1.4, p.z));
    g._floaterWorld?.({
      text: `+¥${pay}`, sub: `连击 ×${job.combo} · +${xp} EXP`,
      variant: 'golden', world: new THREE.Vector3(p.x, (p.groundY || 0) + 2.2, p.z), lift: 1.4,
    });
    g.hud.toast({
      title: `送达成功：${dest.name}`,
      sub: `配送费 ¥${pay}（里程 ¥${distFee} · 准时 +¥${timeBonus} · 连击 +¥${comboBonus}）`,
      icon: 'check', variant: 'combo', duration: 2400,
    });
    g.achievements?.notify('deliveryDone', 1);
    g.achievements?.notify('deliveryCombo', job.combo);
    this.log.push({ kind: 'delivered', dest: dest.id, pay, combo: job.combo, t: +g.elapsed.toFixed(1) });
    // next order shortly
    job.state = 'between';
    this.parcel.visible = false;
    job.timer = 1.4;
    job.pickup = null;
    job.dest = null;
  }

  /* -------------------------------- update ------------------------------- */

  update(dt, elapsed) {
    const g = this.game;
    // pedestrian release timers (leaving passengers → hand back to the scheduler)
    for (let i = this._releaseTimers.length - 1; i >= 0; i--) {
      const rt = this._releaseTimers[i];
      rt.t -= dt;
      if (rt.t <= 0) {
        const ped = rt.ped;
        if (ped.jobState === 'leaving') {
          ped.jobPin = false;
          ped.jobState = null;
          ped.jobTarget = null;
          ped.curZone = null;
        }
        this._releaseTimers.splice(i, 1);
      }
    }
    const job = this.job;
    if (!job) { this.beacon.visible = false; this.ring.visible = false; this.hailMarker.visible = false; this.parcel.visible = false; return; }
    const p = g.player;
    const v = g.vehicle;
    if (g.dying) { this.abandon(true, 'dying'); return; }
    if (job.id === 'taxi') this._updateTaxi(job, dt, elapsed, p, v);
    else this._updateDelivery(job, dt, elapsed, p, v);
    if (this.job) this.syncMarkers(elapsed);
  }

  _updateTaxi(job, dt, elapsed, p, v) {
    const g = this.game;
    const inTaxi = p.mode === 'car' && v && v.type === 'taxi';
    if (!inTaxi) {
      if (job.state === 'riding' && job.ped) {
        this._dropPassenger(job, false);
        g.hud.toast({ title: '乘客：喂！我还没到呢！', sub: '离开了出租车，这一单取消了', icon: 'info', variant: 'banana', duration: 2200 });
        g.audio.sfxMissionFail?.();
      }
      this.abandon(true, 'left-taxi');
      g.hud.toast({ title: '出租车司机工作结束', sub: '离开出租车后自动收工', icon: 'car', variant: 'info', duration: 2000 });
      return;
    }
    // hailing → boarding → riding → idle loop
    if (job.state === 'idle') {
      job.hailerWait -= dt;
      if (job.hailerWait <= 0) {
        if (this._spawnHailer(job)) job.hailerWait = 2.2;
        else job.hailerWait = 0.8;
      }
      return;
    }
    if (job.state === 'hailing') {
      const ped = job.hailer;
      if (!ped || ped.hidden) { this._releaseHailer(job, false); job.state = 'idle'; job.hailerWait = 0.6; return; }
      job.hailerT += dt;
      // marker above the hailer
      const gy = groundHeightAt(ped.wx, ped.wz, 0);
      this.hailMarker.visible = true;
      this.hailMarker.position.set(ped.wx, gy + 2.35 + Math.sin(elapsed * 4.2) * 0.1, ped.wz);
      this.hailMarker.rotation.y += dt * 2.2;
      const d = dist2(ped.wx, ped.wz, v.x, v.z);
      // give up if the rider drives far away / takes too long
      if (d > 150 || job.hailerT > 32) {
        this._releaseHailer(job, false);
        job.state = 'idle'; job.hailerWait = 1.0;
        return;
      }
      // pick-up: slow down near the hailer
      if (d < 9.5 && Math.abs(v.speed) < 3.6) {
        // find a walkable door spot beside the taxi
        const rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw);
        let tx = v.x + rx * (v.halfWidth + 1.15), tz = v.z + rz * (v.halfWidth + 1.15);
        if (!isCityWalkable(tx, tz, 0.28, 0)) { tx = v.x - rx * (v.halfWidth + 1.15); tz = v.z - rz * (v.halfWidth + 1.15); }
        if (!isCityWalkable(tx, tz, 0.28, 0)) { tx = ped.wx; tz = ped.wz; }
        ped.static = false;
        ped.loop = false;
        ped.pts = [[tx, tz]];
        ped.baseSpeed = 3.1;
        ped.speed = 3.1;
        ped.seg = 0;
        ped.dir = 1;
        ped.jobState = 'boarding';
        ped.jobTarget = { x: tx, z: tz };
        job.ped = ped;
        job.hailer = null;
        job.state = 'boarding';
        job.timer = 0;
        this.hailers = [];
        g.audio.sfxBell?.();
        g.hud.toast({ title: '乘客正在上车…', sub: '稍等片刻，乘客走到车边就会上车', icon: 'car', variant: 'info', duration: 1400 });
      }
      return;
    }
    if (job.state === 'boarding') {
      const ped = job.ped;
      job.timer += dt;
      this.hailMarker.visible = true;
      this.hailMarker.position.set(ped?.wx ?? v.x, (ped?.wy ?? 0) + 2.2 + Math.sin(elapsed * 4.2) * 0.08, ped?.wz ?? v.z);
      const dPed = ped ? dist2(ped.wx, ped.wz, v.x, v.z) : 0;
      if (!ped || dPed < 2.7 || job.timer > 4.5) {
        // boarded!
        if (ped) { ped.jobState = 'riding'; ped.schedHidden = true; ped.hidden = true; }
        this.hailMarker.visible = false;
        const prev = job.dest;
        job.dest = this._pickDrop(prev);
        job.state = 'riding';
        job.dist = 0;
        job.t = 0;
        job.crashes = 0;
        job.lastHp = v.hp;
        g.audio.sfxDoor?.();
        g.audio.sfxBell?.();
        g.hud.toast({ title: `乘客上车：前往 ${job.dest.name}`, sub: '平稳驾驶别撞车，安全准时到达还有小费！', icon: 'car', variant: 'boost', duration: 2400 });
        this.log.push({ kind: 'board', dest: job.dest.id, t: +elapsed.toFixed(1) });
      }
      return;
    }
    if (job.state === 'riding') {
      const dest = job.dest;
      job.t += dt;
      // track distance & crash damage
      job.dist += Math.abs(v.speed) * dt;
      if (v.hp < job.lastHp - 0.8) job.crashes += 1;
      job.lastHp = Math.min(job.lastHp, v.hp);
      // cancel if the taxi is destroyed (vehicle switches to null → handled above next frame)
      if (!v) return;
      const d = dist2(v.x, v.z, dest.x, dest.z);
      if (d < dest.r && Math.abs(v.speed) < 3.2) {
        this._completeFare(job, v);
        return;
      }
      if (job.t > 150) {
        this._dropPassenger(job, false);
        g.hud.toast({ title: '乘客等不及下车了…', sub: '这一单花的时间太久了', icon: 'close', variant: 'wanted', duration: 2400 });
        g.audio.sfxMissionFail?.();
        job.state = 'idle'; job.hailerWait = 1.5;
      }
    }
  }

  _pickDrop(prev) {
    const pool = TAXI_DROPS.filter((s) => s !== prev);
    const p = this.game.player;
    let best = null, bestScore = Infinity;
    for (let i = 0; i < 6; i++) {
      const s = pool[Math.floor(Math.random() * pool.length)];
      const d = dist2(s.x, s.z, p.x, p.z);
      if (d < 70) continue;
      const score = Math.abs(d - 200) + Math.random() * 70;
      if (score < bestScore) { bestScore = score; best = s; }
    }
    return best || pool[0];
  }

  _completeFare(job, v) {
    const g = this.game;
    const dest = job.dest;
    const distFee = Math.round(job.dist * 0.22);
    const base = 12;
    const expected = Math.max(14, job.dist / 8 + 10);
    const tip = job.crashes === 0 ? (job.t <= expected * 1.4 ? 8 : 4) : 0;
    const total = base + distFee + tip;
    job.fares += 1;
    job.totalEarned += total;
    const st = g.economy.data.stats;
    st.taxiFares = (st.taxiFares || 0) + 1;
    st.taxiEarned = (st.taxiEarned || 0) + total;
    g.economy.addCoins(total);
    g.economy.save();
    const xp = 12 + Math.round(total * 0.15);
    g.addXp(xp, 'taxi');
    g.audio.sfxCash?.();
    g.effects.confetti(this.game._v.hit.set(v.x, v.y + 1.4, v.z), [0xffd447, 0xffffff, 0x7be8ff]);
    g._floaterWorld?.({ text: `+¥${total}`, sub: `车费 ¥${base + distFee}${tip ? ` · 小费 ¥${tip}` : ''} · +${xp} EXP`, variant: 'golden', world: new THREE.Vector3(v.x, v.y + 2.2, v.z), lift: 1.5 });
    g.hud.toast({
      title: `送达目的地：${dest.name}`,
      sub: `车费 ¥${base} + 里程 ¥${distFee}${tip ? ` + 小费 ¥${tip}` : job.crashes ? '（急刹碰撞，无小费）' : ''} · 总计 ¥${total}`,
      icon: 'coin', variant: 'combo', duration: 2600,
    });
    g.achievements?.notify('taxiFare', 1);
    this.log.push({ kind: 'fare', dest: dest.id, total, dist: Math.round(job.dist), crashes: job.crashes, t: +g.elapsed.toFixed(1) });
    this._dropPassenger(job, true);
    job.state = 'idle';
    job.dest = null;
    job.hailerWait = 1.8;
    job.t = 0; job.dist = 0;
  }

  _dropPassenger(job, paid = true) {
    const g = this.game;
    const ped = job.ped;
    const v = g.vehicle;
    job.ped = null;
    if (!ped) return;
    if (v) {
      const rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw);
      let ex = v.x + rx * (v.halfWidth + 1.0), ez = v.z + rz * (v.halfWidth + 1.0);
      if (!isCityWalkable(ex, ez, 0.28, 0)) { ex = v.x - rx * (v.halfWidth + 1.0); ez = v.z - rz * (v.halfWidth + 1.0); }
      if (!isCityWalkable(ex, ez, 0.28, 0)) { ex = ped.wx; ez = ped.wz; }
      // walk away along the sidewalk a few metres
      let fx = ex + rx * 5.5, fz = ez + rz * 5.5;
      if (!isCityWalkable(fx, fz, 0.28, 0)) { fx = ex - rx * 5.5; fz = ez - rz * 5.5; }
      if (!isCityWalkable(fx, fz, 0.28, 0)) { fx = ex; fz = ez; }
      ped.wx = ex; ped.wz = ez; ped.wy = groundHeightAt(ex, ez, 0);
      ped.yaw = Math.atan2(fx - ex, fz - ez);
      this._releaseHailer({ hailer: ped }, true, fx, fz);
    } else {
      this._releaseHailer({ hailer: ped }, false);
    }
    void paid;
  }

  _updateDelivery(job, dt, elapsed, p, v) {
    const g = this.game;
    if (p.mode === 'foot') {
      this.abandon(true, 'on-foot');
      g.hud.toast({ title: '离开了载具，配送工作结束', sub: '下次在自行车或汽车上再开始配送吧', icon: 'info', variant: 'banana', duration: 2200 });
      return;
    }
    // parcel visual behind the bike / on the car roof
    this._syncParcel(p, job.state === 'deliver');
    if (job.state === 'between') {
      job.timer -= dt;
      if (job.timer <= 0) this._newOrder();
      return;
    }
    const target = job.state === 'pickup' ? job.pickup : job.dest;
    if (!target) return;
    const d = dist2(p.x, p.z, target.x, target.z);
    const speed = Math.abs(p.mode === 'car' && v ? v.speed : p.speed);
    if (job.state === 'pickup') {
      if (d < target.r + 1 && speed < 8.5) {
        job.state = 'deliver';
        this._syncParcel(p, true); // show the parcel on the same frame the pickup completes
        job.timer = clamp(Math.round(40 + job.orderDist / 5.5), 42, 110);
        job.limit = job.timer;
        g.audio.sfxCollect?.('small');
        g.audio.sfxDoor?.();
        g.hud.toast({ title: `取货成功：${job.pickup.name}`, sub: `立即送往 ${job.dest.name} · 限时 ${job.limit} 秒 · 连击 ×${job.combo}`, icon: 'bolt', variant: 'boost', duration: 2400 });
        this.log.push({ kind: 'pickup', spot: job.pickup.id, t: +elapsed.toFixed(1) });
      }
    } else if (job.state === 'deliver') {
      job.timer -= dt;
      if (d < target.r + 1.5 && speed < 9.5) {
        this._finishDelivery(job);
        return;
      }
      if (job.timer <= 0) {
        const wasCombo = job.combo;
        job.combo = 0;
        g.audio.sfxMissionFail?.();
        g.hud.toast({ title: '配送超时！', sub: `订单取消 · 连击中断${wasCombo ? `（原连击 ×${wasCombo}）` : ''}`, icon: 'close', variant: 'wanted', duration: 2400 });
        this.log.push({ kind: 'timeout', dest: target.id, t: +elapsed.toFixed(1) });
        job.state = 'between';
        this.parcel.visible = false;
        job.timer = 1.6;
        job.pickup = null; job.dest = null;
      }
    }
  }

  /** Position / toggle the delivery parcel box carried by the rider (bike seat or car roof). */
  _syncParcel(p, visible) {
    this.parcel.visible = visible;
    if (!visible) return;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    if (p.mode === 'bike') this.parcel.position.set(p.x - fx * 0.72, (p.groundY || 0) + 1.12, p.z - fz * 0.72);
    else this.parcel.position.set(p.x - fx * 0.3, (p.groundY || 0) + 1.55, p.z - fz * 0.3);
    this.parcel.rotation.y = p.yaw;
  }

  /* ------------------------------ HUD / radar ---------------------------- */

  hudInfo() {
    const job = this.job;
    if (!job) return null;
    const g = this.game;
    const p = g.player;
    const v = g.vehicle;
    if (job.id === 'taxi') {
      const def = JOBS.taxi;
      const base = { id: 'taxi', name: def.name, color: def.color, icon: def.icon };
      if (job.state === 'idle') {
        return { ...base, reward: '等客中', step: `空车巡游中… 已接 ${job.fares} 单 · 收入 ¥${job.totalEarned}`, progressText: '', progress01: 0, timer: '', timeLeft: 0, warn: false, dist: null };
      }
      if (job.state === 'hailing') {
        const ped = job.hailer;
        const d = ped ? dist2(ped.wx, ped.wz, p.x, p.z) : 0;
        return { ...base, reward: '有乘客招手！', step: '靠边减速停车（< 13 km/h）接乘客上车', progressText: '接客', progress01: 0.35, timer: '', timeLeft: 0, warn: false, dist: d };
      }
      if (job.state === 'boarding') {
        const d = job.dest ? dist2(v.x, v.z, job.dest.x, job.dest.z) : 0;
        return { ...base, reward: '乘客上车中…', step: '稍等乘客走到车边', progressText: '上车', progress01: 0.5, timer: '', timeLeft: 0, warn: false, dist: d };
      }
      const dest = job.dest;
      const d = dest ? dist2(v.x, v.z, dest.x, dest.z) : 0;
      const est = 12 + Math.round(job.dist * 0.22);
      return {
        ...base, reward: `预计 ¥${est}`, step: `载客中 → ${dest ? dest.name : ''}`,
        progressText: `${Math.round(job.dist)}m`, progress01: clamp(1 - d / Math.max(60, job.dist + d), 0, 1),
        timer: `⏱ ${Math.floor(job.t)}s`, timeLeft: Math.max(0, 150 - job.t), warn: job.t > 120, dist: d,
      };
    }
    const def = JOBS.delivery;
    const base = { id: 'delivery', name: def.name, color: def.color, icon: def.icon };
    if (job.state === 'between') {
      return { ...base, reward: `完成 ${job.done} 单`, step: '正在派发下一单…', progressText: '', progress01: 1, timer: '', timeLeft: 0, warn: false, dist: null };
    }
    if (job.state === 'pickup') {
      const t = job.pickup;
      const d = t ? dist2(p.x, p.z, t.x, t.z) : 0;
      return { ...base, reward: job.combo ? `连击 ×${job.combo}` : `完成 ${job.done} 单`, step: `前往取货：${t ? t.name : ''}`, progressText: '取货', progress01: 0.3, timer: '', timeLeft: 0, warn: false, dist: d };
    }
    const t = job.dest;
    const d = t ? dist2(p.x, p.z, t.x, t.z) : 0;
    const combo = job.combo;
    return {
      ...base, reward: `小费 +¥${combo * 2}`, step: `配送中 → ${t ? t.name : ''}`,
      progressText: `连击 ×${combo}`, progress01: clamp(1 - job.timer / Math.max(1, job.limit), 0, 1),
      timer: `⏱ ${Math.max(0, Math.ceil(job.timer))}s`, timeLeft: job.timer, warn: job.timer < 12, dist: d,
    };
  }

  radarInfo() {
    const job = this.job;
    if (!job) return null;
    const g = this.game;
    const p = g.player;
    if (job.id === 'taxi') {
      if (job.state === 'hailing' && job.hailer) return { color: '#facc15', target: null, extras: [{ x: job.hailer.wx, z: job.hailer.wz, color: '#ffd447', label: 'hail' }] };
      if (job.state === 'riding' && job.dest) return { color: '#facc15', target: { x: job.dest.x, z: job.dest.z, r: job.dest.r }, extras: [] };
      return null;
    }
    if (job.state === 'pickup' && job.pickup) return { color: '#fb923c', target: { x: job.pickup.x, z: job.pickup.z, r: job.pickup.r }, extras: [] };
    if (job.state === 'deliver' && job.dest) return { color: '#4ade80', target: { x: job.dest.x, z: job.dest.z, r: job.dest.r }, extras: [] };
    void p;
    return null;
  }

  /** 3-D beacon follows the current job target (or the hailing pedestrian). */
  syncMarkers(elapsed) {
    const job = this.job;
    if (!job) return;
    const info = this.radarInfo();
    const t = info?.target;
    if (t) {
      const gy = groundHeightAt(t.x, t.z, 0);
      this.beacon.visible = true;
      this.ring.visible = true;
      this.beacon.position.set(t.x, gy + 12, t.z);
      this.ring.position.set(t.x, gy + 0.12, t.z);
      const col = new THREE.Color((job.id === 'delivery' && job.state === 'deliver') ? '#4ade80' : (info.color || '#ffd447'));
      this.beaconMat.color.copy(col).multiplyScalar(1.3);
      this.ringMat.color.copy(col).multiplyScalar(1.5);
      this.beacon.rotation.y += 0.012;
      this.ringMat.opacity = 0.65 + 0.3 * Math.sin(elapsed * 4);
    } else {
      this.beacon.visible = false;
      this.ring.visible = false;
    }
    if (job.state !== 'hailing' && job.state !== 'boarding') this.hailMarker.visible = false;
  }
}
