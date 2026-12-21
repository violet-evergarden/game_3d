# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.13.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-21

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（37 文件 461 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/：app chunk + three-vendor chunk + CSS）
pnpm test:e2e                # 自动 build + preview + Playwright（16 文件 74 用例，约 11 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md` ~ `docs/TODO-4.13.md`、`docs/AUDIT-4.0.md`（含 4.1–4.13 增补）、`docs/screenshots/visual-*.jpg`。
- **用户偏好**：子代理 / 模型只使用 **DeepSeek-Flash**（当前默认会话模型），不要调用其他模型；可开启 Agent Team 模式，spawn 子代理时不指定 `model` 即继承主会话 DeepSeek-Flash（用 `general-purpose`）；**遇到选择默认选推荐方案（yes），不要反复询问**。
- **Agent Team 记录**：4.10 的 3 名子代理正常完成；4.11 与 4.13 的 4 名子代理均在首次 / 第二次请求触发 Token Plan 429 额度上限（4.11 未产出文件；4.13 ringtoss 留下 `RingTossSystem.js` + 单测，feedback 留下 `AudioManager.js` 部分脚手架，police / weekly 未产出）；4.12 未重试子代理。按约定不重试、不换模型，主会话直接接管完成。下一轮如需子代理可先观察额度，遇到 429 直接由主会话实现。

## 二、版本演进摘要

| 版本 | 主题 | 核心内容 |
| --- | --- | --- |
| 1.x – 3.1 | 环岛 → 开放世界 → 动态城市 → 视觉升级 | 鹈鹕自行车、GTA 开放世界（海港/沙滩/室内/任务/经济/通缉）、动态车流/公交/居民作息/事件、PBR + ACES + IBL + 天气 + 四档画质 |
| 4.0 | 长期成长系统 | 等级 / 技能树 + 特殊技能、收集品、10 种自行车、6 类带 AI 对手竞速、成就、v4 版本化存档与导出导入；Vitest + Playwright + 压力 / 依赖工具 |
| 4.1 | 城市职业与智慧城市 | 出租车 / 快递职业、感应式自适应红绿灯、事故拖车、雷达点击导航点、自适应音乐与区域环境声 |
| 4.2 | 街头特技、城市章节与海滨嘉年华 | 空中特技与 3 处飞坡、6 章城市章节与头衔、海滨嘉年华（摩天轮 / 旋转木马 / 小吃摊）、自动备份、暂停快捷入口 |
| 4.3 | Bug 狩猎与性能优化 | 主线数据断链、保释软锁、导入恢复重开、载具归还、警车清理、保释任务失败、售货机 / 小鱼统计、HTML 转义、雷达量程、横屏布局、`#app` 防滚动偏移；点光池化、行人空间网格、吊舱实例化与静态合并 |
| 4.4 | 多存档槽位、嘉年华烟花、警察战术与架构拆分 | 3 存档槽位 + 每槽 3 份轮换备份、夜间烟花秀、警察钉刺带与爆胎操控、玩家应急车辆信号优先、`WaypointSystem` 拆分 |
| 4.5 | 自行车改装、幸运抽奖、乘骑城市联动与传奇挑战 | 自行车改装（3 线 × 3 级）、幸运抽奖摊位、乘坐时城市继续运转与夜间烟花成就、通关后日谈「传奇挑战」（头衔「港城传奇」） |
| 4.6 | GTA 风格 100 HP、GTA HUD 布局与移除旧道路积分 | 100 HP 健康模型（护盾 40 点吸收池 / Second Wind / 低血量告警 / 消耗品回血）、GTA HUD、WASTED / BUSTED 卡片、删除 `ScoreSystem.js` 与最高分读写 |
| 4.7 | 近战武器、海滩特技挑战与嘉年华幸运套圈 | 近战武器 4 件 + 修车厂工具柜 + Q / 芯片切换；沙滩 60 秒特技连招挑战；嘉年华第 4 摊位「幸运套圈」时机条；成就 84 项 |
| 4.8 | 弹弓远程武器、手持模型、三地特技挑战与存档槽位改名 | 弹弓 + `Projectiles.js` 投射物；`HeldWeapons.js` 手持模型与挥击；沙滩 / 码头 / 球场三处特技挑战与每站最佳；存档槽位重命名 + 导出文件名；成就 92 项；`three-vendor` 代码分割 |
| 4.9 | 通缉搜捕圈、武器强化、3D 抛圈与 HudState 抽离 | 通缉搜捕圈（`WantedSearch.js` + 雷达圆环 + 五星逃脱）；武器强化（4 件 × 3 级，存档 `weaponUpgrades`）；套圈 3D 抛圈飞行；`HudState.js` 纯构建器；成就 95 项 |
| 4.10 | 回旋镖武器、警察视线搜捕、每日特技挑战与 RideSystem 拆分 | 回旋镖（第 6 件武器 + `Boomerang.js` + 3 级强化）；警察视线遮挡与搜捕（`PoliceVision.js`、`spotted / nearestPlayer`）；每日特技挑战与三站最佳榜（`DailyChallenge.js` + `#pf-stunt-board`）；`RideSystem.js` 抽离；成就 99 项 |
| 4.11 | 警察视野锥与圈内搜索、回旋镖手持模型、每日连续打卡与 WantedSystem 拆分 | 视野锥（±70° + `inVisionCone`）；圈内绕行搜索（`searchWanderPoint`）与远距 `_spawn` 修复；回旋镖手持模型（5 Mesh）与投掷姿态；每日连续打卡（`dailyChallenge { date, streak, best }`、`dailyStreak`、`st_streak3 / st_streak7`、`.pf-stunt-streak`、雷达 `daily` 标记）；`WantedSystem.js` 抽离；成就 **101 项** |
| 4.12 | 低血量警示、回旋镖手持同步、雷达每日边缘标记与 StuntChallengeSystem 拆分 | 低血量屏幕边缘红色脉动警示（≤25% / ≤10% 危急，`#low-hp-vignette`，设置可关并随存档设置同步）；回旋镖飞行期间手持道具隐藏（`setSuppressed`）；雷达每日站点越界边缘标记（`radarRimMarker`）；`StuntChallengeSystem.js` 抽离（Game.js 4046 行） |
| 4.13 | 每周特技挑战、警察分散搜索与目击者报警、低血量心跳与 RingTossSystem 拆分 | **每周特技挑战**（`WeeklyChallenge.js`、ISO 周轮换站点、金牌线 32/26/24、首次达成 +¥200 / +150 EXP、存档 `weeklyChallenge { week, best, claimed }` + `stats.weeklyChallenges`、`.pf-weekly-card`、`st_weekly1 / st_weekly4` → 成就 **103 项**）；**警察**三环分散搜索（`searchScatterPoint`：0.35R / 0.50R / 0.65R）+ **目击者报警**（`countWitnesses / witnessReport`，14 m 内路人、刷新 lastSeen / 搜捕圈 / 清空搜索点 / 增援 ≤0.35 s / toast 2.5 s 节流）；**低血量合成心跳**（`AudioManager.setLowHp`，0.95 / 0.62 s，HUD 状态变化驱动）；回旋镖接取飘字；**`RingTossSystem.js`** 抽离（Game.js **3969 行**） |

## 三、已完成任务（截至 4.13）

- [x] 4.0 ~ 4.12 全部内容（见 `docs/TODO-4.0.md` ~ `TODO-4.12.md`）。
- [x] 4.13 全部内容（详见 `docs/TODO-4.13.md`、`docs/AUDIT-4.0.md` 4.13 增补）：
  - `RingTossSystem.js`：新增 `src/game/RingTossSystem.js`（125 行，`start(prompt) / update(dt) / throwRing() / cancel({silent})`，状态 `ringToss / ringStall` 与 `_finishRingToss` 留在 Game）；`Game.js` 构造 `this.ringTossSystem = new RingTossSystem(this)`，`startRingToss / _updateRingToss / _throwRing / _cancelRingToss` 改为薄委托；`Game.js` 3969 行；`tests/unit/ringTossSystem.test.js` 9 用例（子代理初稿，主会话修正两处浮点断言）。
  - 警察分散搜索 + 目击者报警：`PoliceVision.js` 新增 `searchScatterPoint(lastSeen, { index, elapsed, searchRadius })`（`R = clamp(searchRadius,12,48)`，`layer = index mod 3`，半径 `clamp(R × (0.35 + 0.15 × layer), 6, 30)`，角度 `elapsed × 0.55 + index × π/2`）与 `countWitnesses(px, pz, pedestrians, { radius = 14, max = 99 })`（wx/wz、x/z、pos 兼容，跳过 hidden/inside/非法）；`PoliceSystem.js` 维护 `chaserOrdinal`，`searching` 时 `searchOffset = searchScatterPoint(lastSeen, { index: chaserIndex, elapsed, searchRadius: wantedSearch?.radius || 22 })`（首辆追捕车仍为 0.35R，2★ 9.8 m 与 city411 兼容；3★ → 11.9 / 17.0 / 22.1 m）；新增 `witnessReport(x, z)`（需 `wantedStars > 0` 且 14 m 内有目击者：刷新 `lastSeen` 与活动 `wantedSearch` 圆心；未目击时清空追捕车 `searchOffset / searchT`、`searching = true`；`spawnTimer ≤ 0.35`；toast「目击者报警！」节流 2.5 s；`_witnessToastT` 构造器 / `reset()` 重置）；`WantedSystem.addHeat` 末尾调用 `g.police?.witnessReport?.(g.player.x, g.player.z)`。
  - 低血量心跳 + 接取飘字：`AudioManager.js` 导出 `lowHpHeartbeatInterval(critical)`（0.95 / 0.62 s），常量 `LOW_HP_BEAT_NORMAL / CRITICAL`、`LOW_HP_RETRY_DELAY 0.25`，新增 `setLowHp(active, critical)` 与 `_scheduleLowHpBeat / _clearLowHpTimer / _playLowHpBeat`（双拍低频合成；`unlock / setSfxEnabled / suspend / resume` 接线；相同状态不重置计时；无 ctx / SFX 关闭 / suspended 安全）；`HUD._syncLowHpFx` 用 `_lowHpAudioOn / _lowHpAudioCritical` 只在状态变化时调用 `audio.setLowHp(low, critical)`；`Game._updateBoomerangs` 的 `step.caught` 增加飘字「回旋镖已接住 / 可以再次掷出」。
  - 每周挑战：新增 `src/game/WeeklyChallenge.js`（241 行，`WEEKLY_CHALLENGE` SITES / BONUS_COINS 200 / BONUS_XP 150、`localDayKey`、`weeklyKeyForDay` ISO 8601 `YYYY-Www`、`weeklySiteForDay` 周一序号 mod 3、`weeklyTargetForSite` 金牌线 32/26/24、`isWeeklySite`、`weeklyStatus`、`recordWeekly`）；`saveData.js` 默认 `weeklyChallenge: { week:'', best:0, claimed:false }`、`normalizeWeeklyChallenge`（周键正则 `/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/`、best 0..9999、claimed 布尔）、`stats.weeklyChallenges` 加入 `defaultStats` / `STAT_NUMERIC`；`GameMenus._profileStuntBoardHtml` 在三站 `.pf-grid` 后追加 `.pf-weekly-card[data-weekly-site/week/target/best/done]`（`.pf-weekly-state` 已完成 / 进行中、站点 / 金牌线 / 本周最佳 / `+¥200 · +150 EXP`），`.pf-chapter` 仍 7；`StuntChallengeSystem.finish` 调用 `recordWeekly(g.economy.data, { siteId: cfg.id, score }, todayKey)`，`claimed` 为真时发 +¥200 +150 EXP、`stats.weeklyChallenges += 1`、通知 `weeklyChallenge`，toast 追加「· 本周挑战 +¥200 / +150 EXP」；`Achievements.js` 新增 `st_weekly1`「周挑战先锋」（1 次，+180 / +120 EXP）与 `st_weekly4`「周挑战达人」（累计 4 次，+380 / +260 EXP / +1 技能点），成就 101 → **103**（特技 13 → 15）。
  - 文案 / 帮助：`package.json` 4.13.0、`index.html` meta 4.13 与帮助弹窗（低血量心跳、目击者报警 / 分散搜索、每周挑战与 2 项新成就）；README / 文档同步。
- [x] 自动化测试：Vitest **37 文件 461 用例** + Playwright **16 文件 74 用例** + 依赖分析（99 模块 / 296 边 / 0 循环）+ 压力测试；4.13 新增 `tests/unit/{ringTossSystem,weeklyChallenge,lowHpAudio,policeWitness}.test.js` 与 `tests/e2e/city413.spec.js`（4），扩容 `policeVision / saveData / achievements / stunts`。
- [x] 文档：`docs/TODO-4.13.md`（COMPLETED）、`docs/AUDIT-4.0.md` 4.13 增补、README 4.13（含 2 张 4.13 截图）、本文件、`package.json` 4.13.0、`index.html` meta、`docs/screenshots/visual-{weekly-challenge,witness-alarm}.jpg`。

## 四、正在进行任务

- 无进行中的半成品代码。4.13 已验证：
  - `pnpm test`：37 文件 **461/461** 通过；`pnpm test:audit`：99 模块 / 296 边 / **0 循环依赖 / 0 缺失导入**；`pnpm exec playwright test`：16 文件 **74/74** 通过（全量一次通过，10.6m）。
  - `pnpm build` 通过：app JS `index-CHBaAoFo.js` 895.31 kB / gzip 296.85 kB、`three-vendor-BUQ2vwif.js` 686.92 kB / gzip 193.04 kB、CSS `index-DmjrLc7k.css` 119.13 kB / gzip 23.76 kB、HTML 37.50 kB / gzip 11.33 kB；子路径构建（`GITHUB_ACTIONS=true GITHUB_REPOSITORY=violet-evergarden/game_3d`）通过，HTML 37.52 kB / gzip 11.34 kB，资源前缀 `/game_3d/assets/`，无 1500 kB 体积警告。
  - 压力复测（最终构建，headless Chromium 1440×900，high 档，`ERRORS none`）：基线 37.9 FPS / 26.4 ms / p95 40.3 / 427 calls / 1.57 M 三角 / 行人 2.00 ms / `_updatePlaying` 1.52 ms（max 9.5）/ `sm.render` 19.69 ms；100 车 34.5 FPS；200 NPC 36.2 FPS；500 动态对象 Instanced 38.3 FPS（431 calls）；5 警车追捕 35.6 FPS；480 粒子 34.7 FPS；组合极端 44.5 FPS / `_updatePlaying` 1.33 ms；动态灯光 x6 36.2 / x12 36.0 FPS；堆 104–122 MB；完整表格见 `docs/AUDIT-4.0.md` 4.13 增补。
  - 浏览器探针 / `city413.spec.js` 4 用例：`RingTossSystem` 委托 + 完整套圈流程；警察三环分散搜索 11.9 / 17.0 / 22.1 m + 目击者报警 + `_addHeat` 触发；低血量心跳 `setLowHp` 调用序列 + 回旋镖接取飘字；每周挑战 12 分未达标 → 金牌 24 分达标领奖 / 成就 / 榜单 / 同周重玩不重复发奖；全部无 console error / pageerror。
- 发布状态：4.13 随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 保障通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

### 4.14 候选（按价值排序）

1. **继续架构拆分 `Game.js`（3969 行）**：`HudState / RideSystem / WantedSystem / StuntChallengeSystem / RingTossSystem` 已抽离；下一步抽 `CarControlSystem`（车辆上下车 / 驾驶物理 / 碰撞 / 爆胎）或 `Collectibles / RaceManager` 编排或 `Weather / Quality` 接线，附单测并保持 74 项 e2e 全绿。
2. **警察深化四期**：5★ 特警 / 直升机聚光灯、路障与搜捕圈联动、搜捕阶段警车下车搜查 / 步行警员、钉刺带对 AI 车生效、目击者逃跑 / 报警动画与多级目击（不同距离权重）、犯罪目击者报警直接增加热度或延长追捕。
3. **战斗与武器扩展**：武器第 4 级「觉醒」、更多投掷物（香蕉皮 / 烟雾弹 / 燃烧瓶）、近战连击 / 格挡、弹弓连发 / 弹药变体、回旋镖接取后短暂强化 / 连击特效、低血量心跳随距离 / 耳机增强等。
4. **每周 / 长期目标扩展**：每周挑战历史记录（最近 4 周 / 周最佳榜）、每周限定规则（限时 / 连续特技 / 指定连招）、每日挑战主界面 HUD 提示、竞速 / 职业每日任务、成就点数 / 勋章展示。
5. **嘉年华二期**：幸运抽奖转盘动画与小游戏化、套圈移动靶 / 难度档位、节日限定烟花 / 摩天轮夜景拍照模式、乘坐时允许拾取 / 与事件互动。
6. **体验与性能**：低配设备画质建议、首次进入车辆几何分帧 GPU 预上传、槽位颜色 / 图标、行人 `_placeItem` 实例合并 / LOD、`SpawnSystem` 对象池、HUD 状态对象复用、LOS / 视野锥按帧分片、低血量暗角透明度调节。

**4.13 简化项（非阻塞）**
- `RingTossSystem` 只迁移 4 个方法（`start / update / throwRing / cancel`），`_finishRingToss` 的回合结算 / 成就 / 三环奖励仍在 Game；`RingTossRound` 状态机未动。
- 警察分散搜索仅在 `searching` 时生效且车辆仍沿道路寻路（搜索点可能落在街区内）；`witnessReport` 需 `wantedStars > 0`、只按 14 m 距离统计目击者（不检查视线 / 逃跑）、不直接加热度；搜索点每 2.8 s 重算；`_spawn` 远距规则不变。
- 低血量心跳为纯合成双拍（无采样 / 空间化）；与视觉暗角共用 25% / 10% 阈值，只在 HUD 可见且 `lowHpFx` 开启时播放；暂停（suspended）期间 0.25 s 轻量重试不发声；回旋镖每次接住都弹飘字（含多颗连续接住）。
- 每周挑战按 ISO 周（周一至周日）与周一序号 mod 3 轮换站点；目标固定站点金牌线（32/26/24），奖励固定 +¥200 / +150 EXP，无难度档位 / 排行榜；存档仅保留当前周记录（不保存历史周）；`st_weekly4` 统计累计完成次数而非连续周数。

**4.12 简化项**
- 低血量警示仅视觉 + 4.13 心跳音效（无画面模糊 / 震动）；阈值固定；HP 0 不显示暗角。
- 回旋镖手持抑制是全局「任意一颗在飞即隐藏」；`_mountBike` 不清理飞行中的回旋镖，下车后若仍有一颗在飞会保持隐藏直到接住 / 清空；弹弓石子不触发手持抑制。
- 雷达边缘每日标记不显示距离数字 / 文本；`0.92 * range` 为经验阈值。
- `StuntChallengeSystem` 只迁移 4 个方法，`StuntChallengeState` 计时 / 计分、HUD 追踪器 / 挑战牌交互仍在 `StuntChallenge.js / HUD.js / InteractionManager`；`stuntChallenge / _challengeLoaner` 字段留在 Game。

**4.11 简化项**
- 视野锥为 360° 平面锥（无高度 / 遮挡内部视野）；≤9 m 无视朝向与遮挡；巡逻车与追捕车共用同一目击逻辑；`witnessReport` 复用同一 `lastSeen` / 搜索圈。

**4.10 简化项**
- 回旋镖命中为 2D 扫掠判定（不检测建筑遮挡）；回程只追踪玩家当前位置（目标无效退回出手点），无碰撞；最多同时 2 个在飞。
- 警察视线不阻挡子弹 / 投掷物；每帧对每辆活动警车做一次 LOS 采样（1.5 m 步长）。
- 每日挑战无补签；每日卡片只显示在章节面板，不显示在主 HUD。
- `RideSystem.js` 只迁移 `_updateRide` 主体，乘坐的进入 / 退出仍由 `Carnival` 与 `Game` 交互入口处理。

**4.9 简化项**
- 搜捕圈不可见时仅给雷达边缘菱形方向标记；武器强化只强化数值；3D 抛圈仅视觉飞行（逻辑仍即时判定），3 个池化 Torus 无物理碰撞。

## 六、已知 Bug / 注意事项

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：几何一次性 GPU 上传；分帧预上传未实现。渲染提交仍是 headless 首要瓶颈（`sm.render` ~18–28 ms/帧），headless FPS 仅作相对比较。
- 启动预热 38 个车流原型增加约 0.3 s；场景常驻 4 盏点光（室内 2 + 事件 2，空闲强度 0）。
- 4.13 RingTossSystem：`Game.ringTossSystem = new RingTossSystem(this)` 在构造器 `ringToss / ringStall` 初始化之后创建；`startRingToss / _updateRingToss / _throwRing / _cancelRingToss` 均为薄委托（源码包含 `this.ringTossSystem.xxx`，`city413` 有断言）；`_finishRingToss(summary)` 仍在 Game（由委托方法内部通过 `g._finishRingToss` 调用）；`RingTossSystem` 内 `cancel` 被 `update` 调 `this.cancel(...)`；新增 `RingTossSystem.js` 在 `update` 发现走远 / 状态非法时调用 `cancel`，无循环引用。
- 4.13 警察：`searchScatterPoint` 在 `PoliceSystem.update` 主循环中按 `chaserIndex`（仅统计 `chooser && !spent` 的追捕车，倒序循环序）作为 `index`；`city411` 仍期望首个 chase 车 `searchOffset` 距 `lastSeen` ≈ 9.8 m（2★ R=28 → 0.35R）；3★ R=34 时三车约 11.9 / 17.0 / 22.1 m；`witnessReport` 用 `g.pedestrians?.list` 的 `wx/wz`，要求 `g.wantedStars > 0`；`_witnessToastT` 是 PoliceSystem 实例字段，节流 2.5 s（用 `game.elapsed`），`reset()` 归 -9；`WantedSystem.addHeat` 末尾调用 `g.police?.witnessReport?.(g.player.x, g.player.z)`；`city413` 中由于存在真实行人，直接调用 `_addHeat` 可能立即触发目击者 toast（属预期）。
- 4.13 心跳：`AudioManager.setLowHp(active, critical)` 用 `_lowHpRequested/_lowHpOn/_lowHpCritical/_lowHpTimer/_lowHpTimerCritical`；首次调度延迟 `LOW_HP_RETRY_DELAY = 0.25 s`；正常间隔 0.95 s、危急 0.62 s；无 ctx 或 SFX 关闭时保持 `_lowHpOn = true` 仅 armed，`unlock()` / `setSfxEnabled(true)` / `resume()` 在 `_lowHpTimer === null` 时启动；`suspend()` 清定时器但保留 `_lowHpOn`，`resume()` 重启；心跳回调在 `ctx.state === 'suspended'` 时每 0.25 s 重试不发声；HUD `_syncLowHpFx` 只在 low / critical 变化时调用 `audio.setLowHp`（缓存 `_lowHpAudioOn/_lowHpAudioCritical`），隐藏 / 关闭警示 / 回血 / 死亡会调 `(false,false)`；`city413` 通过包装 `g.audio.setLowHp` 断言调用序列；`lowHpAudio.test.js` 用假 ctx + fake timers，测试 `setSfxEnabled` 需 stub `_updateGains`、`suspend/resume` 需提供 ctx 方法。
- 4.13 每周挑战：`WeeklyChallenge.weeklyKeyForDay` 用 ISO 8601（周一为一周开始，周四所在周为第 1 周）；`weeklySiteForDay` 用周一日期序号 `Math.floor((dateMs - (dow-1)*day) / 7d)` 轮换（与 ISO 周键边界一致）；`recordWeekly(profile, { siteId, score }, dayKey)` 只在本周站点匹配时写 `profile.weeklyChallenge = { week, best, claimed }`；`claimed` 返回值只为「本次首次达成」true，`done` 为调用后领取状态；`StuntChallengeSystem.finish` 在每日奖励后调用（`todayKey` 已在函数内计算），`stats.weeklyChallenges` 递增；`GameMenus` 的 `.pf-weekly-card` 位于 `#pf-stunt-board` 内三站 `.pf-grid` 之后，不改 `.pf-chapter` 数量；`Achievements` 总数 103 / 特技 15；`city413` 每周用例动态计算 ISO 周键与当周站点，`score = 2 连招 = 12 分` 低于任意站点金牌线（24/26/32），达标组合数 `Math.ceil(target / 6)`。
- 4.12 注意事项仍有效：低血量警示需改真实 `g.player.hp`；回旋镖抑制以 `boomerangs.length > 0` 判断；`radarRimMarker` 与 `Radar.draw` 同投影；`StuntChallengeSystem` 字段留在 Game。
- 4.11 注意事项仍有效：`canSeePlayer` 仅在有限 `copYaw` 时查视野锥；`farFromSeen` 80 m；`profile.dailyChallenge = { date, streak, best }`；`dailyStatus` 形状不变；`city47` 预置 `dailyChallenge.date`；`WantedSystem` 字段留在 Game。
- 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 高负载下偶发；`city45.spec.js` 已改为乘坐期间轮询等待活动车辆 ≤4 s；`city46.spec.js` GTA HUD 已改为轮询等待武器芯片 / 速度表状态 ≤1.6 s；`city48.spec.js` 弹弓首次命中只断言 hp 1 且 state 非 ko / dead；`city49.spec.js` 手动步进 `_updateWanted` 前先 `pauseRun()`；`city410` 警察视线把玩家放 `cop.yaw` 正前方 12 m；`city411` 视野锥把玩家放警车正后方 12 m；`city412` 低血量用真实 `g.player.hp`、刷新后重等 boot、雷达用独立 canvas 读像素；`city413` 套圈用例使用相对金币差（首次升级 / 成就金币会改变绝对值）、每周用例动态计算周键与站点；`bugfix43.spec.js` 坡道网格 9；烟花 e2e 需等待夜间；自适应信号测试需 `__sigIso`。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`。
2. **存档**：v4 单版本 + 追加字段 + 归一化；槽位 1 沿用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键；每槽 3 份轮换备份；`normalizeProfile` 是唯一导入净化入口（白名单字段、数值校验、旧 `stats.visited` → `stats.visits` 折叠、`bikes.upgrades` 稀疏清洗、`weapons` 经 `normalizeWeapons`、4.8 `stuntChallengeBests` 经 `normalizeStuntChallengeBests`、4.9 `weaponUpgrades` 经 `normalizeWeaponUpgrades`、4.10/4.11 `dailyChallenge { date, streak, best }` 经 `normalizeDailyChallenge`、4.13 `weeklyChallenge { week, best, claimed }` 经 `normalizeWeeklyChallenge`、`stats.dailyChallenges / weeklyChallenges` 在 `STAT_NUMERIC`）；`normalizeSettings` 含 `lowHpFx`；最高分已退役；槽位名称是本地 UI 元数据独立键。
3. **真源统一**：旅行里程 `records.*`；探索 `stats.visits`；自行车属性 `resolveBikeStats`；章节 `profile.chapters.completed`；玩家最大生命 `Game.maxHp()`；玩家伤害 `Game._damagePlayer`（`Health.js`）；武器数据 `weaponDef` + 强化 `resolveWeaponStats(id, economy.data.weaponUpgrades)`（`Game._currentWeapon()` 为唯一入口）；特技挑战配置 `challengeById(siteId)`；投射物 `Projectiles.js`；回旋镖 `Boomerang.js`；警察视线 / 视野锥 / 搜索点 / 目击者 `PoliceVision.js`；每日挑战与连续 `DailyChallenge.js`；每周挑战 `WeeklyChallenge.js`；通缉搜索 `WantedSearch.js`；通缉状态机 `WantedSystem.js`；特技挑战流程 `StuntChallengeSystem.js`；幸运套圈流程 `RingTossSystem.js`；HUD 状态 `HudState.js`；嘉年华乘坐更新 `RideSystem.js`。
4. **纯逻辑 / 薄封装拆分**：`PoliceVision.js`（含 `inVisionCone / searchWanderPoint / searchScatterPoint / countWitnesses`）、`DailyChallenge.js`、`WeeklyChallenge.js`、`Radar.js` 的 `radarRimMarker`、`AudioManager.lowHpHeartbeatInterval` 为纯函数可 Vitest 直测；`WantedSystem / RideSystem / StuntChallengeSystem / RingTossSystem` 为「薄封装 Game」系统类（依赖 Game 公共字段 / API，不复制状态）；`HeldWeapons.js` 只依赖 THREE，有单测。
5. **通缉 / 特技 / 套圈系统**：`Game` 分别委托 `WantedSystem / StuntChallengeSystem / RingTossSystem`；`PoliceSystem` 用 `PoliceVision.canSeePlayer(copYaw)` 产出 `spotted`，未目击时在搜捕圈三环带分散搜索，目击者报警刷新最后目击点；普通 / 伪装 / 隐藏三条路径保持 4.0 以来手感。
6. **HUD 推送**：`Game` 每帧 `this.hud.update(buildHudState(this))`（4.9 起）；武器切换用 `HUD.setWeapon(def, { canCycle })` 主动推送；HUD 管理低血量暗角 class 与心跳音效状态；`HUD.hideRingToss / hideChallenge` 处理不走 `HUD.update` 的 `RideSystem.update` 取消路径。
7. **健康模型（4.6）**：100 HP 基线、无自动回血、护盾 40 点吸收池、1.8 s 无敌帧、Second Wind 1 HP + 3.2 s 无敌（60 s 冷却）；HP / 护盾不入档；4.12 低血量屏幕边缘警示 + 4.13 合成心跳阈值 25% / 10%。
8. **模块边界**：纯数据 / 纯逻辑（`BikeTypes / Chapters / Stunts / Health / Weapons / Boomerang / StuntChallenge / RingToss / Projectiles / WantedSearch / PoliceVision / DailyChallenge / WeeklyChallenge / HudState / saveData / SpikeStrips 纯函数 / Fireworks 调度 / Radar radarRimMarker / lowHpHeartbeatInterval`）可 Vitest 直测；角色视觉（`Pelican / PelicanAnimation / HeldWeapons`）只依赖 THREE；场景系统（`Carnival / Fireworks / WaypointSystem`）通过 `Game` 编排。
9. **灯光 / 性能预算**：场景常驻 4 盏 PointLight；行人 8 m 分桶 + 4 m 空间网格；烟花环形粒子池 ≤500；石子池 8 球体；抛圈池 3 Torus；回旋镖池 2 个 V 形 Group；`_updateShots / _updateBoomerangs / _updateRingFx` 空列表零开销；LOS 采样只在通缉且存在活动警车时执行；视野锥为 O(1) 点积；搜索点每 2.8 s 重算；雷达 `daily` 每 2 帧组装一次；低血量暗角为纯 CSS class 切换；心跳为 setTimeout 调度 + 3 个短音调。
10. **构建拆分**：Vite 8 `rolldownOptions.output.codeSplitting.groups` 将 Three.js 拆为 `three-vendor` 长缓存包（app 895.31 kB / gzip 296.85 kB + vendor 686.92 kB / gzip 193.04 kB）。
11. **Agent Team 流程**：互不重叠文件所有权 + 禁用 build/e2e + 主会话跨模块接线 / 审查 / 补测试 / 文档部署；4.10 的 3 名 DeepSeek-Flash 子代理成功并行交付；4.9 / 4.11 / 4.13 遇 429 由主会话兜底（4.13 保留部分子代理初稿）；4.12 未重试子代理。后续如再遇 429 直接主会话实现。
12. **测试策略**：纯逻辑 Vitest；真实交互 / UI / 布局 / 下载 Playwright（`city413.spec.js` 守护 4.13）；压力与依赖分析写入 `tests/tools/*.json`。

## 八、模块速查（4.13 更新 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/RingTossSystem.js` | **4.13 新增**：`class RingTossSystem { start(prompt); update(dt); throwRing(); cancel({silent}) }`（原 Game 套圈四方法；`ringToss / ringStall` 与 `_finishRingToss` 留在 Game） |
| `src/game/WeeklyChallenge.js` | **4.13 新增**：`WEEKLY_CHALLENGE / localDayKey / weeklyKeyForDay / weeklySiteForDay / weeklyTargetForSite / isWeeklySite / weeklyStatus / recordWeekly` |
| `src/game/PoliceVision.js` | 4.10–4.13 `POLICE_VISION / hasLineOfSight / inVisionCone / canSeePlayer / searchWanderPoint / searchScatterPoint / countWitnesses` |
| `src/game/PoliceSystem.js` | 4.13 `chaserOrdinal` 三环 `searchOffset`、`witnessReport(x,z)`、`_witnessToastT`；4.11 `spotted / nearestPlayer / searching / copYaw / _spawn` 远距中心 lastSeen |
| `src/game/StuntChallengeSystem.js` | 4.13 `finish` 接入 `recordWeekly` 发奖 / `stats.weeklyChallenges` / `weeklyChallenge` 通知 / toast；4.12 `start / removeLoaner / cancel / finish` |
| `src/game/WantedSystem.js` | 4.13 `addHeat` 末尾调用 `g.police?.witnessReport?.(g.player.x, g.player.z)`；4.11 `addHeat / reset / update` |
| `src/game/Game.js` | 总控（**3969 行**）：4.13 委托 `ringTossSystem`、回旋镖接取飘字、`_syncBoomerangSuppression`、低血量设置同步、`stuntSystem / wanted / rides`、回旋镖池、搜捕圈、每日连续 / 雷达 `daily`、`buildHudState` |
| `src/audio/AudioManager.js` | 4.13 `lowHpHeartbeatInterval / setLowHp / _scheduleLowHpBeat / _clearLowHpTimer / _playLowHpBeat` + unlock / setSfxEnabled / suspend / resume 接线；既有合成音乐 / 音效 / 环境声 |
| `src/ui/HUD.js` | 4.13 心跳状态驱动（`_lowHpAudioOn/_lowHpAudioCritical`）；4.12 低血量暗角（`setLowHpFxEnabled / _syncLowHpFx`）；生命 / 护甲条、武器芯片、追踪器、套圈条 |
| `src/game/saveData.js` | 4.13 `weeklyChallenge { week, best, claimed }`（`normalizeWeeklyChallenge`）与 `stats.weeklyChallenges`；4.12 `normalizeSettings.lowHpFx`；4.11 `dailyChallenge`；4.9 `weaponUpgrades` 等 |
| `src/ui/GameMenus.js` | 4.13 `.pf-weekly-card` 本周挑战卡片；4.11 `.pf-stunt-streak`；4.10 `#pf-stunt-board`；6 卡武器柜 / 强化 / 槽位改名 |
| `src/game/Achievements.js` | **103 项成就** · 11 分类（4.13 `st_weekly1 / st_weekly4`；4.11 `st_streak3 / st_streak7`；4.10 `cmb_boom1/10 / st_daily1/7` 等） |
| `src/game/PoliceSystem.js` / `HUD.js` / `Radar.js` / `HeldWeapons.js` / `Pelican.js` / `saveData.js` / `storage.js` / `Modals.js` / `SaveSystem.js` | 4.12 低血量警示 / 回旋镖抑制 / 雷达边缘标记 / 设置同步；既有系统 |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 461 单元（37 文件）+ 74 端到端（16 文件）+ 依赖分析（99 模块 / 296 边 / 0 循环）+ 压力测试 |
