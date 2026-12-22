/**
 * Pelican City Ride 4.0 — achievements (探索 / 驾驶 / 骑行 / 战斗 / 收集 / 任务 / 隐藏).
 *
 * Each achievement listens to a gameplay event (or a polled economy metric):
 *   metric 'sum'  → progress accumulates (`notify(event, value)`)
 *   metric 'max'  → progress keeps the highest value seen (`notify` / polled)
 *   metric 'flag' → progress becomes 1 once the event happens
 * Definitions & manager logic are plain JS (unit-testable without THREE / DOM).
 */
export const ACH_CATEGORIES = {
  explore: { label: '探索', color: '#22d3ee' },
  drive: { label: '驾驶', color: '#facc15' },
  riding: { label: '骑行', color: '#a78bfa' },
  combat: { label: '战斗', color: '#ff6b6b' },
  collect: { label: '收集', color: '#ff9f43' },
  mission: { label: '任务', color: '#4ade80' },
  job: { label: '职业', color: '#fb7185' },
  stunt: { label: '特技', color: '#fb923c' },
  fun: { label: '休闲', color: '#f9a8d4' },
  story: { label: '章节', color: '#fde047' },
  hidden: { label: '隐藏', color: '#f472b6' },
};

const A = (id, cat, name, desc, event, target, opts = {}) => ({
  id, cat, name, desc, event, target,
  metric: opts.metric || (target === 1 ? 'flag' : 'sum'),
  hidden: Boolean(opts.hidden),
  reward: { coins: opts.coins ?? 40, xp: opts.xp ?? 25, sp: opts.sp ?? 0 },
  icon: opts.icon || 'trophy',
});

export const ACHIEVEMENTS = [
  /* ------------------------------ 探索 explore ----------------------------- */
  A('exp_street', 'explore', '初次上街', '步行累计 100 米', 'walkDist', 100, { coins: 30, xp: 20, icon: 'flag' }),
  A('exp_walker', 'explore', '城市漫步', '步行累计 2000 米', 'walkDist', 2000, { coins: 80, xp: 60 }),
  A('exp_cross10', 'explore', '十字路口猎人', '累计发现 10 个路口或环城入口', 'visited', 10, { metric: 'max', coins: 70, xp: 50 }),
  A('exp_cross53', 'explore', '全城地图大师', '发现全部 53 个路口与环城入口', 'visited', 53, { metric: 'max', coins: 250, xp: 200, sp: 1 }),
  A('exp_harbor', 'explore', '海港来客', '第一次踏入东侧海港新区', 'visitHarbor', 1, { coins: 40, xp: 30 }),
  A('exp_beach', 'explore', '沙滩假日', '到访阳光沙滩', 'visitBeach', 1, { coins: 40, xp: 30 }),
  A('exp_landmarks', 'explore', '城市打卡王', '到访 8 处不同地标（公园、球场、影院、沙滩、码头、灯塔、隧道、海港）', 'landmarkKinds', 8, { metric: 'max', coins: 160, xp: 110 }),
  A('exp_nightowl', 'explore', '深夜观察员', '凌晨 0–4 点仍在城市街头游荡', 'nightOwl', 1, { hidden: true, coins: 60, xp: 40 }),

  /* ------------------------------- 驾驶 drive ------------------------------ */
  A('drv_firstcar', 'drive', '第一辆车', '第一次坐进驾驶座', 'carEnter', 1, { coins: 30, xp: 20, icon: 'car' }),
  A('drv_speed50', 'drive', '公路飞驰', '驾车时速达到 50 km/h', 'speedCar', 50, { metric: 'max', coins: 60, xp: 40, icon: 'gauge' }),
  A('drv_speed65', 'drive', '极速狂飙', '驾车时速达到 65 km/h', 'speedCar', 65, { metric: 'max', coins: 120, xp: 90, icon: 'gauge' }),
  A('drv_drift200', 'drive', '漂移新星', '累计漂移积分达到 200', 'drift', 200, { coins: 60, xp: 45 }),
  A('drv_drift1500', 'drive', '漂移大师', '累计漂移积分达到 1500', 'drift', 1500, { coins: 180, xp: 140 }),
  A('drv_fly1', 'drive', '飞越达人', '骑自行车飞跃一辆汽车 1 次', 'flyover', 1, { coins: 50, xp: 35 }),
  A('drv_fly5', 'drive', '飞越狂人', '骑自行车飞跃汽车 5 次', 'flyover', 5, { coins: 140, xp: 100 }),
  A('drv_dist3000', 'drive', '长途司机', '驾车累计行驶 3000 米', 'driveDist', 3000, { coins: 100, xp: 80 }),
  A('drv_night800', 'drive', '夜行者', '夜间驾车累计行驶 800 米', 'nightDrive', 800, { coins: 90, xp: 70 }),
  A('drv_cars3', 'drive', '车库收藏家', '车库里拥有 3 辆不同类型的汽车', 'ownedCars', 3, { metric: 'max', coins: 150, xp: 90 }),

  /* ------------------------------ 骑行 riding ------------------------------ */
  A('rid_500', 'riding', '单车少年', '骑自行车累计行驶 500 米', 'bikeDist', 500, { coins: 40, xp: 30, icon: 'bike' }),
  A('rid_5000', 'riding', '骑行达人', '骑自行车累计行驶 5000 米', 'bikeDist', 5000, { coins: 130, xp: 100, icon: 'bike' }),
  A('rid_air12', 'riding', '腾空时刻', '骑自行车腾空累计 12 秒', 'airTime', 12, { coins: 90, xp: 60 }),
  A('rid_jumps20', 'riding', '空中飞人', '骑自行车跳跃 20 次', 'bikeJump', 20, { coins: 80, xp: 55 }),
  A('rid_speed55', 'riding', '极速单车', '骑车时速达到 55 km/h', 'bikeSpeed', 55, { metric: 'max', coins: 100, xp: 70, icon: 'gauge' }),

  /* ------------------------------ 战斗 combat ------------------------------ */
  A('cmb_ko1', 'combat', '初试拳脚', '击倒 1 个街头混混', 'ko', 1, { coins: 40, xp: 25, icon: 'fist' }),
  A('cmb_ko10', 'combat', '街头清道夫', '累计击倒 10 个混混', 'ko', 10, { coins: 140, xp: 100, icon: 'fist' }),
  A('cmb_punch50', 'combat', '拳拳到肉', '出拳命中 50 次（混混、路人或车辆）', 'punchHit', 50, { coins: 100, xp: 80, icon: 'fist' }),
  A('cmb_wanted1', 'combat', '警笛初响', '第一次被通缉', 'wanted', 1, { metric: 'max', coins: 40, xp: 25, icon: 'star' }),
  A('cmb_wanted3', 'combat', '通缉要犯', '通缉等级达到 ★★★', 'wanted', 3, { metric: 'max', coins: 100, xp: 80, icon: 'star' }),
  A('cmb_wanted5', 'combat', '五星通缉', '通缉等级达到 ★★★★★', 'wanted', 5, { metric: 'max', coins: 220, xp: 180, icon: 'star' }),
  A('cmb_escape1', 'combat', '甩掉尾巴', '第一次成功解除通缉', 'escaped', 1, { coins: 60, xp: 45, icon: 'check' }),
  A('cmb_escape5', 'combat', '逃脱大师', '累计解除通缉 5 次', 'escaped', 5, { coins: 180, xp: 140, icon: 'check' }),
  // 4.7 melee weapons
  A('cmb_armory', 'combat', '军火库', '拥有 3 件近战武器（棒球棍 / 撬棍 / 电击棍）', 'weaponBuy', 3, { coins: 160, xp: 110, icon: 'bat' }),
  A('cmb_bat', 'combat', '棍法初成', '用棒球棍击倒 1 个街头混混', 'koBat', 1, { coins: 60, xp: 40, icon: 'bat' }),
  A('cmb_crowbar', 'combat', '撬棍大师', '用撬棍击倒 5 个街头混混', 'koCrowbar', 5, { coins: 150, xp: 110, icon: 'crowbar' }),
  A('cmb_rod', 'combat', '电光火石', '用电击棍击倒 1 个街头混混', 'koRod', 1, { coins: 80, xp: 50, icon: 'bolt' }),
  // 4.8 slingshot, full armory & shield absorption
  A('cmb_sling1', 'combat', '弹弓初体验', '用弹弓击倒 1 个街头混混', 'koSlingshot', 1, { coins: 60, xp: 40, icon: 'slingshot' }),
  A('cmb_sling10', 'combat', '弹弓达人', '用弹弓击倒 10 个街头混混', 'koSlingshot', 10, { coins: 180, xp: 130, icon: 'slingshot' }),
  A('cmb_all_weapons', 'combat', '武器收藏家', '拥有全部 5 件可购买武器（棒球棍 / 弹弓 / 撬棍 / 回旋镖 / 电击棍）', 'weaponBuy', 5, { coins: 220, xp: 160, icon: 'trophy' }),
  A('cmb_shield100', 'combat', '铜墙铁壁', '用护盾累计吸收 100 点伤害', 'shieldAbsorb', 100, { coins: 150, xp: 100, icon: 'shield' }),
  // 4.9 weapon upgrades + five-star escape
  A('cmb_wpn_up1', 'combat', '武器强化', '完成 1 次武器强化', 'weaponUpgrade', 1, { coins: 60, xp: 40, icon: 'wrench' }),
  A('cmb_wpn_up9', 'combat', '神兵利器', '累计完成 9 次武器强化', 'weaponUpgrade', 9, { coins: 220, xp: 160, sp: 1, icon: 'trophy' }),
  A('cmb_escape5star', 'combat', '五星逃脱', '在 ★★★★★ 通缉下成功脱身', 'escaped5', 1, { coins: 260, xp: 200, sp: 1, icon: 'star' }),
  // 4.10 boomerang
  A('cmb_boom1', 'combat', '回旋镖初体验', '用回旋镖击倒 1 个街头混混', 'koBoomerang', 1, { coins: 70, xp: 45, icon: 'boomerang' }),
  A('cmb_boom10', 'combat', '回旋镖达人', '用回旋镖击倒 10 个街头混混', 'koBoomerang', 10, { coins: 200, xp: 150, icon: 'boomerang' }),

  /* ------------------------------ 收集 collect ----------------------------- */
  A('col_fish10', 'collect', '小鱼收集者', '累计收集 10 条鱼', 'fish', 10, { coins: 40, xp: 25, icon: 'fish' }),
  A('col_fish100', 'collect', '鱼类收藏家', '累计收集 100 条鱼', 'fish', 100, { coins: 150, xp: 110, icon: 'fish' }),
  A('col_gold5', 'collect', '金鱼猎手', '捕获 5 条金鱼', 'goldenFish', 5, { coins: 80, xp: 60, icon: 'fish' }),
  A('col_special1', 'collect', '稀有发现', '捕获 1 条稀有鱼王', 'specialFish', 1, { coins: 90, xp: 70, icon: 'fish' }),
  A('col_chest1', 'collect', '寻宝新人', '打开 1 个隐藏宝箱', 'chest', 1, { coins: 50, xp: 35, icon: 'trophy' }),
  A('col_chest8', 'collect', '宝箱猎人', '打开全部 8 个隐藏宝箱', 'chest', 8, { coins: 240, xp: 180, sp: 1, icon: 'trophy' }),
  A('col_souv1', 'collect', '纪念品新人', '收集 1 件城市纪念品', 'souvenir', 1, { coins: 40, xp: 30 }),
  A('col_souv10', 'collect', '城市记忆', '集齐全部 10 件城市纪念品', 'souvenir', 10, { coins: 260, xp: 190, sp: 1 }),
  A('col_specialveh', 'collect', '隐藏座驾', '发现任意一辆特殊载具', 'specialVehicle', 1, { coins: 100, xp: 70 }),
  A('col_bikes5', 'collect', '单车收藏家', '单车行拥有 5 种不同自行车', 'ownedBikes', 5, { metric: 'max', coins: 130, xp: 90, icon: 'bike' }),
  A('col_bikes10', 'collect', '单车行老板', '集齐全部 10 种自行车', 'ownedBikes', 10, { metric: 'max', coins: 350, xp: 260, sp: 1, icon: 'bike' }),
  A('col_bike_up1', 'collect', '改装学徒', '完成 1 次自行车改装', 'bikeUpgrade', 1, { coins: 60, xp: 40, icon: 'wrench' }),
  A('col_bike_up9', 'collect', '改装大师', '累计完成 9 次自行车改装', 'bikeUpgrade', 9, { coins: 200, xp: 150, sp: 1, icon: 'wrench' }),

  /* ------------------------------ 任务 mission ----------------------------- */
  A('mis_first', 'mission', '初来乍到', '完成 1 个城市任务', 'mission', 1, { coins: 50, xp: 35, icon: 'flag' }),
  A('mis_ten', 'mission', '城市之星', '累计完成 10 个任务', 'mission', 10, { coins: 200, xp: 160, icon: 'flag' }),
  A('mis_race1', 'mission', '竞速新人', '完成 1 场正式比赛', 'raceFinish', 1, { coins: 60, xp: 45, icon: 'flag' }),
  A('mis_racewin1', 'mission', '城市冠军', '在任意比赛中夺得第 1 名', 'raceWin', 1, { coins: 120, xp: 90, icon: 'trophy' }),
  A('mis_racewin3', 'mission', '三冠王', '累计赢得 3 场比赛', 'raceWin', 3, { coins: 220, xp: 170, icon: 'trophy' }),
  A('mis_racekinds', 'mission', '全能车手', '在 3 种不同类型的比赛中夺冠', 'raceKinds', 3, { metric: 'max', coins: 260, xp: 200, sp: 1, icon: 'trophy' }),
  A('mis_level5', 'mission', '成长之路', '角色等级达到 Lv.5', 'level', 5, { metric: 'max', coins: 80, xp: 0, icon: 'star' }),
  A('mis_level10', 'mission', '城市传奇', '角色等级达到 Lv.10', 'level', 10, { metric: 'max', coins: 200, xp: 0, icon: 'star' }),

  /* ------------------------------ 职业 job (4.1) --------------------------- */
  A('job_taxi1', 'job', '出租车新星', '完成 1 次出租车载客', 'taxiFare', 1, { coins: 50, xp: 40, icon: 'car' }),
  A('job_taxi8', 'job', '金牌司机', '累计完成 8 次出租车载客', 'taxiFare', 8, { coins: 200, xp: 150, sp: 1, icon: 'car' }),
  A('job_del1', 'job', '配送新手', '完成 1 单快递配送', 'deliveryDone', 1, { coins: 50, xp: 40, icon: 'bolt' }),
  A('job_del8', 'job', '闪送之王', '累计完成 8 单快递配送', 'deliveryDone', 8, { coins: 200, xp: 150, sp: 1, icon: 'bolt' }),
  A('job_combo5', 'job', '连击达人', '快递配送连击达到 5 连', 'deliveryCombo', 5, { metric: 'max', coins: 150, xp: 110, icon: 'sparkles' }),

  /* ------------------------------ 特技 stunt (4.2) -------------------------- */
  A('st_first', 'stunt', '特技首秀', '完成 1 次空中特技（转体或后空翻）', 'stunt', 1, { coins: 50, xp: 40, icon: 'bolt' }),
  A('st_combo2', 'stunt', '连招高手', '单次落地完成 2 个特技动作', 'stuntCombo', 2, { metric: 'max', coins: 90, xp: 70, icon: 'sparkles' }),
  A('st_spin10', 'stunt', '旋转陀螺', '累计完成 10 次 360° 转体', 'stuntSpin', 10, { coins: 110, xp: 85, icon: 'restart' }),
  A('st_flip5', 'stunt', '后空翻达人', '累计完成 5 次后空翻', 'stuntFlip', 5, { coins: 120, xp: 90, icon: 'star' }),
  A('st_master', 'stunt', '街头特技王', '累计完成 30 个特技动作', 'stunt', 30, { coins: 240, xp: 180, sp: 1, icon: 'trophy' }),
  // 4.7 beach stunt combo challenge
  A('st_challenge', 'stunt', '特技挑战者', '完成 1 次海滩特技挑战', 'stuntChallenge', 1, { coins: 80, xp: 60, icon: 'sparkles' }),
  A('st_challenge_gold', 'stunt', '金牌特技王', '在海滩特技挑战中拿到金牌（32 分）', 'stuntChallengeGold', 1, { coins: 200, xp: 150, sp: 1, icon: 'trophy' }),
  // 4.8 three-site stunt challenges
  A('st_challenge_3', 'stunt', '特技挑战常客', '累计完成 3 次特技挑战（任意站点）', 'stuntChallenge', 3, { coins: 140, xp: 100, icon: 'medal' }),
  A('st_challenge_all', 'stunt', '三地挑战王', '完成沙滩 / 码头 / 球场三处特技挑战', 'stuntChallengeAll', 1, { coins: 300, xp: 220, sp: 1, icon: 'crown' }),
  // 4.10 daily stunt challenge
  A('st_daily1', 'stunt', '每日挑战', '完成 1 次每日特技挑战', 'dailyChallenge', 1, { coins: 80, xp: 50, icon: 'medal' }),
  A('st_daily7', 'stunt', '七日连胜', '累计完成 7 次每日特技挑战', 'dailyChallenge', 7, { coins: 260, xp: 200, sp: 1, icon: 'crown' }),
  // 4.11 daily stunt challenge streaks (max consecutive days)
  A('st_streak3', 'stunt', '连战连捷', '每日特技挑战连续完成 3 天', 'dailyStreak', 3, { metric: 'max', coins: 120, xp: 80, icon: 'medal' }),
  A('st_streak7', 'stunt', '一周不辍', '每日特技挑战连续完成 7 天', 'dailyStreak', 7, { metric: 'max', coins: 300, xp: 220, sp: 1, icon: 'crown' }),
  // 4.13 weekly stunt challenge completions
  A('st_weekly1', 'stunt', '周挑战先锋', '完成 1 次每周特技挑战', 'weeklyChallenge', 1, { coins: 180, xp: 120, icon: 'medal' }),
  A('st_weekly4', 'stunt', '周挑战达人', '累计完成 4 次每周特技挑战', 'weeklyChallenge', 4, { coins: 380, xp: 260, sp: 1, icon: 'crown' }),

  /* ------------------------------ 休闲 fun (4.2) ----------------------------- */
  A('fun_ferris', 'fun', '云端眺望', '乘坐一次海滨嘉年华的摩天轮', 'ferrisRide', 1, { coins: 50, xp: 35, icon: 'trophy' }),
  A('fun_carousel', 'fun', '旋转木马', '乘坐一次旋转木马', 'carouselRide', 1, { coins: 40, xp: 30, icon: 'sparkles' }),
  A('fun_snack', 'fun', '嘉年华小吃货', '在嘉年华摊位买一份小吃', 'carnivalSnack', 1, { coins: 40, xp: 25, icon: 'heart' }),
  A('fun_draw', 'fun', '幸运之手', '在嘉年华幸运抽奖摊抽奖 1 次', 'carnivalDraw', 1, { coins: 40, xp: 30, icon: 'sparkles' }),
  A('fun_grand', 'fun', '头奖传说', '在幸运抽奖中抽中嘉年华头奖', 'carnivalGrand', 1, { coins: 120, xp: 80, icon: 'crown' }),
  A('fun_ferris_fw', 'fun', '夜空中最亮的星', '夜晚乘坐摩天轮时欣赏一场烟花', 'ferrisFireworks', 1, { coins: 80, xp: 60, icon: 'sparkles' }),
  // 4.7 carnival ring toss
  A('fun_rings', 'fun', '套圈新人', '在海滨嘉年华玩 1 次幸运套圈', 'ringTossPlay', 1, { coins: 50, xp: 35, icon: 'sparkles' }),
  A('fun_rings3', 'fun', '三环全中', '在幸运套圈单局套中全部 3 个圈', 'ringTossAll', 1, { coins: 120, xp: 80, icon: 'trophy' }),
  // 4.8 lucky draw regular & perfect ring toss trio
  A('fun_draw10', 'fun', '抽奖常客', '累计在幸运抽奖摊抽奖 10 次', 'carnivalDraw', 10, { coins: 120, xp: 90, icon: 'sparkles' }),
  A('fun_ring_perfect', 'fun', '完美三连', '在幸运套圈单局投出 3 个完美套圈', 'ringTossPerfect3', 1, { coins: 160, xp: 110, icon: 'trophy' }),

  /* ------------------------------ 章节 story (4.2) --------------------------- */
  A('story_ch1', 'story', '城市新人', '完成第 1 章「新手上路」', 'chapter', 1, { coins: 80, xp: 40, icon: 'flag' }),
  A('story_all', 'story', '港城传说', '完成全部 6 个城市章节', 'chapter', 6, { coins: 350, xp: 260, sp: 1, icon: 'trophy' }),
  A('story_challenge', 'story', '港城传奇', '完成挑战周目「传奇挑战」', 'challengeDone', 1, { coins: 300, xp: 250, sp: 1, icon: 'crown' }),

  /* ------------------------------ 隐藏 hidden ------------------------------ */
  A('hid_golden', 'hidden', '黄金骑士', '解锁并骑上传说中的黄金自行车', 'rideGolden', 1, { hidden: true, coins: 120, xp: 90, icon: 'trophy' }),
  A('hid_storm', 'hidden', '风暴骑士', '在雷暴天气中开车狂飙', 'stormDrive', 1, { hidden: true, coins: 80, xp: 60, icon: 'bolt' }),
  A('hid_pier', 'hidden', '码头尽头的秘密', '走到木栈码头的最深处', 'visitPier', 1, { hidden: true, coins: 60, xp: 40, icon: 'flag' }),
  A('hid_swim', 'hidden', '泳者', '跳进东侧大海里畅游一番', 'swim', 1, { hidden: true, coins: 60, xp: 40, icon: 'fish' }),
  A('hid_spender', 'hidden', '挥金如土', '累计消费 5000 金币', 'spent', 5000, { metric: 'max', hidden: true, coins: 150, xp: 100, icon: 'coin' }),
];

export const ACHIEVEMENT_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

/* ------------------------- 4.17 achievement points & ranks ------------------------- */

/** 4.17: points awarded per unlocked achievement. */
export const ACHIEVEMENT_POINTS_PER = 10;

/**
 * 4.17: medal ladder (fixed unlock thresholds). The final `legend` tier uses
 * `total` (default `ACHIEVEMENTS.length` = 103) as its threshold instead of
 * the `min` listed here; see `achievementRank`.
 */
export const ACHIEVEMENT_RANKS = Object.freeze([
  Object.freeze({ id: 'rookie', label: '新手', min: 0 }),
  Object.freeze({ id: 'bronze', label: '铜牌', min: 10 }),
  Object.freeze({ id: 'silver', label: '银牌', min: 30 }),
  Object.freeze({ id: 'gold', label: '金牌', min: 60 }),
  Object.freeze({ id: 'platinum', label: '白金', min: 90 }),
  Object.freeze({ id: 'legend', label: '传奇', min: 103 }),
]);

/** Sanitise an unlocked count: finite number → floor ≥ 0, anything else → 0. */
function sanitizeUnlockedCount(unlocked) {
  return typeof unlocked === 'number' && Number.isFinite(unlocked) ? Math.max(0, Math.floor(unlocked)) : 0;
}

/**
 * 4.17: achievement points — 10 points per unlocked achievement (integer).
 * Invalid / negative / non-finite input returns 0.
 * @param {number} unlocked
 * @returns {number}
 */
export function achievementPoints(unlocked) {
  return sanitizeUnlockedCount(unlocked) * ACHIEVEMENT_POINTS_PER;
}

/**
 * 4.17: medal rank for an unlocked achievement count.
 * Ladder: 新手 0 / 铜牌 10 / 银牌 30 / 金牌 60 / 白金 90 / 传奇 `total`
 * (default `ACHIEVEMENTS.length` = 103). Intermediate thresholds at or above
 * the legend threshold are dropped so the ladder always stays strictly rising.
 * Returns `{ id, label, min, next, progress01, nextId, nextLabel }`:
 *   - `min` is the unlock count required for the current rank
 *   - `next` is the next rank's required unlock count, or null at max rank
 *   - `progress01` is progress (0..1) from the current rank toward `next`
 *     (1 when at max rank)
 * Invalid / negative `unlocked` counts as 0; invalid `total` falls back to
 * `ACHIEVEMENTS.length`.
 * @param {number} unlocked
 * @param {number} [total]
 */
export function achievementRank(unlocked, total = ACHIEVEMENTS.length) {
  const count = sanitizeUnlockedCount(unlocked);
  const totalRaw = typeof total === 'number' && Number.isFinite(total) ? Math.floor(total) : 0;
  const totalN = totalRaw > 0 ? totalRaw : ACHIEVEMENTS.length;
  const legendMin = Math.max(1, totalN);
  const ladder = [];
  for (const r of ACHIEVEMENT_RANKS) {
    if (r.id === 'legend') continue;
    if (r.id === 'rookie' || r.min < legendMin) ladder.push({ id: r.id, label: r.label, min: r.min });
  }
  ladder.push({ id: 'legend', label: '传奇', min: legendMin });
  let idx = 0;
  for (let i = 0; i < ladder.length; i++) {
    if (count >= ladder[i].min) idx = i;
  }
  const cur = ladder[idx];
  const nxt = idx + 1 < ladder.length ? ladder[idx + 1] : null;
  const progress01 = nxt
    ? Math.min(1, Math.max(0, (count - cur.min) / Math.max(1, nxt.min - cur.min)))
    : 1;
  return {
    id: cur.id,
    label: cur.label,
    min: cur.min,
    next: nxt ? nxt.min : null,
    progress01,
    nextId: nxt ? nxt.id : null,
    nextLabel: nxt ? nxt.label : null,
  };
}

/** Pure helper: compute the next progress value for an achievement record. */
export function advanceProgress(def, current, value) {
  const cur = Number.isFinite(current) ? current : 0;
  const v = Number(value) || 0;
  if (def.metric === 'sum') return Math.min(def.target, cur + v);
  if (def.metric === 'max') return Math.max(cur, v);
  return Math.max(cur, v >= 1 ? 1 : 0); // flag
}

export class AchievementsManager {
  constructor(game) {
    this.game = game;
    this.eco = game.economy;
    this._byEvent = new Map();
    for (const def of ACHIEVEMENTS) {
      let arr = this._byEvent.get(def.event);
      if (!arr) { arr = []; this._byEvent.set(def.event, arr); }
      arr.push(def);
    }
    this._pollT = 0;
    this._recent = []; // unlock history (debug / tests)
  }

  get data() { return this.eco.data.achievements; }

  record(id) {
    let rec = this.data[id];
    if (!rec) { rec = { progress: 0, unlocked: false }; this.data[id] = rec; }
    return rec;
  }

  progressOf(id) { return this.data[id]?.progress || 0; }
  isUnlocked(id) { return Boolean(this.data[id]?.unlocked); }
  unlockedCount() { return ACHIEVEMENTS.reduce((n, a) => n + (this.isUnlocked(a.id) ? 1 : 0), 0); }

  /** Feed a gameplay event into every achievement listening to it. */
  notify(event, value = 1) {
    const defs = this._byEvent.get(event);
    if (!defs) return;
    for (const def of defs) this._apply(def, value);
  }

  _apply(def, value) {
    const rec = this.record(def.id);
    if (rec.unlocked) return;
    rec.progress = advanceProgress(def, rec.progress, value);
    if (rec.progress >= def.target) this._unlock(def, rec);
  }

  _unlock(def, rec) {
    rec.unlocked = true;
    rec.progress = def.target;
    rec.t = Math.round((this.game.elapsed || 0) * 10) / 10;
    this._recent.push(def.id);
    if (this._recent.length > 30) this._recent.shift();
    // rewards: coins + XP (+ optional skill point)
    if (def.reward.coins > 0) this.eco.addCoins(def.reward.coins);
    if (def.reward.sp > 0) {
      this.eco.data.progression.skillPoints = (this.eco.data.progression.skillPoints || 0) + def.reward.sp;
    }
    this.eco.save();
    this.game.onAchievementUnlocked?.(def);
    if (def.reward.xp > 0) this.game.addXp?.(def.reward.xp, 'achievement');
  }

  /** Polled metrics + ambient checks (level, visits, owned collections, night owl…). */
  update(dt) {
    this._pollT -= dt;
    if (this._pollT > 0) return;
    this._pollT = 0.5;
    const eco = this.eco;
    const s = eco.data.stats || {};
    this.notify('level', eco.data.progression.level || 1);
    this.notify('spent', s.spent || 0);
    this.notify('ownedCars', new Set((eco.data.owned || []).map((o) => o.type)).size);
    this.notify('ownedBikes', (eco.data.bikes?.owned || []).length);
    const sv = s.visits || {};
    const visited = Object.keys(sv).filter((k) => /^\d+$/.test(k) && sv[k]).length; // crossroads only (landmark keys excluded)
    this.notify('visited', visited);
    const kinds = ['park', 'court', 'cinema', 'police', 'arcade', 'beach', 'pier', 'lighthouse', 'tunnel', 'harbor']
      .filter((k) => s.visits?.[k]).length;
    this.notify('landmarkKinds', kinds);
    const wins = s.raceWins || {};
    this.notify('raceKinds', Object.keys(wins).filter((k) => wins[k] > 0).length);
    const g = this.game;
    if (g?.state === 'PLAYING' && g.sky) {
      const h = g.sky.hour;
      if (h >= 0 && h < 4 && !g.player?.inside) this.notify('nightOwl', 1);
    }
  }

  /** Data for the achievements tab UI. */
  summary() {
    const cats = {};
    for (const def of ACHIEVEMENTS) {
      const c = cats[def.cat] || (cats[def.cat] = { total: 0, unlocked: 0 });
      c.total++;
      if (this.isUnlocked(def.id)) c.unlocked++;
    }
    return { unlocked: this.unlockedCount(), total: ACHIEVEMENTS.length, cats };
  }
}
