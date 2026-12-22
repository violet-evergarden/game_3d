# Pelican City Ride 4.17 — 镜头舒适度设置、CollectiblesSystem 拆分、每周历史详情与成就勋章

> 状态：**已完成并验证（4.17.0）**。本轮 Agent Team 的 3 名 DeepSeek-Flash 子代理（`camera-comfort-dev` / `collectibles-system-dev` / `weekly-medals-dev`，均未指定 `model`）全部交付；主会话完成审查、`Game.js` 接线、新增 e2e、全量验证与文档。按约定只本地 commit、不 push。
> 版本基线：4.16.0（commit `0979c75`；其后已有两轮 UI 提交 `5bfbb17` 暗色电影 UI → `fce9872` 明亮 Nintendo × Low Poly UI 全面重做，当前 HEAD 为明亮 UI 版本；Vitest 38 文件 / 489 用例，Playwright 18 文件 / 78 用例，依赖图 101 模块 / 313 边 / 0 循环，Game.js 3495 行）。

## 1. 镜头舒适度设置 `[x]`

针对 4.16 步行防晕调优之后仍缺少玩家可调选项的问题，在设置面板新增「镜头舒适度」分组：

- **镜头晃动**（`settings.cameraShake`: `'standard' | 'gentle' | 'off'`，默认 `'standard'`）：映射 `CameraController.shakeScale` = 1 / 0.35 / 0；`addShake(amount)` 按倍率累积（`min(1.35, shake + amount × shakeScale)`），关闭时清零现存震动；`update()` 中 boost 镜头抖动同样乘倍率。不影响玩法数值。
- **稳定视野**（`settings.steadyCamera`: 布尔，默认 `false`）：开启后 `CameraController._computeDesired` 使用固定基础 FOV（car 56° / bike 55° / foot 50°，竖屏仍加 4–5°），取消速度与 boost 的 FOV 呼吸；转向 roll 归零；`steerVis` 引起的横向侧移与侧看归零；保留位置跟随、跟随阻尼与菜单 / 俯视逻辑。默认关闭时逐值保持 4.16 行为（e2e city416 契约不变）。
- `CameraController.applyComfort(settings)` 校验并应用两项设置；构造器初始化 `shakeScale = 1 / steady = false`。
- 持久化：`DEFAULT_SETTINGS`、`loadSettings()`（`src/utils/storage.js`）与 `normalizeSettings()`（`src/game/saveData.js`）加入两字段并向后兼容旧存档 / 旧 localStorage；`SaveSystem.importString()` 导入设置后调用 `g.cameraCtrl?.applyComfort?.(g.settings)`。
- `Game.js` 接线：构造 `CameraController` 后立即 `applyComfort(this.settings)`；`_syncSettingsUI()` 内同步调用（覆盖 `_onSettingsChange` 与菜单切换）。
- 设置 UI：`index.html` 新增 `#set-camera-shake` 分段控件（标准 / 轻柔 / 关闭）与 `#set-steady` 开关；`Modals.js` 绑定并同步 `.active` / `.on` / `aria-checked`，变更时触发 `onChange(settings, 'cameraShake' | 'steadyCamera')`、写入 localStorage 并实时生效。
- 新增单测 `tests/unit/cameraComfort.test.js`：默认值 / 旧数据兼容 / 非法值回退 / 持久化 / 导入归一化 / 三档震动倍率 / steady 开关（仅严格 `true` 生效）/ 固定 FOV 与零 roll 行为。

## 2. 拾取逻辑拆分：`CollectiblesSystem` `[x]`

- 新建 `src/game/CollectiblesSystem.js`（沿用 `CarControlSystem` 薄封装模式），迁入原 `Game._collectPickups()` 与 `Game._collectPowerUp(pu)`：
  - `updatePickups()`：车内 `spawn.collectFish(x, z, 2.3)` / 步行 `collision.collectFish()`；每种鱼 `beginCollect()`、`stats.fish / goldenFish / specialFish` 统计、`economy.bump('fish', 1)`、`_runStats.fish`、`missions.notify('fish', 1)`、`achievements.notify('fish' | 'goldenFish' | 'specialFish')`、`addXp(xpGain, 'fish')`、`effects.collectFish`、`audio.sfxCollect`、`pelican.triggerChomp`、`_floaterWorld` 文案 / 变体、鱼王 toast + ring、金鱼 coinBurst；随后检测并收集 power-up（车内 `spawn.findPowerUpCollision(x, z, 2.7)` / 步行 `collision.checkPowerUps()`）。
  - `collectPowerUp(pu)`：palette / `spawn.consumePowerUp` / `pickupBurst` / `addXp(8, 'powerup')` / `sfxPowerUp` / `powerUpToast` / floater；shield（`grantShield`）、magnet（`MAGNET_DURATION = 8`）、boost（`tryBoost(true)`）、banana（`spawn.skidCarsNear(x, z, 34)` + `sfxBananaSkid` + confetti/smoke + 命中 toast + `cameraCtrl.addShake(0.22)`）。
- `Game.js`：引入并构造 `this.collectiblesSystem = new CollectiblesSystem(this)`（与 `this.collectibles = new CollectibleManager(this)` 并列，分别负责拾取行为与宝箱 / 纪念品 / 特殊车辆管理器）；`_collectPickups()` / `_collectPowerUp(pu)` 保留为薄委托以兼容现有调用与测试；移除不再使用的 `FISH_TYPES` 导入。Game.js 3495 → **3434 行**（−61）。
- 新增单测 `tests/unit/collectiblesSystem.test.js`：步行 / 车内收集三种鱼、统计与 XP、事件通知、floater 文案、鱼王 / 金鱼特效、power-up 四分支、banana 命中与空列表差异、`g._v.hit` 坐标复用。

## 3. 每周历史详情与成就点数 / 勋章 `[x]`

- `src/game/WeeklyChallenge.js` 新增纯函数 `weekRangeInfo(weekKey)` 与 `weekRangeLabel(weekKey)`：严格按 ISO 周（周一至周日）计算 `YYYY-MM-DD ~ YYYY-MM-DD`，覆盖跨年周与 53 周年份（如 `2026-W53`），非法 / 不存在周键返回 `null` / `'—'`；不改变 `recordWeekly` / `weeklyHistoryFor` 等现有函数与返回结构。
- `src/ui/GameMenus.js` 每周历史行增强：保留 `.pf-weekly-hist-row` 原有 `data-week/site/best/claimed` 与 `.pf-weekly-hist-week/site/best/state` 子元素及精确文本（`已完成` / `未完成`）；新增 `role="button"`、`tabindex="0"`、`aria-expanded` 与 `.pf-weekly-hist-toggle`，点击 / Enter / Space 展开 `.pf-weekly-hist-detail`（日期范围、站点全名、金牌线、本周奖励 `+¥200 · +150 EXP`、领取状态说明）；点击详情内部不会误收起；每次 `openProfile` 重渲染后重新绑定，事件不累积。
- `src/game/Achievements.js` 新增纯常量 / 函数：`ACHIEVEMENT_POINTS_PER = 10`、`ACHIEVEMENT_RANKS`（新手 0 / 铜牌 10 / 银牌 30 / 金牌 60 / 白金 90 / 传奇 103，冻结）、`achievementPoints(unlocked)`、`achievementRank(unlocked, total)`（返回 `{ id, label, min, next, progress01, nextId, nextLabel }`，非法输入安全）。
- 成就页 `_profileAchievementsHtml()` 顶部新增 `.pf-medal-strip`（`data-medal-rank` / `data-medal-points`）：成就点数、当前勋章、下一等级提示（如「再解锁 18 项升到银牌」）、进度条（`--pct`）与 6 级勋章阶梯（已达成 / 当前高亮）；不新增 `.pf-tab`，保持 7 个档案 Tab 与 11 个分类 chip 的既有结构与文本。
- `src/styles/gamenus.css` 新增明亮样式（行 hover / focus-visible / `.open`、详情卡片、勋章条与 390 / 320 响应式）。
- 新增单测 `tests/unit/profileExtras.test.js`：ISO 周范围（常规 / 跨年 / 闰年 / 53 周 / 非法输入 / 与 `weeklyKeyForDay` 互验）、成就点数与各等级阈值 / 边界。

## 4. 文档与数据一致性修正 `[x]`

- 修正 `src/game/cityLayout.js` 过期注释：`25 grid crossroads + 4 ring gates` → **49 grid crossroads (7×7) + 4 ring gates = 53**（与 `DISCOVERY_SPOTS.length = 53`、HUD 探索卡与成就文案一致）。
- `docs/UI-DESIGN.md` 补充镜头舒适度设置与档案增强组件规范；README / PROJECT_STATUS / package.json / index.html 版本与描述更新至 4.17.0，并补记 `5bfbb17`（暗色电影 UI，已被替代）与 `fce9872`（明亮 Nintendo × Low Poly UI 重做）两轮 UI 迭代。
- 新增 e2e `tests/e2e/city417.spec.js`（3 用例）：镜头舒适度设置 UI / 实时应用 / 持久化与重载恢复 / 震动倍率 / 稳定视野 FOV 与 roll；每周历史行展开详情与键盘切换 + 成就点数 / 勋章条（0 与 12 项铜牌态）；CollectiblesSystem 拾取鱼类后统计与 HUD 鱼收集 chip 同步。

## 5. 验证结果（4.17.0）

- **单测**：`pnpm test` → **41 文件 / 531 用例全部通过**（新增 `cameraComfort` / `collectiblesSystem` / `profileExtras` 三个文件；`saveData` 精确 settings 期望补入两个新默认字段）。
- **e2e**：`tests/e2e/city417.spec.js` 3/3 通过；全量 `npx playwright test` → **19 文件 / 81 用例全部通过**（见最终记录）。
- **依赖图**：`node tests/tools/dep-graph.mjs` → **102 模块 / 318 边 / 0 循环 / 0 缺失导入**（新增 `CollectiblesSystem.js` 模块；`Game.js` 3434 行）。
- **构建**：`pnpm build` → app JS `index-givMxWHR.js` **942.87 kB / gzip 313.93 kB**、`three-vendor-DIpJsZHZ.js` **686.94 kB / gzip 193.05 kB**、CSS `index-nB6SK_G4.css` **248.55 kB / gzip 44.91 kB**、HTML **41.04 kB / gzip 12.08 kB**；子路径构建（`GITHUB_ACTIONS=true GITHUB_REPOSITORY=violet-evergarden/game_3d`）资源前缀 `/game_3d/assets/` 正常。
- **压力测试**（`node tests/tools/stress.mjs`，headless Chromium 1440×900 · high 档，`ERRORS none`）：基线 **42.6 FPS / 23.5 ms / p95 28.3 ms / 411 calls / 1.56 M 三角 / 堆 133 MB**；100 车 42.6 FPS（spawn 14.1 ms / 453 calls）；200 NPC 41.2 FPS；500 动态对象 Instanced 37.6 FPS（424 calls；独立 Mesh 对照 43.7 FPS / 557 calls）；5 星通缉 23.0 FPS（4 辆活动警车 / 187 粒子）；480 粒子 40.5 FPS；动态灯光 before 31.5 / x6 41.1 / x12 39.7 / after 35.8 FPS；组合极端 48.0 FPS / 329 calls / 20.8 ms；HUD 0.03 ms/帧、camera 0.03 ms、collectibles 0.02 ms、`_updatePlaying` 0.74 ms（max 2.8 ms）；结果已写入 `tests/tools/stress-results.json`。

## 6. 简化项 / 后续候选（非阻塞）

- 镜头舒适度只覆盖「晃动强度」与「稳定视野」；路线图中的「鼠标 / 触屏滑动自由视角（drag look）」留待后续，本轮未引入手动视角控制，避免与现有触控转向 / 雷达点击冲突。
- `CollectiblesSystem` 仅迁移鱼类与 power-up 拾取（`_collectPickups` / `_collectPowerUp`）；宝箱 / 纪念品 / 特殊车辆仍由 `CollectibleManager`（`Collectibles.js`）负责，城市交互提示拼装仍在 `Game._updateInteractions`；`InteractionSystem` / `WeatherQualitySystem` 尚未拆分。
- 每周历史详情只读展示，不支持补领 / 排行榜；成就点数 / 勋章为展示计算（每解锁 1 项 10 分；0/10/30/60/90/103 阈值），不改存档结构与奖励。
- 其余 4.16 及更早简化项保持有效（启动预热一次性同步、动态分辨率仅缩放 composer RT、花丛 / 灌木静态合批、目击分级两档、每日挑战无补签且不显示在主 HUD 等）。
