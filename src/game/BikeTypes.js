/**
 * Pelican City Ride 4.0 — ten rideable bicycle types.
 *
 * Every bike has its own stats (cruise / sprint / boost speed, acceleration,
 * steering, jump power & air speed), its own look (frame colours + parts such
 * as basket, fenders, drop bars, pegs, battery, light bar or gold plating) and
 * therefore its own riding feel. `standard` matches the classic 3.x city bike
 * exactly, so the original handling stays the baseline.
 *
 * Pure data module (no THREE / DOM imports) so it can be unit-tested in Node.
 */
export const BIKE_TYPES = {
  standard: {
    id: 'standard', name: '城市单车', short: '单车', desc: '经典城市通勤车：均衡好骑，带车篮与挡泥板',
    base: 7.4, max: 12.8, boost: 17.5, accel: 1.0, turn: 1.95, jump: 9.4, air: 12.4,
    price: 0, colorName: 'teal', icon: 'bike',
    style: {
      frame: 0x12a39c, frameDark: 0x0c7f7b, cream: 0xf7e8c9, saddle: 0x8a5630, saddleDark: 0x6b4024,
      tire: 0x252a33, metal: 0xd6dee8, accent: 0xffb020, grip: 0x8a5630,
      basket: true, fender: true, rack: true, guard: true, gold: false,
    },
  },
  mountain: {
    id: 'mountain', name: '山地自行车', short: '山地', desc: '粗胎避震，转向灵活、跳跃更远，适合穿梭街区',
    base: 6.9, max: 11.8, boost: 16.8, accel: 1.05, turn: 2.12, jump: 10.3, air: 12.9,
    price: 350, colorName: 'coral', icon: 'bike',
    style: {
      frame: 0xf26a3a, frameDark: 0xc44a20, cream: 0x2c3444, saddle: 0x2b3340, saddleDark: 0x1e2530,
      tire: 0x23272f, metal: 0xbfc9d4, accent: 0x59d16b, grip: 0x1f2530,
      fender: false, basket: false, rack: false, guard: false, chunky: true, riser: true, suspension: true, gold: false,
    },
  },
  road: {
    id: 'road', name: '公路自行车', short: '公路', desc: '细胎弯把，极速出色但转向与跳跃偏弱',
    base: 8.4, max: 14.6, boost: 19.4, accel: 1.05, turn: 1.78, jump: 8.6, air: 11.6,
    price: 650, colorName: 'blue', icon: 'bike',
    style: {
      frame: 0xe23b4c, frameDark: 0xb02436, cream: 0xf2f4f7, saddle: 0x22262e, saddleDark: 0x15181e,
      tire: 0x1d2128, metal: 0xe6ecf2, accent: 0xffffff, grip: 0x22262e,
      fender: false, basket: false, rack: false, guard: false, dropBar: true, slim: true, gold: false,
    },
  },
  bmx: {
    id: 'bmx', name: 'BMX 小轮车', short: 'BMX', desc: '小轮宽把带脚踏钉：转向最灵活、加速迅猛，适合特技',
    base: 6.8, max: 11.4, boost: 16.2, accel: 1.4, turn: 2.5, jump: 10.6, air: 13.3,
    price: 480, colorName: 'yellow', icon: 'bike',
    style: {
      frame: 0xffc93c, frameDark: 0xe0a010, cream: 0x2c3444, saddle: 0x23272f, saddleDark: 0x15181e,
      tire: 0x23272f, metal: 0xcfd8e3, accent: 0xff5a3c, grip: 0x23272f,
      fender: false, basket: false, rack: false, guard: false, pegs: true, riser: true, smallWheels: true, gold: false,
    },
  },
  retro: {
    id: 'retro', name: '复古自行车', short: '复古', desc: '奶油白车身 + 大藤篮 + 白边胎，悠然自得的城市漫游车',
    base: 7.2, max: 12.2, boost: 17.0, accel: 0.95, turn: 2.0, jump: 9.4, air: 12.4,
    price: 520, colorName: 'green', icon: 'bike',
    style: {
      frame: 0x6fcf9a, frameDark: 0x3d9a6a, cream: 0xfff6e2, saddle: 0x9a5f33, saddleDark: 0x74441f,
      tire: 0x2a2f38, metal: 0xe9eef3, accent: 0xff8a5c, grip: 0x9a5f33,
      basket: true, bigBasket: true, fender: true, rack: true, guard: true, whitewall: true, sweptBar: true, gold: false,
    },
  },
  electric: {
    id: 'electric', name: '电动自行车', short: '电动', desc: '电池助力：起步加速最快、巡航速度高，但跳跃一般',
    base: 9.2, max: 13.6, boost: 18.4, accel: 1.55, turn: 1.9, jump: 8.8, air: 11.8,
    price: 980, colorName: 'blue', icon: 'bolt',
    style: {
      frame: 0xf2f5f8, frameDark: 0x2f7fd6, cream: 0x2f7fd6, saddle: 0x2b3340, saddleDark: 0x1c222c,
      tire: 0x242830, metal: 0xd6dee8, accent: 0x39d98a, grip: 0x2b3340,
      fender: true, basket: false, rack: true, battery: true, headlight: true, gold: false,
    },
  },
  racing: {
    id: 'racing', name: '赛车自行车', short: '赛车', desc: '碳纤维封闭轮 + 霓虹涂装：最高极速与冲刺，操控偏硬核',
    base: 8.8, max: 15.6, boost: 20.8, accel: 1.15, turn: 1.72, jump: 8.4, air: 11.4,
    price: 1500, colorName: 'purple', icon: 'bolt',
    style: {
      frame: 0x22262e, frameDark: 0x7a3cff, cream: 0x7a3cff, saddle: 0x15181e, saddleDark: 0x0d0f13,
      tire: 0x171a20, metal: 0x9aa6b8, accent: 0x39e6ff, grip: 0x15181e,
      fender: false, basket: false, rack: false, guard: false, dropBar: true, discRear: true, slim: true, gold: false,
    },
  },
  police: {
    id: 'police', name: '警用自行车', short: '警用', desc: '巡逻专用：白蓝涂装、红蓝警灯，稳定高速、操控可靠',
    base: 8.0, max: 13.4, boost: 18.6, accel: 1.1, turn: 2.05, jump: 9.2, air: 12.6,
    price: 1150, colorName: 'blue', icon: 'shield',
    style: {
      frame: 0xf3f7fc, frameDark: 0x1f5fc0, cream: 0x1f5fc0, saddle: 0x1e2530, saddleDark: 0x141a22,
      tire: 0x23272f, metal: 0xd6dee8, accent: 0xff3b30, grip: 0x1e2530,
      fender: true, rack: true, lightbar: true, guard: true, gold: false,
    },
  },
  stunt: {
    id: 'stunt', name: '特技自行车', short: '特技', desc: '高把 + 脚踏钉 + 强化车架：跳跃最高、空中速度最快，适合飞越',
    base: 6.6, max: 11.8, boost: 16.8, accel: 1.35, turn: 2.35, jump: 11.2, air: 13.9,
    price: 820, colorName: 'purple', icon: 'sparkles',
    style: {
      frame: 0xd44bff, frameDark: 0x7a2ce0, cream: 0xffe066, saddle: 0x2b2238, saddleDark: 0x1c1526,
      tire: 0x23272f, metal: 0xd6dee8, accent: 0xffe066, grip: 0x2b2238,
      fender: false, basket: false, rack: false, guard: false, pegs: true, riser: true, tallBar: true, decal: true, gold: false,
    },
  },
  golden: {
    id: 'golden', name: '黄金自行车', short: '黄金', desc: '传说中的纯金座驾：全属性顶尖，骑上它整条街都在发光',
    base: 9.0, max: 15.0, boost: 20.2, accel: 1.3, turn: 2.25, jump: 10.8, air: 13.6,
    price: 0, special: true, colorName: 'gold', icon: 'trophy',
    style: {
      frame: 0xf7c948, frameDark: 0xc9901a, cream: 0xfff1b8, saddle: 0x8a5a14, saddleDark: 0x5e3c0c,
      tire: 0x2a2418, metal: 0xffe27a, accent: 0xffffff, grip: 0x6e4a12,
      fender: true, basket: true, rack: true, guard: true, gold: true, sparkle: true,
    },
  },
};

export const BIKE_ORDER = ['standard', 'mountain', 'road', 'bmx', 'retro', 'electric', 'racing', 'police', 'stunt', 'golden'];

export const BIKE_BY_ID = BIKE_TYPES;

/** Shop bikes (everything except the hidden golden bike). */
export const BIKE_SHOP_ORDER = BIKE_ORDER.filter((id) => !BIKE_TYPES[id].special);

export function bikeType(id) {
  return BIKE_TYPES[id] || BIKE_TYPES.standard;
}

/**
 * 4.5 — bicycle upgrade system: 3 lines × 3 levels, bought per bike type.
 * Each level multiplies the matching resolved stats; `costs[i]` is the price
 * of going from level i to i + 1.
 */
export const BIKE_UPGRADE_MAX = 3;

export const BIKE_UPGRADES = {
  frame: {
    id: 'frame', key: 'frame', name: '轻量车架',
    desc: '轻量化车架：每级极速、冲刺与巡航速度 +5%',
    perLevel: '极速 / 冲刺 / 巡航 +5%',
    max: 3, costs: [120, 240, 420], icon: 'bolt', color: '#ffd447',
  },
  tires: {
    id: 'tires', key: 'tires', name: '抓地轮胎',
    desc: '高抓地胎面：每级转向操控 +6%',
    perLevel: '转向操控 +6%',
    max: 3, costs: [100, 200, 360], icon: 'shield', color: '#39d98a',
  },
  fork: {
    id: 'fork', key: 'fork', name: '特技避震前叉',
    desc: '特技避震前叉：每级跳跃 +6%、空中速度 +5%',
    perLevel: '跳跃 +6% · 空中速度 +5%',
    max: 3, costs: [110, 220, 380], icon: 'sparkles', color: '#7ad7ff',
  },
};

export const BIKE_UPGRADE_ORDER = ['frame', 'tires', 'fork'];

const clampLevel = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(BIKE_UPGRADE_MAX, n)) : 0;
};

/** Coerce an arbitrary upgrade record into `{ frame, tires, fork }` clamped to 0..3. */
export function normalizeBikeUpgrades(u) {
  const src = u && typeof u === 'object' && !Array.isArray(u) ? u : {};
  return {
    frame: clampLevel(src.frame),
    tires: clampLevel(src.tires),
    fork: clampLevel(src.fork),
  };
}

/** Upgrade levels for one bike type out of the profile map `bikes.upgrades[typeId]`. */
export function bikeUpgradeLevels(upgrades, typeId) {
  const map = upgrades && typeof upgrades === 'object' && !Array.isArray(upgrades) ? upgrades : {};
  return normalizeBikeUpgrades(map[typeId]);
}

/**
 * Apply per-bike stats + progression skill multipliers + owned bike upgrades
 * into the effective values used by the player physics.
 *
 * `upgrades` is the optional per-bike record `{ frame, tires, fork }` (levels
 * 0..3, clamped); omitting it keeps the pre-4.5 behaviour exactly.
 */
export function resolveBikeStats(typeId, mods = {}, upgrades = {}) {
  const t = bikeType(typeId);
  const m = mods || {};
  const up = normalizeBikeUpgrades(upgrades);
  const upFrame = 1 + 0.05 * up.frame;
  const upTires = 1 + 0.06 * up.tires;
  const upForkJump = 1 + 0.06 * up.fork;
  const upForkAir = 1 + 0.05 * up.fork;
  const spdMul = (m.bikeSpeedMul ?? 1) * upFrame;
  const turnMul = (m.bikeTurnMul ?? 1) * upTires;
  const jumpMul = (m.bikeJumpMul ?? 1) * (m.jumpMul ?? 1) * upForkJump;
  const airMul = (m.airMul ?? 1) * (m.bikeJumpMul ?? 1) * upForkAir;
  return {
    id: t.id,
    name: t.name,
    base: t.base * spdMul,
    max: t.max * spdMul,
    boost: t.boost * spdMul,
    accel: t.accel,
    turn: t.turn * turnMul,
    jump: t.jump * jumpMul,
    air: t.air * airMul,
  };
}

/** Ordered list for collection book progress. */
export function bikeCollectionProgress(ownedList = []) {
  const set = new Set(ownedList);
  return { count: BIKE_ORDER.filter((id) => set.has(id)).length, total: BIKE_ORDER.length };
}
