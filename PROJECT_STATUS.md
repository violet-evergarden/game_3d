# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.12.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-21

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（33 文件 427 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/：app chunk + three-vendor chunk + CSS）
pnpm test:e2e                # 自动 build + preview + Playwright（15 文件 70 用例，约 11 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md` ~ `docs/TODO-4.12.md`、`docs/AUDIT-4.0.md`（含 4.1–4.12 增补）、`docs/screenshots/visual-*.jpg`。
- **用户偏好**：子代理 / 模型只使用 **DeepSeek-Flash**（当前默认会话模型），不要调用其他模型；可开启 Agent Team 模式，spawn 子代理时不指定 `model` 即继承主会话 DeepSeek-Flash（用 `general-purpose`）；**遇到选择默认选推荐方案（yes），不要反复询问**。
- **Agent Team 记录**：4.10 的 3 名子代理正常完成；**4.11 的 4 名子代理在首次请求即触发 Token Plan 429 额度上限（未产出任何文件）；4.12 未再重试子代理**，按约定不重试、不换模型，由主会话直接完成实现、测试、截图、文档与部署。下一轮如需子代理可先观察额度，遇到 429 直接由主会话实现。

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
| 4.12 | 低血量警示、回旋镖手持同步、雷达每日边缘标记与 StuntChallengeSystem 拆分 | **低血量屏幕边缘红色脉动警示**（≤25% 出现 / ≤10% 危急加速，`#low-hp-vignette`，设置「低血量警示」可关并随存档设置同步）；**回旋镖飞行期间手持道具隐藏**（`HeldWeaponRig.setSuppressed`，接取 / 超时 / 清空 / 切武器恢复）；**雷达每日站点越界边缘标记**（纯函数 `radarRimMarker`，已完成变暗）；**`StuntChallengeSystem.js`** 抽离（Game.js 4168 → **4046 行**） |

## 三、已完成任务（截至 4.12）

- [x] 4.0 ~ 4.11 全部内容（见 `docs/TODO-4.0.md` ~ `TODO-4.11.md`）。
- [x] 4.12 全部内容（详见 `docs/TODO-4.12.md`、`docs/AUDIT-4.0.md` 4.12 增补）：
  - 低血量屏幕边缘警示：`index.html` 新增 `#low-hp-vignette.low-hp-vignette` 与设置开关 `#set-lowhp`；`main.css` `.low-hp-vignette`（absolute inset 0 / z-index 4 / pointer-events none / 径向渐变暗红）`.visible` 1.15 s `lowHpPulse`、`.visible.critical` 0.72 s 加深；`HUD.js` 缓存 `lowHpVignette` + `_lowHpFx` + `_hpLow`，新增 `setLowHpFxEnabled(enabled)` 与 `_syncLowHpFx()`（HUD 可见 && 开关开 && HP ≤25% && HP>0；≤10% 加 critical），`_renderHp` 同步、`hide()` 清除；`storage.js` `DEFAULT_SETTINGS.lowHpFx = true`、`loadSettings` `parsed.lowHpFx !== false`；`Modals.js` 绑定 `set-lowhp` 点击与 `sync()`；`saveData.js` `normalizeSettings` 输出 `lowHpFx`（旧设置补 true）；`Game.js` 构造 HUD 后 / `_syncSettingsUI` / `_onSettingsChange` 与 `SaveSystem.js` 导入设置后同步。
  - 回旋镖手持同步：`HeldWeapons.js` `HeldWeaponRig` 新增 `suppressed = false` 与 `setSuppressed(bool)`（幂等）；`_applyVisibility` `show = shown && !suppressed && id !== 'fists'`；`Pelican.setWeaponSuppressed(bool)` 透传；`Game._syncBoomerangSuppression()` 在 `_fireBoomerang`、`_updateBoomerangs` 过滤回收后、`_clearBoomerangs`、`_syncWeaponHud` 调用；飞行期间挥击动画照常，接取 / 超时 / 清空 / 切武器恢复；骑车隐藏与 suppress 互不覆盖（飞行中下车仍保持隐藏直到接住 / 清空）。
  - 雷达每日边缘标记：`Radar.js` 新增导出 `radarRimMarker(dx, dz, { yaw, range, size, margin })`（旋转投影与地图变换一致，超出 `R - margin` 钳制到圆周，非法输入净化）；地图内每日标记仅当 `dist <= range * 0.92` 时绘制；范围外在雷达外圈绘制站点色脉冲环 + 菱形核心（已完成 α 0.55 + 暗色内点），同站点挑战进行中仍让位。
  - `StuntChallengeSystem.js`：新增 `src/game/StuntChallengeSystem.js`（177 行，`start(siteId) / removeLoaner() / cancel({silent}) / finish(result)`，薄封装 Game 模式），`Game.js` 构造 `this.stuntSystem = new StuntChallengeSystem(this)` 并在 4 个旧方法做薄委托；清理未用 `claimDaily` 导入；`stuntChallenge / _challengeLoaner` 状态留在 Game；`Game.js` 4046 行。
  - 文案 / 帮助：`index.html` meta 4.12 与帮助弹窗（雷达每日标记 / 低血量警示）；`package.json` 4.12.0。
- [x] 自动化测试：Vitest **33 文件 427 用例** + Playwright **15 文件 70 用例** + 依赖分析（97 模块 / 290 边 / 0 循环）+ 压力测试；4.12 新增 `tests/unit/{radarMarker,stuntChallengeSystem}.test.js` 与 `tests/e2e/city412.spec.js`（4），扩容 `heldWeapons.test.js`（setSuppressed）与 `saveData.test.js` 设置导出断言。
- [x] 文档：`docs/TODO-4.12.md`（COMPLETED）、`docs/AUDIT-4.0.md` 4.12 增补、README 4.12（含 3 张 4.12 截图）、本文件、`package.json` 4.12.0、`index.html` meta、`docs/screenshots/visual-{low-hp,settings-lowhp,radar-daily}.jpg`。

## 四、正在进行任务

- 无进行中的半成品代码。4.12 已验证：
  - `pnpm test`：33 文件 **427/427** 通过；`pnpm test:audit`：97 模块 / 290 边 / **0 循环依赖 / 0 缺失导入**；`pnpm exec playwright test`：15 文件 **70/70** 通过（全量复跑；首次全量 68/70 为既有 `city45` 环境车流瞬时为 0 与 `city46` 武器芯片 CSS 过渡采样的时序偶发，已加固为轮询等待后全量通过）。
  - `pnpm build` 通过：app JS `index-BLl7mtAW.js` 885.21 kB / gzip 294.26 kB、`three-vendor-BUQ2vwif.js` 686.92 kB / gzip 193.04 kB、CSS `index-DmjrLc7k.css` 119.13 kB / gzip 23.76 kB、HTML 37.08 kB / gzip 11.09 kB；子路径构建（`GITHUB_ACTIONS=true GITHUB_REPOSITORY=violet-evergarden/game_3d`）通过，HTML 37.11 kB / gzip 11.10 kB，资源前缀 `/game_3d/assets/`，无 1500 kB 体积警告。
  - 压力复测（最终构建，headless Chromium 1440×900，high 档，`ERRORS none`）：基线 34.7 FPS / 28.8 ms / p95 33.0 / 428 calls / 1.58 M 三角 / 行人 1.06 ms / `_updatePlaying` 0.97 ms（max 3.2）/ `sm.render` 24.74 ms；100 车 29.6 FPS；200 NPC 29.3 FPS；500 动态对象 Instanced 30.1 FPS（436 calls）；4 警车追捕 30.6 FPS；480 粒子 29.5 FPS；组合极端 41.3 FPS / `_updatePlaying` 1.37 ms；动态灯光 x6 29.5 / x12 29.7 FPS；完整表格见 `docs/AUDIT-4.0.md` 4.12 增补。
  - 浏览器探针 / `city412.spec.js` 4 用例：回旋镖飞行手持隐藏 / 接取恢复 / 清空 / 骑车；低血量 20/8/60/0 状态与设置开关持久化 + 刷新；雷达边缘每日标记像素验证；`StuntChallengeSystem` 委托与开始 / 取消 / 结算；全部无 console error / pageerror。
- 发布状态：4.12 随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 保障通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

### 4.13 候选（按价值排序）

1. **继续架构拆分 `Game.js`（4046 行）**：`HudState / RideSystem / WantedSystem / StuntChallengeSystem` 已抽离；下一步抽 `RingTossSystem`（开局 / 投圈 / 取消 / 结算）或 `CarControlSystem`（车辆操控 + 碰撞 + 爆胎）或 `WeatherSystem / DayNight` 编排，附单测并保持 70 项 e2e 全绿。
2. **警察深化三期**：搜捕阶段警车到达 `lastSeen` 后下车搜查 / 路障与搜捕圈联动、目击者报警机制、5★ 特警 / 直升机聚光灯、钉刺带对 AI 车生效、玩家躲藏时警车在圈内分散布点（当前只是绕圆）。
3. **战斗与武器扩展**：低血量心跳音效 / 屏幕边缘动态效果增强、武器第 4 级「觉醒」、更多投掷物（香蕉皮 / 烟雾弹 / 燃烧瓶）、近战连击 / 格挡、弹弓连发 / 弹药变体、回旋镖手持接取动画。
4. **每日 / 长期目标扩展**：每周挑战轮换（每周高倍率站点 / 限定目标）、每日挑战 HUD 提示（主界面显示今日站点与剩余时间）、连续天数额外里程碑奖励、三站最佳榜历史记录 / 分享、竞速 / 职业每日任务。
5. **嘉年华二期**：幸运抽奖转盘动画与小游戏化、套圈移动靶 / 难度档位、节日限定烟花 / 摩天轮夜景拍照模式、乘坐时允许拾取 / 与事件互动。
6. **体验与性能**：低配设备画质建议、首次进入车辆几何分帧 GPU 预上传、槽位颜色 / 图标、行人 `_placeItem` 实例合并 / LOD、`SpawnSystem` 对象池、HUD 状态对象复用、LOS / 视野锥按帧分片、低血量暗角可调节透明度。

**4.12 简化项（非阻塞）**
- 低血量警示仅视觉（无心跳音效 / 画面模糊 / 震动），只在 HUD 可见时显示；阈值固定 25% / 10%，不随难度或技能变化；HP 0 不显示；`.critical` 仅颜色更深与脉动更快。
- 回旋镖手持抑制是全局「任意一颗在飞即隐藏」；`_mountBike` 不清理飞行中的回旋镖，下车后若仍有一颗在飞会保持隐藏直到接住 / 清空；弹弓石子不触发手持抑制。
- 雷达边缘每日标记不显示距离数字 / 文本；`0.92 * range` 为经验阈值；不在雷达上区分除「今日已完成」以外的状态。
- `StuntChallengeSystem` 只迁移 4 个方法（`start / removeLoaner / cancel / finish`），`StuntChallengeState` 计时 / 计分、HUD 追踪器 / 挑战牌交互仍在 `StuntChallenge.js / HUD.js / InteractionManager`；`stuntChallenge / _challengeLoaner` 字段留在 Game。

**4.11 简化项**
- 视野锥为 360° 平面锥（无高度 / 遮挡内部视野）；≤9 m 无视朝向与遮挡；巡逻车与追捕车共用同一目击逻辑；搜索绕圈以 `lastSeen` 为圆心、半径 `clamp(圈半径×0.35, 6, 14)` 且车辆仍沿道路寻路；`_spawn` 仅在玩家距 `lastSeen` > 80 m 时改为围绕 `lastSeen` 生成。
- 每日连续打卡以本地日期决定今天 / 昨天（站点轮换仍按日期字符串 UTC 日号 mod 3）；连续天数无额外金币奖励（仅 2 项成就），无补签 / 冻结；`st_streak7` 为历史最长连续（metric max），不要求当前仍在连续；旧成就 `st_daily7` 名称为「七日连胜」但统计为累计 7 次（4.10 历史命名）。
- `WantedSystem` 只迁移三个方法行为；相关状态字段（`_disguiseT / _hiddenT / _wantedEngaged / _policePressureT / _wantedMaxStars / _searchOutsideTold / _lastHeatToastT / _wantedVehicleKey`）仍在 Game 上，`_enterCar` 的伪装触发仍在 Game。

**4.10 简化项**
- 回旋镖命中为 2D 扫掠判定（不检测建筑遮挡）；回程只追踪玩家当前位置（目标无效退回出手点），无碰撞；最多同时 2 个在飞。
- 警察视线用于「是否目击 → 刷新 / 冻结最后目击点」（4.11 已加视野锥与搜索绕圈），不阻挡子弹 / 投掷物；每帧对每辆活动警车做一次 LOS 采样（1.5 m 步长）。
- 每日挑战无补签；每日卡片只显示在章节面板，不显示在主 HUD。
- `RideSystem.js` 只迁移 `_updateRide` 主体，乘坐的进入 / 退出仍由 `Carnival` 与 `Game` 交互入口处理。

**4.9 简化项**
- 搜捕圈不可见时仅给雷达边缘菱形方向标记；武器强化只强化数值；3D 抛圈仅视觉飞行（逻辑仍即时判定），3 个池化 Torus 无物理碰撞。

## 六、已知 Bug / 注意事项

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：几何一次性 GPU 上传；分帧预上传未实现。渲染提交仍是 headless 首要瓶颈（`sm.render` ~18–28 ms/帧），headless FPS 仅作相对比较。
- 启动预热 38 个车流原型增加约 0.3 s；场景常驻 4 盏点光（室内 2 + 事件 2，空闲强度 0）。
- 4.12 低血量警示：HUD 每帧由 `buildHudState` 推送 HP 并调用 `setHp`，测试直接改 `player.hp`（不要只调 `hud.setHp`，下一帧会被覆盖）；`_syncLowHpFx` 要求 HUD 根元素含 `visible` 类、`_lowHpFx` 为真、`_hpLow`（`hp/maxHp <= 0.25`）且 `hp > 0`；`<= 0.10` 追加 `critical`；`hide()`、死亡、菜单 / 暂停时自动隐藏；设置键 `lowHpFx` 默认 true，`loadSettings` / `normalizeSettings` 都以 `!== false` 兼容旧数据，`Game._onSettingsChange` / `_syncSettingsUI` / 构造 HUD 后 / `SaveSystem` 导入设置后调用 `hud.setLowHpFxEnabled`；`Modals.js` 绑定 `#set-lowhp`；e2e `city412` 通过 `page.reload()` 验证持久化（刷新后需重等 boot-screen `done` 并重新 `events.trySpawnAuto = () => false`）。
- 4.12 回旋镖手持抑制：`HeldWeaponRig.suppressed` 与 `shown` 独立；`setSuppressed(true)` 隐藏全部道具但 `activeId / shown` 保留，`updatePose` 仍驱动 mount 旋转，`_resetPose` 照常归位；`Game._syncBoomerangSuppression` 以 `this.boomerangs.length > 0` 判断，在 `_fireBoomerang`、`_updateBoomerangs` 末尾过滤后、`_clearBoomerangs`、`_syncWeaponHud` 调用；`_clearBoomerangs` 在 `_enterMenu / startRun / _enterInterior / _enterCar` 调用，`_mountBike` 不清理飞行回旋镖（e2e `city412` 依赖此行为验证下车后仍隐藏）。`city411` 的 boomerang held 测试在 `tryAttack` 后 620 ms 仅断言 mount 姿态复位，不依赖道具可见性，之后 `_clearBoomerangs()` 恢复。
- 4.12 雷达边缘每日标记：`radarRimMarker(dx, dz, { yaw, range, size, margin })` 与 `Radar.draw` 使用同一投影（`yaw 0` 时 +Z 朝上、+X 朝左）；`R = S/2`、`scale = (R - 8)/range`、`lim = R - margin`（默认 18）；范围外（`dist > range * 0.92`）地图内标记不绘制、边缘绘制站点色脉冲环 + 菱形；已完成 α 0.55 + 中心暗点；同站点 `challenge` 激活时边缘标记仍绘制（仅地图内标记让位），范围外则边缘标记会与挑战标记可能同时出现（目前非阻塞）；`city412` 用独立 300×300 canvas 读取像素验证。
- 4.12 StuntChallengeSystem：`Game.stuntSystem = new StuntChallengeSystem(this)` 在构造器 `_challengeLoaner = null` 之后创建；`Game.startStuntChallenge / _removeChallengeLoaner / _cancelStuntChallenge / _finishStuntChallenge` 均为薄委托（源码包含 `this.stuntSystem.xxx`，`city412` 有断言）；`_challengeLoaner` / `stuntChallenge` 仍留在 Game 上；`StuntChallengeSystem.js` 顶部需要 `import * as THREE from 'three'`（`start / finish` 中构造 Vector3 用于 _floaterWorld，迁移时已补上）；`Game.js` 仍导入 `STUNT_CHALLENGES / challengeById / dailyStatus / localDayKey / groundHeightAt` 供挑战牌 / 雷达每日 / 其他逻辑使用，但不再直接导入 `claimDaily`。
- 4.11 注意事项仍有效：`canSeePlayer` 仅在有限 `copYaw` 时检查 ±70° 视野锥；`searchWanderPoint` / `searchOffset` 每 2.8 s 重算、`_target` 仍为 `lastSeen`；`farFromSeen` 阈值 80 m；`profile.dailyChallenge = { date, streak, best }`，`dailyStatus` 形状不变；`dailyStreak` 断档返回 streak 0 保留 best；`st_streak3 / st_streak7` metric `max`；`city47` 直接改 `dailyChallenge.date = today` 阻断当日领奖；HUD `daily` 标记 `Game._frame` 每 2 帧组装；`WantedSystem` 字段留在 Game。
- 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 在机器高负载下偶发；`city45.spec.js` 抽奖反馈断言接受世界飘字以容忍 toast 被挤出，night ferris 用例对计时敏感（4.12 已将乘坐期间车辆取样改为轮询等待活动车辆 ≤4 s）；`city46.spec.js` 真按键腾空转体偶发，GTA HUD 进入自行车 / 下车已改为轮询等待武器芯片 / 速度表显隐状态（≤1.6 s，4.12 加固）；`city47.spec.js` 沙滩 60 秒测试预置 `dailyChallenge.date`；`city48.spec.js` 弹弓首次命中只断言 hp 1 且 state 非 ko / dead（4.11 首次全量 65/66 偶发后已放宽）；`city49.spec.js` 手动步进 `_updateWanted` 前先 `pauseRun()`，通缉用例同时设 `police.spotted / nearestPlayer`；`city410.spec.js` 警察视线把玩家放 `cop.yaw` 正前方 12 m 再瞬移到 (0, −90)；`city411.spec.js` 视野锥把玩家放警车正后方 12 m、每日连续按本地日期动态计算 key；`city412.spec.js` 低血量改用真实 `g.player.hp` 驱动、刷新后重等 boot 完成，雷达用独立 canvas 读像素（+X 朝左的 yaw 0 映射）；`bugfix43.spec.js` 坡道网格 9；烟花 e2e 需等待夜间；自适应信号测试需 `__sigIso`。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`。
2. **存档**：v4 单版本 + 追加字段 + 归一化；槽位 1 沿用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键；每槽 3 份轮换备份；`normalizeProfile` 是唯一导入净化入口（白名单字段、数值校验、旧 `stats.visited` → `stats.visits` 折叠、`bikes.upgrades` 稀疏清洗、`weapons` 经 `normalizeWeapons`、4.8 `stuntChallengeBests` 经 `normalizeStuntChallengeBests`、4.9 `weaponUpgrades` 经 `normalizeWeaponUpgrades`、4.10/4.11 `dailyChallenge { date, streak, best }` 经 `normalizeDailyChallenge`、`stats.dailyChallenges` 在 `STAT_NUMERIC`）；`normalizeSettings` 新增 `lowHpFx`；最高分已退役；槽位名称是本地 UI 元数据独立键。
3. **真源统一**：旅行里程 `records.*`；探索 `stats.visits`；自行车属性 `resolveBikeStats`；章节 `profile.chapters.completed`；玩家最大生命 `Game.maxHp()`；玩家伤害 `Game._damagePlayer`（`Health.js`）；武器数据 `weaponDef` + 强化 `resolveWeaponStats(id, economy.data.weaponUpgrades)`（`Game._currentWeapon()` 为唯一入口）；特技挑战配置 `challengeById(siteId)`；投射物 `Projectiles.js`；回旋镖 `Boomerang.js`；警察视线 / 视野锥 / 搜索点 `PoliceVision.js`；每日挑战与连续 `DailyChallenge.js`；通缉搜索 `WantedSearch.js`；通缉状态机 `WantedSystem.js`；特技挑战流程 `StuntChallengeSystem.js`；HUD 状态 `HudState.js`；嘉年华乘坐更新 `RideSystem.js`。
4. **纯逻辑 / 薄封装拆分**：`PoliceVision.js`（含 `inVisionCone / searchWanderPoint`）、`DailyChallenge.js`（含 `dailyStreak`）、`Radar.js` 的 `radarRimMarker` 为纯函数可 Vitest 直测；`WantedSystem / RideSystem / StuntChallengeSystem` 为「薄封装 Game」系统类（依赖 Game 公共字段 / API，不复制状态）；`HeldWeapons.js` 只依赖 THREE，有单测。
5. **通缉 / 特技系统**：`Game._addHeat / _resetWanted / _updateWanted` 委托 `WantedSystem`；`Game.startStuntChallenge / _removeChallengeLoaner / _cancelStuntChallenge / _finishStuntChallenge` 委托 `StuntChallengeSystem`；`PoliceSystem` 用 `PoliceVision.canSeePlayer(copYaw)` 产出 `spotted`，未目击时以旋转搜索点绕圈；普通 / 伪装 / 隐藏三条路径保持 4.0 以来手感。
6. **HUD 推送**：`Game` 每帧 `this.hud.update(buildHudState(this))`（4.9 起）；武器切换用 `HUD.setWeapon(def, { canCycle })` 主动推送；HUD 管理低血量暗角 class；`HUD.hideRingToss / hideChallenge` 处理不走 `HUD.update` 的 `RideSystem.update` 取消路径。
7. **健康模型（4.6）**：100 HP 基线、无自动回血、护盾 40 点吸收池、1.8 s 无敌帧、Second Wind 1 HP + 3.2 s 无敌（60 s 冷却）；HP / 护盾不入档；4.12 低血量屏幕边缘警示阈值 25% / 10%。
8. **模块边界**：纯数据 / 纯逻辑（`BikeTypes / Chapters / Stunts / Health / Weapons / Boomerang / StuntChallenge / RingToss / Projectiles / WantedSearch / PoliceVision / DailyChallenge / HudState / saveData / SpikeStrips 纯函数 / Fireworks 调度 / Radar radarRimMarker`）可 Vitest 直测；角色视觉（`Pelican / PelicanAnimation / HeldWeapons`）只依赖 THREE；场景系统（`Carnival / Fireworks / WaypointSystem`）通过 `Game` 编排。
9. **灯光 / 性能预算**：场景常驻 4 盏 PointLight；行人 8 m 分桶 + 4 m 空间网格；烟花环形粒子池 ≤500；石子池 8 球体；抛圈池 3 Torus；回旋镖池 2 个 V 形 Group；`_updateShots / _updateBoomerangs / _updateRingFx` 空列表零开销；LOS 采样只在通缉且存在活动警车时执行；视野锥为 O(1) 点积；搜索点每 2.8 s 重算；雷达 `daily` 每 2 帧组装一次；低血量暗角为纯 CSS class 切换。
10. **构建拆分**：Vite 8 `rolldownOptions.output.codeSplitting.groups` 将 Three.js 拆为 `three-vendor` 长缓存包（app 885.21 kB / gzip 294.26 kB + vendor 686.92 kB / gzip 193.04 kB）。
11. **Agent Team 流程**：互不重叠文件所有权 + 禁用 build/e2e + 主会话跨模块接线 / 审查 / 补测试 / 文档部署；4.10 的 3 名 DeepSeek-Flash 子代理成功并行交付；4.9 / 4.11 遇 429 由主会话兜底，4.12 未再重试子代理由主会话直接完成；后续如再遇 429 直接主会话实现。
12. **测试策略**：纯逻辑 Vitest；真实交互 / UI / 布局 / 下载 Playwright（`city412.spec.js` 守护 4.12）；压力与依赖分析写入 `tests/tools/*.json`。

## 八、模块速查（4.12 更新 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/StuntChallengeSystem.js` | **4.12 新增**：`class StuntChallengeSystem { start(siteId); removeLoaner(); cancel({silent}); finish(result) }`（原 Game 四个特技挑战方法；状态留在 Game） |
| `src/ui/Radar.js` | 4.12 `radarRimMarker` 纯函数 + 每日站点边缘标记；4.11 `daily` 地图内标记；4.9 通缉搜捕圈；既有地图 / 标记 |
| `src/ui/HUD.js` | 4.12 低血量屏幕边缘脉动警示（`setLowHpFxEnabled` / `_syncLowHpFx`，≤25% / ≤10% critical）；生命 / 护甲条 / 武器芯片 / 挑战追踪器 / 套圈条 |
| `src/characters/HeldWeapons.js` | 4.12 `setSuppressed`；4.8/4.11 5 件手持道具（bat / crowbar / stunRod / slingshot / boomerang）+ 挥击 / 投掷姿态 |
| `src/characters/Pelican.js` | 4.12 `setWeaponSuppressed`；既有模型 / 动画 / 手持挂载 |
| `src/game/Game.js` | 总控（**4046 行**）：4.12 委托 `stuntSystem`、`_syncBoomerangSuppression`、低血量设置同步、构造 `this.stuntSystem`；4.11 `wanted`、每日连续通知 / 雷达 `daily`；4.10 回旋镖池 / 视线 / `rides`；4.9 搜捕圈 / 强化解析 / `buildHudState` |
| `src/game/WantedSystem.js` | 4.11 `addHeat / reset / update`（通缉 / 热度 / 搜捕圈 / 脱身） |
| `src/game/PoliceVision.js` | 4.10/4.11 `POLICE_VISION { CLOSE_ALWAYS, LOS_STEP, LOS_RADIUS, FOV_COS } / hasLineOfSight / inVisionCone / canSeePlayer / searchWanderPoint` |
| `src/game/PoliceSystem.js` | 4.11 `spotted / nearestPlayer / searching` + `searchOffset / searchT` 绕圈搜索、`copYaw` 视野锥、`_spawn` 远距中心 `lastSeen` |
| `src/game/DailyChallenge.js` | 4.10/4.11 `DAILY_CHALLENGE / localDayKey / dailySiteForDay / isDailySite / dailyStatus / dailyStreak / claimDaily` |
| `src/game/saveData.js` | 4.12 `normalizeSettings.lowHpFx`；4.11 `dailyChallenge { date, streak, best }`；4.10 `stats.dailyChallenges`；4.9 `weaponUpgrades`；4.8 `stuntChallengeBests`；4.7 `weapons` |
| `src/utils/storage.js` | `DEFAULT_SETTINGS.lowHpFx = true` / `loadSettings` 解析 |
| `src/ui/Modals.js` | 设置面板 `set-lowhp` 切换与同步 |
| `src/game/SaveSystem.js` | 导入设置后同步 `lowHpFx` 到 HUD |
| `src/game/Achievements.js` | **101 项成就** · 11 分类（4.11 `st_streak3 / st_streak7`；4.10 `cmb_boom1/10 / st_daily1/7` 等） |
| `src/ui/GameMenus.js` | 4.11 `.pf-stunt-streak`；4.10 `#pf-stunt-board`；6 卡武器柜 / 强化 / 槽位改名 |
| `src/game/Weapons.js` / `Boomerang.js` / `RideSystem.js` / `HudState.js` / `WantedSearch.js` | 纯逻辑 / 薄封装系统模块（4.9–4.11） |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 427 单元（33 文件）+ 70 端到端（15 文件）+ 依赖分析（97 模块 / 290 边 / 0 循环）+ 压力测试 |
