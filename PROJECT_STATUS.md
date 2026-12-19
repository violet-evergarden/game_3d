# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.1.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-19

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # 如 node_modules 丢失（pnpm 12 可能提示 esbuild 的 ERPNPM_IGNORED_BUILDS，可忽略或 pnpm approve-builds）
pnpm test                    # Vitest 单元测试（8 文件 49 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/）
pnpm test:e2e                # 自动 build + preview + Playwright（4 文件 23 用例，约 3 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md`、`docs/TODO-3.0.md`、`docs/TODO-3.1.md`、`docs/TODO-4.0.md`、`docs/TODO-4.1.md`、`docs/AUDIT-4.0.md`（含 4.1 增补）、`docs/screenshots/visual-*.jpg`。

## 二、版本演进摘要

| 版本 | 主题 | 核心内容 |
| --- | --- | --- |
| 1.x | 环岛骑行 | 鹈鹕 + 自行车、环岛城市、收集 / 道具 / 结算 |
| 2.0 | GTA 开放世界 | 7×7 街区 + 环城大道 + 海港 / 沙滩 / 工业区、昼夜天气、11 种车辆、6 处室内、13 个任务、金币经济、车库改装、警察通缉 |
| 3.0 | 动态城市生态 | 目的地路线车流、真实红绿灯、公交 2 线 19 站、居民作息 158 NPC、10 类动态事件 + 统一调度器、街头互动 |
| 3.1 | 视觉引擎升级 | PBR 材质库、ACES Filmic、动态天空 PMREM IBL、软阴影、亮 / 雨 / 雷暴 / 雾 / 夜环境、完整特效库、鹈鹕 / 车辆材质动画升级、四档画质（低 / 中 / 高 / 极致）、draw call 合批优化 |
| 4.0 | 长期成长系统 | 等级 / 经验 / 技能树（奔跑 / 跳跃 / 生命 / 自行车 / 驾驶 + 二段跳 / 疾风冲刺 / 浴火重生）、8 宝箱 + 10 纪念品 + 3 特殊载具 + 图鉴、10 种自行车（属性 / 外观 / 手感 / 单车行）、6 类带 AI 对手的竞速联赛、55→60 项成就、v2→v3→v4 版本化存档与导出导入；Vitest + Playwright 测试体系、依赖分析、压力测试；修复车流原型卡顿 / 栈桥不可达 / 资源泄漏等 |
| 4.1 | 城市职业与智慧城市 | **出租车司机**（招手乘客 / 上车 / 目的地 / 车费 + 小费）与**快递配送**（取货 / 限时送达 / 连击小费）职业、**感应式自适应红绿灯**（需求输入的绿灯延长 / gap-out / 紧急车辆优先 / 夜间短配时）、**事故拖车**（tow 车型驶入 / 吊车 / 驶离）、**雷达点击导航点**（3D 光柱 / 雷达图钉 / 距离芯片 / 到达自动清除）、**自适应音乐与区域环境声**（海滨 / 海港 / 公园 / 隧道 / 夜晚 / 比赛 / 追捕编曲 + 海浪 / 海鸥 / 雾号） |

## 三、已完成任务（截至 4.1）

- [x] 4.0 全部内容（`docs/TODO-4.0.md`）：Progression、Achievements（60 项含 4.1 职业成就）、Collectibles、RaceManager（6 场）、BikeTypes（10 种）与 Bicycle 变体、saveData v4 迁移 / 导出导入、SaveSystem、GameMenus 档案面板（成长 / 图鉴 / 成就 / 比赛 / 职业 / 存档 6 标签）、HUD 等级芯片 / 比赛追踪 / 职业追踪、Radar 标记。
- [x] 4.1 全部内容（`docs/TODO-4.1.md`）：JobsManager、Pedestrians 职业行为分支、NPCScheduleManager 职业停靠跳过、CityGrid 自适应信号控制器、TrafficManager 需求 / 紧急优先、tow 拖车原型与 accident 事件集成、Game 雷达点击 / 导航点、AudioManager 自适应编曲与区域环境声、Game._regionNow、HUD 导航点芯片 / 职业面板、GameMenus 职业面板、成就与存档统计扩展。
- [x] 代码审计与修复（`docs/AUDIT-4.0.md` §1、§3）：0 循环依赖；修复车流原型首次生成尖峰（启动预热 38 个原型）、栈桥尽头不可达、灯塔夜间参数、DriveCar 每车几何 / 贴图、RaceManager 资源释放、Game 监听器清理与 destroy、HUD 生命上限、实例化容量等。
- [x] 性能压力测试（`docs/AUDIT-4.0.md` §2）：100 车 / 200 NPC / 500 动态对象 / 5 警车 / 480 粒子 / 6·12 动态灯 / 组合极端场景；结论：渲染提交是首要瓶颈，模拟仅 0.8–1.8 ms/帧，行人是最大 JS 热区（200 NPC 时 3.9 ms/帧）。
- [x] 自动化测试：Vitest 49 用例（8 文件）+ Playwright 23 用例（4 文件）+ 依赖分析 + 压力测试脚本；4.1 新增 `tests/unit/jobs.test.js`、`tests/e2e/world.spec.js`。
- [x] 文档：README 4.1、`docs/TODO-4.1.md`、`docs/AUDIT-4.0.md`、本文件、4.0 / 4.1 截图（`docs/screenshots/visual-*`）。

## 四、正在进行任务

- 无进行中的半成品代码。4.1 功能已实现、构建并通过全部测试与验证：
  - `pnpm test`：8 文件 **49/49** 通过；`pnpm test:e2e`：4 文件 **23/23** 通过（含 4.1 新增 `world.spec.js` 6 项）；`pnpm test:audit`：77 模块 / 234 边 / **0 循环依赖**；压力复测无回归（基线 44.4 FPS、`_updatePlaying` 0.67 ms、100 车 45.4 FPS、200 NPC 45.1 FPS、`ERRORS none`）。
  - 4.1 截图已生成（`docs/screenshots/visual-profile-jobs / visual-job-taxi / visual-job-delivery / visual-tow-truck / visual-waypoint / visual-signals .jpg`），`docs/AUDIT-4.0.md` 已追加 4.1 增补（规模 / 修复 / 测试 / 压测 / 构建）。
- **工作区状态**：4.0、4.1 与审计相关改动尚未 `git commit`（上次提交 `032d118` 为 3.1 视觉升级，已推送并部署）。如用户要求发布：运行 `pnpm build`、`pnpm test`、`pnpm test:e2e` 后提交并推送（注意本机推送需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`，受本地代理影响）。

## 五、未完成任务 / 可选改进

**来自 TODO 文档的简化项（非阻塞）**
- 3.0：信号灯已升级为自适应（4.1），但仍为全城统一相位对而非单路口独立感应；行人过街信号系统未做；居民通勤仍是"视野外换区"而非逐人沿路寻路；事故后处理只有拖车动画，无拖车寻路与后续拥堵模型。
- 3.1 / 2.0：动态云影已做（3.1）；SSR / SSAO / GTAO 级 AO 未做；区域音乐已升级为同一编曲的自适应变化（4.1），但无独立分轨 / 区域主题曲。
- 4.0：自行车无独立改装；比赛 AI 为运动学折线行驶（不参与真实交通碰撞）；警察追逐赛复用通缉系统；鱼类收集沿用街道鱼群无独立钓鱼玩法；成就无历史统计回补；导航点不持久化。
- 4.1：出租车 / 配送没有预约、评分、多乘客拼车；拖车不参与交通图寻路；玩家开应急车辆不触发信号优先；音频为 Web Audio 实时合成单曲编曲。

**技术与体验改进候选（按价值排序，供下一轮选择）**
1. **主線剧情 / 章节化任务链**：把现有 13 个任务、6 场竞速、职业与收集串成"城市新星 → 港城传说"的章节进度（解锁条件、章节奖励、过场提示），提升长期目标与新手引导。
2. **街头特技系统**：自行车空中翻腾 / 翘头（结合 4.0 特技车与 10 种车型属性）、连击得分与专属成就，进一步利用 3.1 粒子 / 慢动作表现。
3. **海滨嘉年华**：沙滩新增摩天轮 / 旋转木马 / 摊位可乘坐互动（4.1 音频已有海滨编曲），为探索提供新地标。
4. **警察 / 犯罪深化**：通缉包围战术、拖车 / 路障、帮派地盘或夜巡事件；与 4.1 紧急信号优先联动。
5. **架构拆分**：`Game.js` 约 3400 行，建议拆出 `PlayerController` / `VehicleController` / `CrimeSystem` / `WaypointSystem` 等；`CityGrid`、`OuterWorld`、`DynamicEventManager` 也偏大。
6. **体验细节**：首次进入车辆的几何预上传抖动、暂停菜单直接进入成长 / 职业面板、手机端雷达点击导航的触控提示、存档槽位（多档 / 自动备份）。

## 六、已知 Bug / 注意事项

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：来自新视野几何体一次性 GPU 上传；着色器重编译已通过共享前照灯消除；分帧预上传未实现。
- **渲染是 headless 首要瓶颈**（`sm.render` CPU 提交 ~19–20 ms/帧）：headless FPS 数值仅供相对比较，不代表真实 GPU 表现；低配设备建议 low / medium 档（自动自适应分辨率 FPS<42 时降低像素比）。
- 启动时预热 38 个车流原型使启动时间增加约 0.3 s（换取游戏内无 30–40 ms 卡顿尖峰）。
- **单例 UI 全局监听器**（`GameMenus` 的 window keydown、`Menu` / `Modals` / `PauseMenu` / `HUD`）不随 `Game.destroy()` 移除（页面级单实例，不随重开增长）。
- `pnpm install` 时 pnpm 12 报 `ERR_PNPM_IGNORED_BUILDS`（esbuild postinstall）警告，不影响 build / test；可 `pnpm approve-builds` 消除。
- headless Chromium 测试中 `AudioContext` 可能处于 suspended，但 `unlock()` 仍会创建全部音频节点与循环声，自适应音频状态（musicCtx / wavesLevel）可正常断言；实际发声需用户手势解锁。
- 成就 / 职业统计在旧档迁移时从零开始补默认字段（不回溯历史统计）。
- `UI` 测试注意：档案面板现有 **6** 个标签（成长 / 图鉴 / 成就 / 比赛 / 职业 / 存档）；`tests/e2e/growth.spec.js` 与 `mobile.spec.js` 已同步更新断言。
- 自适应信号测试需隔离真实车流需求输入（参见 `tests/e2e/world.spec.js` 的 `__sigIso` 技巧），否则城市车辆会持续喂入 demand 影响 gap-out 时序。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；模型、贴图、UI、音频全部运行时程序化生成。
2. **存档**：`pelican_roundabout_profile_v4` 为当前档，`saveVersion: 4` + `MIGRATIONS` 迁移链（v2→v3→v4）；旧键 `pelican_roundabout_profile_v2` 仅作为迁移来源；`normalizeProfile` 对所有字段做类型 / 范围归一化；纯模块 `src/game/saveData.js` 不依赖 THREE / DOM 以便单测。
3. **成长 / 成就 / 职业数据放在 Economy profile 内**（`progression / bikes / collection / achievements / raceRecords / stats`），所有系统共用一次 `economy.save()`；纯逻辑模块（Progression / Achievements 等）不直接依赖渲染层。
4. **新系统独立模块 + Game 只做编排**：4.0/4.1 的 Progression / Achievements / Collectibles / RaceManager / JobsManager / SaveSystem / BikeTypes / saveData 均独立文件，Game 负责生命周期（startRun 复位、update、HUD/Radar 状态）。
5. **行人复用**：出租车乘客复用环境居民 InstancedMesh（`Pedestrians.update` 新增 `jobState` 分支；`NPCScheduleManager` 对 `jobPin` 居民跳过调度），不新增一套 NPC 渲染。
6. **自适应信号**：全城统一相位对 + 需求输入 / 间隙切换 / 紧急优先 / 夜间短周期，时钟由 `CityGrid._sig` 驱动，灯球与 `signalState()` 同源；`TrafficManager` 每帧喂入 axial demand 与 emergency priority。
7. **性能预算**：所有大规模对象用 `InstancedMesh` / 单 `Points`；车流原型启动预热；共享车灯 / 前照灯 / 光晕资源；新功能避免每帧对象分配；四档画质（low/medium/high/ultra）贯穿后处理、阴影、粒子、雨丝、IBL。
8. **自适应音频**：同一循环曲在 `_scheduleStep` 按 `musicCtx`（region / night / chase / race）切换编曲，不新增并行音轨；环境声通过新增循环噪声节点 + 定时合成音效（海鸥 / 雾号）实现，全部在 `AudioManager.unlock()` 后创建。
9. **测试策略**：纯逻辑（存档 / 技能 / 成就 / 车型 / 比赛定义 / 职业数据）走 Vitest；浏览器玩法与 UI 走 Playwright（`webServer` 复用 `pnpm preview`）；压力测试与依赖分析为独立脚本（`tests/tools/`），结果写入 `tests/tools/*.json`。

## 八、模块速查（4.1 新增 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/JobsManager.js` | 出租车司机 / 快递配送：招手乘客、上下车、车费与连击、HUD / 雷达 / 光柱 / 包裹、借用载具回收 |
| `src/game/RaceManager.js` | 6 项竞速联赛：AI 对手折线行驶、检查点、排名、计时、路障、奖励与记录 |
| `src/game/Progression.js` / `Achievements.js` / `Collectibles.js` / `SaveSystem.js` / `saveData.js` / `BikeTypes.js` | 4.0 成长 / 60 项成就 / 收集 / 存档 / 自行车定义 |
| `src/scene/CityGrid.js` | 城市网格与 4.1 感应式自适应红绿灯控制器（`_sig`、`setSignalDemand/Priority/Night`、`signalInfo()`） |
| `src/game/TrafficManager.js` | 目的地 Dijkstra 车流、公交、需求 / 紧急信号输入、拥堵与绕行 |
| `src/game/DynamicEventManager.js` | 事件调度器 + 10 类事件（accident 内含拖车清理状态机） |
| `src/scene/Pedestrians.js` / `src/game/NPCScheduleManager.js` | 实例化居民；`jobState`（hailing / boarding / leaving / riding）与 `jobPin` |
| `src/audio/AudioManager.js` | 原创音乐自适应编曲（`setMusicContext`）、区域环境声（`setAmbient(..., { region })`、`sfxGull`、`sfxFoghorn`） |
| `src/entities/TrafficCar.js` | 车辆原型（含 `gold_sport`、`classic_sedan`、`tow`）；`prewarmCarPrototypes()` |
| `src/game/Game.js` | 总控编排（状态机、物理、交互、HUD / Radar 状态、导航点、`_regionNow` 等） |
| `src/ui/GameMenus.js` / `HUD.js` / `Radar.js` | 6 标签档案面板 / 单车行 / 职业面板；HUD 等级 / 比赛 / 职业追踪 / 导航点芯片；雷达标记绘制与点击 |
| `tests/unit/*.test.js`、`tests/e2e/*.spec.js`、`tests/tools/*` | 49 单元 + 23 端到端 + 依赖分析 + 压力测试 |
