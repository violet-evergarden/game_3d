import * as THREE from 'three';
import { GeometryBatch } from '../utils/three.js';
import { makeRoundedSignTexture } from '../scene/textures.js';
import { groundHeightAt, isCityWalkable } from './walkArea.js';

/**
 * Pelican City 3.0 — InteractionManager
 *
 * Street-level interactions for the walking pelican (besides stealing vehicles,
 * interiors & gas/repair which stay where they are):
 *   - benches      sit down & rest (F or any movement key stands up)
 *   - vending      buy an ice-cold soda ¥8 (+1 heart, or resets boost cooldown)
 *   - phone booth  call a taxi ¥5 (a taxi is dispatched to a free spot nearby)
 *   - talk         chat with any nearby NPC — contextual small-talk, hints & tips
 *
 * It also owns the street prop meshes (batched benches, vending machines, phone
 * booths) and exposes findPrompt()/use() which Game wires into the HUD action key.
 */

const BENCH_SPOTS = [
  // park perimeter (north & west / east sidewalks — kept clear of the spawn area, bike racks & parked cars)
  { x: 13.5, z: 6.7, yaw: Math.PI },
  { x: 20.0, z: 6.7, yaw: Math.PI },
  { x: 6.7, z: 14.5, yaw: -Math.PI / 2 },
  { x: 27.3, z: 14.5, yaw: Math.PI / 2 },
  { x: 27.3, z: 21.0, yaw: Math.PI / 2 },
  // harbor boardwalk
  { x: 283.4, z: 104, yaw: Math.PI / 2 },
  { x: 283.4, z: 148, yaw: Math.PI / 2 },
];

const VENDING_SPOTS = [
  { x: 7.0, z: 21.0, yaw: Math.PI / 2, color: 0xe0483e, name: '汽水' },
  { x: 283.5, z: 91.5, yaw: Math.PI / 2, color: 0x2f6fd0, name: '冰饮' },
  { x: 263.9, z: 38.5, yaw: Math.PI / 2, color: 0x1f9e5c, name: '能量' },
  { x: 46.8, z: 38.6, yaw: Math.PI, color: 0xe08a2e, name: '果汁' },
  { x: 17.2, z: -27.2, yaw: Math.PI, color: 0x8b5cf6, name: '苏打' },
];

const PHONE_SPOTS = [
  { x: 27.3, z: 23.5, yaw: Math.PI / 2 },
  { x: 263.6, z: 8.0, yaw: Math.PI / 2 },
  { x: 79.5, z: -5.9, yaw: 0 },
];

const ROLE_LABEL = { citizen: '市民', shopper: '顾客', tourist: '游客', vendor: '商贩', guard: '保安', officer: '巡警', cyclist: '骑行者' };

export class InteractionManager {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    this.group.name = 'CityInteractions';
    game.sm.scene.add(this.group);
    this.benches = [];
    this.vendings = [];
    this.phones = [];
    this.log = []; // interaction history (tests / debug)
    this.lastLine = null;
    this.cooldown = 0;
    this.phoneCd = 0;
    this.taxiT = 0;
    this._talkCd = new Map();
    this._vendingCd = new Map();
    this.stats = { sits: 0, sodas: 0, calls: 0, talks: 0 };
    this._buildProps();
    this._lines = this._buildLines();
  }

  /* ------------------------------- props ---------------------------------- */

  _valid(x, z, r = 0.35) {
    return isCityWalkable(x, z, r, 0);
  }

  _buildProps() {
    const wood = new THREE.MeshStandardMaterial({ color: 0xb9743a, roughness: 0.82 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x8a5428, roughness: 0.85 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x2b3445, roughness: 0.55, metalness: 0.35 });
    const benchWood = new GeometryBatch();
    const benchMetal = new GeometryBatch();
    for (const st of BENCH_SPOTS) {
      if (!this._valid(st.x, st.z, 0.25)) continue;
      const gy = groundHeightAt(st.x, st.z, 0);
      st.groundY = gy;
      const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw);
      const local = (lx, ly, lz) => [st.x + lx * cy + lz * sy, gy + ly, st.z - lx * sy + lz * cy];
      // seat slats (3), backrest slats (2), armrests, legs
      for (let i = 0; i < 3; i++) benchWood.addBox(1.9, 0.07, 0.14, i % 2 ? woodDark : wood, { pos: local(0, 0.46, -0.18 + i * 0.18), rot: [0, st.yaw, 0] });
      for (let i = 0; i < 2; i++) benchWood.addBox(1.9, 0.14, 0.06, i % 2 ? woodDark : wood, { pos: local(0, 0.74 + i * 0.18, -0.3), rot: [0, st.yaw, 0] });
      for (const s of [-1, 1]) {
        benchMetal.addBox(0.08, 0.46, 0.5, metal, { pos: local(s * 0.82, 0.23, 0.0), rot: [0, st.yaw, 0] });
        benchMetal.addBox(0.08, 0.48, 0.08, metal, { pos: local(s * 0.82, 0.7, -0.3), rot: [0, st.yaw, 0] });
        benchMetal.addBox(0.08, 0.06, 0.56, metal, { pos: local(s * 0.86, 0.66, -0.04), rot: [0, st.yaw, 0] });
      }
      benchMetal.addBox(1.7, 0.06, 0.08, metal, { pos: local(0, 0.3, 0.0), rot: [0, st.yaw, 0] });
      this.benches.push({ ...st, kind: 'bench' });
    }
    this.group.add(benchWood.build({ castShadow: true, receiveShadow: false, name: 'InteractionBenchesWood' }));
    this.group.add(benchMetal.build({ castShadow: false, receiveShadow: false, name: 'InteractionBenchesMetal' }));

    // vending machines: colored cabinet + dark front + glowing product strip + sign
    // (4.0: shared materials are hoisted out of the loop so the batch merges into ~10 draw calls)
    const vendBody = new GeometryBatch();
    const vendDark = new THREE.MeshStandardMaterial({ color: 0x182233, roughness: 0.45, metalness: 0.2 });
    const vendGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff1c4).multiplyScalar(1.35), toneMapped: false });
    const vendRows = [0x38bdf8, 0xff6b6b, 0xffd166, 0x53c26b].map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    const vendCabinetMats = new Map();
    for (let i = 0; i < VENDING_SPOTS.length; i++) {
      const st = VENDING_SPOTS[i];
      if (!this._valid(st.x, st.z, 0.4)) continue;
      const gy = groundHeightAt(st.x, st.z, 0);
      st.groundY = gy;
      const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw);
      const local = (lx, ly, lz) => [st.x + lx * cy + lz * sy, gy + ly, st.z - lx * sy + lz * cy];
      let col = vendCabinetMats.get(st.color);
      if (!col) {
        col = new THREE.MeshStandardMaterial({ color: st.color, roughness: 0.45, metalness: 0.2 });
        vendCabinetMats.set(st.color, col);
      }
      const dark = vendDark;
      const glow = vendGlow;
      vendBody.addBox(0.95, 1.9, 0.7, col, { pos: local(0, 0.95, 0), rot: [0, st.yaw, 0] });
      vendBody.addBox(0.8, 1.2, 0.06, dark, { pos: local(0, 1.2, 0.37), rot: [0, st.yaw, 0] });
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) vendBody.addBox(0.12, 0.2, 0.05, vendRows[(r + c + i) % vendRows.length], { pos: local(-0.27 + c * 0.18, 1.5 - r * 0.3, 0.41), rot: [0, st.yaw, 0] });
      vendBody.addBox(0.62, 0.22, 0.05, dark, { pos: local(0, 0.32, 0.38), rot: [0, st.yaw, 0] });
      vendBody.addBox(0.86, 0.12, 0.05, glow, { pos: local(0, 1.8, 0.37), rot: [0, st.yaw, 0] });
      const tex = makeRoundedSignTexture({ text: `自动售货机 · ${st.name}`, sub: '¥8', bg: '#142235', fg: '#ffffff', border: '#ffd447', w: 384, h: 96 });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.32), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, toneMapped: false, color: new THREE.Color(1.15, 1.15, 1.15), side: THREE.DoubleSide }));
      sign.position.set(...local(0, 2.2, 0.38));
      sign.rotation.y = st.yaw;
      this.group.add(sign);
      this.vendings.push({ ...st, kind: 'vending' });
    }
    this.group.add(vendBody.build({ castShadow: true, receiveShadow: false, name: 'InteractionVending' }));

    // phone booths: frame + glass + roof + glowing sign (shared materials → merged into 5 draw calls)
    const phoneBody = new GeometryBatch();
    const phoneFrame = new THREE.MeshStandardMaterial({ color: 0x1f5fb5, roughness: 0.45, metalness: 0.25 });
    const phoneGlass = new THREE.MeshPhysicalMaterial({ color: 0x8fd3ff, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.42, clearcoat: 0.8, envMapIntensity: 1.2 });
    const phoneGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9be7ff).multiplyScalar(1.5), toneMapped: false });
    const phoneHandset = new THREE.MeshStandardMaterial({ color: 0x2b3445, roughness: 0.5 });
    const phoneKeypad = new THREE.MeshStandardMaterial({ color: 0xdfe7ef, roughness: 0.4 });
    for (let i = 0; i < PHONE_SPOTS.length; i++) {
      const st = PHONE_SPOTS[i];
      if (!this._valid(st.x, st.z, 0.4)) continue;
      const gy = groundHeightAt(st.x, st.z, 0);
      st.groundY = gy;
      const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw);
      const local = (lx, ly, lz) => [st.x + lx * cy + lz * sy, gy + ly, st.z - lx * sy + lz * cy];
      const frame = phoneFrame;
      const glass = phoneGlass;
      const glow = phoneGlow;
      // base + roof
      phoneBody.addBox(1.02, 0.12, 0.92, frame, { pos: local(0, 0.06, 0), rot: [0, st.yaw, 0] });
      phoneBody.addBox(1.06, 0.16, 0.96, frame, { pos: local(0, 2.32, 0), rot: [0, st.yaw, 0] });
      phoneBody.addBox(0.9, 0.06, 0.08, glow, { pos: local(0, 2.22, 0.44), rot: [0, st.yaw, 0] });
      // corner posts
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) phoneBody.addBox(0.09, 2.2, 0.09, frame, { pos: local(sx * 0.42, 1.16, sz * 0.38), rot: [0, st.yaw, 0] });
      // glass panels (back & sides)
      phoneBody.addBox(0.76, 1.95, 0.04, glass, { pos: local(0, 1.15, -0.38), rot: [0, st.yaw, 0] });
      for (const sx of [-1, 1]) phoneBody.addBox(0.04, 1.95, 0.68, glass, { pos: local(sx * 0.42, 1.15, 0), rot: [0, st.yaw, 0] });
      // handset + keypad
      phoneBody.addBox(0.16, 0.3, 0.1, phoneHandset, { pos: local(0.12, 1.28, -0.3), rot: [0, st.yaw, 0] });
      phoneBody.addBox(0.22, 0.3, 0.06, phoneKeypad, { pos: local(-0.06, 1.2, -0.33), rot: [0, st.yaw, 0] });
      const tex = makeRoundedSignTexture({ text: '公用电话', sub: '叫车 · ¥5', bg: '#0f3b73', fg: '#ffffff', border: '#58d7ff', w: 384, h: 128 });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, toneMapped: false, color: new THREE.Color(1.2, 1.2, 1.2), side: THREE.DoubleSide }));
      sign.position.set(...local(0, 2.62, 0.2));
      sign.rotation.y = st.yaw;
      this.group.add(sign);
      this.phones.push({ ...st, kind: 'phone' });
    }
    this.group.add(phoneBody.build({ castShadow: true, receiveShadow: false, name: 'InteractionPhones' }));
  }

  /* ----------------------------- dialogue lines ---------------------------- */

  _buildLines() {
    return {
      citizen: {
        morning: ['早上好！公交车又开始跑了，今天也要加油哦。', '听说清晨的公园空气最好，我每天都来走两圈。', '商店陆续开门了，菜市场的鱼可新鲜了。'],
        noon: ['中午了，去海港快餐吃份海鲜大餐吧！', '午休时间公园里人真多，游客都出来晒太阳了。', '商业街这会儿最热闹，餐厅都在排队。'],
        afternoon: ['下午的海港最忙，集装箱一车接一车。', '有空去沙滩走走，那边的木栈道风景不错。'],
        evening: ['下班啦！电玩城今晚应该很热闹。', '天快黑了，商店都在陆续关门，我也该回家了。'],
        night: ['这么晚还在外面？小心巡逻的警察。', '夜深了，城市安静下来了，只有路灯还亮着。'],
      },
      shopper: ['今天的折扣不错，我又买多了。', '鹈鹕服装店新到了几顶帽子，你去看了吗？', '拎着大包小包逛街最开心了。'],
      tourist: ['咔嚓！这座城市的晚霞太适合拍照了。', '我是专门来看灯塔和码头的，比照片里还漂亮！', '听说中央公园的喷泉到了中午最热闹。'],
      vendor: ['刚上岸的鲜鱼，要不要来一份？', '海风一吹，生意都好做起来。', '码头的渔船每天清晨就出海啦。'],
      guard: ['注意保管好随身物品，这一带偶尔有小偷。', '晚上我们会多巡几圈，有事就喊一声。', '车站和码头人多，看好自己的钱包。'],
      officer: ['请遵守交通规则，不要闯红灯哦。', '夜里巡逻是我们的职责，有情况随时报警。', '看到可疑的人，记得第一时间联系我们。'],
      hint: [
        '按 M 打开任务面板，完成主线任务能赚不少金币。',
        '听说码头尽头、沙滩和公园里藏着金色纪念币。',
        '车快没油了就去海港加油站，按 F 就能加满。',
        '被警察盯上时，躲进店里或者换一辆车都能甩掉他们。',
        '天气变化的时候，路面会积水反光，开车要慢一点。',
      ],
    };
  }

  /* ------------------------------- prompts -------------------------------- */

  /** Nearest interaction for the walking pelican, or null. */
  findPrompt(px, pz, maxDist = 2.4) {
    const game = this.game;
    if (this.cooldown > 0) return null;
    let best = null;
    const consider = (kind, label, icon, dist, target) => {
      if (dist <= maxDist && (!best || dist < best.dist)) best = { kind, label, icon, dist, target };
    };
    for (const b of this.benches) consider('sit', '坐下', 'heart', Math.hypot(px - b.x, pz - b.z) - 0.5, b);
    for (const v of this.vendings) consider('vending', '买汽水', 'coin', Math.hypot(px - v.x, pz - v.z) - 0.5, v);
    for (const p of this.phones) consider('phone', '叫车', 'flag', Math.hypot(px - p.x, pz - p.z) - 0.5, p);
    // nearby pedestrians to talk to
    const peds = game.pedestrians?.list;
    if (peds && game.elapsed >= 1.2) {
      let bp = null, bd = 2.3;
      for (let i = 0; i < peds.length; i++) {
        const p = peds[i];
        if (p.hidden || p.hideNow) continue;
        const d = Math.hypot(px - p.wx, pz - p.wz);
        if (d < bd) {
          const cd = this._talkCd.get(p.item) || 0;
          if (cd > game.elapsed) continue;
          bd = d; bp = p;
        }
      }
      if (bp && !(best && best.dist < bd - 0.4)) consider('talk', '交谈', 'info', bd, bp);
    }
    return best;
  }

  /* --------------------------------- use ----------------------------------- */

  use(prompt) {
    if (!prompt) return false;
    const g = this.game;
    this.cooldown = 0.25;
    switch (prompt.kind) {
      case 'sit': return this.sit(prompt.target);
      case 'vending': return this._useVending(prompt.target);
      case 'phone': return this._usePhone(prompt.target);
      case 'talk': return this._talk(prompt.target);
      default: return false;
    }
  }

  sit(bench) {
    const g = this.game;
    const p = g.player;
    if (p.mode !== 'foot' || p.inside) return false;
    const gy = bench.groundY ?? groundHeightAt(bench.x, bench.z, 0);
    p.sitting = bench;
    p.x = bench.x;
    p.z = bench.z;
    p.yaw = bench.yaw;
    p.speed = 0;
    p.steerVis = 0;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.knockVx = 0;
    p.knockVz = 0;
    p.groundY = gy;
    p.actionCooldown = 0.3;
    g.pelican.root.position.set(p.x, gy, p.z);
    g.pelican.root.rotation.y = p.yaw;
    g.cameraCtrl.resetChase(g._viewState(0, 0), true);
    g.audio.sfxClick();
    g.hud.toast({ title: '坐下歇歇脚', sub: '按 F 或移动键起身', icon: 'heart', variant: 'info', duration: 1400 });
    this.stats.sits++;
    this.log.push({ kind: 'sit', t: +g.elapsed.toFixed(1), x: +bench.x.toFixed(1), z: +bench.z.toFixed(1) });
    return true;
  }

  standUp(silent = false) {
    const g = this.game;
    const p = g.player;
    if (!p.sitting) return false;
    const b = p.sitting;
    p.sitting = null;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    p.x = b.x + fx * 0.95;
    p.z = b.z + fz * 0.95;
    p.groundY = groundHeightAt(p.x, p.z, 0);
    p.speed = 0;
    p.actionCooldown = 0.25;
    g.pelican.root.position.set(p.x, p.groundY, p.z);
    if (!silent) g.audio.sfxClick();
    return true;
  }

  _useVending(v) {
    const g = this.game;
    const p = g.player;
    const now = g.elapsed;
    if ((this._vendingCd.get(v.x + ',' + v.z) || 0) > now) return false;
    this._vendingCd.set(v.x + ',' + v.z, now + 0.8);
    if (!g.economy.spend(8)) {
      g.audio.sfxClick();
      g.hud.toast({ title: '金币不足', sub: '汽水需要 ¥8', icon: 'coin', variant: 'banana', duration: 1400 });
      return false;
    }
    this.stats.sodas++;
    const maxLives = g.maxLives ? g.maxLives() : 3;
    if (p.lives < maxLives) {
      p.lives = Math.min(maxLives, p.lives + 1);
      g.hud.setLives(p.lives, false);
      g.audio.sfxEat();
      g.hud.toast({ title: `咕咚咕咚～ ${v.name}！`, sub: `+1 ❤ · -¥8`, icon: 'heart', variant: 'shield', duration: 1600 });
    } else {
      p.boostCooldown = 0;
      g.audio.sfxPowerUp('boost');
      g.hud.toast({ title: `冰镇${v.name}下肚！`, sub: '精神一振 · 冲刺冷却已清零 · -¥8', icon: 'bolt', variant: 'boost', duration: 1600 });
    }
    g.effects.burst(g._v.hit.set(v.x, (v.groundY || 0) + 1.2, v.z), { count: 8, colors: [0x7be8ff, 0xffffff, 0xffe066], speed: [1.5, 3], up: 2.4, size: [0.1, 0.2], life: [0.3, 0.55], gravity: 4 });
    this.log.push({ kind: 'vending', t: +now.toFixed(1), x: v.x, z: v.z });
    return true;
  }

  _usePhone(phone) {
    const g = this.game;
    const p = g.player;
    const now = g.elapsed;
    if (this.phoneCd > now) {
      g.audio.sfxClick();
      g.hud.toast({ title: '电话占线中…', sub: `稍等 ${Math.ceil(this.phoneCd - now)} 秒再拨`, icon: 'info', variant: 'info', duration: 1200 });
      return false;
    }
    if (!g.economy.spend(5)) {
      g.audio.sfxClick();
      g.hud.toast({ title: '金币不足', sub: '打电话需要 ¥5', icon: 'coin', variant: 'banana', duration: 1400 });
      return false;
    }
    const traffic = g.traffic;
    const graph = traffic?.graph || g.spawn.graph;
    const pt = graph.pickPointNear(p.x, p.z, 10, 22, Math.random, (e, x, z) => {
      if (g.spawn.parkedCars?.hitTest(x, z, 5)) return false;
      for (const c of g.spawn.cars) if (c.active && Math.hypot(c.x - x, c.z - z) < 7) return false;
      return true;
    }, 3.5, 6);
    this.phoneCd = now + 25;
    this.stats.calls++;
    if (pt) {
      const pose = graph.posOnEdge(pt.edge, pt.s, { x: 0, z: 0, yaw: 0 });
      const rec = g.parkedCars.add('taxi', 1, pose.x, pose.z, pose.yaw, { temp: true, summoned: true });
      g.audio.sfxHorn?.(0.18, false, 0, true);
      g.hud.toast({ title: '已叫车！', sub: `出租车正停在 ${Math.round(Math.hypot(pose.x - p.x, pose.z - p.z))} 米外的路边 · -¥5`, icon: 'car', variant: 'boost', duration: 2000 });
      this.log.push({ kind: 'phone', t: +now.toFixed(1), taxi: [pose.x, pose.z], rec: rec?.id });
      return true;
    }
    g.hud.toast({ title: '电话接通了…', sub: '附近没有空的停车位，出租车稍后再来', icon: 'info', variant: 'info', duration: 1600 });
    this.log.push({ kind: 'phone', t: +now.toFixed(1), taxi: null });
    return true;
  }

  _talk(ped) {
    const g = this.game;
    const life = g.cityLife;
    const phase = life?.phase || 'morning';
    const L = this._lines;
    const role = ped.role || 'citizen';
    let pool;
    if (role === 'citizen' && L.citizen[phase]) pool = L.citizen[phase];
    else if (L[role]) pool = L[role];
    else pool = L.citizen[phase] || L.citizen.noon;
    // rain-flavoured opening
    let quote;
    if ((g.sky?.rain || 0) > 0.3 && Math.random() < 0.5) {
      quote = ['这雨说下就下，还好我带了伞。', '雨天路滑，开车和骑车都要慢一点！', '下雨天去餐厅喝碗热汤最舒服了。'][Math.floor(Math.random() * 3)];
    } else {
      quote = pool[Math.floor(Math.random() * pool.length)];
    }
    const hint = Math.random() < 0.3 ? L.hint[Math.floor(Math.random() * L.hint.length)] : null;
    const name = ROLE_LABEL[role] || '路人';
    g.audio.sfxClick();
    g.hud.toast({ title: `${name}：${quote}`, sub: hint ? `小提示：${hint}` : `${name} 朝你友好地点了点头`, icon: 'info', variant: 'info', duration: hint ? 3200 : 2100 });
    ped.chatT = Math.max(ped.chatT || 0, 1.6);
    ped.chatWith = null;
    ped.chatCd = 8;
    ped.yaw = Math.atan2(g.player.x - ped.wx, g.player.z - ped.wz);
    ped.photoT = 0;
    this._talkCd.set(ped.item, g.elapsed + 12);
    this.lastLine = { name, role, quote, hint, t: g.elapsed };
    this.stats.talks++;
    this.log.push({ kind: 'talk', t: +g.elapsed.toFixed(1), role, quote, hint });
    if (this.log.length > 80) this.log.shift();
    return true;
  }

  update(dt, elapsed) {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
    // pulse the vending/phone signs a little at night (emissive material subtle)
  }

  reset() {
    this.cooldown = 0;
    this.phoneCd = 0;
    this._talkCd.clear();
    this._vendingCd.clear();
    this.lastLine = null;
    this.log.length = 0;
    this.stats = { sits: 0, sodas: 0, calls: 0, talks: 0 };
    const p = this.game.player;
    p.sitting = null;
  }
}
