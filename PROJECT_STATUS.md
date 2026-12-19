# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.2.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-19

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（12 文件 72 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/）
pnpm test:e2e                # 自动 build + preview + Playwright（5 文件 27 用例，约 4 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md`、`docs/TODO-3.0.md`、`docs/TODO-3.1.md`、`docs/TODO-4.0.md`、`docs/TODO-4.1.md`、`docs/TODO-4.2.md`、`docs/AUDIT-4.0.md`（含 4.1 / 4.2 增补）、`docs/screenshots/visual-*.jpg`。

## 二、版本演进摘要

| 版本 | 主题 | 核心内容 |
| --- | --- | --- |
| 1.x | 环岛骑行 | 鹈鹕 + 自行车、环岛城市、收集 / 道具 / 结算 |
| 2.0 | GTA 开放世界 | 7×7 街区 + 环城大道 + 海港 / 沙滩 / 工业区、昼夜天气、11 种车辆、6 处室内、13 个任务、金币经济、车库改装、警察通缉 |
| 3.0 | 动态城市生态 | 目的地路线车流、真实红绿灯、公交 2 线 19 站、居民作息 158 NPC、10 类动态事件 + 统一调度器、街头互动 |
| 3.1 | 视觉引擎升级 | PBR 材质库、ACES Filmic、动态天空 PMREM IBL、软阴影、亮 / 雨 / 雷暴 / 雾 / 夜环境、完整特效库、鹈鹕 / 车辆材质动画升级、四档画质、draw call 合批优化 |
| 4.0 | 长期成长系统 | 等级 / 经验 / 技能树 + 特殊技能、8 宝箱 + 10 纪念品 + 3 特殊载具、10 种自行车、6 类带 AI 对手竞速、成就、v2→v3→v4 版本化存档与导出导入；Vitest + Playwright 测试体系、依赖分析、压力测试 |
| 4.1 | 城市职业与智慧城市 | 出租车司机 / 快递配送职业、感应式自适应红绿灯（需求延长 / gap-out / 紧急优先 / 夜间配时）、事故拖车（tow 车型驶入-吊车-驶离）、雷达点击导航点（光柱 / 图钉 / 距离芯片）、自适应音乐与区域环境声（海浪 / 海鸥 / 雾号） |
| 4.2 | 街头特技、城市章节与海滨嘉年华 | **空中特技**（骑车腾空 A/D 转体 360°、S 后空翻、连招加分与 XP / 统计 / 成就）与 **3 处特技飞坡**（沙滩 / 码头 / 球场）；**6 章递进式城市章节「城市新星」**（自动结算奖励、头衔、章节面板页）；**海滨嘉年华**（摩天轮、旋转木马、棉花糖 / 爆米花摊、彩旗、夜间灯光、F 键乘坐）；**存档自动备份 / 恢复**（损坏自动回退）、**暂停菜单快捷入口**、`OUTER.swimX` 修复、成就 70 项 · 11 分类 |

## 三、已完成任务（截至 4.2）

- [x] 4.0 全部内容（`docs/TODO-4.0.md`）：Progression、Achievements、Collectibles、RaceManager（6 场）、BikeTypes（10 种）与 Bicycle 变体、saveData v4 迁移 / 导出导入、SaveSystem、GameMenus 档案面板、HUD 等级芯片 / 比赛追踪 / 职业追踪、Radar 标记。
- [x] 4.1 全部内容（`docs/TODO-4.1.md`）：JobsManager、Pedestrians 职业行为分支、NPCScheduleManager 职业停靠跳过、CityGrid 自适应信号控制器、TrafficManager 需求 / 紧急优先、tow 拖车原型与 accident 事件集成、Game 雷达点击 / 导航点、AudioManager 自适应编曲与区域环境声、Game._regionNow、HUD 导航点芯片 / 职业面板、GameMenus 职业面板、成就与存档统计扩展。
- [x] 4.2 全部内容（`docs/TODO-4.2.md`）：
  - Stunts.js + StuntRamps.js：`evaluateLanding / rampTrigger / StuntManager`，空中转体 / 后空翻 / 连招、3 处坡道弹射、一次性教学提示、`stunt*` 成就 5 项、`stats.stunts / trickSpins / trickFlips / trickBestCombo`、`records.trickScore`。
  - Chapters.js：「城市新星」6 章 18 个目标，顺序自动完成、金币 / XP / 技能点 / 头衔、`story_ch1 / story_all` 成就、`profile.chapters`、档案面板「章节」第 2 个标签（共 7 标签）。
  - Carnival.js：摩天轮（10 吊舱、3 色灯泡、持续旋转）、旋转木马（6 马）、2 小吃摊（棉花糖回血 / 爆米花经验）、彩旗；`CARNIVAL.prompts` 交互、`player.ride` 状态、`HUD.setActionOverride`、`carnivalRides / carnivalSnacks` 统计、`fun_*` 成就 3 项、地标 `carnival`；`getOuterFootprints()` 同步占地、移动 2 把遮阳伞。
  - 可靠性 / 体验：`BACKUP_KEY` 自动备份（启动快照、首次保存种备份、导入 / 重置前快照、损坏自动回退、存档页摘要 + 立即备份 / 恢复备份）、暂停菜单「成长档案 / 任务面板」快捷入口、`OUTER.swimX = 312` 修复、帮助弹窗特技说明。
  - CI 修复：新增 `pnpm-workspace.yaml`（`allowBuilds: { esbuild: true }`），解决 GitHub Actions `ERR_PNPM_IGNORED_BUILDS`。
- [x] 代码审计与性能压力测试（`docs/AUDIT-4.0.md` §1、§2 及 4.1 / 4.2 增补）：0 循环依赖（81 模块 / 243 边）；多次修复（启动预热车流原型、栈桥可达性、灯塔夜间参数、DriveCar 资源共享、RaceManager 资源释放、Game 监听器 / destroy、HUD 生命上限、`swimX`、章节面板引用错误等）。
- [x] 自动化测试：Vitest **12 文件 72 用例** + Playwright **5 文件 27 用例** + 依赖分析 + 压力测试脚本；4.2 新增 `tests/unit/{chapters,stunts,carnival,saveBackup}.test.js` 与 `tests/e2e/city42.spec.js`。
- [x] 文档：README 4.2（含 4.2 截图 7 张）、`docs/TODO-4.2.md`、`docs/AUDIT-4.0.md` 4.2 增补、本文件、`package.json` 4.2.0、`index.html` meta / 帮助。

## 四、正在进行任务

- 无进行中的半成品代码。4.2 已验证：
  - `pnpm test`：12 文件 **72/72** 通过；`pnpm test:e2e`：5 文件 **27/27** 通过（含 4.2 新增 4 项）；`pnpm test:audit`：81 模块 / 243 边 / **0 循环依赖 / 0 缺失导入**。
  - 压力复测无回归（基线 38.1 FPS / `_updatePlaying` 0.92 ms avg · max 3.0 ms，100 车 33.7 FPS，200 NPC 37.7 FPS，组合极端 46.8 FPS，`ERRORS none`；场景常驻 +13 draw calls 来自嘉年华 / 坡道）。
  - `pnpm build` 通过：JS 1,439.84 kB / gzip 443.96 kB；子路径构建通过。
- 发布状态：4.2 已随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 修复后通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

**来自 TODO 文档的简化项（非阻塞）**
- 4.2：特技坡道仅有视觉与触发区、未写入地形高度（低速步行 / 汽车会穿模）；空中特技仅自行车；嘉年华乘坐时城市模拟暂停推进（吊舱不逐个停靠）；章节一次性顺序完成（无二周目 / 分支）；摊位固定价格效果；自动备份单槽位。
- 4.1：全城统一相位对的感应信号（非单路口独立）；行人过街信号未做；居民通勤仍"视野外换区"；拖车不参与交通图寻路；玩家开应急车辆不触发信号优先；出租车 / 配送无预约 / 评分 / 拼车。
- 4.0：自行车无独立改装；比赛 AI 为运动学折线；鱼类收集无独立钓鱼玩法；成就无历史统计回补；导航点不持久化。
- 3.1 / 2.0：SSR / SSAO / GTAO 级 AO 未做；区域音乐为同一编曲自适应变体，无独立分轨。

**技术与体验改进候选（按价值排序，供 4.3 选择）**
1. **警察 / 犯罪深化**：包围战术与路障、警车追捕升级（钉刺带 / 直升机聚光灯）、夜巡与通缉悬赏事件；与 4.1 紧急信号优先、4.2 特技逃脱联动。
2. **架构拆分 `Game.js`（3553 行）**：优先拆出 `PlayerController`（步行 / 骑行 / 跳跃 / 特技）、`RideSystem`（嘉年华乘坐 + 室内 + 长椅）、`WaypointSystem`（导航点 / 雷达点击）；`Game` 只做编排。拆分前确保全部 e2e 通过。
3. **主线章节扩展 / 二周目**：章节奖励解锁专属任务 / 皮肤；全章完成后开启「港城传说」挑战周目（更高难度 + 新目标）。
4. **自行车改装与特技连段**：车架 / 轮胎 / 车铃改装影响特技与手感；坡道地形高度写入（含汽车腾空）；特技挑战赛（指定连招得分目标）。
5. **嘉年华扩展**：可乘坐摩天轮时城市继续运转（不冻结车流）、摊位小游戏（套圈 / 射击）、节日限定夜间烟花。
6. **多存档槽位 / 云导出**：3 个本地槽位 + 自动备份轮换（按时间保留最近 3 份）。
7. **体验细节**：首次进入车辆几何预上传抖动（分帧 GPU 预上传）、手机端触控特技提示、低配设备默认画质建议。

## 六、已知 Bug / 注意事项

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：来自新视野几何体一次性 GPU 上传；着色器重编译已通过共享前照灯消除；分帧预上传未实现。
- **渲染是 headless 首要瓶颈**（`sm.render` CPU 提交 ~20 ms/帧）：headless FPS 仅作相对比较；低配设备建议 low / medium 档（自动自适应分辨率 FPS<42 时降低像素比）。
- 启动时预热 38 个车流原型使启动时间增加约 0.3 s（换取游戏内无 30–40 ms 卡顿尖峰）。
- **特技坡道无地形高度 / 碰撞**：仅触发弹射；低速步行或汽车驶过会视觉穿模。**乘坐嘉年华设施时**`_updatePlaying` 提前进入 `_updateRide`，车流 / 行人 / 追捕模拟暂停约 18–24 s（可随时按 F / 空格离开）。
- **单例 UI 全局监听器**（`GameMenus` 的 window keydown、`Menu` / `Modals` / `PauseMenu` / `HUD`）不随 `Game.destroy()` 移除（页面级单实例，不随重开增长）。
- headless Chromium 测试中 `AudioContext` 可能处于 suspended，但 `unlock()` 仍会创建全部音频节点与循环声；实际发声需用户手势解锁。
- 成就 / 职业 / 4.2 统计在旧档迁移时从零开始补默认字段（不回溯历史统计）；4.2 未 bump 存档版本（v4 字段向后兼容）。
- 档案面板共 **7** 个标签（成长 / 章节 / 图鉴 / 成就 / 比赛 / 职业 / 存档）；`tests/e2e/growth.spec.js` 与 `mobile.spec.js` 已同步断言。
- 自动备份语义：备份 = 上次启动时加载的存档 / 手动「立即备份」/ 导入或重置前的快照；游戏中自动保存不会实时刷新备份（防止把坏状态同步进备份）。
- 自适应信号测试需隔离真实车流需求（`tests/e2e/world.spec.js` 的 `__sigIso`）；特技 e2e 用真实键盘按键 `D + S + Space`，需保持约 1.25 s 滞空才能同时完成转体与后空翻。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；模型、贴图、UI、音频全部运行时程序化生成。`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`（pnpm 12 `strictDepBuilds` 默认开启）。
2. **存档**：`pelican_roundabout_profile_v4` 为当前档（`saveVersion: 4`），4.2 仅新增 `chapters` 与统计字段，由 `normalizeProfile` 自动补默认值（不 bump 版本，兼容现有玩家存档）；自动备份独立键 `pelican_roundabout_profile_v4_backup`，主存档损坏优先回退备份再回退默认档；`backupNow()` 在导入 / 重置前手动快照；纯模块 `saveData.js` 不依赖 THREE / DOM。
3. **纯逻辑与渲染分离**：`Chapters.js`（章节目标注册表 `goalValue` + 纯函数 `chapterStatus` + 管理器的 GPU / DOM 可选调用全部 `?.`）、`Stunts.js`（`evaluateLanding / rampTrigger` 纯函数）均可 Vitest 直接单测；`Carnival.js` / `StuntRamps.js` 为场景层，只通过 `CARNIVAL` / `STUNT_RAMPS` 常量与 Game / outerZones 协作。
4. **乘坐状态机**：`player.ride = { id, t, dur, gondola, seatA, exit }`；`Game._updatePlaying` 首行检测并转交 `_updateRide(dt)`（推进骑乘姿态、相机、海滨音乐、HUD 按钮覆盖），`Carnival.riderPose / endRide / cancelRide` 负责位姿与清理；所有重开 / 回首页 / 导入路径统一 `cancelRide()` + `HUD.setActionOverride(null)`。
5. **章节完成采用轮询而非事件总线**：每 0.4 s 从持久化 profile 评估当前章（与成就轮询一致），改动面小且重载 / 导入后天然一致；连续满足用 1.3 s 冷却逐章弹出。
6. **特技数值纯视觉旋转**：腾空时 `trickSpin / trickFlip` 只驱动鹈鹕根节点视觉旋转，不改变物理朝向与落点；落地由 `evaluateLanding` 以 7° 宽容统计整圈数，避免操作挫败感。
7. **性能预算**：所有嘉年华 / 坡道几何用 `GeometryBatch` 合批并共享灯泡材质（仅 3 个自发光材质随夜晚调强度）；章节 / 特技 / 嘉年华更新均为 O(1)–O(13) 轻量操作，不引入每帧对象分配；新占地全部进入 `getOuterFootprints()` 供步行 / 车辆 / 相机碰撞复用。
8. **测试策略**：纯逻辑走 Vitest；浏览器玩法（真实键盘按键特技、嘉年华乘坐、章节 UI、暂停快捷入口、备份 / 损坏回退）走 Playwright；压力测试与依赖分析为独立脚本，结果写入 `tests/tools/*.json`。

## 八、模块速查（4.2 新增 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/Stunts.js` | 特技常数 `TRICK`、3 处 `STUNT_RAMPS`、`evaluateLanding / trickLabel / rampTrigger`、`StuntManager`（落地奖励、坡道弹射、教学提示） |
| `src/scene/StuntRamps.js` | 特技飞坡木质坡道（Yellow 条纹 / 珊瑚护栏 / 三角旗，GeometryBatch） |
| `src/game/Chapters.js` | `CHAPTERS`（6 章 18 目标）、`goalValue / chapterProgress / chapterStatus`、`ChaptersManager`（`check / update / flush`） |
| `src/scene/Carnival.js` | `CARNIVAL` 布局与提示、`Carnival` 场景构建 / 动画 / 灯光、`findPrompt / use / startRide / riderPose / endRide / cancelRide` |
| `src/game/Economy.js` | 金币 / 车库 / 存档宿主 + 4.2 自动备份（`backupNow / backupInfo / restoreBackup`，损坏回退） |
| `src/game/SaveSystem.js` | 导出 / 导入编排 + `restoreBackup()` + `_refreshLive()`（含 PAUSED 状态） |
| `src/game/saveData.js` | v4 存档默认值（`chapters`、4.2 统计 / 记录字段）、迁移 / 归一化、`BACKUP_KEY` |
| `src/game/Achievements.js` | 70 项成就 · 11 分类（新增 stunt / fun / story） |
| `src/game/Game.js` | 总控编排：特技物理与旋转、坡道触发、`_updateRide`、章节更新、嘉年华交互、暂停快捷入口、carnival 地标 |
| `src/scene/outerZones.js` | `OUTER.swimX`、嘉年华占地、移动遮阳伞 |
| `src/ui/GameMenus.js` | 7 标签档案面板（章节页、存档自动备份区块、备份 / 恢复动作） |
| `src/ui/HUD.js` | `setActionOverride / _applyAction`（乘坐时动作按钮覆盖） |
| `src/ui/PauseMenu.js` / `index.html` | 暂停菜单「成长档案 / 任务面板」快捷按钮；帮助弹窗特技说明 |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 72 单元 + 27 端到端 + 依赖分析（81 模块 / 243 边 / 0 循环）+ 压力测试 |
