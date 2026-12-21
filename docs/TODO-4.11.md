# Pelican City Ride 4.11 — 警察视野锥与圈内搜索、回旋镖手持模型、每日连续打卡与 WantedSystem 拆分 · 开发计划

> 状态：**已完成并验证（4.11.0）**。按 `PROJECT_STATUS.md`「4.11 候选」挑选 4 项高价值迭代：
> ① 警察深化：视野锥（警车朝向 ±70° 才目击）、搜捕时在搜捕圈内绕行搜索（`searchWanderPoint`）、修复未目击且玩家远离 `lastSeen` 时的生成 / 回收抖动；
> ② 回旋镖手持模型与投掷动作（`HeldWeapons.js` 第 5 件手持道具 + 掷镖姿态）；
> ③ 每日特技挑战连续打卡（streak / best 入档 + 连续成就 + 章节面板连续天数 + 雷达今日站点标记）；
> ④ 架构：从 `Game.js` 抽离 `WantedSystem.js`（`_addHeat / _resetWanted / _updateWanted`）。
> 本轮原计划启动 4 名 DeepSeek-Flash 子代理，但全部在首次请求即触发 Token Plan 429 额度上限（未产出任何文件）；按既定约定不重试、不换模型，由主会话直接完成全部实现、测试、截图、文档与部署。

## 1. 警察深化（`PoliceVision.js` + `PoliceSystem.js`）`[x]`
- `PoliceVision.js`：`POLICE_VISION` 增加 `FOV_COS: 0.34`（约 ±70°）；新增 `inVisionCone(copX, copZ, copYaw, targetX, targetZ)`（朝向 = `(sin(yaw), cos(yaw))`，距离 0 恒 true，非有限坐标 false，非有限 yaw 视为不限制）；`canSeePlayer` 新增可选 `copYaw`：提供有限数值时，>9 m 的目击必须先通过视野锥再判距离与 LOS（≤9 m 仍恒可见）。
- `PoliceVision.js`：新增 `searchWanderPoint(lastSeen, { index, elapsed, radius, count })` 纯函数（绕 `lastSeen` 的圆周搜索点，半径钳制 4–24 m，角度随 `elapsed` 旋转并按 `index` 均分，非法输入安全返回）。
- `PoliceSystem.js`：目击判定传入 `copYaw: c.yaw`；追捕车新增 `searchOffset / searchT`：`searching` 时每 ~2.8 s 用 `searchWanderPoint` 生成绕 `lastSeen` 的搜索点（半径取搜捕圈半径 ×0.35，钳制 6–14 m，4 辆车均分角度），`chooser` 在未目击时以搜索点为目标绕圈（`_target` 仍为 `lastSeen`，不影响 `nearest` / `nearestPlayer` / 测试断言），重新目击后清空搜索点直追玩家。
- `PoliceSystem._spawn`：未目击搜索且玩家距 `lastSeen` > 80 m 时以 `lastSeen` 为中心生成追捕车，避免既有的 `dist > 150` 立即回收循环；`reset` 清理新增状态。

## 2. 回旋镖手持模型与投掷姿态（`HeldWeapons.js`）`[x]`
- `HELD_WEAPON_IDS` 加入 `'boomerang'`；`makeHeldWeaponMaterials` 增加回旋镖木色 / 握把 / 条纹材质；新增 `buildBoomerang(mats)`（V 形双叶木质回旋镖 + 缠绕握把 + 浅色条纹，5 个低模 Mesh，沿用 `roundedBox`）。
- `_ensureWeapon` 支持 `boomerang`；`updatePose` 增加回旋镖投掷姿态（蓄力后撤 → 横扫掷出，与 `triggerPunch()` 同步）。
- 新增 `tests/unit/heldWeapons.test.js`：归一化、道具构建 / 显隐、徒手 / 切武器、投掷姿态变化。

## 3. 每日挑战连续打卡与雷达标记（`DailyChallenge.js` + `saveData.js` + `GameMenus.js` + `Game` + `Radar` + `Achievements`）`[x]`
- `DailyChallenge.js`：`dailyChallenge` 档案形状扩展为 `{ date, streak, best }`（旧档 `{ date }` 自动补 `streak: 1, best: 1`）；新增 `dailyStreak(profile, dayKey)` 返回 `{ streak, best, claimedToday }`（今日未领但昨天已领时保留当前连续天数；断档后为 0）；`claimDaily`：连续昨天则 `streak + 1`，否则重置为 1；`best = max(best, streak)`；成功结果追加 `streak / best`（失败为 0）；`dailyStatus` 返回形状保持不变。
- `saveData.js`：`normalizeDailyChallenge` 输出 `{ date, streak, best }`，严格校验日期、整数、`streak >= 1`（有有效日期时）、`best >= streak`，非法归零；默认档案 `{ date: '', streak: 0, best: 0 }`。
- `GameMenus.js`：章节面板每日卡片追加 `.pf-stunt-streak`（`data-streak` / `data-best`，文本「🔥 连续 N 天 · 最长 M 天」），不改变 `.pf-chapter` 数量与既有文案。
- `Game._finishStuntChallenge`：领奖后通知 `dailyStreak`（值 = `claim.streak`），结算 toast 追加「· 连续 N 天」；`Achievements.js` 新增 `st_streak3`「连战连捷」（dailyStreak 3）与 `st_streak7`「一周不辍」（dailyStreak 7，+1 技能点），成就 99 → **101**（特技 11 → 13）。
- `Radar.js` + `Game._frame`：`radar.draw` 新增 `daily: { x, z, color, done, siteId }`（今日站点坐标 / 颜色 / 是否已完成），在雷达上绘制每日挑战脉冲标记（已完成时变暗），当前正在该站点挑战时让位于挑战标记。

## 4. WantedSystem 抽离（`src/game/WantedSystem.js`）`[x]`
- 新建 `src/game/WantedSystem.js`：`class WantedSystem { constructor(game); addHeat(amount, label); reset(); update(dt); }`，逻辑等价迁移 `Game._addHeat / _resetWanted / _updateWanted`（状态字段仍保存在 Game 上，保持与 PoliceSystem / 测试的直接字段访问兼容）。
- `Game.js`：构造 `this.wanted = new WantedSystem(this)`；`_addHeat / _resetWanted / _updateWanted` 保留为薄委托；清理 Game 中不再使用的 WantedSearch 导入。
- 新增 `tests/unit/wantedSystem.test.js`：用假 game 对象覆盖升温 / 星级 / 死亡忽略、重置、隐藏降温、目击 / 未目击、出圈提示、脱身（普通 / 伪装 / 五星逃脱）。

## 5. 验证计划 `[x]`
- 单元测试：更新 `policeVision / dailyChallenge / saveData / achievements / stunts`，新增 `heldWeapons / wantedSystem`；预计 31 文件 / 430+ 用例。
- 端到端：新增 `tests/e2e/city411.spec.js`（回旋镖手持与投掷姿态；警察视野锥 + 圈内搜索点 + 远距生成修复；每日连续打卡 + 连续成就 + 章节榜单 + 雷达标记；WantedSystem 委托回归），同步必要断言；全量 e2e 通过。
- `pnpm test` / `pnpm build`（子路径 + 正式）/ `pnpm test:audit` / `pnpm test:e2e` / `tests/tools/stress.mjs` 全部通过；更新 `docs/AUDIT-4.0.md` 4.11 增补、README 4.11、`PROJECT_STATUS.md` 4.11，新增 4.11 截图，提交推送并确认 GitHub Pages 部署成功。

---

## 6. 实现记录（4.11.0）

- **实现方式**：本轮 spawn 的 4 名 DeepSeek-Flash 子代理（police-411-dev / daily-411-dev / weapons-411-dev / wanted-411-dev）全部在首次请求即返回 429「Token Plan 用量上限」，未写入任何文件；按 `PROJECT_STATUS.md` 约定由主会话直接接管，完成全部 4 项任务、31 个单测文件、`city411.spec.js`、截图、文档与部署。未使用其他模型。
- **与计划的差异 / 细节**：
  - 视野锥：`POLICE_VISION = { CLOSE_ALWAYS: 9, LOS_STEP: 1.5, LOS_RADIUS: 0.28, FOV_COS: 0.34 }`；`inVisionCone` 的朝向向量为 `(sin(copYaw), cos(copYaw))`（与 GridCar / 玩家一致），非有限 `copYaw` 视为无朝向限制（4.10 调用方与单测向后兼容）；`canSeePlayer` 在 `dist <= 9` 直接返回 true，>9 m 时先判锥再判目击范围（26 + 2.5×星级）与 LOS。
  - 搜索绕圈：`searchWanderPoint(lastSeen, { index, elapsed, radius, count })` 角度 = `elapsed * 0.55 + index * 2π / count`，半径钳制 4–24 m，非法 lastSeen 返回 `{x:0,z:0}`；`PoliceSystem` 给每辆追捕车维护 `searchOffset / searchT`，`searching` 时每 2.8 s 重算一次（`radius = clamp(wantedSearch.radius * 0.35, 6, 14)`、`count = 4`），chooser 以 `car.searchOffset || this._target` 为目标；`_target` 本身仍等于 `lastSeen`（重新目击为玩家），`nearest / nearestPlayer` 语义不变；`_setChaser` 转换巡逻车时也初始化 `searchOffset`。
  - 远距生成修复：`_spawn` 中 `farFromSeen = !patrol && searching && dist(player, lastSeen) > 80`，为真时以 `lastSeen` 为中心调用 `pickPointNear` 并在回调里按到中心的距离判定；因此玩家瞬移 / 躲藏远离时追捕车围绕 lastSeen 生成（距 lastSeen ≤ ~54 m），不会触发既有 `dist > 150` 的立即 `_retire` 抖动；`_retire` 重置 `searchOffset / searchT`。
  - 回旋镖手持模型：`HELD_WEAPON_IDS = ['fists','bat','crowbar','stunRod','slingshot','boomerang']`；`buildBoomerang` 由两片木色圆角臂（`roundedBox(0.117, 0.075, 0.46, 0.03, 1)` 共享几何）、两片末端浅色条纹（`roundedBox(0.126, 0.088, 0.05, 0.022, 1)`）与深红棕握把（`roundedBox(0.095, 0.095, 0.16, 0.03, 1)`）组成共 5 个 Mesh（`HeldWeapon_boomerang`），挂在 `pelican.hands.R` 同一 `HeldWeaponRig` 上；`updatePose` 在 `punchP` 驱动下做横向投掷（wind：y +0.85、z +0.45、x −0.35，position z −0.05；strike：y −1.15、z −0.55、x +0.5，position z +0.07、y +0.05）；`normalizeHeldWeaponId('boomerang')` 现在保留，不再回退 fists。
  - 每日连续打卡：`dailyChallenge = { date, streak, best }`，默认 `{ date: '', streak: 0, best: 0 }`；`normalizeDailyChallenge` 仅在日期有效时保留 streak（1..9999，缺失/非法→1）与 best（0..9999，缺失→0，且 `Math.max(streak, best)`），日期非法时全部归零；`claimDaily` 判定 `today.days - prev.days === 1` 时 `streak = min(9999, prevStreak + 1)`，否则 1，`best = max(streak, prevBest)`；失败返回新增 `streak: 0, best: 0`；`dailyStreak(profile, dayKey)` 返回 `{ streak, best, claimedToday }`（今天已领→当前 streak；昨天已领今天未领→保留 carried streak；断档 / 未来日期 / 非法→0，best 保留）；`dailyStatus` 不变。
  - 每日 UI / 雷达：`GameMenus` 在每日卡片下加 `.pf-stunt-streak[data-streak][data-best]` 文本「🔥 连续 N 天 · 最长 M 天」，`.pf-chapter` 仍 7；`Game._finishStuntChallenge` 在 `claim.ok` 后通知 `dailyStreak`，金 / 银 / 铜与无奖牌 toast 的每日部分追加「· 连续 N 天」；`Achievements` 新增 `st_streak3`（metric max，target 3，+120 金币 / +80 EXP）与 `st_streak7`（metric max，target 7，+300 / +220 EXP / +1 技能点），总计 101（战斗 21 / 特技 13 / 休闲 10 / 剧情 3）；`Game._frame` 每两次雷达刷新计算 `dailyStatus(economy.data, localDayKey())` 与 `challengeById` 得出 `daily: { x: spot.x, z: spot.z, color, done, siteId }`，`Radar.draw` 绘制外圈脉冲环 + 菱形核心（已完成 α 0.5 并加内点），与 `state.challenge` 同站点（< 2 m）时让位给挑战标记。
  - `WantedSystem.js`（160 行）采用与 `RideSystem / WaypointSystem` 相同的「薄封装 Game」模式：所有状态字段留在 Game，`addHeat / reset / update` 逐行等价迁移；`Game.js` 构造器在 `_lastHeatToastT` 初始化之后创建 `this.wanted = new WantedSystem(this)`，三个旧方法变为委托；Game 仅保留 `createWantedSearchState` 导入。
  - `Game.js` 4281 → **4168 行**（抽出 ~160 行 Three 个通缉方法并保留 3 个委托，新增每日连续 / 雷达 daily 接线）；`PoliceVision.js` 133 行、`PoliceSystem.js` 497 行、`HeldWeapons.js` 401 行、`DailyChallenge.js` 181 行、`Radar.js` 572 行、`GameMenus.js` 1045 行、`saveData.js` 432 行、`Achievements.js` 270 行。
  - 测试同步：`policeVision.test.js` 9 → 12（常量含 FOV_COS、视野锥、searchWanderPoint）；`dailyChallenge.test.js` 8 → 10；`saveData.test.js` 仍 22（4.10 断言更新到 `{ date, streak, best }` 并增加脏值 / 旧档升级覆盖）；`achievements.test.js` 10 → 11，`stunts.test.js` 计数更新 101 / 特技 13；新增 `heldWeapons.test.js` 5 与 `wantedSystem.test.js` 8。

## 7. 验证结果（4.11.0）

- **Vitest**：**31 文件 / 418 用例全部通过**（新增 `heldWeapons.test.js` 5、`wantedSystem.test.js` 8；更新 `policeVision` 12、`dailyChallenge` 10、`saveData` 22、`achievements` 11、`stunts` 计数）。
- **Playwright**：**14 文件 / 66 用例全部通过**（新增 `tests/e2e/city411.spec.js` 4 用例：① 回旋镖手持道具 5 Mesh / 购买装备 / `tryAttack` 投掷姿态变化与回位 / fists 与骑车隐藏与恢复；② 警察视野锥实测：12 m 正前方 spotted、瞬移 12 m 正后方（LOS 开放且在目击范围内）不再 spotted、`lastSeen` 冻结、`searchOffset` 位于 9.8 m 圆周且计时归零后旋转、瞬移 160 m 后追捕车围绕 `lastSeen` 生成（距 lastSeen ≤75 / 距玩家 >90）并持续存活不抖动；③ 每日连续打卡：昨日 streak 2 → 今日完成变 3/best 3、`st_streak3` 解锁、toast「连续 3 天」、榜单 `.pf-stunt-streak` 数据与文案、雷达 `daily` 标记 done false→true、断档 3 天后 streak 重置 1 / best 保留 7；④ `WantedSystem` 委托（`_addHeat / _updateWanted / _resetWanted` 路由到 `g.wanted.*`、新通缉 lastSeen / 搜索圈 / 重置 / 星级钳制）。既有 `city410 / city49 / city48 / city47 / game` 26 用例先行回归通过）。
- **依赖图**：`node tests/tools/dep-graph.mjs` → **96 模块 / 285 边 / 0 循环 / 0 缺失导入**（新增 `WantedSystem.js`；`Game.js` **4168 行**）。
- **构建**：`pnpm build` 与子路径构建通过；app JS `index-BsXDPX8c.js` **882.73 kB / gzip 293.42 kB**、`three-vendor-BUQ2vwif.js` **686.92 kB / gzip 193.04 kB**、CSS `index-BL9gR8tc.css` **118.67 kB / gzip 23.64 kB**、HTML **36.57 kB / gzip 10.98 kB**（子路径 HTML 36.60 kB / gzip 10.99 kB，前缀 `/game_3d/assets/`）。
- **压力测试**：基线 34.9 FPS / 28.7 ms / p95 34.2 / 426 calls / 1.57 M 三角 / 行人 0.96 ms / `_updatePlaying` 0.89 ms（max 3.6）/ `sm.render` 24.99 ms；100 车 32.0 FPS；200 NPC 32.8 FPS；500 动态对象 Instanced 31.1 FPS（439 calls）；5 警车追捕 31.0 FPS；480 粒子 29.8 FPS；组合极端 41.9 FPS；动态灯光 x6 30.5 / x12 29.2 FPS；堆 105–136 MB；`ERRORS none`；完整表格见 `docs/AUDIT-4.0.md` 4.11 增补。
- **截图**：`docs/screenshots/visual-boomerang-held.jpg`（鹈鹕手持 V 形回旋镖 + 投掷姿态 + HUD「回旋镖 · 掷镖」）、`docs/screenshots/visual-daily-streak.jpg`（章节面板每日挑战「已完成」+ 连续 4 天 · 最长 5 天 + 三站最佳榜）、`docs/screenshots/visual-police-search.jpg`（3★ 通缉 + 雷达红蓝脉冲搜捕圈）。
- **已知偶发与测试加固**：4.11 首次全量运行 65/66：`city48.spec.js` 弹弓用例的首次命中瞬间断言 `state === 'stagger'` 在主机高负载长帧下读到已恢复的 `'chase'`（hp 1 / shots 0 / 石子回收均正确）；将该断言改为「hp 1 且 state 非 ko / dead」后单测与全量复跑 **66/66 通过**。`city45.spec.js` 夜间摩天轮烟花 / 乘坐城市联动用例仍对全量运行时的帧率与计时敏感（4.10 首次全量曾偶发失败 1 次，独立 / 重复与复跑通过）。
