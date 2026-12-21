# Pelican City Ride 4.10 — 回旋镖武器、警察视线搜捕、每日特技挑战与 RideSystem 拆分 · 开发计划

> 状态：**已完成并验证（4.10.0）**。按 `PROJECT_STATUS.md`「4.10 候选」挑选 4 项高价值迭代：
> ① 第 6 件可购买武器「回旋镖」（掷出 → 直飞 → 自动飞回，沿途可连续命中多个目标）② 警察视线 / 遮挡与搜捕行为（建筑阻挡目击、未目击时警车前往最后目击点搜索而非全知追踪）
> ③「每日特技挑战」与三站最佳成绩榜（本地日期轮换站点 + 每日首次完成额外奖励 + 章节面板卡片）④ 架构：从 `Game.js` 抽离 `RideSystem.js`（嘉年华乘坐更新 / 取消）。
> 本轮 3 名 DeepSeek-Flash 子代理全部正常完成（未指定 model，继承主会话）；不引入任何外部素材。

## 1. 回旋镖武器（第 6 件可购买武器）`[x]`
- **武器数据（`Weapons.js`）**：`boomerang` —— 回旋镖，远程 · 回旋，¥520，伤害 2，冷却 0.90 s，射程 16 m，击退 3.5，麻痹 0.6 s，`ranged: true`、`boomerang: true`、`projectileSpeed: 17`、`returnSpeed: 19`；`WEAPON_ORDER = ['fists','bat','slingshot','crowbar','boomerang','stunRod']`；强化表新增 `boomerang`（每级冷却 −0.08 s / 射程 +2 m / 飞行与回旋速度 +2 / 麻痹 +0.1 s，3 级满：0.66 s / 22 m / 23 / 25 / 0.9 s）。
- **纯逻辑 `src/game/Boomerang.js`**：`BOOMERANG` 常量、`throwBoomerang({ x, z, groundY, yaw, def })`、`stepBoomerang(shot, dt, target)`（出程直飞至 `maxRange` 后转入回程并追踪玩家位置，进入接取半径即 `caught=true` 回收，超时失效）、`boomerangHits(shot, target, r)`（扫掠线段防穿透）、`trimBoomerangs(list, max)`。
- **游戏接线（`Game.js`）**：`tryAttack` 对 `wDef.boomerang` 进入 `_fireBoomerang`；2 个池化回旋镖网格（V 形木色双叶，旋转飞行）；`_updateBoomerangs(dt)` 推进并检测混混 / 行人 / 停放车 / 车流，每次投掷对同一目标只命中一次但可连续命中多个目标；命中混混走 `Thugs.hitByPlayer`，击倒触发 `koBoomerang` 成就 + `weaponKos` + 经验；回程被玩家接住 / 超时后回收；重开 / 回首页 / 进室内 / 上车清空。
- **图标 / 音效 / HUD**：`icons.js` 新增 `boomerang`；`AudioManager.sfxBoomerang(kind)`（throw / hit / catch 三套）；HUD 攻击按钮「掷镖」；工具柜自动显示 6 张卡与回旋镖强化行。
- **成就**：`cmb_boom1`（回旋镖击倒 1 个混混）、`cmb_boom10`（回旋镖击倒 10 个混混）；`cmb_all_weapons` 调整为拥有全部 **5** 件可购买武器。

## 2. 警察视线遮挡与搜捕行为 `[x]`
- **纯逻辑 `src/game/PoliceVision.js`**：`POLICE_VISION`（近距必见 9 m、LOS 采样步长 1.5 m、步宽 0.28）、`hasLineOfSight(x0, z0, x1, z1)`（沿线段采样 `isCityWalkable`，建筑阻挡返回 false）、`canSeePlayer({ copX, copZ, playerX, playerZ, stars, hidden, disguised })`（躲藏 / 伪装恒 false；≤9 m 必见；否则需在目击范围 26 + 2.5×星级内且无遮挡）。
- **`WantedSearch.js`**：`updateWantedSearchState` 新增可选 `canSee` 布尔覆盖（提供时 `spotted = !hidden && !disguised && canSee === true`，省略时保持原距离判定）。
- **`PoliceSystem.js`**：新增 `spotted`（任一活动警车 `canSeePlayer`）与 `nearestPlayer`（活动追捕警车到玩家最小距离）；仅 `spotted` 时刷新 `lastSeen`；未目击（含躲藏 / 伪装）时追捕目标改为 `lastSeen` 并在附近减速搜索（`searching`），重新目击后恢复直追玩家；新一段通缉且尚无警车目击时把 `lastSeen` 初始化为玩家位置。
- **`Game._updateWanted`**：向 `WantedSearch` 传入 `canSee: police.spotted` 与 `nearest: police.nearestPlayer`（脱身判定 / 压力量表使用 `nearestPlayer`），其余脱身规则不变。

## 3. 每日特技挑战与站点最佳榜 `[x]`
- **纯逻辑 `src/game/DailyChallenge.js`**：`DAILY_CHALLENGE`（SITES `['beach','quay','court']`、BONUS_COINS 120、BONUS_XP 60）、`localDayKey(date)`（本地 YYYY-MM-DD）、`dailySiteForDay(dayKey)`（按日期确定性轮换，连续日期站点不同）、`isDailySite(siteId, dayKey)`、`dailyStatus(profile, dayKey)`、`claimDaily(profile, dayKey)`（每天仅首次成功，写入 `profile.dailyChallenge.date`）。
- **存档（`saveData.js`）**：`defaultProfile` 增加 `dailyChallenge: { date: '' }`；`normalizeProfile` 校验日期格式（YYYY-MM-DD，否则 `''`）；旧档自动补默认值。
- **界面（`GameMenus.js`）**：章节面板新增特技挑战榜卡片（独立 `.pf-stunt-board` 区块，**不得改变 `.pf-chapter` 数量 7**）：显示今日每日挑战站点 / 完成状态 / 额外奖励、三站最佳成绩（`stats.stuntChallengeBests`）与累计完成次数。
- **游戏（`Game._finishStuntChallenge`）**：完成当日站点时调用 `claimDaily`，首次当日完成额外 +¥120 +60 EXP 并弹出提示 / 特效，累加 `stats.dailyChallenges`；新增成就 `st_daily1`（每日挑战 1 次）、`st_daily7`（累计 7 次）。

## 4. RideSystem 抽离 `[x]`
- 新建 `src/game/RideSystem.js`：把 `Game._updateRide` 的乘坐更新（`carnival.riderPose`、鹈鹕 / 相机 / HUD、乘坐期间城市继续运转的 `traffic / spawn / policeDispatch / police / events` / 音频上下文）迁移为 `RideSystem.update(dt)`；`Game` 构造 `this.rides = new RideSystem(this)`，`_updatePlaying` 中 `p.ride` 分支调用 `this.rides.update(dt)`；保持行为不变。

## 5. 验证计划 `[x]`
- 单元测试：新增 `boomerang.test.js`、`policeVision.test.js`、`dailyChallenge.test.js`；更新 `weapons / weaponUpgrades / wantedSearch / saveData / achievements / stunts`；预计 29 文件 / 370+ 用例。
- 端到端：新增 `tests/e2e/city410.spec.js`（回旋镖投掷 / 多目标 / 飞回接取 / 商店 6 卡与强化 / 成就；警察视线遮挡与未目击时搜索最后目击点；每日挑战奖励 / 日切 / 章节面板榜单；RideSystem 乘坐回归），同步 `city47 / city48 / city49 / bugfix43` 的武器卡数量与全武器成就断言；全量 e2e 通过。
- `pnpm test` / `pnpm build`（子路径 + 正式）/ `pnpm test:audit` / `pnpm test:e2e` / `tests/tools/stress.mjs` 全部通过；更新 `docs/AUDIT-4.0.md` 4.10 增补、README 4.10、`PROJECT_STATUS.md` 4.10，新增 4.10 截图，提交推送并确认 GitHub Pages 部署成功。

---

## 6. 实现记录（4.10.0）

- **实现方式**：3 名 DeepSeek-Flash 子代理并行完成核心模块（未指定 model，继承主会话）：
  - `weapons-410-dev`：`src/game/Boomerang.js`（纯逻辑 + 40 单测）、`Weapons.js` 回旋镖数据 / 强化 / 排序、`icons.js` 图标、`AudioManager.sfxBoomerang`、更新 `weapons.test.js` 与 `weaponUpgrades.test.js`。
  - `police-vision-dev`：`src/game/PoliceVision.js`（纯逻辑 + 9 单测）、`WantedSearch.js` 可选 `canSee` 覆盖（+1 单测 → 8）、`PoliceSystem.js` `spotted / nearestPlayer / _wasWanted / lastSeen / searching` 搜索行为。
  - `daily-challenge-dev`：`src/game/DailyChallenge.js`（纯逻辑 + 8 单测）、`saveData.js` `dailyChallenge` 字段与归一化（saveData.test.js 22）、`GameMenus.js` 章节面板 `#pf-stunt-board` 每日卡片与三站最佳榜。
  - 主会话：`RideSystem.js` 抽离与 `Game.js` 接线（回旋镖池 / 伤害 / 成就事件 / 每日奖励结算 / 警察视线集成）、`Achievements.js`（99 项）、`HUD.js`「掷镖」、`GameMenus` 回旋镖配色、`saveData` `stats.dailyChallenges`、`index.html` / `package.json` 文案、测试同步、e2e / 截图 / 文档 / 部署。
- **与计划的差异 / 细节**：
  - 回旋镖：`BOOMERANG` 常量 = `DEFAULT_SPEED 17 / DEFAULT_RETURN_SPEED 19 / DEFAULT_RANGE 16 / DEFAULT_DAMAGE 2 / DEFAULT_KNOCK 3.5 / DEFAULT_STUN 0.6 / CATCH_RADIUS 1.1 / HIT_RADIUS_THUG 1.0 / HIT_RADIUS_PED 0.9 / HIT_RADIUS_CAR 1.2 / MAX_FLIGHT_TIME 4.5 / MAX_STEP_DT 0.05 / ARC_HEIGHT 0.55 / MAX_ACTIVE 2`；出手高度 `groundY + 1.05`，去程 `sin(progress·π)·0.55` 弧线，回程追踪玩家当前位置（目标无效退回出手点）并轻微悬浮，接取半径 1.1 m。池化 2 个 V 形双叶 Group（`BoxGeometry(0.46, 0.075, 0.13)` × 2，木色 + 微自发光，`userData.busy` 标记），`_updateBoomerangs` 只对同一投掷内未命中过的目标结算（`_hitThugs / _hitPeds / _hitCars` Set），每次命中击退方向取弹体速度归一化（回程会反向击退），混混 KO 走 `thugs.hitByPlayer` + `punchHit` / `koBoomerang` / `ko` 事件 + `weaponKos` + 12 EXP + 0.6 通缉热；行人惊散 +1 通缉；车辆 `boom` 飘字 + 0.5 通缉（3 s 冷却）。`_clearBoomerangs` 在 `startRun / _enterMenu / _enterInterior / _enterCar` 调用。
  - 武器强化：回旋镖为第 5 件可强化武器，`WEAPON_UPGRADABLE_ORDER = ['bat','slingshot','crowbar','boomerang','stunRod']`；`resolveWeaponStats` 对 `returnSpeed` 的增量只在基础 def 含该字段时应用。
  - 警察视线：`canSeePlayer` 星级钳制 1–5；`hasLineOfSight` 以 1.5 m 步长采样线段内部点（端点不计）调 `isCityWalkable(x, z, 0.28)`，非有限坐标返回 false；`PoliceSystem` 以活动且未 `spent` 的警车计算 `rawSpotted`，`spotted = wanted && !hidden && !disguised && rawSpotted`；新通缉段首帧未目击时 `lastSeen` 设为玩家位置；未目击时 `_target = lastSeen`、`searching = true`、寻路速度 ×0.58 并在近距离随机抖动路口选择；`nearestPlayer` 为活动追捕警车到玩家最小距离（原 `nearest` 仍为到 `_target` 的距离），警笛改用 `nearestPlayer`；`Game._addHeat` 在 `prevStars === 0` 时初始化 `police.lastSeen` 为玩家位置并复位 `spotted / _wasWanted`；`Game._updateWanted` 向 `WantedSearch` 传 `canSee` 与 `nearest: nearestPlayer`，`canEscapeWanted` 与 `_emotionNow` 同样使用 `nearestPlayer`。
  - 每日挑战：`dailySiteForDay(dayKey)` 解析严格 YYYY-MM-DD 为 UTC 日期 → `floor(ms / 86400000)` → `((days % 3) + 3) % 3` 映射到 `['beach','quay','court']`（非法日期回退 `beach`）；`localDayKey` 用本地年月日（无效日期返回 `''`）；`dailyStatus(profile, dayKey)` 返回 `{ dayKey, siteId, done, bonusCoins, bonusXp }`；`claimDaily` 仅在当日未领取时写 `profile.dailyChallenge.date = dayKey` 并返回 `{ ok, bonusCoins, bonusXp }`。`Game._finishStuntChallenge` 在站点匹配且未领取时发 +¥120 +60 EXP、`stats.dailyChallenges += 1`、通知 `dailyChallenge`，结算 toast 追加 `· 每日挑战 +¥120 / +60 EXP`（金 / 银 / 铜与无奖牌都有）；存档 `dailyChallenge: { date }` 经 `normalizeDailyChallenge` 净化；`stats.dailyChallenges` 加入 `defaultStats` 与 `STAT_NUMERIC`。章节面板在 7 张 `.pf-chapter` 之后追加独立 `#pf-stunt-board`（`.pf-stunt-daily[data-daily-site/date/done]` + 三站最佳列表 + 累计完成次数），不改变 `.pf-chapter` 数量。
  - RideSystem：`src/game/RideSystem.js`（69 行）`class RideSystem { constructor(game); get active(); update(dt) }`，`Game` 构造器 `this.rides = new RideSystem(this)`（放在 `WaypointSystem` 旁边），`_updatePlaying` 中 `if (p.ride) { this.rides.update(dt); return; }`；删除原 `Game._updateRide`。
  - 成就 95 → **99 项**：`cmb_boom1`「回旋镖初体验」（koBoomerang 1，+70 / 45 EXP）、`cmb_boom10`「回旋镖达人」（koBoomerang 10，+200 / 150 EXP）、`st_daily1`「每日挑战」（dailyChallenge 1，+80 / 50 EXP）、`st_daily7`「七日连胜」（dailyChallenge 7，+260 / 200 EXP / +1 技能点）；`cmb_all_weapons` 目标 4 → 5；分类计数 战斗 21、特技 11、休闲 10、剧情 3，总计 99。
  - `Game.js` 4281 行（4.9 为 4104 行：抽出 ~85 行 `_updateRide` → `RideSystem.js`，新增回旋镖 / 视线 / 每日接线）。
  - `city47 / city48 / city49` 已同步 6 卡工具柜与拥有 5 件可购买武器断言；`city47` 沙滩 60 秒挑战测试把 `economy.data.dailyChallenge.date` 预置为今天以避免每日 +¥120 干扰固定奖金断言；`city49` 通缉测试同步 `police.spotted / nearestPlayer`。

## 7. 验证结果（4.10.0）

- **Vitest**：29 文件 **399 / 399** 通过（新增 `boomerang.test.js` 40、`policeVision.test.js` 9、`dailyChallenge.test.js` 8；更新 `weapons.test.js` 33、`weaponUpgrades.test.js` 6、`wantedSearch.test.js` 8、`saveData.test.js` 22、`achievements.test.js` 10、`stunts.test.js` 计数 99 / 战斗 21 / 特技 11）。
- **Playwright**：13 文件 **62 / 62** 通过（新增 `tests/e2e/city410.spec.js` 4 用例：① 回旋镖 6 卡工具柜 / 购买 / HUD 掷镖 / 强化 Lv.1 数值 / 一次投掷击倒两名混混 / 回旋接取 / 成就；② 警察视线实测：警车 12 m 正前方 → `spotted=true` 刷新 `lastSeen` 与 `_target`；瞬移远处 → `spotted=false`、`lastSeen` 冻结、`_target=lastSeen`、`searching=true`、`wantedSearch` 冻结圆心 / 圈外 / 半径 28；③ 每日挑战：当日站点按本地日期计算、榜单初始未完成且 7 章卡不变、首次通关额外 +¥120 +60 EXP 与 `st_daily1`、同日重玩不重复发奖、榜单显示已完成 / 站点最佳 / 累计次数；④ `RideSystem` 摩天轮乘坐更新、城市照常运转与结束恢复。同步更新 `city47 / city48 / city49` 12 用例）。
- **依赖图**：`node tests/tools/dep-graph.mjs` → **95 模块 / 283 边 / 0 循环 / 0 缺失导入**（新增 `Boomerang.js`、`PoliceVision.js`、`DailyChallenge.js`、`RideSystem.js`；`Game.js` **4281 行**）。
- **构建**：`pnpm build` 与子路径构建通过；app JS `index-CZnUtcG9.js` **877.68 kB / gzip 291.97 kB**、`three-vendor-BUQ2vwif.js` **686.92 kB / gzip 193.04 kB**、CSS `index-BL9gR8tc.css` **118.67 kB / gzip 23.64 kB**、HTML **36.21 kB / gzip 10.80 kB**（子路径 HTML 36.24 kB / gzip 10.81 kB）；子路径构建资源前缀 `/game_3d/assets/` 正确。
- **压力测试**：基线 31.1 FPS / 32.1 ms / 427 calls / 1.57 M 三角 / 行人 1.47 ms / `_updatePlaying` 1.13 ms（max 4.2）/ `sm.render` 27.61 ms；100 车 27.0 FPS；200 NPC 28.9 FPS；500 动态对象 Instanced 29.9 FPS（437 calls）；5 警车追捕 25.3 FPS；480 粒子 27.4 FPS；组合极端 39.1 FPS；动态灯光 x6 28.6 / x12 28.5 FPS；`ERRORS none`；完整表格见 `docs/AUDIT-4.0.md` 4.10 增补。
- **截图**：`docs/screenshots/visual-boomerang.jpg`（回旋镖一次放倒两名混混 + 成就横幅 + HUD 掷镖）、`docs/screenshots/visual-daily-challenge.jpg`（章节面板每日特技挑战已完成 + 三站最佳榜）、`docs/screenshots/visual-weapon-locker-410.jpg`（6 卡工具柜 · 回旋镖 Lv.2 使用中）。
- **已知偶发**：全量 e2e 首次运行时 `city45.spec.js`「lucky draw stall… night ferris firework achievement」失败 1 次（测试本身对帧率 / 计时敏感）；单测、独立重跑与连续 2 次重复（3/3）均通过，随后全量复跑通过（见 `PROJECT_STATUS.md`）。
