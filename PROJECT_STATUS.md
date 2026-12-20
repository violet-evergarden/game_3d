# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.3.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-20

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（12 文件 73 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/）
pnpm test:e2e                # 自动 build + preview + Playwright（6 文件 34 用例，约 5 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md`、`docs/TODO-3.0.md`、`docs/TODO-3.1.md`、`docs/TODO-4.0.md`、`docs/TODO-4.1.md`、`docs/TODO-4.2.md`、`docs/TODO-4.3.md`、`docs/AUDIT-4.0.md`（含 4.1 / 4.2 / 4.3 增补）、`docs/screenshots/visual-*.jpg`。
- **用户偏好**：子代理 / 模型只使用 **DeepSeek-Flash**（当前默认会话模型），不要调用其他模型；可开启 Agent Team 模式，spawn 子代理时不指定 `model` 即继承主会话 DeepSeek-Flash。

## 二、版本演进摘要

| 版本 | 主题 | 核心内容 |
| --- | --- | --- |
| 1.x | 环岛骑行 | 鹈鹕 + 自行车、环岛城市、收集 / 道具 / 结算 |
| 2.0 | GTA 开放世界 | 7×7 街区 + 环城大道 + 海港 / 沙滩 / 工业区、昼夜天气、11 种车辆、6 处室内、13 个任务、金币经济、车库改装、警察通缉 |
| 3.0 | 动态城市生态 | 目的地路线车流、真实红绿灯、公交 2 线 19 站、居民作息 158 NPC、10 类动态事件 + 统一调度器、街头互动 |
| 3.1 | 视觉引擎升级 | PBR 材质库、ACES Filmic、动态天空 PMREM IBL、软阴影、亮 / 雨 / 雷暴 / 雾 / 夜环境、完整特效库、鹈鹕 / 车辆材质动画升级、四档画质、draw call 合批优化 |
| 4.0 | 长期成长系统 | 等级 / 经验 / 技能树 + 特殊技能、8 宝箱 + 10 纪念品 + 3 特殊载具、10 种自行车、6 类带 AI 对手竞速、成就、v2→v3→v4 版本化存档与导出导入；Vitest + Playwright 测试体系、依赖分析、压力测试 |
| 4.1 | 城市职业与智慧城市 | 出租车司机 / 快递配送职业、感应式自适应红绿灯、事故拖车、雷达点击导航点、自适应音乐与区域环境声 |
| 4.2 | 街头特技、城市章节与海滨嘉年华 | 空中转体 / 后空翻特技与 3 处特技飞坡、6 章城市章节「城市新星」与头衔、海滨嘉年华（摩天轮 / 旋转木马 / 小吃摊）、存档自动备份 / 恢复、暂停菜单快捷入口、成就 70 项 · 11 分类 |
| 4.3 | Bug 狩猎与性能优化 | 修复章节主线数据断链（里程记录 → `records`、路口发现统一 `stats.visits`）、保释软锁、导入 / 恢复强制重开、开赛载具归还、警车清理、保释失败任务、售货机上限、小鱼统计、HTML 转义、雷达量程、横屏布局、`#app` 防滚动偏移；室内 / 事件点光源池化（点光恒 4 盏，消除着色器重编译）、行人模拟分桶 + 空间网格（2.94 → 0.95 ms）、嘉年华吊舱实例化与静态合并（112+ → 58） |

## 三、已完成任务（截至 4.3）

- [x] 4.0 / 4.1 / 4.2 全部内容（见 `docs/TODO-4.0.md`、`TODO-4.1.md`、`TODO-4.2.md`）。
- [x] 4.3 全部内容（详见 `docs/TODO-4.3.md`、`docs/AUDIT-4.0.md` 4.3 增补）：
  - 数据 / 主线：`_updateGrowth` 持久化 `records.walkDist / bikeDist / driveDist / airTime`；路口发现统一写 `stats.visits`（数字键）并迁移旧 `stats.visited`；`normalizeProfile` 数值字段归一化；`startRun` 恢复已发现路口到 `p.visited`；成就十字路口计数只统计数字键。
  - 状态 / 流程：`startRun(force)` 用于存档导入 / 恢复强制重开（PLAYING 与 PAUSED 均生效，取消乘坐、复位计分与生命上限）；保释弹窗不可被 Esc / P / Enter / ✕ / 遮罩关闭；`RaceManager.start` 先泊车 / 放回旧载具；`PoliceSystem.reset` 遍历副本；`_bailOut` 调 `missions.fail(...)`；`_enterMenu` 清理室内状态；`tryBoost / tryAttack` 乘坐守卫 + `HUD.setPunchVisible`；暂停 / 回首页 / Game Over 停引擎声；售货机用 `g.maxLives()`；小鱼累加 `stats.fish`；火灾池化灯空值守卫。
  - UI / 输入：`GameMenus` keydown 忽略输入焦点与修饰键；`esc()` 转义头衔与导出文本、未知车型兜底；存档页内联 `#pf-save-msg` 提示（导入失败不关面板）；暂停中开始比赛 / 接单先 `resumeRun()`；`Game._radarRange` 统一 46 / 58 / 80；568×320 横屏暂停紧凑布局；`#app { overflow: clip }` + scroll 复位兜底（修整屏 -12% 偏移）。
  - 性能：行人车辆 8 m 分桶、NPC 4 m 空间网格（分离 / 搭话 3×3 邻格）、隐藏 / 载客 NPC 零矩阵只写一次、移除 `_last/_commit`；`TrafficManager._pedBuckets` 数值键；`Interiors` 2 盏共享点光 + `DynamicEventManager` 2 盏池化点光（场景点光恒 4）；嘉年华 10 吊舱 → 8 个 `InstancedMesh`、静态设施与 3 处坡道按材质合并（`mergeStaticMeshes`）；侧旗小数下标修复。
- [x] 自动化测试：Vitest **12 文件 73 用例** + Playwright **6 文件 34 用例** + 依赖分析（81 模块 / 242 边 / 0 循环）+ 压力测试；4.3 新增 `tests/e2e/bugfix43.spec.js`（7 用例）与 `saveData` 迁移单测。
- [x] 文档：`docs/TODO-4.3.md`、`docs/AUDIT-4.0.md` 4.3 增补、README 4.3、本文件、`package.json` 4.3.0、`index.html` meta。

## 四、正在进行任务

- 无进行中的半成品代码。4.3 已验证：
  - `pnpm test`：12 文件 **73/73** 通过；`pnpm test:e2e`：6 文件 **34/34** 通过；`pnpm test:audit`：81 模块 / 242 边 / **0 循环依赖 / 0 缺失导入**。
  - 压力复测（最终 4.3 构建）：基线 39.6 FPS / 行人 0.95 ms / `_updatePlaying` 0.77 ms；100 车 35.6 FPS / 行人 1.30 ms；200 NPC 37.6 FPS / 行人 1.31 ms；组合极端 47.5 FPS；`ERRORS none`。
  - `pnpm build` 通过（JS 1,445.81 kB / gzip 445.95 kB）；子路径构建通过。
- 发布状态：4.3 已随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 保障通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

**4.3 暂未处理（低收益 / 可延后）**
- `HUD.update` 每帧新建状态数组、`SpawnSystem.update` 每帧若干临时 Map / 对象（估算 < 0.2 ms）；`Pedestrians._placeItem` 仍是行人更新最大单项（逐人写 10+ 实例矩阵），进一步 LOD 降频需视觉验证；节日 / 火灾在 2 盏事件灯均占用时第二个事件无点光（仅避免空引用，仍有自发光材质）。

**4.2 简化项（非阻塞）**
- 特技坡道仅有视觉与触发区、未写入地形高度（低速步行 / 汽车会穿模）；空中特技仅自行车；嘉年华乘坐时城市模拟暂停推进（吊舱不逐个停靠）；章节一次性顺序完成；摊位固定价格效果；自动备份单槽位。

**4.1 / 4.0 / 3.x 简化项**
- 感应信号全城统一相位对；行人过街信号未做；拖车不参与交通寻路；玩家开应急车辆不触发信号优先；出租车无预约 / 评分；自行车无独立改装；比赛 AI 为运动学折线；鱼类无独立钓鱼玩法；无 SSR / SSAO；区域音乐为同一编曲自适应变体。

**技术与体验改进候选（按价值排序，供 4.4 选择）**
1. **架构拆分 `Game.js`（约 3590 行）**：拆出 `PlayerController`（步行 / 骑行 / 跳跃 / 特技）、`RideSystem`（嘉年华乘坐 + 室内 + 长椅）、`WaypointSystem`；拆分前后全量 e2e 保障。`Interiors` / `DynamicEventManager` 已开始收敛灯光等横切资源。
2. **警察 / 犯罪深化**：包围战术与路障、钉刺带 / 直升机聚光灯、夜巡与通缉悬赏事件；与 4.1 紧急信号优先、4.2 特技逃脱联动。
3. **主线章节扩展 / 二周目**：章节奖励解锁专属任务 / 皮肤；全章完成后开启「港城传说」挑战周目。
4. **自行车改装与特技连段**：车架 / 轮胎 / 车铃改装影响手感；坡道高度写入地形（含汽车腾空）；特技挑战赛。
5. **嘉年华扩展**：乘坐摩天轮时城市继续运转（不冻结车流）、摊位小游戏、节日限定夜间烟花。
6. **多存档槽位 / 自动备份轮换**：3 个本地槽位 + 保留最近 3 份时间戳备份。
7. **体验细节**：首次进入车辆几何分帧 GPU 预上传抖动；手机端触控特技提示；低配设备画质建议。
8. **行人渲染进阶优化**：`_placeItem` 实例写入合并 / 行人 LOD 降频；`SpawnSystem` 临时对象池化。

## 六、已知 Bug / 注意事项

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：来自新视野几何体一次性 GPU 上传；着色器重编译已通过共享前照灯与 4.3 点光池化消除；分帧预上传未实现。
- **渲染是 headless 首要瓶颈**（`sm.render` CPU 提交 ~17–23 ms/帧）：headless FPS 仅作相对比较；低配设备建议 low / medium 档（自动自适应分辨率 FPS<42 时降低像素比）。
- 启动预热 38 个车流原型使启动时间增加约 0.3 s；场景常驻 4 盏点光（室内 2 + 事件 2，空闲强度 0）用于稳定着色器程序数量。
- 特技坡道无地形高度 / 碰撞（仅触发弹射，低速步行或汽车会穿模）；乘坐嘉年华设施时 `_updatePlaying` 提前进入 `_updateRide`，车流 / 行人 / 追捕模拟暂停约 18–24 s（可随时按 F / 空格离开）。
- 单例 UI 全局监听器（`GameMenus` window keydown、`Menu` / `Modals` / `PauseMenu` / `HUD`）不随 `Game.destroy()` 移除（页面级单实例）。
- headless Chromium 测试中 `AudioContext` 可能处于 suspended，但 `unlock()` 仍会创建全部音频节点与循环声；实际发声需用户手势解锁。
- 成就 / 职业 / 4.2/4.3 统计在旧档迁移时从零开始补默认字段（不回溯历史统计）；4.3 仍未 bump 存档版本（v4 字段向后兼容，旧 `stats.visited` 自动折叠进 `stats.visits`）。
- 档案面板共 **7** 个标签（成长 / 章节 / 图鉴 / 成就 / 比赛 / 职业 / 存档）；`growth.spec.js` 与 `mobile.spec.js` 已同步；`growth.spec.js` 非法导入断言为面板内联 `#pf-save-msg` 提示。
- 自动备份语义：备份 = 上次启动时加载的存档 / 手动「立即备份」/ 导入或重置前的快照；游戏中自动保存不会实时刷新备份。
- 保释弹窗为不可关闭对话框（只能「支付保释 / 重新开始 / 返回首页」）；`GameMenus.close()` 仍可被程序调用（如重开 / 回首页）。
- 压力 / 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 在机器高负载下偶发（复跑通过）；特技 e2e 需约 1.25 s 滞空；自适应信号测试需 `__sigIso` 隔离车流需求。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；模型、贴图、UI、音频全部运行时程序化生成。`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`（pnpm 12 `strictDepBuilds` 默认开启）。
2. **存档**：`pelican_roundabout_profile_v4`（`saveVersion: 4`）为当前档，4.2/4.3 仅新增字段与兼容迁移，由 `normalizeProfile` 统一补默认值、折叠旧 `stats.visited` → `stats.visits`、数值字段强制有限数；自动备份独立键 `pelican_roundabout_profile_v4_backup`，主存档损坏优先回退备份。
3. **真源统一（4.3）**：旅行里程唯一真源为 `records.walkDist / bikeDist / driveDist / airTime`（`_updateGrowth` 每 0.3 s 累加并保存）；探索唯一真源为 `stats.visits`（数字键 = 路口 / 环城入口，字符串键 = 地标）；`p.visited` 每局从 `stats.visits` 数字键重建；成就与章节共用同一统计口径。
4. **强制重开语义**：`Game.startRun(force = false)` 是唯一"干净开局"入口；存档导入 / 恢复备份统一走 `SaveSystem._refreshLive() → startRun(true)`，确保 PLAYING / PAUSED 入口行为一致。
5. **纯逻辑与渲染分离**：`Chapters.js` / `Stunts.js` 纯函数可 Vitest 直测；`Carnival.js` / `StuntRamps.js` 为场景层；灯光池化由场景 / 事件模块自持（不依赖 Lighting 额外全局状态）。
6. **灯光数量恒定**：场景常驻 4 盏 PointLight（`Interiors.roomLights` 2 + `DynamicEventManager._lightPool` 2），空闲时强度 0 并移到 y=-200；避免 three.js 因可见点光数量变化重编译全部标准材质着色器（与 `Lighting.playerHeadlight` 同思路）。
7. **行人模拟空间分桶**：车辆用 8 m 数值键桶（>12 车启用），NPC 分离 / 搭话用每帧重建的 4 m 数值键网格（数组复用，不新建 Map）；隐藏 / 载客 NPC 零矩阵只写一次；`Pedestrians._placeItem` 仍是单项最大开销。
8. **渲染合批**：嘉年华吊舱按材质桶共享几何体用 `InstancedMesh`（`frustumCulled=false`，`DynamicDrawUsage`），静态设施与坡道用 `mergeStaticMeshes` 按材质合并；旋转体（转轮 / 木马）保持独立组。
9. **测试策略**：纯逻辑走 Vitest；浏览器玩法、真实按键、状态流与布局走 Playwright；`tests/e2e/bugfix43.spec.js` 专门守护 4.3 回归；压力测试与依赖分析为独立脚本（结果写入 `tests/tools/*.json`）。
10. **Agent Team 模式**：审查任务拆给多名只读子代理（继承 DeepSeek-Flash），主会话逐条核实证据后亲自修复并补测试；子代理报告仅作线索，不直接采信。

## 八、模块速查（4.3 更新 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/Game.js` | 总控编排：状态机、物理、特技、`_updateRide`、章节 / 嘉年华交互、`startRun(force)`、`_radarRange`、`_bailOut` 任务失败、里程持久化、`_enterMenu` 室内清理 |
| `src/game/saveData.js` | v4 默认档 / 迁移 / 归一化（数值字段校验、`stats.visited` → `stats.visits` 折叠）、`BACKUP_KEY` |
| `src/game/Economy.js` / `SaveSystem.js` | 自动备份（`backupNow / backupInfo / restoreBackup`）、导入导出、`_refreshLive → startRun(true)` |
| `src/game/Chapters.js` / `Stunts.js` | 6 章目标评估（读 `records.*` 与 `stats.visits` 数字键 / `stats.stunts` 等）；特技结算与坡道触发 |
| `src/game/RaceManager.js` | 6 项竞速；4.3 起开赛前正确泊车 / 放回旧载具 |
| `src/game/Missions.js` | 任务链；新增公开 `fail(reason)` 供保释等失败路径调用 |
| `src/game/PoliceSystem.js` | 警车 / 路障；`reset()` 遍历副本彻底清理 |
| `src/game/InteractionManager.js` | 长椅 / 售货机 / 电话亭 / 对话；售货机按 `g.maxLives()` 回血 |
| `src/game/DynamicEventManager.js` | 事件调度 + 池化点光（`_acquireLight / _releaseLight`，festival / fire 借用，空值守卫） |
| `src/scene/Interiors.js` | 6 间室内 + 2 盏永久共享点光（进入定位 / 离开归零） |
| `src/scene/Carnival.js` | 海滨嘉年华；吊舱 8 个 `InstancedMesh`、静态 `mergeStaticMeshes`、侧旗修正、乘坐 / 摊位逻辑 |
| `src/scene/StuntRamps.js` | 3 处特技坡道（合并为 6 Mesh） |
| `src/scene/Pedestrians.js` | 实例化居民；4.3 车辆 8 m 桶、NPC 4 m 空间网格、隐藏 / 载客只写一次、移除无用分配 |
| `src/game/TrafficManager.js` | 车流 + 信号需求；`_pedBuckets` 数值键 |
| `src/ui/GameMenus.js` | 7 标签档案面板；`esc()` 转义、内联 `#pf-save-msg`、保释不可关闭、暂停开始比赛 / 接单先恢复、keydown 输入守卫 |
| `src/ui/HUD.js` | `setActionOverride / setPunchVisible` |
| `src/ui/Radar.js` | 小地图；默认量程步行 46 / 骑行 58 / 驾车 80 |
| `src/styles/main.css` | 4.3：`#app { overflow: clip }`、`pf-msg`、矮横屏暂停紧凑规则 |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 73 单元 + 34 端到端 + 依赖分析（81 模块 / 242 边 / 0 循环）+ 压力测试 |
