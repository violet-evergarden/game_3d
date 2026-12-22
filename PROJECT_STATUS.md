# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.17.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-22

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（41 文件 531 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/：app chunk + three-vendor chunk + CSS）
pnpm test:e2e                # 自动 build + preview + Playwright（19 文件 81 用例，约 12–13 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md` ~ `docs/TODO-4.17.md`、`docs/AUDIT-4.0.md`（含 4.1–4.17 增补）与 `docs/UI-DESIGN.md`、`docs/screenshots/`（仅保留 README 展示的 6 张：`visual-menu / visual-foliage / visual-weekly-history / visual-opt-{sunset,night,storm}`）。
- **用户偏好**：子代理 / 模型只使用 **DeepSeek-Flash**（当前默认会话模型），不要调用其他模型；可开启 Agent Team 模式，spawn 子代理时不指定 `model` 即继承主会话 DeepSeek-Flash（用 `general-purpose`）；**遇到选择默认选推荐方案（yes），不要反复询问**。
- **Agent Team 记录**：4.10 的 3 名子代理正常完成；4.11、4.13 与 4.14 的 4 名子代理均在首次 / 第二次请求触发 Token Plan 429 额度上限（4.11 未产出文件；4.13 ringtoss 留下 `RingTossSystem.js` + 单测，feedback 留下 `AudioManager.js` 部分脚手架，police / weekly 未产出；4.14 的 render-414-dev / visual-414-dev / sim-414-dev / geometry-414-dev 分别留下 PostFX·SceneManager·Lighting / SkySystem·Environment·OuterWorld·MaterialLibrary·textures / Pedestrians / props 的部分编辑后 429）；4.12 未重试子代理；4.15 的 4 名子代理（foliage / police / weekly / carcontrol 415-dev）与 4.16 的 3 名子代理（warmup / camera / feel 416-dev）全部成功交付；5bfbb17（暗色电影 UI）由主会话完成；fce9872（明亮 Nintendo UI）的 GameMenus 子代理在写出 `GameMenus.js` + `gamenus.css` 后遇 429，由主会话审查、修复并验证；4.17 的 3 名子代理（camera-comfort-dev / collectibles-system-dev / weekly-medals-dev）全部交付，主会话完成 Game.js 接线、e2e 与文档。按约定不重试、不换模型，遇 429 由主会话直接接管审查、修复、补全并验证。下一轮如需子代理可先观察额度，遇到 429 直接由主会话实现。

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
| 4.14 | 画面与性能优化专项（不加新功能） | **渲染**：high 后处理 5 → 4 pass（`CombinedShader` FXAA 3.11 + 调色 + dither）、medium 0.75 调色、ultra bloom 真正全分辨率、初始尺寸预分配；high 阴影隔帧刷新 + texel 对齐、补光 / 轮廓光灯架、PMREM 签名跳过、自适应分辨率 2.4 s 快速降档 / 持续高帧率恢复；**CPU**：行人 1 m 可行走网格 + 内联实例矩阵 + 远距 LOD（行人 2.00 → 0.86 ms、`_updatePlaying` 1.52 → 0.90 ms、基线 37.9 → **43.9 FPS** / p95 40.3 → **26.6 ms**）；**画面**：银河星空 / 月面纹理 / 穹顶三停渐变 + 日冕、分层海面 + 落日反射 + 开阔东侧海平线、车漆玻璃反射、沙滩 / 集装箱等程序化纹理；云 / 客机 / 阴影源合批；雷达每日缓存；Game.js **3999 行** |
| 4.15 | 绿化实例化、警察目击分级、每周挑战历史与 CarControlSystem 拆分 | **绿化**：`Foliage.js`（`FoliageBatch` 按材质 InstancedMesh，树干静态 + 叶 / 花动态矩阵逐帧摆动，与旧版逐顶点等价）接入中央公园 5 棵树（13 → 7 mesh / 投影 10 → 5）与 City.js 公园 / 街道树；**警察**：目击分级（≤7 m close / ≤14 m far，`witnessTier / countWitnessesWeighted`）——近距增援 ≤0.25 s、逃散 3.2 s、静默 +0.15 热度封顶不越星、「目击者报警！」，仅远距 0.35 s / 2.4 s /「有人报警！」；**长期目标**：`weeklyHistory` 最近 4 周（`normalizeWeeklyHistory / weeklyHistoryFor`、存档归一化、`.pf-weekly-history`「最近四周挑战」）；**架构**：`CarControlSystem.js`（579 行，9 个车辆方法薄委托，Game.js 3999 → **3490 行**）；单元 38 文件 488 用例 / e2e 17 文件 76 用例 |
| 4.16 | 操作流畅度与镜头防晕优化 | **消除卡顿**：`SceneManager.warmup()` 启动预热（全部贴图 `initTexture` + `renderer.compile` + 32×32 离屏全场景渲染 + 车辆原型克隆，`geometries 901 / textures 109 / programs 129` 启动即稳定；首次转角 438 ms render 尖峰消失，16 s 行走最大帧 437.5 → **53.9 ms**、长帧 3 → **0**）；**自适应分辨率无卡顿**：画布保持档位基准比，动态倍率只缩放 composer RT（`renderPixelRatio`，同步 **0.3 ms**，旧 332–510 ms），low 档不参与，阈值 32 / 42 / 56；**步行镜头防晕**：固定 50° FOV（旧 50 → 52.7°）、roll 0（旧 −2°）、侧移 0.65 → 0.15、侧看 1.2 → 0.35、速度推拉大幅减小、`fyaw` λ 9.5 → 15、平滑 dt ≤ 50 ms，走转滞后 14.4° / 17.2° → **8.4° / 9.7°**；**操作跟手**：速度阻尼 11 / 14、转向输入 12、转身 3.0 rad/s；e2e 新增 `city416.spec.js`（18 文件 78 用例） |
| UI 迭代 | 暗色电影 UI → 明亮 Nintendo × Low Poly UI 全面重做 | `5bfbb17` Modern Fantasy 暗色玻璃 HUD/菜单（已被替代）→ `fce9872` 明亮 Nintendo Casual × Low Poly 设计系统：重写 `tokens/components/menu/hud/responsive.css` + 新增 `gamenus.css`；奶油白 HUD（鹈鹕头像 / Lv+XP / 鱼类计数 / 53 处探索进度卡与 4 枚环城入口圆点 / 弹跳与完成动画）、贴纸标题主菜单、明亮暂停 / 设置 / 帮助 / 结算 / 任务 / 车库 / 成长档案（7 Tab）；移动端紧凑适配；`docs/UI-DESIGN.md` 重写；`Radar.js` 恢复明亮调色板；e2e 78/78、Vitest 489/489 |
| 4.17 | 镜头舒适度设置、CollectiblesSystem 拆分、每周历史详情与成就勋章 | **镜头舒适度**：设置新增「镜头晃动 标准/轻柔/关闭」（`cameraShake`，倍率 1/0.35/0）+「稳定视野」（`steadyCamera`，固定基础 FOV、无速度/boost 呼吸、零 roll、零转向侧移侧看）；`CameraController.applyComfort`、storage/saveData/SaveSystem 持久化与导入、Modals 分段 + 开关、Game 构造器 / `_syncSettingsUI` 实时应用；**架构**：`CollectiblesSystem.js` 迁入 `_collectPickups / _collectPowerUp`（薄委托），Game.js 3495 → **3434 行**；**长期目标**：`weekRangeInfo / weekRangeLabel` ISO 周日期范围，档案章节 `.pf-weekly-hist-row` 点击/键盘展开日期/站点/金牌线/奖励/领取状态（保留 e2e 全部 data 属性与精确文本），成就页 `.pf-medal-strip` 成就点数（10 分/项）+ 6 级勋章（新手→传奇 0/10/30/60/90/103）；**UI**：明亮设置分组与详情/勋章样式；`cityLayout.js` 注释修正 49+4=53；新增 `city417.spec.js`（3 用例）；Vitest 41 文件 531 用例 / e2e 19 文件 81 用例 / 依赖 102 模块 318 边 |

## 三、已完成任务（截至 4.17）

- [x] 4.0 ~ 4.12 全部内容（见 `docs/TODO-4.0.md` ~ `TODO-4.12.md`）。
- [x] 4.13 全部内容（详见 `docs/TODO-4.13.md`、`docs/AUDIT-4.0.md` 4.13 增补）：
  - `RingTossSystem.js`：新增 `src/game/RingTossSystem.js`（125 行，`start(prompt) / update(dt) / throwRing() / cancel({silent})`，状态 `ringToss / ringStall` 与 `_finishRingToss` 留在 Game）；`Game.js` 构造 `this.ringTossSystem = new RingTossSystem(this)`，`startRingToss / _updateRingToss / _throwRing / _cancelRingToss` 改为薄委托；`Game.js` 3969 行；`tests/unit/ringTossSystem.test.js` 9 用例（子代理初稿，主会话修正两处浮点断言）。
  - 警察分散搜索 + 目击者报警：`PoliceVision.js` 新增 `searchScatterPoint(lastSeen, { index, elapsed, searchRadius })`（`R = clamp(searchRadius,12,48)`，`layer = index mod 3`，半径 `clamp(R × (0.35 + 0.15 × layer), 6, 30)`，角度 `elapsed × 0.55 + index × π/2`）与 `countWitnesses(px, pz, pedestrians, { radius = 14, max = 99 })`（wx/wz、x/z、pos 兼容，跳过 hidden/inside/非法）；`PoliceSystem.js` 维护 `chaserOrdinal`，`searching` 时 `searchOffset = searchScatterPoint(lastSeen, { index: chaserIndex, elapsed, searchRadius: wantedSearch?.radius || 22 })`（首辆追捕车仍为 0.35R，2★ 9.8 m 与 city411 兼容；3★ → 11.9 / 17.0 / 22.1 m）；新增 `witnessReport(x, z)`（需 `wantedStars > 0` 且 14 m 内有目击者：刷新 `lastSeen` 与活动 `wantedSearch` 圆心；未目击时清空追捕车 `searchOffset / searchT`、`searching = true`；`spawnTimer ≤ 0.35`；toast「目击者报警！」节流 2.5 s；`_witnessToastT` 构造器 / `reset()` 重置）；`WantedSystem.addHeat` 末尾调用 `g.police?.witnessReport?.(g.player.x, g.player.z)`。
  - 低血量心跳 + 接取飘字：`AudioManager.js` 导出 `lowHpHeartbeatInterval(critical)`（0.95 / 0.62 s），常量 `LOW_HP_BEAT_NORMAL / CRITICAL`、`LOW_HP_RETRY_DELAY 0.25`，新增 `setLowHp(active, critical)` 与 `_scheduleLowHpBeat / _clearLowHpTimer / _playLowHpBeat`（双拍低频合成；`unlock / setSfxEnabled / suspend / resume` 接线；相同状态不重置计时；无 ctx / SFX 关闭 / suspended 安全）；`HUD._syncLowHpFx` 用 `_lowHpAudioOn / _lowHpAudioCritical` 只在状态变化时调用 `audio.setLowHp(low, critical)`；`Game._updateBoomerangs` 的 `step.caught` 增加飘字「回旋镖已接住 / 可以再次掷出」。
  - 每周挑战：新增 `src/game/WeeklyChallenge.js`（241 行，`WEEKLY_CHALLENGE` SITES / BONUS_COINS 200 / BONUS_XP 150、`localDayKey`、`weeklyKeyForDay` ISO 8601 `YYYY-Www`、`weeklySiteForDay` 周一序号 mod 3、`weeklyTargetForSite` 金牌线 32/26/24、`isWeeklySite`、`weeklyStatus`、`recordWeekly`）；`saveData.js` 默认 `weeklyChallenge: { week:'', best:0, claimed:false }`、`normalizeWeeklyChallenge`（周键正则 `/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/`、best 0..9999、claimed 布尔）、`stats.weeklyChallenges` 加入 `defaultStats` / `STAT_NUMERIC`；`GameMenus._profileStuntBoardHtml` 在三站 `.pf-grid` 后追加 `.pf-weekly-card[data-weekly-site/week/target/best/done]`（`.pf-weekly-state` 已完成 / 进行中、站点 / 金牌线 / 本周最佳 / `+¥200 · +150 EXP`），`.pf-chapter` 仍 7；`StuntChallengeSystem.finish` 调用 `recordWeekly(g.economy.data, { siteId: cfg.id, score }, todayKey)`，`claimed` 为真时发 +¥200 +150 EXP、`stats.weeklyChallenges += 1`、通知 `weeklyChallenge`，toast 追加「· 本周挑战 +¥200 / +150 EXP」；`Achievements.js` 新增 `st_weekly1`「周挑战先锋」（1 次，+180 / +120 EXP）与 `st_weekly4`「周挑战达人」（累计 4 次，+380 / +260 EXP / +1 技能点），成就 101 → **103**（特技 13 → 15）。
  - 文案 / 帮助：`package.json` 4.13.0、`index.html` meta 4.13 与帮助弹窗（低血量心跳、目击者报警 / 分散搜索、每周挑战与 2 项新成就）；README / 文档同步。
- [x] 4.16 操作流畅度与镜头防晕优化（详见 `docs/TODO-4.16.md`、`docs/AUDIT-4.0.md` 4.16 增补）：
  - 启动预热：`SceneManager.warmup(extraGroups = [])`（遍历场景 `initTexture` 全部材质贴图含 uniforms → `renderer.compile(scene, camera)` → 临时 `frustumCulled=false` / 显示隐藏对象 + 克隆 `extraGroups` 车辆原型到临时组 → 关闭阴影 32×32 离屏 RT 渲染一帧 → `finally` 恢复标志 / 相机 / renderTarget / 阴影并 `renderer.info.reset()`；`this.warmed = true`，try/catch）；`TrafficCar.getCarPrototypeGroups()`（prewarm 后返回全部原型 group）；`Game` 构造器双 rAF 内 `this.sm.warmup?.(getCarPrototypeGroups())`（`boot-screen.done` 之前）。实测启动即 `geometries 901 / textures 109 / programs 129`、行走稳定；16 s 行走探针最大帧 437.5 → **53.9 ms**、>70 ms 长帧 3 → **0**。
  - 自适应分辨率无卡顿化：`SceneManager._computeBaseRatio / _computeRenderRatio`、`pixelRatio`（画布档位基准比）与 `renderPixelRatio`（后处理渲染比 `max(0.6, round(base × dynamicScale × 100)/100)`）分离；`_applyPixelRatio` 仅画布基础比 / 尺寸变化时触碰 `renderer.setPixelRatio/setSize`，动态倍率只 `post.setSize(w, h, renderPR)`（0.3 ms）；`low`（无 composer）仅记录 `_dynamicScale` 不动画布；`setQuality` 先 `_applyPixelRatio(true)` 再 `post.setQuality` 并补应用动态渲染比；`resize` 判重含 renderPR；`Game._updateAdaptiveQuality` 阈值 `<32` / `<42` / `>56`×2、2.4 s 节拍、下限 0.6。
  - 步行镜头防晕与跟手：`CameraController` 平滑 dt 上限 0.05 s；walking FOV 固定 `50°`（仅冲刺 +3°，去掉步速呼吸）、roll = 0、侧移 0.15、侧看 0.35、速度推拉 0.25 / 0.12 / 0.35、look Y +0.05；步行 `fx/fz` λ 18、`fyaw` λ 15、`curPos/curLook` λ 19 / 17（车辆 / 骑行保持原参数）；`Game` 步行速度阻尼 11 / 停 14 / 冲刺 9、`steerVis` λ 12、转身速率 `2.15 + 0.85·sp`（3.0 rad/s）。探针：FOV 50 → 50°、roll 0°、走转 yaw 滞后 14.4° / 17.2° → 8.4° / 9.7°、长走最大帧 492.7 → 63.4 ms。
  - 测试：新增 `tests/e2e/city416.spec.js` 2 用例（预热 / 动态分辨率只改 composer / 行走内存稳定；步行固定 FOV / 零 roll / 跟随滞后 / 原地转身 45–70°）；全量 18 文件 / 78 用例通过。
- [x] 4.17 镜头舒适度设置、CollectiblesSystem 拆分、每周历史详情与成就勋章（详见 `docs/TODO-4.17.md`）：
  - 镜头舒适度：`DEFAULT_SETTINGS / loadSettings / normalizeSettings` 新增 `cameraShake: 'standard'|'gentle'|'off'`（默认 standard，倍率 1 / 0.35 / 0）与 `steadyCamera: false`；`CameraController.applyComfort(settings)` 写 `shakeScale / steady`，`addShake` 与 boost 抖动乘倍率（off 清零），steady 时载具/骑行/步行使用固定 FOV（56/55/50 + 竖屏 4–5°）、roll 0、steer 侧移/侧看 0；`index.html` 设置新增分组 `#set-camera-shake`（标准/轻柔/关闭）与 `#set-steady`；`Modals.js` 绑定同步；`Game` 构造 `cameraCtrl` 后与 `_syncSettingsUI()` 调用 `applyComfort`；`SaveSystem.importString` 导入后应用；`tests/unit/cameraComfort.test.js`。
  - `CollectiblesSystem.js`：迁入 `updatePickups()`（鱼收集：统计 / XP / missions / achievements / 特效 / 飘字 / 鱼王 toast / 金鱼 coinBurst；车内与步行 power-up 检测）与 `collectPowerUp(pu)`（shield / magnet / boost / banana 分支含 skid / toast / shake）；`Game` 构造 `this.collectiblesSystem`，`_collectPickups / _collectPowerUp` 保留薄委托；移除 `FISH_TYPES` 导入；`tests/unit/collectiblesSystem.test.js`。
  - 长期目标：`WeeklyChallenge.js` 新增 `weekRangeInfo / weekRangeLabel`（ISO 周日期范围，跨年 / 53 周 / 非法回退）；`GameMenus` 每周历史行新增 `role=button / tabindex / aria-expanded`、点击与 Enter/Space 展开 `.pf-weekly-hist-detail`（日期、站点、金牌线、`+¥200 · +150 EXP`、领取状态），保留 `.pf-weekly-hist-row` 原 data-* / 子元素 / 精确文本，`_bindWeeklyHistory` 每次渲染重新绑定；`Achievements.js` 新增 `ACHIEVEMENT_POINTS_PER = 10`、`ACHIEVEMENT_RANKS`（0/10/30/60/90/103）、`achievementPoints`、`achievementRank`；成就页顶部 `.pf-medal-strip`（点数 / 当前勋章 / 下一等级 / 进度条 / 6 级阶梯）；`tests/unit/profileExtras.test.js`。
  - 文档 / 数据：`cityLayout.js` 注释 25 → 49+4=53；`docs/UI-DESIGN.md` 补镜头舒适度与档案增强；README / 本文件 / `package.json` 4.17.0 / `index.html` meta 与版本号；新增 `tests/e2e/city417.spec.js`（3 用例）。
- [x] 4.15 绿化实例化、警察目击分级、每周挑战历史与 CarControlSystem 拆分（详见 `docs/TODO-4.15.md`、`docs/AUDIT-4.0.md` 4.15 增补）：
  - 绿化：新建 `src/scene/Foliage.js`（`FoliageBatch`，按材质分桶 InstancedMesh：树干静态 / 叶与花动态矩阵，`update(t)` 重写树冠摆动，X 轴系数 CityGrid 0.8 / City 0.83、振幅 ×0.6，与旧版逐顶点等价）；`props.js` 导出 `treeGeometries`；`CityGrid` 中央公园 5 棵树（`ParkFoliage`）13 → 7 个 InstancedMesh（`TreeTrunks:trunk#5`、`TreeLeaves:{leafTeal,leafGreen#10,leafLight,leafLime}`、`TreeBlossoms:{leafBlossom#14,leafAutumn#7}`，投影 10 → 5）；`City.js` 口袋公园 8 棵（`localPolar` + `yaw = aP + GT`）与街道 16 棵同步实例化（City.js 当前未被 Game 实例化）。
  - 警察：`PoliceVision.js` 新增 `WITNESS_TIERS`（close 7 / far 14 / 权重 1 · 0.5）、`witnessTier`、`pedestrianPos`、`countWitnessesWeighted`（`{ total, close, far, weight }`），`countWitnesses` 委托 `.total`；`PoliceSystem.witnessReport` 用加权统计：`spawnTimer ≤ close ? 0.25 : 0.35`、14 m 内路人 `fleeT = max(prev, close ? 3.2 : 2.4)`、近距且 `0 < wantedStars < 5` 时静默 `+≤0.15` 热度（封顶 `stars + 1 − 0.01`，`_inWitnessReport` 递归保护，空 label 不额外 toast）、toast 近距「目击者报警！」/ 仅远距「有人报警！」，节流 2.5 s；`WantedSystem.js` 行为未改。
  - 每周历史：`WeeklyChallenge.js` 新增 `WEEKLY_HISTORY_MAX = 4`、`normalizeWeeklyHistory`、`weeklyHistoryFor`，`recordWeekly` upsert `profile.weeklyHistory`（同周合并 best max / claimed OR、周键降序、截断 4 条、非本周站点不改）；`saveData.js` `defaultProfile().weeklyHistory = []` + `normalizeProfile` 清洗；`GameMenus._profileStuntBoardHtml` 在 `.pf-weekly-card` 后追加 `.pf-weekly-history`「最近四周挑战」（`.pf-weekly-hist-row[data-week][data-site][data-best][data-claimed]`、空历史不渲染、`.pf-chapter` 仍 7）。
  - 架构：新建 `src/game/CarControlSystem.js`（579 行，迁入 `enterCar / pickExitSpot / exitCar / carOverlapsParked / moveCarConstrained / updateCarControl / updateCarWorldCollisions / damageVehicle / explodeVehicle`），Game 构造 `this.carControl = new CarControlSystem(this)`，9 个旧方法保留同名薄委托；逐 token 对比确认与原实现等价；移除 Game.js 不再使用的 `VEHICLE_STATS / CAR_LABELS / getCarPrototype / CAR_PELICAN_SCALE`；Game.js 3999 → **3490 行**（−509）；新增 `tests/unit/carControlSystem.test.js`（8 用例）与 `tests/e2e/city415.spec.js`（2 用例）。
- [x] 4.14 画面与性能优化专项（不加新功能；详见 `docs/TODO-4.14.md`、`docs/AUDIT-4.0.md` 4.14 增补）：
  - 后处理 / 阴影 / 光照：`PostFX.js` 新增 `CombinedShader`（FXAA 3.11 + Grade 公式 + 1-LSB dither）与 `CombinedAAGradePass`，high 5 → 4 pass、medium 3 pass（0.75 调色）、ultra 5 pass 且 `_applyBloomScale` 让 bloom bright 真正全分辨率（1440×900）/ high 半分辨率（720×450）；构造器初始尺寸预分配、`_sizeComposer` 单次 resize；`SceneManager` high `shadowEvery 2`、`_shadowDirty`、`_computePixelRatio = min(dpr, cap) × dynamicScale`（1/50 量化、防重 setSize、resize 判重）；`Lighting` `SHADOW_RADIUS 1.8/2.4/2.8/3.0`、`_updateShadowTarget` texel snapping、`setSunDirection` 阈值跳过、`_updateLightRig` 反方位补光 / 随方位轮廓光、`_envSignature` 跳过静止天空 PMREM 重烤、dispose 释放 shadow map。
  - 模拟热路径：`Pedestrians.js` 1 m `_walkBlocked` 网格（232×232，`WG_R 0.32`）+ `canWalkFast`（仅 radius ≤ 0.3 命中跳过精确扫描）、`writeAffine / writePartRx / writePartRxRz` 内联实例矩阵、常量三角与平方阈值、`_pedUsed / _carUsed` 只清使用过 key、3×3 邻格复用、>55 m ambient 半频 LOD、雨伞条件更新、`_meshList`；`SkySystem._apply()` scratch 颜色去分配、星星 1500 + 银河带 + 十字星芒 + 双频闪烁、程序化月面纹理 + Sprite 光晕；`Game._updateAdaptiveQuality` 2.4 s 节拍（<34 fps −0.16 / <46 fps −0.10 / >56 fps 连续 2 次 +0.08，`_qualityGoodTicks` 构造 / startRun 重置）、`_radarDaily { day, stamp, data }` 缓存（Game.js 3969 → **3999 行**）。
  - 画面观感：天空穹顶三停渐变 / 地平线雾带 / 太阳圆盘 + 日冕 + 散射 / 银河带 / dither（`SphereGeometry(1900, 40, 22)`）；PHASE_KEYS 夜空 / 晨昏调色；海面解析波浪 / 细风纹 / 泻湖分区 / 菲涅尔天空反射 / 太阳月光路径 + 闪烁高光 / 岸线泡沫 + 白浪 crest / 雨滴 / 夜间压暗，swell 抬高 `0.16 + w(0.42 + 0.28×storm)`，东侧 `px > 110` 排除山丘 / 雪山 / 前景 ridge 打开海平线；车漆 `clearcoatRoughness 0.045 / envMapIntensity 1.35`、车玻璃 `0.035 / 0.02 / 1.9`、glossy `0.06 / 1.22`；`textures.js` +521 / −92 行（沥青 / 人行道 / 草地 / 立面 / 橱窗 / 招牌 / 木栈道 + `makeSandTexture / makeContainerTexture / makeGlowTexture`）；Environment 云单 Mesh 顶点色、海鸥顶点色翼尖、客机 ~22 → 4 draw calls、14 前景低丘；OuterWorld `_optsKey` 缓存 key、沙滩 / 集装箱纹理；Collectibles 宝箱盖 / 纪念品关闭 castShadow；props 抽出 `treeBlobParts / treeBlossomParts / bushParts`（未接线，4.15 候选）。
  - 测试稳定性加固（断言不变）：`city412` 挥臂峰值改 360 ms rAF 采样 + 接取轮询；`city48` 石子过期轮询 `shots.length === 0`；`city413` 传送至套圈摊位后等待 600 ms 让地标发现奖励结算再重置金币。
- [x] 自动化测试：Vitest **38 文件 488 用例** + Playwright **18 文件 78 用例** + 依赖分析（101 模块 / **308** 边 / 0 循环）+ 压力测试；4.16 新增 `tests/e2e/city416.spec.js`（2）；4.15 新增 `tests/unit/carControlSystem.test.js`（8）与 `tests/e2e/city415.spec.js`（2），扩容 `policeVision`（14 → 17）、`policeWitness`（3 → 8）、`weeklyChallenge`（11 → 18）、`saveData`（25 → 29）。
- [x] 文档：`docs/TODO-4.16.md`（COMPLETED）、`docs/AUDIT-4.0.md` 4.16 增补、README 4.16、本文件、`package.json` 4.16.0、`index.html` meta 4.16；`docs/TODO-4.15.md`（COMPLETED）、`docs/AUDIT-4.0.md` 4.15 增补、README 4.15（含 2 张 4.15 截图）、本文件、`package.json` 4.15.0、`index.html` meta 4.15 与帮助弹窗、`docs/screenshots/visual-{foliage,weekly-history}.jpg`；2026-12-22 按用户要求清理多余截图，`docs/screenshots/` 仅保留 README 展示的 6 张（历史 TODO / AUDIT 中提及的旧截图文件名仅作归档记录）。

## 四、正在进行任务

- 无进行中的半成品代码。4.17 已验证：
  - `pnpm test`：**41 文件 / 531 用例全部通过**（新增 `cameraComfort` / `collectiblesSystem` / `profileExtras`；`saveData` 期望补两项新默认设置）。
  - `pnpm test:audit`：**102 模块 / 318 边 / 0 循环依赖 / 0 缺失导入**；`Game.js` **3434 行**（4.16 3495 → −61）。
  - `npx playwright test`：**19 文件 / 81 用例全部通过**（新增 `tests/e2e/city417.spec.js` 3 用例：镜头舒适度设置 UI / 实时生效 / 重载持久化 / 倍率与固定 FOV；每周历史行展开详情 + 键盘切换 + 成就点数 / 铜牌勋章条；CollectiblesSystem 拾取鱼后统计与 HUD 鱼收集 chip 同步）。
  - `pnpm build`（含子路径 `GITHUB_ACTIONS=true GITHUB_REPOSITORY=violet-evergarden/game_3d`）：app JS `index-givMxWHR.js` **942.87 kB / gzip 313.93 kB**、`three-vendor-DIpJsZHZ.js` **686.94 kB / gzip 193.05 kB**、CSS `index-nB6SK_G4.css` **248.55 kB / gzip 44.91 kB**、HTML **41.04 kB / gzip 12.08 kB**；子路径资源前缀 `/game_3d/assets/` 正常。
  - 压力测试（`node tests/tools/stress.mjs`，headless Chromium 1440×900 high，`ERRORS none`）：基线 **42.6 FPS / 23.5 ms / p95 28.3 ms / 411 calls / 1.56 M 三角 / 堆 133 MB**；100 车 42.6 FPS（spawn 14.1 ms）；200 NPC 41.2 FPS；500 动态对象 Instanced 37.6 FPS（424 calls，独立 Mesh 43.7 FPS / 557 calls）；5 星通缉 23.0 FPS；480 粒子 40.5 FPS；组合极端 48.0 FPS / 329 calls；HUD 0.03 ms / camera 0.03 ms / collectibles 0.02 ms / `_updatePlaying` 0.74 ms（max 2.8 ms）；完整结果见 `tests/tools/stress-results.json`。
  - UI 轮记录：`fce9872` 明亮 Nintendo UI 已通过全量 e2e 78/78、Vitest 489/489、stress ERRORS none 与多视口截图验收；本轮保留其全部视觉与交互。
- 发布状态：git 远程跟踪引用 `origin/main` 显示已更新到 `fce9872`（明亮 UI）；4.17 本轮按用户约定只做本地 commit、不主动 push（是否推送由用户决定）。

## 五、未完成任务 / 下一轮计划

### 4.18 候选（按价值排序）

1. **镜头舒适度续作**：在已有 `cameraShake` / `steadyCamera` 基础上增加鼠标 / 触屏滑动自由视角（drag look）、镜头灵敏度 / 距离与锁定视角预设；保持触控转向 / 雷达点击不冲突。
2. **继续架构拆分 `Game.js`（3434 行）**：`CarControlSystem`、`CollectiblesSystem`（鱼类 / power-up 拾取）已抽离；下一步抽 `InteractionSystem`（F 键交互判定 / 城市提示拼装）或 `WeatherQualitySystem`（画质与天气接线），附单测并保持 81 项 e2e 全绿。
3. **性能 / 场景续作**：把已实例化的 `City.js` 口袋公园与街道树（或 CityGrid 的街道树）接入 live 场景，扩展 `FoliageBatch` 到灌木 / 花丛（或长椅 / 路灯 InstancedMesh）；评估 CityGrid 静态建筑按材质合并；将启动预热改为分帧 / `compileAsync`。
4. **警察深化五期**：5★ 特警 / 直升机探照灯、搜捕阶段步行警员下车搜查、路障与搜捕圈联动、目击者报警动画 / 逃跑路线与目击分级可视化（如 HUD 目击提示）、多级目击权重（距离连续衰减）。
5. **战斗与武器扩展**：武器第 4 级「觉醒」、更多投掷物（香蕉皮 / 烟雾弹 / 燃烧瓶）、近战连击 / 格挡、弹弓连发 / 弹药变体、回旋镖接取后短暂强化 / 连击特效。
6. **每周 / 长期目标扩展（续）**：每周限定规则（限时 / 连续特技 / 指定连招）、周最佳榜 / 历史周排行、每日挑战主界面 HUD 提示、竞速 / 职业每日任务（历史周详情与成就点数 / 勋章已于 4.17 完成）。
7. **嘉年华二期 / 体验打磨**：幸运抽奖转盘动画与小游戏化、套圈移动靶 / 难度档位、节日限定烟花 / 摩天轮夜景拍照模式；`SpawnSystem` 对象池、HUD 状态对象复用、LOS / 视野锥按帧分片、水面屏幕空间反射 / 降雨涟漪、级联阴影或阴影缓存。

**4.16 简化项（非阻塞）**
- 启动预热为一次性同步执行（headless ~0.6 s；boot→done 3.5 s），未改分帧 / `compileAsync`；只覆盖启动时场景内对象与车辆原型克隆，运行期新建材质 / 贴图仍会首次编译。
- `low` 档（无 composer）不参与自适应降分辨率（`_dynamicScale` 仅记录、`renderPixelRatio` 保持 base）；动态分辨率只缩放后处理渲染目标（0.6× 时画面略软，HUD / 雷达原生分辨率，无双线性以外锐化）。
- 步行镜头只做防晕参数调优（固定 FOV / 无 roll / 小侧移 / 紧跟随 / 平滑 dt 上限 50 ms），未新增设置开关；车辆 / 自行车 FOV、roll、侧移、跟随 λ 保持原样；16 s 探针曾出现一次 103 ms 单帧（未复现，GC / 系统级偶发）。
- 4.15 简化项（非阻塞）
- `City.js` 当前未被 live 场景实例化，实例化收益以中央公园 5 棵为准（13 → 7 mesh）；花丛 / 灌木仍为静态合批；无 shader sway（每帧重写 46 个叶 / 花实例矩阵）。
- 目击分级只有 close（≤7 m）/ far（≤14 m）两档且无建筑视线遮挡判定（与 4.13 一致）；近距 +0.15 热度静默且封顶不越星；`_inWitnessReport` 递归保护只防一层重入；toast 仍 2.5 s 节流。
- 每周历史只保留最近 4 周且只记录通过 `recordWeekly` 写入的本周站点成绩；历史卡片只读、不可点击回看；`weeklyHistory` 与 `weeklyChallenge` 分开存储，同周合并规则在写入与归一化时保持一致。
- `CarControlSystem` 为薄封装（状态字段仍留 Game），9 个系统方法内部直接互相调用（不经过 Game 委托）；`_enterCar / _exitCar / _damageVehicle` 等 Game 同名薄委托保留以兼容外部调用与 e2e。

**4.14 简化项（非阻塞）**
- 街道树 / 公园树 / 灌木的 InstancedMesh 合批未实施（`props.js` 辅助函数已就绪）；未引入级联阴影 / 阴影缓存；水面无平面反射 / SSR / 降雨涟漪贴图。
- 自适应分辨率固定阈值 34 / 46 / 56 fps、节拍 2.4 s、下限 0.6、恢复 +0.08（连续 2 次）；降档 / 恢复时 render target 重建可能单帧卡顿（只缩放 3D 画布，HUD 原生分辨率）；快速移动阴影最多滞后 1 帧（high 隔帧刷新）。
- 环境贴图签名按 1/64 量化，昼夜推进仍按档位间隔重烤；Bloom radius 0.52 / threshold 1.36 / 强度曲线为观感微调；无逐帧自动曝光。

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

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：几何一次性 GPU 上传；分帧预上传未实现。渲染提交仍是 headless 首要瓶颈（`sm.render` ~14–22 ms/帧，4.14 略降），headless FPS 仅作相对比较。
- 启动预热 38 个车流原型增加约 0.3 s；场景常驻 4 盏点光（室内 2 + 事件 2，空闲强度 0）。
- 4.16 预热 / 动态分辨率：`SceneManager.warmup(extraGroups)` 必须在 `scene.environment`（PMREM）就绪后调用（Game 构造器双 rAF 内、`boot-screen.done` 之前；探针确认 `env: true`）；它临时把隐藏对象设为可见 / 关闭 frustumCulled 并把 `extraGroups` 克隆进临时组，在 32×32 离屏 RT 关闭阴影渲染一帧（不经过后处理），`finally` 恢复所有标志 / 相机 / renderTarget / 阴影 / `info.reset()`，并设 `warmed = true`；启动后 `renderer.info.memory.geometries` 常驻约 901、textures 109、programs 129，不要拿 4.15 的 ~295 做“内存上涨”误判。`pixelRatio` 现为**画布基础比**（= `min(dpr, pixelRatioCap)` 量化），`renderPixelRatio` 才是后处理渲染比（`max(0.6, round(base × dynamicScale × 100)/100)`）；`setDynamicScale` 只调 `post.setSize(w, h, renderPR)`（~0.3 ms），**不要**在动态降档路径调用 `renderer.setPixelRatio/setSize`（画布重建会冻结 36–510 ms）；`low` 档无 composer 时 `_dynamicScale` 只记录不变画布；`setQuality` 先 `_applyPixelRatio(true)` 再 `post.setQuality(quality)` 并补 `_applyPixelRatio()` 应用动态渲染比。`Game._updateAdaptiveQuality` 阈值 `<32` / `<42` / `>56`×2（2.4 s 节拍、下限 0.6）。
- 4.16 镜头 / 步行：`CameraController.update` 平滑用 `sdt = min(dt, 0.05)`（真实 dt 仍驱动 time / menuTime）；步行（`state.mode === 'foot'`）FOV 固定 `50 + boostVis·3 + (portrait ? 4 : 0)`、roll = 0、侧移 0.15 / 侧看 0.35、footDist `+sp·0.25` / footH `+sp·0.12` / ahead `+sp·0.35` / lookY `+sp·0.05`、`fx/fz` λ 18 / `fyaw` λ 15 / `curPos·curLook` λ 19·17；car / bike / menu / overhead 公式保持原值。Game 步行 `speed` 阻尼 14（停）/ 9（冲刺）/ 11、`steerVis` λ 12、`turnRate = 2.15 + 0.85·clamp(|speed|/5,0,1)`。e2e `city416` 会断言这些不变量（FOV 50 恒定、roll 0、yaw 滞后均值 <12°、composer-only 动态分辨率同步 <80 ms、low 档不改画布、行走后内存计数稳定）。
- 4.15 绿化：`FoliageBatch` 在 build 时按材质分桶建 InstancedMesh（live 场景：中央公园 5 棵树 → `TreeTrunks:trunk#5`、`TreeLeaves:{leafTeal#5, leafGreen#10, leafLight#5, leafLime#5}`、`TreeBlossoms:{leafBlossom#14, leafAutumn#7}`，投影 trunk + leaf）；`frustumCulled = false`，`swayItems` 指向 `_foliage.items`（条目只有 `{ phase, amp, speed }`，无 `canopy`）；`CityGrid` 树世界坐标 `(17+lx, 0.25, 17+lz)`，`City` 树 `localPolar + yaw = aP + GT`；`City.js` 未被 Game 实例化。
- 4.15 警察：`witnessTier / pedestrianPos / countWitnessesWeighted` 在 `PoliceVision.js`；`witnessReport` 先判 `_inWitnessReport`（重入直接 false，不改标志），`spawnTimer` 近距 0.25 / 远距 0.35，`fleeT` 近距 3.2 / 远距 2.4（只改 14 m 内可见路人），近距热度微增用空 label 调 `g._addHeat(add, '')`（`addHeat` 对空 label 不弹热度 toast；`city413` 期望近距 toast「目击者报警！」、`spawnTimer ≤ 0.35` 仍成立）；`wantedSystem.test` 断言带 label 的 `addHeat(0.1)` 仍弹 toast，不要给 `addHeat` 加 amount 门槛。
- 4.15 每周历史：`normalizeWeeklyHistory` 丢弃非法周键 / 站点、同周合并（best max、claimed OR、siteId 取 best 较大者）、周键降序、截断 4 条；`recordWeekly` 返回值不变；`weeklyHistory` 在 `defaultProfile` 为 `[]`，旧档经 `normalizeProfile` 补 `[]`；章节面板 `.pf-weekly-history` 为 `.pf-weekly-card` 的兄弟节点（仅非空渲染），`.pf-chapter` 仍 7；`GameMenus` 的 `weeklyHistoryFor` 只读不改档。
- 4.15 CarControlSystem：`Game` 构造器在 `this.player` 初始化后创建 `this.carControl`；9 个 Game 方法为单行薄委托（`toString` 含 `this.carControl.xxx`）；`CarControlSystem` 内 `const g = this.g` 访问 Game 状态，系统内部互调 `this.pickExitSpot / this.damageVehicle / this.explodeVehicle / this.updateCarWorldCollisions / this.moveCarConstrained / this.carOverlapsParked`；`Game.js` 已移除 `VEHICLE_STATS / CAR_LABELS / getCarPrototype / CAR_PELICAN_SCALE`；e2e 中不要用 `carControl.constructor.name`（生产构建类名会被压缩）。
- 4.14 后处理 / 阴影 / 自适应：high 档 `post.composer.passes` = `[RenderPass, UnrealBloomPass, OutputPass, CombinedAAGradePass]`，`post.grade` 与 `post.fxaa` 同指 CombinedAAGradePass（`setMood` 写其 uniforms），medium 3 pass（`uGradeMix 0.75`），ultra 5 pass（bloom bright 全分辨率），low 无 composer；`SceneManager` high `shadowEvery = 2`，`renderer.shadowMap.needsUpdate` 每帧由 `_shadowDirty || _frameIndex % every === 1` 决定（首帧 / 切档立即刷新）；`_computePixelRatio` 先取 `min(dpr, pixelRatioCap)` 再乘 `_dynamicScale`（1/50 量化）；`Game._updateAdaptiveQuality` 2.4 s 节拍、下限 0.6、恢复需连续两次 >56 fps；降档瞬间 `renderer.setSize` + `post.setSize` 重建 RT 可能卡 1 帧（e2e 墙钟计时用例已改轮询 / 逐帧采样）；`_envSignature` 只跳过量化未变的重烤。
- 4.14 行人：`canWalkFast` 仅对 `radius ≤ 0.3` 生效且为 `isCityWalkable` 的保守真子集（1 m 格 `WG_R 0.32` 膨胀），其余半径自动回退精确扫描；`writeAffine / writePartRx / writePartRxRz` 与 Euler XYZ 顺序等价（腿 Rx、手臂 Rx·Rz、头 Rx·Ry、包 Rx(0.08)、伞 Ry·Rz(0.08)）；隐藏 / 收起雨伞由 `_hideItem` 归零；远距 ambient LOD 只跳过半帧更新，矩阵保留；不要在 `_updateAdaptiveQuality` 内清零 `_qualityGoodTicks` 开头（会阻止恢复），只在构造器 / `startRun` 清零。
- 4.13 RingTossSystem：`Game.ringTossSystem = new RingTossSystem(this)` 在构造器 `ringToss / ringStall` 初始化之后创建；`startRingToss / _updateRingToss / _throwRing / _cancelRingToss` 均为薄委托（源码包含 `this.ringTossSystem.xxx`，`city413` 有断言）；`_finishRingToss(summary)` 仍在 Game（由委托方法内部通过 `g._finishRingToss` 调用）；`RingTossSystem` 内 `cancel` 被 `update` 调 `this.cancel(...)`；新增 `RingTossSystem.js` 在 `update` 发现走远 / 状态非法时调用 `cancel`，无循环引用。
- 4.13 警察：`searchScatterPoint` 在 `PoliceSystem.update` 主循环中按 `chaserIndex`（仅统计 `chooser && !spent` 的追捕车，倒序循环序）作为 `index`；`city411` 仍期望首个 chase 车 `searchOffset` 距 `lastSeen` ≈ 9.8 m（2★ R=28 → 0.35R）；3★ R=34 时三车约 11.9 / 17.0 / 22.1 m；`witnessReport` 用 `g.pedestrians?.list` 的 `wx/wz`，要求 `g.wantedStars > 0`；`_witnessToastT` 是 PoliceSystem 实例字段，节流 2.5 s（用 `game.elapsed`），`reset()` 归 -9；`WantedSystem.addHeat` 末尾调用 `g.police?.witnessReport?.(g.player.x, g.player.z)`；`city413` 中由于存在真实行人，直接调用 `_addHeat` 可能立即触发目击者 toast（属预期）。
- 4.13 心跳：`AudioManager.setLowHp(active, critical)` 用 `_lowHpRequested/_lowHpOn/_lowHpCritical/_lowHpTimer/_lowHpTimerCritical`；首次调度延迟 `LOW_HP_RETRY_DELAY = 0.25 s`；正常间隔 0.95 s、危急 0.62 s；无 ctx 或 SFX 关闭时保持 `_lowHpOn = true` 仅 armed，`unlock()` / `setSfxEnabled(true)` / `resume()` 在 `_lowHpTimer === null` 时启动；`suspend()` 清定时器但保留 `_lowHpOn`，`resume()` 重启；心跳回调在 `ctx.state === 'suspended'` 时每 0.25 s 重试不发声；HUD `_syncLowHpFx` 只在 low / critical 变化时调用 `audio.setLowHp`（缓存 `_lowHpAudioOn/_lowHpAudioCritical`），隐藏 / 关闭警示 / 回血 / 死亡会调 `(false,false)`；`city413` 通过包装 `g.audio.setLowHp` 断言调用序列；`lowHpAudio.test.js` 用假 ctx + fake timers，测试 `setSfxEnabled` 需 stub `_updateGains`、`suspend/resume` 需提供 ctx 方法。
- 4.13 每周挑战：`WeeklyChallenge.weeklyKeyForDay` 用 ISO 8601（周一为一周开始，周四所在周为第 1 周）；`weeklySiteForDay` 用周一日期序号 `Math.floor((dateMs - (dow-1)*day) / 7d)` 轮换（与 ISO 周键边界一致）；`recordWeekly(profile, { siteId, score }, dayKey)` 只在本周站点匹配时写 `profile.weeklyChallenge = { week, best, claimed }`；`claimed` 返回值只为「本次首次达成」true，`done` 为调用后领取状态；`StuntChallengeSystem.finish` 在每日奖励后调用（`todayKey` 已在函数内计算），`stats.weeklyChallenges` 递增；`GameMenus` 的 `.pf-weekly-card` 位于 `#pf-stunt-board` 内三站 `.pf-grid` 之后，不改 `.pf-chapter` 数量；`Achievements` 总数 103 / 特技 15；`city413` 每周用例动态计算 ISO 周键与当周站点，`score = 2 连招 = 12 分` 低于任意站点金牌线（24/26/32），达标组合数 `Math.ceil(target / 6)`。
- 4.12 注意事项仍有效：低血量警示需改真实 `g.player.hp`；回旋镖抑制以 `boomerangs.length > 0` 判断；`radarRimMarker` 与 `Radar.draw` 同投影；`StuntChallengeSystem` 字段留在 Game。
- 4.11 注意事项仍有效：`canSeePlayer` 仅在有限 `copYaw` 时查视野锥；`farFromSeen` 80 m；`profile.dailyChallenge = { date, streak, best }`；`dailyStatus` 形状不变；`city47` 预置 `dailyChallenge.date`；`WantedSystem` 字段留在 Game。
- 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 高负载下偶发；`city45.spec.js` 已改为乘坐期间轮询等待活动车辆 ≤4 s；`city46.spec.js` GTA HUD 已改为轮询等待武器芯片 / 速度表状态 ≤1.6 s；`city48.spec.js` 弹弓首次命中只断言 hp 1 且 state 非 ko / dead，石子过期改为轮询 `shots.length === 0`（≤3 s，4.14）；`city49.spec.js` 手动步进 `_updateWanted` 前先 `pauseRun()`；`city410` 警察视线把玩家放 `cop.yaw` 正前方 12 m；`city411` 视野锥把玩家放警车正后方 12 m；`city412` 低血量用真实 `g.player.hp`、刷新后重等 boot、雷达用独立 canvas 读像素，投掷挥臂改 360 ms 按 rAF 采样 `mountPeak`（>0.2）、接取回旋镖改轮询（≤4.5 s，4.14）；`city413` 套圈用例使用相对金币差（首次升级 / 成就金币会改变绝对值）、传送至套圈摊位后先等 600 ms 让 0.3 s 地标发现奖励（沙滩假日 +40）结算再重置金币到 100 读取 `coinsBefore`（4.14）、每周用例动态计算周键与站点；`bugfix43.spec.js` 坡道网格 9；烟花 e2e 需等待夜间；自适应信号测试需 `__sigIso`；`city415` 检查公园绿化 7 个 InstancedMesh / 摆动矩阵变化、CarControl 9 个薄委托与进车 → 受损 → 下车流程、远距 / 近距 / hidden / 5★ 目击分级与章节面板「最近四周挑战」（注入历史后 `.pf-weekly-hist-row` 3 行，空历史隐藏）。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`。
2. **存档**：v4 单版本 + 追加字段 + 归一化；槽位 1 沿用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键；每槽 3 份轮换备份；`normalizeProfile` 是唯一导入净化入口（白名单字段、数值校验、旧 `stats.visited` → `stats.visits` 折叠、`bikes.upgrades` 稀疏清洗、`weapons` 经 `normalizeWeapons`、4.8 `stuntChallengeBests` 经 `normalizeStuntChallengeBests`、4.9 `weaponUpgrades` 经 `normalizeWeaponUpgrades`、4.10/4.11 `dailyChallenge { date, streak, best }` 经 `normalizeDailyChallenge`、4.13 `weeklyChallenge { week, best, claimed }` 经 `normalizeWeeklyChallenge`、`stats.dailyChallenges / weeklyChallenges` 在 `STAT_NUMERIC`）；`normalizeSettings` 含 `lowHpFx`；最高分已退役；槽位名称是本地 UI 元数据独立键。
3. **真源统一**：旅行里程 `records.*`；探索 `stats.visits`；自行车属性 `resolveBikeStats`；章节 `profile.chapters.completed`；玩家最大生命 `Game.maxHp()`；玩家伤害 `Game._damagePlayer`（`Health.js`）；武器数据 `weaponDef` + 强化 `resolveWeaponStats(id, economy.data.weaponUpgrades)`（`Game._currentWeapon()` 为唯一入口）；特技挑战配置 `challengeById(siteId)`；投射物 `Projectiles.js`；回旋镖 `Boomerang.js`；警察视线 / 视野锥 / 搜索点 / 目击者 `PoliceVision.js`；每日挑战与连续 `DailyChallenge.js`；每周挑战 `WeeklyChallenge.js`；通缉搜索 `WantedSearch.js`；通缉状态机 `WantedSystem.js`；特技挑战流程 `StuntChallengeSystem.js`；幸运套圈流程 `RingTossSystem.js`；HUD 状态 `HudState.js`；嘉年华乘坐更新 `RideSystem.js`。；4.15 `weeklyHistory` 经 `normalizeWeeklyHistory`；车辆控制 `CarControlSystem.js`（`Game` 9 个薄委托）
4. **纯逻辑 / 薄封装拆分**：`PoliceVision.js`（含 `inVisionCone / searchWanderPoint / searchScatterPoint / countWitnesses`）、`DailyChallenge.js`、`WeeklyChallenge.js`、`Radar.js` 的 `radarRimMarker`、`AudioManager.lowHpHeartbeatInterval` 为纯函数可 Vitest 直测；`WantedSystem / RideSystem / StuntChallengeSystem / RingTossSystem` 为「薄封装 Game」系统类（依赖 Game 公共字段 / API，不复制状态）；`HeldWeapons.js` 只依赖 THREE，有单测。；4.15 `FoliageBatch`（`Foliage.js`）为实例化渲染工具类、`CarControlSystem.js` 为新的薄封装系统
5. **通缉 / 特技 / 套圈系统**：`Game` 分别委托 `WantedSystem / StuntChallengeSystem / RingTossSystem`；`PoliceSystem` 用 `PoliceVision.canSeePlayer(copYaw)` 产出 `spotted`，未目击时在搜捕圈三环带分散搜索，目击者报警刷新最后目击点；普通 / 伪装 / 隐藏三条路径保持 4.0 以来手感。
6. **HUD 推送**：`Game` 每帧 `this.hud.update(buildHudState(this))`（4.9 起）；武器切换用 `HUD.setWeapon(def, { canCycle })` 主动推送；HUD 管理低血量暗角 class 与心跳音效状态；`HUD.hideRingToss / hideChallenge` 处理不走 `HUD.update` 的 `RideSystem.update` 取消路径。
7. **健康模型（4.6）**：100 HP 基线、无自动回血、护盾 40 点吸收池、1.8 s 无敌帧、Second Wind 1 HP + 3.2 s 无敌（60 s 冷却）；HP / 护盾不入档；4.12 低血量屏幕边缘警示 + 4.13 合成心跳阈值 25% / 10%。
8. **模块边界**：纯数据 / 纯逻辑（`BikeTypes / Chapters / Stunts / Health / Weapons / Boomerang / StuntChallenge / RingToss / Projectiles / WantedSearch / PoliceVision / DailyChallenge / WeeklyChallenge / HudState / saveData / SpikeStrips 纯函数 / Fireworks 调度 / Radar radarRimMarker / lowHpHeartbeatInterval`）可 Vitest 直测；角色视觉（`Pelican / PelicanAnimation / HeldWeapons`）只依赖 THREE；场景系统（`Carnival / Fireworks / WaypointSystem`）通过 `Game` 编排。
9. **灯光 / 性能预算（4.16 更新）**：启动预热 `SceneManager.warmup`（贴图 + 着色器 + 离屏 32×32 全场景 + 车辆原型）后常驻 geometries 901 / textures 109 / programs 129；画布像素比固定为档位基准、动态分辨率只缩放后处理 RT（`renderPixelRatio`，low 档不参与，阈值 32 / 42 / 56）；步行动画 / 镜头平滑 dt 上限 50 ms；场景常驻 4 盏 PointLight；行人 1 m 可行走网格 + 8 m 分桶 + 4 m 空间网格（`_pedUsed / _carUsed` 复用）+ 远距半频 LOD + 内联实例矩阵；中央公园树木 `FoliageBatch` 7 个 InstancedMesh（树干静态 + 叶 / 花动态矩阵）；high 后处理 4 pass（medium 3 / ultra 5 / low 直渲）；high 阴影每 2 帧刷新 + texel snapping，PMREM 签名跳过静止天空；自适应渲染分辨率 2.4 s 节拍（<34 −0.16 / <46 −0.10 / >56 连续 2 次 +0.08，下限 0.6）；烟花环形粒子池 ≤500；石子池 8 球体；抛圈池 3 Torus；回旋镖池 2 个 V 形 Group；`_updateShots / _updateBoomerangs / _updateRingFx` 空列表零开销；LOS 采样只在通缉且存在活动警车时执行；视野锥为 O(1) 点积；搜索点每 2.8 s 重算；雷达 `daily` 每 2 帧组装一次并缓存 `_radarDaily`；目击分级 O(行人) 仅犯罪时扫描；低血量暗角为纯 CSS class 切换；心跳为 setTimeout 调度 + 3 个短音调。
10. **构建拆分**：Vite 8 `rolldownOptions.output.codeSplitting.groups` 将 Three.js 拆为 `three-vendor` 长缓存包（4.16：app 938.49 kB / gzip 311.90 kB + vendor 686.94 kB / gzip 193.05 kB + CSS 119.13 kB / gzip 23.76 kB + HTML 38.04 kB / gzip 11.44 kB）。
11. **Agent Team 流程**：互不重叠文件所有权 + 禁用 build/e2e + 主会话跨模块接线 / 审查 / 补测试 / 文档部署；4.10 的 3 名、4.15 的 4 名、4.16 的 3 名 DeepSeek-Flash 子代理均成功并行交付；4.9 / 4.11 / 4.13 / 4.14 遇 429 由主会话兜底（4.13 / 4.14 保留部分子代理初稿并由主会话审查修复）；4.12 未重试子代理。后续如再遇 429 直接主会话实现。
12. **测试策略**：纯逻辑 Vitest；真实交互 / UI / 布局 / 下载 Playwright（`city413.spec.js` 守护 4.13、`city415.spec.js` 守护 4.15、`city416.spec.js` 守护 4.16；4.14 3 处计时敏感用例已改轮询 / 逐帧采样）；压力与依赖分析写入 `tests/tools/*.json`。

## 八、模块速查（4.16 更新 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/scene/PostFX.js` | **4.14**：`CombinedShader`（FXAA 3.11 + 调色 + 1-LSB dither）/ `CombinedAAGradePass`（high 4 pass / medium 3 pass）/ `_applyBloomScale`（ultra 全分辨率 bloom）/ 初始尺寸预分配 / `_sizeComposer`；`BLOOM_RADIUS 0.52 / THRESHOLD 1.36`，强度 `base × (0.68 + 0.58 × night)` |
| `src/scene/SceneManager.js` | **4.16**：`warmup(extraGroups)` 启动预热（贴图 initTexture / `renderer.compile` / 32×32 离屏全场景 + 车辆原型克隆，`warmed`）；画布基础比 `pixelRatio` 与后处理渲染比 `renderPixelRatio` 分离、`_computeBaseRatio / _computeRenderRatio / _applyPixelRatio`、`setDynamicScale` 只调 `post.setSize`（0.3 ms，low 档不动画布）、high 阴影隔帧 + `_shadowDirty` |
| `src/scene/CameraController.js` | **4.16**：平滑 `sdt ≤ 0.05 s`；步行 FOV 固定 50°（仅冲刺 +3°）、roll 0、侧移 0.15 / 侧看 0.35、速度推拉 0.25 / 0.12 / 0.35、`fx/fz` λ 18 / `fyaw` λ 15 / `curPos·curLook` λ 19·17（car / bike / menu / overhead 保持原参数） |
| `src/entities/TrafficCar.js` | 4.16 新增 `getCarPrototypeGroups()`（prewarm 后只读返回全部车辆原型 group，供启动预热克隆）；11 种车辆原型与顶点色车身几何 |
| `src/scene/Lighting.js` | **4.14**：`SHADOW_RADIUS`、`_updateShadowTarget` texel snapping、`setSunDirection` 阈值跳过、`_updateLightRig` 反方位补光 / 随方位轮廓光、`_envSignature` 跳过静止 PMREM 重烤、dispose 释放 shadow map |
| `src/scene/Pedestrians.js` | **4.14**：`_walkBlocked` 1 m 网格 + `canWalkFast`、`writeAffine / writePartRx / writePartRxRz` 内联实例矩阵、`_pedUsed / _carUsed`、3×3 邻格复用、>55 m ambient 半频 LOD、雨伞条件更新、`_meshList`；6 类 NPC + 骑行者 + 作息居民 |
| `src/scene/SkySystem.js` | **4.14**：1500 星 + 银河带 + 十字星芒 / 双频闪烁、`makeMoonTexture` 月面纹理 + Sprite 光晕、无分配 `_apply()`、PHASE_KEYS 夜空 / 晨昏调色、`uNight / uCloud` 写入穹顶 |
| `src/scene/Environment.js` | **4.14**：天空穹顶三停渐变 / 雾带 / 太阳圆盘 + 日冕 + 散射 / 银河带 / dither、14 前景低丘、云单 Mesh 顶点色、海鸥顶点色翼尖、客机 4 draw calls、东侧 `px > 110` 开阔海平线 |
| `src/scene/OuterWorld.js` | **4.14**：分层海面 shader（解析波浪 / 细风纹 / 泻湖 / 菲涅尔 / 太阳月光 path + glitter / 泡沫带 + 水线 + crest / 雨滴 / 夜间压暗）、`_optsKey`、`makeSandTexture / makeContainerTexture`、木栈道纹理重绘 |
| `src/scene/MaterialLibrary.js` | 4.14 车漆 / 车玻璃 / glossy 反射增强；3.1 统一 PBR 材质库 |
| `src/scene/textures.js` | 4.14 程序化纹理增强（沥青 / 人行道 / 草地 / 立面 / 橱窗 / 招牌 + `makeSandTexture / makeContainerTexture / makeGlowTexture`） |
| `src/scene/props.js` | 4.15 导出 `treeGeometries = { trunk, leaf, blossom }`；4.14 抽出 `treeBlobParts / treeBlossomParts / bushParts`；树木 / 灌木 / 长椅 / 路灯批处理属性 |
| `src/scene/Foliage.js` | **4.15 新增**：`class FoliageBatch { addTree(opts); build(parent, { name }); update(t) }`（按材质分桶 InstancedMesh：树干静态 / 叶与花动态矩阵，树冠摆动与旧 `canopy.rotation` 逐顶点等价；`items` 兼容 `swayItems`） |
| `src/game/Collectibles.js` | 4.14 宝箱盖 / 纪念品关闭 castShadow；4.0 宝箱 / 纪念品 / 特殊载具 / 图鉴 |
| `src/game/RingTossSystem.js` | **4.13 新增**：`class RingTossSystem { start(prompt); update(dt); throwRing(); cancel({silent}) }`（原 Game 套圈四方法；`ringToss / ringStall` 与 `_finishRingToss` 留在 Game） |
| `src/game/CarControlSystem.js` | **4.15 新增**：薄封装 `enterCar / pickExitSpot / exitCar / carOverlapsParked / moveCarConstrained / updateCarControl / updateCarWorldCollisions / damageVehicle / explodeVehicle`（579 行；状态字段留在 Game，Game 保留同名薄委托） |
| `src/game/WeeklyChallenge.js` | 4.15 `WEEKLY_HISTORY_MAX / normalizeWeeklyHistory / weeklyHistoryFor` + `recordWeekly` upsert `weeklyHistory`；4.13 `WEEKLY_CHALLENGE / localDayKey / weeklyKeyForDay / weeklySiteForDay / weeklyTargetForSite / isWeeklySite / weeklyStatus / recordWeekly` |
| `src/game/PoliceVision.js` | 4.15 `WITNESS_TIERS / witnessTier / pedestrianPos / countWitnessesWeighted`；4.10–4.13 `POLICE_VISION / hasLineOfSight / inVisionCone / canSeePlayer / searchWanderPoint / searchScatterPoint / countWitnesses` |
| `src/game/PoliceSystem.js` | 4.15 `witnessReport` 分级（近距 0.25 s / 远距 0.35 s、逃散 3.2 / 2.4 s、静默 +0.15 封顶热度、`_inWitnessReport`、双文案 toast）；4.13 `chaserOrdinal` 三环 `searchOffset`、`_witnessToastT`；4.11 `spotted / nearestPlayer / searching / copYaw / _spawn` 远距中心 lastSeen |
| `src/game/StuntChallengeSystem.js` | 4.13 `finish` 接入 `recordWeekly` 发奖 / `stats.weeklyChallenges` / `weeklyChallenge` 通知 / toast；4.12 `start / removeLoaner / cancel / finish` |
| `src/game/WantedSystem.js` | 4.13 `addHeat` 末尾调用 `g.police?.witnessReport?.(g.player.x, g.player.z)`；4.11 `addHeat / reset / update` |
| `src/game/Game.js` | 总控（**3495 行**）：4.16 启动预热接线 `sm.warmup(getCarPrototypeGroups())`、步行速度 / 转向阻尼 11 / 14 / 12、转身 3.0 rad/s、自适应阈值 32 / 42 / 56；4.15 委托 `carControl`（9 个车辆薄委托）；4.14 自适应分辨率快速降档 / 恢复（`_updateAdaptiveQuality`、`_qualityGoodTicks`）、雷达每日标记 `_radarDaily` 缓存；4.13 委托 `ringTossSystem`、回旋镖接取飘字、`_syncBoomerangSuppression`、低血量设置同步、`stuntSystem / wanted / rides`、回旋镖池、搜捕圈、每日连续 / 雷达 `daily`、`buildHudState` |
| `src/audio/AudioManager.js` | 4.13 `lowHpHeartbeatInterval / setLowHp / _scheduleLowHpBeat / _clearLowHpTimer / _playLowHpBeat` + unlock / setSfxEnabled / suspend / resume 接线；既有合成音乐 / 音效 / 环境声 |
| `src/ui/HUD.js` | 4.13 心跳状态驱动（`_lowHpAudioOn/_lowHpAudioCritical`）；4.12 低血量暗角（`setLowHpFxEnabled / _syncLowHpFx`）；生命 / 护甲条、武器芯片、追踪器、套圈条 |
| `src/game/saveData.js` | 4.15 `weeklyHistory: []`（`normalizeWeeklyHistory`）；4.13 `weeklyChallenge { week, best, claimed }`（`normalizeWeeklyChallenge`）与 `stats.weeklyChallenges`；4.12 `normalizeSettings.lowHpFx`；4.11 `dailyChallenge`；4.9 `weaponUpgrades` 等 |
| `src/ui/GameMenus.js` | 4.15 `.pf-weekly-history`「最近四周挑战」（`.pf-weekly-hist-row[data-week][data-site][data-best][data-claimed]`）；4.13 `.pf-weekly-card` 本周挑战卡片；4.11 `.pf-stunt-streak`；4.10 `#pf-stunt-board`；6 卡武器柜 / 强化 / 槽位改名 |
| `src/game/Achievements.js` | **103 项成就** · 11 分类（4.13 `st_weekly1 / st_weekly4`；4.11 `st_streak3 / st_streak7`；4.10 `cmb_boom1/10 / st_daily1/7` 等） |
| `src/game/PoliceSystem.js` / `HUD.js` / `Radar.js` / `HeldWeapons.js` / `Pelican.js` / `saveData.js` / `storage.js` / `Modals.js` / `SaveSystem.js` | 4.12 低血量警示 / 回旋镖抑制 / 雷达边缘标记 / 设置同步；既有系统 |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 531 单元（41 文件）+ 81 端到端（19 文件）+ 依赖分析（102 模块 / 318 边 / 0 循环）+ 压力测试（`stress-results.json` 4.17） |
