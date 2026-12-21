# Pelican City Ride 4.13 — 每周特技挑战、警察圈内搜索布点与目击者报警、低血量心跳、RingTossSystem 拆分 · 开发计划

> 状态：**已完成并验证（4.13.0）**。按 `PROJECT_STATUS.md`「4.13 候选」挑选 4 项高价值迭代：
> ① 架构：从 `Game.js` 抽离 `RingTossSystem.js`（`start / throwRing / update / cancel`）
> ② 警察深化三期：搜捕圈内分散布点（`searchScatterPoint`）+ 目击者报警（`countWitnesses` / `PoliceSystem.witnessReport`）
> ③ 低血量心跳音效（`AudioManager.setLowHp` + HUD 同步）+ 回旋镖接取提示
> ④ 每周特技挑战（`WeeklyChallenge.js` + 存档 `weeklyChallenge` + 章节面板每周卡片 + 2 项周挑战成就）。
> 本轮再次 spawn 4 名 DeepSeek-Flash 子代理（ringtoss / police / feedback / weekly 413-dev）；4 个均在首次或第二次请求触发 Token Plan 429（仅 ringtoss 留下 `RingTossSystem.js` 与部分单测、feedback 留下 `AudioManager.js` 部分改动，police / weekly 未产出文件）。按约定不重试、不换模型，由主会话接管完成全部实现、测试、截图、文档与部署。

## 1. RingTossSystem 抽离 `[x]`
- 新建 `src/game/RingTossSystem.js`：`class RingTossSystem { start(prompt); update(dt); throwRing(); cancel({ silent }); }`，等价迁移 `Game.startRingToss / _updateRingToss / _throwRing / _cancelRingToss`；状态字段（`ringToss / ringStall`）与 `_finishRingToss` 仍留在 Game，保持 e2e 对 `g.ringToss / g.carnival.ringFx / g.ringStall` 的访问不变。
- `Game.js` 构造 `this.ringTossSystem = new RingTossSystem(this)`，四个旧方法改为薄委托；新增 `tests/unit/ringTossSystem.test.js`（9 用例）。

## 2. 警察深化：搜捕圈内分散布点 + 目击者报警 `[x]`
- `PoliceVision.js`：新增 `searchScatterPoint(lastSeen, { index, elapsed, searchRadius })`（`R = clamp(searchRadius, 12, 48)`，`layer = index mod 3`，半径 `clamp(R × (0.35 + 0.15 × layer), 6, 30)`，角度 `elapsed × 0.55 + index × π/2`）与 `countWitnesses(px, pz, pedestrians, { radius = 14, max = 99 })`（兼容 `wx/wz`、`x/z`、`pos.{x,z}`，跳过 hidden / inside / 非法条目）。
- `PoliceSystem.js`：搜索绕圈改用 `searchScatterPoint(this.lastSeen, { index: chaserIndex, elapsed, searchRadius: wantedSearch?.radius || 22 })`（`chaserIndex` 为追捕车序号，首个追捕车仍为 0.35R，2★ = 9.8 m 与 `city411` 断言一致）；新增 `witnessReport(x, z)`：14 m 内有目击者且处于通缉时更新 `lastSeen` 与活动搜捕圈到现场、未目击时清空追捕车 `searchOffset / searchT`、`spawnTimer ≤ 0.35`、节流 2.5 s toast「目击者报警！」；`WantedSystem.addHeat` 末尾调用 `g.police?.witnessReport?.(g.player.x, g.player.z)`。

## 3. 低血量心跳音效 + 回旋镖接取提示 `[x]`
- `AudioManager.js`：导出 `lowHpHeartbeatInterval(critical)`（normal 0.95 s / critical 0.62 s）；新增 `setLowHp(active, critical)`、`_scheduleLowHpBeat(delay)`、`_clearLowHpTimer()`、`_playLowHpBeat(critical)`（低频双拍「lub-dub」，`_tone` 合成；`unlock / setSfxEnabled / suspend / resume` 已接线：未解锁 / 静音时保持 armed，解锁或重开音效后自动启动，suspended 时 0.25 s 轻量重试不发声，关闭 / 静音 / 暂停清理定时器）。
- `HUD.js`：`_lowHpAudioOn / _lowHpAudioCritical` 缓存，`_syncLowHpFx` 只在 low / critical 状态变化时调用 `audio.setLowHp(low, critical)`（关闭警示 / 隐藏 / 恢复 / 死亡时调用 false）。
- `Game.js`：回旋镖接取（`step.caught`）增加世界飘字「回旋镖已接住 / 可以再次掷出」。

## 4. 每周特技挑战 `[x]`
- 新建 `src/game/WeeklyChallenge.js`：`WEEKLY_CHALLENGE`（SITES beach/quay/court、BONUS_COINS 200、BONUS_XP 150）、`localDayKey`、`weeklyKeyForDay`（ISO 8601 `YYYY-Www`）、`weeklySiteForDay`（周一日期序号 mod 3）、`weeklyTargetForSite`（金牌线 32 / 26 / 24）、`isWeeklySite`、`weeklyStatus`、`recordWeekly`。
- `saveData.js`：`defaultProfile().weeklyChallenge = { week: '', best: 0, claimed: false }`、`normalizeWeeklyChallenge`（周键 `/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/`，best 0..9999，claimed 布尔）、`stats.weeklyChallenges` 加入 `defaultStats` 与 `STAT_NUMERIC`。
- `GameMenus.js`：章节面板 `#pf-stunt-board` 三站最佳榜后追加 `.pf-weekly-card[data-weekly-site/week/target/best/done]`（📅 本周特技挑战 + 周键 + 完成状态 + 站点 / 金牌线 / 本周最佳 + +¥200 · +150 EXP + 提示），不改变 `.pf-chapter` 数量 7 与既有每日 / 三站文案。
- `StuntChallengeSystem.finish`：结算时调用 `recordWeekly(g.economy.data, { siteId: cfg.id, score }, todayKey)`；`claimed` 为真时发 +¥200 +150 EXP、`stats.weeklyChallenges += 1`、通知 `weeklyChallenge` 成就，toast 追加「· 本周挑战 +¥200 / +150 EXP」；`Achievements.js` 新增 `st_weekly1`「周挑战先锋」（1 次，+180 / +120 EXP）与 `st_weekly4`「周挑战达人」（累计 4 次，+380 / +260 EXP / +1 技能点），成就 101 → **103**（特技 13 → 15）。

## 5. 验证计划 `[x]`
- 单元测试：新增 `ringTossSystem`（9）、`weeklyChallenge`（11）、`lowHpAudio`（5）、`policeWitness`（3），扩容 `policeVision`（12 → 14）、`saveData`（22 → 25）、`achievements`（11 → 12）与 `stunts` 计数；预计 37 文件 / 460+ 用例。
- 端到端：新增 `tests/e2e/city413.spec.js` 4 用例；全量 e2e 通过。
- `pnpm test` / `pnpm build`（子路径 + 正式）/ `pnpm test:audit` / `pnpm test:e2e` / `tests/tools/stress.mjs` 全部通过；更新 `docs/AUDIT-4.0.md` 4.13 增补、README 4.13、`PROJECT_STATUS.md` 4.13，新增 4.13 截图，提交推送并确认 GitHub Pages 部署成功。

---

## 6. 实现记录（4.13.0）

- **实现方式**：4 名子代理（ringtoss-413-dev / police-413-dev / feedback-413-dev / weekly-413-dev）再次遇 Token Plan 429：
  - ringtoss-413-dev 留下了完整的 `src/game/RingTossSystem.js`（start / update / throwRing / cancel）与 `tests/unit/ringTossSystem.test.js` 9 用例；主会话修正了 2 处浮点精确比较（`236.4` vs `236.39999999999998`，改为 `toBeCloseTo`），并在 `Game.js` 完成构造与 4 个委托接线（`_finishRingToss` 按原设计留在 Game）。
  - feedback-413-dev 留下了 `AudioManager.js` 常量 / 状态字段 / `unlock / setSfxEnabled / suspend / resume` 接线；主会话补全 `setLowHp / _scheduleLowHpBeat / _clearLowHpTimer / _playLowHpBeat` 及 `tests/unit/lowHpAudio.test.js`，并在 `HUD.js` / `Game.js` 完成同步与接取飘字。
  - police-413-dev 与 weekly-413-dev 未产出文件：由主会话完整实现 `searchScatterPoint / countWitnesses / witnessReport`、`WeeklyChallenge.js`、`saveData / GameMenus / StuntChallengeSystem / Achievements` 接线及全部单测 / e2e。
- **细节 / 偏差**：
  - `RingTossSystem` 头注释明确 `_finishRingToss` 仍由 Game 负责；`tests/unit/ringTossSystem.test.js` 的假 game 内置 `_finishRingToss` 镜像，9 用例覆盖 start 守卫 / 扣费 / 指针精度档位 / 3D 抛圈参数 / 特效 / 浮动字 / 冷却 / 三轮全中奖励 / 超时 / 取消 / 走远取消 / `update` 过期路径等；`Game.js` 4046 → **3969 行**。
  - `searchScatterPoint` 用追捕车序号 `chaserIndex`（主循环内 `let chaserOrdinal = 0; const chaserIndex = chaserOrdinal++;`）作为 `index`，确保首辆被处理的追捕车永远落在内环 0.35R（2★ 9.8 m），city411 的 `offsetDist ≈ 9.8` 断言继续成立；3 辆追捕车在 3★（R=34）时分别落在 11.9 / 17.0 / 22.1 m 三个环带。
  - `witnessReport` 只在 `wantedStars > 0` 时生效；目击者半径 14 m；更新 `lastSeen` / 活动 `wantedSearch` 圆心；仅在 `!spotted` 时清空追捕车搜索点并置 `searching = true`；`spawnTimer = min(current, 0.35)`；toast 节流 2.5 s（`_witnessToastT` 在构造器与 `reset()` 重置为 -9）。`WantedSystem.addHeat` 在星级 / toast 处理末尾调用，`heat < 1` 未升星时 `wantedStars` 为 0 → 不触发目击者报告。
  - 心跳：`AudioManager` 保留 4.13 子代理的常量/接线；主会话实现 `setLowHp`（记录 `_lowHpRequested/_lowHpCritical`；关闭时 `_lowHpOn=false` 并清定时器；相同状态不重置计时；无 ctx 或 `sfxOn=false` 时保持 armed，由 `unlock()` / `setSfxEnabled(true)` / `resume()` 启动；`_scheduleLowHpBeat(delay)` 首次延迟 0.25 s，后续按 0.95 / 0.62 s，`ctx.state === 'suspended'` 时 0.25 s 重试但不发声；`_playLowHpBeat` 三个 `_tone`：60/72 Hz 低频正弦主拍 + 轻三角泛音 + 间隔 0.13/0.11 s 的弱第二拍）。`HUD._syncLowHpFx` 用 `_lowHpAudioOn / _lowHpAudioCritical` 缓存只在状态变化时调用 `audio.setLowHp`；`hide()` / 关闭警示 / 死亡 / HP>25% 时调用 `(false,false)`。`Game._updateBoomerangs` 的 `step.caught` 分支新增「回旋镖已接住 / 可以再次掷出」世界飘字。
  - 每周挑战：`weeklyKeyForDay` 使用标准 ISO 8601 周算法（周四所在周为第 1 周）；`weeklySiteForDay` 用周一日期序号 `Math.floor(mondayMs / 7d)` 保证跨周 / 跨年连续轮换；`weeklyTargetForSite` 读 `challengeById(...).tiers` 最大值（32 / 26 / 24）；`weeklyStatus` 仅当存档 `weeklyChallenge.week === 当前 weekKey` 时沿用 best / claimed；`recordWeekly` 仅在本周站点匹配时写 `profile.weeklyChallenge = { week, best, claimed }`，`claimed` 返回值只在本次首次达标为 true（bonusCoins / bonusXp 对应 200 / 150，其余为 0），`done` 表示调用后是否已领取；非本周站点不改存档；非法日期 / 存档返回 `{ ok:false, reason, weekKey, siteId, target, best, claimed:false, done:false, bonusCoins:0, bonusXp:0 }`。`StuntChallengeSystem.finish` 在每日奖励之后调用 `recordWeekly` 并发奖 / 通知 / 写 `stats.weeklyChallenges` / toast 追加「· 本周挑战 +¥200 / +150 EXP」（金 / 银 / 铜与无奖牌均生效）；成就 `st_weekly1 / st_weekly4` 由 `weeklyChallenge` 事件驱动（默认 sum 累计）；`stunts` 分类 15、总数 103。
  - `GameMenus._profileStuntBoardHtml`：新增 `weeklyStatus(profile, today)` 与 `.pf-weekly-card`（`data-weekly-site/week/target/best/done`，`.pf-weekly-state` 文本 已完成 / 进行中，`.pf-weekly-site` / `.pf-weekly-reward` / `.pf-weekly-hint`），追加在三站 `.pf-grid` 之后、`#pf-stunt-board` 内部；`.pf-chapter` 仍 7。
  - 其它：`package.json` 4.13.0、`index.html` meta 4.13 与帮助弹窗（低血量心跳、目击者报警 / 分散搜索、每周挑战 / 新成就）；`docs/TODO-4.13.md`、README、AUDIT、PROJECT_STATUS 同步。

## 7. 验证结果（4.13.0）

- **Vitest**：**37 文件 / 461 用例全部通过**（新增 `ringTossSystem.test.js` 9、`weeklyChallenge.test.js` 11、`lowHpAudio.test.js` 5、`policeWitness.test.js` 3；`policeVision.test.js` 12 → 14（searchScatterPoint / countWitnesses）；`saveData.test.js` 22 → 25（normalizeWeeklyChallenge / stats.weeklyChallenges / round-trip）；`achievements.test.js` 11 → 12、`stunts.test.js` 计数 103 / 特技 15）。
- **Playwright**：**16 文件 / 74 用例通过**（全量；新增 `city413.spec.js` 4 用例：① `RingTossSystem` 委托（源码 + 命中计数、开局扣费 / 投圈完美 +¥12 / 统计 / 3D 抛圈 / 取消恢复出拳 / 超时经委托 update 结算 ringTossGames +1）；② 警察分散搜索与目击者报警（3★ 三追捕车 `searchOffset` 距 `lastSeen` 分别落在 11.9 / 17.0 / 22.1 m 三环带；`witnessReport(999,999)=false`；有目击者时刷新 `lastSeen` / 搜捕圈、清空追捕车 `searchOffset/searchT`、`spawnTimer ≤0.35`、toast「目击者报警！」且 2.5 s 内不重复；真实 `_addHeat(1.0)` 在路人旁触发目击者报告与 toast）；③ 低血量心跳（HUD 调 `audio.setLowHp`：`20 HP → [true,false]`、`8 HP → [true,true]`、同状态不重复调用、`60 HP → [false,false]`、关闭警示 `→ [false,false]`、重开 `→ [true,true]`、回满 / 死亡不再调用；回旋镖接取时 `floater-layer` 含「回旋镖已接住 / 可以再次掷出」且手持道具恢复）；④ 每周挑战（本周站点 2 连招 12 分低于金牌线 → `weeklyChallenge.best=12 / claimed=false`、榜单「进行中」；达到金牌线 → `best ≥ target / claimed=true`、`stats.weeklyChallenges=1`、toast 含「本周挑战 +¥200 / +150 EXP」、`st_weekly1` 解锁、`st_weekly4` 进度 1、榜单「已完成」且 `.pf-chapter` 7；同周重玩不再发周奖励且不再弹本周挑战 toast）。既有 `city412 / city411 / city410 / city47 / city48 / city49` 等先行回归通过（首次全量结果见下方「已知偶发」）。
- **依赖图**：`node tests/tools/dep-graph.mjs` → **99 模块 / 296 边 / 0 循环 / 0 缺失导入**（新增 `RingTossSystem.js`、`WeeklyChallenge.js`）。
- **构建**：`pnpm build` 与子路径构建通过；app JS `index-CHBaAoFo.js` **895.31 kB / gzip 296.85 kB**、`three-vendor-BUQ2vwif.js` **686.92 kB / gzip 193.04 kB**、CSS `index-DmjrLc7k.css` **119.13 kB / gzip 23.76 kB**、HTML **37.50 kB / gzip 11.33 kB**（子路径 HTML 37.52 kB / gzip 11.34 kB，前缀 `/game_3d/assets/`）。
- **压力测试**：基线 37.9 FPS / 26.4 ms / p95 40.3 / 427 calls / 1.57 M 三角 / 行人 2.00 ms / `_updatePlaying` 1.52 ms（max 9.5）/ `sm.render` 19.69 ms；100 车 34.5 FPS；200 NPC 36.2 FPS；500 动态对象 Instanced 38.3 FPS（431 calls）；5 警车追捕 35.6 FPS；480 粒子 34.7 FPS；组合极端 44.5 FPS；动态灯光 x6 36.2 / x12 36.0 FPS；堆 104–122 MB；`ERRORS none`；完整表格见 `docs/AUDIT-4.0.md` 4.13 增补。
- **截图**：`docs/screenshots/visual-weekly-challenge.jpg`（章节面板每日卡片 + 三站最佳 + 本周特技挑战「已完成 / 2026-W52 / 金牌线 24 分 / 本周最佳 24 分 / +¥200 · +150 EXP」）、`docs/screenshots/visual-witness-alarm.jpg`（路人旁边犯罪 → 通缉 ★2 +「目击者报警！」toast + 雷达搜捕圈）。
- **全量 e2e**：16 文件 / 74 用例 **一次通过（10.6m）**，无新增偶发。
