# Pelican City Ride 4.12 — 低血量警示、回旋镖手持同步、雷达每日边缘标记与 StuntChallengeSystem 拆分 · 开发计划

> 状态：**已完成并验证（4.12.0）**。按 `PROJECT_STATUS.md`「4.12 候选」挑选 4 项高价值迭代：
> ① 低血量屏幕边缘红色脉动警示（≤25% 出现 / ≤10% 危急加速，设置可关，随存档设置同步）
> ② 回旋镖投掷期间手持道具同步（飞行中隐藏、接取 / 超时 / 清空恢复，挥击动画照常）
> ③ 雷达每日挑战站点越界边缘标记（纯函数 `radarRimMarker` + 已完成变暗）
> ④ 架构：从 `Game.js` 抽离 `StuntChallengeSystem.js`（`start / removeLoaner / cancel / finish`）。
> 子代理账号仍处于 Token Plan 429 额度上限（4.11 已确认），本轮未再 spawn 子代理，由主会话直接完成全部实现、测试、截图、文档与部署。

## 1. 低血量屏幕边缘警示 `[x]`
- `index.html`：`#app` 内新增 `<div class="low-hp-vignette" id="low-hp-vignette" aria-hidden="true"></div>`（位于 `.hit-fx` 之后）；设置面板新增「低血量警示」开关 `#set-lowhp`（`role="switch"`，默认 `aria-checked="true"`）。
- `src/styles/main.css`：`.low-hp-vignette` 绝对定位铺满、`z-index: 4`、`pointer-events: none`、径向渐变由透明过渡到暗红边缘；`.visible` 1.15 s 呼吸脉动；`.visible.critical` 0.72 s 更快脉动并加深红色；`@keyframes lowHpPulse`。
- `src/ui/HUD.js`：构造器缓存 `#low-hp-vignette`、`_lowHpFx = true`、`_hpLow = false`；新增 `setLowHpFxEnabled(enabled)` 与 `_syncLowHpFx()`；`_renderHp` 记录 `_hpLow = hp / m <= 0.25` 并调用同步——仅当 HUD 可见、`_lowHpFx` 开启、`_hpLow` 为真且 `hp > 0` 时显示，`hp / maxHp <= 0.10` 追加 `.critical`；`hide()` 清除。
- 设置：`storage.js` `DEFAULT_SETTINGS.lowHpFx = true` 与 `loadSettings` 解析（`!== false`）；`Modals.js` 绑定 `#set-lowhp` 点击切换 `lowHpFx` 并在 `sync()` 中同步开关；`saveData.js` `normalizeSettings` 输出 `lowHpFx`（旧存档 / 旧设置自动补 `true`）；`Game.js` 构造 HUD 后、`_syncSettingsUI()`、`_onSettingsChange` 调用 `hud.setLowHpFxEnabled`；`SaveSystem.js` 导入存档设置后同样同步。

## 2. 回旋镖投掷期间手持道具同步 `[x]`
- `HeldWeapons.js`：`HeldWeaponRig` 新增 `suppressed = false` 与 `setSuppressed(suppressed)`（幂等）；`_applyVisibility()` 改为 `show = shown && !suppressed && id !== 'fists'`，在保留 `shown / activeId / 姿态` 的前提下隐藏全部道具；`_ensureWeapon` / `select` / `updatePose` 无需改动（被抑制时挥击姿态照常更新，`_resetPose` 正常）。
- `Pelican.js`：新增 `setWeaponSuppressed(suppressed)` 透传至 `heldWeaponRig.setSuppressed`。
- `Game.js`：新增 `_syncBoomerangSuppression()`（`this.boomerangs.length > 0` → `pelican.setWeaponSuppressed`），在 `_fireBoomerang` 入列 / 裁剪后、`_updateBoomerangs` 过滤回收后、`_clearBoomerangs` 清空后、`_syncWeaponHud` 切换武器后调用；接住 / 超时 / 清空 / 切武器自动恢复。

## 3. 雷达每日挑战站点越界边缘标记 `[x]`
- `Radar.js`：新增并导出纯函数 `radarRimMarker(dx, dz, { yaw, range, size, margin })`——将世界偏移 `(dx, dz)` 按旋转雷达投影（`yaw 0` 时 +Z 朝上、+X 朝左，与前向 `(sin yaw, cos yaw)` 约定一致），距离超过 `R - margin` 时钳制到圆周并返回 `{ x, y, clamped }`，非法输入净化后保持有限输出。
- 地图内每日标记仅当站点距玩家 `<= range * 0.92` 时在旋转坐标系中绘制；范围外在雷达外圈按 `radarRimMarker` 位置绘制站点色脉冲圆环 + 菱形核心（已完成 α 0.55 + 暗色内点），与进行中的挑战标记同站点时继续让位。

## 4. StuntChallengeSystem 抽离 `[x]`
- 新建 `src/game/StuntChallengeSystem.js`（约 177 行）：`class StuntChallengeSystem { constructor(game); start(siteId); removeLoaner(); cancel({ silent }); finish(result); }`，逐段迁移 `Game.startStuntChallenge / _removeChallengeLoaner / _cancelStuntChallenge / _finishStuntChallenge`（薄封装模式，`stuntChallenge` / `_challengeLoaner` 等状态仍留在 Game 上，e2e 对 `g._challengeLoaner` 的读取保持不变）；导入 `THREE / GameState / STUNT_CHALLENGES / challengeById / dailyStatus / claimDaily / localDayKey / groundHeightAt`。
- `Game.js`：构造器在 `_challengeLoaner` 初始化后创建 `this.stuntSystem = new StuntChallengeSystem(this)`；原 4 个方法改为薄委托；清理不再使用的 `claimDaily` 导入（`STUNT_CHALLENGES / challengeById / dailyStatus / localDayKey` 仍被 Game 其他代码使用），`Game.js` 4168 → **4046 行**。

## 5. 验证计划 `[x]`
- 单元测试：新增 `radarMarker.test.js`（4）与 `stuntChallengeSystem.test.js`（4），`heldWeapons.test.js` 5 → 6（setSuppressed），`saveData.test.js` 设置导出断言补 `lowHpFx`；预计 33 文件 / 425+ 用例。
- 端到端：新增 `tests/e2e/city412.spec.js`（4 用例：回旋镖飞行隐藏 / 接取恢复 / 清空 / 骑车、低血量警示与设置开关 / 刷新持久化、雷达边缘每日标记像素验证、StuntChallengeSystem 委托回归）；全量 e2e 通过。
- `pnpm test` / `pnpm build`（子路径 + 正式）/ `pnpm test:audit` / `pnpm test:e2e` / `tests/tools/stress.mjs` 全部通过；更新 `docs/AUDIT-4.0.md` 4.12 增补、README 4.12、`PROJECT_STATUS.md` 4.12，新增 4.12 截图，提交推送并确认 GitHub Pages 部署成功。

---

## 6. 实现记录（4.12.0）

- **实现方式**：4.11 已确认 4 名子代理在首次请求即 429（Token Plan 用量上限），本轮未重试子代理；由主会话直接完成全部代码、测试、探针、截图、文档与部署。
- **细节 / 偏差**：
  - 低血量警示由 HUD 统一管理（`_hpLow / _lowHpFx / el.classList.contains('visible')`），因为 HUD 每帧由 `buildHudState` 推送 HP，直接调 `hud.setHp` 会被下一帧覆盖——e2e 通过修改真实 `g.player.hp` 驱动。`hp == 0`（死亡）不显示，`<= 10%` 追加 `.critical`（8/100 → visible + critical；20/100 → visible 非 critical）。设置 `lowHpFx` 默认 `true`，`loadSettings` 用 `parsed.lowHpFx !== false` 兼容旧本地设置；`normalizeSettings` 同样补 `true`，导出 / 导入设置测试同步更新。
  - 回旋镖抑制：`Game._syncBoomerangSuppression` 在 4 处调用（发射 / 回收过滤 / 清空 / 武器 HUD 同步）；`_clearBoomerangs` 在 `_enterCar / _enterInterior / startRun / _enterMenu` 调用（其中 `_mountBike` 不清理飞行中的回旋镖，因此下车后若仍有一颗在飞，道具保持隐藏直到被接住 / 清空）。`HeldWeaponRig.setSuppressed` 与 `setVisible` 独立互不覆盖。
  - 雷达边缘标记：`radarRimMarker` 与 `Radar.draw` 内变换完全一致（`scale = (R - 8) / range`，`rX = -cosY·scale`，`rZ = sinY·scale`，`bX = -sinY·scale`，`bZ = -cosY·scale`）；范围外才绘制边缘标记，范围内绘制地图内标记；测试用 300×300 独立 canvas 直接读像素验证「未完成红色菱形中心 / 已完成变暗加暗点 / 范围内边缘点不为红」。
  - StuntChallengeSystem：抽取时保留所有原逻辑与文案（含 4.10 每日挑战奖励 / 连续天数 toast / 成就通知 / 借车 / 取消 / 结算），仅把 `this.` 改为 `const g = this.g;`；e2e 中 `g._challengeLoaner`、`g.stuntChallenge`、`g.startStuntChallenge` 等接口完全兼容。StarChallenge 状态机（`StuntChallengeState`）与 UI 追踪器未改动。
  - `Game.js` 最终 **4046 行**（4168 − ~132 行净减，4 个方法保留薄委托）；`StuntChallengeSystem.js` 177 行；`HeldWeapons.js` 414 行；`Pelican.js` 1153 行；`Radar.js` 636 行；`HUD.js` 976 行；`Modals.js` 99 行；`saveData.js` 433 行；`storage.js` 68 行。
  - 版本 / 文案：`package.json` 4.12.0、`index.html` meta 4.12 与帮助弹窗（雷达每日标记 / 低血量警示说明）、README / FAQ 同步。成就数量保持 101（本轮未新增成就）。

## 7. 验证结果（4.12.0）

- **Vitest**：**33 文件 / 427 用例全部通过**（新增 `radarMarker.test.js` 4、`stuntChallengeSystem.test.js` 4；`heldWeapons.test.js` 5 → 6 新增 setSuppressed；`saveData.test.js` 22 更新设置导出断言）。
- **Playwright**：**15 文件 / 70 用例全部通过**（新增 `city412.spec.js` 4 用例：① 回旋镖飞行期间 `suppressed=true / root=false / prop=false` 且 `shown=true / active='boomerang' / mount 旋转动画继续`，约 2.75 s 接取后恢复，`_clearBoomerangs` 立即恢复，骑车隐藏 + 飞行中下车保持隐藏 + 清空恢复；② 低血量 `20/100 → visible 非 critical`、`8/100 → visible critical`、`60/100 → 隐藏`、`0 → 隐藏`；设置面板 `#set-lowhp` 关闭后 `lowHpFx=false / aria-checked=false / localStorage=false` 且警示隐藏，刷新后设置仍为 false 且 10 HP 不显示，重新打开开关后 10 HP 恢复 visible + critical；③ 独立 canvas 雷达：超出量程的每日站点在 132 px 圆周处绘制红色菱形（未完成像素 R≈170 / G≈16 / B≈22）、已完成中心显著变暗、范围内每日站点边缘点无红色；实时 `radar.draw` 持续收到 `daily` 状态；④ `g.stuntSystem` 方法与 `Game` 四个委托源码 / 运行时命中计数，开始借车 / 取消清理 / 二次开始 2 连招 12 分结算 best 12 / 直接 `_removeChallengeLoaner` 均通过。既有 `city410 / city411 / city47 / city48` 16 用例先行回归通过）。
- **依赖图**：`node tests/tools/dep-graph.mjs` → **97 模块 / 290 边 / 0 循环 / 0 缺失导入**（新增 `StuntChallengeSystem.js`）。
- **构建**：`pnpm build` 与子路径构建通过；app JS `index-BLl7mtAW.js` **885.21 kB / gzip 294.26 kB**、`three-vendor-BUQ2vwif.js` **686.92 kB / gzip 193.04 kB**、CSS `index-DmjrLc7k.css` **119.13 kB / gzip 23.76 kB**、HTML **37.08 kB / gzip 11.09 kB**（子路径 HTML 37.11 kB / gzip 11.10 kB，前缀 `/game_3d/assets/`）。
- **压力测试**：基线 34.7 FPS / 28.8 ms / p95 33.0 / 428 calls / 1.58 M 三角 / 行人 1.06 ms / `_updatePlaying` 0.97 ms（max 3.2）/ `sm.render` 24.74 ms；100 车 29.6 FPS；200 NPC 29.3 FPS；500 动态对象 Instanced 30.1 FPS（436 calls）；4 警车追捕 30.6 FPS；480 粒子 29.5 FPS；组合极端 41.3 FPS；动态灯光 x6 29.5 / x12 29.7 FPS；堆 102–130 MB；`ERRORS none`；完整表格见 `docs/AUDIT-4.0.md` 4.12 增补。
- **截图**：`docs/screenshots/visual-low-hp.jpg`（8/100 HP 红色屏幕边缘脉动 + 低血量生命条）、`docs/screenshots/visual-settings-lowhp.jpg`（设置面板「低血量警示」开关）、`docs/screenshots/visual-radar-daily.jpg`（城市中心视角下雷达边缘每日站点标记）。
- **已知偶发与测试加固**：4.12 首次全量运行 68/70，两个失败均为既有 4.5 / 4.6 用例的时序脆弱点（非 4.12 功能回归）：`city45.spec.js` 乘坐摩天轮时 `g.spawn.cars` 的环境车流在生成波次间隙瞬时为 0（`cars` 断言失败）→ 改为在摩天轮乘坐期间轮询等待第一波活动车辆（最多 4 s）再取样，仍断言 `cars > 0 / maxMoved > 0.4 / trafficAdvance > 1.0`；`city46.spec.js` GTA HUD 用例在 `_mountBike` 后固定 350 ms 采样武器芯片 / 速度表的 CSS 淡入淡出，主机高负载长帧下会读到过渡中间态（历史偶发）→ 改为轮询等待目标显隐状态（每 50 ms，最多 1.6 s），最终状态断言不变；独立重跑 `city45 + city46` 7/7 通过，随后全量复跑 **70/70 通过**。
